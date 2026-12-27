// [Life] agent panel: life goals with progress, life notes (apprenticeship, master title, newcomer, envy …).
import type { AgentDetail, GoalView } from "../shared/protocol.ts";
import { T } from "./text/life.ts";

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

const STATE_COL: Record<GoalView["state"], string> = { aktiv: "#f0d890", erreicht: "#a8e08a", gescheitert: "#e08a7a", aufgegeben: "#b0a898" };
const ICON: Record<string, string> = {
  familie: "♥", kind: "☺", haus: "⌂", meister: "⚒", reich: "¤", entdecken: "✦", ansehen: "★", rache: "⚔", fromm: "✝", welt: "➶",
};

/** inner HTML for the "life goals" list */
export function renderGoals(d: AgentDetail): string {
  const notes = (d.lifeNotes ?? []).map((n) => `<li class="lnote">${esc(n)}</li>`).join("");
  const goals = (d.goals ?? []).map((g) => {
    const col = STATE_COL[g.state];
    const pct = Math.round(Math.max(0, Math.min(1, g.progress)) * 100);
    return `<li class="goal ${g.state}">` +
      `<div class="gt"><span class="gi">${ICON[g.kind] ?? "•"}</span>${esc(g.text)}</div>` +
      `<div class="gm"><span class="gs" style="color:${col}">${T.state[g.state]}</span>` +
      `<span class="gb"><span style="width:${pct}%;background:${col}"></span></span>` +
      `<span class="dim">${pct} %${g.note ? ` · ${esc(g.note)}` : ""}</span></div></li>`;
  }).join("");
  return notes + goals || `<li class="dim">${T.noGoals}</li>`;
}
