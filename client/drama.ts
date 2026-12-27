// [Drama] client side of server/drama.ts: god buttons for the new events, "repute & feuds" in the agent panel,
// "village ordinance" (treasury, levy, rules, projects) in the dashboard. Pure DOM helpers; ui3d.ts calls them.
import type { AgentDetail, GodEvent, VillageView } from "../shared/protocol.ts";
import { LANG, LOCALE } from "../shared/i18n.ts";
import { T } from "./text/drama.ts";

export const GOD_DRAMA: { ev: GodEvent; label: string; tip: string }[] = (["fire", "flood", "wolves", "missing_child", "traders", "tax_collector", "preacher", "inheritance", "theft", "council"] as const).map((ev) => ({ ev, ...T.god[ev] }));

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const STAGE_COLORS = ["#e0c070", "#e09050", "#e06a5a", "#c05050"];
const STAGE_COL: Record<string, string> = Object.fromEntries(T.stages.map((n, i) => [n, STAGE_COLORS[i]!]));

/** "repute in the village" bar + open feuds + notes (appended to the beliefs section of the agent panel) */
export function rufHtml(d: AgentDetail): string {
  if (d.ruf === undefined) return "";
  const v = d.ruf, p = Math.round(Math.abs(v) * 50), left = v < 0 ? 50 - p : 50;
  const wi = v > 0.5 ? 0 : v > 0.15 ? 1 : v < -0.5 ? 2 : v < -0.15 ? 3 : 4;
  const word = T.rufWords[wi]!;
  let h = `<div class="dramaRuf"><div class="bar" title="${T.reputeTitle(v.toFixed(2), word)}"><span class="bl">${T.repute}</span><span class="bt bi"><span class="bf" style="left:${left}%;width:${p}%;background:${v >= 0 ? "#f0c838" : "#b06060"}"></span></span></div>`;
  const notes = [wi !== 4 ? word : "", ...(d.standing ?? [])].filter(Boolean);
  if (notes.length) h += `<div class="dramaNotes">${notes.map((n) => `<span class="tag">${esc(n)}</span>`).join("")}</div>`;
  if (d.feuds?.length) h += `<ul class="list dramaFeuds">${d.feuds.map((f) => `<li><span class="dot" style="background:${STAGE_COL[f.stage] ?? "#e09050"}"></span><a data-agent="${f.id}">${esc(f.name)}</a> <span class="dim">${esc(f.stage)}</span></li>`).join("")}</ul>`;
  return h + "</div>";
}

/** "village ordinance" box in the dashboard (created on demand before #dashFoot) */
export function drawDorfordnung(dash: HTMLElement, v: VillageView | undefined) {
  let box = dash.querySelector<HTMLElement>("#dashDorf");
  if (!v) { if (box) box.style.display = "none"; return; }
  if (!box) {
    box = document.createElement("div");
    box.id = "dashDorf";
    dash.insertBefore(box, dash.querySelector("#dashFoot"));
  }
  box.style.display = "";
  const pct = (x: number) => `${(x * 100).toLocaleString(LOCALE[LANG])} %`;
  const tension = T.tension[v.tension > 0.66 ? 0 : v.tension > 0.4 ? 1 : 2]!;
  const rows: [string, string][] = [
    [T.treasury, T.coins(v.treasury)],
    [T.weeklyTax, v.tax ? T.taxLine(pct(v.tax)) : T.none],
    [T.strangers, v.strangers ? T.strangersOk : T.strangersNo],
    [T.poorRelief, v.poorRelief ? T.poorReliefOn : T.none],
    [T.landlord, v.refuseTax ? T.taxRefused : T.taxPaid],
    [T.priest, v.priest ?? T.vacancy],
    [T.feuds, String(v.feuds)],
    [T.fate, T.mood(tension, Math.round(v.tension * 100))],
  ];
  const proj = v.projects.map((p) => `<span class="tag">${esc(p.name)} ${Math.round(p.progress * 100)} %</span>`).join("") + v.built.map((b) => `<span class="tag done">${esc(b)} ✓</span>`).join("");
  box.innerHTML = `<div class="dd">${T.dashHead} <span class="dim">${T.dashHeadNote}</span></div>` +
    `<div class="dgrid">${rows.map(([k, x]) => `<span class="k">${k}</span><span>${esc(x)}</span>`).join("")}</div>` +
    (proj ? `<div class="dproj"><span class="k">${T.projects}</span> ${proj}</div>` : "");
}
