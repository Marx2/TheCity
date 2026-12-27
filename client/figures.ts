// [Figures] client side of the special figures (server/figures.ts): god-mode buttons and the
// "Being" badge / camp line in the agent panel. Creates its own DOM node and styles.
import type { AgentDetail, GodEvent } from "../shared/protocol.ts";
import { T } from "./text/figures.ts";

export const GOD_FIGUREN: { ev: GodEvent; label: string; tip: string }[] = T.god;

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const COL: Record<string, string> = { chaot: "#e0a030", philosoph: "#9aa0c8", mathematiker: "#6aa0e0", esoteriker: "#b080e0" };

let styled = false;
function style() {
  if (styled) return;
  styled = true;
  const st = document.createElement("style");
  st.textContent = `
#pFigur { margin: 6px 0 2px; }
#pFigur:empty { display: none; }
#pFigur .fb { display: inline-block; padding: 2px 8px; border-radius: 10px; font-size: 11px; font-weight: 600; letter-spacing: .02em; color: #1a1410; }
#pFigur .fw { font-style: italic; font-size: 12px; line-height: 1.35; margin: 4px 0 2px; opacity: .92; }
#pFigur .fc { font-size: 11px; opacity: .75; }
#pFigur .fl { display: inline-block; margin: 2px 4px 0 0; padding: 1px 6px; border-radius: 8px; font-size: 11px; background: rgba(255,255,255,.08); }
`;
  document.head.appendChild(st);
}

/** fill (or clear) the figure section of the agent panel */
export function renderFigur(d: AgentDetail) {
  style();
  let el = document.getElementById("pFigur");
  if (!el) {
    const now = document.getElementById("pNow");
    if (!now) return;
    el = document.createElement("section");
    el.id = "pFigur";
    now.insertAdjacentElement("afterend", el);
  }
  const f = d.figur;
  if (f) {
    el.innerHTML = `<span class="fb" style="background:${COL[f.kind] ?? "#c0a060"}" title="${T.badgeTitle}">★ ${esc(f.title)}</span>` +
      `<div class="fw">${esc(f.wesen)}</div><div class="fc">${T.camp(f.fans, f.foes)}</div>`;
  } else if (d.figurLager?.length) {
    el.innerHTML = d.figurLager.map((l) => `<span class="fl">${esc(l)}</span>`).join("");
  } else el.innerHTML = "";
}
