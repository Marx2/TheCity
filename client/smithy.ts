// [Smithy] client side of server/smithy.ts: "Smithy & goods" box in the overview, tool quality in the agent panel.
import type { AgentDetail, SmithyView } from "../shared/protocol.ts";
import { siteButtons } from "./sites.ts"; // [Transport] camera jumps to mine / charcoal stack / smelting furnace
import { T } from "./text/smithy.ts";

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export function drawGoods(dash: HTMLElement, v: SmithyView | undefined) {
  let box = dash.querySelector<HTMLElement>("#dashSmithy");
  if (!v) { if (box) box.style.display = "none"; return; }
  if (!box) {
    box = document.createElement("div");
    box.id = "dashSmithy";
    dash.insertBefore(box, dash.querySelector("#dashFoot"));
  }
  box.style.display = "";
  const g = v.goods;
  const goods: [string, number][] = [[T.goods.holzkohle, g.holzkohle], [T.goods.erz, g.erz], [T.goods.eisen, g.eisen], [T.goods.werkzeug, g.werkzeug], [T.goods.naegel, g.naegel], [T.goods.spiesse, g.spiesse]];
  const m = v.meiler;
  const rows: [string, string][] = [
    [T.stack, m ? T.stackLine(T.phase[m.phase] ?? m.phase, m.phase === "brennt" ? m.days : undefined, m.phase === "schichten" ? m.wood : undefined, !!m.fire) : T.noStack],
    [T.mine, v.pit ? v.pit.name : T.closed],
    [T.workers, T.workersLine(v.charcoalers, v.miners, v.smiths)],
    [T.tools, T.toolsLine(Math.round(v.avgTool * 100), v.worn, v.orders, !!v.hardened)],
  ];
  box.innerHTML = `<div class="dd">${T.head} <span class="dim">${T.headNote}</span></div>` +
    `<div class="dproj">${goods.map(([k, n]) => `<span class="tag"><b>${n}</b> ${k}</span>`).join(" ")}</div>` +
    `<div class="dgrid">${rows.map(([k, x]) => `<span class="k">${k}</span><span>${esc(x)}</span>`).join("")}</div>` +
    siteButtons(); // [Transport]
}

/** one line with the tool quality bar (agent panel, above the life goals) */
export function toolHtml(d: AgentDetail): string {
  const w = d.werkzeug;
  if (!w) return "";
  const pct = Math.round(Math.min(1, w.q) * 100);
  const col = w.q >= 0.6 ? "#a8e08a" : w.q >= 0.3 ? "#f0d890" : "#e08a7a";
  return `<li class="lnote" title="${T.toolTitle}">⚒ ${esc(w.text)} <span class="gb" style="display:inline-block;width:60px;vertical-align:middle"><span style="width:${pct}%;background:${col}"></span></span></li>`;
}
