// [Monolog] god action "Tell me about you": the selected person stops where they stand and tells everybody around
// about themselves: 5 speech bubbles, one after another. The 5 statements come from the LLM, built from the person's
// whole profile (persona: temperament, beliefs, feelings, relations, goals, memories …); without an LLM a template
// text built from the same profile is used. People nearby stop and listen.
import type { GodEvent } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import type { Llm } from "./ai/llm.ts";
import { looseJson } from "./ai/llm.ts";
import { persona } from "./ai/persona.ts";
import { effective, IMP } from "./memory.ts";
import { stripMemoryPrefix, isDeparture } from "./text/sim.ts";
import { T, type Kin } from "./text/monolog.ts";

export const MONOLOG_GODS: GodEvent[] = ["self_tell"];

/** statements per speech */
export const MONOLOG_LINES = 5;
const SAY_MS = 8200;   // bubble lifetime (see Sim.stepConvs)
const GAP_MS = 6500;   // real time between two statements
const HOLD_MIN = 900;  // village minutes the tasks are held; released earlier by finish()
const LISTEN_RADIUS = 14;
const LISTENERS_MAX = 8;
const MAX_CHARS = 190;

interface Speech { id: string; lines: string[]; idx: number; nextReal: number; endReal: number; listeners: string[]; ready: boolean }

/** people who are gone from this person's life (dead or left), the closest first */
function gone(s: Sim, a: Agent): { o: Agent; kin: Kin; how: string }[] {
  const out: { o: Agent; kin: Kin; how: string; w: number }[] = [];
  const parents = a.info.parents;
  for (const [id, v] of Object.entries(a.rel)) {
    const o = s.agents.get(id);
    if (!o || o.alive) continue;
    const kin: Kin = a.spouse === id ? "spouse" : a.exSpouse === id ? "ex" : parents.includes(id) ? "parent" : o.info.parents.includes(a.info.id) ? "child"
      : parents.some((p) => o.info.parents.includes(p)) ? "sibling" : v > 0.45 ? "friend" : "other";
    if (kin === "other" && Math.abs(v) < 0.3) continue;
    out.push({ o, kin, how: isDeparture(o.cause) ? T.goneLeft : T.goneDead, w: Math.abs(v) + (kin === "other" || kin === "friend" ? 0 : 1) });
  }
  return out.sort((p, q) => q.w - p.w).slice(0, 3);
}

/** the persona text plus everything this person could say about themselves: gone people, strongest memories, closest and worst relations */
export function profileFor(s: Sim, a: Agent): string {
  const rel = Object.entries(a.rel).map(([id, v]) => ({ o: s.agents.get(id), v })).filter((x): x is { o: Agent; v: number } => !!x.o?.alive);
  const present: Agent[] = [];
  const spouse = a.spouse ? s.agents.get(a.spouse) : undefined;
  if (spouse?.alive) present.push(spouse);
  for (const x of [...rel].sort((p, q) => q.v - p.v).slice(0, 2)) if (!present.includes(x.o) && x.v > 0.3) present.push(x.o);
  const foe = [...rel].sort((p, q) => p.v - q.v)[0];
  if (foe && foe.v < -0.15 && !present.includes(foe.o)) present.push(foe.o);
  const base = persona(s, a, present);
  const lost = gone(s, a).map((g) => T.goneItem(g.o.info.name, T.kin[g.kin], g.how));
  const mem = [...a.memories].sort((p, q) => effective(q, s.T) - effective(p, s.T)).map((m) => stripMemoryPrefix(m.text)).filter((m) => !base.includes(m)).slice(0, 4);
  return base + (lost.length ? `\n${T.goneHead}${lost.join("; ")}` : "") + (mem.length ? `\n${T.memHead}${mem.join(" | ")}` : "");
}

export function buildPrompt(s: Sim, a: Agent) {
  return { system: T.sys, user: T.user(profileFor(s, a), s.first(a), T.open) };
}

const cleanLine = (x: unknown): string => {
  let t = String(x ?? "").replace(/\s+/g, " ").replace(/^[\s\d.)\-–•*"„“«]+/, "").replace(/["”“»]+$/, "").trim();
  if (t.length > MAX_CHARS) { const cut = t.slice(0, MAX_CHARS); const i = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("! "), cut.lastIndexOf("? ")); t = i > 40 ? cut.slice(0, i + 1) : cut.replace(/\s+\S*$/, "") + "…"; }
  return t;
};

/** the statements out of the model's answer (JSON, else one statement per line); empty when unusable */
export function parseLines(txt: string): string[] {
  const j = looseJson(txt);
  let raw: unknown[] = Array.isArray(j?.lines) ? j.lines : [];
  if (!raw.length) raw = txt.split("\n").map((l) => l.trim()).filter((l) => l.length > 12 && !/^[{}\[\]]/.test(l));
  return raw.map(cleanLine).filter((l) => l.length >= 8).slice(0, MONOLOG_LINES);
}

/** template statements from the profile (no LLM), in the order plan, miss, desire, fear, secret */
export function fallbackLines(s: Sim, a: Agent): string[] {
  const F = T.fb, t = a.info.temperament, n = a.needs;
  const goal = s.life.detail(a).goals?.find((g) => g.state === "aktiv");
  const lost = gone(s, a)[0];
  const foe = Object.entries(a.rel).map(([id, v]) => ({ o: s.agents.get(id), v })).filter((x) => x.o?.alive && x.v < -0.3).sort((p, q) => p.v - q.v)[0];
  const wants: [number, string][] = [[n.social, F.desire.social], [n.curiosity, F.desire.curiosity], [n.faith, F.desire.faith], [n.hunger, F.desire.hunger], [a.coins < 8 ? 0.6 : 0, F.desire.coins]];
  const want = wants.sort((p, q) => q[0] - p[0])[0]!;
  const partner = s.naehe.partnerOf(a);
  const secret = partner && s.naehe.hasAffair(a) ? F.secret.lover(s.first(partner)) : partner ? F.secret.sweetheart(s.first(partner))
    : a.numbness > 0.3 ? F.secret.numb : t.sociability > 0.6 ? F.secret.lonely : t.sociability < 0.35 ? F.secret.longing : F.secret.doubt;
  return [
    goal ? F.plan(goal.text) : F.planDefault,
    lost ? F.miss(lost.o.info.name.split(" ")[0]!, T.kin[lost.kin]) : F.missDefault,
    want[0] > 0.45 ? want[1] : F.desire.default,
    foe ? F.fear.foe(s.first(foe.o!)) : n.hunger > 0.6 ? F.fear.hunger : t.anxiety > 0.55 ? F.fear.anxious : F.fear.default,
    secret,
  ];
}

/** ask the LLM for the 5 statements; `source` tells where they came from. Missing statements are filled from the templates. */
export async function generate(s: Sim, a: Agent, llm: Llm | undefined): Promise<{ lines: string[]; source: "llm" | "template" }> {
  const fb = fallbackLines(s, a);
  if (llm?.available) {
    try {
      const { system, user } = buildPrompt(s, a);
      const lines = parseLines(await llm.chat(system, user, 700, 60000, 0.9));
      if (lines.length >= 3) return { lines: fb.map((f, i) => lines[i] ?? f), source: "llm" };
    } catch { /* template below */ }
  }
  return { lines: fb, source: "template" };
}

export class Monolog {
  private active = new Map<string, Speech>();
  constructor(private s: Sim) {}

  /** god button: the person stops and tells everybody about themselves */
  tell(a: Agent): boolean {
    const s = this.s;
    if (!a.alive || s.age(a) < 8 || this.active.has(a.info.id)) return false;
    if (a.inside) { const b = s.bById.get(a.inside); if (b) { a.x = b.door.x + 0.5; a.y = b.door.y + 0.5; } a.inside = undefined; }
    s.assign(a, { kind: "monolog", activity: "talking", duration: HOLD_MIN, intentWalk: "", intentDo: T.say, noTalk: true }); // no destination: stands right here
    a.moving = false;
    const centre = { x: Math.floor(a.x), y: Math.floor(a.y) };
    const listeners = s.living()
      .filter((o) => o !== a && !o.inside && s.age(o) >= 3 && o.task?.kind !== "sleep" && Math.hypot(o.x - a.x, o.y - a.y) <= LISTEN_RADIUS)
      .sort((p, q) => Math.hypot(p.x - a.x, p.y - a.y) - Math.hypot(q.x - a.x, q.y - a.y)).slice(0, LISTENERS_MAX);
    const spots = s.neighbourTiles(centre, 3).filter((p) => Math.abs(p.x - centre.x) + Math.abs(p.y - centre.y) >= 2);
    for (const o of listeners) {
      const { outside: out } = s.taskHelpers(o);
      s.assign(o, out(spots.length ? spots : [centre], "idle", HOLD_MIN, T.listenWalk, T.listenDo(s.first(a)), { kind: "monolog_listen", noTalk: true, wander: undefined }));
    }
    const sp: Speech = { id: a.info.id, lines: [], idx: 0, nextReal: Infinity, endReal: Infinity, listeners: listeners.map((o) => o.info.id), ready: false };
    this.active.set(a.info.id, sp);
    console.log(`[monolog] ${a.info.name} tells about themselves, ${listeners.length} listeners`);
    void generate(s, a, s.ai?.llm).then(({ lines, source }) => {
      if (this.active.get(sp.id) !== sp) return;
      console.log(`[monolog] ${a.info.name}: ${lines.length} statements (${source})`);
      sp.lines = lines; sp.ready = true; sp.nextReal = 0;
    });
    return true;
  }

  step(nowReal: number) {
    if (!this.active.size) return;
    const s = this.s;
    for (const sp of [...this.active.values()]) {
      const a = s.agents.get(sp.id);
      if (!a?.alive || a.task?.kind !== "monolog") { this.finish(sp, false); continue; }
      if (!sp.ready) continue;
      if (sp.idx < sp.lines.length && nowReal >= sp.nextReal) {
        a.say = { text: sp.lines[sp.idx]!, untilReal: nowReal + SAY_MS };
        sp.idx++;
        sp.nextReal = nowReal + GAP_MS;
        if (sp.idx >= sp.lines.length) sp.endReal = nowReal + SAY_MS;
      } else if (sp.idx >= sp.lines.length && nowReal >= sp.endReal) this.finish(sp, true);
    }
  }

  private finish(sp: Speech, done: boolean) {
    const s = this.s;
    this.active.delete(sp.id);
    const a = s.agents.get(sp.id);
    const release = (x: Agent | undefined, kind: string) => {
      if (!x?.alive || x.task?.kind !== kind) return;
      if (x.phase === "do" && x.task) x.task.until = s.T; else x.task = undefined;
    };
    release(a, "monolog");
    for (const id of sp.listeners) release(s.agents.get(id), "monolog_listen");
    if (!done || !a?.alive) return;
    a.needs.social = Math.max(0, a.needs.social - 0.3);
    s.remember(a, T.memSelf, IMP.medium);
    for (const id of sp.listeners) {
      const o = s.agents.get(id);
      if (!o?.alive) continue;
      s.setRel(o, a, (o.rel[a.info.id] ?? 0) + 0.04);
      s.remember(o, T.memListen(s.first(a)), IMP.minor);
    }
    s.story(`monolog:${sp.id}`, 3, "misc", T.chron(a.info.name), [a.info.id, ...sp.listeners.slice(0, 3)]);
  }
}
