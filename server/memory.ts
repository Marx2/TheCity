// [Memory] importance-ranked memories of a villager.
//  • insertMemory: a new memory goes on top. Once the list is full, position 13 is a candidate: it is dropped when it
//    is less important than all nine entries below it; otherwise those nine move down and the least important of them
//    is trimmed (the oldest on a tie). Forgotten entries leave no gap: the list simply closes up.
//  • memoriesForPrompt: the LLM sees the two newest memories plus one picked by weight (priority, newer a bit more).
//  • nightlyForgetting: once per night at most NIGHT_CALLS villagers whose list holds MEM_FORGET_AT or more entries
//    forget memories (longest time since their last forgetting first). One LLM call per villager picks 0–5 of the
//    older memories (positions 13–30); an answer without any is fine. Without an LLM (or with an unusable answer)
//    the oldest one is cut.
import type { MemPrio } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Rng } from "./rng.ts";
import { looseJson } from "./ai/llm.ts";
import { stripMemoryPrefix } from "./text/sim.ts";
import { T } from "./text/memory.ts";

export interface Memory { text: string; prio: MemPrio; t: number }

/** entries kept per villager */
export const MEM_MAX = 30;
/** index of the candidate (position 13): positions 2–12 are never touched by insertion or forgetting */
const MEM_TOP = 12;
/** villagers forget only once their list holds this many entries (otherwise the tail never fills) */
export const MEM_FORGET_AT = 24;
/** villagers who forget memories in one night (each one an LLM call) */
export const NIGHT_CALLS = 20;
/** the LLM may pick at most this many memories to forget per night */
const FORGET_MAX = 5;

const PRIO_WEIGHT: Record<MemPrio, number> = { 1: 8, 2: 4, 3: 2, 4: 1 };

/** savegames before memories had priorities: plain strings, medium priority */
export function loadMemories(raw: unknown[]): Memory[] {
  return raw.map((m) => (typeof m === "string" ? { text: m, prio: 3 as MemPrio, t: 0 } : m as Memory));
}

/** add on top; the list is at most MEM_MAX long afterwards (see the rule at the top of this file) */
export function insertMemory(list: Memory[], m: Memory): void {
  list.unshift(m);
  if (list.length <= MEM_MAX) return;
  // now 31 entries: 0 new, 1–11 untouched, 12 candidate, 13–21 the nine below it
  const cand = list[MEM_TOP]!;
  if (list.slice(MEM_TOP + 1, MEM_TOP + 10).every((x) => cand.prio > x.prio)) { list.splice(MEM_TOP, 1); return; }
  let worst = MEM_TOP + 1;
  for (let i = MEM_TOP + 1; i <= MEM_TOP + 9; i++) if (list[i]!.prio >= list[worst]!.prio) worst = i;
  list.splice(worst, 1);
}

/** the memories the LLM gets to see: newest two, plus one chosen by weight from the rest (compact: newest only) */
export function memoriesForPrompt(list: Memory[], rng: Rng, compact: boolean): Memory[] {
  if (compact) return list.slice(0, 1);
  const head = list.slice(0, 2);
  const rest = list.slice(2);
  if (!rest.length) return head;
  const n = list.length;
  const pick = rng.weighted(rest, (m) => PRIO_WEIGHT[m.prio] * (1 + 0.5 * (1 - list.indexOf(m) / n)));
  return [...head, pick];
}

function forget(a: Agent, gone: Memory[]) {
  const set = new Set(gone);
  const keep = a.memories.filter((m) => !set.has(m));
  a.memories.splice(0, a.memories.length, ...keep);
}

/** the numbered positions 13–30 the LLM answered with, as memory objects (at most FORGET_MAX, no duplicates); undefined = no usable answer */
function chosenFrom(txt: string, shown: Memory[]): Memory[] | undefined {
  const j = looseJson(txt);
  if (!Array.isArray(j?.vergessen)) return undefined;
  const out = new Set<Memory>();
  for (const n of j.vergessen as unknown[]) {
    const m = shown[Math.trunc(Number(n)) - MEM_TOP - 1];
    if (m) out.add(m);
    if (out.size >= FORGET_MAX) break;
  }
  return [...out];
}

/** called once per village day (night); the calls are fire-and-forget, the result is applied when it arrives */
export function nightlyForgetting(s: Sim): void {
  const day = s.dayAbs();
  const due = s.living()
    .filter((a) => a.memories.length >= MEM_FORGET_AT)
    .sort((x, y) => (x.lastCompacted ?? -1) - (y.lastCompacted ?? -1) || x.info.id.localeCompare(y.info.id))
    .slice(0, NIGHT_CALLS);
  const llm = s.ai?.llm;
  for (const a of due) {
    a.lastCompacted = day;
    const shown = a.memories.slice(MEM_TOP);
    if (!llm || !llm.available) { forget(a, shown.slice(-1)); continue; }
    const lines = shown.map((m, i) => `${MEM_TOP + 1 + i}) [${m.prio}] ${stripMemoryPrefix(m.text).slice(0, 200)}`);
    llm.chat(T.system, T.user(a.info.name, Math.floor(s.age(a)), lines), 80, 20000, 0.4)
      .then((txt) => {
        if (!a.alive) return;
        forget(a, chosenFrom(txt, shown) ?? shown.slice(-1));
      })
      .catch(() => { if (a.alive) forget(a, shown.slice(-1)); });
  }
}
