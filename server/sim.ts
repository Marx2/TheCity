// TheCity mock simulation.
// Rules-first: needs, temperament, conscience and beliefs are numbers that drive behaviour in code.
// Speech is template based for now (later: local LLM for dialogue, value model for decisions).
import {
  DAYS_PER_YEAR, MINUTES_PER_DAY, REAL_SECONDS_PER_VILLAGE_MINUTE,
  type Activity, type AgentDetail, type AgentInfo, type AgentState, type Building, type BuildingKind,
  type ChronicleEntry, type Emotion, type GodEvent, type Job, type MemoryView, type Needs, type RomancePair, type Season, type ServerMsg,
  type Stats, type Temperament, type WorldMap, type WorldTime,
} from "../shared/protocol.ts";
import { LANG, type Lang } from "../shared/i18n.ts";
import { Rng, clamp, r2, r3 } from "./rng.ts";
import { astar } from "./astar.ts";
import { generateWorld, houseFamily, PLAZA, SURNAMES } from "./world.ts";
import { conscienceCurve, DIALOGUE_WAIT_MS, type AIBrain, type Script } from "./ai/brain.ts";
import { Knowledge, type Idea } from "./knowledge.ts";
import { Monatsbericht, type BerichtSave } from "./monatsbericht.ts"; // [Monthly report] monthly report of innovations
import { Life, type LifeAgent } from "./life.ts"; // [Life] goals, migration, apprenticeship, festivals, money flows
import { Drama, type DramaSave } from "./drama.ts";
import { Chronik, type ChronikSave } from "./newspaper.ts"; // [Knowledge & Chronicle] novelty chronicle + village gazette
import { Land, type LandSave } from "./land.ts"; // [Land] bigger world, exploration, fields, food economy
import { Smithy, type SmithySave } from "./smithy.ts"; // [Smithy] charcoal burner, ore mine, iron, tools, nails, spears
import { Economy, type EconomySave } from "./economy.ts"; // [Economy] goods store, fields, mill/bakery, labour market
import { Figures, type FiguresSave } from "./figures.ts"; // [Figures] special figures (jester, philosopher, mathematician, mystic)
import { Houses, type HousesSave } from "./houses.ts"; // [Houses] individual houses, renovations by the inhabitants
import { Seelen, type SeelenSave } from "./seelen.ts"; // [Angel/Demon] Raffael & Bartimäus, scales of souls
import { Transport } from "./transport.ts"; // [Transport] work sites as buildings, carts
import { Monolog } from "./monolog.ts"; // [Monolog]
import { Naehe, type NaeheSave } from "./naehe.ts"; // [Transport] [Romance] couples, courtship, affairs, hearts and the gossip about them
import { Wohnen, type WohnenSave } from "./wohnen.ts"; // [Housing] housing tiers, households, construction sites, population
import { Freizeit, type FreizeitAgent } from "./freizeit.ts"; // [Leisure] boredom + leisure activities
import { Wesen, type WesenSave } from "./wesen.ts"; // [Being] the higher being, its altar, wishes, miracles, oracle
import { Gilden, type GildenSave } from "./gilden.ts"; // [Guilds] guilds + the Collegium in the Mist
import { Orphans } from "./orphans.ts"; // [Orphans] children without an adult
import { Entwicklung, type EntwSave } from "./entwicklung.ts"; // [Development] knowledge tree, major projects, apprentices, strangers, town charter
import { IMP, insertMemory, loadMemories, nightlyExpiry, type Memory } from "./memory.ts"; // [Memory] importance, insert rule, nightly expiry
import { Geld, type GeldSave } from "./geld.ts"; // [Money] upkeep, liege lord, festivals & endowments, consumer goods
import { llmView } from "./ai/llm.ts"; // [LLM stats]
import { EMOTION_LABEL, FEMALE, JOB_LABEL, MALE, STRANGER_SURNAMES, SEASON_LABEL, speak, toneOf, habitOf, type Topic } from "./speech.ts";
import { HABIT } from "./text/speech.ts";
import { T, isDeparture } from "./text/sim.ts";
import { T as RT } from "./text/romance.ts";
import { ROMANCE_ADULT_AGE, FERTILE_MAX_AGE } from "./config.ts";
import type { Heat, SeedId } from "./romance-seeds.ts";

// ---------------------------------------------------------------- types

type Carry = AgentState["carrying"];
interface Pt { x: number; y: number }

interface Task {
  kind: string;
  activity: Activity;          // while doing
  intentWalk: string;
  intentDo: string;
  dest?: Pt;                   // tile (integer) to walk to; undefined = stay
  enter?: string;              // building id: be "inside" on arrival
  duration: number;            // village minutes after arrival
  until?: number;              // absolute end (set on arrival)
  wander?: { tiles: Pt[]; next: number };
  carryWalk?: Carry;
  carryDo?: Carry;
  partner?: string;
  onDone?: (a: Agent) => void;
  noTalk?: boolean;
  /** drinking away one's worries (told as a story on arrival) */
  worry?: boolean;
}

export interface Agent {
  info: AgentInfo;
  alive: boolean;
  birthAbs: number;            // absolute minute of birth
  deathAbs?: number;
  cause?: string;
  workId?: string;
  x: number; y: number; ox: number; oy: number;
  /** [Avoid] eased sidestep offset while walking (moves the target, not the position) */
  av?: { x: number; y: number };
  /** [Avoid] standing still because no sidestep is clear; waitT = how long so far */
  wait?: boolean; waitT?: number;
  /** [Avoid] route re-planned around people at this village time; offset flag of the current route */
  replanAt?: number; pathOffset?: boolean;
  facing: AgentState["facing"];
  moving: boolean;
  emotion: Emotion; shown: Emotion; intensity: number;
  needs: Needs;
  mood: number;
  inside?: string;
  carrying?: Carry;
  say?: { text: string; to?: string; untilReal: number };
  coins: number;
  beliefs: Record<string, number>;
  /** identity core: beliefs drift back towards it; only drastic experiences move it */
  core: Record<string, number>;
  /** [Memory] newest first, at most 30 (server/memory.ts) */
  memories: Memory[];
  rel: Record<string, number>;
  spouse?: string;
  /** [Romance] after a divorce: the former spouse and the absolute day (never the same pair again; remarriage is likelier for a year) */
  exSpouse?: string; divorcedAt?: number;
  knows: number[];             // chronicle entry ids (news)
  /** hypotheses / knowledge: hypothesis id → idea (see knowledge.ts) */
  ideas: Record<string, Idea>;
  /** [Life] life goals, joy/bitterness, craft skill, apprenticeship (server/life.ts) */
  life?: LifeAgent;
  /** [Leisure] boredom + recent leisure activities (server/freizeit.ts) */
  freizeit?: FreizeitAgent;
  numbness: number;            // conscience desensitisation
  chrono: number;              // -1 early bird .. +1 night owl
  talkCooldown: number;
  mournUntil: number;
  mournFor?: string;
  dilemma?: { kind: "purse"; ownerId: string; amount: number; counselled: boolean; /** JEV gut feeling p(return), null = no AI answer */ aiP?: number | null };
  /** JEV estimate how likely this person hides negative feelings (undefined = temperament formula) */
  maskBias?: number;
  // transient
  task?: Task;
  phase: "walk" | "do";
  path: Pt[];
  pathIdx: number;
  convId?: number;
}

interface Conv {
  id: number; a: string; b: string; turn: 0 | 1; nextAt: number; nextReal: number;
  lines: number; topic: Topic; news?: number; seed?: SeedId; heat?: Heat;
  /** mutual affinity when the conversation started (for friendship / falling-out stories) */
  aff0?: number;
  /** LLM-written dialogue (if any) and its playback position */
  script?: Script; idx?: number;
  aiPending?: boolean; startReal?: number;
  /** hypothesis A brings up (planned at start for LLM dialogues) */
  idea?: string;
  /** listener+idea pairs already considered in this conversation */
  ideaDone?: string[];
  /** the timer ran out: no new lines, both partners wait for the last bubble */
  closing?: boolean;
  /** real time until which the last bubble of this conversation is shown */
  sayUntil?: number;
}

/** max. everyday stories per village day (big events are not limited) */
const STORIES_PER_DAY = 6;
/** some everyday story kinds only every n days at most */
const STORY_CAT_EVERY: Record<string, number> = { probe: 2, erkundet: 3, gottesdienst: 1, gasthaus: 2, rat: 2, froh: 2, freund: 1 };

interface Law { id: string; effect: "health" | "food" | "wealth" }

const BELIEFS = ["Glaube", "Teilen", "Fremde", "Neues", "Obrigkeit", "Sitte"] as const;
type Belief = (typeof BELIEFS)[number];

const NEG: Emotion[] = ["sadness", "anger", "fear", "grief", "shame"];
const VALENCE: Record<Emotion, number> = { calm: 0.1, joy: 0.8, love: 0.9, curious: 0.4, sadness: -0.6, grief: -0.9, shame: -0.6, anger: -0.5, fear: -0.6 };
// what an emotion is mistaken for when misread
const CONFUSE: Record<Emotion, Emotion[]> = {
  calm: ["joy", "sadness", "curious"], joy: ["calm", "love", "curious"], love: ["joy", "calm"],
  curious: ["joy", "calm", "fear"], sadness: ["calm", "grief", "shame", "anger"], grief: ["sadness", "calm"],
  shame: ["sadness", "fear", "calm"], anger: ["fear", "sadness", "calm"], fear: ["anger", "sadness", "curious"],
};

const WALK_SPEED = 1.5; // tiles per village minute on road

// ---------------------------------------------------------------- simulation

export interface SaveState {
  version: 1;
  lang?: Lang; // language of the world; absent in saves from before multilingual support (German)
  T: number; speed: number; rngState: number; seed: number;
  map: WorldMap; buildings: Building[];
  agents: Omit<Agent, "task" | "phase" | "path" | "pathIdx" | "convId">[];
  chronicle: ChronicleEntry[]; nextChron: number;
  food: number; births: number; deaths: number;
  discovered: string[];
  knowAnnounced?: Record<string, number>;
  life?: ReturnType<Life["save"]>; // [Life]
  /** [Knowledge & Chronicle] newspaper issues + chronicle novelty state */
  chronik?: ChronikSave;
  figures?: FiguresSave; // [Figures]
  land?: LandSave; // [Land]
  smithy?: SmithySave; // [Smithy]
  economy?: EconomySave; // [Economy]
  houses?: HousesSave; // [Houses]
  seelen?: SeelenSave; // [Angel/Demon]
  wohnen?: WohnenSave; // [Housing]
  monatsbericht?: BerichtSave; // [Monthly report] last monthly snapshot
  wesen?: WesenSave; // [Being]
  gilden?: GildenSave; // [Guilds]
  entw?: EntwSave; // [Development]
  geld?: GeldSave; // [Money]
  naehe?: NaeheSave; // [Romance]
  stormUntil: number; festivalUntil: number; plagueUntil: number;
  funerals: { at: number; deadId: string }[];
  nextAgentId: number;
  /** drama.ts: village treasury + fate/village council/feuds state (optional: old saves) */
  treasury?: number;
  drama?: DramaSave;
}

export class Sim {
  rng: Rng;
  seed = 1337;
  T = 420;               // absolute village minutes (starts day 1, 07:00)
  speed = 1;
  map!: WorldMap;
  buildings: Building[] = [];
  bById = new Map<string, Building>();
  agents = new Map<string, Agent>();
  chronicle: (ChronicleEntry & { id: number })[] = [];
  nextChron = 0;
  food = 4000;
  births = 0; deaths = 0;
  discovered: string[] = [];
  stormUntil = 0; festivalUntil = 0; plagueUntil = 0;
  funerals: { at: number; deadId: string }[] = [];
  nextAgentId = 0;
  /** family name per house building id (fresh worlds); old saves derive it from the building name */
  families = new Map<string, string>();
  outbox: ServerMsg[] = [];
  convs = new Map<number, Conv>();
  /** optional AI (JEV decisions + LLM dialogues); undefined = rules and templates only */
  ai?: AIBrain;
  know = new Knowledge(this);
  life = new Life(this); // [Life]
  /** village treasury (coins) — filled by the levy (drama.ts), usable by other modules */
  treasury = 0;
  /** drama.ts: fate, village council, feuds, reputation, theft, new priest */
  drama = new Drama(this);
  chronik = new Chronik(this); // [Knowledge & Chronicle]
  figures = new Figures(this); // [Figures] (after drama: registers council motions)
  land = new Land(this); // [Land] exploration, places, fields, rations, grain purchase
  smithy = new Smithy(this); // [Smithy] production chain: charcoal, ore, iron, tools, nails, spears
  economy = new Economy(this); // [Economy] the one goods store (smithy goods included), fields, food as goods, labour market
  houses = new Houses(this); // [Houses] house looks + renovations (server/houses.ts)
  seelen = new Seelen(this); // [Angel/Demon] angel & demon in disguise (server/seelen.ts)
  transport = new Transport(this); // [Transport] pit house/charcoal kiln/smelting furnace + cart trips (server/transport.ts)
  monolog = new Monolog(this); // [Monolog] "tell me about you" (server/monolog.ts)
  naehe = new Naehe(this); // [Transport] hearts above houses (server/naehe.ts)
  wohnen = new Wohnen(this); // [Housing] housing tiers, construction sites, population (server/wohnen.ts)
  freizeit = new Freizeit(this); // [Leisure] boredom + leisure (server/freizeit.ts)
  bericht = new Monatsbericht(this); // [Monthly report] monthly report (server/monatsbericht.ts)
  wesen = new Wesen(this); // [Being] the higher being and its altar (server/wesen.ts)
  gilden = new Gilden(this); // [Guilds] guilds and the Collegium in the Mist (server/gilden.ts)
  orphans = new Orphans(this); // [Orphans] children without an adult: stranded children go back to a parent, orphans get a guardian by vote
  entw = new Entwicklung(this); // [Development] server/entwicklung.ts
  geld = new Geld(this); // [Money] server/geld.ts
  nextConv = 1;
  lastDay = -1;
  // derived map data
  blocked!: Uint8Array;
  tiles!: { plaza: Pt[]; forest: Pt[]; river: Pt[]; hills: Pt[]; meadow: Pt[]; fields: Pt[]; graveyard: Pt[]; eastEdge: Pt; westEdge: Pt };

  constructor(seed = 1337) {
    this.seed = seed;
    this.rng = new Rng(seed * 7 + 1);
  }

  // ------------------------------------------------------------ setup
  initFresh() {
    const w = generateWorld(this.seed);
    this.map = w.map;
    this.buildings = w.buildings;
    this.land.load(); // [Land] grow the board to the full world (old tiles keep their coordinates)
    this.families = w.families;
    this.indexWorld();
    this.populate();
    this.wohnen.load(); // [Housing] tiers + looks for the new houses
    this.lastDay = Math.floor(this.T / MINUTES_PER_DAY);
    this.addChron("event", T.wakes(SEASON_LABEL.spring, this.living().length), []);
  }

  indexWorld() {
    this.bById = new Map(this.buildings.map((b) => [b.id, b]));
    const { width: W, height: H, terrain, elevation } = this.map;
    this.blocked = new Uint8Array(W * H);
    for (const b of this.buildings) {
      if (b.kind === "graveyard") continue;
      for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) this.blocked[y * W + x] = 1;
    }
    const t = { plaza: [] as Pt[], forest: [] as Pt[], river: [] as Pt[], hills: [] as Pt[], meadow: [] as Pt[], fields: [] as Pt[], graveyard: [] as Pt[], eastEdge: { x: W - 1, y: 22 }, westEdge: { x: 0, y: 22 } };
    const ter = (x: number, y: number) => (x < 0 || y < 0 || x >= W || y >= H ? "water" : terrain[y * W + x]);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (!this.walkable(i)) continue;
      const tt = terrain[i];
      if (tt !== "field" && !this.land.inHome(x, y)) continue; // [Land] generic pools cover the home range only
      if (tt === "plaza") t.plaza.push({ x, y });
      if (tt === "forest") {
        const edge = ["grass", "meadow", "road", "field"].some((n) => [ter(x + 1, y), ter(x - 1, y), ter(x, y + 1), ter(x, y - 1)].includes(n as never));
        if (edge) t.forest.push({ x, y });
      }
      if (tt !== "road" && [ter(x + 1, y), ter(x - 1, y), ter(x, y + 1), ter(x, y - 1)].includes("water")) t.river.push({ x, y });
      if (elevation[i]! > 0.62) t.hills.push({ x, y });
      if (tt === "meadow") t.meadow.push({ x, y });
      if (tt === "field") t.fields.push({ x, y });
    }
    const gy = this.buildings.find((b) => b.kind === "graveyard");
    if (gy) for (let y = gy.y; y < gy.y + gy.h; y++) for (let x = gy.x; x < gy.x + gy.w; x++) t.graveyard.push({ x, y });
    for (let y = 0; y < H; y++) { if (terrain[y * W + W - 1] === "road") t.eastEdge = { x: W - 1, y }; if (terrain[y * W] === "road") t.westEdge = { x: 0, y }; }
    this.tiles = t;
    this.economy?.onWorldChanged(); // [Economy] fields may have changed
  }

  walkable(i: number) { return !this.blocked[i] && this.map.terrain[i] !== "water"; }
  walkCost = (i: number) => {
    if (this.blocked[i]) return Infinity;
    switch (this.map.terrain[i]) {
      case "water": return Infinity;
      case "road": case "plaza": return 1;
      case "field": return 1.6;
      case "forest": return 2.1;
      case "rock": return 2.6;
      default: return 1.35;
    }
  };
  speedAt(x: number, y: number) {
    const t = this.map.terrain[Math.floor(y) * this.map.width + Math.floor(x)];
    return t === "road" || t === "plaza" ? 1 * this.entw.mult("weg") /* [Development] stone roads */ : t === "forest" ? 0.65 : t === "rock" ? 0.55 : 0.85;
  }

  newId() { return `a${this.nextAgentId++}`; }

  makeLook(job: Job, sex: "f" | "m", parents: Agent[] = []): AgentInfo["look"] {
    const r = this.rng;
    const skins = ["#f1d3b3", "#ecc9a6", "#e2b892", "#d4a37c", "#b9845c"];
    const hairs = ["#2b1d14", "#4a3020", "#6b4a2b", "#a0703c", "#d8b878", "#7a2e1a"];
    const shirts: Record<Job, string[]> = {
      farmer: ["#6b8e3d", "#8a6d3b", "#4f6d8f", "#a35d3a"], woodcutter: ["#7a2e2e", "#5b6b2e"], miller: ["#e8e2d0"],
      baker: ["#f2eee2"], smith: ["#4a4a4a", "#5a3d2b"], priest: ["#1d1d22"], innkeeper: ["#8b2f2f"],
      merchant: ["#3b4f8f", "#6e3b8f"], teacher: ["#3d5f5a"], scholar: ["#5a4a8f"],
      child: ["#d9a441", "#c45a5a", "#5a8fc4", "#6fb36f", "#c47ab8"], elder: ["#6e6258", "#55504a", "#5f5a70"],
      healer: ["#5f7f4a", "#6a8a5a"], hunter: ["#4a5a2e", "#5b4a2e"], weaver: ["#8f5a7a", "#7a6a9f", "#b07a4a"], watchman: ["#2f3a4f", "#3d3d46"], // [Life]
      juggler: ["#c8402a"], philosopher: ["#5a5a66"], mathematician: ["#2e3e5e"], mystic: ["#5a2a6a"], // [Figures]
      charcoaler: ["#3a3530", "#4a4038"], miner: ["#5a4a3a", "#4a4a40"], // [Smithy]
      carpenter: ["#8a6a3a", "#6a5a3a"], brickmaker: ["#9a4a32", "#8a5a42"], limeburner: ["#d8d4c8", "#bdb8aa"], glassmaker: ["#3a6a7a", "#4a5a6a"], // [Economy]
      pilgrim: ["#e6e0d2"], peddler: ["#5a1a1e"], // [Angel/Demon]
      tanner: ["#6a4a2a", "#7a5a3a"], // [Development]
    };
    const hats: Partial<Record<Job, string>> = { farmer: "#d8c07a", woodcutter: "#5a3d2b", baker: "#ffffff", miller: "#ffffff", merchant: "#2e2a40", hunter: "#3f5a2a", watchman: "#1f2430", healer: "#7a9a5a", weaver: "#c9a0b8" /* [Life] */, charcoaler: "#2a2622", miner: "#6a5a40" /* [Smithy] */, carpenter: "#6a4a2a", brickmaker: "#7a3a2a", limeburner: "#e8e4d8" /* [Economy] */ };
    const skin = parents.length ? r.pick(parents).info.look.skin : r.weighted(skins, (s) => (s === "#b9845c" ? 0.3 : 1));
    const hair = job === "elder" ? r.pick(["#c8c8c8", "#a9a9a9", "#e0ddd5"]) : parents.length && r.chance(0.8) ? r.pick(parents).info.look.hair : r.pick(hairs);
    const look: AgentInfo["look"] = {
      skin, hair,
      shirt: r.pick(shirts[job]),
      pants: sex === "f" ? r.pick(["#6b3b3b", "#3b4a6b", "#4a5a3b", "#5a4a6b"]) : r.pick(["#3a3026", "#4a4038", "#2f3540", "#5a4a35"]),
    };
    const hat = hats[job];
    if (hat && r.chance(0.75)) look.hat = hat;
    return look;
  }

  randTemperament(): Temperament {
    const g = () => clamp(0.5 + this.rng.gauss() * 0.22, 0.02, 0.98);
    return { curiosity: g(), anxiety: g(), sociability: g(), stubbornness: g() };
  }

  initBeliefs(t: Temperament, conscience: number): Record<string, number> {
    const n = () => this.rng.gauss() * 0.25;
    const c = (v: number) => clamp(v, -1, 1);
    return {
      Glaube: c(conscience * 1.2 + t.anxiety * 0.5 - t.curiosity * 0.6 - 0.4 + n()),
      Teilen: c(t.sociability * 0.9 + conscience * 0.7 - 0.8 + n()),
      Fremde: c(t.curiosity * 1.0 - t.anxiety * 1.0 + n()),
      Neues: c(t.curiosity * 1.2 - t.stubbornness * 0.8 - 0.1 + n()),
      Obrigkeit: c(t.stubbornness * 0.4 + t.anxiety * 0.6 - t.curiosity * 0.5 - 0.1 + n()),
      Sitte: c(t.stubbornness * 0.5 + t.anxiety * 0.4 + conscience * 0.4 - t.curiosity * 0.6 - 0.35 + n()), // [Romance] strict about morals ↔ free in love
    };
  }

  createAgent(o: {
    name?: string; surname: string; sex: "f" | "m"; age: number; job: Job; homeId: string;
    parents?: Agent[]; temperament?: Temperament; conscience?: number;
  }): Agent {
    const r = this.rng;
    const parents = o.parents ?? [];
    const first = o.name ?? r.pick(o.sex === "f" ? FEMALE : MALE);
    let temperament = o.temperament;
    let conscience = o.conscience;
    if (!temperament) {
      if (parents.length === 2) {
        const [p, q] = parents as [Agent, Agent];
        const mix = (k: keyof Temperament) => clamp((p.info.temperament[k] + q.info.temperament[k]) / 2 + r.gauss() * 0.12, 0.02, 0.98);
        temperament = { curiosity: mix("curiosity"), anxiety: mix("anxiety"), sociability: mix("sociability"), stubbornness: mix("stubbornness") };
      } else temperament = this.randTemperament();
    }
    if (conscience === undefined) {
      conscience = parents.length === 2
        ? clamp((parents[0]!.info.conscience + parents[1]!.info.conscience) / 2 + r.gauss() * 0.1, 0.05, 0.98)
        : clamp(0.55 + r.gauss() * 0.2, 0.05, 0.98);
    }
    const id = this.newId();
    const home = this.bById.get(o.homeId)!;
    const info: AgentInfo = {
      id, name: `${first} ${o.surname}`, sex: o.sex,
      birthYear: this.year() - Math.floor(o.age),
      job: o.job, homeId: o.homeId, parents: parents.map((p) => p.info.id),
      temperament, conscience, look: this.makeLook(o.job, o.sex, parents),
    };
    const a: Agent = {
      info, alive: true,
      birthAbs: this.T - o.age * DAYS_PER_YEAR * MINUTES_PER_DAY,
      x: home.door.x + 0.5, y: home.door.y + 0.5,
      ox: r.range(-0.22, 0.22), oy: r.range(-0.18, 0.18),
      facing: "s", moving: false,
      emotion: "calm", shown: "calm", intensity: 0.2,
      needs: { hunger: r.range(0.15, 0.5), energy: r.range(0.7, 1), social: r.range(0.1, 0.5), curiosity: r.range(0.1, 0.6), faith: r.range(0, 0.3) },
      mood: 0.2,
      inside: home.id,
      coins: o.job === "merchant" ? r.int(40, 90) : o.job === "child" ? r.int(0, 3) : r.int(5, 40),
      beliefs: this.initBeliefs(temperament, conscience), core: {},
      memories: [], rel: {}, knows: [], ideas: {}, numbness: 0,
      chrono: r.range(-1, 1), talkCooldown: 0, mournUntil: 0,
      phase: "do", path: [], pathIdx: 0,
    };
    if (parents.length === 2) {
      // children inherit beliefs partially (culture)
      for (const b of BELIEFS) a.beliefs[b] = clamp(a.beliefs[b]! * 0.5 + (parents[0]!.beliefs[b]! + parents[1]!.beliefs[b]!) / 4, -1, 1);
    }
    a.core = { ...a.beliefs };
    a.workId = this.workplaceFor(o.job, a);
    this.agents.set(id, a);
    home.residents = [...(home.residents ?? []), id];
    return a;
  }

  workplaceFor(job: Job, a?: Agent): string | undefined {
    const kind: Partial<Record<Job, BuildingKind>> = {
      farmer: "farm", woodcutter: "woodcutter", miller: "mill", baker: "bakery", smith: "smithy", priest: "church",
      innkeeper: "tavern", merchant: "market", teacher: "school", scholar: "school", child: "school",
    };
    const lw = this.life.workplaceFor(job, a); if (lw) return lw; // [Life] new trades
    const ew = this.economy.workplaceFor(job, a); if (ew) return ew; // [Economy] carpenter, brickmaker, lime burner, glassmaker
    const sw = this.smithy.workplaceFor(job, a); if (sw) return sw; // [Smithy] charcoal burner, miners
    const nw = this.entw.workplaceFor(job); if (nw) return nw; // [Development] tanner
    const k = kind[job];
    if (!k) return undefined;
    const cands = this.buildings.filter((b) => b.kind === k);
    if (!cands.length) return undefined;
    if (k === "farm" && a) {
      const home = this.bById.get(a.info.homeId)!;
      // farmers are spread across farms, preferring the closest
      return cands.map((b) => ({ b, d: Math.hypot(b.x - home.x, b.y - home.y) + this.rng.range(0, 14) })).sort((p, q) => p.d - q.d)[0]!.b.id;
    }
    return cands[0]!.id;
  }

  populate() {
    const r = this.rng;
    const houses = this.buildings.filter((b) => b.kind === "house");
    const church = this.buildings.find((b) => b.kind === "church")!;
    // the house closest to the church becomes the parsonage
    houses.sort((a, b) => Math.hypot(a.x - church.x, a.y - church.y) - Math.hypot(b.x - church.x, b.y - church.y));
    const surnames = [...SURNAMES];
    const adults: Agent[] = [];
    const famOf = (h: Building) => this.families.get(h.id) ?? houseFamily(h.name);
    // parsonage
    const priest = this.createAgent({ surname: famOf(houses[0]!), sex: "m", age: r.int(48, 62), job: "priest", homeId: houses[0]!.id });
    priest.beliefs.Glaube = clamp(0.75 + r.range(0, 0.2), -1, 1);
    priest.info.conscience = clamp(priest.info.conscience + 0.2, 0, 0.98);
    priest.core = { ...priest.beliefs };
    for (let i = 1; i < houses.length - 1; i++) { // the last house stays empty for newcomers
      const h = houses[i]!;
      const sur = famOf(h);
      const roll = r.next();
      if (roll < 0.52) {
        const ageM = r.int(24, 52), ageF = clamp(ageM + r.int(-6, 3), 20, 50);
        const m = this.createAgent({ surname: sur, sex: "m", age: ageM, job: "farmer", homeId: h.id });
        const f = this.createAgent({ surname: sur, sex: "f", age: ageF, job: "farmer", homeId: h.id });
        this.marry(m, f, false);
        adults.push(m, f);
        const kids = r.int(0, 3) + (r.chance(0.3) ? 1 : 0);
        for (let k = 0; k < kids; k++) {
          const age = r.int(0, Math.min(14, ageF - 19));
          if (age < 0) continue;
          const c = this.createAgent({ surname: sur, sex: r.chance(0.5) ? "f" : "m", age, job: "child", homeId: h.id, parents: [m, f] });
          this.setRel(c, m, r.range(0.5, 0.95)); this.setRel(c, f, r.range(0.5, 0.95));
        }
        if (r.chance(0.15)) { const g = this.createAgent({ surname: sur, sex: r.chance(0.6) ? "f" : "m", age: r.int(66, 82), job: "elder", homeId: h.id }); this.setRel(g, m, r.range(0.3, 0.9)); }
      } else if (roll < 0.64) {
        const m = this.createAgent({ surname: sur, sex: "m", age: r.int(19, 30), job: "farmer", homeId: h.id });
        const f = this.createAgent({ surname: sur, sex: "f", age: r.int(18, 28), job: "farmer", homeId: h.id });
        this.marry(m, f, false); adults.push(m, f);
      } else if (roll < 0.85) {
        const m = this.createAgent({ surname: sur, sex: "m", age: r.int(66, 80), job: "elder", homeId: h.id });
        if (r.chance(0.6)) { const f = this.createAgent({ surname: sur, sex: "f", age: r.int(64, 80), job: "elder", homeId: h.id }); this.marry(m, f, false); }
      } else {
        const a = this.createAgent({ surname: sur, sex: r.chance(0.5) ? "f" : "m", age: r.int(19, 60), job: "farmer", homeId: h.id });
        adults.push(a);
      }
      void surnames;
    }
    // top up to ~50 inhabitants with more children in young families
    const mothers = adults.filter((x) => x.info.sex === "f" && x.spouse && this.age(x) >= 22 && this.age(x) <= 45);
    for (let guard = 0; this.living().length < 50 && mothers.length && guard < 100; guard++) {
      const f = r.pick(mothers);
      const m = this.agents.get(f.spouse!)!;
      const kids = this.living().filter((k) => k.info.parents.includes(f.info.id)).length;
      if (kids >= 5) continue;
      const age = r.int(0, Math.min(14, Math.floor(this.age(f)) - 19));
      const c = this.createAgent({ surname: famOf(this.bById.get(f.info.homeId)!), sex: r.chance(0.5) ? "f" : "m", age, job: "child", homeId: f.info.homeId, parents: [m, f] });
      this.setRel(c, m, r.range(0.5, 0.95)); this.setRel(c, f, r.range(0.5, 0.95));
    }
    // assign jobs by temperament fit
    const need: [Job, (a: Agent) => number][] = [
      ["innkeeper", (a) => a.info.temperament.sociability * 2 - a.info.temperament.anxiety],
      ["scholar", (a) => a.info.temperament.curiosity * 2.5 - a.info.temperament.stubbornness],
      ["teacher", (a) => a.info.conscience + a.info.temperament.sociability + a.info.temperament.curiosity * 0.5],
      ["smith", (a) => (a.info.sex === "m" ? 1 : 0) + a.info.temperament.stubbornness],
      ["miller", (a) => a.info.temperament.stubbornness + 0.5 - a.info.temperament.sociability * 0.3],
      ["baker", (a) => a.info.temperament.sociability + r.next()],
      ["hunter", (a) => (1 - a.info.temperament.anxiety) + r.next() * 0.5], // [Economy] meat instead of a second baker
      ["woodcutter", (a) => (1 - a.info.temperament.sociability) + (a.info.sex === "m" ? 0.6 : 0)],
      ["woodcutter", (a) => (1 - a.info.temperament.sociability) + (a.info.sex === "m" ? 0.6 : 0)],
      ["merchant", (a) => a.info.temperament.sociability + a.info.temperament.curiosity - a.info.conscience * 0.5],
      ["carpenter", (a) => a.info.temperament.stubbornness + r.next() * 0.5], // [Economy] planks for houses instead of a second merchant
    ];
    const free = new Set(adults);
    for (const [job, score] of need) {
      const best = [...free].sort((a, b) => score(b) - score(a))[0];
      if (!best) break;
      free.delete(best);
      this.setJob(best, job, false);
    }
    for (const a of free) a.workId = this.workplaceFor("farmer", a);
    // a few random acquaintances
    const all = this.living();
    for (const a of all) for (let k = 0; k < 4; k++) {
      const b = r.pick(all);
      if (b === a || a.rel[b.info.id] !== undefined) continue;
      const v = r.range(-0.35, 0.55);
      this.setRel(a, b, v); this.setRel(b, a, clamp(v + r.range(-0.2, 0.2), -1, 1));
    }
    // breakfast at home, staggered start into the day
    for (const a of all) {
      a.task = this.mkTask({ kind: "breakfast", activity: "eating", intentWalk: "", intentDo: T.i.breakfast, duration: r.range(0, 15), enter: a.info.homeId, dest: this.bById.get(a.info.homeId)!.door });
      a.phase = "do"; a.task.until = this.T + a.task.duration;
    }
  }

  setJob(a: Agent, job: Job, announce = true) {
    a.info.job = job;
    a.workId = this.workplaceFor(job, a);
    if (job === "elder") a.info.look.hair = this.rng.pick(["#c8c8c8", "#a9a9a9", "#e0ddd5"]);
    if (job !== "child") a.info.look.shirt = this.makeLook(job, a.info.sex).shirt;
    if (announce) this.outbox.push({ type: "agentAdded", agent: a.info });
  }

  marry(m: Agent, f: Agent, announce = true) {
    m.spouse = f.info.id; f.spouse = m.info.id;
    this.setRel(m, f, Math.max(m.rel[f.info.id] ?? 0, this.rng.range(0.45, 0.95)));
    this.setRel(f, m, Math.max(f.rel[m.info.id] ?? 0, this.rng.range(0.45, 0.95)));
    this.naehe.onMarry(m, f); // [Romance] courtships end, jilted sweethearts
    if (announce) {
      this.addChron("festival", T.wedding(m.info.name, f.info.name), [m.info.id, f.info.id]);
      this.takeHusbandName(m, f);
      this.setEmotion(m, "love", 0.9); this.setEmotion(f, "love", 0.9);
      this.life.onMarry(m, f); // [Life] wedding feast, dowry
      this.houses.onMarry(m, f); // [Houses] wedding wreath
    }
  }

  /** the bride takes the husband's surname; skipped for special figures, a nameless husband, equal surnames and name collisions */
  private takeHusbandName(m: Agent, f: Agent) {
    const sur = this.surnameOf(m);
    if (!sur || this.surnameOf(f) === sur || this.isFigure(m) || this.isFigure(f)) return;
    const name = `${this.first(f)} ${sur}`;
    if (this.living().some((x) => x !== f && x.info.name === name)) return;
    f.info.name = name;
    this.remember(f, T.tookNameMem(name), IMP.important);
    this.outbox.push({ type: "agentAdded", agent: f.info });
  }

  private isFigure(a: Agent) { try { return !!this.figures.kindOf(a); } catch { return false; } }

  /** [Romance] end a marriage: no spouse any more, the bond collapses, both remember it for the remarriage roll */
  divorce(a: Agent, b: Agent) {
    const d = this.dayAbs();
    for (const [x, y] of [[a, b], [b, a]] as const) {
      x.spouse = undefined; x.exSpouse = y.info.id; x.divorcedAt = d;
      this.setRel(x, y, Math.min((x.rel[y.info.id] ?? 0) - 0.5, 0));
    }
  }

  setRel(a: Agent, b: Agent, v: number) { a.rel[b.info.id] = clamp(v, -1, 1); }

  // ------------------------------------------------------------ time helpers
  year() { return Math.floor(this.T / (MINUTES_PER_DAY * DAYS_PER_YEAR)) + 1; }
  dayAbs() { return Math.floor(this.T / MINUTES_PER_DAY); }
  hour() { return (this.T % MINUTES_PER_DAY) / 60; }
  season(): Season { const d = this.dayAbs() % DAYS_PER_YEAR; return d < 90 ? "spring" : d < 180 ? "summer" : d < 270 ? "autumn" : "winter"; }
  isSunday() { return this.dayAbs() % 7 === 6; }
  age(a: Agent) { return ((a.deathAbs ?? this.T) - a.birthAbs) / (MINUTES_PER_DAY * DAYS_PER_YEAR); }
  time(): WorldTime {
    const dAbs = this.dayAbs();
    const fast = this.nightSpeed();
    return { year: this.year(), day: (dAbs % DAYS_PER_YEAR) + 1, minute: Math.floor(this.T % MINUTES_PER_DAY), season: this.season(), speed: this.speed, ...(fast > this.speed ? { fast } : {}) };
  }

  // [Night fast-forward] quiet nights run fast: 22:30–05:00, almost everyone asleep, no fire, no vigil at the altar
  nightFast = true;
  static NIGHT_SPEED = 60;
  private nightCache = { at: -1, v: 0 };
  nightSpeed(): number {
    if (!this.nightFast || this.speed <= 0 || this.speed >= Sim.NIGHT_SPEED) return this.speed;
    if (Math.abs(this.T - this.nightCache.at) < 2) return this.nightCache.v;
    const m = this.T % MINUTES_PER_DAY;
    let v = this.speed;
    if (m >= 22 * 60 + 30 || m < 5 * 60) {
      const quiet = () => {
        const d = this.dayAbs();
        if ((d + 1) % 90 === 0 || d % 90 === 0) return false; // vigil + oracle hour around a season start
        if (Object.values(this.drama.burned ?? {}).some((b: any) => this.T - b.since < 150)) return false;
        const L = this.living(); if (!L.length) return true;
        const awake = L.filter((a) => a.task?.kind !== "sleep" && a.task?.activity !== "sleeping").length;
        return awake <= Math.max(2, L.length * 0.12);
      };
      if (quiet()) v = Math.max(this.speed, Sim.NIGHT_SPEED);
    }
    this.nightCache = { at: this.T, v };
    return v;
  }
  living() { return [...this.agents.values()].filter((a) => a.alive); }
  first(a: Agent) { return a.info.name.split(" ")[0]!; }
  surnameOf(a: Agent) { return a.info.name.split(" ").slice(1).join(" "); }
  firstById(id?: string) { const a = id ? this.agents.get(id) : undefined; return a ? this.first(a) : T.someone; }

  // ------------------------------------------------------------ everyday stories
  storyDay = -1; storyCount = 0; storyCatDay = -1;
  storyCat = new Set<string>();
  /** key → absolute minute until which the same story is not told again (not persisted) */
  storyCool = new Map<string, number>();

  /** chronicle entry for an everyday event, rate-limited per day and per key */
  story(key: string, coolDays: number, kind: ChronicleEntry["kind"], text: string, ids: string[], witness = 4): boolean {
    const day = this.dayAbs();
    if (day !== this.storyDay) { this.storyDay = day; this.storyCount = 0; }
    if (day !== this.storyCatDay) { this.storyCatDay = day; this.storyCat.clear(); }
    if (this.storyCount >= STORIES_PER_DAY) return false;
    if ((this.storyCool.get(key) ?? -1) > this.T) return false;
    // variety: each kind of story at most once per day (some rarer: see STORY_CAT_EVERY)
    const cat = key.split(":")[0]!;
    if (this.storyCat.has(cat)) return false;
    const every = STORY_CAT_EVERY[cat] ?? 1;
    if (every > 1 && (this.storyCool.get("cat:" + cat) ?? -1) > this.T) return false;
    // [Knowledge & Chronicle] novelty filter: frequent kinds fade unless notable; may enrich the text (newspaper.ts)
    const nt = this.chronik.filter(key, kind, text, ids);
    if (nt === null) return false;
    text = nt;
    this.storyCat.add(cat);
    if (every > 1) this.storyCool.set("cat:" + cat, this.T + every * MINUTES_PER_DAY);
    this.storyCool.set(key, this.T + coolDays * MINUTES_PER_DAY);
    this.storyCount++;
    this.addChron(kind, text, ids, witness);
    return true;
  }
  mutual(a: Agent, b: Agent) { return ((a.rel[b.info.id] ?? 0) + (b.rel[a.info.id] ?? 0)) / 2; }
  pair(a: Agent, b: Agent) { return [a.info.id, b.info.id].sort().join("+"); }

  /** effects of an LLM dialogue's outcome (tagged by the LLM, strength from JEV "persuade") */
  dialogueOutcome(a: Agent, b: Agent, s: Script) {
    const bk = ({ faith: "Glaube", food: "Teilen", stranger: "Fremde", discovery: "Neues", work: "Obrigkeit", customs: "Sitte" } as Partial<Record<Topic, string>>)[s.topic];
    const about = bk ? T.belief[bk]! : s.topic === "grief" ? T.aboutLoss : T.aboutMisc;
    const k = s.persuade ?? 0.4;
    if (s.outcome === "einigung") {
      this.setRel(a, b, (a.rel[b.info.id] ?? 0) + 0.05); this.setRel(b, a, (b.rel[a.info.id] ?? 0) + 0.05);
      if (bk) { // B moves towards A, damped by stubbornness (JEV: openness)
        const d = (a.beliefs[bk]! - b.beliefs[bk]!) * 0.08 * k * (1 - b.info.temperament.stubbornness * 0.5);
        b.beliefs[bk] = clamp(b.beliefs[bk]! + d, -1, 1);
        this.drama.onAmity(a, b); // drama: grudges melt
        this.story(`einig:${this.pair(a, b)}:${bk}`, 15, "misc", T.agreed(a.info.name, b.info.name, this.placeOf(a), about), [a.info.id, b.info.id]);
      }
    } else if (s.outcome === "streit") {
      this.setRel(a, b, (a.rel[b.info.id] ?? 0) - 0.08); this.setRel(b, a, (b.rel[a.info.id] ?? 0) - 0.08);
      if (bk) { // arguments polarise a little
        const d = Math.sign(b.beliefs[bk]! - a.beliefs[bk]!) * 0.02;
        b.beliefs[bk] = clamp(b.beliefs[bk]! + d, -1, 1);
      }
      this.setEmotion(a, "anger", 0.4); this.setEmotion(b, "anger", 0.4);
      this.drama.onDispute(a, b, 1, bk ? T.disputeWhy(T.belief[bk]!) : undefined); // drama: grudge / feud
      this.story(`disput:${this.pair(a, b)}:${bk ?? s.topic}`, 12, "conflict", T.quarrel(a.info.name, b.info.name, this.placeOf(a), about), [a.info.id, b.info.id]);
    } else if (s.outcome === "trost") {
      this.setRel(b, a, (b.rel[a.info.id] ?? 0) + 0.06); this.setRel(a, b, (a.rel[b.info.id] ?? 0) + 0.06);
      const sad = a.mournUntil > this.T || NEG.includes(a.emotion) ? a : b, other = sad === a ? b : a;
      sad.mood = Math.min(1, sad.mood + 0.1);
      this.drama.onAmity(a, b); // drama
      this.story(`trost:${other.info.id}:${sad.info.id}`, 20, "misc", T.comforts(other.info.name, sad.info.name), [other.info.id, sad.info.id]);
    }
    const first = s.lines.find((l) => l.who === "a")?.text;
    const label = T.outcome[s.outcome]!;
    // small talk is cheap, quarrels and comfort are not, and a talk of love or jealousy sticks
    const romantic = s.topic === "love" || s.topic === "courtship" || s.topic === "jealousy" || s.topic === "romance";
    const talkImp = romantic && s.outcome !== "neutral" ? IMP.love : romantic ? IMP.medium : s.outcome === "streit" || s.outcome === "trost" ? IMP.medium : IMP.minor;
    this.remember(a, T.talkedA(b.info.name, about, label, first), talkImp);
    this.remember(b, T.talkedB(a.info.name, about, label), talkImp);
  }
  /** short place phrase (in the world's language) for where an agent is ("at the market", "outside Berger House", …) */
  placeOf(a: Agent): string {
    const b = a.inside ? this.bById.get(a.inside) : this.buildings
      .map((x) => ({ x, d: Math.hypot(x.x + x.w / 2 - a.x, x.y + x.h / 2 - a.y) }))
      .filter((o) => o.d < Math.max(o.x.w, o.x.h) / 2 + 2.5).sort((p, q) => p.d - q.d)[0]?.x;
    if (Math.hypot(PLAZA.x - a.x, PLAZA.y - a.y) < 4) return T.placePlaza;
    if (!b) return this.land.placeName(a) /* [Land] */ ?? (this.map.terrain[Math.floor(a.y) * this.map.width + Math.floor(a.x)] === "field" ? T.placeField : T.placeUnderway);
    return b.kind === "house" ? T.placeHouse(b.name) : T.placeAt[b.kind] ?? T.placeVillage;
  }
  insideCount(id: string) { let n = 0; for (const x of this.agents.values()) if (x.alive && x.inside === id) n++; return n; }

  arrivalStory(a: Agent, t: Task) {
    const r = this.rng, name = a.info.name, f = a.info.sex === "f";
    const b = t.enter ? this.bById.get(t.enter) : undefined;
    if (t.kind === "pray" && a.needs.faith > 0.6 && a.info.job !== "priest" && r.chance(0.5)) {
      const pr = this.priests[0];
      this.story(`rat:${a.info.id}`, 6, "misc", T.seeksCounsel(name, pr?.info.name), [a.info.id, ...(pr ? [pr.info.id] : [])]);
    } else if (t.kind === "drink" && t.worry && r.chance(0.5)) {
      this.story(`sorgen:${a.info.id}`, 8, "misc", T.drownsSorrows(name, f), [a.info.id]);
    }
    if (b?.kind === "tavern") {
      const n = this.insideCount(b.id);
      if (n >= 6) this.story("gasthaus", 1, "festival", T.fullInn(b.name, n), [a.info.id]);
    }
    if (b?.kind === "church" && this.isSunday()) {
      const n = this.insideCount(b.id);
      if (n >= 10) this.story("gottesdienst", 1, "event", T.sundayService(n, this.priests[0]?.info.name), []);
    }
    if (t.activity === "exploring" && a.needs.curiosity > 0.4 && r.chance(0.2) && t.intentDo)
      this.story(`erkundet:${a.info.id}`, 10, "misc", T.explorerStory(name, t.intentDo), [a.info.id]);
  }

  dailyStories() {
    const r = this.rng;
    const d = this.dayAbs();
    for (const [k, until] of this.storyCool) if (until < this.T) this.storyCool.delete(k);
    if (d > 0 && d % 90 === 0) {
      this.story(`saison:${d}`, 1, "event", T.season[this.season()], [], 0);
    }
    const adults = this.living().filter((a) => this.age(a) >= 14);
    r.shuffle(adults);
    for (const a of adults) {
      const f = a.info.sex === "f";
      if (a.mood < -0.55 && r.chance(0.3))
        this.story(`truebsal:${a.info.id}`, 12, "misc", T.downcast(a.info.name), [a.info.id]);
      else if (a.mood > 0.75 && r.chance(0.12))
        this.story(`froh:${a.info.id}`, 20, "misc", T.happy(a.info.name), [a.info.id]);
      else if (a.shown !== a.emotion && NEG.includes(a.emotion) && a.intensity > 0.45 && r.chance(0.25))
        this.story(`maske:${a.info.id}`, 20, "misc", T.masked(a.info.name, EMOTION_LABEL[a.shown], EMOTION_LABEL[a.emotion], f), [a.info.id], 0);
    }
  }

  // ------------------------------------------------------------ chronicle / memory
  /** `only`: just these agents learn of it (secrets, rumours); otherwise the involved, their households and nearby witnesses */
  addChron(kind: ChronicleEntry["kind"], text: string, agentIds: string[], witnessRadius = 6, only?: string[]) {
    const t = this.time();
    const e: ChronicleEntry & { id: number } = { id: this.nextChron++, year: t.year, day: t.day, text, agentIds, kind };
    this.chronicle.push(e);
    if (this.chronicle.length > 600) this.chronicle.shift();
    this.outbox.push({ type: "chronicle", entry: { year: e.year, day: e.day, text, agentIds, kind } });
    // who knows about it? the involved, their households, and nearby witnesses
    const involved = agentIds.map((id) => this.agents.get(id)).filter(Boolean) as Agent[];
    if (only) { for (const id of only) { const a = this.agents.get(id); if (a?.alive) this.learn(a, e.id); } return e; }
    for (const a of this.living()) {
      const sees = involved.includes(a)
        || involved.some((i) => i.info.homeId === a.info.homeId)
        || involved.some((i) => !a.inside && !i.inside && Math.hypot(i.x - a.x, i.y - a.y) < witnessRadius);
      if (sees) this.learn(a, e.id);
    }
    return e;
  }
  learn(a: Agent, newsId: number) {
    if (a.knows.includes(newsId)) return false;
    a.knows.push(newsId);
    if (a.knows.length > 40) a.knows.shift();
    return true;
  }
  /** write a memory: `importance` 0–100 (see IMP in memory.ts), a strong feeling at the time adds up to 10, a little jitter keeps scores apart */
  remember(a: Agent, text: string, importance: number = IMP.medium) {
    const t = this.time();
    if (a.memories[0]?.text.endsWith(text)) return; // no repetition
    const feeling = a.emotion !== "calm" ? a.intensity * 10 : 0;
    const imp = Math.max(0, Math.min(100, importance + feeling)) + this.rng.next() * 0.9;
    insertMemory(a.memories, { text: T.memoryPrefix(t.year, t.day) + text, importance: Math.min(100, imp), createdAt: this.T }, this.T);
  }

  setEmotion(a: Agent, e: Emotion, intensity: number) {
    // stronger feelings override weaker ones
    const same = e === a.emotion;
    if (!same && intensity < a.intensity * 0.7 && a.emotion !== "calm") return;
    a.emotion = e;
    a.intensity = clamp(same ? Math.max(intensity, a.intensity) : intensity);
    // pretending: proud/stubborn, unsociable people hide negative feelings
    const t = a.info.temperament;
    const pBase = a.maskBias !== undefined ? 0.05 + 0.7 * a.maskBias : 0.1 + 0.45 * t.stubbornness * (1 - t.sociability);
    const pretend = NEG.includes(e) && intensity > 0.3 && this.rng.chance(pBase);
    a.shown = pretend ? (this.rng.chance(0.7) ? "calm" : "joy") : e;
  }

  // ------------------------------------------------------------ tasks & movement
  mkTask(t: Task): Task { return t; }

  assign(a: Agent, t: Task) {
    a.task = t;
    a.path = []; a.pathIdx = 0;
    if (a.convId !== undefined && t.kind !== "talk") this.endConv(a.convId);
    const dest = t.dest;
    if (!dest) { this.arrive(a); return; }
    // already there (e.g. staying in the same building)
    if (t.enter && a.inside === t.enter) { this.arrive(a); return; }
    if (a.inside) { const b = this.bById.get(a.inside); if (b) { a.x = b.door.x + 0.5; a.y = b.door.y + 0.5; } a.inside = undefined; }
    const ok = this.planPath(a, dest, !t.enter);
    if (!ok) { this.arrive(a); return; }
    a.phase = "walk";
  }

  planPath(a: Agent, dest: Pt, offset: boolean, cost: (i: number) => number = this.walkCost) {
    const W = this.map.width;
    let sx = Math.floor(a.x), sy = Math.floor(a.y);
    if (!this.walkable(sy * W + sx)) { const n = this.nearestWalkable(sx, sy); sx = n.x; sy = n.y; }
    let gx = dest.x, gy = dest.y;
    if (!this.walkable(gy * W + gx)) { const n = this.nearestWalkable(gx, gy); gx = n.x; gy = n.y; }
    const p = astar(W, this.map.height, cost, sy * W + sx, gy * W + gx, 1);
    if (!p) return false;
    a.pathOffset = offset;
    a.path = p.slice(1).map((i) => ({ x: (i % W) + 0.5 + a.ox, y: Math.floor(i / W) + 0.5 + a.oy }));
    if (!offset && a.path.length) { const last = a.path[a.path.length - 1]!; last.x = gx + 0.5; last.y = gy + 0.5; }
    if (!a.path.length) a.path = [{ x: gx + 0.5 + (offset ? a.ox : 0), y: gy + 0.5 + (offset ? a.oy : 0) }];
    a.pathIdx = 0;
    return true;
  }

  nearestWalkable(x: number, y: number): Pt {
    const W = this.map.width, H = this.map.height;
    for (let r = 0; r < 20; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      if (this.walkable(ny * W + nx)) return { x: nx, y: ny };
    }
    return { x, y };
  }

  arrive(a: Agent) {
    const t = a.task!;
    a.phase = "do";
    a.path = []; a.pathIdx = 0;
    a.moving = false;
    t.until = this.T + t.duration;
    if (t.enter) {
      const b = this.bById.get(t.enter);
      if (b) { a.inside = b.id; a.x = b.door.x + 0.5; a.y = b.door.y + 0.5; a.facing = "n"; }
    }
    if (t.wander) t.wander.next = this.T + this.rng.range(2, 10);
    this.arrivalStory(a, t);
  }

  /** [Avoid] walkers sidestep people near their path (keep right); the offset eases in and out and never enters water or buildings */
  avoidPeople(dt: number) {
    const R = 0.6, MAX = 0.5, W = this.map.width, WAIT_MAX = 1;
    const people = [...this.agents.values()].filter((a) => a.alive && !a.inside);
    const k = 1 - Math.exp(-4 * dt);
    this.occ.clear();
    for (const b of people) { const i = Math.floor(b.y) * W + Math.floor(b.x); this.occ.set(i, (this.occ.get(i) ?? 0) + 1); }
    for (const a of people) {
      const p = a.phase === "walk" && a.pathIdx < a.path.length ? a.path[a.pathIdx] : undefined;
      if (!p) {
        a.wait = false; a.waitT = 0;
        if (a.av) { a.av.x *= 1 - k; a.av.y *= 1 - k; if (Math.hypot(a.av.x, a.av.y) < 1e-3) a.av = undefined; }
        continue;
      }
      let hx = p.x - a.x, hy = p.y - a.y;
      const hl = Math.hypot(hx, hy);
      if (hl < 1e-3) continue;
      hx /= hl; hy /= hl;
      const nx = -hy, ny = hx; // right-hand side of the walking direction
      const last = a.pathIdx === a.path.length - 1;
      // people in front of us (or beside us) are the ones a sidestep must not run into
      const ahead = people.filter((b) => b !== a && Math.hypot(b.x - a.x, b.y - a.y) < 1.5 && (b.x - a.x) * hx + (b.y - a.y) * hy > -0.2);
      let lat = 0;
      for (const b of ahead) {
        const dx = a.x - b.x, dy = a.y - b.y, d = Math.hypot(dx, dy);
        if (d >= R) continue;
        const side = dx * nx + dy * ny;
        const s = Math.abs(side) < 1e-3 ? (a.info.id < b.info.id ? 1 : -1) : Math.sign(side);
        lat += s * (R - d);
      }
      lat = Math.max(-MAX, Math.min(MAX, lat));
      // a candidate offset is valid when its path stays clear of everyone ahead and on dry land
      const clear = (ox: number, oy: number) => {
        const tx = last ? p.x : p.x + ox, ty = last ? p.y : p.y + oy;
        if (!this.walkable(Math.floor(ty) * W + Math.floor(tx))) return false;
        return ahead.every((b) => [0.5, 1].every((f) => Math.hypot(a.x + (tx - a.x) * f - b.x, a.y + (ty - a.y) * f - b.y) >= R));
      };
      const cands: [number, number][] = [[nx * lat, ny * lat], [0, 0], [-nx * lat, -ny * lat], [nx * MAX, ny * MAX], [-nx * MAX, -ny * MAX]];
      const ok = cands.find(([ox, oy]) => clear(ox, oy));
      let tx = 0, ty = 0;
      if (ok) { [tx, ty] = ok; a.wait = false; a.waitT = 0; }
      else {
        a.waitT = (a.waitT ?? 0) + dt;
        // no clear sidestep: re-plan the whole route around the crowded tiles (at most every half village minute)
        if (!last && (a.replanAt ?? 0) <= this.T) {
          a.replanAt = this.T + 0.5;
          const end = a.path[a.path.length - 1]!;
          const dest = { x: Math.floor(end.x), y: Math.floor(end.y) };
          this.planPath(a, dest, a.pathOffset ?? false, (i) => { const c = this.walkCost(i); return isFinite(c) ? c + 4 * (this.occ.get(i) ?? 0) : c; });
        }
        if (a.waitT < WAIT_MAX) a.wait = true; // stand and let them pass
        else { a.wait = false; a.waitT = 0; } // waited long enough: go on
      }
      const cur = a.av ?? { x: 0, y: 0 };
      cur.x += (tx - cur.x) * k; cur.y += (ty - cur.y) * k;
      a.av = cur;
    }
  }

  /** move along path; returns true when path finished */
  move(a: Agent, dt: number): boolean {
    let dist = WALK_SPEED * dt * this.speedAt(a.x, a.y) * this.ageSpeed(a);
    while (dist > 0 && a.pathIdx < a.path.length) {
      const p = a.path[a.pathIdx]!;
      const last = a.pathIdx === a.path.length - 1;
      const ax = !last && a.av ? a.av.x : 0, ay = !last && a.av ? a.av.y : 0; // [Avoid] sidestep, not on the final spot
      const dx = p.x + ax - a.x, dy = p.y + ay - a.y;
      const d = Math.hypot(dx, dy);
      if (d > 1e-6) a.facing = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "e" : "w") : (dy > 0 ? "s" : "n");
      if (d <= dist) { a.x = p.x; a.y = p.y; dist -= d; a.pathIdx++; }
      else { a.x += (dx / d) * dist; a.y += (dy / d) * dist; dist = 0; }
    }
    a.moving = a.pathIdx < a.path.length;
    return !a.moving;
  }
  ageSpeed(a: Agent) { const g = this.age(a); return g < 3 ? 0.5 : g < 15 ? 1.1 : g > 70 ? 0.7 : g > 60 ? 0.85 : 1; }

  // ------------------------------------------------------------ decisions
  decide(a: Agent) {
    const r = this.rng;
    const t = a.info.temperament;
    const n = a.needs;
    const h = this.hour();
    const age = this.age(a);
    const home = this.bById.get(a.info.homeId) ?? this.buildings.find((b) => b.kind === "tavern")!;
    const byKind = (k: BuildingKind) => this.buildings.find((b) => b.kind === k);
    const inside = (b: Building, activity: Activity, duration: number, intentWalk: string, intentDo: string, extra: Partial<Task> = {}): Task =>
      ({ kind: extra.kind ?? activity, activity, duration, intentWalk, intentDo, dest: b.door, enter: b.id, ...extra });
    const outside = (tiles: Pt[], activity: Activity, duration: number, intentWalk: string, intentDo: string, extra: Partial<Task> = {}): Task => {
      const dest = tiles.length ? r.pick(tiles) : this.nearestWalkable(Math.floor(a.x), Math.floor(a.y));
      return { kind: extra.kind ?? activity, activity, duration, intentWalk, intentDo, dest, wander: { tiles: tiles.length ? tiles : [dest], next: 0 }, ...extra };
    };
    const near = (c: Pt, rad: number, list: Pt[]) => list.filter((p) => Math.abs(p.x - c.x) <= rad && Math.abs(p.y - c.y) <= rad);
    const wake = 6 + a.chrono * 0.75 - t.anxiety * 0.3;
    const sleepAt = 21.5 + a.chrono * 0.75 + t.sociability * 0.5;
    const minutesUntil = (hour: number) => { let d = (hour - h) * 60; if (d <= 0) d += MINUTES_PER_DAY; return d; };

    // babies and toddlers stay home
    if (age < 3) {
      const night = h >= 20 || h < 7;
      return this.assign(a, inside(home, night ? "sleeping" : "idle", night ? minutesUntil(7) : r.range(40, 120), "", night ? T.i.cradle : T.i.crawl));
    }

    // storm: seek shelter
    if (this.stormUntil > this.T) {
      const homeD = Math.hypot(home.door.x - a.x, home.door.y - a.y);
      const shelter = homeD < 14 ? home : this.buildings.filter((b) => b.kind !== "graveyard" && b.kind !== "well" && b.kind !== "market")
        .sort((p, q) => Math.hypot(p.door.x - a.x, p.door.y - a.y) - Math.hypot(q.door.x - a.x, q.door.y - a.y))[0]!;
      if (t.anxiety > 0.5) this.setEmotion(a, "fear", 0.3 + t.anxiety * 0.5);
      return this.assign(a, inside(shelter, "idle", Math.max(10, this.stormUntil - this.T), T.i.stormWalk, T.i.stormDo(shelter.name), { kind: "shelter", noTalk: true }));
    }

    if (this.life.preDecide(a)) return; // [Life] feasts, festivals, night watch
    if (this.smithy.preDecide(a)) return; // [Smithy] night watch at the burning charcoal stack
    if (this.seelen.preDecide(a)) return; // [Angel/Demon] the peddler avoids the Sunday service
    if (this.gilden.preDecide(a)) return; // [Guilds] cellar meeting, Collegium session, guild evening
    if (this.naehe.preDecide(a)) return; // [Romance] off to a date with the sweetheart / secret lover

    // sleep
    const night = h >= sleepAt || h < wake;
    if (night || n.energy < 0.12) {
      return this.assign(a, inside(home, "sleeping", night ? minutesUntil(wake) : 120, T.i.goSleep, T.i.sleep, { kind: "sleep", noTalk: true }));
    }

    // festival
    if (this.festivalUntil > this.T && (t.sociability > 0.25 || r.chance(0.5))) {
      const act: Activity = age >= 16 && r.chance(0.4) ? "drinking" : r.chance(0.5) ? "talking" : "idle";
      this.setEmotion(a, "joy", 0.5 + t.sociability * 0.4);
      return this.assign(a, outside(this.tiles.plaza, act, r.range(30, 90), T.i.festivalWalk, age < 15 ? T.i.festivalKid : T.i.festivalAdult, { kind: "festival" }));
    }

    // moral dilemma: found purse
    if (a.dilemma) return this.handleDilemma(a);

    // mourning
    if (a.mournUntil > this.T && r.chance(0.35) && this.tiles.graveyard.length) {
      return this.assign(a, outside(this.tiles.graveyard, "mourning", r.range(30, 70), T.i.mournWalk, T.i.mourn(this.firstById(a.mournFor)), { kind: "mourn" }));
    }

    // hunger
    if (n.hunger > 0.55) {
      const tavern = byKind("tavern");
      const lunch = (h > 11 && h < 14) || (h > 18 && h < 20.5);
      if (tavern && lunch && age >= 16 && a.coins >= 2 && r.chance(t.sociability * 0.6)) {
        return this.assign(a, inside(tavern, "eating", r.range(35, 60), T.i.eatInnWalk, T.i.eatInnDo, { kind: "eat", onDone: (x) => { x.coins -= 2; this.eat(x); } }));
      }
      return this.assign(a, inside(home, "eating", r.range(20, 40), T.i.eatHomeWalk, T.i.eatHomeDo, { kind: "eat", onDone: (x) => this.eat(x) }));
    }

    // conscience / faith unrest → church
    const church = byKind("church");
    if (church && n.faith > 0.65 && a.info.job !== "priest") {
      if (this.ai?.faith(a)) return;
      const toTavern = a.beliefs.Glaube! < -0.3 && byKind("tavern");
      if (toTavern) return this.assign(a, inside(byKind("tavern")!, "drinking", r.range(40, 90), T.i.distractWalk, T.i.drownRule(a.info.sex === "f"), { kind: "drink", worry: true, onDone: (x) => { x.needs.faith = clamp(x.needs.faith - 0.25); x.coins -= 1; } }));
      return this.assign(a, inside(church, "praying", r.range(40, 80), T.i.counselWalk, T.i.prayDo, { kind: "pray" }));
    }
    // Sunday service
    if (church && this.isSunday() && h >= 8.5 && h < 10.5 && r.chance(0.25 + 0.6 * (a.beliefs.Glaube! + 1) / 2)) {
      return this.assign(a, inside(church, "praying", Math.max(20, (11 - h) * 60), T.i.sundayWalk, T.i.sundayDo, { kind: "pray" }));
    }

    if (this.entw.preWork(a)) return; // [Development] young apprentices at school in the morning, communal work, visiting scholars
    // work / school
    const job = a.info.job;
    const workday = !this.isSunday();
    const workPlace = a.workId ? this.bById.get(a.workId) : undefined;
    if (job === "child") {
      const school = byKind("school");
      if (school && workday && age >= 6 && h >= 7.8 && h < 13) {
        return this.assign(a, inside(school, "learning", Math.max(15, (13 - h) * 60), T.i.schoolWalk, T.i.schoolDo, { kind: "school" }));
      }
      if (this.freizeit.childPlay(a)) return; // [Leisure] tag, hide-and-seek, marbles
      const play = near(home.door, 5, [...this.tiles.plaza, ...this.tiles.meadow, ...this.tiles.river].concat(this.neighbourTiles(home.door, 3)));
      if (r.chance(0.3 + t.curiosity * 0.4)) return this.assign(a, outside(play.length ? play : this.tiles.plaza, "idle", r.range(30, 80), T.i.playWalk, T.i.playDo, { kind: "play" }));
      return this.assign(a, inside(home, "idle", r.range(30, 60), T.i.goHome, T.i.playHomeDo));
    }
    const workStart = job === "innkeeper" ? 10 : job === "baker" ? 5.5 : 7;
    const workEnd = job === "innkeeper" ? 23 : job === "teacher" ? 13.5 : job === "baker" ? 14 : 17;
    const inWork = workday && h >= workStart && h < workEnd && job !== "elder";
    if (inWork && workPlace && r.chance(0.9 - (n.curiosity > 0.8 ? 0.3 : 0))) {
      return this.assign(a, this.workTask(a, workPlace, workEnd));
    }

    // free time: maybe test a hunch / practise a conviction (knowledge as a process)
    if (this.figures.decide(a)) return; // [Figures] everyday role of a special figure
    if (this.know.maybeTest(a)) return;
    // the AI (JEV) may choose; otherwise rules
    if (this.gilden.freeTime(a)) return; // [Guilds] build the Collegium's tower
    if (this.entw.freeTime(a)) return; // [Development] volunteer at the council's project
    if (this.wesen.freeTime(a)) return; // [Being] pray / build at the altar
    if (this.wohnen.freeTime(a)) return; // [Housing] lend a hand at a construction site
    if (this.life.freeTime(a)) return; // [Life] a step towards a life goal
    if (this.land.freeTime(a)) return; // [Land] gathering / fishing trips
    if (this.freizeit.freeTime(a)) return; // [Leisure] varied leisure (skittles, dancing, storytelling evenings, …)
    if (this.ai?.leisure(a)) return;
    return this.leisure(a);
  }

  /** helpers shared by decide() and the AI choice handlers */
  taskHelpers(a: Agent) {
    const r = this.rng;
    const inside = (b: Building, activity: Activity, duration: number, intentWalk: string, intentDo: string, extra: Partial<Task> = {}): Task =>
      ({ kind: extra.kind ?? activity, activity, duration, intentWalk, intentDo, dest: b.door, enter: b.id, ...extra });
    const outside = (tiles: Pt[], activity: Activity, duration: number, intentWalk: string, intentDo: string, extra: Partial<Task> = {}): Task => {
      const dest = tiles.length ? r.pick(tiles) : this.nearestWalkable(Math.floor(a.x), Math.floor(a.y));
      return { kind: extra.kind ?? activity, activity, duration, intentWalk, intentDo, dest, wander: { tiles: tiles.length ? tiles : [dest], next: 0 }, ...extra };
    };
    const byKind = (k: BuildingKind) => this.buildings.find((b) => b.kind === k);
    const home = this.bById.get(a.info.homeId) ?? this.buildings.find((b) => b.kind === "tavern")!;
    return { inside, outside, byKind, home };
  }

  friendsOf(a: Agent, n: number): Agent[] {
    return Object.entries(a.rel).filter(([id, v]) => v > 0.1 && this.agents.get(id)?.alive && id !== a.info.id)
      .sort((p, q) => q[1] - p[1]).slice(0, n).map(([id]) => this.agents.get(id)!);
  }

  workHours(a: Agent) {
    const job = a.info.job, h = this.hour();
    const workStart = job === "innkeeper" ? 10 : job === "baker" ? 5.5 : 7;
    const workEnd = job === "innkeeper" ? 23 : job === "teacher" ? 13.5 : job === "baker" ? 14 : 17;
    return { workEnd, inWork: !this.isSunday() && h >= workStart && h < workEnd && job !== "elder" && job !== "child" };
  }

  /** free-time options for the decision model (key → description in the world's language) */
  leisureOptions(a: Agent): Record<string, string> {
    const h = this.hour(), age = this.age(a);
    const L = T.leisure;
    const o: Record<string, string> = {};
    if (this.workHours(a).inWork && a.workId) o.work = L.work!;
    if (h < 19) o.explore = L.explore!;
    if (age >= 16 && a.coins > 0 && h >= 11) o.tavern = L.tavern!;
    o.church = L.church!;
    if (this.friendsOf(a, 1).length) o.visit = L.visit!;
    o.plaza = L.plaza!;
    o.home_out = L.home_out!;
    o.home = L.home!;
    return o;
  }

  /** free time: `choice` from the AI, or undefined → the original rule-based choice */
  leisure(a: Agent, choice?: string, friendId?: string) {
    const r = this.rng;
    const t = a.info.temperament;
    const n = a.needs;
    const h = this.hour();
    const age = this.age(a);
    const job = a.info.job;
    const { inside, outside, byKind, home } = this.taskHelpers(a);
    const church = byKind("church");
    const tavern = byKind("tavern");
    const exploreTask = () => {
      const pool = this.land.explorePool(a) /* [Land] to the edge of the known land */ ?? r.weighted([this.tiles.forest, this.tiles.river, this.tiles.hills, this.tiles.meadow], (l) => l.length ? 1 : 0);
      return this.assign(a, outside(pool.length ? pool.slice() : this.tiles.meadow, "exploring", r.range(40, 100), T.i.exploreWalk, T.i.exploreDo, { kind: "explore", onDone: (x) => this.tryDiscover(x) }));
    };
    const tavernTask = () => this.assign(a, inside(tavern!, "drinking", r.range(50, 140), T.i.innWalk, T.i.innDo, { kind: "drink", onDone: (x) => { x.coins -= 1; x.needs.social = clamp(x.needs.social - 0.4); } }));
    const plazaTask = () => this.assign(a, outside(this.tiles.plaza, "idle", r.range(25, 70), T.i.plazaWalk, T.i.plazaDo, { kind: "plaza" }));
    const visitTask = (friend: Agent) => {
      const fh = this.bById.get(friend.info.homeId);
      if (!fh) return false;
      this.assign(a, outside(this.neighbourTiles(fh.door, 2), "idle", r.range(20, 50), T.i.visitWalk(this.first(friend)), T.i.visitDo(this.first(friend)), { kind: "visit" }));
      return true;
    };
    const homeOutTask = () => this.assign(a, outside(this.neighbourTiles(home.door, 3), "idle", r.range(20, 50), T.i.goHome, T.i.homeOutDo, { kind: "home_out" }));
    const homeTask = () => this.assign(a, inside(home, "idle", r.range(30, 80), T.i.goHome, T.i.homeDo, { kind: "home" }));

    if (choice) {
      switch (choice) {
        case "work": { const wp = a.workId ? this.bById.get(a.workId) : undefined; if (wp) return this.assign(a, this.workTask(a, wp, this.workHours(a).workEnd)); break; }
        case "explore": return exploreTask();
        case "tavern": if (tavern && a.coins > 0) return tavernTask(); break;
        case "church": if (church) return this.assign(a, inside(church, "praying", r.range(30, 60), T.i.churchWalk, T.i.churchDo, { kind: "pray" })); break;
        case "visit": {
          const f = (friendId ? this.agents.get(friendId) : undefined) ?? this.friendsOf(a, 1)[0];
          if (f?.alive && visitTask(f)) return;
          break;
        }
        case "plaza": return plazaTask();
        case "home_out": return homeOutTask();
        case "home": return homeTask();
      }
    }

    // ---- rules (original behaviour)
    // curiosity
    if (n.curiosity > 0.6 && n.hunger < 0.5 && r.chance(0.4 + t.curiosity * 0.5)) return exploreTask();
    // evening & leisure
    if (tavern && age >= 16 && h >= 17 && n.social > 0.3 && r.chance(t.sociability * 0.8) && a.coins > 0) return tavernTask();
    const roll = r.next();
    if (roll < 0.3 + t.sociability * 0.3) return plazaTask();
    if (roll < 0.55 && church && job === "elder") {
      return this.assign(a, inside(church, "praying", r.range(30, 60), T.i.churchWalk, T.i.churchDo));
    }
    if (roll < 0.7) {
      const friendIdR = Object.entries(a.rel).filter(([id, v]) => v > 0.3 && this.agents.get(id)?.alive).sort((p, q) => q[1] - p[1])[0]?.[0];
      const friend = friendIdR ? this.agents.get(friendIdR) : undefined;
      if (friend && visitTask(friend)) return;
    }
    if (roll < 0.85) return homeOutTask();
    return homeTask();
  }

  /** restless conscience: AI choice (church / tavern / friend / home) or rules */
  faithChoice(a: Agent, choice?: string, friendId?: string) {
    const r = this.rng;
    const { inside, outside, byKind, home } = this.taskHelpers(a);
    const church = byKind("church"), tavern = byKind("tavern");
    const f = a.info.sex === "f";
    if (choice === "tavern" && tavern)
      return this.assign(a, inside(tavern, "drinking", r.range(40, 90), T.i.distractWalk, T.i.drown(f), { kind: "drink", worry: true, onDone: (x) => { x.needs.faith = clamp(x.needs.faith - 0.25); x.coins -= 1; } }));
    if (choice === "home")
      return this.assign(a, inside(home, "idle", r.range(40, 90), T.i.broodWalk, T.i.broodDo, { kind: "brood", onDone: (x) => { x.needs.faith = clamp(x.needs.faith - 0.15); } }));
    if (choice === "friend" && friendId) {
      const fr = this.agents.get(friendId);
      const fh = fr?.alive ? this.bById.get(fr.info.homeId) : undefined;
      if (fr && fh) return this.assign(a, outside(this.neighbourTiles(fh.door, 2), "talking", r.range(30, 60), T.i.confideWalk(this.first(fr)), T.i.confideDo(this.first(fr)), { kind: "confide", onDone: (x) => { x.needs.faith = clamp(x.needs.faith - 0.3); this.setRel(x, fr, (x.rel[fr.info.id] ?? 0) + 0.05); } }));
    }
    if (choice === "church" && church)
      return this.assign(a, inside(church, "praying", r.range(40, 80), T.i.counselWalk, T.i.prayDo, { kind: "pray" }));
    // rules
    const toTavern = a.beliefs.Glaube! < -0.3 && tavern;
    if (toTavern) return this.assign(a, inside(tavern!, "drinking", r.range(40, 90), T.i.distractWalk, T.i.drownRule(f), { kind: "drink", worry: true, onDone: (x) => { x.needs.faith = clamp(x.needs.faith - 0.25); x.coins -= 1; } }));
    return this.assign(a, inside(church!, "praying", r.range(40, 80), T.i.counselWalk, T.i.prayDo, { kind: "pray" }));
  }

  /** a gives part of what it has to a hungry b (AI decision on scarcity) */
  share(a: Agent, b: Agent) {
    const amount = Math.min(Math.round(a.coins * 0.3), 10);
    a.coins -= amount; b.coins += amount;
    b.needs.hunger = clamp(b.needs.hunger - 0.35);
    this.setRel(b, a, (b.rel[a.info.id] ?? 0) + 0.3);
    this.setRel(a, b, (a.rel[b.info.id] ?? 0) + 0.1);
    this.setEmotion(b, "joy", 0.6);
    a.needs.faith = clamp(a.needs.faith - 0.2);
    this.remember(a, T.sharedA(b.info.name));
    this.remember(b, T.sharedB(a.info.name));
    this.story(`teilen:${a.info.id}`, 10, "event", T.sharedStory(a.info.name, b.info.name), [a.info.id, b.info.id]);
  }

  /** reaction of an established villager to a newcomer (AI decision) */
  reactToStranger(a: Agent, s: Agent, helps: boolean) {
    if (helps) {
      this.setRel(s, a, (s.rel[a.info.id] ?? 0) + 0.35);
      this.setRel(a, s, (a.rel[s.info.id] ?? 0) + 0.2);
      this.remember(a, T.helpedA(s.info.name));
      this.remember(s, T.helpedB(a.info.name));
      this.story(`hilft:${s.info.id}`, 30, "arrival", T.helpedStory(a.info.name, s.info.name, a.info.sex === "f", s.info.sex === "f"), [a.info.id, s.info.id]);
    } else {
      this.setRel(a, s, (a.rel[s.info.id] ?? 0) - 0.15);
      this.remember(a, T.distrust(s.info.name));
    }
  }

  /** keep both partners talking while the LLM writes their dialogue (real ms → village minutes, ≤ 60) */
  holdConv(id: number, realMs: number) {
    const c = this.convs.get(id);
    if (!c) return;
    const until = this.T + clamp((realMs / 1000) * Math.max(1, this.speed) / REAL_SECONDS_PER_VILLAGE_MINUTE, 2, 95); // [Village dialogue] cap was 60
    for (const pid of [c.a, c.b]) {
      const p = this.agents.get(pid);
      if (p?.task?.kind === "talk" && p.convId === id) p.task.until = Math.max(p.task.until ?? 0, until);
    }
  }

  /** an LLM dialogue arrived: give the conversation enough time for all lines */
  extendConv(id: number, lines: number) {
    const c = this.convs.get(id);
    if (!c) return;
    c.idx = 0;
    const until = this.T + lines * this.linePace() + 1;
    for (const pid of [c.a, c.b]) {
      const p = this.agents.get(pid);
      if (p?.task?.kind === "talk" && p.convId === id) p.task.until = Math.max(p.task.until ?? 0, until);
    }
  }
  /** village minutes between dialogue lines: ≈2.6 s real (readable bubbles), 1.2 … 3 minutes */
  linePace() { return clamp((5.2 * Math.max(1, this.speed)) / REAL_SECONDS_PER_VILLAGE_MINUTE, 1.2, 4); } // speech bubbles held twice as long (owner's wish 2026-12-19)

  neighbourTiles(c: Pt, rad: number): Pt[] {
    const out: Pt[] = [];
    const W = this.map.width;
    for (let dy = -rad; dy <= rad; dy++) for (let dx = -rad; dx <= rad; dx++) {
      const x = c.x + dx, y = c.y + dy;
      if (x < 0 || y < 0 || x >= W || y >= this.map.height) continue;
      if (this.walkable(y * W + x)) out.push({ x, y });
    }
    return out;
  }

  workTask(a: Agent, wp: Building, workEnd: number): Task {
    const r = this.rng;
    const h = this.hour();
    const left = Math.max(15, (workEnd - h) * 60);
    const dur = Math.min(left, r.range(60, 140));
    const season = this.season();
    const near = (c: Pt, rad: number, list: Pt[]) => list.filter((p) => Math.abs(p.x - c.x) <= rad && Math.abs(p.y - c.y) <= rad);
    const inside = (intentWalk: string, intentDo: string, activity: Activity = "working", extra: Partial<Task> = {}): Task =>
      ({ kind: "work", activity, duration: dur, intentWalk, intentDo, dest: wp.door, enter: wp.id, ...extra });
    const ec = this.economy.workTask(a, wp, workEnd); if (ec) return ec; // [Economy] field cycle, mill, bakery, timber, workshops
    const ld = this.land.workTask(a, wp, workEnd); if (ld) return ld; // [Land] clearing, fishing, new fields, quarry
    const sm = this.smithy.workTask(a, wp, workEnd); if (sm) return sm; // [Smithy] charcoal burner, ore mine, forge, wood for the charcoal stack
    const wt = this.wohnen.workTask(a); if (wt) return wt; // [Housing] carpenters/woodcutters at construction sites
    const lt = this.life.workTask(a, wp, workEnd); if (lt) return lt; // [Life] new trades
    const nt = this.entw.workTask(a, wp, workEnd); if (nt) return nt; // [Development] tanner
    switch (a.info.job) {
      case "farmer": {
        if (season === "winter" || r.chance(0.15)) return inside(T.i.farmWalk, T.i.farmDo);
        const mill = this.buildings.find((b) => b.kind === "mill");
        if (season === "autumn" && mill && r.chance(0.25)) {
          return { kind: "work", activity: "working", duration: r.range(10, 20), intentWalk: T.i.grainWalk, intentDo: T.i.grainDo, dest: mill.door, enter: mill.id, carryWalk: "wheat" };
        }
        const fields = near(wp.door, 9, this.tiles.fields);
        const verb = T.i.fieldDo[season];
        const dest = fields.length ? r.pick(fields) : wp.door;
        return { kind: "work", activity: "working", duration: dur, intentWalk: T.i.fieldWalk, intentDo: verb, dest, wander: { tiles: near(dest, 2, fields), next: 0 }, carryDo: season === "autumn" ? "wheat" : undefined };
      }
      case "woodcutter": {
        if (r.chance(0.25)) return inside(T.i.woodWalk, T.i.woodDo, "working", { carryWalk: "wood" });
        const forest = near(wp.door, 12, this.tiles.forest);
        const dest = forest.length ? r.pick(forest) : wp.door;
        return { kind: "work", activity: "working", duration: dur, intentWalk: T.i.forestWalk, intentDo: T.i.forestDo, dest, wander: { tiles: near(dest, 2, this.tiles.forest), next: 0 }, carryWalk: "tools" };
      }
      case "baker": {
        const market = this.buildings.find((b) => b.kind === "market");
        if (market && r.chance(0.2)) return { kind: "work", activity: "trading", duration: r.range(20, 40), intentWalk: T.i.breadWalk, intentDo: T.i.breadDo, dest: market.door, carryWalk: "bread", carryDo: "bread", wander: { tiles: this.neighbourTiles(market.door, 1), next: 0 } };
        return inside(T.i.bakeWalk, T.i.bakeDo);
      }
      case "miller": {
        const bakery = this.buildings.find((b) => b.kind === "bakery");
        if (bakery && r.chance(0.15)) return { kind: "work", activity: "working", duration: r.range(8, 15), intentWalk: T.i.flourWalk, intentDo: T.i.flourDo, dest: bakery.door, enter: bakery.id, carryWalk: "flour" };
        return inside(T.i.millWalk, T.i.millDo);
      }
      case "smith": return inside(T.i.smithWalk, T.i.smithDo);
      case "innkeeper": return inside(T.i.innkeeperWalk, T.i.innkeeperDo);
      case "teacher": return inside(T.i.teacherWalk, T.i.teacherDo);
      case "merchant": {
        if (r.chance(0.12)) {
          const edge = r.chance(0.5) ? this.tiles.eastEdge : this.tiles.westEdge;
          return { kind: "work", activity: "trading", duration: r.range(10, 20), intentWalk: T.i.travelWalk, intentDo: T.i.travelDo, dest: edge, carryWalk: "coins", carryDo: "tools" };
        }
        return { kind: "work", activity: "trading", duration: dur, intentWalk: T.i.marketWalk, intentDo: T.i.marketDo, dest: wp.door, wander: { tiles: this.neighbourTiles(wp.door, 2).filter((p) => this.map.terrain[p.y * this.map.width + p.x] === "plaza"), next: 0 } };
      }
      case "priest": {
        const troubled = this.living().filter((x) => x.needs.faith > 0.6 && x.info.id !== a.info.id && !x.inside);
        if (troubled.length && r.chance(0.35)) {
          const t = r.pick(troubled);
          const hb = this.bById.get(t.info.homeId)!;
          return { kind: "work", activity: "talking", duration: r.range(20, 40), intentWalk: T.i.comfortWalk(this.first(t)), intentDo: T.i.comfortDo(this.first(t)), dest: hb.door, wander: { tiles: this.neighbourTiles(hb.door, 1), next: 0 } };
        }
        if (r.chance(0.2) && this.tiles.graveyard.length) return { kind: "work", activity: "praying", duration: r.range(20, 40), intentWalk: T.i.graveWalk, intentDo: T.i.graveDo, dest: this.rng.pick(this.tiles.graveyard), wander: { tiles: this.tiles.graveyard, next: 0 } };
        return inside(T.i.sermonWalk, T.i.sermonDo, "praying");
      }
      case "scholar": {
        if (r.chance(0.55)) {
          const pool = r.weighted([this.tiles.forest, this.tiles.river, this.tiles.hills, this.tiles.meadow], (l) => (l.length ? 1 : 0));
          return { kind: "explore", activity: "exploring", duration: dur, intentWalk: T.i.herbsWalk, intentDo: T.i.herbsDo, dest: r.pick(pool), wander: { tiles: pool, next: 0 }, onDone: (x) => this.tryDiscover(x), carryDo: "herbs" };
        }
        return inside(T.i.studyWalk, T.i.studyDo, "learning");
      }
      default: return inside(T.i.jobWalk, T.i.jobDo);
    }
  }

  eat(a: Agent) {
    const p = this.land.portion(); // [Land] rations in hard times
    if (this.economy.eat(a, p.food) /* [Economy] meals from the goods, with variety */) a.needs.hunger = p.hunger;
    else { a.needs.hunger = clamp(a.needs.hunger - 0.3); this.setEmotion(a, "fear", 0.5); this.remember(a, T.noFood); }
  }

  /** exploring ends: maybe notice something (knowledge as a process, see knowledge.ts) */
  tryDiscover(a: Agent) { this.know.observe(a, 2); }

  handleDilemma(a: Agent) {
    const d = a.dilemma!;
    const owner = this.agents.get(d.ownerId);
    const t = a.info.temperament;
    const r = this.rng;
    // nonlinear conscience: sigmoid of (conscience − need − numbness); counselling nudges
    const need = clamp(1 - a.coins / 40) * 0.8 + a.needs.hunger * 0.6;
    const share = a.beliefs.Teilen! * 0.5;
    const x = a.info.conscience * 4 - 2 - need * 1.8 - a.numbness * 2 + share + (d.counselled ? 0.6 * Math.sign(this.priestBelief("Teilen") + 0.2) : 0);
    // gut feeling from JEV (asked once per round), shaped by the conscience curve in code
    if (d.aiP === undefined && this.ai?.dilemma(a)) return;
    const counsel = d.counselled ? 0.6 * Math.sign(this.priestBelief("Teilen") + 0.2) : 0;
    const pRight = typeof d.aiP === "number" ? conscienceCurve(d.aiP, a, need, counsel) : 1 / (1 + Math.exp(-x * 1.6));
    const church = this.buildings.find((b) => b.kind === "church");
    const tavern = this.buildings.find((b) => b.kind === "tavern");
    if (!d.counselled && Math.abs(pRight - 0.5) < 0.2) {
      d.counselled = true;
      d.aiP = undefined; // ask again after the counsel
      a.needs.faith = clamp(a.needs.faith + 0.3 * a.info.conscience);
      this.setEmotion(a, "fear", 0.5);
      const toChurch = a.beliefs.Glaube! > -0.2 || !tavern;
      const b = toChurch ? church! : tavern!;
      return this.assign(a, { kind: "counsel", activity: toChurch ? "praying" : "drinking", duration: r.range(30, 60), intentWalk: toChurch ? T.i.purseChurchWalk : T.i.purseTavernWalk, intentDo: toChurch ? T.i.purseChurchDo : T.i.purseTavernDo, dest: b.door, enter: b.id, carryWalk: "coins", noTalk: false });
    }
    a.dilemma = undefined;
    if (r.chance(pRight) && owner?.alive) {
      const hb = this.bById.get(owner.info.homeId)!;
      return this.assign(a, {
        kind: "return_purse", activity: "talking", duration: 10, intentWalk: T.i.purseBackWalk(this.first(owner)), intentDo: T.i.purseBackDo(this.first(owner)),
        dest: hb.door, carryWalk: "coins",
        onDone: (x) => {
          owner.coins += d.amount;
          this.setRel(owner, x, (owner.rel[x.info.id] ?? 0) + 0.4);
          this.setRel(x, owner, (x.rel[owner.info.id] ?? 0) + 0.2);
          this.setEmotion(owner, "joy", 0.8); this.setEmotion(x, "joy", 0.6);
          x.needs.faith = clamp(x.needs.faith - 0.3);
          x.numbness = Math.max(0, x.numbness - 0.05);
          this.remember(x, T.purseReturnedA(owner.info.name));
          this.drama.addRep(x, 0.12); // drama: reputation
          this.remember(owner, T.purseReturnedB(x.info.name));
          this.addChron("event", T.purseReturnedChron(x.info.name, owner.info.name), [x.info.id, owner.info.id]);
        },
      });
    }
    // keeps it
    a.coins += d.amount;
    a.numbness = clamp(a.numbness + 0.15);
    a.needs.faith = clamp(a.needs.faith + 0.45 * a.info.conscience * (1 - a.numbness));
    this.setEmotion(a, a.info.conscience > 0.4 ? "shame" : "joy", 0.4 + a.info.conscience * 0.5);
    this.remember(a, T.purseKept(owner?.info.name, a.info.conscience > 0.5));
    this.addChron("conflict", T.purseKeptChron(a.info.name, owner?.info.name), [a.info.id], 0);
    // the owner notices the loss
    if (owner) { this.setEmotion(owner, "sadness", 0.5); this.remember(owner, T.purseGone); }
    const home = this.bById.get(a.info.homeId)!;
    return this.assign(a, { kind: "hide", activity: "idle", duration: r.range(20, 40), intentWalk: T.i.hideWalk, intentDo: T.i.hideDo, dest: home.door, enter: home.id, carryWalk: "coins", noTalk: true });
  }

  priestBelief(b: Belief) {
    const p = this.living().find((x) => x.info.job === "priest");
    return p ? p.beliefs[b]! : 0;
  }

  // ------------------------------------------------------------ conversations
  tryEncounters(dtMin: number) {
    const avail = this.living().filter((a) => {
      if (a.inside || a.convId !== undefined || a.talkCooldown > this.T || !a.task || a.task.noTalk) return false;
      if (this.age(a) < 4) return false;
      const act = a.phase === "walk" ? "walking" : a.task.activity;
      return ["walking", "idle", "exploring", "working", "trading", "talking", "drinking", "mourning"].includes(act);
    });
    const festival = this.festivalUntil > this.T ? 3 : 1;
    for (let i = 0; i < avail.length; i++) {
      const a = avail[i]!;
      if (a.convId !== undefined) continue;
      for (let j = i + 1; j < avail.length; j++) {
        const b = avail[j]!;
        if (b.convId !== undefined) continue;
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (d > 1.7) continue;
        const ta = a.info.temperament, tb = b.info.temperament;
        const aff = ((a.rel[b.info.id] ?? 0) + (b.rel[a.info.id] ?? 0)) / 2;
        const working = (a.phase === "do" && a.task!.activity === "working") || (b.phase === "do" && b.task!.activity === "working");
        let p = 0.12 * ((ta.sociability + tb.sociability) / 2 + 0.2) * (0.5 + (a.needs.social + b.needs.social) / 2) * (1 + aff) * festival;
        if (working) p *= 0.3;
        if (this.naehe.partnered(a, b)) p *= 2.5; // [Romance] partners talk more
        else p *= this.naehe.encounterBoost(a, b); // [Romance] so do two people who could fall in love
        if (aff < -0.4) p *= 0.3; // enemies avoid each other
        if (this.rng.chance(Math.min(0.9, p * dtMin))) { this.startConv(a, b); break; }
      }
    }
  }

  startConv(a: Agent, b: Agent) {
    const id = this.nextConv++;
    const r = this.rng;
    const conv: Conv = { id, a: a.info.id, b: b.info.id, turn: 0, nextAt: this.T, nextReal: 0, lines: 0, topic: "greeting", aff0: this.mutual(a, b) };
    this.convs.set(id, conv);
    const dur = r.range(4, 9) + (a.info.temperament.sociability + b.info.temperament.sociability) * 3;
    for (const [x, y] of [[a, b], [b, a]] as [Agent, Agent][]) {
      const prev = x.task;
      x.task = {
        kind: "talk", activity: "talking", duration: dur, intentWalk: "", intentDo: T.i.talk(this.first(y)), partner: y.info.id,
        // resume the previous plan afterwards if it was not finished
        onDone: prev && prev.kind !== "talk" && prev.until === undefined ? (z) => { z.task = undefined; this.assign(z, { ...prev, until: undefined }); } : undefined,
      };
      x.phase = "do"; x.path = []; x.pathIdx = 0; x.moving = false;
      x.task.until = this.T + dur;
      x.convId = id;
      const dx = y.x - x.x, dy = y.y - x.y;
      x.facing = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "e" : "w") : (dy > 0 ? "s" : "n");
    }
    if (this.ai) {
      // plan the topic up front (as for line 2) and let the LLM write the whole dialogue
      const plan = this.pickTopic(a, b, { ...conv, lines: 1 });
      const entry = plan.news !== undefined ? this.chronicle.find((e) => e.id === plan.news) : undefined;
      if (plan.idea) conv.idea = plan.idea;
      conv.seed = plan.seed; conv.heat = plan.heat;
      const note = plan.seed !== undefined ? RT.note(RT.seeds[plan.seed].angle, RT.heat[plan.heat ?? 0]!) : undefined;
      this.ai.dialogue(conv, plan.topic, entry ? { id: entry.id, text: entry.text } : undefined, plan.third, plan.idea ? this.know.describeForDialogue(a, plan.idea) : undefined, note);
    }
  }

  /** a talk whose timer ran out waits (both partners) until the last bubble has gone */
  holdTalk(a: Agent, nowReal: number): boolean {
    if (a.task?.kind !== "talk" || a.convId === undefined) return false;
    const c = this.convs.get(a.convId);
    if (!c) return false;
    c.closing = true;
    return nowReal < (c.sayUntil ?? 0);
  }

  endConv(id: number) {
    const c = this.convs.get(id);
    if (!c) return;
    this.convs.delete(id);
    const ca = this.agents.get(c.a), cb = this.agents.get(c.b);
    if (ca?.alive && cb?.alive && c.script) this.dialogueOutcome(ca, cb, c.script);
    if (ca?.alive && cb?.alive && c.aff0 !== undefined && c.lines >= 2) {
      const aff = this.mutual(ca, cb);
      if (aff >= 0.5 && c.aff0 < 0.5)
        this.story(`freund:${this.pair(ca, cb)}`, 40, "misc", T.friends(ca.info.name, cb.info.name), [ca.info.id, cb.info.id]);
      else if (aff <= -0.3 && c.aff0 > -0.3 && (this.drama.onDispute(ca, cb, 0.7), true)) // drama: grudge
        this.story(`zwist:${this.pair(ca, cb)}`, 15, "conflict", T.fellOut(ca.info.name, cb.info.name), [ca.info.id, cb.info.id]);
    }
    if (ca?.alive && cb?.alive && c.lines >= 2) this.naehe.onTalk(ca, cb); // [Romance] two people who like each other may fall in love
    if (c.seed !== undefined && ca?.alive && cb?.alive && c.lines >= 2) this.naehe.seedMemory(ca, cb, c.seed); // [Romance] a talk of love or body matters stays in memory
    for (const pid of [c.a, c.b]) {
      const p = this.agents.get(pid);
      if (!p) continue;
      p.convId = undefined;
      p.talkCooldown = this.T + this.rng.range(40, 160) * (1.3 - p.info.temperament.sociability);
    }
  }

  pickTopic(sp: Agent, li: Agent, c: Conv): { topic: Topic; news?: number; third?: string; idea?: string; habit?: string; romance?: boolean; seed?: SeedId; heat?: Heat } {
    const r = this.rng;
    if (c.lines === 0) return { topic: "greeting" };
    if (this.festivalUntil > this.T) return { topic: "festival" };
    // [Romance] jealousy and courtship sparks first; then the romance and body talks (seeds), whose chance follows closeness and recent events (not in mourning)
    const love = sp.mournUntil > this.T ? undefined : this.naehe.topicFor(sp, li);
    if (love) return { topic: love, romance: true };
    const seed = sp.mournUntil > this.T ? undefined : this.naehe.romanceTalk(sp, li);
    if (seed) return { topic: "romance", romance: true, seed: seed.seed, heat: seed.heat, third: seed.third };
    // a hunch or a conviction the listener doesn't share yet
    // (the planned idea belongs to A — only the one who holds it can bring it up)
    const planned = c.idea && sp.ideas[c.idea] ? c.idea : undefined;
    const idea = planned ?? this.know.shareable(sp, li);
    if (idea && (planned || r.chance(0.1 + 0.2 * sp.info.temperament.curiosity))) return { topic: "discovery", idea };
    // gossip: something the listener does not know yet
    const fresh = sp.knows.filter((n) => !li.knows.includes(n) && this.chronicle.some((e) => e.id === n) && this.naehe.mayTell(sp, li, n));
    if (fresh.length && r.chance(0.55 + sp.info.temperament.sociability * 0.3)) {
      const n = fresh[fresh.length - 1]!;
      const e = this.chronicle.find((x) => x.id === n)!;
      return { topic: e.kind === "discovery" ? "discovery" : "gossip", news: n };
    }
    if (sp.mournUntil > this.T && r.chance(0.6)) return { topic: "grief", third: this.firstById(sp.mournFor) };
    if (sp.dilemma && r.chance(0.5)) return { topic: "purse" };
    if (this.plagueUntil > this.T && r.chance(0.5)) return { topic: "fear" };
    if (sp.needs.hunger > 0.5 || this.food < this.living().length * 3) return { topic: "food" };
    const options: [Topic, number][] = [
      ["weather", 1], ["work", 1], ["feelings", sp.intensity * 2], ["faith", Math.abs(sp.beliefs.Glaube!) + sp.needs.faith],
      ["stranger", this.recentStranger() ? 1.2 : 0], ["customs", 0.2 + Math.abs(sp.beliefs.Sitte ?? 0) * 0.5],
    ];
    const habit = this.habitTalk(sp, li);
    if (habit) options.push(["habit", 0.6 + sp.info.temperament.sociability]);
    const pick = r.weighted(options, (o) => o[1])[0];
    if (pick === "habit" && habit) return { topic: "habit", third: habit.name, habit: habit.text };
    if (pick === "feelings") { const p = this.naehe.partnerOf(sp); if (p && r.chance(0.5)) return { topic: "feelings", third: this.first(p), romance: true }; }
    return { topic: pick };
  }

  /** small talk about a neighbour's routine: somebody else in the village with a clear habit */
  private habitTalk(sp: Agent, li: Agent) {
    const pool = this.living().filter((w) => w !== sp && w !== li && this.age(w) >= 16 && habitOf(w));
    if (!pool.length) return undefined;
    const w = this.rng.pick(pool);
    return { name: this.first(w), text: HABIT[habitOf(w)!] };
  }

  recentStranger() { return this.chronicle.some((e) => e.kind === "arrival" && this.dayAbs() - ((e.year - 1) * DAYS_PER_YEAR + e.day - 1) < 20); }

  stepConvs(nowReal: number) {
    const SAY_GAP_MS = 4200; // half a bubble lifetime (8200 ms): the same speaker comes round again only after their bubble has expired
    for (const c of [...this.convs.values()]) {
      const a = this.agents.get(c.a), b = this.agents.get(c.b);
      if (!a?.alive || !b?.alive || a.convId !== c.id || b.convId !== c.id) { this.endConv(c.id); continue; }
      if (c.closing) continue; // timer ran out: the pair only waits for the last bubble (holdTalk)
      // conversation logic runs in village time (so it works at any speed);
      // only the speech bubble is throttled in real time so it stays readable
      if (this.T < c.nextAt) continue;
      // LLM dialogue: wait up to DIALOGUE_WAIT_MS real time for it, then play its lines
      if (c.aiPending && !c.script && nowReal - (c.startReal ?? 0) < DIALOGUE_WAIT_MS) continue;
      if (c.script) {
        const line = c.script.lines[c.idx ?? 0];
        if (!line) { // dialogue finished → end the conversation
          for (const p of [a, b]) if (p.task?.kind === "talk") p.task.until = this.T;
          continue;
        }
        if (this.speed <= 2 && nowReal < c.nextReal) continue; // a speaker's bubble lives 8.2 s: lines must not come faster than every SAY_GAP_MS
        const sp = line.who === "a" ? a : b, li = sp === a ? b : a;
        const topic: Topic = (c.idx ?? 0) === 0 ? "greeting" : c.script.topic;
        const entry = c.script.news !== undefined && sp === a ? this.chronicle.find((e) => e.id === c.script!.news) : undefined;
        if (nowReal >= c.nextReal || this.speed <= 2) {
          sp.say = { text: line.text, to: li.info.id, untilReal: nowReal + 8200 };
          c.sayUntil = nowReal + 8200;
          c.nextReal = nowReal + SAY_GAP_MS;
        }
        c.idx = (c.idx ?? 0) + 1; c.lines++;
        c.nextAt = this.T + this.linePace();
        this.hear(li, sp, topic, entry);
        if (c.idea && sp === a && (c.idx ?? 0) >= 2) this.shareIdea(c, li, sp, c.idea, c.script.outcome);
        continue;
      }
      if (this.speed <= 2 && nowReal < c.nextReal) continue; // see above
      const sp = c.turn === 0 ? a : b, li = c.turn === 0 ? b : a;
      const { topic, news, third, idea, habit, romance, seed, heat } = this.pickTopic(sp, li, c);
      if (seed !== undefined) { c.seed = seed; c.heat = heat; }
      const entry = news !== undefined ? this.chronicle.find((e) => e.id === news) : undefined;
      if (idea) this.shareIdea(c, li, sp, idea);
      const text = speak(this.rng, topic, sp.shown, {
        listener: this.first(li), third, news: idea ? this.know.sayIdea(sp, idea) : entry ? entry.text : habit, romance, seed,
        season: this.season(), job: JOB_LABEL[sp.info.job],
      });
      if (nowReal >= c.nextReal) {
        sp.say = { text, to: li.info.id, untilReal: nowReal + 8200 };
        c.sayUntil = nowReal + 8200;
        c.nextReal = nowReal + SAY_GAP_MS;
      }
      c.lines++; c.turn = c.turn === 0 ? 1 : 0;
      c.nextAt = this.T + 1.2;
      this.hear(li, sp, topic, entry);
    }
  }

  /** a speaker tells a hunch/conviction; the listener weighs it (JEV if available, rules otherwise) — once per conversation */
  shareIdea(c: Conv, li: Agent, sp: Agent, idea: string, outcome?: string) {
    const key = `${li.info.id}:${idea}`;
    if (c.ideaDone?.includes(key)) return;
    (c.ideaDone ??= []).push(key);
    if (this.ai?.believe(li, sp, idea, (p) => this.know.consider(li, sp, idea, outcome, p ?? undefined))) return;
    this.know.consider(li, sp, idea, outcome);
  }

  /** listener processes an utterance: news, emotional contagion (noisy), belief drift, relationship */
  hear(li: Agent, sp: Agent, topic: Topic, entry?: { id: number; text: string }) {
    this.naehe.countTopic(topic);
    const r = this.rng;
    const lt = li.info.temperament;
    const aff = li.rel[sp.info.id] ?? 0;
    // read the speaker's *shown* emotion, sometimes wrongly
    const acc = 0.5 + 0.3 * lt.sociability + 0.15 * Math.max(0, aff) - 0.15 * lt.anxiety;
    const perceived = r.chance(acc) ? sp.shown : r.pick(CONFUSE[sp.shown]);
    // contagion: empathic listeners adopt feelings of people they like
    const contagion = (0.15 + 0.4 * lt.sociability) * (0.5 + Math.max(0, aff)) * (1 - lt.stubbornness * 0.5);
    if (perceived !== "calm" && r.chance(contagion)) this.setEmotion(li, perceived, sp.intensity * 0.6);
    // relationship drift
    const val = VALENCE[perceived];
    this.setRel(li, sp, aff + 0.03 * val + (topic === "greeting" || topic === "feelings" ? 0.01 : 0));
    li.needs.social = clamp(li.needs.social - 0.08);
    sp.needs.social = clamp(sp.needs.social - 0.08);
    // news
    if (entry && r.chance(0.85)) {
      if (this.learn(li, entry.id)) {
        li.needs.curiosity = clamp(li.needs.curiosity - 0.15);
        const ce = this.chronicle.find((e) => e.id === entry.id);
        this.remember(li, T.heardFrom(sp.info.name, entry.text), ce && (ce.big || ce.kind === "death" || ce.kind === "love" || ce.kind === "conflict") ? IMP.medium : IMP.minor); // hearsay is cheap unless it is big news
        this.naehe.onNews(li, sp, entry.id); // [Romance] a betrayed spouse hears the rumour
      }
    }
    // beliefs: inertia via stubbornness and age; trust via affinity
    const ageF = (() => { const g = this.age(li); return g < 20 ? 1.5 : g < 40 ? 1 : g < 60 ? 0.6 : 0.35; })();
    const topicBelief: Partial<Record<Topic, Belief>> = { faith: "Glaube", food: "Teilen", stranger: "Fremde", discovery: "Neues", work: "Obrigkeit", customs: "Sitte" };
    const bk = topicBelief[topic];
    if (bk && Math.abs(sp.beliefs[bk]! - li.beliefs[bk]!) > 0.9 && (sp.emotion === "anger" || perceived === "anger" || r.chance(0.12)) && (this.drama.onDispute(sp, li, 0.5, T.disputeWhy(T.belief[bk]!)), true)) // drama
      this.story(`disput:${this.pair(sp, li)}:${bk}`, 12, "conflict", T.argue(sp.info.name, li.info.name, this.placeOf(sp), T.belief[bk]!), [sp.info.id, li.info.id]);
    if (topic === "grief" && sp.mournFor && lt.sociability > 0.5 && aff > -0.1)
      this.story(`trost:${li.info.id}:${sp.info.id}`, 20, "misc", T.consoles(li.info.name, sp.info.name, sp.info.sex === "f", this.firstById(sp.mournFor)), [li.info.id, sp.info.id]);
    if (bk && aff > -0.2) {
      const delta = (sp.beliefs[bk]! - li.beliefs[bk]!) * 0.012 * (1 - lt.stubbornness) * ageF * (0.5 + Math.max(0, aff));
      li.beliefs[bk] = clamp(li.beliefs[bk]! + delta, -1, 1);
    }
    this.figures.onHear(li, sp, topic); // [Figures] Philosoph loosens beliefs, the Chaot rubs off
    this.seelen.onHear(li, sp, topic); // [Angel/Demon] light / shadow, rumours
    this.wesen.onHear(li, sp); // [Being] belief in the being spreads by gossip
    if ((perceived !== "calm" || topic !== "greeting") && r.chance(0.12)) this.remember(li, T.spoke(sp.info.name, topic !== "greeting" ? T.topicAbout[topic] : "", EMOTION_LABEL[perceived]), topic === "love" || topic === "courtship" || topic === "jealousy" || topic === "romance" ? IMP.medium + 10 : IMP.minor);
  }

  // ------------------------------------------------------------ main step
  advance(minutes: number, nowReal: number) {
    if (minutes <= 0) { this.expireSay(nowReal); return; }
    let left = minutes;
    while (left > 1e-9) {
      const dt = Math.min(2, left);
      left -= dt;
      this.T += dt;
      this.step(dt, nowReal);
    }
  }

  expireSay(nowReal: number) { for (const a of this.agents.values()) if (a.say && a.say.untilReal < nowReal) a.say = undefined; }

  lawCache = new Map<string, number>();
  /** people per tile this tick (route re-planning avoids crowded tiles) */
  occ = new Map<number, number>();
  priests: Agent[] = [];

  step(dt: number, nowReal: number) {
    this.lawCache.clear();
    this.priests = this.living().filter((p) => p.info.job === "priest");
    const day = this.dayAbs();
    this.economy.step(dt); // [Economy] fold sim.food changes into goods, spoilage per good
    if (day !== this.lastDay) { this.lastDay = day; this.daily(); }
    this.drama.step(); // drama: timed events (council, fire, theft, …)
    this.figures.step(); // [Figures] inspirations of the special figures
    this.land.step(); // [Land] exploration reveals the fog, grain deliveries
    this.houses.step(); // [Houses] visible house work, festival garlands
    this.seelen.step(); // [Angel/Demon] overnight healings, night meeting at the well
    this.transport.step(); this.naehe.step(); // [Transport] sites, carts; [Romance] couples, hearts
    this.wesen.step(); // [Being] vigil + oracle hour, timed miracle effects
    this.gilden.step(); // [Guilds] meetings, sessions, break-ins, contracts
    this.entw.step(); // [Development] new discoveries → unlocks, eras
    // [Economy] spoilage per good now in economy.step()
    // funerals
    for (const f of [...this.funerals]) if (this.T >= f.at) { this.funerals.splice(this.funerals.indexOf(f), 1); this.funeral(f.deadId); }
    this.avoidPeople(dt);
    for (const a of this.agents.values()) {
      if (!a.alive) continue;
      if (!a.task) this.decide(a);
      if (a.phase === "walk") {
        a.carrying = a.task?.carryWalk;
        if (a.wait) a.moving = false;
        else if (this.move(a, dt)) this.arrive(a);
      } else {
        const t = a.task!;
        a.carrying = t.carryDo;
        if (t.wander && !a.inside) {
          if (a.pathIdx < a.path.length) this.move(a, dt * 0.6);
          else {
            a.moving = false;
            if (this.T >= t.wander.next && t.wander.tiles.length && a.convId === undefined) {
              t.wander.next = this.T + this.rng.range(4, 14);
              this.planPath(a, this.rng.pick(t.wander.tiles), true);
              if (a.path.length > 12) a.path = []; // wander only locally
            }
          }
        }
        if (this.T >= (t.until ?? 0) && !this.holdTalk(a, nowReal)) {
          const done = t.onDone;
          a.task = undefined;
          if (a.convId !== undefined && t.kind === "talk") this.endConv(a.convId);
          done?.(a);
          // working outdoors / playing: one may notice a pattern in nature
          if (a.alive && (t.kind === "work" || t.kind === "play" || t.kind === "home_out")) this.know.observe(a, t.kind === "work" ? 1 : 0.6);
          if (!a.task && a.alive) this.decide(a);
        }
      }
      this.updateNeeds(a, dt);
    }
    this.tryEncounters(dt);
    this.stepConvs(nowReal);
    this.monolog.step(nowReal); // [Monolog] statements of a person telling about themselves
    this.expireSay(nowReal);
  }

  updateNeeds(a: Agent, dt: number) {
    const n = a.needs;
    const t = a.info.temperament;
    const act = a.phase === "walk" ? "walking" : a.task?.activity ?? "idle";
    const sleeping = act === "sleeping";
    n.hunger = clamp(n.hunger + dt / (14 * 60) * (sleeping ? 0.4 : 1));
    if (act === "eating") n.hunger = clamp(n.hunger - dt * 0.02);
    // babies are fed by their family
    if (this.age(a) < 3 && n.hunger > 0.5 && this.food >= 0.5) { this.food -= 0.5; n.hunger = 0.1; }
    n.energy = clamp(sleeping ? n.energy + dt / (7 * 60) : n.energy - dt / (17 * 60));
    n.social = clamp(n.social + dt * (0.4 + t.sociability) / (16 * 60) - (act === "talking" || act === "drinking" ? dt * 0.01 : 0));
    const cur = (0.2 + t.curiosity * 1.2) / (20 * 60);
    n.curiosity = clamp(n.curiosity + dt * cur - (act === "exploring" ? dt * 0.012 : act === "learning" ? dt * 0.006 : 0));
    const kid = this.age(a) < 12 ? 0.2 : 1;
    n.faith = clamp(n.faith + dt * kid * (0.00004 + t.anxiety * 0.00008) * (0.5 + a.info.conscience) - (act === "praying" ? dt * 0.008 : 0));
    // church: priest shapes beliefs of those praying; tavern pulls the other way
    if (act === "praying" && a.inside && a.info.job !== "priest") {
      const priest = this.priests.find((p) => p.inside === a.inside);
      if (priest) {
        const k = dt * 0.0006 * (1 - t.stubbornness);
        for (const b of ["Glaube", "Teilen"] as Belief[]) a.beliefs[b] = clamp(a.beliefs[b]! + (priest.beliefs[b]! - a.beliefs[b]!) * k, -1, 1);
      }
    }
    // resilience: beliefs spring back towards the identity core (stubborn people faster);
    // the young core is soft and follows the current beliefs
    const ageNow = this.age(a);
    for (const b of BELIEFS) {
      a.beliefs[b] = clamp(a.beliefs[b]! + (a.core[b]! - a.beliefs[b]!) * dt * 0.0003 * (0.4 + t.stubbornness), -1, 1);
      if (ageNow < 20) a.core[b] = a.core[b]! + (a.beliefs[b]! - a.core[b]!) * dt * 0.0002;
    }
    if (act === "drinking") a.beliefs.Obrigkeit = clamp(a.beliefs.Obrigkeit! - dt * 0.0005, -1, 1);
    // work produces food and money
    if (act === "working" && a.phase === "do") {
      this.entw.work(a, dt); // [Development] tannery
      this.economy.work(a, dt); // [Economy] real production: field stages, mill, bakery, timber, stall, workshops (replaces flat farmer/baker food)
      a.coins += dt * 0.004 * (1 + 0.1 * this.knownLaws("wealth"));
    }
    if (act === "trading" && a.phase === "do") a.coins += dt * 0.004;
    // emotion decays towards calm
    a.intensity = Math.max(0, a.intensity - dt * 0.004 * (1 + (1 - t.stubbornness)));
    if (a.intensity < 0.06 && a.emotion !== "calm") { a.emotion = "calm"; a.shown = "calm"; a.intensity = 0.1; }
    if (a.emotion === "calm" && n.curiosity > 0.7 && this.rng.chance(dt * 0.01)) this.setEmotion(a, "curious", 0.4);
    // mood
    this.freizeit.tick(a, dt, act); // [Leisure] boredom
    const target = clamp(this.life.moodBonus(a) /* [Life] joy & contentment */ - this.wohnen.moodMalus(a) - this.freizeit.moodMalus(a) /* [Housing] crowding, [Leisure] boredom */ + 0.6 - n.hunger * 0.8 + (n.energy - 0.5) * 0.3 - n.social * 0.25 - n.faith * 0.4 + VALENCE[a.emotion] * a.intensity * 0.8 + this.entw.moodAdd() /* [Development] Badehaus, Bienen, Talglicht */ + this.geld.mood(a) /* [Money] Feste, Stiftungen, Waren, Verlangen, Einquartierung */ - (this.plagueUntil > this.T ? 0.2 : 0), -1, 1);
    a.mood += (target - a.mood) * Math.min(1, dt * 0.02);
  }

  knownLaws(effect: Law["effect"]) { return this.know.countEffect(effect); }


  // ------------------------------------------------------------ daily: life & death
  daily() {
    const r = this.rng;
    const living = this.living();
    this.dailyStories();
    this.know.daily();
    this.life.daily(); // [Life]
    this.chronik.daily(); // [Knowledge & Chronicle] weekly newspaper
    this.ai?.daily();
    nightlyExpiry(this); // [Memory] the nights: what has outlived its time is forgotten
    this.drama.daily(); // drama: fate, village council, feuds, levy, priest
    this.figures.daily(); // [Figures] arrivals, forecasts, camps, banishment vote
    this.land.daily(); // [Land] rations, grain purchase, clearing motions
    this.smithy.daily(); // [Smithy] charcoal stack, tool wear & orders, workers, council motions
    this.economy.daily(); // [Economy] field year, labour market / retraining, workshops, stories
    this.houses.daily(); // [Houses] decay, renovation decisions, decorations
    this.wohnen.daily(); this.freizeit.daily(); // [Housing] households, tiers, sites, emigration; [Leisure]
    this.seelen.daily(); // [Angel/Demon] scales of souls, Raffael's strength, rumours, leaving/returning
    this.wesen.daily(); // [Being] sensing, altar, miracles, fading
    this.gilden.daily(); // [Guilds] founding, membership, guild life, conflicts
    this.orphans.daily(); // [Orphans] children without an adult: back to a parent, or a guardian by council vote
    this.entw.daily(); // [Development] projects, caravans, town charter, apprentices
    this.geld.daily(); // [Money] upkeep, liege lord, festivals, endowments, consumer goods
    this.bericht.daily(); // [Monthly report] at month boundaries: snapshot, diff, report files
    for (const a of living) {
      const age = this.age(a);
      // death hazard per day (Gompertz-like), plague and starvation raise it
      let hz = 0.00001 + 0.00002 * Math.exp((age - 30) / 8);
      if (age < 2) hz += 0.0002;
      if (this.plagueUntil > this.T) hz *= age > 60 || age < 6 ? 15 : 5;
      if (a.needs.hunger > 0.95) hz += 0.01;
      hz *= Math.pow(0.85, this.knownLaws("health"));
      hz *= this.life.hazardMult(a); // [Life] healers
      hz *= this.wohnen.hazardMult(a); // [Housing] overcrowding spreads disease
      hz *= this.seelen.hazardMult(a); // [Angel/Demon] the two are not mortal; the pilgrim's blessing
      hz *= this.wesen.hazardMult(a); // [Being] blessed / cursed by a miracle
      hz *= this.entw.mult("gesund") * (age < 6 ? this.entw.mult("kinder") : 1); // [Development] soap, wound care, infirmary, water pipes
      hz *= this.geld.healthMult(a); // [Money] salt, soap and herbal tea help; smoking herb and wine harm a little
      if (r.chance(hz)) {
        const cause = this.plagueUntil > this.T ? T.cause.plague : a.needs.hunger > 0.95 ? T.cause.hunger : age > 60 ? T.cause.oldAge : r.pick(T.cause.other);
        this.die(a, cause);
        continue;
      }
      // coming of age and retirement
      if (a.info.job === "child" && age >= 15) this.comeOfAge(a);
      else if (age >= 66 && a.info.job !== "elder" && r.chance(0.02)) {
        const old = a.info.job;
        this.setJob(a, "elder");
        this.remember(a, T.retired);
        if (old === "priest" || old === "innkeeper" || old === "teacher" || old === "smith" || old === "miller") this.fillVacancy(old as Job);
      }
    }
    // marriages
    const single = (a: Agent) => !a.spouse || !this.agents.get(a.spouse)?.alive;
    const cands = this.living().filter((a) => single(a) && this.age(a) >= ROMANCE_ADULT_AGE && this.age(a) < 50 && a.info.job !== "priest");
    for (const a of cands) {
      if (a.info.sex !== "m" || !single(a)) continue;
      const partner = cands.filter((b) => b.info.sex === "f" && single(b) && (!this.related(a, b) || this.naehe.partnered(a, b) /* [Romance] a couple living together */) && this.naehe.marryMult(a, b) > 0)
        .sort((p, q) => (a.rel[q.info.id] ?? 0) - (a.rel[p.info.id] ?? 0))[0];
      if (!partner) continue;
      const aff = ((a.rel[partner.info.id] ?? 0) + (partner.rel[a.info.id] ?? 0)) / 2;
      if (aff > (this.naehe.recentlyDivorced(a) || this.naehe.recentlyDivorced(partner) ? 0.35 : 0.45) && r.chance(0.04 * this.naehe.marryMult(a, partner) /* [Romance] courtship first, remarriage after a divorce */)) {
        this.marry(a, partner);
        const empty = this.buildings.find((b) => b.kind === "house" && !(b.residents ?? []).some((id) => this.agents.get(id)?.alive));
        for (const p of [a, partner]) this.moveHome(p, empty ? empty.id : a.info.homeId);
      }
    }
    // births
    if (this.food > this.living().length * 4) {
      for (const f of this.living()) {
        if (f.info.sex !== "f" || !f.spouse) continue;
        const m = this.agents.get(f.spouse);
        if (!m?.alive) continue;
        const age = this.age(f);
        if (age < ROMANCE_ADULT_AGE || age > FERTILE_MAX_AGE) continue;
        const kids = this.living().filter((k) => k.info.parents.includes(f.info.id) && this.age(k) < 15).length;
        if (kids >= 4) continue;
        if (r.chance((1 / 450) * this.naehe.birthMult(f) /* [Transport] */ * this.wohnen.birthMult(f) /* [Housing] space, food, land, children, age */ * this.entw.mult("geburt") /* [Development] midwife */)) this.birth(m, f);
      }
    }
  }

  related(a: Agent, b: Agent) {
    const pa = a.info.parents, pb = b.info.parents;
    return pa.includes(b.info.id) || pb.includes(a.info.id) || pa.some((p) => pb.includes(p)) || a.info.homeId === b.info.homeId;
  }

  moveHome(a: Agent, homeId: string) {
    const old = this.bById.get(a.info.homeId);
    if (old) old.residents = (old.residents ?? []).filter((id) => id !== a.info.id);
    const nb = this.bById.get(homeId)!;
    nb.residents = [...(nb.residents ?? []).filter((id) => id !== a.info.id), a.info.id];
    const oldId = a.info.homeId;
    a.info.homeId = homeId;
    this.outbox.push({ type: "agentAdded", agent: a.info });
    if (oldId !== homeId) this.minorsFollow(a, oldId);
  }

  /** [Orphans] a parent who leaves takes the minors along when no adult stays in the old house */
  private minorsFollow(a: Agent, oldId: string) {
    const kids = this.living().filter((k) => k.info.homeId === oldId && this.age(k) < 16 && k.info.parents.includes(a.info.id));
    if (!kids.length) return;
    if (this.living().some((x) => x.info.homeId === oldId && this.age(x) >= 16)) return;
    for (const k of kids) this.moveHome(k, a.info.homeId);
  }

  comeOfAge(a: Agent) {
    const r = this.rng;
    const parents = a.info.parents.map((id) => this.agents.get(id)).filter((p): p is Agent => !!p);
    const t = a.info.temperament;
    let job: Job = "farmer";
    const vacant = this.vacancies();
    if (vacant.length && r.chance(0.7)) job = vacant[0]!;
    else if (t.curiosity > 0.72 && r.chance(0.6)) job = "scholar";
    else if (parents.length && r.chance(0.5)) { const pj = r.pick(parents).info.job; if (!["elder", "child", "priest", "innkeeper", "teacher"].includes(pj)) job = pj; }
    if (!vacant.includes(job)) job = this.economy.pickJob(a, job); // [Economy] no oversupplied trade; shortages first
    this.setJob(a, job);
    this.remember(a, T.cameOfAgeMemory(JOB_LABEL[job]!));
    this.addChron("misc", T.cameOfAge(a.info.name, JOB_LABEL[job]!), [a.info.id], 0);
  }

  vacancies(): Job[] {
    const living = this.living();
    const must: Job[] = ["priest", "innkeeper", "teacher", "smith", "miller", "baker"];
    return must.filter((j) => !living.some((a) => a.info.job === j));
  }

  fillVacancy(job: Job) {
    if (job === "priest" && this.drama.priestVacancy()) return; // drama: a new priest is sent instead
    const cands = this.living().filter((a) => a.info.job === "farmer" && this.age(a) > 18 && this.age(a) < 60);
    if (!cands.length) return;
    const best = cands.sort((a, b) => (job === "priest" ? b.beliefs.Glaube! - a.beliefs.Glaube! : b.info.temperament.sociability - a.info.temperament.sociability))[0]!;
    this.setJob(best, job);
    this.addChron("event", T.takesOver(best.info.name, JOB_LABEL[job]!), [best.info.id], 0);
  }

  birth(m: Agent, f: Agent) {
    const sur = this.surnameOf(m) || this.surnameOf(f);
    const baby = this.createAgent({ surname: sur, sex: this.rng.chance(0.5) ? "f" : "m", age: 0, job: "child", homeId: f.info.homeId, parents: [m, f] });
    baby.inside = f.info.homeId;
    this.setRel(baby, m, 0.8); this.setRel(baby, f, 0.9); this.setRel(m, baby, 0.9); this.setRel(f, baby, 0.95);
    this.births++;
    this.setEmotion(m, "joy", 0.8); this.setEmotion(f, "love", 0.9);
    this.remember(m, T.childBornMem(baby.info.name), IMP.crucial); this.remember(f, T.childBornMem(baby.info.name), IMP.crucial);
    this.outbox.push({ type: "agentAdded", agent: baby.info });
    this.life.onBirth(baby, m, f); // [Life]
    this.houses.onBirth(baby); // [Houses] christening wreath
    this.naehe.onBirth(m, f); // [Romance] an early birth is village gossip
    this.addChron("birth", T.birth(f.info.name, m.info.name, baby.info.name), [baby.info.id, f.info.id, m.info.id]);
  }

  die(a: Agent, cause: string) {
    a.alive = false;
    a.deathAbs = this.T;
    a.cause = cause;
    a.say = undefined;
    if (a.convId !== undefined) this.endConv(a.convId);
    a.task = undefined;
    this.deaths++;
    const age = Math.floor(this.age(a));
    this.outbox.push({ type: "agentDied", id: a.info.id, cause });
    this.addChron("death", T.died(a.info.name, age, cause), [a.info.id], 0);
    this.know.onDeath(a);
    this.drama.onDeath(a); // drama: inheritance / inheritance disputes, feuds end
    this.naehe.onDeath(a); // [Romance] a sweetheart or secret lover mourns
    // grief for those who cared
    for (const o of this.living()) {
      const aff = o.rel[a.info.id] ?? 0;
      const family = o.spouse === a.info.id || o.info.parents.includes(a.info.id) || a.info.parents.includes(o.info.id);
      if (aff > 0.3 || family) {
        const strength = clamp((family ? 0.6 : 0) + aff * 0.6);
        this.setEmotion(o, "grief", strength);
        o.mournUntil = this.T + MINUTES_PER_DAY * (1 + strength * 4);
        o.mournFor = a.info.id;
        o.needs.faith = clamp(o.needs.faith + 0.2 * strength);
        this.learn(o, this.chronicle[this.chronicle.length - 1]!.id);
        this.remember(o, T.diedMemory(a.info.name), family || aff > 0.6 ? IMP.crucial : IMP.important);
      }
    }
    const home = this.bById.get(a.info.homeId);
    if (home) home.residents = (home.residents ?? []).filter((id) => id !== a.info.id);
    if (["priest", "innkeeper", "teacher", "smith", "miller"].includes(a.info.job)) this.fillVacancy(a.info.job);
    // funeral the next morning at 10:00
    const next = (this.dayAbs() + 1) * MINUTES_PER_DAY + 600;
    this.funerals.push({ at: next, deadId: a.info.id });
    this.life.onDeath(a); // [Life]
    this.houses.onDeath(a); // [Houses] mourning crepe
  }

  funeral(deadId: string) {
    const dead = this.agents.get(deadId);
    if (!dead || !this.tiles.graveyard.length) return;
    const mourners = this.living().filter((o) => (o.rel[deadId] ?? 0) > 0.2 || o.info.job === "priest" || o.mournFor === deadId || this.rng.chance(0.15));
    for (const o of mourners) {
      if (this.age(o) < 3) continue;
      this.assign(o, { kind: "funeral", activity: o.info.job === "priest" ? "praying" : "mourning", duration: this.rng.range(50, 80), intentWalk: T.i.funeralWalk(this.first(dead)), intentDo: T.i.funeralDo(this.first(dead)), dest: this.rng.pick(this.tiles.graveyard), noTalk: true });
    }
    this.addChron("event", T.buried(dead.info.name, mourners.length), [deadId], 0);
  }

  // ------------------------------------------------------------ god events
  god(ev: GodEvent, target?: string) {
    const r = this.rng;
    const living = this.living();
    const reset = (a: Agent) => { if (a.task?.kind !== "sleep" || ev === "storm") { if (a.convId !== undefined) this.endConv(a.convId); a.task = undefined; } };
    if (ev === "romance_friend") { const a = target ? this.agents.get(target) : undefined; if (a) this.naehe.godCourt(a); return; } // [Romance] person event
    if (ev === "self_tell") { const a = target ? this.agents.get(target) : undefined; if (a) this.monolog.tell(a); return; } // [Monolog] person event
    if (ev === "romance_date_now") { const a = target ? this.agents.get(target) : undefined; if (a) this.naehe.godDateNow(a); return; } // [Romance] test aid
    if (ev === "romance_night") { this.naehe.godLoveNight(); return; } // [Romance] global night of love
    if (this.drama.god(ev)) return; // drama: new events + automatic new priest
    if (this.figures.god(ev)) return; // [Figures] send a special figure now
    if (this.seelen.god(ev)) return; // [Angel/Demon] "Raffael works" / "Bartimäus whispers"
    if (this.wesen.god(ev)) return; // [Being] strengthen / weaken / awaken
    if (this.entw.god(ev)) return; // [Development] caravan / discovery / project / town charter
    if (this.geld.god(ev)) return; // [Money] interest messenger / festival / damage
    if (this.gilden.god(ev)) return; // [Guilds] found / thieves exposed / commission / breakthrough
    switch (ev) {
      case "harvest_fail": {
        if (!this.economy.blight()) this.food *= 0.4; // [Economy] the crops on the fields suffer (stores only partly)
        for (const a of living) {
          const farmer = a.info.job === "farmer";
          this.setEmotion(a, farmer ? "sadness" : (a.info.temperament.anxiety > 0.5 ? "fear" : "sadness"), farmer ? 0.85 : 0.4 + a.info.temperament.anxiety * 0.4);
          a.needs.faith = clamp(a.needs.faith + 0.15 * a.info.temperament.anxiety);
          a.mood = Math.max(-1, a.mood - 0.3);
        }
        this.addChron("event", T.harvestFail, living.filter((a) => a.info.job === "farmer").map((a) => a.info.id), 0);
        for (const a of living) this.learn(a, this.chronicle[this.chronicle.length - 1]!.id);
        break;
      }
      case "stranger": {
        const empty = this.buildings.find((b) => b.kind === "house" && !(b.residents ?? []).some((id) => this.agents.get(id)?.alive));
        const tavern = this.buildings.find((b) => b.kind === "tavern")!;
        const sex = r.chance(0.5) ? "f" : "m";
        const t = this.randTemperament();
        t.curiosity = clamp(t.curiosity + 0.25, 0, 0.98);
        const job = r.pick<Job>(["merchant", "farmer", "scholar", "smith"]);
        const s = this.createAgent({ surname: r.pick(STRANGER_SURNAMES), sex, age: r.int(20, 45), job, homeId: (empty ?? tavern).id, temperament: t });
        s.beliefs.Fremde = 0.6;
        s.beliefs.Glaube = clamp(r.range(-0.8, 0.4), -1, 1);
        s.core = { ...s.beliefs };
        s.inside = undefined;
        const edge = r.chance(0.7) ? this.tiles.eastEdge : this.tiles.westEdge;
        s.x = edge.x + 0.5; s.y = edge.y + 0.5;
        s.coins = r.int(10, 60);
        this.setEmotion(s, "curious", 0.7);
        this.outbox.push({ type: "agentAdded", agent: s.info });
        this.assign(s, { kind: "arrive", activity: "drinking", duration: r.range(60, 120), intentWalk: T.i.strangerWalk, intentDo: T.i.strangerDo, dest: tavern.door, enter: tavern.id });
        this.addChron("arrival", T.strangerChron(s.info.name, JOB_LABEL[job]!), [s.info.id]);
        this.ai?.stranger(s);
        this.drama.onArrival(s); // drama: the village council may decide whether the stranger may stay
        for (const a of living) if (a.info.temperament.curiosity > 0.6) this.setEmotion(a, "curious", 0.5);
        break;
      }
      case "storm": {
        this.stormUntil = this.T + r.range(240, 420);
        for (const a of living) reset(a);
        this.addChron("event", T.storm, [], 0);
        for (const a of living) this.learn(a, this.chronicle[this.chronicle.length - 1]!.id);
        break;
      }
      case "festival": {
        this.festivalUntil = this.T + r.range(240, 360);
        for (const a of living) if (a.task?.kind !== "sleep" || r.chance(0.5)) reset(a);
        this.addChron("festival", T.festival, [], 0);
        for (const a of living) this.learn(a, this.chronicle[this.chronicle.length - 1]!.id);
        break;
      }
      case "plague": {
        this.plagueUntil = this.T + 30 * MINUTES_PER_DAY;
        for (const a of living) {
          this.setEmotion(a, "fear", 0.4 + a.info.temperament.anxiety * 0.5);
          a.needs.faith = clamp(a.needs.faith + 0.3 * a.info.temperament.anxiety + 0.1);
        }
        this.addChron("event", T.plague, [], 0);
        for (const a of living) this.learn(a, this.chronicle[this.chronicle.length - 1]!.id);
        break;
      }
      case "new_priest": {
        const church = this.buildings.find((b) => b.kind === "church")!;
        const old = living.filter((a) => a.info.job === "priest");
        for (const o of old) { this.setJob(o, "elder"); this.remember(o, T.oldPriestMemory); this.setEmotion(o, "sadness", 0.6); }
        const t = this.randTemperament();
        t.stubbornness = clamp(t.stubbornness + 0.3, 0, 0.98);
        const p = this.createAgent({ surname: r.pick(STRANGER_SURNAMES), sex: "m", age: r.int(30, 50), job: "priest", homeId: old[0]?.info.homeId ?? church.id, temperament: t });
        // the new priest preaches differently than the old one
        const oldB = old[0]?.beliefs ?? { Glaube: 0.8, Teilen: 0.3, Fremde: 0, Neues: 0, Obrigkeit: 0.3 };
        p.beliefs.Glaube = clamp(0.7 + r.range(0, 0.3), -1, 1);
        p.beliefs.Teilen = clamp(-(oldB.Teilen ?? 0) + r.gauss() * 0.2, -1, 1);
        p.beliefs.Obrigkeit = clamp(-(oldB.Obrigkeit ?? 0) * 0.8 + r.gauss() * 0.2, -1, 1);
        p.beliefs.Neues = clamp(-(oldB.Neues ?? 0) + r.gauss() * 0.2, -1, 1);
        p.core = { ...p.beliefs };
        p.inside = undefined;
        p.x = this.tiles.westEdge.x + 0.5; p.y = this.tiles.westEdge.y + 0.5;
        this.outbox.push({ type: "agentAdded", agent: p.info });
        this.assign(p, { kind: "arrive", activity: "praying", duration: 120, intentWalk: T.i.priestWalk, intentDo: T.i.priestDo, dest: church.door, enter: church.id });
        const stance = p.beliefs.Teilen! > 0.2 ? T.stance.share : p.beliefs.Teilen! < -0.2 ? T.stance.effort : T.stance.order;
        this.addChron("arrival", T.newPriest(p.info.name, stance, old[0]?.info.name), [p.info.id, ...old.map((o) => o.info.id)]);
        break;
      }
      case "found_purse": {
        const finders = living.filter((a) => this.age(a) >= 12 && !a.dilemma);
        if (finders.length < 2) break;
        const f = r.pick(finders);
        const owner = r.pick(living.filter((a) => a !== f && this.age(a) >= 18));
        const amount = r.int(15, 40);
        owner.coins = Math.max(0, owner.coins - amount);
        f.dilemma = { kind: "purse", ownerId: owner.info.id, amount, counselled: false };
        this.setEmotion(f, "curious", 0.7);
        if (f.convId !== undefined) this.endConv(f.convId);
        this.assign(f, { kind: "found", activity: "idle", duration: 8, intentWalk: "", intentDo: T.i.foundPurse(this.first(owner)), carryDo: "coins", noTalk: true });
        this.remember(f, T.purseFound(owner.info.name, amount));
        break;
      }
    }
  }

  // ------------------------------------------------------------ outputs
  stats(): Stats {
    const living = this.living();
    const n = living.length || 1;
    const adults = living.filter((a) => this.age(a) >= 15);
    let div = 0;
    for (const b of BELIEFS) {
      const vals = adults.map((a) => a.beliefs[b]!);
      const m = vals.reduce((s, v) => s + v, 0) / (vals.length || 1);
      div += Math.sqrt(vals.reduce((s, v) => s + (v - m) ** 2, 0) / (vals.length || 1));
    }
    div = clamp(div / BELIEFS.length / 0.6);
    const married = living.filter((a) => a.spouse && this.agents.get(a.spouse)?.alive).length / 2;
    const couples = this.naehe.couples;
    const pair = (x: Agent, y: Agent): RomancePair => [{ id: x.info.id, name: x.info.name, age: Math.floor(this.age(x)) }, { id: y.info.id, name: y.info.name, age: Math.floor(this.age(y)) }];
    const pairsOf = (kind: "dating" | "affair") => couples.filter((c) => c.kind === kind).flatMap((c) => {
      const x = this.agents.get(c.a), y = this.agents.get(c.b);
      return x?.alive && y?.alive ? [pair(x, y)] : [];
    });
    const marriedPairs = living.filter((a) => a.spouse && a.info.id < a.spouse && this.agents.get(a.spouse)?.alive).map((a) => pair(a, this.agents.get(a.spouse!)!));
    return {
      population: living.length,
      avgMood: r2(living.reduce((s, a) => s + a.mood, 0) / n),
      avgFaith: r2(living.reduce((s, a) => s + a.needs.faith, 0) / n),
      food: Math.round(this.food),
      wealth: Math.round(living.reduce((s, a) => s + a.coins, 0)),
      diversity: r2(div),
      births: this.births, deaths: this.deaths,
      romance: { married: Math.round(married), dating: couples.filter((c) => c.kind === "dating").length, affairs: couples.filter((c) => c.kind === "affair").length, pairs: { married: marriedPairs, dating: pairsOf("dating"), affairs: pairsOf("affair") } },
      ...this.know.stats(),
      village: this.drama.view(), // drama
      land: this.land.view(), // [Land]
      smithy: this.smithy.view(), // [Smithy]
      economy: this.economy.view(), // [Economy]
      seelen: this.seelen.view(), // [Angel/Demon] scales of souls
      wohnen: this.wohnen.view(), freizeit: this.freizeit.view(), // [Housing] [Leisure]
      wesen: this.wesen.view(), // [Being]
      gilden: this.gilden.view(), // [Guilds]
      haeuser: this.houses.view(), // [Houses] dashboard tab "Houses"
      entw: this.entw.view(), // [Development]
      geld: this.geld.view(), // [Money]
      llm: llmView(), // [LLM stats] request timings and errors (server/ai/llm.ts)
    };
  }

  state(a: Agent): AgentState {
    const t = a.task;
    const activity: Activity = a.phase === "walk" ? (t?.kind === "explore" ? "exploring" : "walking") : (t?.activity ?? "idle");
    const s: AgentState = {
      id: a.info.id, x: r3(a.x), y: r3(a.y), facing: a.facing, moving: a.moving, activity,
      talkWith: a.convId !== undefined ? this.convs.get(a.convId)?.a === a.info.id ? this.convs.get(a.convId)?.b : this.convs.get(a.convId)?.a : undefined,
      emotion: a.emotion, shown: a.shown, intensity: r2(a.intensity),
      needs: { hunger: r2(a.needs.hunger), energy: r2(a.needs.energy), social: r2(a.needs.social), curiosity: r2(a.needs.curiosity), faith: r2(a.needs.faith) },
      mood: r2(a.mood),
      intent: (a.phase === "walk" ? t?.intentWalk || t?.intentDo : t?.intentDo) ?? "",
    };
    if (a.inside) s.inside = a.inside;
    if (a.carrying) s.carrying = a.carrying;
    if (a.freizeit) s.needs.boredom = r2(a.freizeit.boredom); // [Leisure]
    if (a.say) s.say = a.say.to ? { text: a.say.text, to: a.say.to } : { text: a.say.text };
    return s;
  }

  initMsg(): ServerMsg {
    return {
      type: "init", lang: LANG, map: this.map, buildings: this.buildings, agents: this.living().map((a) => a.info),
      time: this.time(), stats: this.stats(),
      chronicle: this.chronicle.slice(-150).map(({ id: _id, ...e }) => e),
      zeitung: this.chronik.issues, // [Knowledge & Chronicle]
      dead: [...this.agents.values()].filter((a) => !a.alive && a.deathAbs !== undefined).map((a) => ({ // [Search]
        id: a.info.id, name: a.info.name, sex: a.info.sex, job: a.info.job, birthYear: a.info.birthYear,
        deathYear: Math.floor(a.deathAbs! / (MINUTES_PER_DAY * DAYS_PER_YEAR)) + 1, age: Math.floor(this.age(a)), cause: a.cause ?? "",
      })),
    };
  }

  tickMsg(): ServerMsg {
    return { type: "tick", time: this.time(), agents: this.living().map((a) => this.state(a)), stats: this.stats() };
  }

  detail(id: string): AgentDetail | null {
    const a = this.agents.get(id);
    if (!a) return null;
    const gone = isDeparture;
    const label = (o: Agent, v: number) => {
      const f = o.info.sex === "f" ? "f" : "m";
      const R = T.rel;
      if (a.spouse === o.info.id) return R.spouse[f];
      const ro = this.naehe.relKind(a, o); // [Romance]
      if (ro) return R[ro][f];
      if (a.info.parents.includes(o.info.id)) return R.parent[f];
      if (o.info.parents.includes(a.info.id)) return R.child[f];
      if (a.info.parents.some((p) => o.info.parents.includes(p))) return R.sibling[f];
      if (v > 0.5) return R.friend[f];
      if (v > 0.15) return R.acquaintance[f];
      if (v < -0.4) return R.enemy[f];
      if (v < -0.1) return R.rival[f];
      return R.neighbour[f];
    };
    const all = Object.entries(a.rel)
      .map(([oid, v]) => ({ o: this.agents.get(oid), v }))
      .filter((x): x is { o: Agent; v: number } => !!x.o);
    // the sweetheart first, then the closest friends and the worst enemies, then the strongest others
    const partner = this.naehe.partnerOf(a);
    const order = [
      ...(partner ? [{ o: partner, v: a.rel[partner.info.id] ?? 0 }] : []),
      ...[...all].sort((p, q) => q.v - p.v).slice(0, 3),
      ...[...all].sort((p, q) => p.v - q.v).slice(0, 3).filter((x) => x.v < 0),
      ...[...all].sort((p, q) => Math.abs(q.v) - Math.abs(p.v)),
    ];
    const seen = new Set<string>();
    const rels = order
      .filter((x) => !seen.has(x.o.info.id) && seen.add(x.o.info.id))
      .slice(0, 10)
      .map(({ o, v }) => ({ id: o.info.id, name: o.info.name + (o.alive ? "" : gone(o.cause) ? " →" : " †"), affinity: r2(v), label: label(o, v) }));
    const extra: MemoryView[] = [];
    if (!a.alive) extra.push({ text: gone(a.cause) ? T.leftVillage(a.cause!) : T.deceased(a.cause ?? ""), importance: IMP.medium });
    return {
      id, age: Math.floor(this.age(a)),
      memories: [...extra, ...a.memories.map(({ text, importance }) => ({ text, importance: Math.round(importance) }))],
      relationships: rels,
      romance: this.naehe.romanceText(a), // [Romance]
      beliefs: BELIEFS.map((b) => ({ topic: b, value: r2(a.beliefs[b]!) })),
      ideas: this.know.detail(a),
      ...(() => { const l = this.life.detail(a); return { goals: l.goals, lifeNotes: l.notes }; })(), // [Life]
      ...this.drama.detail(a), // drama: reputation, feuds, standing
      ...this.know.detailExtra(a), ...this.chronik.detailExtra(a), // [Knowledge & Chronicle] skeptic/keeper, chronicler
      ...this.figures.detail(a), // [Figures] badge, the Being, camps
      ...this.smithy.detail(a), // [Smithy] tool quality
      ...this.seelen.detail(a), // [Angel/Demon] light / shadow on this soul
      ...this.wohnen.detail(a), ...this.freizeit.detail(a), // [Housing] [Leisure]
      ...this.gilden.detail(a), // [Guilds] memberships
      ...this.entw.detail(a), // [Development] office, apprentice, visit
      ...this.geld.detail(a), // [Money] goods in the house, preferences, habits
    };
  }

  // ------------------------------------------------------------ persistence
  save(): SaveState {
    return {
      version: 1, lang: LANG, T: this.T, speed: this.speed, rngState: this.rng.state, seed: this.seed,
      map: this.map, buildings: this.buildings,
      agents: [...this.agents.values()].map(({ task: _t, phase: _p, path: _pa, pathIdx: _pi, convId: _c, ...rest }) => rest),
      chronicle: this.chronicle, nextChron: this.nextChron,
      food: this.food, births: this.births, deaths: this.deaths, discovered: this.discovered, knowAnnounced: this.know.announced,
      chronik: this.chronik.save(), // [Knowledge & Chronicle]
      figures: this.figures.save(), // [Figures]
      land: this.land.save(), // [Land]
      smithy: this.smithy.save(), // [Smithy]
      economy: this.economy.save(), // [Economy]
      houses: this.houses.save(), // [Houses]
      wohnen: this.wohnen.save(), // [Housing]
      seelen: this.seelen.save(), // [Angel/Demon]
      monatsbericht: this.bericht.save(), // [Monthly report]
      wesen: this.wesen.save(), // [Being]
      gilden: this.gilden.save(), // [Guilds]
      entw: this.entw.save(), // [Development]
      geld: this.geld.save(), // [Money]
      naehe: this.naehe.save(), // [Romance]
      stormUntil: this.stormUntil, festivalUntil: this.festivalUntil, plagueUntil: this.plagueUntil,
      funerals: this.funerals, nextAgentId: this.nextAgentId,
      life: this.life.save(), // [Life]
      treasury: this.treasury, drama: this.drama.save(), // drama
    };
  }

  load(s: SaveState) {
    this.T = s.T; this.speed = s.speed ?? 1; this.rng = new Rng(s.rngState); this.seed = s.seed;
    this.map = s.map; this.buildings = s.buildings;
    for (const b of this.buildings) for (const [from, to] of T.legacyRenames) if (b.name?.includes(from)) b.name = b.name.replace(from, to); // buildings renamed after old saves were written
    this.land.load(s.land); // [Land] old 64×48 boards grow to the full world (old coordinates unchanged)
    this.agents = new Map(s.agents.map((a) => [a.info.id, { ...a, memories: loadMemories(a.memories as unknown[], s.T), core: a.core ?? { ...a.beliefs }, phase: "do" as const, path: [], pathIdx: 0 } as Agent]));
    this.chronicle = s.chronicle as (ChronicleEntry & { id: number })[]; this.nextChron = s.nextChron;
    this.food = s.food; this.births = s.births; this.deaths = s.deaths; this.discovered = s.discovered;
    this.stormUntil = s.stormUntil; this.festivalUntil = s.festivalUntil; this.plagueUntil = s.plagueUntil;
    this.funerals = s.funerals; this.nextAgentId = s.nextAgentId;
    this.know.announced = s.knowAnnounced ?? {};
    this.life.load(s.life); // [Life]
    this.smithy.load(s.smithy); // [Smithy] old saves: start stocks
    this.economy.load(s.economy); // [Economy] after smithy: old saves migrate sim.food + smithy goods
    this.treasury = s.treasury ?? 0; // drama
    this.chronik.load(s.chronik); // [Knowledge & Chronicle]
    for (const a of this.agents.values()) {
      this.know.migrate(a);
      if (a.beliefs.Sitte === undefined) a.beliefs.Sitte = this.initBeliefs(a.info.temperament, a.info.conscience).Sitte!; // [Romance] old saves: the morals axis is new
      if (a.core.Sitte === undefined) a.core.Sitte = a.beliefs.Sitte;
    }
    this.lastDay = this.dayAbs();
    this.indexWorld();
    this.drama.load(s.drama); // drama (after indexWorld: needs tiles/day)
    this.figures.load(s.figures); // [Figures] (after agents: re-registers invented superstitions)
    this.houses.load(s.houses); // [Houses] (after agents/buildings: every house gets a look)
    this.wohnen.load(s.wohnen); // [Housing] (after houses: tier from the look; old saves get tiers)
    this.seelen.load(s.seelen); // [Angel/Demon]
    this.bericht.load(s.monatsbericht); // [Monthly report] old saves: no snapshot → retrospective on start
    this.wesen.load(s.wesen); // [Being] old saves: unknown being, no altar
    this.entw.load(s.entw); // [Development] old saves: past discoveries count as announced, era derived
    this.geld.load(s.geld); // [Money] old saves: works in good repair, a new liege lord, empty larders
    this.naehe.load(s.naehe); // [Romance] old saves: no couples yet (they form over the next weeks)
    this.gilden.load(s.gilden); // [Guilds] old saves: no guilds yet (they emerge over the next months)
  }
}
