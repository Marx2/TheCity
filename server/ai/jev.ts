// Decision client ("System One"): a state + typed questions in, one probability per option out.
// Backends, in order:
//   1. Any JEV-compatible /v1/systemone server — Jeff-1.1-Qwen-4B (jeff-serve) or
//      Ollaya's Laya (CPU, ONNX; Docker Compose runs it as the `ollaya` service)
//   2. Nemotron on the shared vLLM via logprob letter readout (one pass per question)
//   3. null → the caller uses its rule-based code
import type { Llm } from "./llm.ts";
import { callerTag, record } from "./llm.ts";
import { T } from "../text/jev.ts";

export type Question =
  | { type: "choice"; instructions: string; criteria: Record<string, string> }
  | { type: "noul"; instructions: string; criteria: { true: string; false: string } }
  | { type: "score"; instructions: string; criteria: string[] };

export type Answer =
  | { type: "choice"; choice: string; probabilities: Record<string, number> }
  | { type: "noul"; noul: number }
  | { type: "score"; score: number; probabilities: Record<string, number> };

export type Answers = Record<string, Answer>;
export type Backend = "jeff" | "llm" | "rules";

// Capacity of the decision backend. Jeff on a GPU needed ~70 ms per question and took 3 requests in parallel;
// Ollaya (CPU) needs ~0.8 s (routine "core" state) to ~1.6 s (full persona) per question and its throughput does
// not grow with concurrency, so more parallel requests only make every one of them time out.
// Env: JEV_PARALLEL (default 1), JEV_QUEUE_LOW (routine questions that may wait, default 2), JEV_TIMEOUT_MS (default 5000).
const envInt = (name: string, def: number) => { const n = Number(process.env[name]); return Number.isFinite(n) && n > 0 ? Math.round(n) : def; };
const JEFF_PARALLEL = envInt("JEV_PARALLEL", 1);
const MAX_QUEUE_LOW = envInt("JEV_QUEUE_LOW", 2);
const MAX_QUEUE_HIGH = 10;
export const JEV_TIMEOUT_MS = envInt("JEV_TIMEOUT_MS", 5000);
export type Prio = "high" | "low";
class Shed extends Error {}
/** Ollaya /v1/systemone rejects states over the model's context (422 STATE_TRUNCATED)
 *  instead of answering from a truncated state. That is a property of this one request,
 *  not an outage — must not count towards marking the backend down. */
class TooLong extends Error {}
/** the model favours some option positions: ask with the options of every choice question in a random order (answers are keyed by name, so nothing else changes) */
function shuffledOptions(questions: Record<string, Question>): Record<string, Question> {
  const out: Record<string, Question> = {};
  for (const [name, q] of Object.entries(questions)) {
    if (q.type !== "choice") { out[name] = q; continue; }
    const e = Object.entries(q.criteria);
    for (let i = e.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [e[i], e[j]] = [e[j]!, e[i]!]; }
    out[name] = { ...q, criteria: Object.fromEntries(e) };
  }
  return out;
}
const LETTERS = "ABCDEFGHIJKLMNOP".split("");

export class Jev {
  private jeffUp = false;
  private jeffNextCheck = 0;
  private jeffFails = 0;
  private jeffErrRun = 0; // consecutive request errors
  private active = 0;
  private queue: (() => void)[] = [];
  stats = { jeff: 0, llm: 0, failed: 0, shed: 0, timeouts: 0, jeffMs: 0, llmMs: 0 };

  /** url / llm undefined = that backend disabled (empty *_URL). With neither set, decide() always returns null (rules).
   *  apiKey is sent as `Authorization: Bearer …` only when set — Ollaya ignores any key
   *  unless OLLAYA_API_KEY is configured on the server, then it must match. */
  private readonly url: string | undefined;
  private readonly apiKey: string | undefined;
  constructor(url: string | undefined, private model: string, private llm: Llm | undefined, apiKey?: string) {
    this.url = url?.replace(/\/+$/, "") || undefined;
    this.apiKey = apiKey?.trim() || undefined;
    if (this.url) void this.check();
  }
  private headers(extra?: Record<string, string>): Record<string, string> {
    return { ...(extra ?? {}), ...(this.apiKey ? { authorization: `Bearer ${this.apiKey}` } : {}) };
  }

  /** typical latency of the active backend in ms (for deciding whether a think window is long enough) */
  expectedMs(): number { return this.jeffUp ? this.emaJeff : this.llm ? this.emaLlm : Number.POSITIVE_INFINITY; }
  private emaJeff = 200;
  private emaLlm = 700;

  backend(): Backend {
    if (this.jeffUp) return "jeff";
    if (this.llm?.available) return "llm";
    return "rules";
  }

  status() {
    const s = this.stats;
    return {
      backend: this.backend(), jeffUp: this.jeffUp,
      jeff: { requests: s.jeff, avgMs: s.jeff ? Math.round(s.jeffMs / s.jeff) : null, shed: s.shed, timeouts: s.timeouts },
      llm: { requests: s.llm, avgMs: s.llm ? Math.round(s.llmMs / s.llm) : null },
      failed: s.failed,
    };
  }

  /** health check with backoff (30 s … 5 min while down) */
  private async check() {
    if (!this.url || Date.now() < this.jeffNextCheck) return;
    this.jeffNextCheck = Date.now() + 30_000;
    try {
      const res = await fetch(`${this.url}/`, { headers: this.headers(), signal: AbortSignal.timeout(3000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      if (!this.jeffUp) console.log("[ai] JEV reachable at " + this.url + (this.model ? ` (model: ${this.model})` : ""));
      this.jeffUp = true; this.jeffFails = 0;
    } catch {
      if (this.jeffUp) console.log("[ai] JEV unreachable – falling back to LLM logprobs");
      this.jeffUp = false; this.jeffFails++;
      this.jeffNextCheck = Date.now() + Math.min(300_000, 30_000 * this.jeffFails);
    }
  }

  private async jeff(state: string, questions: Record<string, Question>, timeoutMs: number, prio: Prio): Promise<Answers> {
    if (!this.url) throw new Shed();
    // load shedding: routine questions are dropped (→ rules) instead of queueing up behind
    // each other and arriving too late anyway; important ones (council, events, life) may wait
    if (this.active >= JEFF_PARALLEL && this.queue.length >= (prio === "high" ? MAX_QUEUE_HIGH : MAX_QUEUE_LOW)) throw new Shed();
    const tq = performance.now(), tag = callerTag(["llm", "jev"]);
    if (this.active >= JEFF_PARALLEL) await new Promise<void>((r) => this.queue.push(r));
    this.active++;
    const t0 = performance.now();
    try {
      const res = await fetch(`${this.url}/v1/systemone`, {
        method: "POST", headers: this.headers({ "content-type": "application/json" }),
        body: JSON.stringify({ state, model: this.model, questions }),
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!res.ok) {
        const body = (await res.text()).slice(0, 200);
        if (res.status === 422 && /STATE_TRUNCATED|state.*too long|context/i.test(body)) throw new TooLong(body);
        throw new Error(`jev HTTP ${res.status}: ${body}`);
      }
      const j = (await res.json()) as { answers: Answers };
      const ms = performance.now() - t0;
      this.stats.jeff++; this.stats.jeffMs += ms;
      this.emaJeff = this.emaJeff * 0.9 + ms * 0.1;
      record({ t: Date.now(), client: "jev", model: this.model, tag, status: "ok", ms: Math.round(ms), waitMs: Math.round(t0 - tq) });
      return j.answers;
    } catch (e) {
      const timedOut = String(e).includes("TimeoutError") || String(e).includes("timed out");
      record({ t: Date.now(), client: "jev", model: this.model, tag, status: timedOut ? "timeout" : "error", ms: Math.round(performance.now() - t0), waitMs: Math.round(t0 - tq) });
      throw e;
    } finally {
      this.active--;
      this.queue.shift()?.();
    }
  }

  /** letter readout via the chat LLM, one forward pass per question */
  private async viaLlm(state: string, questions: Record<string, Question>, timeoutMs: number): Promise<Answers> {
    const llm = this.llm;
    if (!llm) throw new Error("no LLM backend configured");
    const sys = T.system;
    const out: Answers = {};
    const t0 = performance.now();
    await Promise.all(Object.entries(questions).map(async ([name, q]) => {
      const keys = q.type === "choice" ? Object.keys(q.criteria) : q.type === "noul" ? ["true", "false"] : q.criteria.map((_, i) => String(i));
      const descs = q.type === "choice" ? Object.values(q.criteria) : q.type === "noul" ? [q.criteria.true, q.criteria.false] : q.criteria;
      const letters = LETTERS.slice(0, keys.length);
      const user = `${state}\n\n${T.question}: ${q.instructions}\n` + letters.map((L, i) => `${L}) ${descs[i]}`).join("\n") + `\n\n${T.answer}`;
      const p = await llm.letterProbs(sys, user, letters, timeoutMs);
      const probs: Record<string, number> = {};
      keys.forEach((k, i) => (probs[k] = p[letters[i]!]!));
      const best = keys.reduce((a, b) => (probs[b]! > probs[a]! ? b : a));
      if (q.type === "choice") out[name] = { type: "choice", choice: best, probabilities: probs };
      else if (q.type === "noul") out[name] = { type: "noul", noul: probs.true! };
      else out[name] = { type: "score", score: Number(best), probabilities: probs };
    }));
    const ms = performance.now() - t0;
    this.stats.llm++; this.stats.llmMs += ms;
    this.emaLlm = this.emaLlm * 0.9 + ms * 0.1;
    return out;
  }

  /** Decide. Resolves to null if no AI backend could answer (caller falls back to rules). */
  async decide(state: string, questions: Record<string, Question>, timeoutMs = JEV_TIMEOUT_MS, prio: Prio = "low"): Promise<Answers | null> {
    if (this.url) void this.check();
    questions = shuffledOptions(questions);
    if (this.url && this.jeffUp) {
      try { const r = await this.jeff(state, questions, timeoutMs, prio); this.jeffErrRun = 0; return r; } catch (e) {
        if (e instanceof Shed) { this.stats.shed++; return null; }
        // state over the model's context (Ollaya /v1): rules for this one, backend stays up
        if (e instanceof TooLong) { this.stats.failed++; return null; }
        // [Jeff timeout] a timeout means Jeff is up but the GPU is busy (Nemotron bursts): decide by rules
        // instead of marking Jeff down — the Nemotron fallback would only add load where it hurts most
        if ((e as Error)?.name === "TimeoutError") { this.stats.failed++; this.stats.timeouts++; return null; }
        // a single timeout under load is not an outage: only 3 errors in a row mark Jeff down
        if (++this.jeffErrRun >= 3) {
          this.jeffUp = false; this.jeffFails++; this.jeffErrRun = 0;
          this.jeffNextCheck = Date.now() + 30_000;
          console.log("[ai] JEV (Ollaya) error, falling back to writing LLM logprobs:", String(e).slice(0, 160));
        }
        this.stats.failed++;
        return null;
      }
    }
    if (this.llm && this.llm.available && this.llm.busy < 6) {
      try { return await this.viaLlm(state, questions, timeoutMs); } catch { /* fall through */ }
    }
    this.stats.failed++;
    return null;
  }
}
