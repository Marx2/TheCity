// A/B test: resend real captured dialogue prompts (data/llm-capture.jsonl, answers from Nemotron) to the
// currently loaded model and score both answers with the same rules.
// Usage: bun tools/ab-dialog.ts [count=300] [model=gemma-4-26b] [parallel=3]
// The prompt patterns below match the captured prompt text (English and German worlds; see server/text/brain.ts).
import { readFileSync, writeFileSync } from "node:fs";
import { looseJson } from "../server/ai/llm.ts";

const N = Number(process.argv[2] ?? 300), MODEL = process.argv[3] ?? "gemma-4-26b", PAR = Number(process.argv[4] ?? 3);
const URL = (process.env.LLM_URL ?? "http://localhost:8000/v1") + "/chat/completions";

type Rec = { req: { messages: { role: string; content: string }[]; max_tokens: number; temperature: number }; out: string; ms: number; usage?: any; finish?: string };
const all: Rec[] = [];
const seen = new Set<string>();
for (const l of readFileSync("data/llm-capture.jsonl", "utf8").split("\n")) {
  if (!l) continue;
  const r = JSON.parse(l);
  if (r.tag !== "brain:dialogue" || r.status !== "ok" || !r.out) continue;
  const key = r.req.messages[1].content.slice(-600);
  if (seen.has(key)) continue;
  seen.add(key); all.push(r);
}
// deterministic spread over the whole capture
const pick: Rec[] = [];
for (let i = 0; i < N && all.length; i++) pick.push(all[Math.floor((i * all.length) / N)]!);

// Bavarian dialect markers: only meaningful for German captures
const DIALECT = /\b(nit|net|hab|Leut|is|gell|des|bissl|ham|nix|grad|auf'm|in'n|mei|i)\b|'s\b/i;
interface Score { json: boolean; lines: number; want: number; alt: number; self: number; dialect: number; long: number; outcomeOk: boolean | null; trunc: boolean; ms: number; outTok: number; chars: number }
function score(r: Rec, out: string, ms: number, outTok: number, finish?: string): Score {
  const u = r.req.messages[1]!.content;
  const want = Number(u.match(/(?:Write|Schreibe) (\d+) (?:lines|Zeilen)/)?.[1] ?? 0);
  const planned = u.match(/(?:Prescribed outcome|Vorgegebener Ausgang): (\w+)/)?.[1] ?? null;
  const na = (u.match(/A \(([^)]+)\) (?:begins|beginnt)/)?.[1] ?? "").toLowerCase(), nb = (u.match(/(?:then|dann) B \(([^)]+)\)/)?.[1] ?? "").toLowerCase();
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

const resA: Score[] = [], resB: Score[] = [], samples: string[] = [];
let next = 0, done = 0, errs = 0;
async function worker() {
  while (next < pick.length) {
    const i = next++, r = pick[i]!;
    const t0 = performance.now();
    try {
      const res = await fetch(URL, { method: "POST", headers: { "content-type": "application/json" }, signal: AbortSignal.timeout(60000),
        body: JSON.stringify({ model: MODEL, messages: r.req.messages, max_tokens: r.req.max_tokens, temperature: r.req.temperature, chat_template_kwargs: { enable_thinking: false } }) });
      const j: any = await res.json();
      const out = j.choices?.[0]?.message?.content ?? "";
      const ms = performance.now() - t0;
      resA.push(score(r, r.out, r.ms, r.usage?.completion_tokens ?? 0, r.finish));
      resB.push(score(r, out, ms, j.usage?.completion_tokens ?? 0, j.choices?.[0]?.finish_reason));
      if (samples.length < 25 && i % 12 === 0) samples.push(`### Example ${i}\n**Task (end):** ${r.req.messages[1]!.content.split("\n").slice(-3).join(" ")}\n\n**Nemotron:**\n${fmt(r.out)}\n\n**${MODEL}:**\n${fmt(out)}\n`);
    } catch (e) { errs++; }
    if (++done % 25 === 0) console.log(`${done}/${pick.length}`);
  }
}
function fmt(out: string) { const j = looseJson(out); if (!j?.zeilen) return "```\n" + out.slice(0, 600) + "\n```"; return j.zeilen.map((z: any) => `- ${z.wer}: ${z.text}`).join("\n") + `\n- _(outcome: ${j.ausgang})_`; }

await Promise.all(Array.from({ length: PAR }, worker));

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
const A = sum(resA), B = sum(resB);
let md = `# A/B test dialogues: Nemotron vs. ${MODEL}\n\n${resB.length} real dialogue prompts from the capture, ${PAR} in parallel, errors: ${errs}.\n` +
  `Nemotron timings come from live operation (under load); ${MODEL} was measured in the test.\n\n| Metric | Nemotron | ${MODEL} |\n|---|---|---|\n`;
for (const k of Object.keys(A)) md += `| ${k} | ${(A as any)[k]} | ${(B as any)[k]} |\n`;
md += "\n## Examples side by side\n\n" + samples.join("\n");
writeFileSync("data/ab-dialog.md", md);
console.log(md.split("## Examples")[0]);
