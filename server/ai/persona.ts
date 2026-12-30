// Compact description of an agent for the decision model and the dialogue LLM (in the world's language).
// "Conscience as values": temperament, conscience and beliefs go in as numbers + words;
// the nonlinear conscience curve itself stays in code (brain.ts → conscienceCurve).
import type { Agent, Sim } from "../sim.ts";
import { EMOTION_LABEL, SEASON_LABEL, jobLabel } from "../speech.ts";
import { T } from "../text/persona.ts";
import { stripMemoryPrefix } from "../text/sim.ts";
import { memoriesForPrompt } from "../memory.ts";

const lvl = (v: number) => T.levels[v < 0.2 ? 0 : v < 0.4 ? 1 : v < 0.6 ? 2 : v < 0.8 ? 3 : 4]!;
const pole = (v: number, neg: string, pos: string) =>
  v < -0.6 ? T.strongly(neg) : v < -0.2 ? neg : v <= 0.2 ? T.undecided : v <= 0.6 ? pos : T.strongly(pos);
const f2 = (v: number) => v.toFixed(2);

/** belief key (stable id) → [negative pole, positive pole] in the world's language */
export const BELIEF_POLES: Record<string, [string, string]> = T.beliefPoles;
/** belief key → name shown in prompts */
export const beliefName = (k: string) => T.beliefName[k] ?? k;

export function relLabel(v: number) {
  const r = T.relations;
  return v > 0.7 ? r[0] : v > 0.4 ? r[1] : v > 0.15 ? r[2] : v > -0.15 ? r[3] : v > -0.4 ? r[4] : r[5];
}

export interface PersonaOpts {
  /** compact only: memories shown. 1 = the newest (decision model, default); 3 = newest + best ranked + one random (dialogues) */
  memories?: 1 | 3;
  /** only what a routine decision needs (about a quarter of the text, twice as fast for the decision model): who, temperament, feeling, needs, relations, time */
  core?: boolean;
}

/** Persona text. `present`: other agents relevant to the situation (relationship lines for them). */
export function persona(sim: Sim, a: Agent, present: Agent[] = [], compact = false, opts: PersonaOpts = {}): string {
  const i = a.info, t = i.temperament, n = a.needs;
  const age = Math.floor(sim.age(a));
  const tm = sim.time();
  const hh = String(Math.floor(tm.minute / 60)).padStart(2, "0"), mm = String(tm.minute % 60).padStart(2, "0");
  const job = jobLabel(i.job, i.sex);
  const lines: string[] = [];
  lines.push(T.head(i.name, age, i.sex, job, a.spouse ? (sim.agents.get(a.spouse)?.info.name ?? "?") : undefined));
  // compact (routine decisions): words only, no numbers — about half the input tokens for Jeff
  const num = (v: number) => (compact ? "" : ` (${f2(v)})`);
  lines.push(T.temperament(`${lvl(t.curiosity)}${num(t.curiosity)}`, `${lvl(t.anxiety)}${num(t.anxiety)}`, `${lvl(t.sociability)}${num(t.sociability)}`, `${lvl(t.stubbornness)}${num(t.stubbornness)}`));
  if (!opts.core) {
    lines.push(T.conscience(`${lvl(i.conscience)}${num(i.conscience)}`, a.numbness > 0.15 ? `${T.numb}${num(a.numbness)}` : undefined));
    lines.push(T.beliefs(Object.entries(BELIEF_POLES).map(([k, [neg, pos]]) => T.beliefItem(beliefName(k), pole(a.beliefs[k] ?? 0, neg, pos), num(a.beliefs[k] ?? 0))).join("; ")));
  }
  lines.push(T.feeling(EMOTION_LABEL[a.emotion], compact ? undefined : f2(a.intensity), a.shown !== a.emotion ? EMOTION_LABEL[a.shown] : undefined,
    `${a.mood > 0.3 ? T.moods.good : a.mood < -0.3 ? T.moods.bad : T.moods.mid}${num(a.mood)}`));
  if (compact) {
    const needs = ([[T.needWords[0]!, n.hunger], [T.needWords[1]!, 1 - n.energy], [T.needWords[2]!, n.social], [T.needWords[3]!, n.curiosity], [T.needWords[4]!, n.faith]] as [string, number][])
      .filter(([, v]) => v > 0.6).map(([k]) => k);
    lines.push(T.needsCompact(needs, Math.round(a.coins)));
  } else
    lines.push(T.needsFull(f2(n.hunger), f2(1 - n.energy), f2(n.social), f2(n.curiosity), f2(n.faith), Math.round(a.coins)));
  if (a.mournUntil > sim.T) lines.push(T.mourns(sim.firstById(a.mournFor)));
  for (const p of present) {
    const v = a.rel[p.info.id] ?? 0;
    lines.push(T.relation(p.info.name, Math.floor(sim.age(p)), jobLabel(p.info.job, p.info.sex), relLabel(v), compact ? undefined : f2(v)));
  }
  if (opts.core) {
    lines.push(T.time(tm.year, tm.day, SEASON_LABEL[tm.season], hh, mm, sim.isSunday(), sim.placeOf(a)));
    return lines.join("\n");
  }
  const ideas = compact ? "" : sim.know.personaLine(a);
  if (ideas) lines.push(ideas);
  const goals = sim.life?.personaLine(a); // [Life] life goals
  if (goals) lines.push(goals);
  const drama = sim.drama?.personaLine(a); // drama.ts: reputation, feuds, injury
  if (drama) lines.push(drama);
  const fig = sim.figures?.personaLine(a); // [Figures] special figure's character / camp
  if (fig) lines.push(fig);
  const wesen = sim.wesen?.personaLine(a); // [Being] belief in the higher being at the altar
  if (wesen) lines.push(wesen);
  const gilde = sim.gilden?.personaLine(a); // [Guilds] guild memberships (secret ones too: the person knows)
  if (gilde) lines.push(gilde);
  const liebe = sim.naehe?.personaLine(a); // [Romance] courtship / secret affair
  if (liebe) lines.push(liebe);
  const entw = sim.entw?.personaLine(a); // [Development] office, apprenticeship, passing through
  if (entw) lines.push(entw);
  const geld = sim.geld?.personaLine(a); // [Money] habits, jewellery, billeting, bailiff
  if (geld) lines.push(geld);
  const mem = memoriesForPrompt(a.memories, sim.rng, sim.T, compact ? opts.memories ?? 1 : "full").map((m) => m.text).map((m) => (compact && m.length > 160 ? m.slice(0, 157) + "…" : m)).map(stripMemoryPrefix);
  if (mem.length) lines.push(T.recent + mem.join(" | "));
  lines.push(T.time(tm.year, tm.day, SEASON_LABEL[tm.season], hh, mm, sim.isSunday(), sim.placeOf(a)));
  return lines.join("\n");
}
