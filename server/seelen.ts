// TheCity — [Engel/Dämon] "Seelenwaage": two original supernatural figures in disguise.
//   Raffael   – an angel; the village sees a quiet, gentle pilgrim. Heals the sick and injured, comforts
//               mourners, wakes consciences (confession, returning stolen goods, reconciliation of feuds).
//               He cannot force anyone: Jeff decides whether a villager listens (rules as fallback).
//               A dark-hearted village tires him; exhausted he withdraws for a while and comes back.
//   Bartimäus – a demon; the village sees a charming peddler and storyteller. Whispers envy, greed and
//               pride, suggests theft and cheating at the market, sows jealousy and gossip, stokes feuds,
//               sells "Glückstaler" (a superstition registered in knowledge.ts). He never harms anyone
//               himself, avoids the church; the priest and the very pious resist him. Jeff decides
//               whether a villager gives in (persona: conscience, faith, temperament; conscience curve).
//   Both meet secretly at night at the well – rivals in a wager on the village's soul that nobody wins.
//   The observer (UI) sees the "Seelenwaage": light/shadow influence per villager, balance and history.
//
// The two are special figures of server/figures.ts (FIG_DEFS "engel"/"daemon": arrival, god buttons,
// job, look, persona); figures.ts delegates their everyday role, Einfälle and actions to this module.
// Hooks (all marked "[Engel/Dämon]"): sim.ts preDecide/hear/step/daily/hazard/god/detail/stats/save/load,
// figures.ts (FIG_DEFS + delegation), shared/protocol.ts (jobs, GodEvents, SeelenView, AgentDetail.seele).
import { MINUTES_PER_DAY, type AgentDetail, type GodEvent, type SeelenView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import { clamp, r2 } from "./rng.ts";
import { HYP, HYPS, type Hyp } from "./knowledge.ts";
import { persona } from "./ai/persona.ts";
import { conscienceCurve } from "./ai/brain.ts";

export type SeelenKind = "engel" | "daemon";
export const SEELEN_GODS: GodEvent[] = ["seelen_raffael", "seelen_bartimaeus"];
const DAY = MINUTES_PER_DAY;
const sig = (x: number) => 1 / (1 + Math.exp(-x));

/** limits of the conscience drift either figure can cause in one person (relaxes back over weeks) */
const DRIFT_MAX = 0.12, DRIFT_MIN = -0.15;

const CHARM: Hyp = {
  id: "daemon_glueckstaler", truth: false, where: ["home"],
  text: "Ein Glückstaler vom fahrenden Händler, in der Tasche getragen, hält Unglück vom Haus fern.",
  short: "Glückstaler hält Unglück fern",
  clause: "ein Glückstaler vom fahrenden Händler das Unglück vom Haus fernhält",
  anlass: "Seit die Müllerin den Glückstaler des Händlers trägt, ist ihr kein Krug mehr zerbrochen.",
  test: "trägt den Glückstaler und achtet auf Missgeschicke",
  practice: { intent: "reibt den Glückstaler in der Tasche blank", coins: 0.3 },
};

class Bucket {
  private tokens: number;
  private last = Date.now();
  constructor(private perSec: number, private cap: number) { this.tokens = cap; }
  take(): boolean {
    const now = Date.now();
    this.tokens = Math.min(this.cap, this.tokens + ((now - this.last) / 1000) * this.perSec);
    this.last = now;
    if (this.tokens < 1) return false;
    this.tokens -= 1;
    return true;
  }
}

interface Away { since: number; until: number; why: string }
interface Deed { side: "r" | "b"; text: string; d: number }
interface Cheat { id: string; until: number }
export interface SeelenSave {
  /** id → [light, shadow] influence 0..1 */
  inf: Record<string, [number, number]>;
  /** conscience drift applied by the two (relaxes back) */
  drift: Record<string, number>;
  /** rumours: "der Pilger ist ein Heiliger" / "der Händler bringt Unglück" 0..1 per villager */
  holy: Record<string, number>;
  dread: Record<string, number>;
  /** healed / blessed until (abs minute): lower death hazard */
  blessed: Record<string, number>;
  /** pending "overnight" healings: id → abs minute */
  heals: Record<string, number>;
  cheats: Cheat[];
  hist: number[];
  kraft: number;
  away: Partial<Record<SeelenKind, Away>>;
  charm: boolean;
  deeds: Deed[];
  counters: Record<string, number>;
  nextMeet: number;
  lastMeeting?: string;
  lastMeetLLM: number;
  /** last day a person was approached by each figure: "e:id" / "d:id" → day */
  cool: Record<string, number>;
  thefts: number[];
  lastThefts: number;
}

export class Seelen {
  inf: Record<string, [number, number]> = {};
  drift: Record<string, number> = {};
  holy: Record<string, number> = {};
  dread: Record<string, number> = {};
  blessed: Record<string, number> = {};
  heals: Record<string, number> = {};
  cheats: Cheat[] = [];
  hist: number[] = [];
  kraft = 1;
  away: Partial<Record<SeelenKind, Away>> = {};
  charm = false;
  deeds: Deed[] = [];
  counters: Record<string, number> = {};
  nextMeet = 0;
  lastMeeting?: string;
  lastMeetLLM = -99;
  cool: Record<string, number> = {};
  /** thefts per day (last 14 days) for the darkness index */
  thefts: number[] = [];
  lastThefts = -1;
  /** notable actions for tests / the report (not persisted) */
  log: string[] = [];
  private meetAt = 0;
  private meetLines?: string[];
  private auraAt = 0;
  private viewAt = -1;
  private viewCache?: SeelenView;
  private bucket = new Bucket(0.25, 5);

  constructor(private s: Sim) {}

  // ================================================================== helpers
  private get r() { return this.s.rng; }
  private day() { return this.s.dayAbs(); }
  private cnt(k: string, n = 1) { this.counters[k] = (this.counters[k] ?? 0) + n; }
  private note(text: string) { const t = this.s.time(); this.log.push(`J${t.year}T${t.day} ${text}`); if (this.log.length > 600) this.log.shift(); }
  fig(k: SeelenKind) { return this.s.figures.fig(k); }
  private st(k: SeelenKind) { return this.s.figures.figs[k]; }
  private kindOf(a: Agent): SeelenKind | undefined { const k = this.s.figures.kindOf(a); return k === "engel" || k === "daemon" ? k : undefined; }
  private isFig(a: Agent) { return !!this.s.figures.kindOf(a); }
  private name(a: Agent) { return a.info.name; }
  private first(a: Agent) { return this.s.first(a); }
  private ihn(a: Agent) { return a.info.sex === "f" ? "sie" : "ihn"; }
  private ihm(a: Agent) { return a.info.sex === "f" ? "ihr" : "ihm"; }
  private er(a: Agent) { return a.info.sex === "f" ? "sie" : "er"; }
  private sein(a: Agent) { return a.info.sex === "f" ? "ihr" : "sein"; }
  private souls(min = 12) { return this.s.living().filter((a) => this.s.age(a) >= min && !this.isFig(a)); }
  private adults(min = 16) { return this.souls(min).filter((a) => a.info.job !== "child"); }
  private addRel(a: Agent, b: Agent, d: number) { if (a !== b) this.s.setRel(a, b, (a.rel[b.info.id] ?? 0) + d); }
  private I(a: Agent): [number, number] { return (this.inf[a.info.id] ??= [0, 0]); }
  /** the wager is elastic: the further the scale tips to one side, the harder that side's next gain
   *  (neither ever wins outright) – balance is cached once per village day */
  private bal = 0;
  private light(a: Agent, d: number) { const v = this.I(a); v[0] = clamp(v[0] + (d > 0 ? d * clamp(1 - this.bal * 2.5, 0.25, 1.75) : d)); }
  private shadow(a: Agent, d: number) { const v = this.I(a); v[1] = clamp(v[1] + (d > 0 ? d * clamp(1 + this.bal * 2.5, 0.25, 1.75) : d)); }
  /** shift the conscience within the drift limits (relaxes back daily) */
  private conscience(a: Agent, d: number) {
    const cur = this.drift[a.info.id] ?? 0;
    const nd = clamp(cur + d, DRIFT_MIN, DRIFT_MAX);
    const real = clamp(a.info.conscience + (nd - cur), 0.02, 0.98) - a.info.conscience;
    a.info.conscience += real;
    this.drift[a.info.id] = cur + real;
  }
  private rumour(map: Record<string, number>, a: Agent, d: number) { map[a.info.id] = clamp((map[a.info.id] ?? 0) + d); }
  private free(a: Agent) { return a.alive && a.task?.kind !== "sleep" && !["funeral", "council", "court", "pranger", "lost", "arrive"].includes(a.task?.kind ?? ""); }
  private cooled(k: SeelenKind, a: Agent, days: number) { return this.day() - (this.cool[(k === "engel" ? "e:" : "d:") + a.info.id] ?? -99) >= days; }
  private touch(k: SeelenKind, a: Agent) { this.cool[(k === "engel" ? "e:" : "d:") + a.info.id] = this.day(); }
  private deed(side: "r" | "b", text: string) { this.deeds.push({ side, text, d: this.day() }); if (this.deeds.length > 40) this.deeds.shift(); }
  private story(key: string, cool: number, kind: "event" | "conflict" | "misc" | "discovery" | "arrival", text: string, ids: string[], witness = 4) {
    return this.s.story(key, cool, kind, text, ids, witness);
  }
  private say(a: Agent, text: string, to?: Agent, ms = 12000) { a.say = { text, to: to?.info.id, untilReal: Date.now() + ms }; }
  /** the priest and the very pious don't fall for him */
  private pious(a: Agent) { return a.info.job === "priest" || ((a.beliefs.Glaube ?? 0) > 0.65 && a.info.conscience > 0.65); }
  private unstable() {
    const s = this.s, L = s.living();
    const mood = L.reduce((p, a) => p + a.mood, 0) / Math.max(1, L.length);
    return (s.land?.ration ?? 0) >= 1 || L.length < 55 || mood < -0.25 || s.food < L.length * 3 || s.plagueUntil > s.T;
  }
  private dist(a: Agent, b: Agent) { return Math.hypot(a.x - b.x, a.y - b.y); }

  /** villager decision via Jeff (own small budget, low priority) with the rule probability as fallback */
  private ask(x: Agent, fig: Agent, lage: string, instr: string, yes: string, no: string, ruleP: number, cb: (yes: boolean) => void, need?: number) {
    const ai = this.s.ai;
    if (ai && this.bucket.take()) {
      this.cnt("jeff_gefragt");
      void ai.jev.decide(persona(this.s, x, [fig], true) + "\nLage: " + lage, { q: { type: "noul", instructions: instr, criteria: { true: yes, false: no } } }, 4000, "low").then((ans) => {
        const p = ans?.q?.type === "noul" ? ans.q.noul : undefined;
        if (!x.alive) return;
        if (p === undefined) { this.cnt("regel"); cb(this.r.chance(ruleP)); return; }
        this.cnt("jeff");
        cb(this.r.chance(need !== undefined ? conscienceCurve(p, x, need) : 0.65 * p + 0.35 * ruleP));
      }, () => { if (x.alive) cb(this.r.chance(ruleP)); });
      return;
    }
    this.cnt("regel");
    cb(this.r.chance(ruleP));
  }
  /** p(villager opens up to Raffael) */
  private listenP(x: Agent, e: Agent) {
    const t = x.info.temperament;
    const z = x.info.conscience * 2 - 0.55 + (x.beliefs.Glaube ?? 0) * 0.4 + (this.holy[x.info.id] ?? 0) * 1.2 + (x.rel[e.info.id] ?? 0) * 0.8
      - t.stubbornness * 0.6 - x.numbness * 1.0 + x.needs.faith * 0.6 + (this.kraft - 0.5) * 0.8 - (this.I(x)[1]) * 0.8;
    return clamp(sig(1.5 * z), 0.05, 0.95);
  }
  /** p(villager resists Bartimäus) */
  private resistP(x: Agent, d: Agent) {
    if (this.pious(x)) return 0.98;
    const t = x.info.temperament;
    const z = x.info.conscience * 3.2 - 1.15 - x.numbness * 1.5 + (x.beliefs.Glaube ?? 0) * 0.6 + (this.dread[x.info.id] ?? 0) * 1.6
      + t.stubbornness * 0.3 - Math.max(0, x.rel[d.info.id] ?? 0) * 0.8 + (this.I(x)[0]) * 1.0 - (this.I(x)[1]) * 0.6 + 0.25;
    return clamp(sig(1.4 * z), 0.1, 0.97);
  }

  // ================================================================== persistence
  save(): SeelenSave {
    return {
      inf: this.inf, drift: this.drift, holy: this.holy, dread: this.dread, blessed: this.blessed, heals: this.heals, cheats: this.cheats,
      hist: this.hist, kraft: this.kraft, away: this.away, charm: this.charm, deeds: this.deeds, counters: this.counters,
      nextMeet: this.nextMeet, lastMeeting: this.lastMeeting, lastMeetLLM: this.lastMeetLLM, cool: this.cool, thefts: this.thefts, lastThefts: this.lastThefts,
    };
  }
  load(d?: Partial<SeelenSave>) {
    this.inf = d?.inf ?? {}; this.drift = d?.drift ?? {}; this.holy = d?.holy ?? {}; this.dread = d?.dread ?? {};
    this.blessed = d?.blessed ?? {}; this.heals = d?.heals ?? {}; this.cheats = d?.cheats ?? [];
    this.hist = d?.hist ?? []; this.kraft = d?.kraft ?? 1; this.away = d?.away ?? {}; this.charm = d?.charm ?? false;
    this.deeds = d?.deeds ?? []; this.counters = d?.counters ?? {}; this.nextMeet = d?.nextMeet ?? 0; this.lastMeeting = d?.lastMeeting;
    this.lastMeetLLM = d?.lastMeetLLM ?? -99; this.cool = d?.cool ?? {}; this.thefts = d?.thefts ?? []; this.lastThefts = d?.lastThefts ?? -1;
    if (this.charm) this.registerCharm();
    this.bal = this.compute().balance;
    this.viewCache = undefined;
  }
  private registerCharm() {
    this.charm = true;
    if (HYP.has(CHARM.id)) return;
    HYPS.push(CHARM); HYP.set(CHARM.id, CHARM);
  }

  // ================================================================== arrival / leaving / returning
  firstImpression(k: string, x: Agent): number {
    const t = x.info.temperament;
    if (k === "engel") return 0.06 * x.info.conscience + (x.mournUntil > this.s.T ? 0.1 : 0) - 0.05 * t.stubbornness;
    return 0.14 * t.sociability + 0.05 * t.curiosity - (this.pious(x) ? 0.2 : 0) - 0.05 * t.anxiety;
  }
  onArrive(k: string, a: Agent) {
    delete this.away[k as SeelenKind];
    a.life && (a.life.trained = true);
    if (k === "engel") { this.kraft = Math.max(this.kraft, 0.8); this.note("Raffael kommt an"); }
    else { a.coins = Math.max(a.coins, 40); this.note("Bartimäus kommt an"); }
    if (this.fig("engel") && this.fig("daemon") && this.nextMeet < this.day()) this.nextMeet = this.day() + this.r.int(3, 6);
    this.viewCache = undefined;
  }
  /** god mode "fig_engel"/"fig_daemon": an absent figure comes back now (true = handled) */
  godSend(kk: string): boolean {
    const k = kk as SeelenKind;
    const st = this.st(k);
    if (!st?.id || this.fig(k)) return false;
    this.comeBack(k, "gott");
    return true;
  }
  private leave(k: SeelenKind, days: number, why: string, text: string) {
    const a = this.fig(k);
    if (!a) return;
    this.away[k] = { since: this.day(), until: this.day() + days, why };
    this.s.drama.depart(a, "weitergezogen", text, "misc");
    this.cnt(k === "engel" ? "raffael_fort" : "bartimaeus_fort");
    this.note(`${a.info.name} geht für ${days} Tage (${why})`);
    this.viewCache = undefined;
  }
  private comeBack(k: SeelenKind, how: "normal" | "gott" = "normal") {
    const s = this.s, st = this.st(k);
    const a = st?.id ? s.agents.get(st.id) : undefined;
    if (!a || a.alive) { delete this.away[k]; return; }
    const tavern = s.buildings.find((b) => b.kind === "tavern");
    if (!tavern) return;
    a.alive = true; a.deathAbs = undefined; a.cause = undefined; a.task = undefined; a.say = undefined; a.convId = undefined;
    a.phase = "do"; a.path = []; a.pathIdx = 0; a.inside = undefined;
    // lodging: the old host if there is still room, otherwise the inn
    const home = s.bById.get(a.info.homeId);
    if (!home || (home.kind === "house" && (home.residents ?? []).filter((id) => s.agents.get(id)?.alive).length >= 6)) a.info.homeId = tavern.id;
    const h2 = s.bById.get(a.info.homeId);
    if (h2 && h2.kind === "house" && !(h2.residents ?? []).includes(a.info.id)) h2.residents = [...(h2.residents ?? []), a.info.id];
    const edge = this.r.chance(0.5) ? s.tiles.eastEdge : s.tiles.westEdge;
    a.x = edge.x + 0.5; a.y = edge.y + 0.5;
    a.needs.hunger = 0.3; a.needs.energy = 1; a.mood = 0.3;
    s.outbox.push({ type: "agentAdded", agent: a.info });
    s.assign(a, { kind: "arrive", activity: "talking", duration: 60, intentWalk: k === "engel" ? "kommt barfuß die Straße herauf" : "lenkt seinen Wagen ins Dorf", intentDo: "grüßt die Leute im Gasthaus", dest: tavern.door, enter: tavern.id });
    s.figures["reindex"]();
    if (st) { st.nextIdea = this.day() + 1; st.ideaAt = 0; }
    delete this.away[k];
    if (k === "engel") this.kraft = Math.max(this.kraft, 0.75);
    else { for (const id of Object.keys(this.dread)) this.dread[id] = this.dread[id]! * 0.4; this.counters["daemonBack"] = this.day(); } // grass has grown over it
    const text = k === "engel"
      ? (how === "gott" ? `${a.info.name}, der stille Pilger, steht plötzlich wieder am Brunnen, als wäre er nie fort gewesen.` : `${a.info.name}, der stille Pilger, ist zurück – braungebrannt, mit neuem Staub auf dem Gewand und demselben ruhigen Blick.`)
      : (how === "gott" ? `${a.info.name}, der Wanderhändler, ist wieder da – mit einem Wagen voller neuer Ware und neuer Geschichten.` : `${a.info.name}, der Wanderhändler, kehrt zurück. „Ich konnte euch einfach nicht vergessen“, sagt er lächelnd und spendiert im Gasthaus eine Runde.`);
    s.addChron("arrival", text, [a.info.id], 0);
    this.cnt(k === "engel" ? "raffael_zurueck" : "bartimaeus_zurueck");
    this.note(`${a.info.name} kommt zurück (${how})`);
    if (this.fig("engel") && this.fig("daemon")) this.nextMeet = Math.max(this.nextMeet, this.day() + this.r.int(2, 5));
    this.viewCache = undefined;
  }

  // ================================================================== hooks from sim.ts
  /** before sleep: Bartimäus keeps away from the Sunday service */
  preDecide(a: Agent): boolean {
    const s = this.s, h = s.hour();
    if (this.kindOf(a) !== "daemon") return false;
    a.needs.faith = 0;
    if (s.isSunday() && h >= 8 && h < 11.5) {
      const { outside } = s.taskHelpers(a);
      const pool = [...s.tiles.forest, ...s.tiles.hills, ...s.tiles.river];
      s.assign(a, outside(pool.length ? pool : s.tiles.plaza, "exploring", Math.max(30, (11.6 - h) * 60), "schlendert zum Dorf hinaus, als die Glocken läuten", "geht spazieren, während im Dorf die Glocken läuten", { kind: "seelen" }));
      return true;
    }
    return false;
  }

  /** everyday role (free time), from figures.decide */
  decide(a: Agent, k: "engel" | "daemon" | string): boolean {
    const s = this.s, r = this.r, h = s.hour();
    const { inside, outside, home } = s.taskHelpers(a);
    const well = s.buildings.find((b) => b.kind === "well");
    const wellTiles = well ? s.neighbourTiles(well.door, 1) : s.tiles.plaza;
    if (k === "engel") {
      const tired = this.kraft < 0.3;
      const church = s.buildings.find((b) => b.kind === "church");
      if (tired && r.chance(0.5)) { s.assign(a, outside(wellTiles, "idle", r.range(60, 120), "geht langsam zum Brunnen", "sitzt erschöpft am Brunnen und schweigt", { kind: "seelen", onDone: () => { this.kraft = clamp(this.kraft + 0.01); } })); return true; }
      const roll = r.next();
      if (roll < 0.25) { s.assign(a, outside(wellTiles, "idle", r.range(40, 90), "geht zum Brunnen", "sitzt still am Brunnen und hört zu", { kind: "seelen" })); return true; }
      if (roll < 0.42 && church) { s.assign(a, inside(church, "praying", r.range(40, 80), "geht zur Kirche", "betet still in der Kirche", { kind: "seelen", onDone: () => { this.kraft = clamp(this.kraft + 0.015 * (1 - this.darkness())); } })); return true; }
      if (roll < 0.57 && s.tiles.fields.length && !s.isSunday()) {
        s.assign(a, outside(s.tiles.fields.slice(), "working", r.range(50, 100), "geht hinaus zu den Feldern", "hilft ohne Lohn auf dem Feld", { kind: "seelen", onDone: () => { s.food += 4; } }));
        return true;
      }
      if (roll < 0.7 && s.tiles.graveyard.length) { s.assign(a, outside(s.tiles.graveyard, "idle", r.range(30, 60), "geht zum Friedhof", "steht still zwischen den Gräbern", { kind: "seelen" })); return true; }
      const walk = [...s.tiles.meadow, ...s.tiles.river];
      if (walk.length && roll < 0.88) { s.assign(a, outside(walk, "exploring", r.range(40, 90), "geht barfuß über die Wiesen", "geht langsam am Wasser entlang", { kind: "seelen" })); return true; }
      s.assign(a, inside(home, "idle", r.range(40, 80), "geht in seine Kammer", "sitzt still in seiner Kammer")); return true;
    }
    // Bartimäus: market by day, tales in the inn at night – never the church
    const tav = s.buildings.find((b) => b.kind === "tavern");
    if (h >= 17 && tav && r.chance(0.65)) {
      s.assign(a, inside(tav, "talking", r.range(70, 130), "schlendert zum Gasthaus", "erzählt im Gasthaus Geschichten aus fernen Städten", { kind: "seelen", onDone: (x) => this.tavernTales(x, tav.id) }));
      return true;
    }
    if (r.chance(0.55)) {
      const m = s.buildings.find((b) => b.kind === "market");
      const tiles = m ? s.neighbourTiles(m.door, 2) : s.tiles.plaza;
      s.assign(a, outside(tiles.length ? tiles : s.tiles.plaza, "trading", r.range(50, 100), "zieht seinen Wagen zum Markt", "preist Bänder, Spiegel und Glückstaler an", { kind: "seelen", onDone: (x) => this.market(x) }));
      return true;
    }
    if (r.chance(0.5)) { s.assign(a, outside(s.tiles.plaza, "talking", r.range(40, 80), "schlendert über den Dorfplatz", "plaudert charmant mit den Leuten am Platz", { kind: "seelen" })); return true; }
    const houses = s.buildings.filter((b) => b.kind === "house");
    if (houses.length) { const b = r.pick(houses); s.assign(a, outside(s.neighbourTiles(b.door, 1), "trading", r.range(30, 60), `klopft am ${b.name}`, "bietet an der Tür seine Waren an", { kind: "seelen", onDone: (x) => this.market(x) })); return true; }
    return false;
  }

  /** a listener hears a speaker (sim.hear) */
  onHear(li: Agent, sp: Agent, _topic: string) {
    const s = this.s, r = this.r;
    if (this.isFig(li)) return;
    const k = this.kindOf(sp);
    // rumours travel from mouth to mouth
    if (!k) {
      const h = this.holy[sp.info.id] ?? 0, d = this.dread[sp.info.id] ?? 0;
      if (h > 0.35 && r.chance(0.25)) this.rumour(this.holy, li, 0.025 * h);
      if (d > 0.35 && r.chance(0.25)) this.rumour(this.dread, li, 0.02 * d);
      return;
    }
    if (s.age(li) < 10) return;
    if (k === "engel") {
      this.light(li, 0.007 * (0.4 + 0.6 * this.kraft));
      this.conscience(li, 0.0015);
      li.needs.faith = clamp(li.needs.faith - 0.02);
      if (li.mournUntil > s.T) { li.mournUntil -= 0.15 * DAY; li.mood = Math.min(1, li.mood + 0.05); }
      this.cnt("hoeren_r");
    } else {
      if (this.pious(li) || (this.dread[li.info.id] ?? 0) > 0.6) { this.rumour(this.dread, li, 0.008); this.addRel(li, sp, -0.01); this.cnt("abgeprallt"); return; }
      this.shadow(li, 0.012);
      this.conscience(li, -0.0015);
      this.cnt("hoeren_b");
    }
  }

  step() {
    const s = this.s;
    // overnight healings happen at dawn
    for (const [id, at] of Object.entries(this.heals)) if (s.T >= at) { delete this.heals[id]; this.healDone(id); }
    // the secret meeting at the well
    if (this.meetAt && s.T >= this.meetAt) { this.meetAt = 0; this.meetStart(); }
    // Raffael's quiet presence: people near him feel calmer, their conscience a little more awake
    if (s.T >= this.auraAt) {
      this.auraAt = s.T + 60;
      this.untouchable();
      const e = this.fig("engel");
      if (e && e.task?.kind !== "sleep") for (const x of this.souls(10)) {
        if (x.inside !== e.inside || this.dist(x, e) > 5) continue;
        this.light(x, 0.0015 * this.kraft);
        this.conscience(x, 0.0004);
        x.needs.faith = clamp(x.needs.faith - 0.01);
      }
    }
  }

  /** neither of the two carries a feud, a grudge or grief: they never come to blows and never mourn */
  private untouchable() {
    const s = this.s;
    for (const k of ["engel", "daemon"] as SeelenKind[]) {
      const f = this.fig(k);
      if (!f) continue;
      for (const key of Object.keys(s.drama.feuds)) if (key.split("+").includes(f.info.id)) delete s.drama.feuds[key];
      f.mournUntil = 0; f.mournFor = undefined;
      if (k === "engel") for (const id of Object.keys(f.rel)) if (f.rel[id]! < 0) f.rel[id] = 0;
    }
  }

  daily() {
    const s = this.s, r = this.r, d = this.day();
    const e = this.fig("engel"), b = this.fig("daemon");
    const anyArrived = !!(this.st("engel")?.id || this.st("daemon")?.id);
    // drift relaxes back, influence and rumours fade
    for (const [id, v] of Object.entries(this.drift)) {
      const a = s.agents.get(id);
      if (!a?.alive) { delete this.drift[id]; continue; }
      const back = v * 0.02;
      a.info.conscience = clamp(a.info.conscience - back, 0.02, 0.98);
      this.drift[id] = v - back;
      if (Math.abs(this.drift[id]!) < 0.001) delete this.drift[id];
    }
    for (const [id, v] of Object.entries(this.inf)) {
      if (!s.agents.get(id)?.alive) { delete this.inf[id]; continue; }
      v[0] *= 0.985; v[1] *= 0.985;
      if (v[0] + v[1] < 0.005) delete this.inf[id];
    }
    for (const m of [this.holy, this.dread]) for (const [id, v] of Object.entries(m)) { m[id] = v * (m === this.dread ? 0.98 : 0.985); if (m[id]! < 0.01 || !s.agents.get(id)?.alive) delete m[id]; }
    for (const [id, until] of Object.entries(this.blessed)) if (until < s.T) delete this.blessed[id];
    for (const [k, v] of Object.entries(this.cool)) if (d - v > 60) delete this.cool[k];
    // thefts per day for the darkness index
    const th = s.drama.stats.thefts ?? 0;
    this.thefts.push(this.lastThefts < 0 ? 0 : Math.max(0, th - this.lastThefts));
    this.lastThefts = th;
    if (this.thefts.length > 14) this.thefts.shift();
    if (!anyArrived) return;
    // no marriages for the two: nobody gets that close to them
    for (const f of [e, b]) if (f) for (const x of s.living()) {
      if ((x.rel[f.info.id] ?? 0) > 0.42) x.rel[f.info.id] = 0.42;
      if ((f.rel[x.info.id] ?? 0) > 0.42) f.rel[x.info.id] = 0.42;
    }
    if (b) { b.needs.faith = 0; b.info.conscience = 0.05; b.numbness = 0; }
    if (e) { e.needs.faith = 0; e.info.conscience = 0.98; }
    this.untouchable();
    this.dailyRaffael(d, e);
    this.dailyBartimaeus(d, b);
    this.dailyCheats();
    this.dailyRumours(d, e, b);
    // the secret meeting: every 6–10 days when both are here
    if (e && b && !this.meetAt && d >= this.nextMeet) {
      this.meetAt = d * DAY + r.range(23, 23.8) * 60;
      this.nextMeet = d + r.int(6, 10);
    }
    // history
    const v = this.compute();
    this.bal = v.balance;
    this.hist.push(v.balance);
    if (this.hist.length > 120) this.hist.shift();
    this.viewCache = undefined;
  }

  /** death hazard multiplier: the two are not mortal; the blessed get stronger */
  hazardMult(a: Agent): number {
    if (this.kindOf(a)) return 0;
    const b = this.blessed[a.info.id];
    return b && b > this.s.T ? 0.4 : 1;
  }

  // ================================================================== darkness, Raffael's strength, leaving
  /** 0..1: open feuds, recent thefts, low conscience, shadow influence */
  darkness(): number {
    const s = this.s;
    const feuds = Object.values(s.drama.feuds).filter((f) => f.st >= 2).length;
    const th = this.thefts.reduce((p, q) => p + q, 0);
    const souls = this.souls(12);
    const c = souls.reduce((p, a) => p + a.info.conscience, 0) / Math.max(1, souls.length);
    const sh = souls.reduce((p, a) => p + (this.inf[a.info.id]?.[1] ?? 0), 0) / Math.max(1, souls.length);
    const numb = souls.reduce((p, a) => p + a.numbness, 0) / Math.max(1, souls.length);
    return clamp(0.3 * Math.min(1, feuds / 8) + 0.25 * Math.min(1, th / 6) + 0.2 * clamp((0.58 - c) / 0.2) + 0.15 * Math.min(1, sh * 5) + 0.1 * Math.min(1, numb * 4));
  }
  private dailyRaffael(d: number, e?: Agent) {
    const s = this.s, r = this.r;
    const aw = this.away.engel;
    if (!e) {
      if (aw && d >= aw.until) this.comeBack("engel");
      else if (!aw && this.st("engel")?.id) this.away.engel = { since: d, until: d + r.int(30, 45), why: "fortgeschickt" }; // sent away by the Dorfrat: he comes back later
      if (aw) this.kraft = clamp(this.kraft + 0.06);
      return;
    }
    const dark = this.darkness();
    const before = this.kraft;
    this.kraft = clamp(this.kraft + (dark < 0.2 ? 0.03 : dark < 0.32 ? 0.008 : -0.1 * (dark - 0.32) / 0.68 - 0.008));
    if (before >= 0.3 && this.kraft < 0.3 && d - (this.counters["lastMuede"] ?? -99) >= 30) {
      this.counters["lastMuede"] = d;
      s.addChron("misc", `${e.info.name}, der stille Pilger, wirkt seit Tagen grau und erschöpft. Lange sitzt er allein am Brunnen; wer ihn grüßt, bekommt nur ein müdes Lächeln.`, [e.info.id], 4);
      this.cnt("raffael_erschoepft");
      this.note(`Raffael erschöpft (Dunkelheit ${dark.toFixed(2)})`);
    }
    if (this.kraft < 0.1 && r.chance(0.4)) {
      this.leave("engel", r.int(6, 12), "erschöpft", `${e.info.name}, der stille Pilger, schnürt sein Bündel und geht hinauf in die Berge. „Ich komme wieder“, sagt er zu niemandem Bestimmten.`);
    }
  }
  private dailyBartimaeus(d: number, b?: Agent) {
    const s = this.s, r = this.r;
    const aw = this.away.daemon;
    if (!b) {
      if (aw && d >= aw.until) this.comeBack("daemon");
      else if (!aw && this.st("daemon")?.id) this.away.daemon = { since: d, until: d + r.int(30, 45), why: "fortgeschickt" };
      return;
    }
    const ad = this.adults(16);
    const fear = ad.filter((x) => (this.dread[x.info.id] ?? 0) > 0.5).length / Math.max(1, ad.length);
    const arrived = Math.max(this.st("daemon")?.arrived ?? d, this.counters["daemonBack"] ?? -99);
    if (fear > 0.35 && d - arrived > 25) {
      this.leave("daemon", r.int(12, 25), "zu viel Misstrauen", `${b.info.name}, der Wanderhändler, packt seinen Wagen. Zu viele Türen bleiben zu, zu viele Leute bekreuzigen sich, wenn er vorbeigeht. „Man sieht sich“, ruft er vom Kutschbock.`);
      return;
    }
    if (d - arrived > 40 && d - (this.counters["lastDaemonTrip"] ?? arrived) > 60 && r.chance(0.02)) {
      this.counters["lastDaemonTrip"] = d;
      this.leave("daemon", r.int(8, 18), "Handelsreise", `${b.info.name}, der Wanderhändler, fährt für eine Weile zu den Märkten im Tal. Ein paar Leute winken ihm nach, ein paar atmen auf.`);
    }
  }

  // ================================================================== Einfälle (options + act, called by figures.ts)
  options(k: string, _a: Agent): Record<string, { desc: string; w: number }> {
    const s = this.s, h = s.hour();
    const o: Record<string, { desc: string; w: number }> = {};
    if (k === "engel") {
      const kr = 0.3 + 0.7 * this.kraft;
      const patients = this.patients();
      if (patients.length) o.heilen = { desc: "Einen Kranken, Verletzten oder Gebrechlichen besuchen und pflegen", w: (patients.some((p) => s.drama.injured[p.info.id] || s.plagueUntil > s.T) ? 1.6 : 0.5) * kr };
      if (this.mourners().length) o.troesten = { desc: "Einen Trauernden oder Verbitterten trösten", w: 1.2 * kr };
      if (s.drama.secrets.length) o.gewissen = { desc: "Einem, der heimlich etwas gestohlen hat, ins Gewissen reden", w: 1.3 * kr };
      else if (this.numb().length) o.gewissen = { desc: "Einem abgestumpften Menschen ins Gewissen reden", w: 0.6 * kr };
      if (this.feudPairs(1).length) o.versoehnen = { desc: "Zwischen zwei Verfeindeten vermitteln", w: (this.feudPairs(2).length ? 1.2 : 0.5) * kr };
      if (this.shadowed().length) o.gegenlicht = { desc: "Jemandem nachgehen, der auf das süße Gerede des Händlers hereinfällt", w: 0.7 * kr };
      if (this.hungry().length) o.helfen = { desc: "Einer hungrigen, armen Familie still Brot vor die Tür legen", w: 0.6 * kr };
      o.beten = { desc: "Allein in der Kirche für das Dorf beten und Kraft sammeln", w: 0.35 + (1 - this.kraft) * 1.2 };
    } else {
      const stable = !this.unstable();
      if (this.poorWithRich().length) o.neid = { desc: "Einem Armen beiläufig erzählen, wie viel der reiche Nachbar in der Truhe hat (Neid säen)", w: 1.1 };
      if (stable && this.day() - (this.counters["lastTheftIdea"] ?? -99) >= 9 && this.thiefCands().length) o.diebstahl = { desc: "Einem Armen einflüstern, dass beim Nachbarn das Geld nur so herumliegt (zum Diebstahl verleiten)", w: 0.6 };
      if (stable && this.day() - (this.counters["lastCheatIdea"] ?? -99) >= 10 && this.cheatCands().length) o.betrug = { desc: "Einen Händler, Bäcker oder Müller überreden, beim Wiegen ein wenig zu schummeln", w: 0.6 };
      if (this.richProud().length) o.stolz = { desc: "Einem Reichen schmeicheln, bis er auf die Armen herabsieht (Stolz)", w: 0.6 };
      if (this.day() - (this.counters["lastJealousIdea"] ?? -99) >= 12 && this.jealousCands().length) o.eifersucht = { desc: "Einem Verheirateten zuraunen, sein Ehepartner lache auffällig oft mit einem anderen (Eifersucht)", w: 0.55 };
      o.tratsch = { desc: "Ein boshaftes Gerücht über einen angesehenen Nachbarn streuen", w: 0.75 };
      if (stable && this.day() - (this.counters["lastFeudIdea"] ?? -99) >= 7 && this.feudPairs(1, true).length) o.fehde = { desc: "Einen alten Groll zwischen zwei Verfeindeten neu anfachen", w: 0.8 };
      if (this.charmBuyers().length) o.gluecksbringer = { desc: "Ängstlichen und Abergläubischen Glückstaler verkaufen", w: 0.9 };
      if (h >= 16) o.geschichten = { desc: "Im Gasthaus Geschichten von reichen Städten erzählen, in denen sich der Kluge nimmt, was er will", w: 0.6 };
    }
    for (const key of Object.keys(o)) if (o[key]!.w <= 0) delete o[key];
    return o;
  }

  act(k: string, a: Agent, key: string) {
    this.cnt(`einfall_${k}_${key}`);
    if (k === "engel") {
      if (key !== "beten") this.kraft = clamp(this.kraft - 0.02); // every deed costs him a little
      if (this.kraft < 0.2 && key !== "beten" && this.r.chance(0.5)) key = "beten"; // too tired
      switch (key) {
        case "heilen": return this.heilen(a);
        case "troesten": return this.troesten(a);
        case "gewissen": return this.gewissen(a);
        case "versoehnen": return this.versoehnen(a);
        case "gegenlicht": return this.gegenlicht(a);
        case "helfen": return this.helfen(a);
        default: return this.beten(a);
      }
    }
    switch (key) {
      case "neid": return this.neid(a);
      case "diebstahl": return this.diebstahl(a);
      case "betrug": return this.betrug(a);
      case "stolz": return this.stolz(a);
      case "eifersucht": return this.eifersucht(a);
      case "fehde": return this.fehde(a);
      case "gluecksbringer": return this.gluecksbringer(a);
      case "geschichten": { const tav = this.s.buildings.find((b) => b.kind === "tavern"); if (tav) { const { inside } = this.s.taskHelpers(a); this.s.assign(a, inside(tav, "talking", this.r.range(80, 140), "schlendert zum Gasthaus", "erzählt Geschichten von reichen Städten", { kind: "seelen", onDone: (x) => this.tavernTales(x, tav.id, true) })); } return; }
      default: return this.tratsch(a);
    }
  }

  /** the figure walks to the person (or into the building where the person is), then `then` runs */
  private visit(f: Agent, x: Agent, intentWalk: string, intentDo: string, minutes: number, then: (f: Agent) => void) {
    const s = this.s;
    const { inside, outside } = s.taskHelpers(f);
    const b = x.inside ? s.bById.get(x.inside) : undefined;
    const done = (ff: Agent) => { if (ff.alive && x.alive) { try { then(ff); } catch (e) { console.error("[seelen]", e); } } };
    if (b) s.assign(f, inside(b, "talking", minutes, intentWalk, intentDo, { kind: "seelen", onDone: done }));
    else s.assign(f, outside(s.neighbourTiles({ x: Math.floor(x.x), y: Math.floor(x.y) }, 1), "talking", minutes, intentWalk, intentDo, { kind: "seelen", onDone: done }));
  }
  private pickTarget(k: SeelenKind, list: Agent[], w: (x: Agent) => number, days = 6) {
    const c = list.filter((x) => this.cooled(k, x, days) && x.alive);
    if (!c.length) return undefined;
    return this.r.weighted(c, (x) => Math.max(0.01, w(x)));
  }

  // ---------------------------------------------------------------- candidate lists
  private patients() {
    const s = this.s;
    return this.souls(0).filter((x) => s.drama.injured[x.info.id] || (s.plagueUntil > s.T && (s.age(x) > 55 || s.age(x) < 8)) || (s.age(x) >= 65 && (x.needs.energy < 0.45 || x.mood < -0.2)));
  }
  private mourners() { return this.souls(8).filter((x) => x.mournUntil > this.s.T || (x.life?.bitter ?? 0) > 0.3 || x.mood < -0.5); }
  private numb() { return this.souls(14).filter((x) => x.numbness > 0.2 || (this.drift[x.info.id] ?? 0) < -0.05); }
  private shadowed() { return this.souls(12).filter((x) => (this.inf[x.info.id]?.[1] ?? 0) > 0.2); }
  private hungry() { return this.souls(0).filter((x) => x.needs.hunger > 0.6 && x.coins < 6); }
  private feudPairs(minSt: number, kindle = false) {
    const s = this.s, out: { a: Agent; b: Agent; st: number; g: number; why?: string }[] = [];
    for (const [key, f] of Object.entries(s.drama.feuds)) {
      if (f.st < minSt || f.court) continue;
      if (kindle && (f.st > 2 || f.g > 0.55)) continue; // never push a feud towards fists and court
      const [ia, ib] = key.split("+");
      const a = ia ? s.agents.get(ia) : undefined, b = ib ? s.agents.get(ib) : undefined;
      if (a?.alive && b?.alive && !this.isFig(a) && !this.isFig(b)) out.push({ a, b, st: f.st, g: f.g, why: f.why });
    }
    return out;
  }
  private median() { const c = this.adults(18).map((x) => x.coins).sort((p, q) => p - q); return c[Math.floor(c.length / 2)] ?? 20; }
  private poorWithRich() { const m = this.median(); return this.adults(16).filter((x) => x.coins < m * 0.6 && !this.pious(x)); }
  private thiefCands() { return this.adults(15).filter((x) => x.coins < 12 && !this.pious(x) && x.info.job !== "priest" && !this.s.drama.injured[x.info.id]); }
  private cheatCands() { return this.adults(18).filter((x) => ["merchant", "baker", "miller", "innkeeper"].includes(x.info.job) && !this.pious(x) && !this.cheats.some((c) => c.id === x.info.id)); }
  private richProud() { const m = this.median(); return this.adults(20).filter((x) => x.coins > m * 2 && !this.pious(x)); }
  private jealousCands() { return this.adults(18).filter((x) => x.spouse && this.s.agents.get(x.spouse)?.alive && !this.pious(x)); }
  private charmBuyers() { const k = this.s.know; return this.adults(14).filter((x) => !this.pious(x) && (this.dread[x.info.id] ?? 0) < 0.5 && x.coins >= 4 && !x.ideas[CHARM.id] && (x.info.temperament.anxiety > 0.5 || k.haltung(x) === "hueter" || x.mood < -0.1)); }

  // ================================================================== Raffael
  private heilen(e: Agent) {
    const s = this.s;
    const x = this.pickTarget("engel", this.patients(), (p) => (s.drama.injured[p.info.id] ? 3 : 1) + (s.plagueUntil > s.T ? 1 : 0), 4);
    if (!x) return this.beten(e);
    this.touch("engel", x);
    this.visit(e, x, `geht mit einem Krug Wasser zu ${this.first(x)}`, `sitzt bei ${this.first(x)} und hält ${this.ihm(x)} die Hand`, this.r.range(40, 70), () => {
      this.light(x, 0.15); this.rumour(this.holy, x, 0.25);
      x.needs.faith = clamp(x.needs.faith - 0.15); x.mood = Math.min(1, x.mood + 0.15);
      s.setEmotion(x, "calm", 0.5);
      this.say(e, this.r.pick(["Schlaf jetzt. Morgen ist ein anderer Tag.", "Hab keine Angst. Ich bleibe noch ein wenig.", "Trink. Das Wasser ist gut."]), x);
      s.remember(x, `Der stille Pilger ${e.info.name} saß bei mir und hielt mir die Hand.`);
      if (this.r.chance(0.55 + 0.4 * this.kraft)) {
        // the healing shows "overnight"
        this.heals[x.info.id] = (this.day() + 1) * DAY + 6 * 60;
        this.kraft = clamp(this.kraft - 0.03);
      }
      this.cnt("besuche_krank");
    });
  }
  private healDone(id: string) {
    const s = this.s, x = s.agents.get(id), e = this.fig("engel");
    if (!x?.alive) return;
    const injured = !!s.drama.injured[id];
    delete s.drama.injured[id];
    x.needs.energy = Math.max(x.needs.energy, 0.85); x.mood = Math.min(1, x.mood + 0.2);
    this.blessed[id] = s.T + 20 * DAY;
    s.life.addJoy(x, 0.04);
    s.setEmotion(x, "joy", 0.6);
    this.cnt("heilungen");
    const who = e ? "der stille Pilger" : "der Pilger";
    const what = injured ? "ist über Nacht genesen" : s.plagueUntil > s.T ? "ist über Nacht vom Fieber genesen" : "steht am Morgen auf, als wäre sie Jahre jünger".replace("sie", x.info.sex === "f" ? "sie" : "er");
    const told = this.story(`engel_heil:${id}`, 6, "misc", `Seltsam: ${x.info.name} ${what}, nachdem ${who} bei ${this.ihm(x)} war.`, [id, ...(e ? [e.info.id] : [])], 6);
    this.deed("r", `${x.info.name} ist genesen`);
    this.note(`Heilung ${x.info.name}${injured ? " (verletzt)" : ""}`);
    // the household and neighbours start to wonder
    for (const w of s.living()) if (w !== x && !this.isFig(w) && (w.info.homeId === x.info.homeId || (told && this.dist(w, x) < 8))) this.rumour(this.holy, w, 0.12);
  }
  private troesten(e: Agent) {
    const s = this.s;
    const x = this.pickTarget("engel", this.mourners(), (p) => (p.mournUntil > s.T ? 2 : 1) + Math.max(0, -p.mood));
    if (!x) return this.beten(e);
    this.touch("engel", x);
    this.visit(e, x, `geht zu ${this.first(x)}`, `sitzt schweigend neben ${this.first(x)}`, this.r.range(40, 70), () => {
      this.ask(x, e, `Der stille Pilger ${e.info.name} setzt sich zu ${x.info.name}, ${x.mournUntil > s.T ? `der um ${s.firstById(x.mournFor)} trauert` : "dem es schlecht geht"}, und hört einfach zu.`,
        `Lässt ${x.info.name} sich von dem Pilger trösten?`, "lässt sich trösten", "will allein sein", this.listenP(x, e) * 0.5 + 0.45, (yes) => {
          if (!yes) { this.say(x, "Lass mich. Bitte.", e); this.cnt("trost_abgelehnt"); return; }
          if (x.mournUntil > s.T) x.mournUntil = s.T + (x.mournUntil - s.T) * 0.5;
          if (x.life) x.life.bitter = Math.max(0, (x.life.bitter ?? 0) - 0.15);
          x.mood = Math.min(1, x.mood + 0.25); x.needs.faith = clamp(x.needs.faith - 0.15);
          s.life.addJoy(x, 0.03); s.setEmotion(x, "calm", 0.6);
          this.light(x, 0.15); this.rumour(this.holy, x, 0.2); this.addRel(x, e, 0.08);
          this.say(e, this.r.pick(["Was du liebst, geht nicht verloren.", "Weine ruhig. Ich bin da.", "Die Trauer ist der Preis der Liebe. Er ist nicht zu hoch."]), x);
          s.remember(x, `Der Pilger ${e.info.name} hat bei mir gesessen. Seitdem ist es leichter.`);
          this.story(`engel_trost:${x.info.id}`, 12, "misc", `${e.info.name}, der stille Pilger, sitzt lange bei ${x.info.name}${x.mournFor ? `, ${x.info.sex === "f" ? "die" : "der"} um ${s.firstById(x.mournFor)} trauert` : ""}. Er sagt kaum etwas – doch danach wirkt ${x.info.sex === "f" ? "sie" : "er"} leichter.`, [e.info.id, x.info.id]);
          this.deed("r", `${x.info.name} hat sich trösten lassen`);
          this.cnt("troestungen");
        });
    });
  }
  private gewissen(e: Agent) {
    const s = this.s, dr = s.drama;
    const secret = this.r.chance(0.8) ? dr.secrets.filter((sc) => s.agents.get(sc.thief)?.alive && s.agents.get(sc.victim)?.alive && this.cooled("engel", s.agents.get(sc.thief)!, 6))[0] : undefined;
    const x = secret ? s.agents.get(secret.thief)! : this.pickTarget("engel", this.numb(), (p) => p.numbness + Math.max(0, -(this.drift[p.info.id] ?? 0)) * 3);
    if (!x) return this.beten(e);
    this.touch("engel", x);
    this.visit(e, x, `geht zu ${this.first(x)}`, `spricht leise mit ${this.first(x)}`, this.r.range(30, 60), () => {
      this.say(e, this.r.pick(["Du trägst etwas mit dir herum. Es wird nicht leichter.", "Was man zurückgibt, wiegt nichts mehr.", "Niemand zwingt dich. Aber du weißt es."]), x);
      if (secret) {
        const v = s.agents.get(secret.victim);
        if (!v?.alive) return;
        const need = clamp(1 - x.coins / 40) * 0.5;
        this.ask(x, e, `${x.info.name} hat vor einiger Zeit heimlich ${secret.food ? "Vorräte" : `${secret.amount} Taler`} bei ${v.info.name} gestohlen; niemand weiß davon. Der stille Pilger ${e.info.name} spricht mit ${this.ihm(x)}, ohne zu fragen, und sagt nur: „Was man zurückgibt, wiegt nichts mehr.“`,
          `Gesteht ${x.info.name} ${v.info.name} den Diebstahl und gibt zurück, was ${this.er(x)} genommen hat?`, "gesteht und gibt zurück", "schweigt weiter", clamp(this.listenP(x, e) * 0.7), (yes) => {
            if (!yes) {
              x.needs.faith = clamp(x.needs.faith + 0.25); this.conscience(x, 0.02); this.light(x, 0.05);
              this.cnt("gestaendnis_verweigert"); this.deed("r", `${x.info.name} hat (noch) geschwiegen`);
              s.remember(x, "Der Pilger hat mich angesehen, als wüsste er alles. Es lässt mich nicht los.");
              return;
            }
            const i = dr.secrets.indexOf(secret);
            if (i >= 0) dr.secrets.splice(i, 1);
            if (!secret.food) { const back = Math.min(x.coins, secret.amount); x.coins -= back; v.coins += back; }
            dr.addRep(x, -0.04);
            x.needs.faith = 0.05; x.numbness = Math.max(0, x.numbness - 0.15);
            this.addRel(v, x, 0.08); this.addRel(x, e, 0.1);
            s.setEmotion(x, "shame", 0.4); s.setEmotion(v, "calm", 0.4);
            this.conscience(x, 0.04); this.light(x, 0.25); this.rumour(this.holy, x, 0.2);
            this.story(`engel_gestaendnis:${x.info.id}`, 10, "misc", `${x.info.name} bringt ${v.info.name} ${secret.food ? "die Vorräte" : `die ${secret.amount} gestohlenen Taler`} zurück und bittet um Verzeihung. Man sagt, der stille Pilger habe vorher lange mit ${this.ihm(x)} gesprochen.`, [x.info.id, v.info.id, e.info.id]);
            s.remember(x, `Habe ${v.info.name} gestanden und zurückgegeben. Mir ist leichter.`);
            s.remember(v, `${x.info.name} hat mir zurückgebracht, was ${this.er(x)} gestohlen hatte.`);
            this.deed("r", `${x.info.name} hat ${v.info.name} das Gestohlene zurückgebracht`);
            this.cnt("gestaendnisse");
            this.note(`Geständnis ${x.info.name} → ${v.info.name}`);
          }, need);
        return;
      }
      this.ask(x, e, `Der stille Pilger ${e.info.name} spricht mit ${x.info.name} über das, was ${this.er(x)} in letzter Zeit getan hat – ohne Vorwurf, nur mit Fragen.`,
        `Lässt ${x.info.name} die Worte des Pilgers an sich heran?`, "denkt nach", "winkt ab", this.listenP(x, e), (yes) => {
          if (!yes) { this.addRel(x, e, -0.02); this.cnt("gewissen_abgewiesen"); return; }
          x.numbness = Math.max(0, x.numbness - 0.1); this.conscience(x, 0.03);
          x.needs.faith = clamp(x.needs.faith + 0.12); this.light(x, 0.15); this.addRel(x, e, 0.04);
          s.remember(x, `Der Pilger ${e.info.name} hat mich nachdenklich gemacht.`);
          this.story(`engel_gewissen:${x.info.id}`, 20, "misc", `${x.info.name} sitzt nach einem Gespräch mit dem stillen Pilger lange allein vor dem Haus und schaut ins Leere.`, [x.info.id], 3);
          this.deed("r", `${x.info.name} ist nachdenklich geworden`);
          this.cnt("gewissen_geweckt");
        });
    });
  }
  private versoehnen(e: Agent) {
    const s = this.s, dr = s.drama;
    const pairs = this.feudPairs(1).filter((p) => this.cooled("engel", p.a, 8) && this.cooled("engel", p.b, 8));
    if (!pairs.length) return this.beten(e);
    const p = this.r.weighted(pairs, (q) => q.st);
    const [hard, soft] = p.a.info.temperament.stubbornness >= p.b.info.temperament.stubbornness ? [p.a, p.b] : [p.b, p.a];
    this.touch("engel", hard); this.touch("engel", soft);
    this.visit(e, hard, `geht zu ${this.first(hard)}`, `redet ${this.first(hard)} gut zu`, this.r.range(40, 70), () => {
      const key = s.pair(p.a, p.b), f = dr.feuds[key];
      if (!f) return;
      const t = hard.info.temperament;
      const ruleP = sig(2.2 * (hard.info.conscience + 0.4 * t.sociability - t.stubbornness - f.g + 0.55 + 0.2 * this.kraft + (this.holy[hard.info.id] ?? 0) * 0.5));
      this.say(e, this.r.pick([`Du und ${this.first(soft)} – ihr tragt beide schwer daran.`, "Groll ist ein Stein, den man selbst schleppt.", "Einer muss zuerst die Hand reichen. Warum nicht du?"]), hard);
      this.ask(hard, e, `${hard.info.name} liegt mit ${soft.info.name} in ${f.st >= 2 ? "Fehde" : "Streit"}${f.why ?? ""}. Der stille Pilger ${e.info.name} sitzt bei ${this.ihm(hard)} und sagt: „Groll ist ein Stein, den man selbst schleppt.“`,
        `Ist ${hard.info.name} bereit, sich mit ${soft.info.name} zu versöhnen?`, "reicht die Hand", "bleibt unversöhnlich", ruleP, (yes) => {
          if (!dr.feuds[key] || !p.a.alive || !p.b.alive) return;
          if (!yes) {
            f.g = Math.max(0, f.g - 0.05);
            this.cnt("versoehnung_abgelehnt");
            this.story(`engel_unversoehnlich:${key}`, 30, "conflict", `Der stille Pilger versucht zwischen ${hard.info.name} und ${soft.info.name} zu vermitteln – ${hard.info.name} schüttelt nur den Kopf.`, [e.info.id, hard.info.id, soft.info.id], 2);
            return;
          }
          const wasFeud = f.st >= 2;
          dr["reconcile"](p.a, p.b, "Nach einem langen Gespräch mit dem stillen Pilger", e);
          if (!wasFeud) { this.story(`engel_vers:${key}`, 20, "misc", `${hard.info.name} und ${soft.info.name} legen ihren Streit bei – der stille Pilger hatte mit beiden gesprochen.`, [hard.info.id, soft.info.id, e.info.id]); }
          for (const x of [p.a, p.b]) { this.light(x, 0.2); this.conscience(x, 0.02); this.rumour(this.holy, x, 0.15); }
          this.deed("r", `${hard.info.name} und ${soft.info.name} haben sich versöhnt`);
          this.cnt("versoehnungen");
          this.note(`Versöhnung ${hard.info.name} + ${soft.info.name} (St. ${f.st})`);
        });
    });
  }
  private gegenlicht(e: Agent) {
    const x = this.pickTarget("engel", this.shadowed(), (p) => this.inf[p.info.id]?.[1] ?? 0);
    if (!x) return this.beten(e);
    this.touch("engel", x);
    const d = this.fig("daemon");
    this.visit(e, x, `geht ${this.first(x)} nach`, `geht ein Stück Weg mit ${this.first(x)}`, this.r.range(30, 60), () => {
      this.say(e, this.r.pick(["Nicht alles, was glänzt, wärmt.", "Wer dir schmeichelt, will etwas von dir.", "Was du hast, reicht. Wirklich."]), x);
      this.ask(x, e, `Der stille Pilger ${e.info.name} geht ein Stück mit ${x.info.name}. In letzter Zeit hat ${x.info.name} viel auf ${d ? `den Händler ${d.info.name}` : "den fremden Händler"} gehört. Der Pilger sagt nur: „Wer dir schmeichelt, will etwas von dir.“`,
        `Nimmt sich ${x.info.name} die Worte des Pilgers zu Herzen?`, "denkt darüber nach", "lacht darüber", this.listenP(x, e), (yes) => {
          if (!yes) { this.cnt("gegenlicht_nein"); return; }
          const v = this.I(x); v[1] *= 0.6; this.light(x, 0.15); this.conscience(x, 0.025);
          if (d) this.addRel(x, d, -0.05);
          if (x.life) x.life.envy = Math.max(0, (x.life.envy ?? 0) - 0.15);
          this.deed("r", `${x.info.name} hat dem Händler nicht mehr geglaubt`);
          this.cnt("gegenlicht");
        });
    });
  }
  private helfen(e: Agent) {
    const s = this.s;
    const x = this.pickTarget("engel", this.hungry(), (p) => p.needs.hunger, 4);
    if (!x) return this.beten(e);
    this.touch("engel", x);
    const hb = s.bById.get(x.info.homeId);
    const { outside } = s.taskHelpers(e);
    s.assign(e, outside(hb ? s.neighbourTiles(hb.door, 1) : s.tiles.plaza, "idle", 15, `trägt ein Brot zu ${hb?.name ?? "einem Haus"}`, "legt still ein Brot vor die Tür", { kind: "seelen", carryWalk: "bread", onDone: () => {
      for (const y of s.living()) if (y.info.homeId === x.info.homeId) y.needs.hunger = Math.max(0, y.needs.hunger - 0.35);
      this.rumour(this.holy, x, 0.12); this.light(x, 0.08);
      this.story(`engel_brot:${x.info.homeId}`, 20, "misc", `Vor der Tür ${hb ? `von ${hb.name}` : `von ${x.info.name}`} liegt am Morgen ein Laib Brot. Niemand weiß, woher er kommt – nur der Pilger lächelt.`, [x.info.id], 0);
      this.cnt("brot");
    } }));
  }
  private beten(e: Agent) {
    const s = this.s, church = s.buildings.find((b) => b.kind === "church");
    if (!church) return;
    const { inside } = s.taskHelpers(e);
    s.assign(e, inside(church, "praying", this.r.range(60, 100), "geht zur Kirche", "betet lange und still für das Dorf", { kind: "seelen", onDone: () => { this.kraft = clamp(this.kraft + 0.06 * (1 - this.darkness())); this.cnt("gebete"); } }));
  }

  // ================================================================== Bartimäus
  private tempt(d: Agent, x: Agent, lage: string, instr: string, yes: string, no: string, need: number, onFall: () => void, onResist?: () => void, boost = 0) {
    this.touch("daemon", x);
    if (this.pious(x)) {
      this.rumour(this.dread, x, 0.15); this.addRel(x, d, -0.08);
      this.say(x, this.r.pick(["Geh mir aus dem Weg mit deinem Gerede.", "Davon will ich nichts hören.", "Gott sieht alles, Händler."]), d);
      this.cnt("widerstanden"); this.cnt("fromm_widerstanden");
      this.deed("r", `${x.info.name} hat dem Händler die Tür gewiesen`);
      onResist?.();
      return;
    }
    this.ask(x, d, lage, instr, yes, no, clamp(this.resistP(x, d) - boost, 0.05, 0.98), (resist) => {
      if (resist) {
        this.cnt("widerstanden"); this.light(x, 0.04); this.conscience(x, 0.005);
        if (this.r.chance(0.25)) this.rumour(this.dread, x, 0.08);
        onResist?.();
        return;
      }
      this.cnt("erlegen");
      this.shadow(x, 0.15); this.conscience(x, -0.035); x.numbness = clamp(x.numbness + 0.03);
      onFall();
    }, need);
  }
  private neid(d: Agent) {
    const s = this.s;
    const x = this.pickTarget("daemon", this.poorWithRich(), (p) => 1 + (1 - p.info.conscience));
    if (!x) return this.tratsch(d);
    const rich = s.living().filter((y) => y !== x && !this.isFig(y) && s.age(y) >= 18 && y.coins > x.coins * 3 + 20 && y.info.homeId !== x.info.homeId)
      .sort((p, q) => (Math.hypot(p.x - x.x, p.y - x.y) - p.coins * 0.05) - (Math.hypot(q.x - x.x, q.y - x.y) - q.coins * 0.05))[0];
    if (!rich) return this.tratsch(d);
    this.visit(d, x, `schlendert zu ${this.first(x)}`, `plaudert vertraulich mit ${this.first(x)}`, this.r.range(25, 45), () => {
      this.say(d, this.r.pick([`Hast du gesehen, was ${this.first(rich)} in der Truhe hat? Und du schuftest dich krumm.`, `Komisch, nicht? ${this.first(rich)} arbeitet halb so viel wie du.`, `Man erzählt, ${this.first(rich)} lacht über Leute wie dich.`]), x);
      this.tempt(d, x, `Der charmante Wanderhändler ${d.info.name} erzählt ${x.info.name} (${Math.round(x.coins)} Taler) beiläufig, wie reich ${rich.info.name} (${Math.round(rich.coins)} Taler) ist, und dass das doch ungerecht sei.`,
        `Bleibt ${x.info.name} gelassen und lässt sich nicht zum Neid auf ${rich.info.name} anstacheln?`, "bleibt gelassen", "wird neidisch", 0.2, () => {
          const l = s.life.ensure(x); l.envy = clamp((l.envy ?? 0) + 0.25); l.envyOf = rich.info.id;
          this.addRel(x, rich, -0.12);
          if (this.r.chance(0.35)) s.drama.onDispute(x, rich, 0.35, " aus Neid");
          s.remember(x, `${rich.info.name} hat so viel und ich so wenig. Der Händler hat recht.`);
          this.story(`daemon_neid:${x.info.id}`, 14, "conflict", `Der Wanderhändler ${d.info.name} erzählt ${x.info.name} beiläufig, wie viele Taler ${rich.info.name} in der Truhe hat. ${x.info.name} geht mit finsterem Blick nach Hause.`, [x.info.id, rich.info.id, d.info.id], 0);
          this.deed("b", `${x.info.name} beneidet ${rich.info.name}`);
          this.cnt("neid");
        });
    });
  }
  private diebstahl(d: Agent) {
    const s = this.s;
    const x = this.pickTarget("daemon", this.thiefCands(), (p) => (1.2 - p.info.conscience) * (1 + p.numbness), 15);
    if (!x) return this.neid(d);
    this.counters["lastTheftIdea"] = this.day();
    this.visit(d, x, `schlendert zu ${this.first(x)}`, `flüstert ${this.first(x)} etwas zu`, this.r.range(20, 40), () => {
      this.say(d, this.r.pick(["Bei manchen liegt das Geld einfach herum. Wer würde es merken?", "Nimm dir, was dir zusteht. Die anderen tun es auch.", "Nachts schlafen alle. Nur so ein Gedanke."]), x);
      const need = clamp(1 - x.coins / 40) * 0.8 + x.needs.hunger * 0.5;
      this.tempt(d, x, `${x.info.name} ist arm (${Math.round(x.coins)} Taler). Der freundliche Händler ${d.info.name} flüstert: „Bei manchen liegt das Geld einfach herum. Wer würde es merken?“`,
        `Weist ${x.info.name} den Gedanken an Diebstahl von sich?`, "weist ihn von sich", "denkt ernsthaft darüber nach", need, () => {
          // the theft itself is decided again tonight by drama.ts (its own conscience check)
          const at = this.day() * DAY + this.r.range(21, 23) * 60;
          s.drama["timer"]({ at: at > s.T ? at : at + DAY, kind: "theft", a: x.info.id, n: 1 });
          this.rumour(this.dread, x, 0.1);
          this.story(`daemon_dieb:${x.info.id}`, 20, "conflict", `Abends sieht man den Wanderhändler ${d.info.name} lange mit ${x.info.name} flüstern. Worüber, weiß niemand.`, [d.info.id, x.info.id], 0);
          this.deed("b", `${x.info.name} denkt ans Stehlen`);
          this.cnt("diebstahl_angestiftet");
          this.note(`Diebstahl angestiftet: ${x.info.name}`);
        });
    });
  }
  private betrug(d: Agent) {
    const s = this.s;
    const x = this.pickTarget("daemon", this.cheatCands(), (p) => 1.2 - p.info.conscience, 45);
    if (!x) return this.neid(d);
    this.counters["lastCheatIdea"] = this.day();
    this.visit(d, x, `geht zu ${this.first(x)}`, `zeigt ${this.first(x)} einen Trick mit der Waage`, this.r.range(25, 45), () => {
      this.say(d, "Ein Daumen auf der Waagschale – das merkt kein Mensch. Ich zeig's dir.", x);
      this.tempt(d, x, `Der Wanderhändler ${d.info.name} zeigt ${x.info.name} (${x.info.job === "baker" ? "Bäcker" : x.info.job === "miller" ? "Müller" : x.info.job === "innkeeper" ? "Wirt" : "Händler"}), wie man mit dem Daumen auf der Waagschale jeden Tag ein paar Taler mehr verdient. „Das merkt kein Mensch.“`,
        `Bleibt ${x.info.name} ehrlich und schummelt nicht beim Wiegen?`, "bleibt ehrlich", "schummelt", 0.25, () => {
          this.cheats.push({ id: x.info.id, until: this.day() + this.r.int(5, 9) });
          this.deed("b", `${x.info.name} schummelt beim Wiegen`);
          this.cnt("betrug_begonnen");
          this.note(`Betrug: ${x.info.name}`);
        }, undefined, 0.1);
    });
  }
  private dailyCheats() {
    const s = this.s, r = this.r;
    for (const c of [...this.cheats]) {
      const x = s.agents.get(c.id);
      if (!x?.alive || this.day() > c.until) { this.cheats.splice(this.cheats.indexOf(c), 1); continue; }
      const victims = r.shuffle(this.adults(16).filter((y) => y !== x && y.coins > 5)).slice(0, 3);
      let gain = 0;
      for (const v of victims) { const g = r.int(1, 2); v.coins -= g; gain += g; }
      x.coins += gain; this.cnt("betrug_taler", gain);
      if (r.chance(0.22) && victims.length) {
        const v = victims[0]!;
        this.cheats.splice(this.cheats.indexOf(c), 1);
        x.coins -= Math.min(x.coins, gain * 2); v.coins += gain;
        s.drama.addRep(x, -0.15);
        s.drama.onDispute(v, x, 1.0, " wegen falscher Gewichte");
        s.setEmotion(x, "shame", 0.7); s.setEmotion(v, "anger", 0.7);
        s.remember(x, "Man hat mich beim Schummeln an der Waage erwischt. Hätte ich bloß nicht auf den Händler gehört.");
        this.rumour(this.dread, x, 0.3); this.rumour(this.dread, v, 0.15);
        this.story(`daemon_betrug:${x.info.id}`, 20, "conflict", `Auf dem Markt fliegt es auf: ${x.info.name} hat mit falschem Gewicht gewogen. ${v.info.name} schimpft laut; ${x.info.name} murmelt etwas vom fremden Händler.`, [x.info.id, v.info.id], 8);
        this.cnt("betrug_aufgeflogen");
      }
    }
  }
  private stolz(d: Agent) {
    const s = this.s;
    const x = this.pickTarget("daemon", this.richProud(), (p) => p.coins / 100 + p.info.temperament.stubbornness, 12);
    if (!x) return this.tratsch(d);
    this.visit(d, x, `macht ${this.first(x)} seine Aufwartung`, `schmeichelt ${this.first(x)}`, this.r.range(25, 45), () => {
      this.say(d, this.r.pick(["Ein Mann wie Sie gehört in den Rat der Stadt, nicht in dieses Nest.", "Sie haben es zu etwas gebracht. Die anderen sind nur neidisch.", "Warum sollten Sie teilen? Sie haben es sich verdient."].map((t) => x.info.sex === "f" ? t.replace("Ein Mann wie Sie", "Eine Frau wie Sie") : t)), x);
      this.tempt(d, x, `Der Wanderhändler ${d.info.name} schmeichelt ${x.info.name} (${Math.round(x.coins)} Taler, wohlhabend): Wer so viel erreicht habe, müsse nicht mit Leuten teilen, die es zu nichts bringen.`,
        `Bleibt ${x.info.name} bescheiden und lässt sich nicht zum Hochmut verleiten?`, "bleibt bescheiden", "wird hochmütig", 0, () => {
          x.beliefs.Teilen = clamp((x.beliefs.Teilen ?? 0) - 0.06, -1, 1);
          const poor = this.adults(16).filter((y) => y !== x && y.coins < 10).slice(0, 4);
          for (const y of poor) { this.addRel(x, y, -0.05); this.addRel(y, x, -0.03); }
          s.remember(x, "Ich habe es zu etwas gebracht. Warum sollte ich teilen?");
          this.story(`daemon_stolz:${x.info.id}`, 25, "misc", `${x.info.name} trägt die Nase seit Neuestem sehr hoch und grüßt die Ärmeren kaum noch. Man munkelt, der Wanderhändler habe ${this.ihm(x)} geschmeichelt.`, [x.info.id], 3);
          this.deed("b", `${x.info.name} ist hochmütig geworden`);
          this.cnt("stolz");
        });
    });
  }
  private eifersucht(d: Agent) {
    const s = this.s;
    const x = this.pickTarget("daemon", this.jealousCands(), (p) => 0.5 + p.info.temperament.anxiety + p.info.temperament.stubbornness, 20);
    const sp = x?.spouse ? s.agents.get(x.spouse) : undefined;
    if (!x || !sp?.alive) return this.tratsch(d);
    const rival = s.living().filter((z) => z !== x && z !== sp && !this.isFig(z) && z.info.sex !== sp.info.sex && s.age(z) >= 18 && Math.abs(s.age(z) - s.age(sp)) < 15 && (sp.rel[z.info.id] ?? 0) > 0)
      .sort((p, q) => (sp.rel[q.info.id] ?? 0) - (sp.rel[p.info.id] ?? 0))[0];
    if (!rival) return this.tratsch(d);
    this.counters["lastJealousIdea"] = this.day();
    this.visit(d, x, `schlendert zu ${this.first(x)}`, `raunt ${this.first(x)} etwas zu`, this.r.range(20, 35), () => {
      this.say(d, `Ach, nichts weiter … nur dass ${this.first(sp)} und ${this.first(rival)} am Brunnen so herzlich gelacht haben.`, x);
      this.tempt(d, x, `Der Wanderhändler ${d.info.name} raunt ${x.info.name} zu, ${sp.info.name} (Ehepartner) und ${rival.info.name} hätten am Brunnen auffällig viel miteinander gelacht. Es ist nur Gerede.`,
        `Lacht ${x.info.name} darüber und vertraut ${sp.info.name}?`, "vertraut", "wird eifersüchtig", 0.1, () => {
          s.setEmotion(x, "anger", 0.6);
          this.addRel(x, rival, -0.2); this.addRel(x, sp, -0.06);
          s.drama.onDispute(x, rival, 0.6, " aus Eifersucht");
          s.remember(x, `Man sagt, ${sp.info.name} und ${rival.info.name} … Ich muss das wissen.`);
          this.story(`daemon_eifersucht:${x.info.id}`, 25, "conflict", `Eifersucht: ${x.info.name} stellt ${rival.info.name} zur Rede – angeblich lacht ${this.er(rival)} zu oft mit ${sp.info.name}. Das Gerücht kam, so heißt es, vom Wanderhändler.`, [x.info.id, rival.info.id, sp.info.id], 6);
          this.rumour(this.dread, rival, 0.15); this.rumour(this.dread, sp, 0.1);
          this.deed("b", `${x.info.name} ist eifersüchtig auf ${rival.info.name}`);
          this.cnt("eifersucht");
        }, () => { this.say(x, `${this.first(sp)}? Unsinn. Geh deiner Wege.`, d); });
    });
  }
  private tratsch(d: Agent) {
    const s = this.s, dr = s.drama;
    const x = this.pickTarget("daemon", this.adults(16).filter((y) => y.info.temperament.sociability > 0.4), (p) => p.info.temperament.sociability + (1 - p.info.conscience));
    if (!x) return;
    const victim = this.adults(20).filter((y) => y !== x && y.info.homeId !== x.info.homeId).sort((p, q) => dr.repOf(q) - dr.repOf(p))[this.r.int(0, 4)];
    if (!victim) return;
    this.visit(d, x, `schlendert zu ${this.first(x)}`, `tratscht mit ${this.first(x)}`, this.r.range(20, 35), () => {
      this.say(d, `Über ${this.first(victim)} hört man ja Sachen … aber ich sage nichts.`, x);
      this.tempt(d, x, `Der Wanderhändler ${d.info.name} deutet an, ${victim.info.name} sei gar nicht so ehrbar, wie alle glauben. Beweise hat er keine.`,
        `Gibt ${x.info.name} nichts auf das Gerede über ${victim.info.name}?`, "gibt nichts darauf", "glaubt es und erzählt es weiter", 0, () => {
          this.addRel(x, victim, -0.1); dr.addRep(victim, -0.03);
          for (const f of s.friendsOf(x, 2)) if (!this.isFig(f) && f !== victim) { this.addRel(f, victim, -0.05); this.shadow(f, 0.03); }
          this.story(`daemon_tratsch:${victim.info.id}`, 20, "misc", `Im Dorf geht ein hässliches Gerede über ${victim.info.name} um. ${x.info.name} hat es weitererzählt – woher es kam, weiß keiner so genau.`, [victim.info.id, x.info.id], 4);
          this.deed("b", `über ${victim.info.name} wird getratscht`);
          this.cnt("tratsch");
        });
    });
  }
  private fehde(d: Agent) {
    const s = this.s;
    const pairs = this.feudPairs(1, true).filter((p) => this.cooled("daemon", p.a, 10));
    if (!pairs.length) return this.tratsch(d);
    this.counters["lastFeudIdea"] = this.day();
    const p = this.r.pick(pairs);
    const x = p.a.info.temperament.stubbornness >= p.b.info.temperament.stubbornness ? p.a : p.b, y = x === p.a ? p.b : p.a;
    this.visit(d, x, `schlendert zu ${this.first(x)}`, `redet ${this.first(x)} nach dem Mund`, this.r.range(20, 40), () => {
      this.say(d, `${this.first(y)} lacht hinter deinem Rücken über dich. Lässt du dir das gefallen?`, x);
      this.tempt(d, x, `${x.info.name} hat Streit mit ${y.info.name}${p.why ?? ""}. Der Wanderhändler ${d.info.name} sagt: „${this.first(y)} lacht hinter deinem Rücken über dich.“`,
        `Lässt ${x.info.name} sich nicht weiter gegen ${y.info.name} aufhetzen?`, "lässt es gut sein", "ist wieder wütend", 0.15, () => {
          s.drama.onDispute(x, y, 0.6, p.why ?? " – angestachelt vom Gerede des Händlers");
          s.setEmotion(x, "anger", 0.5);
          this.story(`daemon_fehde:${s.pair(x, y)}`, 20, "conflict", `Der alte Groll zwischen ${x.info.name} und ${y.info.name} flammt wieder auf. Kurz vorher hatte der Wanderhändler mit ${x.info.name} geplaudert.`, [x.info.id, y.info.id], 0);
          this.deed("b", `der Groll zwischen ${x.info.name} und ${y.info.name} brennt wieder`);
          this.cnt("fehde_geschuert");
        });
    });
  }
  private gluecksbringer(d: Agent) {
    const s = this.s;
    const buyers = this.charmBuyers().filter((x) => this.cooled("daemon", x, 6));
    if (!buyers.length) return this.tratsch(d);
    const { outside } = s.taskHelpers(d);
    s.assign(d, outside(s.tiles.plaza, "trading", this.r.range(50, 90), "zieht mit seinem Bauchladen zum Dorfplatz", "verkauft Glückstaler „gegen jedes Unglück“", { kind: "seelen", onDone: (dd) => {
      this.registerCharm();
      const sold: Agent[] = [];
      for (const x of this.r.shuffle(buyers).slice(0, 3)) {
        if (!x.alive || !this.r.chance(0.6)) continue;
        this.touch("daemon", x);
        const price = this.r.int(2, 4);
        x.coins -= price; dd.coins += price;
        x.ideas[CHARM.id] = { conf: 0.55, tests: 0, successes: 0, heard: 1, from: dd.info.id, since: s.T };
        x.needs.faith = clamp(x.needs.faith - 0.08);
        this.shadow(x, 0.05); this.addRel(x, dd, 0.04);
        sold.push(x);
      }
      if (!sold.length) return;
      this.cnt("glueckstaler", sold.length);
      this.story("daemon_glueck", 15, "misc", `Der Wanderhändler ${dd.info.name} verkauft auf dem Dorfplatz Glückstaler „gegen jedes Unglück“. ${sold.length === 1 ? `${sold[0]!.info.name} kauft einen.` : `${sold.map((x) => x.info.name).join(" und ")} kaufen einen.`}`, [dd.info.id, ...sold.map((x) => x.info.id)]);
      this.deed("b", sold.length === 1 ? `${sold[0]!.info.name} hat einen Glückstaler gekauft` : `${sold.length} Leute haben Glückstaler gekauft`);
    } }));
  }
  /** an evening of tales in the inn: good mood, a little shadow, a little greed */
  private tavernTales(d: Agent, tavId: string, big = false) {
    const s = this.s;
    const guests = s.living().filter((x) => x.inside === tavId && x !== d && !this.isFig(x) && s.age(x) >= 14);
    for (const x of guests) {
      s.life.addJoy(x, 0.02); this.addRel(x, d, 0.025);
      if (this.pious(x)) { this.rumour(this.dread, x, 0.05); continue; }
      this.shadow(x, big ? 0.04 : 0.02);
      x.beliefs.Teilen = clamp((x.beliefs.Teilen ?? 0) - 0.005, -1, 1);
    }
    if (guests.length >= 3) {
      const tale = this.r.pick([
        "von Kaufleuten in fernen Städten, die mit einem klugen Handel reich wurden – und von Narren, die immer nur teilten",
        "von einem Müllerssohn, der seinem Bruder das Erbe abluchste und heute in einem Haus mit Glasfenstern wohnt",
        "von einer Stadt am Meer, in der niemand Abgaben zahlt, weil jeder klug genug ist, sie zu umgehen",
        "von einem Grafen, der seine Bauern auslachte – und von einem Bauern, der eines Tages zurücklachte",
      ]);
      this.story("daemon_gasthaus", 14, "misc", `Im Gasthaus hängen alle an den Lippen des Wanderhändlers ${d.info.name}: Er erzählt ${tale}.`, [d.info.id], 6);
      this.cnt("gasthaus_abende");
    }
  }
  /** market: a little trade (coins circulate) */
  private market(d: Agent) {
    const s = this.s, r = this.r;
    const near = s.living().filter((x) => x !== d && !this.isFig(x) && s.age(x) >= 16 && this.dist(x, d) < 10 && x.coins > 8 && (this.dread[x.info.id] ?? 0) < 0.5);
    let n = 0;
    for (const x of near.slice(0, 3)) if (r.chance(0.3)) { const p = r.int(1, 3); x.coins -= p; d.coins += p; s.life.addJoy(x, 0.01); n++; }
    // he spends freely too: a round in the inn, gifts for the children
    if (d.coins > 120) { const give = d.coins - 90; d.coins = 90; s.treasury += Math.round(give * 0.3); for (const x of r.shuffle(this.adults(16)).slice(0, 4)) x.coins += Math.round(give * 0.7 / 4); }
    if (n) this.cnt("verkaeufe", n);
  }

  // ================================================================== rumours, the priest
  private dailyRumours(_d: number, e?: Agent, b?: Agent) {
    const s = this.s, r = this.r;
    const ad = this.adults(16);
    const holyN = ad.filter((x) => (this.holy[x.info.id] ?? 0) > 0.5).length;
    const dreadN = ad.filter((x) => (this.dread[x.info.id] ?? 0) > 0.5).length;
    if (e && holyN >= 6) {
      if (this.story("geruecht_heilig", 45, "misc", `Im Dorf munkelt man: Der stille Pilger ${e.info.name} sei ein Heiliger. ${holyN} Leute schwören, dass es dort, wo er war, besser wird.`, [e.info.id], 0)) this.cnt("geruecht_heilig");
      for (const x of ad) if ((this.holy[x.info.id] ?? 0) > 0.5) this.addRel(x, e, 0.01);
    }
    if (b && dreadN >= 6) {
      if (this.story("geruecht_unglueck", 40, "conflict", `Man tuschelt, der Wanderhändler ${b.info.name} bringe Unglück: Wo er plaudert, gibt es bald Streit. ${dreadN} Leute machen einen Bogen um seinen Wagen.`, [b.info.id], 0)) this.cnt("geruecht_unglueck");
      for (const x of ad) if ((this.dread[x.info.id] ?? 0) > 0.5) this.addRel(x, b, -0.01);
    }
    // the priest notices: he senses something about the peddler and something about the pilgrim
    const pr = s.drama.priest();
    if (!pr) return;
    if (b) this.rumour(this.dread, pr, 0.015 + (b.inside === undefined && this.dist(pr, b) < 10 ? 0.02 : 0));
    if (e) this.rumour(this.holy, pr, 0.01);
    if (b && s.isSunday() && (this.dread[pr.info.id] ?? 0) > 0.5 && r.chance(0.4)) {
      let n = 0;
      for (const x of ad) if ((x.beliefs.Glaube ?? 0) > 0.2 && r.chance(0.5)) { this.rumour(this.dread, x, 0.06); this.shadow(x, -0.05); n++; }
      if (this.story("predigt_haendler", 28, "conflict", `Pfarrer ${pr.info.name} predigt über „die süße Zunge, die Zwietracht sät“. Er nennt keinen Namen – aber ${n} Kirchgänger drehen sich nach dem Wagen des Händlers um.`, [pr.info.id, b.info.id])) this.cnt("predigten");
    }
    if (e && (this.holy[pr.info.id] ?? 0) > 0.5 && !this.counters["pfarrer_pilger"]) {
      this.counters["pfarrer_pilger"] = 1;
      this.addRel(pr, e, 0.15);
      this.story("pfarrer_pilger", 200, "misc", `Pfarrer ${pr.info.name} lädt den stillen Pilger ${e.info.name} ein, in der Kirche zu beten, wann immer er will. „Ich weiß nicht, wer du bist“, sagt er leise, „aber du tust diesem Dorf gut.“`, [pr.info.id, e.info.id]);
    }
  }

  // ================================================================== the secret meeting at the well
  private meetStart() {
    const s = this.s, e = this.fig("engel"), d = this.fig("daemon");
    if (!e || !d) return;
    const well = s.buildings.find((b) => b.kind === "well");
    const tiles = well ? s.neighbourTiles(well.door, 1) : s.tiles.plaza;
    const lines = this.meetLines = this.meetTemplate(e, d);
    for (const [x, other] of [[e, d], [d, e]] as [Agent, Agent][]) {
      if (x.convId !== undefined) s.endConv(x.convId);
      const { outside } = s.taskHelpers(x);
      s.assign(x, outside(tiles, "talking", 55, "geht leise durch das schlafende Dorf zum Brunnen", `spricht leise mit ${other.info.name} am Brunnen`, { kind: "seelen_treffen", noTalk: true, onDone: x === e ? () => this.meetEnd() : undefined }));
    }
    this.cnt("treffen");
    this.note("Treffen am Brunnen");
    // the language model may write the exchange (at most every 10 days, not at high speed)
    const ai = s.ai;
    if (ai?.llm && ai.llm.available && s.speed <= 60 && this.day() - this.lastMeetLLM >= 10) {
      this.lastMeetLLM = this.day();
      const v = this.compute();
      const deedsR = this.deeds.filter((x) => x.side === "r").slice(-3).map((x) => x.text).join("; ") || "nichts Besonderes";
      const deedsB = this.deeds.filter((x) => x.side === "b").slice(-3).map((x) => x.text).join("; ") || "nichts Besonderes";
      const sys = "Du schreibst einen kurzen, nächtlichen Wortwechsel in einem vorindustriellen deutschen Dorf. Reines Hochdeutsch, keine Emojis, keine Regieanweisungen. " +
        "Zwei Wesen in Menschengestalt, deren wahre Natur niemand im Dorf kennt: Raffael, ein Engel, der als stiller Pilger lebt (sanft, ernst, hoffnungsvoll, spricht wenig und in einfachen Bildern), " +
        "und Bartimäus, ein Dämon, der als charmanter Wanderhändler lebt (spöttisch, geistreich, höflich, nie plump böse). Sie sind Rivalen in einer alten Wette um die Seele des Dorfes; sie streiten leise, keiner gibt nach, keiner gewinnt. " +
        "Sie nennen ihre Namen nicht und erklären nichts. Antworte nur mit genau 4 Zeilen im Format „R: …“ und „B: …“, abwechselnd, R beginnt, jede Zeile höchstens 110 Zeichen.";
      const user = `Seelenwaage: ${v.balance >= 0 ? "leicht zum Licht" : "leicht zum Schatten"} (${v.balance.toFixed(2)}). Raffaels Kraft: ${this.kraft < 0.3 ? "erschöpft" : this.kraft < 0.6 ? "müde" : "gut"}.\nZuletzt im Licht: ${deedsR}\nZuletzt im Schatten: ${deedsB}`;
      void ai.llm.chat(sys, user, 260, 20000, 0.85).then((txt) => {
        const ls = txt.split("\n").map((l) => l.trim()).filter((l) => /^[RB]\s*:/.test(l)).map((l) => l.replace(/^R\s*:\s*/, "R: ").replace(/^B\s*:\s*/, "B: ").slice(0, 140));
        if (ls.length >= 2 && this.meetLines === lines) { this.meetLines = ls.slice(0, 4); this.cnt("treffen_ki"); }
      }).catch(() => { /* template stays */ });
    }
    const first = lines[0]?.slice(3);
    if (first) this.say(e, first, d, 9000);
  }
  private meetTemplate(e: Agent, d: Agent): string[] {
    const r = this.r, v = this.compute();
    const dr = this.deeds.filter((x) => x.side === "r" && this.day() - x.d < 12).slice(-3);
    const db = this.deeds.filter((x) => x.side === "b" && this.day() - x.d < 12).slice(-3);
    const lr = dr.length ? r.pick(dr).text : undefined, lb = db.length ? r.pick(db).text : undefined;
    const R1 = lr ? `R: ${lr}. ${r.pick(["Das wiegt mehr, als du glaubst.", "Schreib das auf deine Seite der Rechnung, wenn du kannst.", "Siehst du? Sie können es.", "Ein Licht mehr."])}` : r.pick(["R: Es ist still im Dorf. Stille ist kein schlechtes Zeichen.", "R: Ich habe heute niemanden verloren. Du auch nicht, scheint mir."]);
    const B1 = lb ? `B: Und ${lb}. ${r.pick(["Ich habe nur gefragt – entschieden haben sie selbst.", "Ich habe kein Wort zu viel gesagt.", "Ein kleiner Schubs. Mehr nicht.", "Du kannst nicht überall sitzen und Händchen halten."])}` : r.pick(["B: Geduld. Die Leute sind müde, und müde Leute hören gern Schmeicheleien.", "B: Ein ruhiger Monat. Ruhige Monate machen hungrig."]);
    const R2 = v.balance >= 0.03 ? r.pick(["R: Die Waage neigt sich. Nicht viel, aber sie neigt sich.", "R: Sie sind besser, als du denkst."]) : v.balance <= -0.03 ? r.pick(["R: Noch ist nichts entschieden. Ein Mensch kann jeden Morgen umkehren.", `R: ${this.kraft < 0.4 ? "Ich bin müde. Aber ich bleibe." : "Du nimmst dir viel. Behalten wirst du wenig."}`]) : "R: Wieder gleich. Wie jedes Mal.";
    const B2 = v.balance >= 0.03 ? r.pick(["B: Warte den Winter ab. Hunger ist ein guter Lehrer.", "B: Heute du, morgen ich. So war es immer."]) : v.balance <= -0.03 ? r.pick(["B: Gib es zu: Sie hören lieber mir zu.", "B: Ich zwinge niemanden. Das ist ja das Schöne."]) : r.pick(["B: Dann bis zur nächsten Nacht, Pilger.", "B: Unentschieden. Wie langweilig – und wie beruhigend für dich."]);
    void e; void d;
    return [R1, B1, R2, B2];
  }
  private meetEnd() {
    const s = this.s, e = this.fig("engel"), d = this.fig("daemon");
    const lines = this.meetLines ?? [];
    this.meetLines = undefined;
    if (!e || !d || !lines.length) return;
    const txt = lines.map((l) => (l.startsWith("R:") ? `${e.info.name}: „${l.slice(3).trim()}“` : `${d.info.name}: „${l.slice(3).trim()}“`)).join(" – ");
    this.lastMeeting = `${this.s.time().day}. Tag: ${txt}`;
    this.story("seelen_treffen", 4, "misc", `Mitternacht am Brunnen, das Dorf schläft. Der Pilger und der Händler stehen beieinander. ${txt}`, [e.info.id, d.info.id], 0);
    if (lines[3]) this.say(d, lines[3].slice(3), e, 9000);
    // rarely somebody sees them – the night watchman or a sleepless soul
    const watcher = s.living().find((x) => !this.isFig(x) && x.task?.kind !== "sleep" && !x.inside && this.dist(x, e) < 12);
    if (watcher && this.r.chance(0.5)) {
      this.rumour(this.holy, watcher, 0.1); this.rumour(this.dread, watcher, 0.15);
      s.remember(watcher, "Habe nachts den Pilger und den Händler am Brunnen gesehen. Sie stritten leise wie alte Bekannte.");
      this.story(`treffen_gesehen:${watcher.info.id}`, 30, "misc", `${watcher.info.name} sah um Mitternacht den Pilger und den Händler am Brunnen – sie stritten leise wie zwei, die sich seit Ewigkeiten kennen.`, [watcher.info.id], 3);
      this.cnt("treffen_gesehen");
    }
  }

  // ================================================================== god mode, views
  /** "seelen_raffael" / "seelen_bartimaeus": make the figure act now */
  god(ev: GodEvent): boolean {
    if (!SEELEN_GODS.includes(ev)) return false;
    const k: SeelenKind = ev === "seelen_raffael" ? "engel" : "daemon";
    const a = this.fig(k), st = this.st(k);
    if (!a || !st) { this.s.addChron("misc", `${k === "engel" ? "Raffael" : "Bartimäus"} ist gerade nicht im Dorf.`, [], 0); return true; }
    st.ideaAt = this.s.T; st.nextIdea = this.day() + this.r.int(1, 3);
    if (a.task?.kind === "sleep") a.task = undefined;
    this.cnt("gott_" + k);
    return true;
  }

  personaParts(a: Agent): string[] {
    if (this.isFig(a)) return [];
    const out: string[] = [];
    if ((this.holy[a.info.id] ?? 0) > 0.5) out.push("hält den stillen Pilger für einen Heiligen");
    if ((this.dread[a.info.id] ?? 0) > 0.5) out.push("glaubt, der Wanderhändler bringe Unglück, und meidet ihn");
    if (a.ideas[CHARM.id]) out.push("trägt einen Glückstaler vom Wanderhändler");
    return out;
  }

  detail(a: Agent): Pick<AgentDetail, "seele"> {
    const k = this.kindOf(a);
    if (k === "engel") return { seele: { light: 1, shadow: 0, notes: [`Kraft ${Math.round(this.kraft * 100)} %${this.kraft < 0.3 ? " – erschöpft" : ""}`, `${this.counters["heilungen"] ?? 0} Heilungen · ${this.counters["versoehnungen"] ?? 0} Versöhnungen · ${this.counters["gestaendnisse"] ?? 0} Geständnisse`] } };
    if (k === "daemon") return { seele: { light: 0, shadow: 1, notes: [`${this.counters["erlegen"] ?? 0}× erlegen · ${this.counters["widerstanden"] ?? 0}× widerstanden`, `${this.counters["glueckstaler"] ?? 0} Glückstaler verkauft`] } };
    const v = this.inf[a.info.id];
    const notes: string[] = [];
    if ((this.holy[a.info.id] ?? 0) > 0.5) notes.push("hält den Pilger für einen Heiligen");
    if ((this.dread[a.info.id] ?? 0) > 0.5) notes.push("glaubt, der Händler bringe Unglück");
    if (a.ideas[CHARM.id]) notes.push("trägt einen Glückstaler");
    if (this.blessed[a.info.id]) notes.push("vom Pilger gesegnet");
    if (this.cheats.some((c) => c.id === a.info.id)) notes.push("schummelt an der Waage");
    const dr = this.drift[a.info.id] ?? 0;
    if (Math.abs(dr) > 0.02) notes.push(`Gewissen ${dr > 0 ? "geweckt" : "betäubt"} (${dr > 0 ? "+" : ""}${dr.toFixed(2)})`);
    if (!v && !notes.length) return {};
    return { seele: { light: r2(v?.[0] ?? 0), shadow: r2(v?.[1] ?? 0), notes } };
  }

  private compute() {
    const souls = this.souls(12);
    let L = 0, S = 0, c = 0;
    const counts = { licht: 0, mitte: 0, schatten: 0 };
    for (const a of souls) {
      const v = this.inf[a.info.id] ?? [0, 0];
      L += v[0]; S += v[1]; c += a.info.conscience;
      const lean = v[0] - v[1];
      if (lean > 0.05) counts.licht++; else if (lean < -0.05) counts.schatten++; else counts.mitte++;
    }
    const n = Math.max(1, souls.length);
    return { balance: r2(clamp((L - S) / n * 2, -1, 1)), light: r2(L / n), shadow: r2(S / n), conscience: r2(c / n), counts };
  }

  view(): SeelenView | undefined {
    const s = this.s;
    const ste = this.st("engel"), std = this.st("daemon");
    if (!ste?.id && !std?.id) return undefined;
    const hour = Math.floor(s.T / 60);
    if (this.viewCache && this.viewAt === hour) return this.viewCache;
    this.viewAt = hour;
    const v = this.compute();
    const figInfo = (k: SeelenKind) => {
      const st = this.st(k);
      const a = st?.id ? s.agents.get(st.id) : undefined;
      if (!a) return undefined;
      const aw = this.away[k];
      const note = aw ? `fort (${aw.why}), zurück in etwa ${Math.max(1, aw.until - this.day())} Tagen` : undefined;
      return { id: a.info.id, name: a.info.name, here: a.alive, note };
    };
    const fr = figInfo("engel"), fb = figInfo("daemon");
    const per: [string, string, number, number][] = [];
    for (const a of this.souls(12)) { const x = this.inf[a.info.id]; if (x && x[0] + x[1] >= 0.02) per.push([a.info.id, a.info.name, r2(x[0]), r2(x[1])]); }
    per.sort((p, q) => (q[2] - q[3]) - (p[2] - p[3]));
    const ad = this.adults(16);
    const rumours: string[] = [];
    const holyN = ad.filter((x) => (this.holy[x.info.id] ?? 0) > 0.5).length, dreadN = ad.filter((x) => (this.dread[x.info.id] ?? 0) > 0.5).length;
    if (holyN) rumours.push(`${holyN} halten den Pilger für einen Heiligen`);
    if (dreadN) rumours.push(`${dreadN} glauben, der Händler bringe Unglück`);
    const charms = ad.filter((x) => x.ideas[CHARM.id]).length;
    if (charms) rumours.push(`${charms} tragen einen Glückstaler`);
    const c = this.counters;
    this.viewCache = {
      ...v, dark: r2(this.darkness()), hist: this.hist.slice(), per,
      raffael: fr ? { ...fr, kraft: r2(this.kraft) } : undefined, bartimaeus: fb,
      deeds: {
        Heilungen: c["heilungen"] ?? 0, Tröstungen: c["troestungen"] ?? 0, Versöhnungen: c["versoehnungen"] ?? 0, Geständnisse: c["gestaendnisse"] ?? 0,
        "Gewissen geweckt": (c["gewissen_geweckt"] ?? 0) + (c["gegenlicht"] ?? 0), Versuchungen: (c["erlegen"] ?? 0) + (c["widerstanden"] ?? 0),
        Erlegen: c["erlegen"] ?? 0, Widerstanden: c["widerstanden"] ?? 0, "Zum Diebstahl verleitet": c["diebstahl_angestiftet"] ?? 0,
        Betrug: c["betrug_begonnen"] ?? 0, Eifersucht: c["eifersucht"] ?? 0, "Fehden geschürt": c["fehde_geschuert"] ?? 0, Glückstaler: c["glueckstaler"] ?? 0,
        "Treffen am Brunnen": c["treffen"] ?? 0,
      },
      rumours, lastMeeting: this.lastMeeting,
    };
    return this.viewCache;
  }
}
