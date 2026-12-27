// [Development] The knowledge tree: new true natural laws of this world (tiers 2–6) and new superstitions,
// plus levers, the village council's major projects and the eras. Pure data – the logic lives in
// server/knowledge.ts (observing only once the prerequisites are discovered) and server/entwicklung.ts.
// All words (names, statements, descriptions) are in server/text/wissensbaum.ts.
//
// The six old laws (fieberkraut, brache, blaupilz, eichenrinde, mondsaat, quellwasser) are tier 1.
// A law can only be conjectured once all its `requires` are discovered in the village (sim.discovered).
// A law is in effect as long as a living villager knows it or it stands in the Collegium's book.
import type { Hyp } from "./knowledge.ts";
import { T } from "./text/wissensbaum.ts";

/** Dials of the world that knowledge and buildings change (multipliers; `laune` is additive) */
export type Lever =
  | "feld" | "wachstum" | "acker" | "muehle" | "backen" | "holz" | "saege" | "weben" | "vieh"
  | "ziegel" | "kalk" | "glas" | "leder" | "verderb" | "gesund" | "kinder" | "geburt" | "werkzeug"
  | "fisch" | "sammeln" | "jagd" | "erkunden" | "lehre" | "forschung" | "handel" | "bau" | "fleiss"
  | "weg" | "nacht" | "laune" | "zuzug" | "karawane";

/** display label of each lever (language of the world) */
export const LEVER_DE: Record<Lever, string> = T.lever;

export interface TreeHyp extends Hyp {
  /** 1 = old laws … 6 */
  tier: number;
  /** ids that must be discovered before anyone can think of this */
  requires: string[];
  /** mechanical effect while the law is known */
  mods?: Partial<Record<Lever, number>>;
  /** what it unlocks (for chronicle / UI) */
  unlock?: string;
}

// helper for compact definitions
const L = (o: Omit<TreeHyp, "truth"> & { truth?: boolean }): TreeHyp => ({ truth: true, ...o });

interface TreeText { text: string; short: string; clause: string; anlass: string; test: string; practice?: string; unlock?: string }
/** the words of one tree entry from the locale table (`coins`: what a practising villager spends) */
const S = (id: string, coins?: number) => {
  const { practice, ...rest } = (T.tree as Record<string, TreeText>)[id]!;
  return { ...rest, ...(practice !== undefined ? { practice: { intent: practice, ...(coins !== undefined ? { coins } : {}) } } : {}) };
};

export const TREE: TreeHyp[] = [

  // ================================================================ tier 2
  L({ id: "fruchtfolge", tier: 2, requires: ["brache"], where: ["field"], mods: { feld: 1.1 }, ...S("fruchtfolge") }),
  L({ id: "aschduenger", tier: 2, requires: ["brache"], where: ["field", "forest"], mods: { feld: 1.06 }, ...S("aschduenger") }),
  L({ id: "gerben", tier: 2, requires: ["eichenrinde"], where: ["forest", "smithy"], mods: {}, ...S("gerben") }),
  L({ id: "trockenspeicher", tier: 2, requires: ["mondsaat"], where: ["home", "field"], mods: { verderb: 0.88 }, ...S("trockenspeicher") }),
  L({ id: "quellfassung", tier: 2, requires: ["quellwasser"], where: ["hills", "well"], mods: { gesund: 0.95 }, ...S("quellfassung") }),
  L({ id: "sudkessel", tier: 2, requires: ["fieberkraut"], where: ["home"], mods: { gesund: 0.95, kinder: 0.92 }, ...S("sudkessel") }),
  L({ id: "fischreuse", tier: 2, requires: ["blaupilz"], where: ["river"], mods: { fisch: 1.4 }, ...S("fischreuse") }),
  L({ id: "wildwechsel", tier: 2, requires: ["quellwasser"], where: ["forest", "hills"], mods: { jagd: 1.3 }, ...S("wildwechsel") }),
  L({ id: "buchenkohle", tier: 2, requires: ["eichenrinde"], where: ["smithy", "forest"], mods: { werkzeug: 0.85 }, ...S("buchenkohle") }),

  // ================================================================ tier 3
  L({ id: "schwerer_pflug", tier: 3, requires: ["fruchtfolge", "buchenkohle"], where: ["field", "smithy"], mods: { acker: 1.3 }, ...S("schwerer_pflug") }),
  L({ id: "wasserrad", tier: 3, requires: ["fischreuse"], where: ["river"], mods: {}, ...S("wasserrad") }),
  L({ id: "lederriemen", tier: 3, requires: ["gerben"], where: ["smithy", "home"], mods: { werkzeug: 0.85, fleiss: 1.03 }, ...S("lederriemen") }),
  L({ id: "seife", tier: 3, requires: ["aschduenger", "sudkessel"], where: ["home"], mods: { gesund: 0.92 }, ...S("seife") }),
  L({ id: "kalkmoertel", tier: 3, requires: ["trockenspeicher"], where: ["hills", "home"], mods: { kalk: 1.2, bau: 1.1 }, ...S("kalkmoertel") }),
  L({ id: "kleeweide", tier: 3, requires: ["fruchtfolge"], where: ["meadow", "field"], mods: { vieh: 1.3 }, ...S("kleeweide") }),
  L({ id: "trittwebstuhl", tier: 3, requires: ["kleeweide"], where: ["home"], mods: { weben: 1.5 }, ...S("trittwebstuhl") }),
  L({ id: "plenterschlag", tier: 3, requires: ["aschduenger"], where: ["forest"], mods: { holz: 1.3 }, ...S("plenterschlag") }),
  L({ id: "kraeuterkunde", tier: 3, requires: ["fieberkraut", "blaupilz"], where: ["forest", "meadow"], mods: { gesund: 0.95 }, ...S("kraeuterkunde") }),
  L({ id: "raeuchern", tier: 3, requires: ["fischreuse"], where: ["river", "home"], mods: { verderb: 0.85 }, ...S("raeuchern") }),

  // ================================================================ tier 4
  L({ id: "gewoelbe", tier: 4, requires: ["kalkmoertel"], where: ["hills", "river"], mods: { bau: 1.1 }, ...S("gewoelbe") }),
  L({ id: "tonroehren", tier: 4, requires: ["kalkmoertel", "quellfassung"], where: ["hills", "well"], mods: { gesund: 0.96 }, ...S("tonroehren") }),
  L({ id: "ziegelbrand", tier: 4, requires: ["kalkmoertel"], where: ["home", "river"], mods: { ziegel: 1.4 }, ...S("ziegelbrand") }),
  L({ id: "pottasche", tier: 4, requires: ["seife", "ziegelbrand"], where: ["forest", "home"], mods: { glas: 1.5 }, ...S("pottasche") }),
  L({ id: "hebamme", tier: 4, requires: ["seife"], where: ["home"], mods: { kinder: 0.78, geburt: 1.1 }, ...S("hebamme") }),
  L({ id: "saegemuehle", tier: 4, requires: ["wasserrad"], where: ["river", "forest"], mods: { saege: 1.6 }, ...S("saegemuehle") }),
  L({ id: "talglicht", tier: 4, requires: ["seife"], where: ["home"], mods: { laune: 0.01 }, ...S("talglicht") }),
  L({ id: "dreifelder", tier: 4, requires: ["fruchtfolge", "schwerer_pflug"], where: ["field"], mods: { feld: 1.12, wachstum: 1.05 }, ...S("dreifelder") }),
  L({ id: "sense", tier: 4, requires: ["schwerer_pflug"], where: ["field", "meadow"], mods: { acker: 1.12 }, ...S("sense") }),
  L({ id: "bienenkorb", tier: 4, requires: ["kleeweide"], where: ["meadow"], mods: { feld: 1.04, laune: 0.01 }, ...S("bienenkorb") }),

  // ================================================================ tier 5
  L({ id: "papier", tier: 5, requires: ["saegemuehle", "trittwebstuhl"], where: ["river", "home"], mods: { lehre: 1.2 }, ...S("papier") }),
  L({ id: "galltinte", tier: 5, requires: ["papier", "gerben"], where: ["forest", "home"], mods: { forschung: 1.2 }, ...S("galltinte") }),
  L({ id: "rechenbrett", tier: 5, requires: ["papier"], where: ["home", "well"], mods: { verderb: 0.92, handel: 1.1 }, ...S("rechenbrett") }),
  L({ id: "nordstein", tier: 5, requires: ["buchenkohle", "papier"], where: ["hills", "smithy"], mods: { erkunden: 1.5, karawane: 1.2 }, ...S("nordstein") }),
  L({ id: "linsen", tier: 5, requires: ["pottasche", "papier"], where: ["home"], mods: { forschung: 1.15, lehre: 1.1 }, ...S("linsen") }),
  L({ id: "flaschenzug", tier: 5, requires: ["gewoelbe"], where: ["hills", "home"], mods: { bau: 1.3 }, ...S("flaschenzug") }),
  L({ id: "wundpflege", tier: 5, requires: ["hebamme", "kraeuterkunde"], where: ["home", "forest"], mods: { gesund: 0.9 }, ...S("wundpflege") }),

  // ================================================================ tier 6
  L({ id: "lettern", tier: 6, requires: ["galltinte", "linsen"], where: ["smithy", "home"], mods: { lehre: 1.4, forschung: 1.1 }, ...S("lettern") }),
  L({ id: "hemmrad", tier: 6, requires: ["flaschenzug", "nordstein"], where: ["home", "smithy"], mods: { fleiss: 1.06 }, ...S("hemmrad") }),
  L({ id: "windrad", tier: 6, requires: ["flaschenzug", "wasserrad"], where: ["hills"], mods: { muehle: 1.25 }, ...S("windrad") }),
  L({ id: "rieselwiesen", tier: 6, requires: ["tonroehren", "dreifelder"], where: ["field", "meadow"], mods: { feld: 1.1, wachstum: 1.06 }, ...S("rieselwiesen") }),

  // ================================================================ new superstitions (also tiered)
  { id: "aderlass", truth: false, tier: 3, requires: ["kraeuterkunde"], where: ["home"], ...S("aderlass", 1) },
  { id: "neumondpflug", truth: false, tier: 3, requires: ["schwerer_pflug"], where: ["smithy", "field"], ...S("neumondpflug") },
  { id: "muehlopfer", truth: false, tier: 3, requires: ["wasserrad"], where: ["river"], ...S("muehlopfer") },
  { id: "lederfluch", truth: false, tier: 3, requires: ["gerben"], where: ["forest"], ...S("lederfluch") },
  { id: "blauglas", truth: false, tier: 4, requires: ["pottasche"], where: ["home"], ...S("blauglas", 1) },
  { id: "namenspapier", truth: false, tier: 5, requires: ["papier"], where: ["home"], ...S("namenspapier") },
  { id: "kerzentod", truth: false, tier: 4, requires: ["talglicht"], where: ["home"], ...S("kerzentod") },
  { id: "wacholderrauch", truth: false, tier: 3, requires: ["raeuchern"], where: ["home", "forest"], ...S("wacholderrauch") },
];

/** tier of the six old laws (and anything without a tier) */
export const TIER_OF = (h: { tier?: number }) => h.tier ?? 1;

// ---------------------------------------------------------------- eras
export interface Era { n: number; name: string; laws: number; key?: string[]; desc: string }
/** an era is reached once the village has discovered `laws` true laws AND all `key` laws (town: also the town charter) */
export const ERAS: Era[] = ([
  { n: 1, laws: 0 },
  { n: 2, laws: 11, key: ["fruchtfolge"] },
  { n: 3, laws: 17, key: ["wasserrad", "kalkmoertel"] },
  { n: 4, laws: 25, key: ["gewoelbe"] },
  { n: 5, laws: 32, key: ["papier"] },
  { n: 6, laws: 36, key: ["papier"] },
] as Omit<Era, "name" | "desc">[]).map((e) => ({ ...e, ...(T.eras as Record<number, { name: string; desc: string }>)[e.n]! }));

// ---------------------------------------------------------------- major projects of the village council
export interface ProjectDef {
  id: string; name: string; the: string; what: string;
  /** coins from the common treasury + materials from the store */
  taler: number; mat: Record<string, number>;
  /** worker-minutes */
  work: number;
  needs?: string[]; pop?: number; era?: number; stadt?: boolean; after?: string[];
  /** building placed for it (kind, size, near what) */
  bld?: { kind: string; w: number; h: number; near: "plaza" | "river" | "school" | "mill" | "edge" | "hills" };
  mods?: Partial<Record<Lever, number>>;
  benefit: string;
  /** repeatable (new fields) */
  repeat?: number;
}

const PROJECT_DATA: Omit<ProjectDef, "name" | "the" | "what" | "benefit">[] = [
  { id: "felder", taler: 220, mat: { werkzeug: 2 }, work: 9000, repeat: 4 },
  { id: "schulhaus", taler: 400, mat: { bretter: 60, stein: 40, naegel: 80 }, work: 14000, pop: 90, bld: { kind: "schulhaus", w: 2, h: 2, near: "school" }, mods: { lehre: 1.6 } },
  { id: "kornhaus", taler: 450, mat: { bretter: 80, stein: 60, naegel: 60 }, work: 16000, needs: ["trockenspeicher"], bld: { kind: "kornhaus", w: 2, h: 2, near: "mill" }, mods: { verderb: 0.7 } },
  { id: "gerberei", taler: 260, mat: { bretter: 40, stein: 20 }, work: 9000, needs: ["gerben"], bld: { kind: "gerberei", w: 2, h: 2, near: "river" } },
  { id: "wassermuehle", taler: 700, mat: { bretter: 100, stein: 80, eisen: 6, naegel: 120 }, work: 22000, needs: ["wasserrad"], bld: { kind: "wassermuehle", w: 2, h: 2, near: "river" }, mods: { muehle: 1.8, saege: 1.25 } },
  { id: "steinwege", taler: 500, mat: { stein: 160, kalk: 20 }, work: 18000, needs: ["kalkmoertel"], mods: { weg: 1.2, laune: 0.01 } },
  { id: "badehaus", taler: 380, mat: { bretter: 50, stein: 40, ziegel: 30 }, work: 12000, needs: ["seife"], bld: { kind: "badehaus", w: 2, h: 2, near: "river" }, mods: { gesund: 0.9, laune: 0.015 } },
  { id: "laternen", taler: 300, mat: { eisen: 4, glas: 12, bretter: 20 }, work: 8000, needs: ["talglicht"], mods: { nacht: 0.6, laune: 0.01 } },
  { id: "wasserleitung", taler: 600, mat: { ziegel: 120, kalk: 40, stein: 40 }, work: 20000, needs: ["tonroehren"], mods: { gesund: 0.88, kinder: 0.9 } },
  { id: "steinbruecke", taler: 800, mat: { stein: 200, kalk: 50 }, work: 26000, needs: ["gewoelbe"], after: ["steinwege"], mods: { karawane: 1.5, handel: 1.1 } },
  { id: "buecherei", taler: 500, mat: { bretter: 60, stein: 40, glas: 10 }, work: 14000, needs: ["papier"], bld: { kind: "buecherei", w: 2, h: 2, near: "school" }, mods: { lehre: 1.25, forschung: 1.4 } },
  { id: "spital", taler: 600, mat: { ziegel: 80, kalk: 30, bretter: 50 }, work: 18000, needs: ["wundpflege"], bld: { kind: "spital", w: 2, h: 2, near: "plaza" }, mods: { gesund: 0.85 } },
  // ---- town charter
  { id: "rathaus", taler: 900, mat: { ziegel: 120, kalk: 40, bretter: 80, glas: 12 }, work: 24000, stadt: true, bld: { kind: "rathaus", w: 3, h: 2, near: "plaza" }, mods: { zuzug: 1.3 } },
  { id: "marktplatz", taler: 500, mat: { bretter: 80, stein: 80, tuch: 10 }, work: 14000, stadt: true, mods: { karawane: 1.6, handel: 1.15 } },
  { id: "stadtmauer", taler: 1500, mat: { stein: 400, kalk: 80 }, work: 40000, stadt: true, after: ["rathaus"], mods: { nacht: 0.7, zuzug: 1.2, laune: 0.01 } },
];
export const PROJECTS: ProjectDef[] = PROJECT_DATA.map((d) => ({ ...d, ...(T.projects as Record<string, Pick<ProjectDef, "name" | "the" | "what" | "benefit">>)[d.id]! }));
export const PROJECT = new Map(PROJECTS.map((p) => [p.id, p]));

// ---------------------------------------------------------------- tuning (see docs/entwicklung.md)
export const TUNING = {
  /** observation: chance factor that a villager notices a ripe law of tier t (tier 1 = 1) */
  notice: [1, 1, 0.5, 0.45, 0.4, 0.35, 0.3] as number[],
  /** "ripeness": a true law of tier t whose prerequisites are known becomes noticeable after on average reifTage[t]
   *  village days (daily chance 1/reifTage × research lever; hints from travellers ×3). Main pace knob. */
  reifTage: [0, 0, 330, 750, 1150, 1600, 2000] as number[],
  /** apprenticeships start at this age (old rule: 14) */
  lehrAb: 12,
  /** young apprentices (< 15) work at this share; 15–16 at lehrMid */
  lehrJung: 0.5, lehrMid: 0.8,
  /** caravans: days between visits (min, max), visit length in days */
  karawaneTage: [28, 55] as [number, number], besuchTage: [3, 6] as [number, number],
  /** share of a sale that goes to the common treasury (market toll); council may change it in steps */
  zollStufen: [0.03, 0.05, 0.08, 0.12, 0.15],
  zollStart: 0.08,
  /** town charter: population threshold, era needed, fee to the liege lord */
  stadtPop: 190, stadtEra: 3, stadtGebuehr: 1200,
  /** chance per visit that a visitor asks to stay */
  bleiben: 0.3,
  /** major projects: at most projMax at once (if the treasury is full), a new proposal every projGap days,
   *  chance per work-decision that a builder joins the paid communal labour */
  projMax: 3, projGap: 6, bauChance: 0.2,
  /** food the village keeps back (days of rations) before residents may sell food to traders */
  vorratTage: 100,
  /** cap of the caravan lever (bridge, market, town, lodestone multiply up) */
  karawaneMax: 2.2,
};
