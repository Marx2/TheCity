// TheCity — "Nähe" / romance: courtship, dates, nights together, secret affairs and the gossip about them.
//
// Couples come in three kinds:
//  • married – mutual `spouse`. They share a home, so their nights are checked at home (21:00 … 01:00, every 30 minutes).
//  • dating  – two unmarried (or widowed or divorced) people from 16 on who court each other ("sweethearts").
//  • affair  – a married adult and somebody else. Rare, secret, risky; settled within 30 days as a break-up or a divorce.
// Dating and affairs happen by DAY and need a real meeting. Nobody falls in love by magic:
//  • a courtship or an affair starts from a conversation (Sim.endConv → `onTalk`) between two people who like each other;
//  • then the couple meets on DATES (`kind: "date"` tasks): both walk to a venue – a stroll at the river or the hills, a jug at
//    the inn, a visit at one home, or a hideaway far from the houses (affairs mostly use the last two) – and only when both
//    have arrived is the date "on". Dating pairs date in the daytime (10–19:30), affairs any time of the day (8–21);
//    nothing happens at night except between married couples, who are home together anyway.
//  • At a private venue with nobody else around, an adult couple may become intimate (never anybody under ROMANCE_ADULT_AGE,
//    18 by default: the lower
//    dating age is 16, but 16–17 year olds only stroll, drink at the inn or visit; they must also stay within 3 years of
//    each other and never start a courtship with an adult).
// Texts are told plainly (no more "abstract, family-friendly"), but never graphically.
//
// What is written down:
//  • memories of the people involved (variants per venue, throttled so they do not flood the memory list) and what they
//    say when they meet (speech bubbles);
//  • chronicle (kind "love"): courtship begins, break-ups, a jilted sweetheart, "have become lovers"; for the observer only
//    (never told by anybody): quiet nights of married couples and the secret start of an affair;
//  • rumours: whoever is near (outdoors, in the inn, next door) may notice a date; the entry is known to that one person
//    only (`Sim.addChron(…, only)`) and then spreads through the conversations (Sim.pickTopic → hear). The betrayed spouse
//    is shielded from it, but may still hear it from a close friend or catch the couple in person – then there is a scene;
//  • persona line for the dialogue / decision models.
// Traces besides text: mood, bond, a soft "love" glow, a heart above the host house (violet for an affair) and, for married
// couples, a slightly higher chance of a child in the birth roll (birthMult).
//
// sim.ts calls `naehe.step()` (each step), `birthMult` in the birth roll, `marryMult` in the marriage roll, and `onTalk`,
// `onMarry`, `onDeath`, `onNews`, `mayTell`, `relKind`, `personaLine`, `save`, `load` (all marked [Transport] or [Romance]).
import { MINUTES_PER_DAY, DAYS_PER_YEAR, type Building } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import { clamp } from "./rng.ts";
import { persona } from "./ai/persona.ts";
import { IMP } from "./memory.ts";
import { T as BT } from "./text/brain.ts";
import { T, type Venue } from "./text/naehe.ts";
import { T as RT } from "./text/romance.ts";
import { ROMANCE_ADULT_AGE, ROMANCE_HEAT_MAX, FERTILE_MAX_AGE, DATING_MIN_AGE } from "./config.ts";
import { SEEDS, type Heat, type Seed, type SeedId } from "./romance-seeds.ts";

const CHECKS_PER_NIGHT = 8;        // 21:00 … 01:00 every 30 minutes
const MIN_GAP_DAYS = 2;            // between two nights of a married couple
const NIGHT_BASE_MARRIED = 0.5;    // chance per night for a young, happy, loving married couple (≈ 2–3 times a week once the factors are in)
const BABY_WISH_BOOST = 1.5;       // night chance factor for a couple who wants a child (active life goal "kind")
const REL_MIN = { married: 0.15, dating: 0.2, affair: 0.3 } as const; // mutual affinity needed for a night/date
const REL_INTIMATE = { dating: 0.35, affair: 0.4 } as const;           // … and for an intimate moment

const DATING_PER_TALK = 0.5;       // chance that a conversation of two fitting singles who like each other starts a courtship
const DATING_CAP = 0.3;            // at most this share of the singles is courting at the same time
const AFFAIR_PER_TALK = 0.035;     // chance per conversation of a married person with someone they like (scaled by the marriage, conscience …)
const AFFAIR_CAP = 0.15;           // share of married adults that may be in an affair at the same time
const TALK_REL_MIN = 0.15;         // a talk can start a courtship / affair when each of the two likes the other at least this much …
const TALK_MUTUAL_MIN = 0.25;      // … and their mutual affinity is at least this
const AFFAIR_REL_MIN = 0.3;        // an affair needs a bit more: the cheater's liking of the lover, and the mutual affinity (the REL_MIN date minimum)
const AFFAIR_MUTUAL_MIN = 0.35;
const SPARK = { dating: 0.06, affair: 0.01 } as const;            // affinity both gain from a talk between a pair who could fall in love
const SPARK_MIN_MUTUAL = -0.1;                                    // … unless they are close to enemies
const ENCOUNTER_BOOST = { dating: 5, affair: 1.5 } as const;      // such a pair talks this much more often when they meet (partners: ×2.5)

const DATE_HOURS = { dating: [17, 21], affair: [8, 21] } as const; // courtships after work, affairs in the daytime (never at night)
const DATE_SLOT_P = { dating: 0.08, affair: 0.05 } as const;         // per 30 minutes inside the window, once the pause is over
const DATE_PAUSE_DAYS = { dating: [1, 2], affair: [0.4, 0.6] } as const;
const FADE_AFTER = 14 * MINUTES_PER_DAY; // without contact this long, the bond fades
const FADE_STEP = 0.02;                  // affinity lost per day while it fades
const JEALOUS_P = 0.35;                  // chance that a partner learns of a talk with a rival
const DATE_MINUTES_CAP = 180;            // dating time per person and day (work and life goals come first)
const PUBLIC_KINDS: string[] = ["church", "market", "school"]; // public meeting places for dates
const INTIMATE_P = { dating: 0.35, affair: 0.6 } as const;          // at a private venue, both adults, nobody else there
const CAUGHT_SUSPICION = 0.03;     // per affair date: the betrayed spouse becomes suspicious and finds out
const LOVE_STORIES_PER_DAY = 5;
const SPARK_SHARE = 0.06;          // share of the eligible villagers who feel a daily spark for somebody (at least one)
const SPARK_REL = 0.04;            // affinity gained towards the one they feel it for (the other one gets less, when a "God told me" spark is true)
const AFFAIR_MAX_DAYS = 30;        // an affair ends by then: back to the marriage (break-up) or divorce
const AFFAIR_RAMP = 0.1;           // extra chance per day, growing with the square of age/30, that it ends sooner
const DIVORCE_SHARE = 0.4;         // share of the leaver's coins the left spouse gets
const REMARRY_DAYS = 360;          // a year after a divorce marrying again is likelier …
const REMARRY_BOOST = 3;           // … for the marriage roll
const REMARRY_DATING = 2.5;        // … and for a courtship to start from a talk
const INN_ROOMS = 8;               // guests at the inn at most (when somebody has to move out)
const EARLY_BIRTH_DAYS = 240;      // a child born this soon after the wedding is village gossip
const BUZZ_DECAY = 0.8;            // share of the romance buzz that stays from one day to the next

type Kind = "married" | "dating" | "affair";
interface DateState { venue: Venue; expires: number; host?: string; spot?: { x: number; y: number }; dur: number; met: boolean; /** who has set out (or is there) and is not done yet */ joined: string[]; /** who has set out at all */ assigned: string[]; /** when the date was set */ set: number; /** a night of love: intimate for sure */ love?: boolean }
export interface Couple {
  a: string; b: string; kind: "dating" | "affair"; since: number;
  /** affair: who is married and cheats */ cheat?: string;
  /** earliest absolute minute of the next date */ nextDate?: number;
  /** dates so far / intimate moments so far */ dates?: number; intimate?: number;
  /** the date going on right now (not saved) */ date?: DateState;
  /** absolute minute of the last date, talk or night together */ lastContact?: number;
  /** affair: the day the betrayed spouse found out (then it is settled the next day) */ exposed?: number;
  /** affair: the day it is settled (break-up or divorce) */ resolveAt?: number;
}
interface Rumour { kind: "secret" | "affair" | "dating" | "private"; ids: string[] }
export interface NaeheSave { v: 2; couples: Omit<Couple, "date">[]; rumours: Record<string, Rumour>; last: Record<string, number>; hist?: Record<string, number[]>; wed?: Record<string, number> }

function mulberry(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export class Naehe {
  private rnd: () => number;
  private lastSlot = -1;
  /** wife id → absolute night of the last moment of the married couple (spacing + birth roll) */
  private last = new Map<string, number>();
  /** wife id → the last few nights of the married couple (fertility in the birth roll) */
  private hist = new Map<string, number[]>();
  couples: Couple[] = [];
  private byAgent = new Map<string, Couple>();
  /** chronicle entry id → what it is about (who may tell whom) */
  private rumours = new Map<number, Rumour>();
  private dayDone = -1;
  private loveDay = -1; private loveCount = 0;
  private hideCache?: { day: number; tiles: { x: number; y: number }[] };
  stats = { moments: 0, nights: 0, couplesChecked: 0, datingStarted: 0, breakups: 0, divorces: 0, affairsStarted: 0, dates: 0, datesStandUp: 0, intimate: 0, rumours: 0, exposed: 0, caught: 0, jilted: 0, kisses: 0, partnerTalks: 0, jealous: 0, faded: 0, publicDates: 0, met: 0, missed: 0, sparks: 0 };
  private nightSeen = -1;
  private dateMinutes = new Map<string, { day: number; min: number }>();
  private loveNightAt?: number;
  /** recent dates per person (localized lines, newest first) for the freetime panel */
  private dateLog = new Map<string, string[]>();
  private quiet = false;
  /** [AI] agent id → absolute minute until which they are jealous / suspicious (not saved) */
  private jealousUntil = new Map<string, number>();
  /** [AI] affairs whose settlement is waiting for the decision model */
  private settling = new Set<Couple>();
  /** day of the wedding per spouse (early-birth gossip; saved) */
  private wed = new Map<string, number>();
  /** romance buzz per person: rises with dates, intimacy, sparks and quarrels, fades every day (not saved) */
  private buzz = new Map<string, number>();
  /** the last talk seeds per speaker, so they do not repeat at once (not saved) */
  private recentSeeds = new Map<string, SeedId[]>();
  /** lines spoken per topic, for the weekly log (not saved) */
  private topicCounts: Record<string, number> = {};

  constructor(private s: Sim) { this.rnd = mulberry((s.seed ?? 1) * 31 + 7); }

  // ------------------------------------------------------------ helpers
  private age(a: Agent) { return ((a.deathAbs ?? this.s.T) - a.birthAbs) / (MINUTES_PER_DAY * DAYS_PER_YEAR); }
  private ag(id?: string) { const a = id ? this.s.agents.get(id) : undefined; return a?.alive ? a : undefined; }
  private first(a: Agent) { return this.s.first(a); }
  private pick<X>(xs: X[]): X { return xs[Math.min(xs.length - 1, Math.floor(this.rnd() * xs.length))]!; }
  private range(lo: number, hi: number) { return lo + this.rnd() * (hi - lo); }
  private spouseOf(a: Agent) { return this.ag(a.spouse); }
  private single(a: Agent) { return !this.spouseOf(a); }
  private excluded(a: Agent) {
    const j = a.info.job;
    if (j === "priest" || j === "child" || j === "pilgrim" || j === "peddler") return true;
    try { return !!this.s.figures.kindOf(a); } catch { return false; }
  }
  private bad(a: Agent) { return a.mournUntil > this.s.T; }
  private other(c: Couple, a: Agent) { return this.ag(c.a === a.info.id ? c.b : c.a); }
  private index() { this.byAgent.clear(); for (const c of this.couples) { this.byAgent.set(c.a, c); this.byAgent.set(c.b, c); } }
  private add(c: Couple) { c.lastContact = this.s.T; this.couples.push(c); this.byAgent.set(c.a, c); this.byAgent.set(c.b, c); }
  private drop(c: Couple) {
    const a = this.ag(c.a), b = this.ag(c.b);
    if (c.date) this.abortDate(c, a, b, false);
    this.couples = this.couples.filter((x) => x !== c); this.byAgent.delete(c.a); this.byAgent.delete(c.b);
  }
  private mem(a: Agent, text: string, importance?: number) { this.s.remember(a, text, importance); }
  private touch(c: Couple) { c.lastContact = this.s.T; }
  private logDate(a: Agent, text: string) { const l = this.dateLog.get(a.info.id) ?? []; l.unshift(text); if (l.length > 4) l.pop(); this.dateLog.set(a.info.id, l); }
  /** the recent dates of a person, for the freetime panel */
  recentDates(a: Agent): string[] { return this.dateLog.get(a.info.id) ?? []; }
  private dateTimeLeft(a: Agent) { const d = this.s.dayAbs(), e = this.dateMinutes.get(a.info.id); return DATE_MINUTES_CAP - (e && e.day === d ? e.min : 0); }
  private spendDate(a: Agent, min: number) { const d = this.s.dayAbs(), e = this.dateMinutes.get(a.info.id); this.dateMinutes.set(a.info.id, { day: d, min: (e && e.day === d ? e.min : 0) + min }); }
  private publicBuildings() { return this.s.buildings.filter((k) => PUBLIC_KINDS.includes(k.kind)); }
  /** Sim.tryEncounters: partners find each other more easily */
  partnered(a: Agent, b: Agent) { const c = this.byAgent.get(a.info.id); return !!c && (c.a === b.info.id || c.b === b.info.id); }
  partnerOf(a: Agent) { const c = this.byAgent.get(a.info.id); return c ? this.other(c, a) : undefined; }
  /** [AI] a secret affair is going on */
  hasAffair(a: Agent) { return this.byAgent.get(a.info.id)?.kind === "affair"; }
  /** [AI] jealous or suspicious right now (a rumour, a talk with a rival, a scene) */
  isJealous(a: Agent) { return (this.jealousUntil.get(a.info.id) ?? 0) > this.s.T; }
  private jealous(a: Agent, days: number) { this.jealousUntil.set(a.info.id, this.s.T + days * MINUTES_PER_DAY); }
  /** [AI] how `b` stands to `a` for the dialogue prompt: spouse, sweetheart, secret lover, or somebody they could fall for */
  bondOf(a: Agent, b: Agent): "spouse" | "sweetheart" | "lover" | "spark" | undefined {
    if (a.spouse === b.info.id) return "spouse";
    const k = this.relKind(a, b);
    if (k) return k;
    return a.alive && b.alive && this.encounterBoost(a, b) > 1 ? "spark" : undefined;
  }
  /** [AI] Sim.pickTopic: a jealous partner talks of jealousy; a pair who could fall in love flirts (romance talk: romanceTalk) */
  topicFor(sp: Agent, li: Agent): "jealousy" | "courtship" | undefined {
    if (sp.spouse === li.info.id || this.partnered(sp, li)) return this.isJealous(sp) && this.rnd() < 0.7 ? "jealousy" : undefined;
    return this.encounterBoost(sp, li) > 1 && this.rnd() < 0.3 ? "courtship" : undefined;
  }

  /** romance buzz: a recent event makes a person talk about love, bodies and their life more */
  private hype(a: Agent, x: number) { this.buzz.set(a.info.id, clamp((this.buzz.get(a.info.id) ?? 0) + x, 0, 1)); }
  buzzOf(a: Agent) { return this.buzz.get(a.info.id) ?? 0; }
  private decayBuzz() { for (const [k, v] of [...this.buzz]) { const n = v * BUZZ_DECAY; if (n < 0.02) this.buzz.delete(k); else this.buzz.set(k, n); } }

  /** the heat a talk between two may have: 0 discreet (always, below the adult age), 1 frank (somewhat close), 2 explicit (a close bond, in the same house); never above ROMANCE_HEAT_MAX */
  heatFor(a: Agent, b: Agent): Heat {
    if (this.age(a) < ROMANCE_ADULT_AGE || this.age(b) < ROMANCE_ADULT_AGE) return 0;
    const m = this.s.mutual(a, b);
    if (m < 0.3) return 0;
    const bond = this.bondOf(a, b);
    const h = m >= 0.5 && (bond === "spouse" || bond === "sweetheart" || bond === "lover") && !!a.inside && a.inside === b.inside ? 2 : 1;
    return Math.min(h, ROMANCE_HEAT_MAX) as Heat;
  }

  /** can this talk seed be told between these two at this heat? */
  private seedFits(x: Seed, a: Agent, b: Agent, heat: Heat): boolean {
    const s = this.s;
    if (x.heat > heat) return false;
    const bond = this.bondOf(a, b);
    if (x.bond === "romantic" && !bond) return false;
    if (x.bond === "bonded" && bond !== "spouse" && bond !== "sweetheart" && bond !== "lover") return false;
    if (x.bond === "spouse" && bond !== "spouse") return false;
    if (x.bond === "lover" && bond !== "lover") return false;
    if (x.gap && Math.abs(this.age(a) - this.age(b)) < 15) return false;
    switch (x.who) {
      case "any": return true;
      case "fertileWoman": return a.info.sex === "f" && this.age(a) >= ROMANCE_ADULT_AGE && this.age(a) <= FERTILE_MAX_AGE;
      case "woman45": return a.info.sex === "f" && this.age(a) >= 45;
      case "man50": return a.info.sex === "m" && this.age(a) >= 50;
      case "newMother": return a.info.sex === "f" && s.living().some((k) => k.info.parents.includes(a.info.id) && this.age(k) < 1);
      case "widow": return a.info.sex === "f" && !a.spouse && this.age(a) >= 25 && s.living().some((k) => k.info.parents.includes(a.info.id));
      case "stranger": return s.recentStranger();
    }
  }

  /** the chance that a talk of two turns to romance or body matters: closeness, the buzz of recent events, a partner */
  private romanceChance(a: Agent, b: Agent): number {
    const close = Math.max(0, this.s.mutual(a, b));
    const feeling = a.intensity > 0.4 && ["love", "joy", "sadness", "anger"].includes(a.emotion) ? 0.12 * a.intensity : 0;
    return clamp(0.12 + 0.6 * this.buzzOf(a) + 0.9 * close * close + feeling + (this.partnered(a, b) ? 0.35 : 0), 0, 0.85);
  }

  /** [AI] Sim.pickTopic: a romance or body talk of two people – a seed both may talk about at this heat, weighted by closeness; undefined = a different talk */
  romanceTalk(a: Agent, b: Agent): { seed: SeedId; heat: Heat; third?: string } | undefined {
    if (this.rnd() >= this.romanceChance(a, b)) return undefined;
    const heat = this.heatFor(a, b);
    const recent = this.recentSeeds.get(a.info.id) ?? [];
    const fits = SEEDS.filter((x) => !recent.includes(x.id) && this.seedFits(x, a, b, heat));
    if (!fits.length) return undefined;
    const close = Math.max(0, this.s.mutual(a, b));
    const weights = fits.map((x) => x.w * (1 + 1.5 * close));
    let r = this.rnd() * weights.reduce((t, w) => t + w, 0), pick = fits[0]!;
    for (let i = 0; i < fits.length; i++) { r -= weights[i]!; if (r <= 0) { pick = fits[i]!; break; } }
    this.recentSeeds.set(a.info.id, [pick.id, ...recent].slice(0, 6));
    const partner = this.partnerOf(a);
    const pool = this.s.living().filter((x) => x !== a && x !== b && this.age(x) >= 16);
    const third = partner && partner !== b ? this.first(partner) : pool.length ? this.first(this.pick(pool)) : undefined;
    return { seed: pick.id, heat, third };
  }

  /** a talk of a seed stays in the memory of those who had it (about a third of the time) */
  seedMemory(a: Agent, b: Agent, seed: SeedId) {
    for (const [x, y] of [[a, b], [b, a]] as const) if (this.rnd() < 0.35) this.mem(x, this.pick(RT.seeds[seed].mem).replaceAll("{S}", this.first(y)), IMP.medium);
  }

  /** the weekly log: how many lines of which topic were spoken */
  countTopic(topic: string) { this.topicCounts[topic] = (this.topicCounts[topic] ?? 0) + 1; }

  /** [AI] the rules have said yes: the decision model's gut feeling may still talk the person out of it (no answer → it happens) */
  private gate(x: Agent, o: Agent, lage: string, q: string, yes: string, no: string, go: () => void) {
    const p = this.s.ai?.askNoul(persona(this.s, x, [o], true) + lage, q, yes, no);
    if (!p) { go(); return; }
    void p.then((v) => { if (v === null || this.rnd() < 0.15 + 0.85 * v) go(); });
  }
  /** the sweetheart of a courtship (not an affair) */
  datingPartnerOf(a: Agent) { const c = this.byAgent.get(a.info.id); return c?.kind === "dating" ? this.other(c, a) : undefined; }
  /** the character panel: the romance in one line (partner, date going on, plan) */
  romanceText(a: Agent): string | undefined {
    const c = this.byAgent.get(a.info.id), o = c && this.other(c, a);
    if (!c || !o) return undefined;
    const name = this.first(o);
    if (c.date && !c.date.met) return T.romGoing(name);
    if (c.date) return T.romTogether(name);
    if (c.kind === "dating" && c.nextDate !== undefined && c.nextDate > this.s.T) return T.romPlan(name);
    return c.kind === "dating" ? T.romDating(name) : T.romAffair(name);
  }
  /** Sim.endConv with somebody in a romance: a talk with the partner keeps the bond warm; a talk with a rival may reach the partner */
  private talkInRomance(c: Couple, a: Agent, b: Agent) {
    const s = this.s;
    if (c.a === b.info.id || c.b === b.info.id) {
      this.touch(c); this.stats.partnerTalks++;
      s.setRel(a, b, (a.rel[b.info.id] ?? 0) + 0.01); s.setRel(b, a, (b.rel[a.info.id] ?? 0) + 0.01);
      if (this.rnd() < 0.3) { this.mem(a, this.pick(T.memTalk(this.first(b))), IMP.medium + 10); this.mem(b, this.pick(T.memTalk(this.first(a))), IMP.medium + 10); }
      return;
    }
    const p = this.other(c, a);
    if (!p || s.mutual(a, b) < 0.3 || this.rnd() >= JEALOUS_P) return;
    this.stats.jealous++;
    p.mood = clamp(p.mood - 0.15, -1, 1);
    s.setRel(p, a, (p.rel[a.info.id] ?? 0) - 0.03);
    s.setEmotion(p, "anger", 0.4);
    this.jealous(p, 2);
    this.hype(p, 0.3);
    this.mem(p, this.pick(T.memJealous(this.first(b))), IMP.important);
  }
  private bothAdults(a: Agent, b: Agent) { return this.age(a) >= ROMANCE_ADULT_AGE && this.age(b) >= ROMANCE_ADULT_AGE; }

  /** chronicle entry of kind "love" (rate-limited per day unless `force`); returns its id */
  private write(text: string, ids: string[], opts: { only?: string[]; force?: boolean; secret?: boolean; rumour?: "private" } = {}): number | undefined {
    const s = this.s, d = s.dayAbs();
    if (d !== this.loveDay) { this.loveDay = d; this.loveCount = 0; }
    if (!opts.force && this.loveCount >= LOVE_STORIES_PER_DAY) return undefined;
    this.loveCount++;
    const e = s.addChron("love", text, ids, 6, opts.only);
    if (opts.secret) this.rumours.set(e.id, { kind: "secret", ids });
    if (opts.rumour) this.rumours.set(e.id, { kind: opts.rumour, ids });
    return e.id;
  }

  // ------------------------------------------------------------ fitness: are they in the mood / able?
  /** 0 = not now (ill, mourning, plague, storm, hungry, quarrelled …); otherwise a factor 0..~1.2 (affinity × age × mood) */
  private fit(f: Agent, m: Agent, kind: Kind): number {
    const s = this.s;
    if (!f.alive || !m.alive) return 0;
    if (kind === "married" && (f.spouse !== m.info.id || m.spouse !== f.info.id)) return 0;
    const af = this.age(f), am = this.age(m);
    const minAge = kind === "dating" ? DATING_MIN_AGE : ROMANCE_ADULT_AGE;
    if (af < minAge || am < minAge) return 0;
    if (this.bad(f) || this.bad(m) || s.plagueUntil > s.T || s.stormUntil > s.T) return 0;
    const inj = (s.drama as unknown as { injured?: Record<string, number> }).injured ?? {};
    if ((inj[f.info.id] ?? 0) > s.T || (inj[m.info.id] ?? 0) > s.T) return 0;
    if (f.needs.hunger > 0.75 || m.needs.hunger > 0.75) return 0;
    const rel = ((f.rel[m.info.id] ?? 0) + (m.rel[f.info.id] ?? 0)) / 2;
    if (rel < REL_MIN[kind]) return 0;
    const mood = (f.mood + m.mood) / 2;
    if (mood < -0.25) return 0;
    const relF = Math.max(kind === "married" ? 0 : 0.3, clamp((rel - REL_MIN[kind]) / 0.6, 0, 1) ** 1.3);
    const ageAvg = (af + am) / 2;
    const ageF = ageAvg < 35 ? 1 : ageAvg < 50 ? 1 - (ageAvg - 35) * 0.035 : Math.max(0.12, 0.475 - (ageAvg - 50) * 0.02);
    const moodF = clamp(0.55 + mood * 0.7, 0.3, 1.2);
    return relF * ageF * moodF;
  }

  /** married couples: chance for tonight (0 if they are not both at home / not in the mood) */
  chanceTonight(f: Agent, m: Agent): number {
    const home = f.info.homeId;
    if (m.info.homeId !== home || f.inside !== home || m.inside !== home) return 0;
    const base = this.fit(f, m, "married");
    if (base <= 0) return 0;
    const tired = (f.needs.energy + m.needs.energy) / 2 < 0.15 ? 0.5 : 1;
    return Math.min(0.9, NIGHT_BASE_MARRIED * base * tired * (this.wantsBaby(f, m) ? BABY_WISH_BOOST : 1));
  }

  /** one of them has taken up the life goal "a child" */
  private wantsBaby(f: Agent, m: Agent) {
    return [f, m].some((x) => x.life?.goals.some((g) => g.kind === "kind" && g.state === "aktiv"));
  }

  // ------------------------------------------------------------ per step
  step() {
    const s = this.s;
    const day = s.dayAbs();
    if (day !== this.dayDone) { this.dayDone = day; this.daily(); }
    if (this.loveNightAt !== undefined && s.T >= this.loveNightAt) { this.loveNightAt = undefined; this.runLoveNight(); }
    for (const c of [...this.couples]) if (c.date) this.checkDate(c);
    const slot = Math.floor(s.T / 30);
    if (slot === this.lastSlot) return;
    this.lastSlot = slot;
    this.scheduleDates();
    this.nights();
  }

  /** married couples at home, 21:00 … 01:00 */
  private nights() {
    const s = this.s;
    const h = s.hour();
    if (!(h >= 21 || h < 1)) return;
    const night = h < 12 ? s.dayAbs() - 1 : s.dayAbs();
    if (night !== this.nightSeen) { this.nightSeen = night; this.stats.nights++; }
    for (const f of s.living()) {
      if (f.info.sex !== "f" || !f.spouse) continue;
      const m = s.agents.get(f.spouse);
      if (!m) continue;
      const lastDay = this.last.get(f.info.id);
      if (lastDay !== undefined && night - lastDay < MIN_GAP_DAYS) continue;
      const pNight = this.chanceTonight(f, m);
      if (pNight <= 0) continue;
      this.stats.couplesChecked++;
      if (this.rnd() >= 1 - Math.pow(1 - pNight, 1 / CHECKS_PER_NIGHT)) continue;
      this.marriedNight(f, m, night);
    }
  }

  /** soft effects on both: mood, bond, sociability satisfied, a "love" glow; `strong` = an intimate moment */
  private glow(a: Agent, b: Agent, kind: Kind, strong: boolean) {
    const s = this.s;
    for (const [x, y] of [[a, b], [b, a]] as const) {
      x.mood = clamp(x.mood + (strong ? (kind === "affair" ? 0.05 : 0.07) : 0.025), -1, 1);
      s.setRel(x, y, (x.rel[y.info.id] ?? 0) + (strong ? 0.012 : 0.008));
      x.needs.social = clamp(x.needs.social - (strong ? 0.15 : 0.1));
      if (x.emotion === "calm" || x.intensity < 0.35) { x.emotion = "love"; x.shown = "love"; x.intensity = 0.3; }
      if (kind === "affair") x.needs.faith = clamp(x.needs.faith + (strong ? 0.04 : 0.02) * (0.5 + x.info.conscience)); // uneasy conscience
    }
  }

  private marriedNight(f: Agent, m: Agent, night: number) {
    const s = this.s;
    this.last.set(f.info.id, night);
    const h = (this.hist.get(f.info.id) ?? []).filter((d) => night - d <= 14); h.push(night); this.hist.set(f.info.id, h);
    this.stats.moments++;
    this.glow(f, m, "married", true);
    s.outbox.push({ type: "heart", building: f.info.homeId });
    if (this.rnd() < 0.12) { this.mem(f, this.pick(T.memMarried(this.first(m))), IMP.love); this.mem(m, this.pick(T.memMarried(this.first(f))), IMP.love); }
    if (this.rnd() < 0.01) this.write(this.pick(T.chronMarried(f.info.name, m.info.name)), [f.info.id, m.info.id], { only: [f.info.id, m.info.id], secret: true });
  }

  // ------------------------------------------------------------ dates: schedule, walk there, meet
  /** can this person drop what they are doing and go to a date? */
  private free(a: Agent): boolean {
    const t = a.task;
    if (a.convId !== undefined || a.mournUntil > this.s.T) return false;
    if (!t) return true;
    const k = t.kind;
    if (k === "date") return false;
    if (k.startsWith("fz_") || k === "explore" || k === "play" || k === "home_out" || k === "idle") return true;
    // slipping away from work now and then (not where others depend on it)
    if (k === "work" && this.s.hour() >= 17) return !t.onDone && !t.carryWalk && !t.carryDo; // after work
    if (k === "tavern" && this.s.hour() >= 17) return true;
    if (k === "work") return !t.onDone && !t.carryWalk && !t.carryDo && !["priest", "innkeeper", "teacher"].includes(a.info.job) && this.rnd() < 0.5;
    return false;
  }

  private scheduleDates() {
    const s = this.s, h = s.hour();
    for (const c of this.couples) {
      if (c.date || (c.nextDate ?? 0) > s.T) continue;
      const [h0, h1] = DATE_HOURS[c.kind];
      if (h < h0 || h >= h1) continue;
      const a = this.ag(c.a), b = this.ag(c.b);
      if (!a || !b) continue;
      const base = this.fit(a, b, c.kind);
      if (base <= 0) continue;
      const p = DATE_SLOT_P[c.kind] * clamp(base * 1.6, 0.3, 1.2) * (c.kind === "dating" && s.isSunday() ? 2 : 1);
      if (this.rnd() >= p) continue;
      if (a.mournUntil > s.T || b.mournUntil > s.T) continue;
      if (this.dateTimeLeft(a) <= 0 || this.dateTimeLeft(b) <= 0) continue;
      const choice = this.chooseVenue(c, a, b);
      if (!choice) continue;
      const [lo, hi] = DATE_PAUSE_DAYS[c.kind];
      c.nextDate = s.T + this.range(lo, hi) * MINUTES_PER_DAY;
      this.startDate(c, a, b, choice.venue, choice.host);
    }
  }

  /** the home that hosts a visit: dating → the one with fewer residents; affair → the single person's home */
  private hostHome(c: Couple, a: Agent, b: Agent) {
    const s = this.s;
    if (c.kind === "affair") {
      if (this.single(a) && !this.single(b)) return s.bById.get(a.info.homeId);
      if (this.single(b) && !this.single(a)) return s.bById.get(b.info.homeId);
      return undefined;
    }
    const ha = s.bById.get(a.info.homeId), hb = s.bById.get(b.info.homeId);
    if (!ha || !hb) return ha ?? hb;
    const na = ha.residents?.length ?? 0, nb = hb.residents?.length ?? 0;
    return na === nb ? (this.rnd() < 0.5 ? ha : hb) : na < nb ? ha : hb;
  }

  private plazaCenter() {
    const pl = this.s.tiles.plaza;
    return pl.length ? { x: pl.reduce((p, q) => p + q.x, 0) / pl.length, y: pl.reduce((p, q) => p + q.y, 0) / pl.length } : { x: 26, y: 22 };
  }

  /** places far from the houses (daily cache) for a hideaway */
  private hideaways() {
    const s = this.s, d = s.dayAbs();
    if (this.hideCache?.day === d) return this.hideCache.tiles;
    const c = this.plazaCenter();
    const pool = [...s.tiles.meadow, ...s.tiles.river, ...s.tiles.hills, ...s.tiles.forest].filter((t) => Math.hypot(t.x - c.x, t.y - c.y) < 32);
    const houses = s.buildings.filter((b) => b.kind !== "graveyard");
    const tiles = pool.filter((t) => houses.every((b) => Math.hypot(b.x + b.w / 2 - t.x, b.y + b.h / 2 - t.y) > Math.max(b.w, b.h) / 2 + 4));
    this.hideCache = { day: d, tiles };
    return tiles;
  }

  private strollTiles() {
    const s = this.s, c = this.plazaCenter();
    return [...s.tiles.river, ...s.tiles.hills, ...s.tiles.meadow, ...s.tiles.plaza].filter((t) => Math.hypot(t.x - c.x, t.y - c.y) < 28);
  }

  private chooseVenue(c: Couple, a: Agent, b: Agent): { venue: Venue; host?: string } | undefined {
    const s = this.s, aff = c.kind === "affair";
    const adults = this.bothAdults(a, b), rel = s.mutual(a, b), h = s.hour();
    const opts: { venue: Venue; w: number; host?: string }[] = [{ venue: "stroll", w: aff ? 0.5 : 3 }];
    if (s.buildings.some((k) => k.kind === "tavern") && h >= 12 && this.age(a) >= 16 && this.age(b) >= 16) opts.push({ venue: "tavern", w: aff ? 0.15 : 1.2 });
    const pub = this.publicBuildings();
    if (pub.length && h >= 8 && h < 21) opts.push({ venue: "public", host: this.pick(pub).id, w: aff ? 0.6 : 1.5 });
    const host = this.hostHome(c, a, b);
    if (host) opts.push({ venue: "visit", host: host.id, w: (aff ? 2 : 1.6) * (s.insideCount(host.id) === 0 ? 1.5 : 0.4) });
    if (adults && rel >= 0.3 && this.hideaways().length) opts.push({ venue: "hideaway", w: (aff ? 2.2 : 1) * (s.season() === "winter" ? 0.3 : 1) });
    let r = this.rnd() * opts.reduce((x, o) => x + o.w, 0);
    for (const o of opts) { r -= o.w; if (r <= 0) return o; }
    return opts[0];
  }

  private startDate(c: Couple, a: Agent, b: Agent, venue: Venue, hostId?: string) {
    const s = this.s;
    const tavern = s.buildings.find((k) => k.kind === "tavern");
    const host = hostId ? s.bById.get(hostId) : undefined;
    const bld = venue === "tavern" ? tavern : venue === "visit" || venue === "public" ? host : undefined;
    if ((venue === "tavern" || venue === "visit" || venue === "public") && !bld) return;
    let spot: { x: number; y: number } | undefined;
    if (!bld) {
      const tiles = venue === "hideaway" ? this.hideaways() : this.strollTiles();
      if (!tiles.length) return;
      spot = this.pick(tiles);
    }
    const dur = c.kind === "affair" ? this.range(30, 75) : venue === "tavern" ? this.range(50, 90) : this.range(45, 90);
    c.date = { venue, expires: s.T + 150, host: hostId, spot, dur, met: false, joined: [], assigned: [], set: s.T };
    this.stats.dates++;
    if (venue === "public") this.stats.publicDates++;
    this.spendDate(a, dur); this.spendDate(b, dur);
    // whoever is free goes now, the other one as soon as their current task is over (preDecide)
    for (const x of [a, b]) {
      if (this.free(x)) this.setOut(c, x);
      else if (this.canLeaveWork(c, x)) { this.leaveWork(c, x); this.setOut(c, x); }
    }
  }

  /** a date may pull a busy person away: sleep and the date itself never; an affair may also break off work or a talk */
  private interruptible(c: Couple, x: Agent) {
    const k = x.task?.kind;
    if (!k || k === "sleep" || k === "date" || x.mournUntil > this.s.T) return false;
    if (k === "work") return this.canLeaveWork(c, x);
    return c.kind === "affair" && this.rnd() < 0.5;
  }

  /** an affair may pull one of them out of work now; the stronger the affair, the likelier */
  private canLeaveWork(c: Couple, x: Agent) {
    const t = x.task, y = this.other(c, x);
    if (c.kind !== "affair" || !y || t?.kind !== "work" || t.onDone || t.carryWalk || t.carryDo || x.convId !== undefined) return false;
    return this.rnd() < clamp((this.s.mutual(x, y) - 0.2) * 1.2, 0.05, 0.6);
  }

  /** the one who slips away from work is seen by a coworker now and then: gossip starts */
  private leaveWork(c: Couple, x: Agent) {
    const s = this.s, y = this.other(c, x);
    if (!y || !x.workId) return;
    const pool = s.living().filter((w) => w !== x && w !== y && w.workId === x.workId && this.age(w) >= 14);
    if (!pool.length || this.rnd() >= 0.5) return;
    const w = this.pick(pool);
    const text = this.pick(T.affairLeftWork(w.info.name, x.info.name, y.info.name));
    const id = this.write(text, [x.info.id, y.info.id], { only: [w.info.id] });
    if (id === undefined) return;
    this.rumours.set(id, { kind: "affair", ids: [x.info.id, y.info.id] });
    this.stats.rumours++;
    this.mem(w, text, IMP.crucial);
  }

  /** a task for `x` to go to the date */
  private setOut(c: Couple, x: Agent) {
    const s = this.s, d = c.date!, aff = c.kind === "affair";
    const y = this.other(c, x);
    if (!y) return;
    const bld = d.venue === "tavern" ? s.buildings.find((k) => k.kind === "tavern") : (d.venue === "visit" || d.venue === "public") && d.host ? s.bById.get(d.host) : undefined;
    const o = this.first(y);
    const near = d.spot ? [d.spot, ...s.neighbourTiles(d.spot, 2)] : [];
    const task: Parameters<Sim["assign"]>[1] = {
      kind: "date", activity: "talking", duration: d.dur, noTalk: true,
      intentWalk: aff ? T.walkSecret(o) : T.walkDate(o),
      intentDo: (aff ? T.doSecret : T.doDate)[d.venue](o),
      ...(bld ? { dest: bld.door, enter: bld.id } : { dest: d.spot!, wander: { tiles: near.length ? near : [d.spot!], next: 0 } }),
      onDone: (z) => { const dd = c.date; if (!dd) return; dd.joined = dd.joined.filter((id) => id !== z.info.id); if (!dd.joined.length && dd.assigned.length >= 2) c.date = undefined; },
    };
    d.joined.push(x.info.id); d.assigned.push(x.info.id);
    s.assign(x, task);
  }

  /** Sim.decide: the partner who was busy when the date was fixed goes as soon as they are free */
  preDecide(a: Agent): boolean {
    const c = this.byAgent.get(a.info.id), d = c?.date;
    if (!c || !d || d.met || d.assigned.includes(a.info.id) || this.s.T > d.expires) return false;
    const h = this.s.hour();
    if (h < 7 || h >= 21.5 || a.mournUntil > this.s.T) return false;
    this.setOut(c, a);
    return true;
  }

  private checkDate(c: Couple) {
    const s = this.s, d = c.date!;
    const a = this.ag(c.a), b = this.ag(c.b);
    if (!a || !b) { c.date = undefined; return; }
    if (d.met) { if (a.task?.kind !== "date" && b.task?.kind !== "date") c.date = undefined; return; } // over (or interrupted by something else)
    if (s.T > d.expires) {
      const came = [a, b].filter((x) => x.task?.kind === "date" && x.phase === "do").length;
      this.stats.missed++;
      this.logDate(a, T.dateMissed(this.first(b))); this.logDate(b, T.dateMissed(this.first(a)));
      if (!came) { this.mem(a, T.memMissedBoth(this.first(b)), IMP.important); this.mem(b, T.memMissedBoth(this.first(a)), IMP.important); }
      console.log(`[romance] date missed: ${a.info.name} & ${b.info.name} (${d.venue}) – ${came ? "one came" : "nobody came"}`);
      this.abortDate(c, a, b, true); return;
    }
    // the one who was busy when the date was set gets pulled away after a short while (throttled per check)
    for (const x of [a, b]) {
      if (d.assigned.includes(x.info.id) || s.T - d.set < 20 || this.rnd() > 0.1) continue;
      if (this.free(x) || this.interruptible(c, x)) this.setOut(c, x);
    }
    if (a.task?.kind !== "date" || b.task?.kind !== "date" || a.phase !== "do" || b.phase !== "do") return;
    const together = a.inside || b.inside ? a.inside === b.inside : Math.hypot(a.x - b.x, a.y - b.y) < 3.5;
    if (together) this.meet(c, a, b);
  }

  /** the date did not happen (one of them never came, or was held up): whoever waited is let down */
  private abortDate(c: Couple, a: Agent | undefined, b: Agent | undefined, standUp: boolean) {
    const waiting = [a, b].filter((x): x is Agent => !!x && x.task?.kind === "date" && x.phase === "do");
    for (const x of [a, b]) {
      if (!x || x.task?.kind !== "date") continue;
      x.task = undefined; x.path = []; x.pathIdx = 0; x.moving = false;
    }
    c.date = undefined;
    if (!standUp || waiting.length !== 1) return;
    const w = waiting[0]!, o = w === a ? b : a;
    if (!o) return;
    this.stats.datesStandUp++;
    this.s.setRel(w, o, (w.rel[o.info.id] ?? 0) - 0.02);
    this.s.setEmotion(w, "sadness", 0.3);
    this.mem(w, T.memStoodUp(this.first(o)), IMP.important);
  }

  private say(a: Agent, to: Agent, lines: string[]) {
    a.say = { text: this.pick(lines), to: to.info.id, untilReal: Date.now() + 8200 };
  }

  /** both have arrived: the date is on */
  private meet(c: Couple, a: Agent, b: Agent) {
    const s = this.s, d = c.date!;
    d.met = true;
    this.touch(c);
    this.stats.met++;
    this.logDate(a, T.dateRecent(this.first(b))); this.logDate(b, T.dateRecent(this.first(a)));
    const aff = c.kind === "affair";
    c.dates = (c.dates ?? 0) + 1;
    const privateVenue = d.venue === "visit" || d.venue === "hideaway";
    const rel = s.mutual(a, b), base = Math.max(0.3, this.fit(a, b, c.kind));
    let intimate = false;
    if (privateVenue && this.bothAdults(a, b) && rel >= REL_INTIMATE[c.kind] && (aff || c.dates >= 2)) {
      const alone = d.venue === "hideaway" || (d.host !== undefined && s.insideCount(d.host) <= 2);
      intimate = alone && this.rnd() < INTIMATE_P[c.kind] * clamp(base * 1.5, 0.3, 1.2);
    }
    if (d.love && this.bothAdults(a, b)) intimate = true;
    this.glow(a, b, c.kind, intimate);
    this.hype(a, intimate ? 0.6 : 0.25); this.hype(b, intimate ? 0.6 : 0.25);
    // what they say
    const lines = intimate ? (aff ? T.sayAffairIntimate : T.sayDateIntimate) : aff ? T.sayAffair : T.sayDate;
    this.say(a, b, lines);
    if (this.rnd() < 0.6) this.say(b, a, lines);
    // memories
    const mk = intimate ? (aff ? T.memAffairIntimate : T.memIntimate)
      : aff ? T.memAffairMeet : { stroll: T.memStroll, tavern: T.memTavern, visit: T.memVisit, hideaway: T.memHideaway, public: T.memPublic }[d.venue];
    this.mem(a, this.pick(mk(this.first(b))), IMP.love); this.mem(b, this.pick(mk(this.first(a))), IMP.love);
    if (!intimate && this.rnd() < 0.35) { this.stats.kisses++; this.mem(a, this.pick(T.memKiss(this.first(b))), IMP.love); this.mem(b, this.pick(T.memKiss(this.first(a))), IMP.love); }
    // intimacy: heart over the house, a line for the observer
    if (intimate) {
      this.stats.intimate++;
      const first = (c.intimate ?? 0) === 0;
      c.intimate = (c.intimate ?? 0) + 1;
      if (d.host) s.outbox.push({ type: "heart", building: d.host, ...(aff ? { secret: true } : {}) });
      if (first || this.rnd() < 0.15) {
        const cheater = aff ? s.agents.get(c.cheat ?? c.a) : undefined, sp = cheater ? this.spouseOf(cheater) : undefined;
        const text = aff && cheater && sp
          ? T.affairFirst(cheater.info.name, sp.info.name, (cheater === a ? b : a).info.name)
          : T.loversFirst(a.info.name, b.info.name);
        this.write(text, [a.info.id, b.info.id], { only: [a.info.id, b.info.id], rumour: "private", force: first });
      }
    }
    this.noticed(c, a, b, intimate);
    if (aff) this.suspicion(c, a, b);
  }

  // ------------------------------------------------------------ gossip
  /** somebody nearby may notice the date; only that person knows of it, then it spreads through the conversations */
  private noticed(c: Couple, a: Agent, b: Agent, intimate: boolean) {
    const s = this.s, d = c.date!, aff = c.kind === "affair";
    const betrayedHomes = new Set([this.spouseOf(a), this.spouseOf(b)].filter((x): x is Agent => !!x).map((x) => x.info.homeId));
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    const notInvolved = (w: Agent) => w !== a && w !== b && this.age(w) >= 14 && !(aff && betrayedHomes.has(w.info.homeId));
    let pool: Agent[] = [], p = 0, kind: "stroll" | "visit" | "intimate" = "stroll";
    if (d.venue === "stroll" || d.venue === "hideaway") {
      const rad = d.venue === "hideaway" ? 7 : 11;
      pool = s.living().filter((w) => notInvolved(w) && !w.inside && Math.hypot(w.x - mx, w.y - my) < rad);
      p = d.venue === "hideaway" ? (intimate ? 0.4 : 0.2) : aff ? 0.4 : 0.3;
      kind = intimate ? "intimate" : "stroll";
    } else if (d.venue === "tavern" || d.venue === "public") {
      pool = s.living().filter((w) => notInvolved(w) && !!w.inside && w.inside === a.inside);
      p = d.venue === "public" ? (aff ? 0.3 : 0.2) : aff ? 0.5 : 0.15;
    } else {
      const ref = d.host ? s.bById.get(d.host) : undefined;
      if (ref) {
        const cx = ref.x + ref.w / 2, cy = ref.y + ref.h / 2;
        pool = s.living().filter((w) => {
          if (!notInvolved(w) || w.inside === d.host) return false;
          const hb = s.bById.get(w.info.homeId);
          return !!hb && Math.hypot(hb.x + hb.w / 2 - cx, hb.y + hb.h / 2 - cy) < 12;
        });
      }
      p = 0.12; kind = "visit";
    }
    if (!pool.length || this.rnd() >= p) return;
    const weights = pool.map((w) => 0.2 + w.info.temperament.sociability * 1.2);
    let r = this.rnd() * weights.reduce((x, y) => x + y, 0), w = pool[0]!;
    for (let i = 0; i < pool.length; i++) { r -= weights[i]!; if (r <= 0) { w = pool[i]!; break; } }
    let text: string;
    if (!aff) {
      const vars = kind === "intimate" ? T.dateRumourIntimate : kind === "visit" ? T.dateRumourVisit : T.dateRumour;
      text = this.pick(vars(w.info.name, a.info.name, b.info.name));
    } else {
      const cheater = s.agents.get(c.cheat ?? c.a)!, lover = cheater === a ? b : a;
      const sp = this.spouseOf(cheater);
      if (!sp) return;
      const vars = kind === "intimate" ? T.affairRumourIntimate : kind === "visit" ? T.affairRumourVisit : T.affairRumour;
      text = this.pick(vars(w.info.name, cheater.info.name, sp.info.name, lover.info.name));
    }
    const id = this.write(text, [a.info.id, b.info.id], { only: [w.info.id] });
    if (id === undefined) return;
    this.rumours.set(id, { kind: c.kind, ids: [a.info.id, b.info.id] });
    this.stats.rumours++;
    this.mem(w, text, c.kind === "affair" ? IMP.crucial : IMP.important);
  }

  /** the betrayed spouse may be around, or becomes suspicious */
  private suspicion(c: Couple, a: Agent, b: Agent) {
    const d = c.date!;
    for (const [x, y] of [[a, b], [b, a]] as const) {
      const sp = this.spouseOf(x);
      if (!sp || sp === y) continue;
      const near = sp.inside ? sp.inside === a.inside : !a.inside && Math.hypot(sp.x - a.x, sp.y - a.y) < 7;
      if (near && (d.venue !== "visit" || sp.inside === d.host) && this.rnd() < 0.6) { this.discover(sp, x, y, true); return; }
      if (this.rnd() < CAUGHT_SUSPICION) { this.discover(sp, x, y, false); return; }
    }
  }

  /** who may tell this piece of news to whom (called from Sim.pickTopic) */
  mayTell(sp: Agent, li: Agent, newsId: number): boolean {
    const r = this.rumours.get(newsId);
    if (!r) return true;
    if (r.kind === "secret") return false;
    if (r.ids.includes(sp.info.id) || r.ids.includes(li.info.id)) return false; // nobody tells the couple about themselves
    if (r.kind === "private") { // intimate moments and early births: only close ties carry them on; a betrayed spouse hears it only from a close friend
      const married = this.s.agents.get(r.ids[0]!)?.spouse === r.ids[1];
      const betrayed = !married && r.ids.some((id) => this.s.agents.get(id)?.spouse === li.info.id);
      const rel = sp.rel[li.info.id] ?? 0;
      return betrayed ? rel > 0.5 && this.rnd() < 0.3 : rel > 0.4 && this.rnd() < 0.5;
    }
    if (r.kind === "affair") {
      const betrayed = r.ids.some((id) => this.s.agents.get(id)?.spouse === li.info.id);
      if (betrayed) return (sp.rel[li.info.id] ?? 0) > 0.5 && this.rnd() < 0.3; // only a close friend dares
    }
    return true;
  }

  /** a listener learned a piece of news (called from Sim.hear): a betrayed spouse who hears about the affair confronts the couple */
  onNews(li: Agent, _sp: Agent, newsId: number) {
    const r = this.rumours.get(newsId);
    if (!r || r.kind !== "affair") return;
    const [x, y] = r.ids.map((id) => this.s.agents.get(id)) as [Agent | undefined, Agent | undefined];
    if (!x || !y || !x.alive || !y.alive) return;
    const c = this.byAgent.get(x.info.id);
    if (!c || c.kind !== "affair" || this.byAgent.get(y.info.id) !== c) return;
    const [cheater, lover] = x.spouse === li.info.id ? [x, y] : y.spouse === li.info.id ? [y, x] : [undefined, undefined];
    if (!cheater || !lover) return;
    // [AI] confront them at once, or keep quiet for now and watch (the deadline settles it in the end)
    const q = this.s.ai?.askNoul(persona(this.s, li, [cheater, lover], true) + BT.love.confrontLage(li.info.name, cheater.info.name, lover.info.name),
      BT.love.confrontQ(li.info.name, cheater.info.name), BT.love.confrontYes, BT.love.confrontNo);
    if (!q) { this.discover(li, cheater, lover, false); return; }
    void q.then((v) => {
      if (!li.alive || !cheater.alive || !lover.alive || this.byAgent.get(cheater.info.id) !== c) return;
      if (v === null || this.rnd() < 0.2 + 0.8 * v) { this.discover(li, cheater, lover, false); return; }
      this.mem(li, BT.love.silentMem(this.first(cheater), this.first(lover)), IMP.crucial);
      li.mood = clamp(li.mood - 0.2, -1, 1);
      this.s.setEmotion(li, "sadness", 0.6);
      this.jealous(li, 3);
    });
  }

  // ------------------------------------------------------------ consequences
  private discover(betrayed: Agent, cheater: Agent, lover: Agent, inPerson: boolean) {
    const s = this.s;
    const c = this.byAgent.get(cheater.info.id);
    if (!c || c.kind !== "affair" || c.exposed !== undefined) return;
    // the affair is settled the next day (daily): break-up or divorce
    if (c.date) this.abortDate(c, cheater, lover, false);
    c.exposed = s.dayAbs(); c.resolveAt = s.dayAbs() + 1; c.nextDate = s.T + 5 * MINUTES_PER_DAY;
    this.stats.exposed++;
    if (inPerson) this.stats.caught++;
    const rel = (x: Agent, y: Agent, d: number) => s.setRel(x, y, (x.rel[y.info.id] ?? 0) + d);
    rel(betrayed, cheater, inPerson ? -0.45 : -0.35); rel(cheater, betrayed, -0.1);
    rel(betrayed, lover, inPerson ? -0.6 : -0.5); rel(lover, betrayed, -0.15);
    rel(cheater, lover, -0.1); rel(lover, cheater, -0.1);
    betrayed.mood = clamp(betrayed.mood - 0.35, -1, 1);
    cheater.mood = clamp(cheater.mood - 0.2, -1, 1);
    s.setEmotion(betrayed, this.rnd() < 0.4 && !inPerson ? "grief" : "anger", 0.85);
    s.setEmotion(cheater, "shame", 0.8);
    s.setEmotion(lover, "shame", 0.5);
    this.jealous(betrayed, 3);
    this.hype(betrayed, 0.5); this.hype(cheater, 0.5); this.hype(lover, 0.3);
    const why = T.exposedWhy;
    s.drama.onDispute(betrayed, lover, 1.2, why);
    s.drama.onDispute(betrayed, cheater, 0.8, why);
    s.drama.addRep(cheater, -0.25); s.drama.addRep(lover, -0.15);
    const bn = this.first(betrayed), cn = this.first(cheater), ln = this.first(lover);
    this.mem(betrayed, T.betrayedMem(cn, ln), IMP.crucial);
    this.mem(cheater, T.caughtMem(bn, ln), IMP.crucial);
    this.mem(lover, T.loverCaughtMem(bn, cn), IMP.crucial);
    s.addChron("conflict", (inPerson ? T.exposedCaught : T.exposed)(betrayed.info.name, cheater.info.name, lover.info.name), [betrayed.info.id, cheater.info.id, lover.info.id]);
  }

  // ------------------------------------------------------------ daily: bonds, break-ups
  private daily() {
    const s = this.s;
    for (const k of [...this.rumours.keys()]) if (!s.chronicle.some((e) => e.id === k)) this.rumours.delete(k);
    this.hideCache = undefined;
    this.decayBuzz();
    this.sparkDay();

    // clean up: dead partners, widowed cheaters
    for (const c of [...this.couples]) {
      const a = this.ag(c.a), b = this.ag(c.b);
      if (!a || !b) { this.drop(c); continue; }
      if (c.kind === "affair" && this.single(a) && this.single(b)) { c.kind = "dating"; c.cheat = undefined; }
      else if (c.kind === "dating" && (!this.single(a) || !this.single(b))) { c.kind = "affair"; c.cheat = (!this.single(a) ? a : b).info.id; }
    }

    // bonds, fading without contact, break-ups
    for (const c of [...this.couples]) {
      if (!this.couples.includes(c)) continue; // settled or dropped earlier in this pass
      const a = this.ag(c.a), b = this.ag(c.b);
      if (!a || !b) { this.drop(c); continue; }
      if (c.lastContact === undefined) c.lastContact = s.T;
      if (s.T - c.lastContact > FADE_AFTER) {
        s.setRel(a, b, (a.rel[b.info.id] ?? 0) - FADE_STEP); s.setRel(b, a, (b.rel[a.info.id] ?? 0) - FADE_STEP);
        this.stats.faded++;
        if (s.T - c.lastContact < FADE_AFTER + MINUTES_PER_DAY) { this.mem(a, T.memFading(this.first(b)), IMP.important); this.mem(b, T.memFading(this.first(a)), IMP.important); }
      } else {
        s.setRel(a, b, (a.rel[b.info.id] ?? 0) + 0.002); s.setRel(b, a, (b.rel[a.info.id] ?? 0) + 0.002);
      }
      const m = s.mutual(a, b);
      if (c.kind === "dating") {
        if (this.rnd() < (m < 0.1 ? 0.12 : m < 0.3 ? 0.02 : 0.003)) this.breakup(c, a, b);
      } else {
        const age = s.dayAbs() - c.since;
        if (c.resolveAt === undefined && age >= AFFAIR_MAX_DAYS) c.resolveAt = s.dayAbs() + (age > AFFAIR_MAX_DAYS ? Math.floor(this.rnd() * 8) : 0); // older saves: spread the settlements out
        if (c.resolveAt !== undefined) { if (s.dayAbs() >= c.resolveAt) this.resolveAffair(c, a, b, c.exposed !== undefined ? "exposed" : "deadline"); continue; }
        const guilt = 0.008 + 0.012 * Math.max(a.info.conscience, b.info.conscience) + AFFAIR_RAMP * (age / AFFAIR_MAX_DAYS) ** 2;
        if (m < 0.15) { if (this.rnd() < 0.1) this.resolveAffair(c, a, b, "faded"); }
        else if (this.rnd() < guilt) this.resolveAffair(c, a, b, "guilt");
      }
    }
    if (s.dayAbs() % 7 === 0) console.log(`[romance] totals: couples ${this.couples.length} · dates ${this.stats.dates} (public ${this.stats.publicDates}) · partner talks ${this.stats.partnerTalks} · kisses ${this.stats.kisses} · intimate ${this.stats.intimate} · jealous ${this.stats.jealous} · sparks ${this.stats.sparks} · faded ${this.stats.faded} · breakups ${this.stats.breakups} · divorces ${this.stats.divorces} · dates met ${this.stats.met} / missed ${this.stats.missed}`);
    if (s.dayAbs() % 7 === 0) { console.log(`[talk] lines by topic this week: ${Object.entries(this.topicCounts).sort((x, y) => y[1] - x[1]).map(([k, v]) => `${k} ${v}`).join(" · ") || "none"}`); this.topicCounts = {}; }
  }

  // ------------------------------------------------------------ the daily spark
  /** every day a few villagers who could fall in love feel something for somebody (a dream, a glance, a thought, "God told me"):
   *  a memory for them alone and a little more affinity – the seed that lets a courtship or an affair start without a lucky conversation.
   *  Only people who are free to feel it: 16+, not in a romance already, not a priest or a special figure. Under 18 only innocent texts. */
  private sparkDay() {
    const s = this.s;
    const pool = s.living().filter((x) => { const g = this.age(x); return g >= DATING_MIN_AGE && g < 60 && !this.excluded(x) && !this.bad(x) && !this.byAgent.has(x.info.id); });
    if (pool.length < 2) return;
    const n = Math.max(1, Math.round(pool.length * SPARK_SHARE));
    const order = [...pool].sort(() => this.rnd() - 0.5).slice(0, n);
    for (const a of order) {
      const sp = this.spouseOf(a);
      if (sp && this.rnd() < clamp(0.5 + s.mutual(a, sp) * 0.6, 0.2, 0.9)) continue; // a content marriage rarely strays in thought
      const cands = pool.filter((b) => b !== a && b.alive && (a.rel[b.info.id] ?? 0) > -0.2 && this.pairKind(a, b))
        .map((b) => ({ b, w: 0.2 + Math.max(0, s.mutual(a, b)) * 3 + Math.max(0, a.rel[b.info.id] ?? 0) }));
      if (!cands.length) continue;
      let x = this.rnd() * cands.reduce((t, c) => t + c.w, 0), b = cands[0]!.b;
      for (const c of cands) { x -= c.w; if (x <= 0) { b = c.b; break; } }
      this.spark(a, b);
    }
  }

  private spark(a: Agent, b: Agent) {
    const s = this.s, grownUp = this.age(a) >= ROMANCE_ADULT_AGE && this.age(b) >= ROMANCE_ADULT_AGE;
    const kinds = [["dream", 1], ["pretty", 1], ["watch", 1], ["think", 1], ["god", 0.6], ...(grownUp ? [["desire", 1]] as [string, number][] : [])] as [keyof typeof T.spark, number][];
    let x = this.rnd() * kinds.reduce((t, k) => t + k[1], 0), kind = kinds[0]![0];
    for (const [k, w] of kinds) { x -= w; if (x <= 0) { kind = k; break; } }
    const name = this.first(b);
    this.mem(a, this.pick(T.spark[kind](name)), IMP.love);
    s.setRel(a, b, (a.rel[b.info.id] ?? 0) + SPARK_REL);
    s.setEmotion(a, "love", 0.4);
    a.mood = clamp(a.mood + 0.05, -1, 1);
    if (kind === "god") { // the message was true: the other one has been thinking of them as well
      this.mem(b, this.pick(T.spark.thoughtOfYou(this.first(a))), IMP.love);
      s.setRel(b, a, (b.rel[a.info.id] ?? 0) + SPARK_REL * 0.75);
      s.setEmotion(b, "love", 0.3);
    }
    this.stats.sparks++;
    this.hype(a, 0.15);
    this.onTalk(a, b); // the feeling is acted upon: counts like a real talk of the two (a courtship or an affair may start, the usual gates and rolls apply)
  }

  private breakup(c: Couple, a: Agent, b: Agent) {
    this.drop(c);
    this.split(a, b);
    this.stats.breakups++;
    this.mem(a, T.breakupMem(this.first(b)), IMP.important); this.mem(b, T.breakupMem(this.first(a)), IMP.important);
    this.s.setEmotion(a, "sadness", 0.5); this.s.setEmotion(b, "sadness", 0.5);
    this.hype(a, 0.3); this.hype(b, 0.3);
    this.write(T.breakup(a.info.name, b.info.name), [a.info.id, b.info.id]);
  }

  /** a couple who shared a house and are no longer together: each goes back to their spouse, or finds lodging */
  private split(a: Agent, b: Agent) {
    const s = this.s;
    if (!a.alive || !b.alive || a.info.homeId !== b.info.homeId || a.spouse === b.info.id) return;
    const home = a.info.homeId;
    for (const [p, o] of [[a, b], [b, a]] as const) {
      const sp = this.spouseOf(p);
      if (sp?.alive && sp.info.homeId !== home) { s.moveHome(p, sp.info.homeId); this.mem(p, T.backToSpouseMem, IMP.important); continue; }
      const lodging = this.lodge(p, [home], true);
      if (!lodging) continue;
      s.moveHome(p, lodging.b.id);
      this.mem(p, T.splitMem(this.first(o)), IMP.important);
    }
  }

  private endAffair(c: Couple, a: Agent, b: Agent, faded = false) {
    this.drop(c);
    this.split(a, b);
    this.mem(a, faded ? T.affairFaded(this.first(b)) : T.affairOver(this.first(b)), IMP.crucial); this.mem(b, faded ? T.affairFaded(this.first(a)) : T.affairOver(this.first(a)), IMP.crucial);
    for (const x of [a, b]) x.needs.faith = clamp(x.needs.faith - 0.15);
  }

  // ------------------------------------------------------------ the end of an affair: back to the marriage, or divorce
  /** an affair ends (30 days at most): break-up, or – the likelier the stronger the bond to the lover is compared to the marriage – divorce */
  private resolveAffair(c: Couple, a: Agent, b: Agent, why: "deadline" | "exposed" | "guilt" | "faded") {
    if (this.settling.has(c)) return;
    const s = this.s;
    const x = c.cheat === b.info.id ? b : a, l = x === a ? b : a;
    const sp = this.spouseOf(x), lsp = this.spouseOf(l);
    if (!sp || sp === l) { this.endAffair(c, a, b, why === "faded"); return; }
    const exposed = c.exposed !== undefined;
    const bS = s.mutual(x, sp), bL = s.mutual(x, l);
    const bHome = lsp ? (bS + s.mutual(l, lsp)) / 2 : bS; // with two marriages the weaker ties count for both
    const kids = s.living().filter((k) => k.info.homeId === x.info.homeId && this.age(k) < 15 && (k.info.parents.includes(x.info.id) || k.info.parents.includes(sp.info.id))).length;
    let p = clamp(0.6 + 0.6 * (bL - bHome) + (exposed ? 0.3 : 0) + ((sp.rel[x.info.id] ?? 0) < -0.3 ? 0.15 : 0) + (why === "deadline" ? 0.15 : 0) - 0.05 * Math.min(3, kids) - 0.1 * x.info.conscience, 0.2, 0.95);
    if ((l.rel[x.info.id] ?? 0) < 0.2) p *= 0.3; // the lover is not that keen
    if (why === "guilt") p *= 0.6; // a bad conscience ends an affair, less often a marriage
    if (why === "faded" || this.excluded(x) || this.excluded(l)) p = 0; // a priest or a special figure never divorces
    const settle = (leave: boolean) => {
      this.settling.delete(c);
      if (!this.couples.includes(c) || !a.alive || !b.alive || this.spouseOf(x) !== sp || this.spouseOf(l) !== lsp) return; // things changed while the model was thinking
      if (leave) { this.divorceAffair(c, x, sp, l, lsp); return; }
      this.endAffair(c, a, b, why === "faded");
      if (exposed) { this.mem(sp, T.forgaveMem(this.first(x)), IMP.crucial); this.mem(x, T.stayedMem(this.first(sp)), IMP.crucial); }
    };
    // [AI] the rules give the odds; the gut feeling of the cheater (conscience, love, the children) weighs in
    const q = p > 0 ? s.ai?.askNoul(persona(s, x, [l, sp], true) + BT.love.leaveLage(x.info.name, sp.info.name, l.info.name, exposed, kids),
      BT.love.leaveQ(x.info.name, sp.info.name, l.info.name), BT.love.leaveYes, BT.love.leaveNo) : null;
    if (!q) { settle(this.rnd() < p); return; }
    this.settling.add(c);
    void q.then((v) => settle(this.rnd() < (v === null ? p : 0.7 * v + 0.3 * p)));
  }

  /** the cheater leaves the marriage for the lover: both marriages end, the village knows, the couple moves (and usually marries) */
  private divorceAffair(c: Couple, x: Agent, sp: Agent, l: Agent, lsp: Agent | undefined) {
    const s = this.s;
    this.stats.divorces++;
    if (c.date) this.abortDate(c, x, l, false);
    const oldHomes = [x.info.homeId, ...(lsp ? [l.info.homeId] : [])];
    s.divorce(x, sp); if (lsp) s.divorce(l, lsp);
    for (const [leaver, left, other] of [[x, sp, l], ...(lsp ? [[l, lsp, x]] : [])] as [Agent, Agent, Agent][]) {
      const share = Math.floor(leaver.coins * DIVORCE_SHARE);
      leaver.coins -= share; left.coins += share;
      left.mood = clamp(left.mood - 0.2, -1, 1);
      s.setEmotion(left, "sadness", 0.7);
      this.mem(left, T.divorcedMemLeft(this.first(leaver)), IMP.crucial);
      this.mem(leaver, T.divorcedMemLeaver(this.first(left), this.first(other)), IMP.crucial);
      s.drama.addRep(leaver, -0.2);
    }
    const ids = [x.info.id, sp.info.id, l.info.id, ...(lsp ? [lsp.info.id] : [])];
    const e = s.addChron("conflict", lsp ? T.divorceBoth(sp.info.name, x.info.name, l.info.name, lsp.info.name) : T.divorce(sp.info.name, x.info.name, l.info.name), ids);
    e.big = true;
    for (const o of s.living()) s.learn(o, e.id);
    // the affair is out in the open: an ordinary courtship, so the usual marriage roll (boosted) takes over
    c.kind = "dating"; c.cheat = undefined; c.exposed = undefined; c.resolveAt = undefined;
    c.nextDate = s.T + this.range(1, 3) * MINUTES_PER_DAY; this.touch(c);
    for (const p of [x, l]) s.setEmotion(p, "love", 0.7);
    this.rehouse(c, x, l, !!lsp, oldHomes);
  }

  /** where the cheater (and the lover, if that one left a marriage too) lives now: lover's home → a free house for both → family/friends or the inn → away from the village */
  private rehouse(c: Couple, x: Agent, l: Agent, lMoves: boolean, avoid: string[]) {
    const s = this.s, w = s.wohnen;
    const room = (b: Building | undefined, n: number) => !!b && b.kind === "house" && w.res(b).length + n <= w.capacity(b);
    const lh = s.bById.get(l.info.homeId);
    if (!lMoves && lh && lh.id !== x.info.homeId && room(lh, 1)) {
      s.moveHome(x, lh.id);
      this.mem(x, T.moveInMem(this.first(l)), IMP.love);
      return;
    }
    const free = s.life.emptyHouses().find((b) => w.capacity(b) >= 2);
    if (free) {
      for (const p of [x, l]) { s.moveHome(p, free.id); this.mem(p, T.loveNestMem(this.first(p === x ? l : x)), IMP.love); }
      return;
    }
    const stay = s.living().length <= 40; // a small village cannot afford to lose people: the inn always has a bed
    const placed: Agent[] = [], gone: Agent[] = [];
    for (const p of lMoves ? [x, l] : [x]) {
      const lodging = this.lodge(p, avoid, stay);
      if (lodging) { s.moveHome(p, lodging.b.id); this.mem(p, T.lodgeMem(lodging.host ? this.first(lodging.host) : lodging.b.name)); placed.push(p); }
      else gone.push(p);
    }
    if (!gone.length) return;
    // nowhere to go: they leave – together if the lover is free to follow
    const follow = !lMoves && !placed.includes(l) && s.mutual(x, l) > 0.5 && !s.living().some((k) => this.age(k) < 15 && k.info.parents.includes(l.info.id));
    const leaving = follow ? [x, l] : gone;
    this.drop(c);
    s.life.depart(leaving, "scandal");
  }

  /** a bed for somebody who moved out: relatives and friends with room first, else the inn */
  private lodge(p: Agent, avoid: string[], force: boolean): { b: Building; host?: Agent } | undefined {
    const s = this.s, w = s.wohnen;
    let best: { b: Building; host: Agent; v: number } | undefined;
    for (const h of s.living()) {
      if (h === p || this.age(h) < 18 || h.info.id === p.exSpouse) continue;
      const b = s.bById.get(h.info.homeId);
      if (!b || b.kind !== "house" || avoid.includes(b.id) || w.res(b).length + 1 > w.capacity(b) - 1) continue;
      const family = h.info.parents.includes(p.info.id) || p.info.parents.includes(h.info.id) || p.info.parents.some((q) => h.info.parents.includes(q));
      const v = family ? 1 + (p.rel[h.info.id] ?? 0) : (p.rel[h.info.id] ?? 0);
      if ((family || v > 0.35) && (!best || v > best.v)) best = { b, host: h, v };
    }
    if (best) return { b: best.b, host: best.host };
    const inn = s.buildings.find((b) => b.kind === "tavern");
    if (inn && (force || w.res(inn).length < INN_ROOMS)) return { b: inn };
    return undefined;
  }

  /** [Romance] within a year of a divorce: the marriage roll and the first talk are friendlier */
  recentlyDivorced(a: Agent) { return a.divorcedAt !== undefined && this.s.dayAbs() - a.divorcedAt < REMARRY_DAYS; }

  // ------------------------------------------------------------ falling in love: from a real conversation
  /** could these two fall in love? two fitting singles ("dating") or a married adult and a fitting other ("affair": the married
   *  one – or, if both are married, the less satisfied one – cheats). Before any affinity or roll. */
  private pairKind(a: Agent, b: Agent): { kind: "dating" } | { kind: "affair"; cheater: Agent; lover: Agent; sp: Agent } | undefined {
    if (a.info.sex === b.info.sex || this.byAgent.has(a.info.id) || this.byAgent.has(b.info.id)) return undefined;
    const s = this.s;
    const aa = this.age(a), ab = this.age(b);
    if (aa < DATING_MIN_AGE || ab < DATING_MIN_AGE || this.excluded(a) || this.excluded(b) || this.bad(a) || this.bad(b) || s.related(a, b)) return undefined;
    const sa = this.single(a), sb = this.single(b);
    if (sa && sb) {
      if (aa >= 50 || ab >= 50) return undefined;
      // 16–17 year olds only court each other (new courtships; both under 18)
      if (Math.min(aa, ab) < ROMANCE_ADULT_AGE ? Math.max(aa, ab) >= ROMANCE_ADULT_AGE || Math.abs(aa - ab) > 3 : Math.abs(aa - ab) > 12) return undefined;
      if (a.exSpouse === b.info.id || b.exSpouse === a.info.id) return undefined;
      return { kind: "dating" };
    }
    const cheater = sa ? b : sb ? a : (s.mutual(a, this.spouseOf(a)!) <= s.mutual(b, this.spouseOf(b)!) ? a : b);
    const lover = cheater === a ? b : a;
    const sp = this.spouseOf(cheater)!;
    const ac = this.age(cheater), al = this.age(lover);
    if (ac < 20 || ac >= 58 || al < ROMANCE_ADULT_AGE || al >= 60 || Math.abs(ac - al) > 20 || lover === sp) return undefined;
    return { kind: "affair", cheater, lover, sp };
  }

  /** [Romance] Sim.tryEncounters: a pair who could fall in love talks more often when they meet (people who are not enemies) */
  encounterBoost(a: Agent, b: Agent): number {
    const pk = this.pairKind(a, b);
    return pk && this.s.mutual(a, b) > SPARK_MIN_MUTUAL ? ENCOUNTER_BOOST[pk.kind] : 1;
  }

  /** Sim.endConv: two people talked – a courtship or an affair may start between them */
  onTalk(a: Agent, b: Agent) {
    const c0 = this.byAgent.get(a.info.id);
    if (c0) { this.talkInRomance(c0, a, b); return; }
    const pk = this.pairKind(a, b);
    if (!pk) return;
    const s = this.s;
    // a spark: such a talk warms the two up a little (an unhappily married cheater more than a happy one)
    if (s.mutual(a, b) > SPARK_MIN_MUTUAL) {
      const v = SPARK[pk.kind] * (pk.kind === "affair" && s.mutual(pk.cheater, pk.sp) >= 0.6 ? 0.5 : 1);
      s.setRel(a, b, (a.rel[b.info.id] ?? 0) + v); s.setRel(b, a, (b.rel[a.info.id] ?? 0) + v);
    }
    if ((a.rel[b.info.id] ?? 0) < TALK_REL_MIN || (b.rel[a.info.id] ?? 0) < TALK_REL_MIN) return;
    const m = s.mutual(a, b);
    if (m < TALK_MUTUAL_MIN) return;
    if (pk.kind === "dating") {
      if (this.rnd() >= DATING_PER_TALK * (this.recentlyDivorced(a) || this.recentlyDivorced(b) ? REMARRY_DATING : 1) * clamp((m - 0.25) / 0.4, 0.3, 1.3)) return;
      const singles = s.living().filter((x) => { const g = this.age(x); return g >= DATING_MIN_AGE && g < 50 && !this.excluded(x) && this.single(x); }).length;
      if (this.couples.filter((c) => c.kind === "dating").length >= Math.max(1, Math.floor(singles * DATING_CAP))) return;
      const [x, o] = (a.rel[b.info.id] ?? 0) <= (b.rel[a.info.id] ?? 0) ? [a, b] : [b, a]; // the less keen one decides
      this.gate(x, o, BT.love.courtLage(x.info.name, o.info.name), BT.love.courtQ(x.info.name, o.info.name), BT.love.courtYes, BT.love.courtNo, () => {
        if (a.alive && b.alive && this.pairKind(a, b)?.kind === "dating") this.startDatingPair(a, b);
      });
      return;
    }
    const { cheater, lover, sp } = pk;
    if ((cheater.rel[lover.info.id] ?? 0) < AFFAIR_REL_MIN || m < AFFAIR_MUTUAL_MIN) return;
    const dissat = clamp(1.3 - s.mutual(cheater, sp) * 1.2, 0.5, 1.3);
    const social = 0.6 + 0.8 * cheater.info.temperament.sociability;
    const consc = clamp(1.4 - cheater.info.conscience, 0.5, 1.4);
    const relF = clamp((m - 0.3) / 0.5, 0.3, 1.2);
    const p = AFFAIR_PER_TALK * dissat * social * consc * relF * (this.spouseOf(lover) ? 0.5 : 1);
    if (this.rnd() >= p) return;
    const married = s.living().filter((x) => { const g = this.age(x); return g >= 20 && g < 58 && !this.excluded(x) && !!this.spouseOf(x); }).length;
    if (this.couples.filter((c) => c.kind === "affair").length >= Math.max(1, Math.floor(married * AFFAIR_CAP))) return;
    this.gate(cheater, lover, BT.love.temptLage(cheater.info.name, sp.info.name, lover.info.name), BT.love.temptQ(cheater.info.name, sp.info.name, lover.info.name), BT.love.temptYes, BT.love.temptNo, () => {
      if (!a.alive || !b.alive) return;
      const pk2 = this.pairKind(a, b);
      if (pk2?.kind === "affair") this.startAffair(pk2.cheater, pk2.lover, pk2.sp);
    });
  }

  /** [Romance] god button: `a` courts their best-fitting friend now, or cheats if married (no roll, no cap); nothing happens if nobody fits */
  godCourt(a: Agent): boolean {
    const s = this.s;
    const aa = this.age(a), who = a.info.name;
    if (!a.alive) return this.logCourt(`${who}: not alive`);
    if (this.byAgent.has(a.info.id)) return this.logCourt(`${who}: already in a ${this.byAgent.get(a.info.id)!.kind}`);
    if (!this.single(a)) return this.godAffair(a, who);
    if (aa < DATING_MIN_AGE || aa >= 50) return this.logCourt(`${who}: age ${aa.toFixed(0)} outside ${DATING_MIN_AGE}-49`);
    if (this.excluded(a)) return this.logCourt(`${who}: excluded (role or figure)`);
    if (this.bad(a)) return this.logCourt(`${who}: mourning`);
    let best: Agent | undefined, bestScore = -1, bestM = 0;
    const rejects: string[] = [];
    for (const b of s.living()) {
      if (b === a) continue;
      const ab = this.age(b), name = b.info.name;
      const no = (why: string) => { rejects.push(`${name} (${why})`); };
      if (this.byAgent.has(b.info.id)) { no("already in a couple"); continue; }
      if (this.excluded(b)) { no(`role ${b.info.job}`); continue; }
      if (this.bad(b)) { no("mourning"); continue; }
      if (s.related(a, b)) { no("family"); continue; }
      const m = s.mutual(a, b);
      if (!this.single(b)) {
        if (ab < 20 || ab >= 58 || aa < ROMANCE_ADULT_AGE || aa >= 60 || Math.abs(aa - ab) > 20) { no(`affair age ${ab.toFixed(0)}`); continue; }
        if ((b.rel[a.info.id] ?? 0) < 0.2 || m < 0.2) { no(`affair affinity ${m.toFixed(2)}`); continue; }
      } else {
        if (ab < DATING_MIN_AGE || ab >= 50) { no(`age ${ab.toFixed(0)}`); continue; }
        const ra = a.rel[b.info.id] ?? 0, rb = b.rel[a.info.id] ?? 0;
        if (ra < 0.1 || rb < 0.1) { no(`affinity ${ra.toFixed(2)} / ${rb.toFixed(2)}`); continue; }
        if (m < 0.2) { no(`mutual affinity ${m.toFixed(2)}`); continue; }
        const young = Math.min(aa, ab) < ROMANCE_ADULT_AGE;
        if (young ? Math.max(aa, ab) >= ROMANCE_ADULT_AGE || Math.abs(aa - ab) > 3 : Math.abs(aa - ab) > 12) { no("age gap"); continue; }
      }
      const score = m + 0.1 * Math.max(0, 1 - Math.abs(aa - ab) / 12);
      if (score > bestScore) { best = b; bestScore = score; bestM = m; }
    }
    if (!best) return this.logCourt(`${who}: no fitting friend${rejects.length ? ` – ${rejects.join("; ")}` : " (no candidates)"}`);
    if (this.single(best)) {
      this.startDatingPair(a, best);
      return this.logCourt(`${who} courts ${best.info.name} (affinity ${bestM.toFixed(2)}, age ${aa.toFixed(0)} / ${this.age(best).toFixed(0)})`, true);
    }
    const sp = this.spouseOf(best)!;
    this.startAffair(best, a, sp);
    return this.logCourt(`${who} starts an affair with married ${best.info.name} (affinity ${bestM.toFixed(2)}, spouse ${sp.info.name})`, true);
  }

  /** [Romance] god button: a married person cheats with their best-fitting friend now (affair rules of onTalk, no roll, no cap) */
  private godAffair(cheater: Agent, who: string): boolean {
    const s = this.s;
    const ac = this.age(cheater);
    const sp = this.spouseOf(cheater)!;
    if (ac < 20 || ac >= 58) return this.logCourt(`${who}: age ${ac.toFixed(0)} outside 20-57 for an affair`);
    let best: Agent | undefined, bestScore = -1, bestM = 0;
    const rejects: string[] = [];
    for (const lover of s.living()) {
      if (lover === cheater || lover === sp) continue;
      const al = this.age(lover), name = lover.info.name;
      const no = (why: string) => { rejects.push(`${name} (${why})`); };
      if (this.byAgent.has(lover.info.id)) { no("already in a couple"); continue; }
      if (this.excluded(lover)) { no(`role ${lover.info.job}`); continue; }
      if (this.bad(lover)) { no("mourning"); continue; }
      if (al < ROMANCE_ADULT_AGE || al >= 60 || Math.abs(ac - al) > 20) { no(`age ${al.toFixed(0)}`); continue; }
      const rc = cheater.rel[lover.info.id] ?? 0;
      if (rc < 0.2) { no(`affinity ${rc.toFixed(2)}`); continue; }
      const m = s.mutual(cheater, lover);
      if (m < 0.2) { no(`mutual affinity ${m.toFixed(2)}`); continue; }
      if (s.related(cheater, lover)) { no("family"); continue; }
      const score = m + 0.1 * (1 - Math.abs(ac - al) / 20);
      if (score > bestScore) { best = lover; bestScore = score; bestM = m; }
    }
    if (!best) return this.logCourt(`${who}: no fitting affair${rejects.length ? ` – ${rejects.join("; ")}` : " (no candidates)"}`);
    this.startAffair(cheater, best, sp);
    return this.logCourt(`${who} starts an affair with ${best.info.name} (affinity ${bestM.toFixed(2)}, spouse ${sp.info.name})`, true);
  }

  /** [Romance] god button: the selected person and their partner drop everything and meet now (test aid) */
  godDateNow(a: Agent): boolean {
    const s = this.s, c = this.byAgent.get(a.info.id), b = c && this.other(c, a);
    if (!c || !b) { console.log(`[romance] date now: ${a.info.name} has no partner`); return false; }
    if (c.date) this.abortDate(c, a, b, false);
    const choice = this.chooseVenue(c, a, b) ?? { venue: "stroll" as Venue };
    const [lo, hi] = DATE_PAUSE_DAYS[c.kind];
    c.nextDate = s.T + this.range(lo, hi) * MINUTES_PER_DAY;
    this.startDate(c, a, b, choice.venue, choice.host);
    if (!c.date) { console.log(`[romance] date now: ${a.info.name} & ${b.info.name} – no place to meet (${choice.venue})`); return false; }
    for (const x of [a, b]) if (!c.date.assigned.includes(x.info.id)) this.setOut(c, x);
    console.log(`[romance] date now: ${a.info.name} & ${b.info.name} drop their work and meet (${choice.venue})`);
    return true;
  }

  /** [Romance] god button: at the next 22:00 every couple has a night together, every married couple shares a night, and everybody without a partner looks for one */
  godLoveNight(): boolean {
    const s = this.s, day = Math.floor(s.T / MINUTES_PER_DAY);
    let at = day * MINUTES_PER_DAY + 22 * 60;
    if (at <= s.T) at += MINUTES_PER_DAY;
    this.loveNightAt = at;
    console.log(`[romance] night of love set for ${Math.floor(at / MINUTES_PER_DAY)} at 22:00`);
    return true;
  }

  /** the night of love: married couples share a night, dating and affair couples meet in private, the rest look for a partner */
  private runLoveNight() {
    const s = this.s, night = s.dayAbs();
    let married = 0;
    const pairs: { c: Couple; a: Agent; b: Agent; fresh: boolean }[] = [];
    for (const f of s.living()) {
      if (f.info.sex !== "f" || !f.spouse) continue;
      const m = s.agents.get(f.spouse);
      if (!m?.alive) continue;
      this.marriedNight(f, m, night); married++;
    }
    const before = new Set(this.couples);
    this.quiet = true;
    let courted = 0;
    for (const x of s.living()) if (!this.byAgent.has(x.info.id) && this.godCourt(x)) courted++;
    this.quiet = false;
    let dated = 0;
    for (const c of [...this.couples]) {
      const a = this.ag(c.a), b = this.ag(c.b);
      if (!a || !b || c.date) continue;
      this.startDate(c, a, b, this.bothAdults(a, b) ? "hideaway" : "stroll");
      const d = c.date as DateState | undefined;
      if (!d) continue;
      d.love = true;
      for (const x of [a, b]) if (!d.assigned.includes(x.info.id)) this.setOut(c, x);
      pairs.push({ c, a, b, fresh: !before.has(c) });
      dated++;
    }
    console.log(`[romance] night of love: ${married} married nights, ${dated} dates, ${courted} new couples`);
    this.nightSummary(married, pairs);
  }

  /** the chronicle's word on the night: a few news lines of different kinds, never the whole truth (kind "event" so the gazette can print it) */
  private nightSummary(married: number, pairs: { c: Couple; a: Agent; b: Agent; fresh: boolean }[]) {
    const s = this.s;
    const cands: { ids: string[]; text: string }[] = [];
    const affairs = pairs.filter((p) => p.c.kind === "affair").map((p) => {
      const cheater = this.ag(p.c.cheat) ?? p.a;
      return { ids: [p.a.info.id, p.b.info.id], cheater, lover: cheater === p.a ? p.b : p.a };
    });
    if (affairs.length >= 3) {
      const [x, y] = affairs;
      cands.push({ ids: [...x!.ids, ...y!.ids], text: this.pick(T.nightCheatMass(x!.lover.info.name, x!.cheater.info.name, y!.lover.info.name, y!.cheater.info.name)) });
    } else if (affairs.length >= 1) {
      const x = affairs[0]!;
      cands.push({ ids: x.ids, text: this.pick(T.nightCheatOne(x.lover.info.name, x.cheater.info.name)) });
    }
    if (married + pairs.length >= 3) cands.push({ ids: [], text: this.pick(T.nightLove(married + pairs.length)) });
    const young = pairs.find((p) => {
      const lo = Math.min(this.age(p.a), this.age(p.b));
      return p.c.kind === "dating" && lo >= DATING_MIN_AGE && lo < ROMANCE_ADULT_AGE;
    });
    if (young) {
      const age = Math.floor(Math.min(this.age(young.a), this.age(young.b)));
      cands.push({ ids: [young.a.info.id, young.b.info.id], text: this.pick(T.nightFirstDate(age, young.a.info.name, young.b.info.name)) });
    }
    const fresh = pairs.find((p) => p.fresh && p.c.kind === "dating");
    if (fresh) cands.push({ ids: [fresh.a.info.id, fresh.b.info.id], text: this.pick(T.nightNew(fresh.a.info.name, fresh.b.info.name)) });
    const chosen = cands.sort(() => this.rnd() - 0.5).slice(0, 2);
    if (!chosen.length) chosen.push({ ids: [], text: this.pick(T.nightQuiet) });
    const involved = [...new Set(pairs.flatMap((p) => [p.a.info.id, p.b.info.id]))];
    for (const x of chosen) {
      const heard = s.living().filter((a) => this.age(a) >= 14 && this.rnd() < 0.35).map((a) => a.info.id);
      s.addChron("event", x.text, involved, 60, [...new Set([...involved, ...heard])]);
    }
  }

  private logCourt(msg: string, ok = false): boolean {
    if (!this.quiet) console.log(`[romance] ${ok ? "" : "no courtship, "}${msg}`);
    return ok;
  }

  private startDatingPair(a: Agent, b: Agent) {
    const s = this.s;
    this.add({ a: a.info.id, b: b.info.id, kind: "dating", since: s.dayAbs(), nextDate: s.T + this.range(0.3, 2) * MINUTES_PER_DAY });
    this.stats.datingStarted++;
    for (const [x, y] of [[a, b], [b, a]] as const) {
      s.setRel(x, y, (x.rel[y.info.id] ?? 0) + 0.03);
      s.setEmotion(x, "love", 0.5);
      this.mem(x, T.datingMemBegin(this.first(y)), IMP.love);
    }
    this.write(T.datingBegin(a.info.name, b.info.name), [a.info.id, b.info.id], { force: true });
  }

  private startAffair(cheater: Agent, lover: Agent, spouse: Agent) {
    const s = this.s;
    this.add({ a: cheater.info.id, b: lover.info.id, kind: "affair", since: s.dayAbs(), cheat: cheater.info.id, nextDate: s.T + this.range(1, 5) * MINUTES_PER_DAY });
    this.stats.affairsStarted++;
    this.mem(cheater, T.affairMemBegin(this.first(lover), this.first(spouse)), IMP.crucial);
    this.mem(lover, T.affairMemLover(this.first(cheater), this.first(spouse)), IMP.crucial);
    cheater.needs.faith = clamp(cheater.needs.faith + 0.1);
    this.write(T.affairBegin(cheater.info.name, spouse.info.name, lover.info.name), [cheater.info.id, lover.info.id], { only: [cheater.info.id, lover.info.id], secret: true, force: true });
  }

  /** life.ts: a courting visit by a "familie" goal starts the courtship, so the pair goes on dates */
  courtFromGoal(a: Agent, b: Agent): boolean {
    const s = this.s;
    if (this.byAgent.has(a.info.id) || this.byAgent.has(b.info.id) || !this.single(a) || !this.single(b)) return false;
    if (a.info.sex === b.info.sex || this.excluded(a) || this.excluded(b) || this.bad(a) || this.bad(b) || s.related(a, b)) return false;
    const aa = this.age(a), ab = this.age(b);
    if (aa < DATING_MIN_AGE || ab < DATING_MIN_AGE || aa >= 50 || ab >= 50) return false;
    if (Math.min(aa, ab) < ROMANCE_ADULT_AGE ? Math.max(aa, ab) >= ROMANCE_ADULT_AGE || Math.abs(aa - ab) > 3 : Math.abs(aa - ab) > 12) return false;
    if ((a.rel[b.info.id] ?? 0) < 0.1 || (b.rel[a.info.id] ?? 0) < 0.1 || s.mutual(a, b) < 0.2) return false;
    this.startDatingPair(a, b);
    return true;
  }

  // ------------------------------------------------------------ hooks
  /** Sim.marry: a courtship ends in a wedding, or the sweetheart is left behind */
  onMarry(m: Agent, f: Agent) {
    const s = this.s;
    this.wed.set(m.info.id, s.dayAbs()); this.wed.set(f.info.id, s.dayAbs());
    this.hype(m, 0.3); this.hype(f, 0.3);
    for (const [x, y] of [[m, f], [f, m]] as const) {
      const c = this.byAgent.get(x.info.id);
      if (!c) continue;
      const z = this.other(c, x);
      this.drop(c);
      if (!z || z === y) continue;
      this.stats.jilted++;
      s.setRel(z, x, (z.rel[x.info.id] ?? 0) - 0.2);
      s.setEmotion(z, "sadness", 0.6);
      this.mem(z, T.jiltedMem(this.first(x), this.first(y)), IMP.important);
      if (c.kind === "dating") this.write(T.jilted(z.info.name, x.info.name, y.info.name), [z.info.id, x.info.id, y.info.id], { force: true });
    }
  }

  /** Sim.birth: a child born soon after the wedding is village gossip, told to one witness who may pass it on */
  onBirth(m: Agent, f: Agent) {
    const s = this.s, w = this.wed.get(f.info.id);
    if (w === undefined || s.dayAbs() - w >= EARLY_BIRTH_DAYS) return;
    const pool = s.living().filter((x) => x !== m && x !== f && this.age(x) >= 14);
    if (!pool.length) return;
    const wit = this.pick(pool);
    const text = this.pick(RT.earlyBirth(this.first(f), this.first(m)));
    const id = this.write(text, [m.info.id, f.info.id], { only: [wit.info.id], force: true, rumour: "private" });
    if (id === undefined) return;
    this.mem(wit, text, IMP.important);
    this.stats.rumours++;
    this.hype(f, 0.2); this.hype(m, 0.2);
  }

  /** Sim.die: a secret lover mourns in silence */
  onDeath(a: Agent) {
    const c = this.byAgent.get(a.info.id);
    if (!c) return;
    const o = this.other(c, a);
    this.drop(c);
    if (o && c.kind === "affair") { this.mem(o, T.lostMem(this.first(a)), IMP.crucial); this.s.setEmotion(o, "sadness", 0.6); }
  }

  /** multiplier for the marriage roll: a courtship usually comes first */
  marryMult(a: Agent, partner: Agent): number {
    if (a.exSpouse === partner.info.id || partner.exSpouse === a.info.id) return 0; // never the same pair again
    const boost = this.recentlyDivorced(a) || this.recentlyDivorced(partner) ? REMARRY_BOOST : 1;
    const c = this.byAgent.get(a.info.id), c2 = this.byAgent.get(partner.info.id);
    if (c && c === c2) return (this.s.dayAbs() - c.since < 10 ? 0.7 : 1.5) * boost;
    if (c || c2) return 0.15 * boost;
    return boost;
  }

  /** detail view: relationship label of `o` as seen by `a` ("sweetheart" / "lover"), else undefined */
  relKind(a: Agent, o: Agent): "sweetheart" | "lover" | undefined {
    const c = this.byAgent.get(a.info.id);
    if (!c || (c.a !== o.info.id && c.b !== o.info.id)) return undefined;
    return c.kind === "dating" ? "sweetheart" : "lover";
  }

  personaLine(a: Agent): string | undefined {
    const c = this.byAgent.get(a.info.id);
    const o = c ? this.other(c, a) : undefined;
    if (!c || !o) return undefined;
    if (c.kind === "dating") return T.personaDating(this.first(o));
    const mine = this.spouseOf(a), theirs = this.spouseOf(o);
    if (mine) return T.personaAffair(this.first(o), this.first(mine));
    if (theirs) return T.personaAffairLover(this.first(o), this.first(theirs));
    return undefined;
  }

  /** multiplier for the daily birth roll of a married woman: a little higher after a recent moment */
  birthMult(f: Agent): number {
    const day = this.s.dayAbs();
    const n = (this.hist.get(f.info.id) ?? []).filter((d) => day - d <= 14).length;
    const m = f.spouse ? this.ag(f.spouse) : undefined;
    const wish = m && this.wantsBaby(f, m) ? 1.2 : 1;
    // about 3–4 nights in two weeks is the average couple (≈ ×1.0); no nights, hardly any child
    return clamp(0.35 + 0.2 * n, 0.35, 1.2) * wish;
  }

  // ------------------------------------------------------------ persistence
  save(): NaeheSave {
    return { v: 2, couples: this.couples.map(({ date: _d, ...c }) => c), rumours: Object.fromEntries(this.rumours), last: Object.fromEntries(this.last), hist: Object.fromEntries(this.hist), wed: Object.fromEntries(this.wed) };
  }

  load(d?: { v?: number; couples?: Omit<Couple, "date">[]; rumours?: Record<string, Rumour>; last?: Record<string, number>; hist?: Record<string, number[]>; wed?: Record<string, number> }) {
    this.couples = (d?.couples ?? []).filter((c) => this.s.agents.get(c.a)?.alive && this.s.agents.get(c.b)?.alive);
    this.index();
    this.rumours = new Map(Object.entries(d?.rumours ?? {}).map(([k, v]) => [Number(k), v]));
    this.last = new Map(Object.entries(d?.last ?? {}));
    this.hist = new Map(Object.entries(d?.hist ?? {}));
    this.wed = new Map(Object.entries(d?.wed ?? {}));
  }
}
