// [Angel/Demon] client side of server/seelen.ts: god-mode buttons, the "Scales of Souls" box in the
// overview (balance needle, history curve, per-villager leaning) and the soul line in the agent panel.
import type { AgentDetail, GodEvent, SeelenView } from "../shared/protocol.ts";
import { T } from "./text/seelen.ts";

export const GOD_SEELEN: { ev: GodEvent; label: string; tip: string }[] = (["fig_engel", "fig_daemon", "seelen_raffael", "seelen_bartimaeus"] as const).map((ev) => ({ ev, ...T.god[ev] }));

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const LIGHT = "#f2dc8a", SHADOW = "#c0504a";

let styled = false;
function style() {
  if (styled) return;
  styled = true;
  const st = document.createElement("style");
  st.textContent = `
#dashSeelen { margin: 10px 2px 4px; font-size: 12px; }
#dashSeelen .dd { font-weight: 600; margin-bottom: 6px; }
#dashSeelen .dgrid { display: grid; grid-template-columns: max-content 1fr; gap: 3px 12px; margin-top: 6px; }
#dashSeelen .k { color: var(--dim); }
#dashSeelen .dproj { display: flex; flex-wrap: wrap; gap: 4px; align-items: center; margin-top: 4px; }
#dashSeelen .sw { position: relative; height: 20px; margin: 8px 0 8px; border-radius: 10px; box-shadow: inset 0 1px 3px rgba(0,0,0,.5); background: linear-gradient(90deg, ${SHADOW}55, #ffffff10 50%, ${LIGHT}55); }
#dashSeelen .sw i { position: absolute; top: -3px; width: 4px; height: 24px; margin-left: -2px; border-radius: 2px; background: #fff; box-shadow: 0 0 6px #fff8; }
#dashSeelen .sw span { position: absolute; top: 3px; font: 700 11px/1 var(--sans); opacity: .9; }
#dashSeelen canvas { width: 100%; height: 64px; display: block; margin: 8px 0; background: rgba(0,0,0,.2); border-radius: 8px; }
#dashSeelen .dots { display: flex; flex-wrap: wrap; gap: 2px; margin: 4px 0; }
#dashSeelen .dots b { width: 11px; height: 11px; box-shadow: 0 0 0 1px rgba(0,0,0,.5); border-radius: 50%; display: inline-block; cursor: default; }
#dashSeelen .meet { font-size: 13.5px; font-style: italic; opacity: .85; margin-top: 4px; line-height: 1.35; }
#pSeele { font: 400 12px/1.5 var(--sans); margin: 8px 0 2px; color: var(--dim); }
#pSeele:empty { display: none; }
#pSeele .sl { margin-bottom: 2px; }
#pSeele .sb { display: inline-block; width: 74px; height: 7px; border-radius: 4px; vertical-align: middle; margin: 0 10px 0 4px; background: rgba(0,0,0,.4); overflow: hidden; box-shadow: inset 0 1px 2px rgba(0,0,0,.5); }
#pSeele .sb span { display: block; height: 100%; }
#pSeele .sn { display: inline-block; margin: 3px 4px 0 0; padding: 1px 8px; border-radius: 6px; background: rgba(255,240,210,.08); border: 1px solid rgba(236,200,120,.18); color: var(--text); }
`;
  document.head.appendChild(st);
}

/** dot colour for a lean -1 (shadow) … +1 (light) */
function leanCol(l: number) {
  const t = Math.max(-1, Math.min(1, l * 2.5));
  const mix = (a: number[], b: number[], k: number) => a.map((v, i) => Math.round(v + (b[i]! - v) * k));
  const mid = [150, 150, 150], li = [242, 220, 138], sh = [192, 80, 74];
  const c = t >= 0 ? mix(mid, li, t) : mix(mid, sh, -t);
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

export function drawSeelen(dash: HTMLElement, v: SeelenView | undefined) {
  let box = dash.querySelector<HTMLElement>("#dashSeelen");
  if (!v) { if (box) box.style.display = "none"; return; }
  style();
  if (!box) {
    box = document.createElement("div");
    box.id = "dashSeelen";
    dash.insertBefore(box, dash.querySelector("#dashFoot"));
  }
  box.style.display = "";
  const pos = 50 + v.balance * 50;
  const who = (f: SeelenView["raffael"] | SeelenView["bartimaeus"], role: string) => f ? T.whoLine(esc(f.name), role, !!f.here, f.note ? esc(f.note) : undefined) : T.notArrived(role);
  const deeds = Object.entries(v.deeds).filter(([, n]) => n > 0).map(([k, n]) => `<span class="tag"><b>${n}</b> ${esc(k)}</span>`).join(" ");
  const dots = v.per.map(([, name, l, s]) => `<b style="background:${leanCol(l - s)}" title="${T.dotTitle(esc(name), l.toFixed(2), s.toFixed(2))}"></b>`).join("");
  box.innerHTML = `<div class="dd">${T.dashHead} <span class="dim">${T.dashHeadNote}</span></div>` +
    `<div class="sw"><span style="left:6px">Bartimäus</span><span style="right:6px">Raffael</span><i style="left:${pos.toFixed(1)}%"></i></div>` +
    `<div class="dgrid">` +
    `<span class="k">${T.scales}</span><span>${T.scalesLine(`${v.balance >= 0 ? "+" : ""}${v.balance.toFixed(2)}`, v.light.toFixed(2), v.shadow.toFixed(2))}</span>` +
    `<span class="k">${T.souls}</span><span>${T.soulsLine(v.counts.licht, v.counts.mitte, v.counts.schatten)}</span>` +
    `<span class="k">${T.conscience}</span><span>${T.conscienceLine(Math.round(v.conscience * 100), Math.round(v.dark * 100))}</span>` +
    `<span class="k">${T.angel}</span><span>${who(v.raffael, T.rolePilgrim)}${v.raffael ? T.power(Math.round(v.raffael.kraft * 100)) : ""}</span>` +
    `<span class="k">${T.demon}</span><span>${who(v.bartimaeus, T.roleTrader)}</span>` +
    (v.rumours.length ? `<span class="k">${T.rumours}</span><span>${v.rumours.map(esc).join(" · ")}</span>` : "") +
    `</div><canvas width="300" height="54"></canvas>` +
    (dots ? `<div class="dots">${dots}</div>` : "") +
    (deeds ? `<div class="dproj">${deeds}</div>` : "") +
    (v.lastMeeting ? `<div class="meet">${T.lastMeeting(esc(v.lastMeeting))}</div>` : "");
  // history curve of the balance (−1 … +1, zero line in the middle)
  const c = box.querySelector("canvas")!, x = c.getContext("2d")!;
  const W = c.width, H = c.height, h = v.hist;
  x.clearRect(0, 0, W, H);
  x.strokeStyle = "rgba(255,255,255,0.15)"; x.beginPath(); x.moveTo(0, H / 2); x.lineTo(W, H / 2); x.stroke();
  if (h.length >= 2) {
    const span = Math.max(0.1, ...h.map((q) => Math.abs(q))) * 1.15;
    const px = (i: number) => (i / (h.length - 1)) * (W - 8) + 4, py = (q: number) => H / 2 - (q / span) * (H / 2 - 4);
    const grad = x.createLinearGradient(0, 0, 0, H); grad.addColorStop(0, LIGHT); grad.addColorStop(1, SHADOW);
    x.beginPath(); h.forEach((q, i) => (i ? x.lineTo(px(i), py(q)) : x.moveTo(px(i), py(q))));
    x.strokeStyle = grad; x.lineWidth = 1.8; x.stroke();
  }
}

/** one line in the agent panel (below the figure badge): how much light / shadow this soul carries */
export function renderSeele(d: AgentDetail) {
  style();
  let el = document.getElementById("pSeele");
  if (!el) {
    const after = document.getElementById("pFigur") ?? document.getElementById("pNow");
    if (!after) return;
    el = document.createElement("section");
    el.id = "pSeele";
    el.title = T.soulTitle;
    after.insertAdjacentElement("afterend", el);
  }
  const s = d.seele;
  if (!s) { el.innerHTML = ""; return; }
  const bar = (v: number, col: string) => `<span class="sb"><span style="width:${Math.round(Math.min(1, v) * 100)}%;background:${col}"></span></span>`;
  el.innerHTML = `<div class="sl">${T.light} ${bar(s.light, LIGHT)} ${T.shadow} ${bar(s.shadow, SHADOW)}</div>` +
    (s.notes.length ? `<div>${s.notes.map((n) => `<span class="sn">${esc(n)}</span>`).join("")}</div>` : "");
}
