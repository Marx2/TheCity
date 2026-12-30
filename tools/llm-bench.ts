// Benchmark of an OpenAI-compatible dialogue LLM (oMLX, Splash, MTPLX, llama.cpp, vLLM, ...):
// replays real requests captured by TheCity (llm-capture.jsonl) with streaming and measures TTFT, decode speed and throughput.
// Usage: bun tools/llm-bench.ts [--n 30] [--par 3] [--cache off|on] [--label before]
//        [--url http://localhost:8081/v1] [--model NAME] [--key KEY] [--llm dialogue] [--from MODEL_SUBSTRING]
//        [--max-tokens N] [--timeout 120] [--header "Name: value"]... [--info http://host/some/settings/endpoint]
//        [--file data/llm-capture.jsonl]
// --cache off (default): a unique random tag is put at the start of the system prompt, so no engine can reuse a prefix
//   cache; runs are cold and comparable across engines and settings. --cache on: prompts are sent unchanged.
// --header: extra request header, repeatable (e.g. an engine's own cache switch). --info: a GET URL whose JSON is
//   printed at the start, to record the server settings next to the result.
// In Docker the capture lives in the volume: docker cp thecity-thecity-1:/app/data/llm-capture.jsonl /tmp/, then --file /tmp/llm-capture.jsonl
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const argv = process.argv;
const arg = (k: string, d: string) => { const i = argv.indexOf(`--${k}`); return i > 0 ? argv[i + 1]! : d; };
const args = (k: string) => argv.flatMap((a, i) => (a === `--${k}` ? [argv[i + 1]!] : []));
const URL = arg("url", (process.env.DIALOG_LLM_URL ?? "http://localhost:8081/v1").replace("host.docker.internal", "localhost"));
const MODEL = arg("model", process.env.DIALOG_LLM_MODEL ?? "");
const KEY = arg("key", process.env.DIALOG_LLM_API_KEY ?? "");
const N = Number(arg("n", "30")), PARS = arg("par", "3").split(",").map(Number), TIMEOUT = Number(arg("timeout", "120")) * 1000;
const COLD = arg("cache", "off") === "off", LLM = arg("llm", "dialogue"), FROM = arg("from", ""), LABEL = arg("label", "run");
const MAXTOK = Number(arg("max-tokens", "0")), FILE = arg("file", "data/llm-capture.jsonl"), INFO = arg("info", "");
const EXTRA: Record<string, string> = {};
for (const h of args("header")) { const i = h.indexOf(":"); if (i > 0) EXTRA[h.slice(0, i).trim()] = h.slice(i + 1).trim(); }

type Msg = { role: string; content: string };
type Rec = { req: { messages: Msg[]; max_tokens?: number; temperature?: number; logprobs?: boolean } };
const seen = new Set<string>(), all: Rec[] = [];
if (!existsSync(FILE)) {
  console.error(`Capture file not found: ${FILE}\nIn Docker it lives in the volume: docker cp thecity-thecity-1:/app/data/llm-capture.jsonl ${FILE}`);
  process.exit(1);
}
for (const l of readFileSync(FILE, "utf8").split("\n")) {
  if (!l) continue;
  let r: any; try { r = JSON.parse(l); } catch { continue; }
  if (r.llm !== LLM || r.status !== "ok" || !r.req?.messages || r.req.logprobs) continue;
  if (FROM && !String(r.model ?? "").includes(FROM)) continue;
  const key = JSON.stringify(r.req.messages).slice(-400);
  if (seen.has(key)) continue;
  seen.add(key); all.push(r);
}
if (!all.length) { console.error(`No usable '${LLM}' requests in ${FILE}. Play the game against the LLM first.`); process.exit(1); }
const take = Math.min(N, all.length), picks: Rec[] = [];
for (let i = 0; i < take; i++) picks.push(all[Math.floor((i * all.length) / take)]!);

interface Res { ms: number; ttft: number; pt: number; ct: number; finish: string; err?: string }
function coldMessages(m: Msg[]): Msg[] {
  const tag = `[bench ${Math.random().toString(36).slice(2, 10)}] `;
  const c = m.map((x) => ({ ...x }));
  const s = c.find((x) => x.role === "system") ?? c[0]!;
  s.content = tag + s.content;
  return c;
}
async function one(r: Rec): Promise<Res> {
  const t0 = performance.now(); let ttft = 0, usage: any, finish = "", chunks = 0;
  try {
    const res = await fetch(`${URL}/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json", ...(KEY ? { authorization: `Bearer ${KEY}` } : {}), ...EXTRA },
      body: JSON.stringify({
        ...(MODEL ? { model: MODEL } : {}), ...r.req, ...(COLD ? { messages: coldMessages(r.req.messages) } : {}), ...(MAXTOK ? { max_tokens: MAXTOK } : {}),
        chat_template_kwargs: { enable_thinking: false }, reasoning_effort: "none", stream: true, stream_options: { include_usage: true },
      }),
      signal: AbortSignal.timeout(TIMEOUT),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status} ${(await res.text()).slice(0, 120)}`);
    const dec = new TextDecoder(); let buf = "";
    for await (const chunk of res.body as any) {
      buf += dec.decode(chunk, { stream: true });
      let i: number;
      while ((i = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
        if (!line.startsWith("data:")) continue;
        const d = line.slice(5).trim(); if (d === "[DONE]") continue;
        const j = JSON.parse(d), c = j.choices?.[0];
        if (c?.delta?.content || c?.delta?.reasoning_content) { chunks++; if (!ttft) ttft = performance.now() - t0; }
        if (c?.finish_reason) finish = c.finish_reason;
        if (j.usage) usage = j.usage;
      }
    }
    return { ms: performance.now() - t0, ttft, pt: usage?.prompt_tokens ?? 0, ct: usage?.completion_tokens ?? chunks, finish };
  } catch (e) { return { ms: performance.now() - t0, ttft: 0, pt: 0, ct: 0, finish: "", err: String(e).slice(0, 120) }; }
}

const q = (a: number[], p: number) => (a.length ? [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * p))]! : 0);
const f0 = (x: number) => Math.round(x);
async function phase(par: number, idx: number, total: number) {
  const queue = [...picks], out: Res[] = [], t0 = performance.now();
  const tty = process.stderr.isTTY;
  const show = () => {
    const done = out.length, el = (performance.now() - t0) / 1000, eta = done ? (el / done) * (picks.length - done) : 0;
    const line = `phase ${idx}/${total} par=${par}: ${done}/${picks.length} done, ${picks.length - done} left, ${out.filter((r) => r.err).length} errors, ${el.toFixed(0)}s elapsed, ETA ${eta.toFixed(0)}s`;
    if (tty) process.stderr.write(`\r\x1b[K${line}`); else if (done === picks.length || done % 5 === 0) console.error(line);
  };
  show();
  await Promise.all(Array.from({ length: par }, async () => { for (let r; (r = queue.shift());) { out.push(await one(r)); show(); } }));
  if (tty) process.stderr.write("\n");
  const wall = (performance.now() - t0) / 1000, ok = out.filter((r) => !r.err);
  const dec = ok.filter((r) => r.ct > 1 && r.ms > r.ttft).map((r) => (r.ct - 1) / ((r.ms - r.ttft) / 1000));
  const s = {
    par, n: out.length, errors: out.length - ok.length, wallS: +wall.toFixed(1), reqPerS: +(ok.length / wall).toFixed(2),
    outTokPerS: f0(ok.reduce((a, r) => a + r.ct, 0) / wall),
    ttftP50: f0(q(ok.map((r) => r.ttft), 0.5)), ttftP95: f0(q(ok.map((r) => r.ttft), 0.95)),
    msP50: f0(q(ok.map((r) => r.ms), 0.5)), msP95: f0(q(ok.map((r) => r.ms), 0.95)),
    decodeTokPerSP50: f0(q(dec, 0.5)), promptAvg: f0(ok.reduce((a, r) => a + r.pt, 0) / (ok.length || 1)),
    outAvg: f0(ok.reduce((a, r) => a + r.ct, 0) / (ok.length || 1)), truncated: ok.filter((r) => r.finish === "length").length,
  };
  console.log(s);
  return s;
}

let info: unknown = null;
if (INFO) {
  try { info = await (await fetch(INFO, { headers: KEY ? { authorization: `Bearer ${KEY}` } : {} })).json(); console.log("info:", info); }
  catch (e) { console.log("info unavailable:", String(e).slice(0, 100)); }
}
console.log(`${picks.length} prompts from ${all.length} captured, ${URL} model ${MODEL || "(server default)"}, prefix cache ${COLD ? "defeated (cold, comparable)" : "ON (prompts unchanged)"}`);
const w = await one(picks[0]!); console.log("warm-up:", w.err ?? `${f0(w.ms)} ms`);
const results = [];
for (const [i, p] of PARS.entries()) { results.push(await phase(p, i + 1, PARS.length)); await new Promise((r) => setTimeout(r, 2000)); }
writeFileSync(`data/bench-${LABEL}.json`, JSON.stringify({ label: LABEL, url: URL, model: MODEL, cold: COLD, n: picks.length, info, results }, null, 2));
console.log(`saved data/bench-${LABEL}.json`);
