// Evaluation of data/llm-capture.jsonl: per purpose count, tokens, latency, errors/timeouts
import { readFileSync } from "node:fs";
const f = process.argv[2] ?? "data/llm-capture.jsonl";
const rows = readFileSync(f, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
const g = new Map<string, any[]>();
for (const r of rows) { const k = r.tag.split(":")[0]; (g.get(k) ?? g.set(k, []).get(k)!).push(r); }
const q = (a: number[], p: number) => (a.length ? [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * p))]! : 0);
const span = rows.length ? (rows[rows.length - 1].ts - rows[0].ts) / 3600_000 : 0;
console.log(`${rows.length} requests in ${span.toFixed(2)} h`);
console.log("purpose".padEnd(14), "n", "/h", "ok", "timeout", "err", "backoff", "in-tok(avg)", "out-tok(avg/max)", "maxTok", "ms p50/p95", "wait p95", "temp");
for (const [k, a] of [...g].sort((x, y) => y[1].length - x[1].length)) {
  const ok = a.filter((r) => r.status === "ok");
  const it = ok.map((r) => r.usage?.prompt_tokens ?? 0), ot = ok.map((r) => r.usage?.completion_tokens ?? 0), ms = ok.map((r) => r.ms), w = a.filter((r) => r.waitMs != null).map((r) => r.waitMs);
  const mt = [...new Set(a.map((r) => r.req?.max_tokens).filter(Boolean))].join(",");
  const tp = [...new Set(a.map((r) => r.req?.temperature).filter((x) => x != null))].join(",");
  const avg = (x: number[]) => (x.length ? Math.round(x.reduce((s, v) => s + v, 0) / x.length) : 0);
  console.log(k.padEnd(14), a.length, span ? (a.length / span).toFixed(1) : "-", ok.length, a.filter((r) => r.status === "timeout").length, a.filter((r) => r.status === "error").length, a.filter((r) => r.status === "backoff").length,
    avg(it), `${avg(ot)}/${Math.max(0, ...ot)}`, mt, `${q(ms, 0.5)}/${q(ms, 0.95)}`, q(w, 0.95), tp);
}
const ok = rows.filter((r) => r.status === "ok");
console.log("Tokens total: in", ok.reduce((s, r) => s + (r.usage?.prompt_tokens ?? 0), 0), "out", ok.reduce((s, r) => s + (r.usage?.completion_tokens ?? 0), 0),
  "| truncated (finish=length):", ok.filter((r) => r.finish === "length").length);
