// [Houses] dashboard tab "Houses": every house with its inhabitants (avatar, name, age, role, job) and its status,
// summary on top (houses per status, people by sex, age group and role). Data: server/houses.ts view() via Stats.haeuser.
import type { HaeuserAge, HaeuserHouse, HaeuserPerson, HaeuserRole, HaeuserStatus, HaeuserView } from "../shared/protocol.ts";
import { ico } from "./icons.ts";
import { job as jobName } from "./labels.ts";
import { portrait } from "./three/portrait.ts";
import { S } from "./state.ts";
import { T as HT } from "./text/houses.ts";
import { T } from "./text/haeuser.ts";

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

const STATUS_ORDER: HaeuserStatus[] = ["ok", "building", "mourning", "decaying", "empty"];
const AGE_ORDER: HaeuserAge[] = ["child", "youth", "adult", "elder"];
const ROLE_ORDER: HaeuserRole[] = ["wife", "husband", "son", "daughter", "mother", "father", "grandma", "grandpa", "child", "resident"];
const STATUS: Record<HaeuserStatus, { col: string; sym: string }> = {
  ok: { col: "#8fd08a", sym: "⌂" },
  building: { col: "#d8b060", sym: "⚒" },
  mourning: { col: "#9a8aa8", sym: "✝" },
  decaying: { col: "#e07a6a", sym: "⚠" },
  empty: { col: "#8a8a8a", sym: "○" },
};

let styled = false;
function style() {
  if (styled) return;
  styled = true;
  const st = document.createElement("style");
  st.textContent = `
#dashboard:not([data-tab="haeuser"]) #dashHaeuser { display: none !important; }
#dashHaeuser { margin: 0 !important; padding: 12px 20px 8px; font: 400 13px/1.45 var(--sans) !important; overflow-y: auto; min-height: 0; }
#dashHaeuser .hsum { margin: 6px 0 4px; }
#dashHaeuser .hrow { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin: 4px 0; }
#dashHaeuser .hk { min-width: 64px; color: var(--dim); font: 600 11.5px var(--sans); text-transform: uppercase; letter-spacing: .04em; }
#dashHaeuser .hchip { padding: 1px 9px; border-radius: 10px; background: rgba(255,255,255,.06); border: 1px solid rgba(236,200,120,.16); font-size: 12px; white-space: nowrap; }
#dashHaeuser .hchip b { margin-left: 4px; color: #f0d890; font-variant-numeric: tabular-nums; }
#dashHaeuser .hgroup h4 { margin: 14px 0 4px; font: 600 12px var(--sans); text-transform: uppercase; letter-spacing: .04em; }
#dashHaeuser .hgrid { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 10px; }
#dashHaeuser .hcard { display: flex; gap: 10px; padding: 8px 10px; border-radius: 8px; background: rgba(255,236,190,.05); border: 1px solid rgba(236,200,120,.18); min-width: 0; }
#dashHaeuser .hcard.st-empty { opacity: .6; }
#dashHaeuser .hpic { position: relative; flex: 0 0 58px; height: 58px; display: flex; align-items: center; justify-content: center; border-radius: 8px; background: rgba(0,0,0,.28); }
#dashHaeuser .hbadge { position: absolute; right: -6px; top: -6px; width: 20px; height: 20px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 11px; line-height: 1; color: #1a1410; background: var(--c); }
#dashHaeuser .hbody { min-width: 0; flex: 1; }
#dashHaeuser .hh { font: 600 14px/1.3 var(--serif); }
#dashHaeuser .hm { font-size: 12px; }
#dashHaeuser .hcond { height: 4px; border-radius: 2px; background: rgba(0,0,0,.35); overflow: hidden; margin: 3px 0 4px; }
#dashHaeuser .hcond span { display: block; height: 100%; background: #d8b060; }
#dashHaeuser .hp { display: flex; align-items: center; gap: 7px; margin: 4px 0 0; min-width: 0; }
#dashHaeuser .hav { flex: 0 0 30px; width: 30px; height: 30px; border-radius: 50%; overflow: hidden; display: flex; align-items: center; justify-content: center; font-weight: 600; color: #1a1410; border: 2px solid rgba(236,200,120,.5); }
#dashHaeuser .hav.ag-child { border-color: #e8d890; }
#dashHaeuser .hav.ag-youth { border-color: #a8d0a0; }
#dashHaeuser .hav.ag-elder { border-color: #b0b0c8; }
#dashHaeuser .hav img { width: 100%; height: 100%; object-fit: cover; }
#dashHaeuser .hpt { min-width: 0; font-size: 12.5px; line-height: 1.3; }
#dashHaeuser .hpt a { cursor: pointer; text-decoration: underline dotted; }
#dashHaeuser .hsx.f { color: #f0a0c0; }
#dashHaeuser .hsx.m { color: #90c0f0; }
`;
  document.head.appendChild(st);
}

function condWord(c: number) { return HT.cond[c > 0.85 ? 0 : c > 0.65 ? 1 : c > 0.45 ? 2 : c > 0.25 ? 3 : 4]!; }

function avatar(p: HaeuserPerson, tip: string) {
  const info = S.infos.get(p.id);
  const url = info ? portrait(info, S.time?.season ?? "summer", S.time?.year ?? 0) : null;
  const shirt = info?.look.shirt ?? "#6a5a40";
  return `<span class="hav ag-${p.group}" style="background:${shirt}" title="${tip}">${url ? `<img src="${url}" alt="">` : esc(p.name.charAt(0))}</span>`;
}

function person(p: HaeuserPerson) {
  const role = T.roles[p.role], job = jobName(p.job, p.sex);
  return `<div class="hp">${avatar(p, esc(T.personTip(p.name, p.age, role, job)))}` +
    `<span class="hpt"><a data-agent="${p.id}">${esc(p.name)}</a> <span class="dim">(${p.age}, ${esc(role)})</span>` +
    `<br><span class="hsx ${p.sex}" title="${T.sexTip[p.sex]}">${p.sex === "f" ? "♀" : "♂"}</span> <span class="dim">${esc(job)}</span></span></div>`;
}

function card(h: HaeuserHouse) {
  const st = STATUS[h.status];
  const pct = Math.round(h.condition * 100);
  const built = h.built ? HT.builtIn(h.built) : HT.beforeChronicle;
  return `<div class="hcard st-${h.status}" title="${esc(T.statusTip[h.status])}">` +
    `<div class="hpic" title="${esc(HT.family)}: ${esc(h.family ?? "–")}">` +
    `<span style="color:${st.col}">${ico("house", "", 34)}</span>` +
    `<span class="hbadge" style="--c:${st.col}" title="${esc(T.status[h.status])}: ${esc(T.statusTip[h.status])}">${st.sym}</span></div>` +
    `<div class="hbody">` +
    `<div class="hh">${esc(h.name)}</div>` +
    `<div class="hm dim">${esc(HT.built)}: ${esc(built)} · ${esc(condWord(h.condition))}</div>` +
    `<div class="hcond" title="${esc(T.condTip(pct))}"><span style="width:${pct}%"></span></div>` +
    (h.people.length ? h.people.map(person).join("") : `<div class="dim">${esc(T.nobody)}</div>`) +
    `</div></div>`;
}

function chip(label: string, n: number, tip = "") {
  return `<span class="hchip" title="${esc(tip)}">${label} <b>${n}</b></span>`;
}

function summary(v: HaeuserView) {
  const houses = STATUS_ORDER.reduce((n, k) => n + v.houseCount[k], 0);
  const statuses = STATUS_ORDER.filter((k) => v.houseCount[k]).map((k) =>
    chip(`<span style="color:${STATUS[k].col}">${STATUS[k].sym}</span> ${esc(T.status[k])}`, v.houseCount[k], T.statusTip[k])).join("");
  const people = chip(T.people, v.people) + chip(`<span class="hsx f">♀</span> ${esc(T.women)}`, v.sex.f, T.women) +
    chip(`<span class="hsx m">♂</span> ${esc(T.men)}`, v.sex.m, T.men) +
    AGE_ORDER.map((k) => chip(esc(T.ages[k]), v.ages[k], T.agesTip[k])).join("");
  const roles = ROLE_ORDER.filter((r) => v.roles[r]).map((r) => chip(esc(T.roles[r]), v.roles[r], T.roles[r])).join("");
  return `<div class="hsum">` +
    `<div class="hrow"><span class="hk">${esc(T.houses)}</span>${chip(esc(T.houses), houses)}${statuses}</div>` +
    `<div class="hrow"><span class="hk">${esc(T.people)}</span>${people}</div>` +
    (roles ? `<div class="hrow"><span class="hk">${esc(T.rolesHead)}</span>${roles}</div>` : "") +
    `</div>`;
}

/** tab "Houses" in the overview */
export function drawHaeuser(dash: HTMLElement, v: HaeuserView | undefined, onAgent?: (id: string) => void) {
  let box = dash.querySelector<HTMLElement>("#dashHaeuser");
  if (!v) { if (box) box.style.display = "none"; return; }
  style();
  if (!box) {
    box = document.createElement("div");
    box.id = "dashHaeuser";
    dash.insertBefore(box, dash.querySelector("#dashFoot"));
    box.addEventListener("click", (e) => { const a = (e.target as HTMLElement).closest("[data-agent]") as HTMLElement | null; if (a?.dataset.agent) onAgent?.(a.dataset.agent); });
  }
  box.style.display = "";
  if (box.matches(":hover") && performance.now() - lastDash < 4000) return; // let clicks land
  const groups = STATUS_ORDER.filter((k) => v.houseCount[k]).map((k) =>
    `<div class="hgroup"><h4 style="color:${STATUS[k].col}">${STATUS[k].sym} ${esc(T.groupHead(T.status[k], v.houseCount[k]))}</h4>` +
    `<div class="hgrid">${v.houses.filter((h) => h.status === k).map(card).join("")}</div></div>`).join("");
  const html = `<div class="dd">${esc(T.head)}</div>` + summary(v) + (groups || `<div class="dim">${esc(T.noHouses)}</div>`);
  if (html === lastHtml) return; // only touch the DOM when something changed (keeps links clickable)
  lastHtml = html; lastDash = performance.now();
  box.innerHTML = html;
}
let lastDash = 0, lastHtml = "";
