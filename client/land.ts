// [Land] client side of server/land.ts: the "Land & food" box in the overview and place marks on the minimap.
import type { LandView, PlaceKind } from "../shared/protocol.ts";
import { T } from "./text/land.ts";

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const COLOR: Record<PlaceKind, string> = {
  fertile: "#e8c860", berries: "#d0506a", mushrooms: "#c89a6a", hunting: "#8a6a3a",
  fishing: "#6ac0e8", clay: "#c07a50", stone: "#b8b8b0", ruins: "#e0d8c8",
};

export function drawLand(dash: HTMLElement, v: LandView | undefined) {
  let box = dash.querySelector<HTMLElement>("#dashLand");
  if (!v) { if (box) box.style.display = "none"; return; }
  if (!box) {
    box = document.createElement("div");
    box.id = "dashLand";
    dash.insertBefore(box, dash.querySelector("#dashFoot"));
  }
  box.style.display = "";
  const rows: [string, string][] = [
    [T.explored, T.exploredLine(Math.round(v.known * 100))],
    [T.fields, T.fieldsLine(v.fields, v.newFields, v.farmers)],
    [T.yield, T.yieldLine(Math.round(v.fieldFactor * 100), v.fieldFactor)],
    [T.stores, T.storesLine(v.reserveDays)],
    [T.rations, T.rationWords[v.ration === 2 ? 2 : v.ration === 1 ? 1 : 0]!],
  ];
  if (v.clearing) rows.push([T.clearing, T.clearingLine(v.clearing.name, v.clearing.done, v.clearing.total)]);
  if (v.grain) rows.push([T.grain, v.grain]);
  const places = v.places.map((p) => `<span class="tag" style="border-left:3px solid ${COLOR[p.kind]}">${esc(p.name)}</span>`).join("");
  box.innerHTML = `<div class="dd">${T.head} <span class="dim">${T.headNote}</span></div>` +
    `<div class="dgrid">${rows.map(([k, x]) => `<span class="k">${k}</span><span>${esc(x)}</span>`).join("")}</div>` +
    (places ? `<div class="dproj"><span class="k">${T.places}</span> ${places}</div>` : "");
}

/** small coloured diamonds for discovered places on the minimap */
export function drawPlaceMarks(x: CanvasRenderingContext2D, sx: number, sy: number, v: LandView | undefined) {
  if (!v) return;
  for (const p of v.places) {
    const cx = (p.x + 0.5) * sx, cy = (p.y + 0.5) * sy, r = 3.2;
    x.fillStyle = COLOR[p.kind];
    x.strokeStyle = "rgba(20,20,20,.8)"; x.lineWidth = 1;
    x.beginPath(); x.moveTo(cx, cy - r); x.lineTo(cx + r, cy); x.lineTo(cx, cy + r); x.lineTo(cx - r, cy); x.closePath();
    x.fill(); x.stroke();
  }
}
