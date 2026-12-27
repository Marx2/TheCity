// [Search] find a villager (or a building) by name: topbar button, "/" or Ctrl+F.
// Picking a person selects them, flies the camera there and turns on "follow".
import { S } from "./state.ts";
import { job } from "./labels.ts";
import { LANG, LOCALE } from "../shared/i18n.ts";
import { T } from "./text/suche.ts";

type Hit = { kind: "agent" | "building" | "dead"; id: string; name: string; sub: string; score: number };

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss");

export function initSuche(opts: { onAgent: (id: string) => void; onBuilding: (id: string) => void; icon: string }) {
  const btn = document.createElement("button");
  btn.id = "sucheBtn"; btn.className = "tb"; btn.title = T.btnTitle;
  btn.innerHTML = opts.icon + `<span class="tl">${T.btnLabel}</span>`;
  const top = document.getElementById("topbar")!, spacer = top.querySelector(".spacer");
  spacer ? spacer.after(btn) : top.appendChild(btn);

  const box = document.createElement("div");
  box.id = "suche";
  box.innerHTML = `<input id="sucheIn" type="search" placeholder="${T.placeholder}" autocomplete="off" spellcheck="false"><div id="sucheList"></div><div class="sucheHint">${T.hint}</div>`;
  document.body.appendChild(box);
  const inp = box.querySelector("input")!, list = box.querySelector("#sucheList") as HTMLElement;
  let hits: Hit[] = [], cur = 0;

  const open = () => { box.classList.add("open"); btn.classList.add("on"); inp.value = ""; render(); inp.focus(); };
  const close = () => { box.classList.remove("open"); btn.classList.remove("on"); inp.blur(); };
  btn.onclick = () => (box.classList.contains("open") ? close() : open());

  function search(q: string): Hit[] {
    const f = fold(q.trim());
    if (!f) return [];
    const words = f.split(/\s+/);
    const out: Hit[] = [];
    const year = S.time?.year ?? 0;
    for (const id of S.agents.keys()) {
      const info = S.infos.get(id); if (!info) continue;
      const jb = job(info.job, info.sex) ?? "";
      const hay = fold(`${info.name} ${jb}`);
      if (!words.every((w) => hay.includes(w))) continue;
      const nm = fold(info.name), last = nm.split(" ").pop() ?? "";
      const score = nm.startsWith(f) ? 0 : last.startsWith(words[0]!) ? 1 : nm.includes(f) ? 2 : 3;
      out.push({ kind: "agent", id, name: info.name, sub: T.subAgent(jb, year - info.birthYear), score });
    }
    for (const d of S.dead.values()) { // [Search] the departed: shown greyed, click goes to the graveyard
      if (S.agents.has(d.id)) continue;
      const jb = job(d.job, d.sex) ?? "";
      if (!words.every((w) => fold(`${d.name} ${jb}`).includes(w))) continue;
      const left = T.leftCause.test(d.cause); // moved away, not dead
      out.push({ kind: "dead", id: d.id, name: (left ? "↗ " : "† ") + d.name, sub: left ? T.subLeft(d.cause, d.deathYear) : T.subDead(d.deathYear, d.age, d.cause), score: 5 + (fold(d.name).startsWith(f) ? 0 : 1) });
    }
    for (const b of S.buildings) {
      const nm = (b as { name?: string }).name; if (!nm) continue;
      const hay = fold(nm);
      if (!words.every((w) => hay.includes(w))) continue;
      out.push({ kind: "building", id: b.id, name: nm, sub: T.building, score: 4 });
    }
    return out.sort((x, y) => x.score - y.score || x.name.localeCompare(y.name, LOCALE[LANG])).slice(0, 16);
  }
  function render() {
    hits = search(inp.value); cur = 0;
    if (!inp.value.trim()) { list.innerHTML = `<div class="sucheEmpty">${T.typeName(S.agents.size)}</div>`; return; }
    if (!hits.length) { list.innerHTML = `<div class="sucheEmpty">${T.nobody}</div>`; return; }
    list.innerHTML = "";
    hits.forEach((h, i) => {
      const row = document.createElement("div");
      row.className = "sucheRow" + (h.kind === "dead" ? " dead" : "") + (i === 0 ? " cur" : "");
      const n = document.createElement("span"); n.className = "sn"; n.textContent = h.name; // textContent: names never become HTML
      const s = document.createElement("span"); s.className = "ss"; s.textContent = h.sub;
      row.append(n, s);
      row.onmousedown = (e) => { e.preventDefault(); go(h); };
      list.appendChild(row);
    });
  }
  function mark() { [...list.children].forEach((c, i) => c.classList.toggle("cur", i === cur)); (list.children[cur] as HTMLElement | undefined)?.scrollIntoView({ block: "nearest" }); }
  function go(h: Hit) {
    close();
    if (h.kind === "agent") opts.onAgent(h.id);
    else if (h.kind === "building") opts.onBuilding(h.id);
    else { const g = S.buildings.find((b) => b.kind === "graveyard"); if (g) opts.onBuilding(g.id); }
  }

  inp.addEventListener("input", render);
  inp.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { close(); e.preventDefault(); }
    else if (e.key === "ArrowDown") { cur = Math.min(hits.length - 1, cur + 1); mark(); e.preventDefault(); }
    else if (e.key === "ArrowUp") { cur = Math.max(0, cur - 1); mark(); e.preventDefault(); }
    else if (e.key === "Enter" && hits[cur]) { go(hits[cur]!); e.preventDefault(); }
    e.stopPropagation(); // typing must not move the camera or toggle the speed
  });
  inp.addEventListener("blur", () => setTimeout(() => { if (document.activeElement !== inp) close(); }, 150));
  window.addEventListener("keydown", (e) => {
    const t = e.target as HTMLElement;
    if (t.tagName === "INPUT" || t.tagName === "TEXTAREA") return;
    if (e.key === "/" || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "f")) { e.preventDefault(); open(); }
  }, true);
}
