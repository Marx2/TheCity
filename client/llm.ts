// [LLM stats] client side of server/ai/llm.ts: tab "LLM" of the overview (per client and model timings, purposes, last calls).
import type { LlmView } from "../shared/protocol.ts";
import { LANG, LOCALE } from "../shared/i18n.ts";
import { T } from "./text/llm.ts";

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const fmt = (n: number) => Math.round(n).toLocaleString(LOCALE[LANG]);
const dateTxt = (t: number) => new Date(t).toLocaleString(LOCALE[LANG], { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
const clock = (t: number) => new Date(t).toLocaleTimeString(LOCALE[LANG]);

let styled = false;
function style() {
  if (styled) return;
  styled = true;
  const st = document.createElement("style");
  st.textContent = `
#dashboard:not([data-tab="llm"]) #dashLlm { display: none !important; }
#dashLlm { margin: 0 !important; padding: 12px 20px 8px; font: 400 13px/1.45 var(--sans) !important; overflow-y: auto; min-height: 0; }
#dashLlm .lhead { display: flex; align-items: baseline; gap: 14px; flex-wrap: wrap; }
#dashLlm .big { font: 600 18px/1.3 var(--serif); color: #f0d890; }
#dashLlm .lsum { color: var(--dim); font-size: 12px; }
#dashLlm h5 { margin: 12px 0 4px; font: 600 12px var(--sans); color: var(--dim); text-transform: uppercase; letter-spacing: .04em; }
#dashLlm table { width: 100%; border-collapse: collapse; font-size: 12px; font-variant-numeric: tabular-nums; }
#dashLlm th { text-align: left; font-weight: 600; color: var(--dim); border-bottom: 1px solid rgba(236,200,120,.25); padding: 2px 6px 2px 0; }
#dashLlm td { padding: 1px 6px 1px 0; }
#dashLlm th.n, #dashLlm td.n { text-align: right; }
#dashLlm .warn { color: #e8907a; } #dashLlm .ok { color: #a8e08a; }
`;
  document.head.appendChild(st);
}

/** tab "LLM" in the overview */
export function drawLlm(dash: HTMLElement, v: LlmView | undefined) {
  let box = dash.querySelector<HTMLElement>("#dashLlm");
  if (!v) { if (box) box.style.display = "none"; return; }
  style();
  if (!box) {
    box = document.createElement("div");
    box.id = "dashLlm";
    dash.insertBefore(box, dash.querySelector("#dashFoot"));
  }
  box.style.display = "";
  const c = T.cols;
  const st = (s: string) => `<span class="${s === "ok" ? "ok" : "warn"}">${esc(T.status[s] ?? s)}</span>`;
  const head = `<div class="lhead"><span class="big">${esc(T.head(dateTxt(v.since), v.total))}</span><span class="lsum">${esc(T.summary(v.ok, v.errors, v.timeouts, v.backoff))}</span></div>`;
  if (!v.total) { box.innerHTML = head + `<p>${esc(T.none)}</p>`; return; }
  const clients = `<h5>${T.clients}</h5><table><tr><th>${c.client}</th><th>${c.model}</th><th class="n">${c.req}</th><th class="n">${c.ok}</th><th class="n">${c.err}</th><th class="n">${c.p50}</th><th class="n">${c.p95}</th><th class="n">${c.wait}</th><th class="n">${c.tin}</th><th class="n">${c.tout}</th><th class="n">${c.tps}</th></tr>` +
    v.clients.map((k) => `<tr><td>${esc(k.name)}</td><td>${esc(k.model)}</td><td class="n">${k.requests}</td><td class="n">${k.ok}</td><td class="n ${k.errors ? "warn" : ""}">${k.errors}</td><td class="n">${fmt(k.p50)}</td><td class="n">${fmt(k.p95)}</td><td class="n">${fmt(k.avgWait)}</td><td class="n">${fmt(k.tokIn)}</td><td class="n">${fmt(k.tokOut)}</td><td class="n">${k.tokPerSec.toFixed(1)}</td></tr>`).join("") + `</table>`;
  const tags = `<h5>${T.tags}</h5><table><tr><th>${c.purpose}</th><th class="n">${c.n}</th><th class="n">${c.p50}</th><th class="n">${c.err}</th></tr>` +
    v.tags.map((g) => `<tr><td>${esc(g.tag)}</td><td class="n">${g.n}</td><td class="n">${fmt(g.p50)}</td><td class="n ${g.errors ? "warn" : ""}">${g.errors}</td></tr>`).join("") + `</table>`;
  const recent = `<h5>${T.recent}</h5><table><tr><th>${c.t}</th><th>${c.client}</th><th>${c.purpose}</th><th>${c.status}</th><th class="n">${c.ms}</th><th class="n">${c.wait}</th><th class="n">${c.tout}</th><th class="n">${c.tps}</th></tr>` +
    v.recent.map((r) => `<tr><td>${clock(r.t)}</td><td>${esc(r.client)}</td><td>${esc(r.tag)}</td><td>${st(r.status)}</td><td class="n">${fmt(r.ms)}</td><td class="n">${fmt(r.waitMs)}</td><td class="n">${r.tokOut ?? ""}</td><td class="n">${r.tokPerSec?.toFixed(1) ?? ""}</td></tr>`).join("") + `</table>`;
  box.innerHTML = head + clients + tags + recent;
}
