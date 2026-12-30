// [Memory] importance-ranked memories of a villager.
//  • Every memory has an `importance` (0–100, decimal) given when it is written, and a `createdAt` (absolute village minute).
//  • A memory lives `lifespanDays(importance)` days: 7 for trivia up to 90 for crucial events. Nobody remembers anything
//    longer than 90 days. The nightly pass (`nightlyExpiry`) removes what has outlived its time — plain code, no LLM, no JEV.
//  • The list holds at most MEM_MAX entries, newest first. When it overflows, the entry with the lowest `effective`
//    score (importance, fading with age) is dropped; the oldest goes on a tie.
//  • `memoriesForPrompt` decides what the LLM sees:
//      "full"  the two newest + one picked by weight from the rest (non-compact persona)
//      1       the newest one (compact persona for the decision model)
//      3       the newest + the highest effective score of the rest + one random pick of what remains (dialogues)
import { DAYS_PER_YEAR, MINUTES_PER_DAY } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Rng } from "./rng.ts";
import { MEMORY_PREFIX_RE } from "./text/sim.ts";

export interface Memory { text: string; importance: number; createdAt: number }

/** importance given by the writer of a memory (a few named levels; the stored value gets a small jitter and an emotion bonus) */
export const IMP = { crucial: 90, important: 70, love: 78, medium: 45, minor: 20, trivial: 10 } as const;

/** entries kept per villager */
export const MEM_MAX = 30;
/** no memory outlives this */
export const MEM_MAX_DAYS = 90;
/** … and none is gone sooner than this */
export const MEM_MIN_DAYS = 7;

const clamp100 = (v: number) => Math.max(0, Math.min(100, v));

/** how long a memory of this importance lasts, in days (7 … 90) */
export function lifespanDays(importance: number): number {
  return MEM_MIN_DAYS + (MEM_MAX_DAYS - MEM_MIN_DAYS) * (clamp100(importance) / 100) ** 1.2;
}

const ageDays = (m: Memory, now: number) => Math.max(0, (now - m.createdAt) / MINUTES_PER_DAY);
export const isExpired = (m: Memory, now: number) => ageDays(m, now) > lifespanDays(m.importance);

/** importance, fading with age: 100 % when new, 40 % at the end of its life */
export function effective(m: Memory, now: number): number {
  const frac = Math.min(1, ageDays(m, now) / lifespanDays(m.importance));
  return m.importance * (1 - 0.6 * frac);
}

/** the day written in the text ("R1 D171: …") as an absolute village minute (noon of that day); `fallback` when there is none */
function createdFromText(text: string, fallback: number): number {
  const m = MEMORY_PREFIX_RE.exec(text);
  if (!m) return fallback;
  const nums = m[0].match(/\d+/g);
  if (!nums || nums.length < 2) return fallback;
  const year = Number(nums[0]), day = Number(nums[1]);
  return ((year - 1) * DAYS_PER_YEAR + (day - 1)) * MINUTES_PER_DAY + MINUTES_PER_DAY / 2;
}

const LEGACY_PRIO: Record<number, number> = { 1: IMP.crucial, 2: IMP.important, 3: IMP.medium, 4: IMP.minor };

/** savegames: plain strings (before priorities), `{text, prio, t}` (priorities 1–4) or the current shape */
export function loadMemories(raw: unknown[], now: number): Memory[] {
  return raw.map((x) => {
    if (typeof x === "string") return { text: x, importance: IMP.medium, createdAt: createdFromText(x, now) };
    const m = x as { text: string; importance?: number; createdAt?: number; prio?: number; t?: number };
    return {
      text: m.text,
      importance: typeof m.importance === "number" ? m.importance : LEGACY_PRIO[m.prio ?? 3] ?? IMP.medium,
      createdAt: typeof m.createdAt === "number" ? m.createdAt : m.t && m.t > 0 ? m.t : createdFromText(m.text, now),
    };
  });
}

/** add on top; if the list is longer than MEM_MAX afterwards, the least effective entry (not the new one) goes */
export function insertMemory(list: Memory[], m: Memory, now: number): void {
  list.unshift(m);
  if (list.length <= MEM_MAX) return;
  let worst = 1, worstScore = Infinity;
  for (let i = list.length - 1; i >= 1; i--) { // from the oldest: the oldest wins a tie
    const sc = effective(list[i]!, now);
    if (sc < worstScore) { worstScore = sc; worst = i; }
  }
  list.splice(worst, 1);
}

/** what the LLM gets to see (see the top of this file); expired entries are never shown */
export function memoriesForPrompt(list: Memory[], rng: Rng, now: number, mode: "full" | 1 | 3): Memory[] {
  const live = list.filter((m) => !isExpired(m, now));
  if (mode === 1) return live.slice(0, 1);
  if (mode === 3) {
    const newest = live[0];
    if (!newest) return [];
    const rest = live.slice(1);
    if (!rest.length) return [newest];
    let top = rest[0]!;
    for (const m of rest) if (effective(m, now) > effective(top, now)) top = m;
    const others = rest.filter((m) => m !== top);
    return others.length ? [newest, top, rng.pick(others)] : [newest, top];
  }
  const head = live.slice(0, 2);
  const rest = live.slice(2);
  if (!rest.length) return head;
  const n = live.length;
  const pick = rng.weighted(rest, (m) => (clamp100(m.importance) / 20) ** 1.5 * (1 + 0.5 * (1 - live.indexOf(m) / n)));
  return [...head, pick];
}

/** called once per village night: every memory that has outlived its time is gone */
export function nightlyExpiry(s: Sim): void {
  for (const a of s.living()) forgetExpired(a, s.T);
}

export function forgetExpired(a: Agent, now: number): void {
  if (!a.memories.some((m) => isExpired(m, now))) return;
  const keep = a.memories.filter((m) => !isExpired(m, now));
  a.memories.splice(0, a.memories.length, ...keep);
}
