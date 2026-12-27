// Eval of the distilled dialogue model on the 300 held-out prompts (ai/distill/data/test.jsonl),
// with the SAME scoring as tools/ab-dialog.ts. Gemma = captured live answers for those prompts.
// Usage (from the repo root): bun ai/distill/scripts/eval-dialog.ts [n=300] [parallel=3] [tag=student] [sys=short|long]
//   env LLM_URL (default http://127.0.0.1:8015/v1), MODEL (default dorf-dialog)
import { readFileSync, writeFileSync } from "node:fs";
import { looseJson } from "../../../server/ai/llm.ts";

const N = Number(process.argv[2] ?? 300), PAR = Number(process.argv[3] ?? 3), TAG = process.argv[4] ?? "student", SYS = process.argv[5] ?? "short";
const URL = (process.env.LLM_URL ?? "http://127.0.0.1:8015/v1") + "/chat/completions", MODEL = process.env.MODEL ?? "dorf-dialog";
// German on purpose: the distilled village model was trained on German prompts
const SHORT_SYS = "Dorfdialog als JSON.";
type T = { system: string; user: string; max_tokens: number; temperature: number; gemma_out: string; gemma_ms: number; gemma_finish?: string; gemma_outtok: number };
const test: T[] = readFileSync("ai/distill/data/test.jsonl", "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)).slice(0, N);
type Rec = { req: { messages: { role: string; content: string }[] } };

// ---- scoring copied from tools/ab-dialog.ts (the held-out test prompts are German, so only the German patterns are needed)
const DIALECT = /\b(nit|net|hab|Leut|is|gell|des|bissl|ham|nix|grad|auf'm|in'n|mei|i)\b|'s\b/i;
interface Score { json: boolean; lines: number; want: number; alt: number; self: number; dialect: number; long: number; outcomeOk: boolean | null; trunc: boolean; ms: number; outTok: number; chars: number }
function score(r: Rec, out: string, ms: number, outTok: number, finish?: string): Score {
  const u = r.req.messages[1]!.content;
  const want = Number(u.match(/Schreibe (\d+) Zeilen/)?.[1] ?? 0);
  const planned = u.match(/Vorgegebener Ausgang: (\w+)/)?.[1] ?? null;
  const na = (u.match(/A \(([^)]+)\) beginnt/)?.[1] ?? "").toLowerCase(), nb = (u.match(/dann B \(([^)]+)\)/)?.[1] ?? "").toLowerCase();
  const j = looseJson(out);
  const z: { wer?: string; text?: string }[] = Array.isArray(j?.zeilen) ? j.zeilen : [];
  let alt = 0, self = 0, dialect = 0, long = 0, chars = 0;
  z.forEach((x, k) => {
    const w = String(x.wer ?? "").trim().toLowerCase();
    const isA = w === "a" || (na && w === na), isB = w === "b" || (nb && w === nb);
    if ((k % 2 === 0 && isA) || (k % 2 === 1 && isB)) alt++;
    const t = String(x.text ?? ""); chars += t.length;
    const own = isA ? na : isB ? nb : "";
    if (own && new RegExp(`\\b${own}\\b[,!?]`, "i").test(t)) self++;
    if (DIALECT.test(t)) dialect++;
    if (t.length > 110) long++;
  });
  return { json: !!j && z.length >= 2, lines: z.length, want, alt, self, dialect, long, outcomeOk: planned && planned !== "neutral" ? j?.ausgang === planned : null, trunc: finish === "length", ms, outTok, chars };
}
function sum(rs: Score[]) {
  const n = rs.length, ok = rs.filter((r) => r.json), L = ok.reduce((a, r) => a + r.lines, 0) || 1;
  const ms = rs.map((r) => r.ms).sort((a, b) => a - b), oc = rs.filter((r) => r.outcomeOk !== null);
  const pct = (x: number, d: number) => (d ? ((100 * x) / d).toFixed(1) + " %" : "-");
  return {
    "valid JSON": pct(ok.length, n),
    "exact line count": pct(ok.filter((r) => r.lines === r.want).length, ok.length),
    "speaker alternation correct": pct(ok.reduce((a, r) => a + r.alt, 0), L),
    "addresses itself": pct(ok.reduce((a, r) => a + r.self, 0), L),
    "lines with dialect/colloquial speech": pct(ok.reduce((a, r) => a + r.dialect, 0), L),
    "lines > 110 characters": pct(ok.reduce((a, r) => a + r.long, 0), L),
    "outcome as prescribed": pct(oc.filter((r) => r.outcomeOk).length, oc.length),
    "truncated": pct(rs.filter((r) => r.trunc).length, n),
    "avg characters per line": (ok.reduce((a, r) => a + r.chars, 0) / L).toFixed(0),
    "avg output tokens": (rs.reduce((a, r) => a + r.outTok, 0) / (n || 1)).toFixed(0),
    "response time median": (ms[n >> 1]! / 1000).toFixed(2) + " s",
    "response time 95 %": (ms[Math.floor(n * 0.95)]! / 1000).toFixed(2) + " s",
  };
}
// ----

const resA: Score[] = [], resB: Score[] = [], rows: any[] = [];
let next = 0, done = 0, errs = 0, outTokTotal = 0;
async function worker() {
  while (next < test.length) {
    const i = next++, t = test[i]!;
    const r: Rec = { req: { messages: [{ role: "system", content: t.system }, { role: "user", content: t.user }] } };
    const sys = SYS === "short" ? SHORT_SYS : t.system;
    const t0 = performance.now();
    try {
      const res = await fetch(URL, { method: "POST", headers: { "content-type": "application/json" }, signal: AbortSignal.timeout(120000),
        body: JSON.stringify({ model: MODEL, messages: [{ role: "system", content: sys }, { role: "user", content: t.user }], max_tokens: t.max_tokens, temperature: t.temperature, chat_template_kwargs: { enable_thinking: false } }) });
      const j: any = await res.json();
      const out = j.choices?.[0]?.message?.content ?? "";
      const ms = performance.now() - t0;
      const ct = j.usage?.completion_tokens ?? 0; outTokTotal += ct;
      resA.push(score(r, t.gemma_out, t.gemma_ms, t.gemma_outtok, t.gemma_finish));
      resB.push(score(r, out, ms, ct, j.choices?.[0]?.finish_reason));
      rows.push({ i, gemma: t.gemma_out, student: out, ms, finish: j.choices?.[0]?.finish_reason, tail: t.user.split("\n").slice(-3).join(" ") });
    } catch (e) { errs++; }
    if (++done % 25 === 0) console.log(`${done}/${test.length}`);
  }
}
const wall0 = performance.now();
await Promise.all(Array.from({ length: PAR }, worker));
const wall = (performance.now() - wall0) / 1000;
const A = sum(resA), B = sum(resB);
let md = `# Eval ${TAG}: Gemma (captured) vs. ${MODEL}\n\n${resB.length} held-out prompts, ${PAR} in parallel, errors: ${errs}, system prompt: ${SYS}.\n` +
  `Wall time ${wall.toFixed(0)} s → ${(resB.length / wall * 60).toFixed(1)} dialogues/min, ${(outTokTotal / wall).toFixed(0)} output tokens/s overall.\n` +
  `Gemma timings come from live operation (under load).\n\n| Metric | Gemma-4-26B | ${TAG} |\n|---|---|---|\n`;
for (const k of Object.keys(A)) md += `| ${k} | ${(A as any)[k]} | ${(B as any)[k]} |\n`;
writeFileSync(`ai/distill/eval/${TAG}.md`, md);
writeFileSync(`ai/distill/eval/${TAG}-rows.json`, JSON.stringify(rows, null, 1));
console.log(md);
