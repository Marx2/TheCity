// DOM HUD: top bar, agent panel, chronicle, god mode, dashboard, minimap.
import type { ChronicleEntry, ClientMsg, Stats } from "../shared/protocol.ts";
import { ACTIVITY, CARRY, EMOTION, GOD, KIND_COLOR, KIND_LABEL, SEASON, job } from "./labels.ts";
import { cam, clampCam } from "./renderer.ts";
import { EMO_COLOR } from "./sprites.ts";
import { S } from "./state.ts";
import { T, pad2 } from "./util.ts";
import { T as TX } from "./text/ui.ts";

const $ = <E extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as E;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

let send: (m: ClientMsg) => void = () => {};
export function setSender(fn: (m: ClientMsg) => void) { send = fn; }

const SPEEDS: [number, string][] = [[0, "❚❚"], [1, "1×"], [10, "10×"], [60, "60×"], [600, "600×"]];

export function initUI() {
  // speed buttons
  const sp = $("speed");
  for (const [v, l] of SPEEDS) {
    const b = document.createElement("button");
    b.textContent = l; b.dataset.speed = String(v);
    b.title = v === 0 ? TX.legacy.speedPause : TX.legacy.speedTitle(l);
    b.onclick = () => send({ type: "setSpeed", speed: v });
    sp.appendChild(b);
  }
  // god mode
  const gp = $("godPanel");
  for (const g of GOD) {
    const b = document.createElement("button");
    b.textContent = g.label; b.title = g.tip;
    b.onclick = () => {
      send({ type: "god", event: g.ev });
      if (g.ev === "storm") S.rainUntil = performance.now() + 60000;
      b.classList.add("flash"); setTimeout(() => b.classList.remove("flash"), 600);
    };
    gp.appendChild(b);
  }
  $("godBtn").onclick = () => { gp.classList.toggle("open"); $("godBtn").classList.toggle("on"); };
  $("dashBtn").onclick = () => { $("dashboard").classList.toggle("open"); $("dashBtn").classList.toggle("on"); drawDashboard(); };
  $("dashClose").onclick = () => { $("dashboard").classList.remove("open"); $("dashBtn").classList.remove("on"); };
  $("chronToggle").onclick = () => $("chronicle").classList.toggle("collapsed");
  $("panelClose").onclick = () => select(null);
  $("followBtn").onclick = () => { S.follow = !S.follow; $("followBtn").classList.toggle("on", S.follow); };

  // minimap click
  const mm = $<HTMLCanvasElement>("minimap");
  const jump = (e: MouseEvent) => {
    if (!S.map) return;
    const r = mm.getBoundingClientRect();
    cam.x = ((e.clientX - r.left) / r.width) * S.map.width * T;
    cam.y = ((e.clientY - r.top) / r.height) * S.map.height * T;
    S.follow = false; $("followBtn").classList.remove("on");
    clampCam();
  };
  mm.addEventListener("mousedown", (e) => { jump(e); const mv = (ev: MouseEvent) => jump(ev); addEventListener("mousemove", mv); addEventListener("mouseup", () => removeEventListener("mousemove", mv), { once: true }); e.stopPropagation(); });

  $("chronList").addEventListener("click", (e) => {
    const li = (e.target as HTMLElement).closest("li[data-agent]") as HTMLElement | null;
    if (li?.dataset.agent) select(li.dataset.agent, true);
  });
  $("panel").addEventListener("click", (e) => {
    const a = (e.target as HTMLElement).closest("[data-agent]") as HTMLElement | null;
    if (a?.dataset.agent) select(a.dataset.agent, true);
  });
  $("pMem").addEventListener("click", (e) => {
    if ((e.target as HTMLElement).closest("[data-memall]")) { memAll = !memAll; updateDetail(); }
  });
}

/** all memories of the selected villager instead of the newest 12 (for testing); reset when another villager is selected */
let memAll = false, memAllId = "";
/** CSS class of a memory row by importance (0–100): p1 crucial … p4 minor */
const memClass = (importance: number) => (importance >= 75 ? "p1" : importance >= 50 ? "p2" : importance >= 25 ? "p3" : "p4");

export function setConnected(ok: boolean) {
  $("banner").classList.toggle("show", !ok);
}

export function select(id: string | null, center = false) {
  S.selected = id;
  S.detail = null;
  if (!id || !S.agents.has(id)) {
    if (id && S.infos.has(id)) { /* dead agent: show nothing interactive */ }
    S.selected = id && S.agents.has(id) ? id : null;
    $("panel").classList.toggle("open", !!S.selected);
    S.follow = false; $("followBtn").classList.remove("on");
    return;
  }
  $("panel").classList.add("open");
  send({ type: "inspect", id });
  if (center) {
    const a = S.agents.get(id)!;
    cam.x = a.x * T; cam.y = a.y * T;
  }
  updatePanel(true);
}

// ---------------------------------------------------------------- top bar
export function updateTopbar() {
  const t = S.time, s = S.stats;
  if (t) {
    $("date").textContent = TX.legacy.date(t.year, t.day, SEASON[t.season], `${pad2(Math.floor(t.minute / 60))}:${pad2(Math.floor(t.minute % 60))}`);
    for (const b of $("speed").querySelectorAll("button")) b.classList.toggle("on", Number((b as HTMLElement).dataset.speed) === t.speed);
  }
  if (s) {
    $("stats").innerHTML = [
      chip(TX.legacy.chip.population, String(s.population), "👥"),
      chip(TX.legacy.chip.mood, TX.mood(s.avgMood), "", moodColor(s.avgMood)),
      chip(TX.legacy.chip.stores, String(Math.round(s.food)), ""),
      chip(TX.legacy.chip.coins, String(Math.round(s.wealth)), ""),
      chip(TX.legacy.chip.diversity, `${Math.round(s.diversity * 100)}%`, ""),
      chip(TX.legacy.chip.knowledge, String(s.knowledge), ""),
    ].join("");
  }
}
const chip = (k: string, v: string, _i: string, col?: string) =>
  `<span class="chip"><span class="k">${k}</span><span class="v"${col ? ` style="color:${col}"` : ""}>${esc(v)}</span></span>`;
const moodColor = (m: number) => (m > 0.1 ? "#a8e08a" : m > -0.15 ? "#f0e0a0" : "#f09080");

// ---------------------------------------------------------------- agent panel
function bar(label: string, v: number, col: string, title = "") {
  const pct = Math.round(Math.max(0, Math.min(1, v)) * 100);
  return `<div class="bar" title="${esc(title || `${pct}%`)}"><span class="bl">${label}</span><span class="bt"><span class="bf" style="width:${pct}%;background:${col}"></span></span></div>`;
}
function biBar(label: string, v: number, title = "") {
  // -1..1 centred
  const p = Math.round(Math.abs(v) * 50);
  const left = v < 0 ? 50 - p : 50;
  const col = v >= 0 ? "#8fd08a" : "#e07a6a";
  return `<div class="bar" title="${esc(title)}"><span class="bl">${label}</span><span class="bt bi"><span class="bf" style="left:${left}%;width:${p}%;background:${col}"></span></span></div>`;
}

let lastDetailReq = 0;
export function updatePanel(force = false) {
  const id = S.selected;
  if (!id) return;
  const a = S.agents.get(id);
  if (!a) { select(null); return; }
  const now = performance.now();
  if (now - lastDetailReq > 5000) { lastDetailReq = now; send({ type: "inspect", id }); }
  const { info, st } = a;
  const age = S.detail?.id === id ? S.detail.age : (S.time?.year ?? 0) - info.birthYear;
  $("pName").textContent = info.name;
  $("pSub").textContent = TX.sub(job(info.job, info.sex), age, !!st.inside, st.inside ? S.buildingById.get(st.inside)?.name : undefined);
  $("pSwatch").style.background = info.look.shirt;
  const pretend = st.emotion !== st.shown;
  $("pNow").innerHTML = `
    <div class="intent">${TX.quote(esc(st.intent))}</div>
    <div class="row"><span class="tag">${ACTIVITY[st.activity]}</span>${st.carrying ? `<span class="tag">${TX.carrying(CARRY[st.carrying])}</span>` : ""}</div>
    <div class="emo">
      <span class="emoDot" style="background:${EMO_COLOR[st.emotion]}"></span>${TX.legacy.feels} <b>${EMOTION[st.emotion]}</b>
      <span class="emoDot" style="background:${EMO_COLOR[st.shown]};margin-left:10px"></span>${TX.legacy.shows} <b>${EMOTION[st.shown]}</b>
      ${pretend ? `<span class="pretend">${TX.pretend}</span>` : ""}
    </div>
    ${bar(TX.need.intensity, st.intensity, EMO_COLOR[st.emotion])}
    ${biBar(TX.need.mood, st.mood, st.mood.toFixed(2))}
    ${st.say ? `<div class="say">${TX.quote(esc(st.say.text))}${st.say.to && S.infos.get(st.say.to) ? ` <span class="to">→ <a data-agent="${st.say.to}">${esc(S.infos.get(st.say.to)!.name)}</a></span>` : ""}</div>` : ""}
  `;
  $("pNeeds").innerHTML =
    bar(TX.need.hunger, st.needs.hunger, "#e0a050") +
    bar(TX.need.energy, st.needs.energy, "#7ac0e0") +
    bar(TX.need.loneliness, st.needs.social, "#d090d0") +
    bar(TX.legacy.bored, st.needs.curiosity, "#60d0c8") +
    bar(TX.need.conscience, st.needs.faith, "#c0b0f0", TX.need.conscienceTip);
  if (force || !$("pTemp").innerHTML) {
    const t = info.temperament;
    $("pTemp").innerHTML =
      bar(TX.temp.curiosity, t.curiosity, "#60d0c8") +
      bar(TX.temp.anxiety, t.anxiety, "#a080d0") +
      bar(TX.temp.sociability, t.sociability, "#f0a0c0") +
      bar(TX.temp.stubbornness, t.stubbornness, "#c09060") +
      bar(TX.temp.conscience, info.conscience, "#e8e0b0", TX.temp.conscienceTip);
  }
}

export function updateDetail() {
  const d = S.detail;
  if (!d || d.id !== S.selected) return;
  if (d.id !== memAllId) { memAllId = d.id; memAll = false; }
  const memRow = d.memories.length > 12 ? `<li class="memMore"><button type="button" data-memall>${memAll ? TX.memLess : TX.memMore(d.memories.length - 12)}</button></li>` : "";
  $("pMem").innerHTML = d.memories.length ? (memAll ? d.memories : d.memories.slice(0, 12)).map((m) => `<li class="${memClass(m.importance)}">${esc(m.text)}</li>`).join("") + memRow : `<li class="dim">${TX.noMemories}</li>`;
  $("pRel").innerHTML = d.relationships.length
    ? d.relationships.slice(0, 10).map((r) => `<li><a data-agent="${r.id}">${esc(r.name)}</a> <span class="dim">${esc(r.label)}</span>${biBar("", r.affinity, r.affinity.toFixed(2))}</li>`).join("")
    : `<li class="dim">${TX.nobody}</li>`;
  $("pBel").innerHTML = d.beliefs.length ? d.beliefs.map((b) => biBar(esc(TX.beliefs[b.topic] ?? b.topic), b.value, b.value.toFixed(2))).join("") : `<div class="dim">—</div>`;
}

// ---------------------------------------------------------------- chronicle
export function renderChronicle() {
  $("chronList").innerHTML = S.chronicle.slice(0, 200).map(chronItem).join("");
  $("chronCount").textContent = String(S.chronicle.length);
}
export function addChronicle(e: ChronicleEntry) {
  S.chronicle.unshift(e);
  const ul = $("chronList");
  ul.insertAdjacentHTML("afterbegin", chronItem(e));
  const first = ul.firstElementChild as HTMLElement | null;
  first?.classList.add("new");
  while (ul.children.length > 200) ul.lastElementChild!.remove();
  $("chronCount").textContent = String(S.chronicle.length);
  if (TX.storm2d.test(e.text)) S.rainUntil = performance.now() + 60000;
}
function chronItem(e: ChronicleEntry) {
  const first = e.agentIds.find((id) => S.infos.has(id));
  return `<li${first ? ` data-agent="${first}"` : ""}><span class="ck" style="background:${KIND_COLOR[e.kind]}" title="${KIND_LABEL[e.kind]}"></span><span class="cd">${TX.chronDate2d(e.year, e.day)}</span> ${esc(e.text)}</li>`;
}

// ---------------------------------------------------------------- dashboard
const SERIES: { key: keyof Stats; label: string; col: string; fmt: (v: number) => string; range?: [number, number] }[] = [
  { key: "population", label: TX.series.population, col: "#f0e0a0", fmt: (v) => String(Math.round(v)) },
  { key: "avgMood", label: TX.series.avgMood, col: "#a8e08a", fmt: (v) => v.toFixed(2), range: [-1, 1] },
  { key: "avgFaith", label: TX.series.avgFaith, col: "#c0b0f0", fmt: (v) => `${Math.round(v * 100)}%`, range: [0, 1] },
  { key: "food", label: TX.series.food, col: "#e0a050", fmt: (v) => String(Math.round(v)) },
  { key: "wealth", label: TX.series.wealth, col: "#f0c838", fmt: (v) => String(Math.round(v)) },
  { key: "diversity", label: TX.series.diversity, col: "#60d0c8", fmt: (v) => `${Math.round(v * 100)}%`, range: [0, 1] },
  { key: "knowledge", label: TX.legacy.series.knowledge, col: "#80c0ff", fmt: (v) => String(Math.round(v)) },
  { key: "deaths", label: TX.series.deaths, col: "#a0a0b8", fmt: (v) => String(Math.round(v)) },
];

export function initDashboard() {
  const grid = $("dashGrid");
  grid.innerHTML = SERIES.map((s) => `<div class="spark"><div class="sh"><span>${s.label}</span><b id="sv_${s.key}">–</b></div><canvas id="sc_${s.key}" width="300" height="64"></canvas></div>`).join("");
}

export function drawDashboard() {
  if (!$("dashboard").classList.contains("open")) return;
  const h = S.hist;
  for (const s of SERIES) {
    const c = $<HTMLCanvasElement>(`sc_${s.key}`);
    const x = c.getContext("2d")!;
    x.clearRect(0, 0, c.width, c.height);
    const vals = h.map((p) => p.s[s.key] as number);
    const cur = vals[vals.length - 1];
    $(`sv_${s.key}`).textContent = cur === undefined ? "–" : s.fmt(cur);
    if (vals.length < 2) continue;
    let lo = s.range?.[0] ?? Math.min(...vals), hi = s.range?.[1] ?? Math.max(...vals);
    if (!s.range) { const span = Math.max(1, Math.abs(hi) * 0.15); if (hi - lo < span) { const m = (hi + lo) / 2; hi = m + span / 2; lo = m - span / 2; } }
    const W = c.width, H = c.height, pad = 4;
    const px = (i: number) => (i / (vals.length - 1)) * (W - 2 * pad) + pad;
    const py = (v: number) => H - pad - ((v - lo) / (hi - lo)) * (H - 2 * pad);
    if (s.range && s.range[0] < 0) { x.strokeStyle = "rgba(255,255,255,0.15)"; x.beginPath(); x.moveTo(0, py(0)); x.lineTo(W, py(0)); x.stroke(); }
    x.beginPath();
    vals.forEach((v, i) => (i ? x.lineTo(px(i), py(v)) : x.moveTo(px(i), py(v))));
    x.strokeStyle = s.col; x.lineWidth = 1.6; x.stroke();
    x.lineTo(px(vals.length - 1), H); x.lineTo(px(0), H); x.closePath();
    x.fillStyle = s.col + "22"; x.fill();
  }
  const s = S.stats;
  if (s) $("dashFoot").textContent = TX.legacy.dashFoot(s.births, s.deaths, h.length);
}

// ---------------------------------------------------------------- minimap
let mmBase: HTMLCanvasElement | null = null;
export function resetMinimap() { mmBase = null; }
export function drawMinimap(vw: number, vh: number) {
  const mm = $<HTMLCanvasElement>("minimap");
  if (!S.map || !S.terrain) return;
  const W = mm.width, H = Math.round((W * S.map.height) / S.map.width);
  if (mm.height !== H) mm.height = H;
  const x = mm.getContext("2d")!;
  if (!mmBase) {
    mmBase = document.createElement("canvas");
    mmBase.width = W; mmBase.height = H;
    const b = mmBase.getContext("2d")!;
    b.imageSmoothingEnabled = true;
    b.drawImage(S.terrain.canvas, 0, 0, W, H);
    const sx = W / (S.map.width * T), sy = H / (S.map.height * T);
    for (const bd of S.buildings) {
      b.fillStyle = bd.kind === "church" ? "#f4f0e8" : bd.kind === "graveyard" ? "#7a7a7a" : "#8c3d2c";
      b.fillRect(bd.x * T * sx, bd.y * T * sy, Math.max(2, bd.w * T * sx), Math.max(2, bd.h * T * sy));
    }
  }
  x.drawImage(mmBase, 0, 0);
  const sx = W / (S.map.width * T), sy = H / (S.map.height * T);
  for (const a of S.agents.values()) {
    if (a.st.inside) continue;
    x.fillStyle = a.info.id === S.selected ? "#ffe060" : EMO_COLOR[a.st.shown];
    x.fillRect(a.x * T * sx - 1, a.y * T * sy - 1, 2, 2);
  }
  const z = cam.z;
  x.strokeStyle = "#fff8e0"; x.lineWidth = 1;
  x.strokeRect((cam.x - vw / 2 / z) * sx, (cam.y - vh / 2 / z) * sy, (vw / z) * sx, (vh / z) * sy);
}
