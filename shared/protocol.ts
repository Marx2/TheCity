// TheCity — shared protocol between the simulation server and the graphical client.
// Coordinates are in TILES (floats allowed for agents). Tile (0,0) is top-left; x → east, y → south.
// The server is authoritative; the client only renders and sends user commands.

import type { Lang } from "./lang.ts"; // type-only: server/config.ts imports this file before the language is known

export const PORT = 8420;
export const WS_PATH = "/ws";

/** Real-time scale at speed 1: one village year = one real week. */
export const REAL_SECONDS_PER_VILLAGE_YEAR = 7 * 24 * 3600;
export const DAYS_PER_YEAR = 360; // 4 seasons × 90 days
export const MINUTES_PER_DAY = 1440;
/** ≈ 1.17 real seconds per village minute at speed 1. */
export const REAL_SECONDS_PER_VILLAGE_MINUTE =
  REAL_SECONDS_PER_VILLAGE_YEAR / (DAYS_PER_YEAR * MINUTES_PER_DAY);
/** Server broadcasts a 'tick' this many times per real second. */
export const TICKS_PER_SECOND = 5;

// ---------- Map ----------
export type Terrain =
  | "grass" | "meadow" | "forest" | "water" | "sand" | "rock" | "field" | "road" | "plaza";

export interface WorldMap {
  width: number;   // tiles
  height: number;  // tiles
  /** row-major, length width*height */
  terrain: Terrain[];
  /** row-major, 0..1 elevation (for shading/hills) */
  elevation: number[];
  /** decorative objects; trees are also obstacles for buildings, not for walking */
  props: Prop[];
  /** [Land] explored tiles: base64 bitmask, row-major, bit (i & 7) of byte (i >> 3); absent = everything known */
  known?: string;
}

export interface Prop {
  kind: "tree_oak" | "tree_pine" | "bush" | "stone" | "flowers" | "wheat" | "stump";
  x: number; // tile, may be fractional
  y: number;
  /** 0..1 growth/variation, client chooses visual variant */
  v: number;
}

export type BuildingKind =
  | "house" | "church" | "tavern" | "market" | "farm" | "mill"
  | "bakery" | "smithy" | "woodcutter" | "well" | "school" | "graveyard"
  // [Transport] work sites of the production chain as real buildings (server/transport.ts): pit house, charcoal kiln, smelting furnace
  | "mine" | "kiln" | "smelter"
  // [Economy] workshops the village council decides to build (server/economy.ts): brickworks, lime kiln, glassworks
  | "brickworks" | "limekiln" | "glassworks"
  // [Housing] a new house under construction (server/wohnen.ts); becomes "house" when finished
  | "baustelle"
  // [Being] altar of the higher being (server/wesen.ts): stone pile → shrine → altar → temple, or a ruin
  | "altar"
  // [Guilds] tower of the "Kollegium im Nebel" (the college in the mist) (server/gilden.ts)
  | "kollegium"
  // [Development] major projects of the village council (server/entwicklung.ts)
  | "schulhaus" | "kornhaus" | "gerberei" | "wassermuehle" | "badehaus" | "steinbruecke" | "buecherei" | "spital" | "rathaus";

export interface Building {
  id: string;
  kind: BuildingKind;
  name: string;           // e.g. "Berger House", "St. Wendel's Church"
  x: number; y: number;   // top-left tile of footprint
  w: number; h: number;   // footprint in tiles
  door: { x: number; y: number }; // walkable tile in front of entrance
  residents?: string[];   // agent ids living here (houses)
  /** [Houses] individual look + renovation state of a house (server/houses.ts); absent = default */
  look?: HouseLook;
  // [Housing] housing tiers and construction (server/wohnen.ts)
  /** 1 hut, 2 timber-frame house, 3 burgher house, 4 town house */
  stufe?: 1 | 2 | 3 | 4;
  /** places (residents beyond = overcrowded) */
  capacity?: number;
  /** supply needs of the current tier (stufe) that are missing (world language) */
  unmet?: string[];
  /** supply needs still missing for the next tier (stufe) (world language) */
  nextNeeds?: string[];
  /** 0..1 construction progress (new building "baustelle" or a house being extended/renovated) */
  construction?: number;
  /** construction site details for the building panel */
  wohnen?: WohnSiteView;
  /** [Being] look of the altar (kind "altar"): tier 1 stone pile, 2 shrine, 3 altar, 4 temple; ruin after the being vanished */
  altar?: { stufe: 1 | 2 | 3 | 4; ruine?: boolean };
}

/** [Housing] construction site shown in the building panel */
export interface WohnSiteView {
  art: "neubau" | "ausbau" | "renovierung";
  ziel: 1 | 2 | 3 | 4;
  zielName: string;
  name: string;
  mat: { good: string; need: number; got: number }[];
  wait?: string;
  payer: "familie" | "dorfrat";
  family: number;
  builders: number;
}

/** [Housing]/[Leisure] village summary for the dashboard and the 3D scene */
export interface WohnenView {
  capacity: number; residents: number; lodgers: number; crowded: number;
  stufen: number[]; waiting: number;
  sites: { name: string; art: string; progress: number; wait?: string }[];
}
export interface FreizeitView {
  /** average boredom 0..1 */
  boredom: number;
  /** active leisure gatherings (client draws props: skittles, music, …) */
  gatherings: { kind: string; label: string; x: number; y: number; n: number }[];
}

// ---------- Agents ----------
export type Emotion =
  | "calm" | "joy" | "sadness" | "anger" | "fear" | "curious" | "love" | "grief" | "shame";

export type Activity =
  | "sleeping" | "walking" | "working" | "eating" | "praying" | "drinking"
  | "talking" | "trading" | "exploring" | "learning" | "idle" | "mourning";

export type Job =
  | "farmer" | "woodcutter" | "miller" | "baker" | "smith" | "priest" | "innkeeper"
  | "merchant" | "teacher" | "scholar" | "child" | "elder"
  // [Life] new trades (server/life.ts)
  | "healer" | "hunter" | "weaver" | "watchman"
  // [Figures] special figures (server/figures.ts)
  | "juggler" | "philosopher" | "mathematician" | "mystic"
  // [Smithy] production chain (server/smithy.ts): charcoal burner, miner
  | "charcoaler" | "miner"
  // [Angel/Demon] Raffael (pilgrim) and Bartimäus (peddler), server/seelen.ts
  | "pilgrim" | "peddler"
  // [Economy] server/economy.ts: carpenter (wood → planks), brick maker, lime burner, glassmaker
  | "carpenter" | "brickmaker" | "limeburner" | "glassmaker"
  // [Development] tanner in the tannery (server/entwicklung.ts)
  | "tanner";

export interface Temperament {
  curiosity: number;     // 0..1
  anxiety: number;
  sociability: number;
  stubbornness: number;
}

/** Sent once per agent (init / agentAdded). Rarely changes. */
/** [Search] a villager who died: shown in the search with year and cause */
export interface DeadInfo { id: string; name: string; sex: "f" | "m"; job: Job; birthYear: number; deathYear: number; age: number; cause: string }

export interface AgentInfo {
  id: string;
  name: string;
  sex: "f" | "m";
  birthYear: number;
  job: Job;
  homeId: string;
  parents: string[];
  temperament: Temperament;
  /** 0..1 base strength of the conscience */
  conscience: number;
  /** visual identity, CSS colors */
  look: { skin: string; hair: string; shirt: string; pants: string; hat?: string };
}

export interface Needs {
  hunger: number;    // 0 = satisfied, 1 = starving
  energy: number;    // 1 = rested, 0 = exhausted
  social: number;    // 0 = satisfied, 1 = lonely
  curiosity: number; // 0 = satisfied, 1 = bored
  faith: number;     // 0 = at peace, 1 = moral unrest (wants church / counsel)
  /** [Leisure] boredom 0..1 (monotony; leisure with variety lowers it) */
  boredom?: number;
}

/** Sent every tick for every living agent. Keep it small. */
export interface AgentState {
  id: string;
  x: number; y: number;          // tile coords (float); agent stands at the point
  facing: "n" | "e" | "s" | "w";
  moving: boolean;
  activity: Activity;
  /** felt emotion */
  emotion: Emotion;
  /** shown emotion (may differ: pretending) */
  shown: Emotion;
  intensity: number;             // 0..1
  needs: Needs;
  mood: number;                  // -1..1
  /** agent is inside this building (client may hide it or draw at door) */
  inside?: string;
  carrying?: "wheat" | "flour" | "bread" | "wood" | "tools" | "herbs" | "coins" | "ore" | "charcoal"; // [Smithy] ore, charcoal
  /** current utterance, shown as speech bubble */
  say?: { text: string; to?: string };
  /** in a conversation: the partner's id (the client turns the figure to face them) */
  talkWith?: string;
  /** short description of current intention in the world language, e.g. "goes to church, seeks counsel" */
  intent: string;
}

// ---------- Time, stats, chronicle ----------
export type Season = "spring" | "summer" | "autumn" | "winter";

export interface WorldTime {
  year: number;
  day: number;          // 1..DAYS_PER_YEAR
  minute: number;       // 0..1439 minute of day
  season: Season;
  speed: number;        // current multiplier (0 = paused)
  /** [Night fast-forward] effective speed while the quiet night is fast-forwarded (absent = normal) */
  fast?: number;
}

/** [Romance] one living pair with name and age of both */
export type RomancePair = [{ id: string; name: string; age: number }, { id: string; name: string; age: number }];
export interface RomancePairs { married: RomancePair[]; dating: RomancePair[]; affairs: RomancePair[] }

export interface Stats {
  population: number;
  avgMood: number;        // -1..1
  avgFaith: number;       // 0..1 unrest
  food: number;           // stored food units, village total
  wealth: number;         // coins total
  /** 0..1, 1 = very diverse opinions/values, falling = homogenisation */
  diversity: number;
  births: number;
  deaths: number;
  /** [Romance] living couples: marriages, dating pairs, affairs */
  romance?: { married: number; dating: number; affairs: number; pairs?: RomancePairs };
  knowledge: number;      // count of true natural laws some living villager is convinced of
  /** distinct ideas currently only suspected (0.2 < conf, nobody convinced yet) */
  hypotheses?: number;
  /** false ideas that at least 2 living villagers are convinced of */
  superstitions?: number;
  /** drama (server/drama.ts): village rules, treasury, fate (Schicksal) state, visible damage */
  village?: VillageView;
  // [Knowledge & Chronicle] spread of knowledge vs. superstition and the two camps
  /** 0..1 average share of villagers (12+) convinced of a TRUE law */
  truthSpread?: number;
  /** 0..1 average share of villagers (12+) convinced of a FALSE idea */
  superstitionSpread?: number;
  /** number of sceptics / defenders of the old lore */
  skeptiker?: number;
  hueter?: number;
  /** [Land] exploration, places, fields and the food economy (server/land.ts) */
  land?: LandView;
  /** [Smithy] goods of the production chain, charcoal stack, ore mine, tool state (server/smithy.ts) */
  smithy?: SmithyView;
  /** [Angel/Demon] scales of souls: Raffael's vs. Bartimäus' influence (server/seelen.ts); absent before either arrived */
  seelen?: SeelenView;
  /** [Economy] goods store, production/consumption, fields, labour market (server/economy.ts) */
  economy?: EconomyView;
  wohnen?: WohnenView; // [Housing]
  freizeit?: FreizeitView; // [Leisure]
  wesen?: WesenView; // [Being] the higher being and its altar (server/wesen.ts); absent while nobody has sensed it
  entw?: EntwView; // [Development] knowledge tree, era, major projects, strangers, town charter (server/entwicklung.ts)
  gilden?: GildenView; // [Guilds] guilds and the Kollegium im Nebel (server/gilden.ts); absent before the first guild
  haeuser?: HaeuserView; // [Houses] houses with inhabitants and status, dashboard tab "Houses" (server/houses.ts)
  geld?: GeldView; // [Money] upkeep, liege lord, festivals & endowments, consumer goods (server/geld.ts)
  llm?: LlmView; // [LLM stats] request timings, errors and tokens of all LLM calls (server/ai/llm.ts)
}

/** [LLM stats] server/ai/llm.ts: in-memory statistics over the most recent LLM calls, shown in the overview tab "LLM" */
export interface LlmView {
  since: number; // ms timestamp of server start
  total: number; ok: number; errors: number; timeouts: number; backoff: number;
  clients: { name: string; model: string; requests: number; ok: number; errors: number; p50: number; p95: number; avgWait: number; tokIn: number; tokOut: number; tokPerSec: number }[];
  tags: { tag: string; n: number; p50: number; errors: number }[];
  recent: { t: number; client: string; tag: string; status: string; ms: number; waitMs: number; tokOut?: number; tokPerSec?: number }[];
}

/** [Money] server/geld.ts: treasury book, upkeep and condition of the council's works, the liege lord, festivals, endowments, consumer goods */
export interface GeldView {
  kasse: number; ruecklage: number;
  year: { ein: { k: string; v: number }[]; aus: { k: string; v: number }[] }; lastYear: { ein: { k: string; v: number }[]; aus: { k: string; v: number }[] };
  unterhaltJahr: number;
  anlagen: { id: string; name: string; cond: number; jahr: number; rep: number }[];
  lord: { name: string; favour: number; streak: number; refusals: number; privileges: string[]; due?: { amount: number; deadline: number; stage: number; reason: string }; nextDay: number; soldiers: number;
    history: { y: number; amount: number; paid: number; how: string }[]; envoy?: string };
  feste: { name: string; day: number; cost: number; pracht: number }[]; plan?: { name: string; day: number };
  stiftungen: { id: string; name: string; day: number }[]; armenFonds: number;
  konsum: { name: string; year: number; last: number; preis: number }[]; konsumJahr: number; abfluss: number; knapp: number; gewohnheiten: { name: string; n: number }[];
  kraemer?: { id: string; name: string; stock: number };
  /** household goods per home building (short text, world language) */
  haus: Record<string, string>;
  fx: { wear: Record<string, number>; stift: string[]; fest?: string; soldiers: number };
}

/** [Guilds] guilds for the dashboard tab, the building panels and the 3D effects (observer view: secret guilds are marked) */
export interface GildeView {
  kind: "handwerk" | "haendler" | "diebe" | "nachtwache" | "witwen" | "kollegium";
  name: string;
  title: string;            // title of the master (guild master, "widow-maker", …)
  master?: string; masterId?: string;
  members: number;
  memberNames: { id: string; name: string }[];
  kasse: number;            // guild treasury, coins
  ruf: number;              // reputation in the village -1..1
  secret: boolean;          // a secret guild the village does not know about
  exposed: boolean;         // a secret guild that was exposed
  dissolved?: string;       // "smashed on …" (world language)
  place: string; placeId?: string;
  founded: string;
  note?: string;            // one-liner in the world language (price standard, pay, bribed watchmen …)
  events: { when: string; text: string }[];
}
/** [Development] server/entwicklung.ts */
export interface EntwView {
  era: number; eraName: string; eraDesc: string;
  next?: { name: string; laws: number; key: string[]; stadt: boolean };
  laws: number; lawsTotal: number; thisYear: number; lastYear: number;
  tree: { id: string; short: string; tier: number; unlock: string; req: string[]; state: "bekannt" | "vergessen" | "vermutet" | "offen" | "gesperrt"; hint?: boolean }[];
  levers: { name: string; pct: number }[];
  projects: { id: string; name: string; progress: number; missing: string[] }[];
  built: { id: string; name: string; n: number }[];
  possible: { name: string; taler: number }[];
  lehrlinge: { id: string; name: string; age: number; job: string; master?: string }[];
  visit?: { kind: string; name: string; from: string; daysLeft: number; ids: string[]; taler: number; zoll: number; sold: string[]; ideas: string[]; wagons: number };
  visits: { name: string; day: number; taler: number; zoll: number; stayed?: string }[];
  trade: { zoll: number; year: { verkauf: number; zoll: number; schmuggel: number; erwischt: number; betrug: number }; lastYear: { verkauf: number; zoll: number } };
  migrants: number;
  stadt?: { since: number; mayor?: string; mayorId?: string; nextElection: number; offices: { amt: string; name: string; id: string }[] };
  stadtNeed?: { pop: number; need: number; era: number };
  fx: { paved: boolean; lanterns: boolean; wall: boolean; wallDone: boolean; market: boolean; bridge: boolean; cx: number; cy: number; R: number; wagons: number; era: number; /** [Money] share of lanterns still burning (upkeep) */ lit?: number;
    /** [Visuals2] projects finished in the last 7 days (garlands fade with `days`) and the running inauguration */
    einweihung?: { id: string; days: number }[]; fest?: { id: string; x: number; y: number; on: boolean } };
}

export interface GildenView {
  guilds: GildeView[];
  /** stance between guilds: alliance / feud */
  relations: { a: string; b: string; v: number; label: string }[];
  kollegium?: {
    book: string[];          // laws written into the book
    debunked: string[];      // superstitions disproved
    spells: { name: string; known: boolean; tries: number; rule?: string }[];
    bau?: { progress: number; mat: { good: string; need: number; got: number }[]; wait?: string };
    banned?: boolean;        // magic forbidden by the village council
  };
  thefts: { year: number; n: number; org: number }[];
  murders: number;           // murders by the assassins' guild so far (observer view)
  /** running 3D effects at the Kollegium tower */
  fx?: { kind: "irrlicht" | "nebel" | "fehlschlag"; left: number }[];
}

/** [Houses] dashboard tab "Houses": every house with its inhabitants and status (server/houses.ts view()) */
export type HaeuserStatus = "ok" | "building" | "mourning" | "decaying" | "empty";
export type HaeuserAge = "child" | "youth" | "adult" | "elder";
export type HaeuserRole = "wife" | "husband" | "son" | "daughter" | "mother" | "father" | "grandma" | "grandpa" | "child" | "resident";
export interface HaeuserPerson { id: string; name: string; sex: "f" | "m"; age: number; group: HaeuserAge; job: Job; role: HaeuserRole }
export interface HaeuserHouse {
  id: string; name: string; family?: string; built?: number; tier: 0 | 1 | 2 | 3; condition: number;
  status: HaeuserStatus; people: HaeuserPerson[];
}
export interface HaeuserView {
  houses: HaeuserHouse[];
  houseCount: Record<HaeuserStatus, number>;
  people: number;
  sex: { f: number; m: number };
  ages: Record<HaeuserAge, number>;
  roles: Record<HaeuserRole, number>;
}

/** [Being] state of the higher being for the dashboard, the altar panel and the 3D effects */
export interface WesenView {
  phase: "unbekannt" | "geahnt" | "verehrt" | "verschwunden";
  /** power 0..2 (grows with worship, fades without) */
  macht: number;
  believers: number;
  churchgoers: number;
  altarId?: string;
  stufe?: number;
  stufeName?: string;
  ruine?: boolean;
  /** construction of the altar / the next tier */
  bau?: { ziel: string; progress: number; mat: { good: string; need: number; got: number }[]; wait?: string };
  /** strongest wishes in the pot (world language), with the first names of the wishers */
  wishes: { text: string; weight: number; by: string[]; dark?: boolean }[];
  miracles: { when: string; text: string; great: boolean; good: boolean }[];
  oracle?: { when: string; who: string; wish: string; words: string };
  /** running visual effects: kind + village minutes left */
  fx?: { kind: "saeule" | "segen" | "fluch" | "orakel"; left: number }[];
  wonders: number; greatWonders: number;
}

/** [Economy] economy summary for the dashboard + field states for the 3D fields (server/economy.ts) */
export interface EconomyView {
  /** goods in stock (whole units; naegel = nails, in pieces) */
  stock: Record<string, number>;
  /** produced / consumed (eaten, used, spoiled) yesterday */
  prod: Record<string, number>;
  cons: Record<string, number>;
  /** shortage notes (world language) */
  short: string[];
  /** one char per "field" tile in row-major order of the map: b fallow, p ploughed, s sown, g green, h tall,
   *  r ripe grain, v ripe vegetables, f rotting, x stubble, w resting fallow field */
  fields: string;
  fieldSum: Record<string, number>;
  /** labour market: workers per trade vs. what the village needs */
  jobs: { job: Job; have: number; want: number }[];
  foodPerHead: number;
  reserveDays: number;
  harvest?: { year: number; korn: number; gemuese: number; lost: number };
  workshops?: { kind: string; name: string; state: string }[];
  weather?: number;
}

/** [Angel/Demon] scales of souls for the dashboard (observer view: villagers don't know what the two are) */
export interface SeelenView {
  /** -1..1: + = the village leans towards Raffael (light), - = towards Bartimäus (shadow) */
  balance: number;
  light: number;           // mean light influence of villagers (12+), 0..1
  shadow: number;          // mean shadow influence, 0..1
  conscience: number;      // mean conscience strength of villagers (12+)
  dark: number;            // 0..1 how dark-hearted the village is right now (feuds, thefts, numbness)
  hist: number[];          // daily balance, oldest first (max 120)
  counts: { licht: number; mitte: number; schatten: number };
  /** per villager: [id, name, light, shadow] (only villagers with any influence) */
  per: [string, string, number, number][];
  raffael?: { id: string; name: string; here: boolean; kraft: number; note?: string };
  bartimaeus?: { id: string; name: string; here: boolean; note?: string };
  deeds: Record<string, number>;
  /** rumours going round in the village (world language) */
  rumours: string[];
  /** last secret night meeting at the well (world language) */
  lastMeeting?: string;
}

/** [Smithy] production chain summary for the UI and the 3D scene */
export interface SmithyView {
  goods: { holzkohle: number; erz: number; eisen: number; werkzeug: number; naegel: number; spiesse: number };
  /** charcoal stack (tile); phase schichten = stacking wood, brennt = smouldering (smoke), kuehlt = cooling down */
  meiler?: { x: number; y: number; phase: "schichten" | "brennt" | "kuehlt"; wood: number; days?: number; fire?: boolean };
  /** open ore mine: rock tile (x,y) and the walkable mouth tile in front (mx,my) */
  pit?: { x: number; y: number; mx: number; my: number; name: string };
  charcoalers: number; miners: number; smiths: number;
  avgTool: number;         // 0..1.15 average tool quality of farmers, woodcutters, miners, charcoalers
  worn: number;            // tools below 0.3
  orders: number;          // open tool orders at the smithy
  hardened?: boolean;      // smiths harden tools in oak-bark broth (knowledge law "eichenrinde")
  forging?: boolean;       // a smith is at the anvil right now (sparks)
  /** [Transport] a smith is smelting ore at the smelting furnace right now (glow + smoke) */
  smelting?: boolean;
}

/** [Land] kinds of places that exploration can discover */
export type PlaceKind = "fertile" | "berries" | "mushrooms" | "hunting" | "fishing" | "clay" | "stone" | "ruins";

/** [Land] exploration + food economy summary for the UI */
export interface LandView {
  known: number;           // 0..1 share of the land beyond the old village board that is explored
  fields: number;          // field tiles in total
  newFields: number;       // field tiles cleared from new land
  farmers: number;
  fieldFactor: number;     // yield per farmer-minute relative to the old balance (land vs. labour)
  ration: 0 | 1 | 2;       // 0 normal, 1 short rations, 2 emergency rations
  reserveDays: number;     // stock / daily consumption
  places: { name: string; kind: PlaceKind; x: number; y: number }[]; // discovered places
  clearing?: { name: string; done: number; total: number };
  grain?: string;          // pending grain purchase (world language)
}

/** drama (server/drama.ts): village rules, common treasury and visible event state */
export interface VillageView {
  treasury: number;        // common treasury, coins
  tax: number;             // weekly levy rate on coins above 30
  strangers: boolean;      // may newcomers settle?
  poorRelief: boolean;     // weekly poor relief from the treasury
  refuseTax: boolean;      // refuse the lord's tax collector next time
  projects: { name: string; progress: number }[];
  built: string[];
  tension: number;         // fate (Schicksal) 0..1
  feuds: number;           // open feuds (feud stage or worse)
  councils?: string;
  priest?: string;
  burning?: string[];      // building ids on fire right now
  charred?: string[];      // burned-down houses awaiting rebuild
  wolves?: { x: number; y: number }[];
}

export interface ChronicleEntry {
  year: number;
  day: number;
  text: string;           // world language
  agentIds: string[];
  kind: "birth" | "death" | "event" | "discovery" | "conflict" | "festival" | "arrival" | "misc"
    | "wesen" // [Being] the higher being: sensing, altar, miracles, oracle words
    | "love"; // [Romance] courtship, break-ups, secret affairs and the gossip about them (server/naehe.ts)
  /** [Romance] big village news (a divorce): everybody knows it and the newspaper ranks it higher */
  big?: boolean;
}

/** [Memory] one memory as shown in the panel; importance 0–100 (higher = more important, lasts longer) */
export interface MemoryView { text: string; importance: number }

export interface AgentDetail {
  id: string;
  age: number;
  memories: MemoryView[]; // most recent first, world language, short
  relationships: { id: string; name: string; affinity: number /* -1..1 */; label: string }[];
  /** [Romance] the romance in one line: courting / secret affair / on the way to a date / plan */
  romance?: string;
  beliefs: { topic: string; value: number /* -1..1 */ }[];
  /** knowledge as a process: hypotheses this agent holds */
  ideas?: IdeaView[];
  /** [Life] life goals (active first) and life notes ("apprentice to …", "master smith", "moved here …") */
  goals?: GoalView[];
  lifeNotes?: string[];
  /** drama: reputation -1..1, open feuds, notes like "injured" */
  ruf?: number;
  feuds?: { id: string; name: string; stage: string }[];
  standing?: string[];
  /** [Knowledge & Chronicle] stance in the "what is true?" debate */
  haltung?: "skeptiker" | "hueter";
  /** [Knowledge & Chronicle] writes the village newspaper */
  chronist?: boolean;
  /** [Figures] special figure: badge title, "being" line, fans/foes among the adults */
  figur?: { kind: string; title: string; wesen: string; fans: number; foes: number };
  /** [Figures] camps: "follower of …" / "opponent of …" */
  figurLager?: string[];
  /** [Smithy] tool quality 0..1.15 and text in the world language ("Scythe: worn out") */
  werkzeug?: { q: number; text: string };
  /** [Angel/Demon] influence on this soul: light (Raffael) / shadow (Bartimäus) 0..1, notes in the world language */
  seele?: { light: number; shadow: number; notes: string[] };
  /** [Housing] housing line ("Timber-frame house · 6/7 places") */
  wohnen?: string;
  /** [Leisure] current leisure activity, recent ones, favourite */
  freizeit?: { now?: string; recent: string[]; liebste?: string };
  /** [Guilds] guild memberships (secret ones are marked; the observer sees them) */
  gilden?: { kind: string; name: string; title?: string; secret?: boolean; exposed?: boolean; since?: string }[];
  /** [Development] office, apprenticeship, visitor, migrant */
  entw?: { amt?: string; lehrling?: string; besuch?: string; zugezogen?: boolean };
  /** [Money] household goods, liking, habits, ribbons/jewellery, the lord's envoy */
  geld?: { haus?: string; vorlieben?: string; gewohnheit?: string; besitz?: string; gast?: string };
}

/** [Life] a life goal as shown in the agent panel */
export interface GoalView {
  kind: string;
  text: string;            // world language
  progress: number;        // 0..1
  state: "aktiv" | "erreicht" | "gescheitert" | "aufgegeben";
  note?: string;
}

export interface IdeaView {
  id: string;
  text: string;            // statement in the world language
  conf: number;            // -1..1
  status: "vermutet" | "überzeugt" | "zweifelt" | "verworfen";
  tests: number;
  successes: number;
  /** god view: is it actually true in this world? */
  truth?: boolean;
}

// ---------- Messages ----------
export type ServerMsg =
  | { type: "init"; lang: Lang; map: WorldMap; buildings: Building[]; agents: AgentInfo[]; time: WorldTime; stats: Stats; chronicle: ChronicleEntry[]; zeitung?: ZeitungIssue[]; dead?: DeadInfo[] } // [Search] dead: the departed, for the search
  | { type: "tick"; time: WorldTime; agents: AgentState[]; stats: Stats }
  | { type: "agentAdded"; agent: AgentInfo }
  | { type: "agentDied"; id: string; cause: string }
  | { type: "chronicle"; entry: ChronicleEntry }
  | { type: "agentDetail"; detail: AgentDetail }
  | { type: "godAuth"; ok: boolean; ctx?: "speed" | "game" }   // [God password] ctx "speed": a speed change was refused; "game": the game menu was refused
  // [Knowledge & Chronicle] a new issue of the village newspaper (the init message carries the last ones in `zeitung`)
  | { type: "zeitung"; issue: ZeitungIssue }
  // [Land] the explored-tiles mask changed (same encoding as WorldMap.known)
  | { type: "fog"; known: string }
  // [Houses] one house changed its look (renovation, decoration, decay): the client rebuilds only this house
  | { type: "houseLook"; id: string; look: HouseLook }
  // [Transport] a cart sets off (client animates it along the path); a soft heart above a house (server/naehe.ts)
  | { type: "cart"; cart: CartTrip }
  | { type: "heart"; building: string; secret?: boolean } // secret: an affair (violet hearts)
  // [Monthly report] a monthly report was written or updated (server/monatsbericht.ts); the client fetches GET /reports/<id>
  | { type: "bericht"; id: string; title: string }
  // [Housing] one building changed (stufe, capacity, construction progress) or was added: the client replaces/rebuilds only it
  | { type: "building"; building: Building }
  // [Saves] reply to saveList / after a save or delete: all named saves, newest first
  | { type: "saves"; saves: SaveMeta[]; llmDebug?: number } // [LLM debug] current level (0..2)
  // [Saves] outcome of saveGame / deleteSave / loadGame / newGame. For load/new with ok the server restarts (see "restarting").
  | { type: "gameOp"; op: "save" | "delete" | "load" | "new"; ok: boolean; error?: GameOpError }
  // [Saves] the server is about to restart into another world: the client reloads the page once it is back
  | { type: "restarting" };

/** [Saves] metadata stored next to every named save (data/saves/<name>.meta.json) */
export interface SaveMeta {
  name: string;
  savedAt: number;    // real time, ms since epoch
  lang: Lang;
  seed: number;
  year: number;       // village date
  day: number;        // 1..DAYS_PER_YEAR
  season: Season;
  population: number; // living inhabitants
}
export type GameOpError = "name" | "missing" | "io" | "lang";

/** [Transport] one cart trip (server/transport.ts). The client moves the cart along `path` in `dur` village minutes. */
export interface CartTrip {
  id: number;
  /** hand = wheelbarrow/handcart with a pusher, ox = ox cart with a carter */
  kind: "hand" | "ox";
  load: "ore" | "charcoal" | "logs" | "grain" | "flour" | "iron" | "tools" | "nails";
  /** tile-centre waypoints, flat [x0, y0, x1, y1, …] */
  path: number[];
  /** duration in village minutes */
  dur: number;
  /** label for the tooltip in the world language, e.g. "Ore to the smithy" */
  label?: string;
}

/** [Houses] persistent look of a house (server/houses.ts). Base style (roof shape, colours, …) is derived
 *  deterministically on the client from the building id + `tier`; these fields are the changes on top. */
export interface HouseLook {
  /** wealth class of the household when the style was set: 0 poor (thatch), 1 plain, 2 good, 3 wealthy (stone, slate) */
  tier: 0 | 1 | 2 | 3;
  /** owner family (surname) */
  family?: string;
  /** year built (0 = before the chronicle began) */
  built?: number;
  /** 0..1 state of repair (moss, darker colours, broken shutters below ~0.5) */
  condition: number;
  /** storeys (undefined = derived from the seed) */
  floors?: 1 | 2;
  /** roof upgraded (thatch → tile) */
  roof?: "ziegel" | "schiefer";
  /** repaint counter: changes shutter/door colours */
  paint?: number;
  flowers?: boolean;
  /** annexes: schuppen | stall | anbau | backofen | holz */
  annex?: string[];
  /** plot extras added later: garten | obstbaum | bank | brunnen | beet */
  plot?: string[];
  /** guild sign: schmied | baecker | wirt | heiler | weber | jaeger | mueller | haendler | holz | gelehrt */
  sign?: string;
  /** temporary decoration: trauer (black crepe) | kranz | girlande | taufe; until = absolute village day */
  deco?: { kind: string; until: number }[];
  /** last changes, newest first (world language) */
  log?: { y: number; d: number; t: string }[];
  /** work in progress (shown in the panel) */
  work?: string;
}

/** [Knowledge & Chronicle] one weekly issue of the village newspaper (e.g. "The Village Herald") */
export interface ZeitungIssue {
  nr: number;
  year: number;
  day: number;
  /** newspaper name, e.g. "The Village Herald" */
  paper: string;
  /** headline of the issue */
  title: string;
  author: string;
  authorId?: string;
  articles: { head: string; text: string; kind: "bericht" | "meinung" }[];
  /** written by the language model (false = template fallback) */
  ai?: boolean;
}

export type GodEvent = "harvest_fail" | "stranger" | "storm" | "festival" | "plague" | "new_priest" | "found_purse"
  // drama (server/drama.ts)
  | "fire" | "wolves" | "flood" | "traders" | "tax_collector" | "preacher" | "inheritance" | "missing_child" | "theft" | "council"
  // [Figures] send a special figure now (server/figures.ts)
  | "fig_chaot" | "fig_philosoph" | "fig_mathematiker" | "fig_esoteriker"
  // [Angel/Demon] send Raffael / Bartimäus (server/figures.ts + server/seelen.ts); make them act now
  | "fig_engel" | "fig_daemon" | "seelen_raffael" | "seelen_bartimaeus"
  // [Being] strengthen / weaken / awaken the higher being (server/wesen.ts)
  | "wesen_staerken" | "wesen_schwaechen" | "wesen_erwecken"
  // [Guilds] found the next guild, expose the thieves, a contract for the Witwenmacher, a breakthrough at the Kollegium
  | "gilde_gruenden" | "gilde_diebe" | "gilde_auftrag" | "gilde_durchbruch"
  // [Development] caravan now / next discovery / finish (or start) a project / grant town rights (or elect)
  | "entw_karawane" | "entw_entdeckung" | "entw_projekt" | "entw_stadtrecht"
  // [Money] the lord's envoy now (or the next escalation) / a festival paid by the treasury / storm damage to a council work
  | "geld_zins" | "geld_fest" | "geld_schaden"
  // [Romance] the selected person courts their best-fitting friend now (server/naehe.ts godCourt)
  | "romance_friend" | "romance_date_now"
  // [Romance] a night of love at 22:00: every couple meets, every married couple shares a night, everybody without a partner looks for one (server/naehe.ts godLoveNight)
  | "romance_night"
  // [Monolog] the selected person stops and tells everybody around about themselves: 5 speech bubbles (server/monolog.ts)
  | "self_tell";

export type ClientMsg =
  | { type: "setSpeed"; speed: number; pw?: string }   // 0 (pause), 1, 10, 60, 600 — [Speed password] needs the god password
  | { type: "inspect"; id: string }       // server replies with agentDetail
  | { type: "god"; event: GodEvent; pw?: string; target?: string }   // [God password] pw required by the server; target = selected agent for person events
  | { type: "godAuth"; pw: string }                  // [God password] server answers with godAuth ok
  // [Saves] all need the god password; the server answers with saves / gameOp (or godAuth ok=false, ctx "game")
  | { type: "saveList"; pw?: string }
  | { type: "llmDebug"; level: number; pw?: string }  // [LLM debug] 0 off, 1 requests, 2 deep; answered with saves
  | { type: "saveGame"; name: string; pw?: string }
  | { type: "deleteSave"; name: string; pw?: string }
  | { type: "loadGame"; name: string; pw?: string }              // restarts the server into that save
  | { type: "newGame"; lang: Lang; seed?: number; pw?: string }; // restarts the server into a fresh village (random seed if absent)

// ---------- [Monthly report] monthly report of innovations (server/monatsbericht.ts, GET /reports, /reports/<id>) ----------
export interface BerichtItem { text: string; tag?: "neu" | "weg" | "plus" | "minus" | "info" }
export interface BerichtSection { key: string; title: string; items: BerichtItem[] }
/** something the villagers only TALK about (LLM dialogues) that does not exist in the simulation */
export interface BerichtGerede { term: string; art?: string; was: string; n: number; example?: string }
export interface Bericht {
  id: string;                       // "6-08" or "6-08-rueckblick"
  kind: "monat" | "rueckblick" | "jahr" | "wesen"; // [Yearly report] yearly since 2026-12-21; [Being report] live report about the being
  title: string;
  year: number; month: number; monthName: string;
  fromDay: number; toDay: number;   // absolute village days
  dateLabel: string;
  intro: string; introAi: boolean; introTemplate?: string;
  sections: BerichtSection[];
  facts: { label: string; value: string }[];
  gerede: {
    /** ki = LLM evaluated; aus = no AI; ausstehend = LLM call running; keine = no dialogues; fehler = LLM failed */
    status: "ki" | "aus" | "ausstehend" | "keine" | "fehler";
    items: BerichtGerede[];
    /** watch-list keyword counts (dialogues mentioning the term) */
    counts: { term: string; n: number; example?: string }[];
    dialogues: number;
  };
  created: number;
}
export interface BerichtIndexEntry { id: string; kind: Bericht["kind"]; title: string; year: number; month: number; dateLabel: string; toDay: number; ai: boolean }
