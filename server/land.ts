// [Land] Land & Nahrung: a bigger world around the village, fog of war, exploration that discovers
// places with real value (fertile land, berries, mushrooms, hunting grounds, fishing spots, clay,
// stone, ruins), clearing new fields, and a food economy that reacts to shortage (rations, grain
// bought with the common purse, fishing/gathering, granary motion).
//
// World: old saves (and fresh worlds) have a 64×48 board. `extendWorld` grows it deterministically
// (from the world seed) to 128×96 to the east and south, so every stored tile coordinate (buildings,
// agents, roads, fields, life.ts building sites, drama data) stays valid. The old board is "known";
// the new land is fog until villagers explore it.
//
// Hooks in sim.ts (all marked "[Land]"): field `land`, SaveState.land, initFresh()/load() → load(),
// indexWorld() (generic tile pools only cover the home range), step() → step(dt), daily() → daily(),
// updateNeeds (farm yield × farmYield(a)), eat() → portion(), workTask() → workTask(), decide() →
// freeTime(), leisure exploreTask → explorePool(), placeOf → placeName(), stats() → view().
// life.ts hunter: huntPool(). Council motions use drama.extMotions / drama.motion (village council).
import { DAYS_PER_YEAR, MINUTES_PER_DAY, type LandView, type PlaceKind, type Prop, type Terrain, type WorldMap } from "../shared/protocol.ts";
import { Rng, clamp } from "./rng.ts";
import { astar } from "./astar.ts";
import { riverX } from "./world.ts";
import type { Agent, Sim } from "./sim.ts";
import { T } from "./text/land.ts";

export const LAND_W = 128, LAND_H = 96;
export const OLD_W = 64, OLD_H = 48;
const CX = 26, CY = 22; // village centre
/** grain bought from traders: Taler per food unit */
const GRAIN_PRICE = 0.4;
/** exploration budget: tiles per day on average (no new trips to the edge while it is used up) */
const DAILY_REVEAL = 13;
/** worker-minutes to turn one tile into a field */
const CLEAR_COST = { open: 950, forest: 1900 };

interface Pt { x: number; y: number }
type Task = ReturnType<Sim["workTask"]>;

export interface Place {
  id: string; kind: PlaceKind; name: string;
  /** "where" phrase, e.g. "in the clearing by Alder Brook" (language of the world) */
  at: string;
  x: number; y: number; r: number;
  found?: number;            // absolute day of discovery
  by?: string;               // discoverer's name
  tiles?: number[];          // fertile: convertible tiles (nearest first)
  cleared?: boolean;
}
interface Clearing { place: string; tiles: number[]; done: number; converted: number; work: number; started: number; road: boolean; lastPush: number }
export interface LandSave {
  v: 1; known: string; places: Place[]; clearing?: Clearing; newFields: number[];
  grain?: { at: number; amount: number; cost: number; how: string };
  lastBuy: number; asked: Record<string, number>; rejected: Record<string, number>;
  ration: 0 | 1 | 2; famineYear: Record<string, number>; stats: Record<string, number>;
}

// ---------------------------------------------------------------- generation helpers
function valueNoise(rng: Rng, w: number, h: number, scale: number) {
  const gw = Math.ceil(w / scale) + 2, gh = Math.ceil(h / scale) + 2;
  const grid = Array.from({ length: gw * gh }, () => rng.next());
  const s = (t: number) => t * t * (3 - 2 * t);
  return (x: number, y: number) => {
    const fx = x / scale, fy = y / scale;
    const ix = Math.floor(fx), iy = Math.floor(fy);
    const tx = s(fx - ix), ty = s(fy - iy);
    const v = (a: number, b: number) => grid[b * gw + a]!;
    const top = v(ix, iy) * (1 - tx) + v(ix + 1, iy) * tx;
    const bot = v(ix, iy + 1) * (1 - tx) + v(ix + 1, iy + 1) * tx;
    return top * (1 - ty) + bot * ty;
  };
}
/** x of the brook in the East Valley */
export function brookX(y: number) { return 103 + 4 * Math.sin(y / 9) + 2 * Math.sin(y / 4.3 + 2); }
const ridgeX = (y: number) => 76 + 2 * Math.sin(y / 7 + 1);
const LAKE = { y: 80, rx: 9, ry: 5.5 };
const distOld = (x: number, y: number) => Math.hypot(Math.max(0, x - (OLD_W - 1)), Math.max(0, y - (OLD_H - 1)));
const isOld = (x: number, y: number) => x < OLD_W && y < OLD_H;

/** Grow a 64×48 map in place to LAND_W×LAND_H (old tiles keep their coordinates). Deterministic per seed. */
export function extendWorld(map: WorldMap, seed: number): Place[] {
  const W = LAND_W, H = LAND_H, ow = map.width, oh = map.height;
  const rng = new Rng((seed * 9301 + 49297) | 0);
  const idx = (x: number, y: number) => y * W + x;
  const terrain: Terrain[] = new Array(W * H).fill("grass");
  const elevation: number[] = new Array(W * H).fill(0);
  for (let y = 0; y < oh; y++) for (let x = 0; x < ow; x++) {
    terrain[idx(x, y)] = map.terrain[y * ow + x]!;
    elevation[idx(x, y)] = map.elevation[y * ow + x]!;
  }
  const old = (x: number, y: number) => x < ow && y < oh;
  const nearestOld = (x: number, y: number) => idx(Math.min(x, ow - 1), Math.min(y, oh - 1));
  const n1 = valueNoise(rng, W, H, 12), n2 = valueNoise(rng, W, H, 5), n3 = valueNoise(rng, W, H, 2.5);
  const forestN = valueNoise(rng, W, H, 6), meadowN = valueNoise(rng, W, H, 5), sandN = valueNoise(rng, W, H, 3);
  const lakeX = riverX(LAKE.y);
  const lakeD = (x: number, y: number) => Math.hypot((x - lakeX) / LAKE.rx, (y - LAKE.y) / LAKE.ry);
  const sstep = (t: number) => { t = clamp(t); return t * t * (3 - 2 * t); };

  // ---- elevation
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (old(x, y)) continue;
    let e = n1(x, y) * 0.6 + n2(x, y) * 0.3 + n3(x, y) * 0.1;
    const pass = Math.exp(-((y - 22) ** 2) / 20);
    if (y < 72) e += 0.36 * Math.exp(-((x - ridgeX(y)) ** 2) / 10) * (1 - 0.9 * pass) * sstep((x - 66) / 4);
    e += 0.5 * Math.exp(-((x - 112) ** 2 + (y - 85) ** 2) / 140);     // Rock Head (south-east)
    e += 0.32 * Math.exp(-((x - 12) ** 2 + (y - 74) ** 2) / 110);     // wooded hill (south-west)
    e += 0.12 * Math.exp(-((x - 88) ** 2 + (y - 4) ** 2) / 90);       // north hills
    const dr = Math.abs(x - riverX(y)); if (dr < 7) e *= 0.55 + 0.45 * dr / 7;
    const db = Math.abs(x - brookX(y)); if (x > 80 && db < 10) e *= 0.6 + 0.4 * db / 10;
    const dl = lakeD(x, y); if (dl < 2.2) e *= 0.45 + 0.25 * dl;
    let en = clamp((e - 0.12) / 0.8);
    if (Math.abs(y - 23) < 5 && x < 100) en = Math.min(en, 0.62 + Math.abs(y - 23) * 0.04); // the pass for the east road
    const d = distOld(x, y);
    if (d < 7) en = elevation[nearestOld(x, y)]! * (1 - sstep(d / 7)) + en * sstep(d / 7);
    elevation[idx(x, y)] = en;
  }
  // ---- terrain
  const water = (x: number, y: number) => {
    if (lakeD(x, y) < 1 + 0.22 * (n3(x, y) - 0.5)) return true;
    if (Math.abs(x - riverX(y)) < 1.35) return true;
    if (x > 80 && Math.abs(x - brookX(y)) < 0.8) return true;
    return false;
  };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (old(x, y)) continue;
    const i = idx(x, y);
    const dr = Math.abs(x - riverX(y)), db = x > 80 ? Math.abs(x - brookX(y)) : 99, dl = lakeD(x, y);
    let f = forestN(x, y);
    if (x >= 60 && x < 98 && y < 20) f += 0.22;                       // North Wood
    if (x < 44 && y >= 50) f += 0.26;                                  // pine wood
    if (x > 84 && y > 3 && y < 72 && db < 15) f -= 0.24;               // open East Valley
    if (dl < 2.3) f -= 0.16;
    if (x > 64 && x < 82 && y > 30 && y < 70) f += 0.12;               // wooded ridge
    let t: Terrain = "grass";
    if (meadowN(x, y) > (db < 15 || dl < 2.5 ? 0.5 : 0.57)) t = "meadow";
    if (f > 0.66) t = "forest";
    if (elevation[i]! > 0.8) t = "rock";
    if (water(x, y)) t = "water";
    else if ((dr < 2.4 || db < 1.7 || dl < 1.28) && sandN(x, y) > 0.47) t = "sand";
    // seam: continue the old board's ground cover for a few tiles
    const d = distOld(x, y);
    if (d < 3.5 && t !== "water") {
      const ot = terrain[nearestOld(x, y)]!;
      if (rng.chance(1 - d / 3.8)) t = ot === "forest" || ot === "meadow" || ot === "rock" || ot === "sand" || ot === "grass" ? ot : "grass";
    }
    terrain[i] = t;
  }

  // ---- places (before props: fertile land becomes an open clearing)
  const places: Place[] = [];
  const count = (cx: number, cy: number, r: number, ok: (t: Terrain, x: number, y: number) => boolean) => {
    let n = 0;
    for (let y = Math.max(0, cy - Math.ceil(r)); y <= Math.min(H - 1, cy + r); y++) for (let x = Math.max(0, cx - Math.ceil(r)); x <= Math.min(W - 1, cx + r); x++)
      if (Math.hypot(x - cx, y - cy) <= r && ok(terrain[idx(x, y)]!, x, y)) n++;
    return n;
  };
  const walk = (t: Terrain) => t !== "water" && t !== "rock";
  const nearWater = (x: number, y: number) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => { const xx = x + dx!, yy = y + dy!; return xx >= 0 && yy >= 0 && xx < W && yy < H && terrain[idx(xx, yy)] === "water"; });
  const best = (box: [number, number, number, number], score: (x: number, y: number) => number, minDist = 4) => {
    let bx = -1, by = -1, bs = -Infinity;
    for (let y = box[1]; y <= box[3]; y += 1) for (let x = box[0]; x <= box[2]; x += 1) {
      if (x < 0 || y < 0 || x >= W || y >= H || isOld(x, y) || distOld(x, y) < minDist) continue;
      if (!walk(terrain[idx(x, y)]!)) continue;
      if (places.some((p) => Math.hypot(p.x - x, p.y - y) < p.r + 4)) continue;
      const s = score(x, y) + rng.next() * 0.5;
      if (s > bs) { bs = s; bx = x; by = y; }
    }
    return bx < 0 || bs <= 0 ? null : { x: bx, y: by };
  };
  const add = (kind: PlaceKind, name: string, at: string, p: Pt | null, r: number) => {
    if (!p) return null;
    const pl: Place = { id: `p${places.length}`, kind, name, at, x: p.x, y: p.y, r };
    places.push(pl);
    return pl;
  };
  const open = (t: Terrain) => t === "grass" || t === "meadow";
  const fertile = (name: string, at: string, box: [number, number, number, number]) => {
    const p = add("fertile", name, at, best(box, (x, y) => count(x, y, 4.5, (t) => open(t) || t === "forest") - count(x, y, 5, (t) => t === "water" || t === "rock" || t === "road") * 3, 6), 4.6);
    if (!p) return;
    const tiles: number[] = [];
    for (let y = p.y - 5; y <= p.y + 5; y++) for (let x = p.x - 5; x <= p.x + 5; x++) {
      if (x < 0 || y < 0 || x >= W || y >= H || isOld(x, y)) continue;
      const d = Math.hypot(x - p.x, y - p.y);
      const t = terrain[idx(x, y)]!;
      if (d <= 3.2 && t === "forest") terrain[idx(x, y)] = rng.chance(0.6) ? "meadow" : "grass"; // a clearing
      if (d <= p.r && (open(terrain[idx(x, y)]!) || terrain[idx(x, y)] === "forest") && !nearWater(x, y)) tiles.push(idx(x, y));
    }
    tiles.sort((a, b) => Math.hypot(a % W - p.x, ((a / W) | 0) - p.y) - Math.hypot(b % W - p.x, ((b / W) | 0) - p.y));
    p.tiles = tiles.slice(0, 44);
  };
  const forestEdge = (x: number, y: number) => terrain[idx(x, y)] === "forest" && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => { const xx = x + dx!, yy = y + dy!; return xx >= 0 && yy >= 0 && xx < W && yy < H && open(terrain[idx(xx, yy)]!); });
  const PN = T.places;
  fertile(PN.alder!.name, PN.alder!.at, [84, 8, 118, 40]);
  fertile(PN.meadow!.name, PN.meadow!.at, [28, 56, 70, 74]);
  fertile(PN.slope!.name, PN.slope!.at, [4, 50, 38, 64]);
  fertile(PN.valley!.name, PN.valley!.at, [84, 44, 120, 72]);
  add("berries", PN.berryThicket!.name, PN.berryThicket!.at, best([64, 2, 96, 22], (x, y) => count(x, y, 3, (t, xx, yy) => forestEdge(xx, yy))), 3);
  add("berries", PN.bramble!.name, PN.bramble!.at, best([4, 50, 40, 74], (x, y) => count(x, y, 3, (t, xx, yy) => forestEdge(xx, yy))), 3);
  add("mushrooms", PN.mushroom!.name, PN.mushroom!.at, best([2, 66, 36, 94], (x, y) => count(x, y, 3, (t) => t === "forest")), 3);
  add("hunting", PN.gameTrail!.name, PN.gameTrail!.at, best([64, 28, 84, 66], (x, y) => count(x, y, 5, (t) => t === "forest")), 5);
  add("hunting", PN.wallow!.name, PN.wallow!.at, best([2, 70, 40, 94], (x, y) => count(x, y, 5, (t) => t === "forest")), 5);
  add("fishing", PN.pond!.name, PN.pond!.at, best([Math.round(lakeX) - 12, LAKE.y - 9, Math.round(lakeX) + 12, LAKE.y], (x, y) => (nearWater(x, y) && lakeD(x, y) < 1.6 ? 10 - Math.abs(y - (LAKE.y - LAKE.ry)) : 0), 2), 4);
  add("fishing", PN.trout!.name, PN.trout!.at, best([86, 26, 120, 60], (x, y) => (nearWater(x, y) ? 5 + count(x, y, 2, (t) => t === "water") : 0), 2), 3);
  add("clay", PN.clay!.name, PN.clay!.at, best([24, 82, 74, 95], (x, y) => (nearWater(x, y) ? 3 + count(x, y, 2, (t) => t === "sand") : 0), 2), 2);
  add("stone", PN.quarry!.name, PN.quarry!.at, best([92, 66, 126, 94], (x, y) => count(x, y, 2.5, (t) => t === "rock") * (count(x, y, 1, (t) => t === "rock") < 4 ? 1 : 0)), 2);
  const ruin = add("ruins", PN.ruin!.name, PN.ruin!.at, best([96, 52, 126, 76], (x, y) => elevation[idx(x, y)]! * 10 - (terrain[idx(x, y)] === "water" ? 99 : 0)), 2);
  if (ruin) for (let y = ruin.y - 2; y <= ruin.y + 2; y++) for (let x = ruin.x - 2; x <= ruin.x + 2; x++) if (x >= 0 && y >= 0 && x < W && y < H && terrain[idx(x, y)] === "forest") terrain[idx(x, y)] = "grass";

  // ---- roads: continue the old east and south roads into the new land
  const cost = (i: number) => {
    const x = i % W, y = (i / W) | 0;
    if (old(x, y)) return Infinity;
    switch (terrain[i]) { case "road": return 1; case "water": return 30; case "rock": return 14; case "forest": return 6; case "field": return 7; default: return 4; }
  };
  const carve = (sx: number, sy: number, gx: number, gy: number) => {
    if (terrain[idx(gx, gy)] === "water" || terrain[idx(gx, gy)] === "rock") terrain[idx(gx, gy)] = "grass";
    const p = astar(W, H, cost, idx(sx, sy), idx(gx, gy), 1);
    if (p) for (const i of p) terrain[i] = "road";
  };
  for (let y = 0; y < oh; y++) if (terrain[idx(ow - 1, y)] === "road") carve(ow, y, W - 1, Math.min(H - 1, y + 2));
  for (let x = 0; x < ow; x++) if (terrain[idx(x, oh - 1)] === "road") carve(x, oh, Math.round(lakeX) + 16, H - 1);

  // ---- props for the new land (same rules as world.ts)
  const props: Prop[] = [...map.props];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (old(x, y)) continue;
    const i = idx(x, y), t = terrain[i], e = elevation[i]!;
    const tree = (): Prop["kind"] => (e > 0.55 || x > 62 ? (rng.chance(0.7) ? "tree_pine" : "tree_oak") : (rng.chance(0.75) ? "tree_oak" : "tree_pine"));
    if (t === "forest") {
      const n = rng.chance(0.55) ? 2 : 1;
      for (let k = 0; k < n; k++) props.push({ kind: tree(), x: x + rng.range(0.15, 0.85), y: y + rng.range(0.2, 0.9), v: rng.next() });
      if (rng.chance(0.06)) props.push({ kind: "bush", x: x + rng.range(0.2, 0.8), y: y + rng.range(0.2, 0.8), v: rng.next() });
    } else if (t === "grass" || t === "meadow") {
      if (rng.chance(t === "meadow" ? 0.18 : 0.03)) props.push({ kind: "flowers", x: x + rng.range(0.2, 0.8), y: y + rng.range(0.2, 0.8), v: rng.next() });
      else if (rng.chance(0.04)) props.push({ kind: "bush", x: x + rng.range(0.2, 0.8), y: y + rng.range(0.2, 0.8), v: rng.next() });
      else if (rng.chance(0.03)) props.push({ kind: tree(), x: x + rng.range(0.2, 0.8), y: y + rng.range(0.3, 0.9), v: rng.next() });
      else if (rng.chance(0.01)) props.push({ kind: "stone", x: x + rng.range(0.2, 0.8), y: y + rng.range(0.2, 0.8), v: rng.next() });
    } else if (t === "rock") {
      if (rng.chance(0.3)) props.push({ kind: "stone", x: x + rng.range(0.2, 0.8), y: y + rng.range(0.2, 0.8), v: rng.next() });
      if (rng.chance(0.1)) props.push({ kind: "tree_pine", x: x + rng.range(0.2, 0.8), y: y + rng.range(0.3, 0.9), v: rng.next() });
    } else if (t === "sand") {
      if (rng.chance(0.06)) props.push({ kind: "stone", x: x + rng.range(0.2, 0.8), y: y + rng.range(0.2, 0.8), v: rng.next() });
    }
  }
  // ruins: a broken square of big stones on the hill
  if (ruin) {
    const inR = (p: Prop) => Math.abs(p.x - ruin.x - 0.5) < 2.6 && Math.abs(p.y - ruin.y - 0.5) < 2.6;
    for (let k = props.length - 1; k >= 0; k--) if (!isOld(props[k]!.x, props[k]!.y) && inR(props[k]!)) props.splice(k, 1);
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2;
      if (rng.chance(0.25)) continue; // gaps in the wall
      const s = 1.9 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a)));
      props.push({ kind: "stone", x: ruin.x + 0.5 + Math.cos(a) * s, y: ruin.y + 0.5 + Math.sin(a) * s, v: 0.75 + rng.next() * 0.25 });
    }
    props.push({ kind: "stone", x: ruin.x + 0.4, y: ruin.y + 0.6, v: 0.95 }, { kind: "stump", x: ruin.x + 1.3, y: ruin.y - 0.2, v: 0.5 });
  }
  props.sort((a, b) => a.y - b.y);

  map.width = W; map.height = H;
  map.terrain = terrain;
  map.elevation = elevation.map((e) => Math.round(e * 1000) / 1000);
  map.props = props;
  return places;
}

function packBits(a: Uint8Array): string {
  const b = new Uint8Array(Math.ceil(a.length / 8));
  for (let i = 0; i < a.length; i++) if (a[i]) b[i >> 3]! |= 1 << (i & 7);
  return Buffer.from(b).toString("base64");
}
function unpackBits(s: string, n: number): Uint8Array {
  const b = Buffer.from(s, "base64");
  const a = new Uint8Array(n);
  for (let i = 0; i < n; i++) a[i] = (b[i >> 3]! >> (i & 7)) & 1;
  return a;
}

// ---------------------------------------------------------------- the module
export class Land {
  known: Uint8Array = new Uint8Array(0);
  places: Place[] = [];
  clearing?: Clearing;
  newFields: number[] = [];
  grain?: LandSave["grain"];
  lastBuy = -999;
  /** motion kind → day asked / rejected */
  asked: Record<string, number> = {};
  rejected: Record<string, number> = {};
  ration: 0 | 1 | 2 = 0;
  famineYear: Record<string, number> = {};
  stats: Record<string, number> = {};
  private factor = 1;
  private reserve = 99;
  private cons = 100;
  private nextReveal = 0;
  private fogDirty = false;
  private lastFog = -1e9;
  private frontier?: Pt[];
  private viewCache?: LandView;
  private viewAt = -1;
  private trip = new Map<string, number>();
  /** exploration budget (tiles); refilled daily, spent by revealing — keeps the pace steady */
  budget = 30;
  private registered = false;

  constructor(private s: Sim) {}

  private cnt(k: string, v = 1) { this.stats[k] = (this.stats[k] ?? 0) + v; }
  private get W() { return this.s.map.width; }
  private day() { return this.s.dayAbs(); }

  // ------------------------------------------------------------ persistence / world growth
  /** call right after sim.map/buildings are set (fresh world or loaded save), before indexWorld */
  load(d?: Partial<LandSave>) {
    const m = this.s.map;
    if (m.width < LAND_W || m.height < LAND_H) {
      if (m.width !== OLD_W || m.height !== OLD_H) { this.known = new Uint8Array(m.width * m.height).fill(1); return; } // unknown layout: leave as is
      this.places = extendWorld(m, this.s.seed);
      this.known = new Uint8Array(LAND_W * LAND_H);
      // the old board and a ragged strip around it (what one sees from the village edge)
      const edge = (x: number, y: number) => 1.2 + 2.2 * (0.5 + 0.5 * Math.sin(x * 0.61 + y * 0.23) * Math.sin(y * 0.47 - x * 0.19 + 1.3));
      for (let y = 0; y < LAND_H; y++) for (let x = 0; x < LAND_W; x++) if (isOld(x, y) || distOld(x, y) <= edge(x, y)) this.known[y * LAND_W + x] = 1;
      m.known = packBits(this.known);
      this.cnt("extended");
      return;
    }
    const n = m.width * m.height;
    this.known = d?.known ? unpackBits(d.known, n) : m.known ? unpackBits(m.known, n) : new Uint8Array(n).fill(1);
    m.known = packBits(this.known);
    this.places = d?.places ?? [];
    this.clearing = d?.clearing;
    this.newFields = d?.newFields ?? [];
    this.grain = d?.grain;
    this.lastBuy = d?.lastBuy ?? -999;
    this.asked = d?.asked ?? {};
    this.rejected = d?.rejected ?? {};
    this.ration = d?.ration ?? 0;
    this.famineYear = d?.famineYear ?? {};
    this.stats = d?.stats ?? {};
  }
  save(): LandSave {
    return {
      v: 1, known: packBits(this.known), places: this.places, clearing: this.clearing, newFields: this.newFields, grain: this.grain,
      lastBuy: this.lastBuy, asked: this.asked, rejected: this.rejected, ration: this.ration, famineYear: this.famineYear, stats: this.stats,
    };
  }

  // ------------------------------------------------------------ queries for sim.ts
  isKnown(i: number) { return this.known[i] !== 0; }
  /** generic tile pools (explore, play, healers, wolves, flood helpers …) only cover the home range */
  inHome(x: number, y: number) { return isOld(x, y) || (distOld(x, y) <= 8 && this.known[y * this.W + x] === 1); }
  /** share of the new land that is explored, 0..1 */
  knownShare() {
    let n = 0, k = 0;
    for (let y = 0; y < this.s.map.height; y++) for (let x = 0; x < this.W; x++) { if (isOld(x, y)) continue; n++; if (this.known[y * this.W + x]) k++; }
    return n ? k / n : 1;
  }
  /** multiplier on a farmer's yield (land vs. labour); 0 while busy with non-field land work */
  farmYield(a: Agent) {
    const k = a.task?.kind;
    if (k && k.startsWith("land_") && k !== "land_field") return 0;
    return this.factor;
  }
  /** food eaten per meal and hunger left afterwards (rations) */
  portion(): { food: number; hunger: number } {
    return this.ration === 2 ? { food: 0.55, hunger: 0.1 } : this.ration === 1 ? { food: 0.75, hunger: 0.05 } : { food: 1, hunger: 0 };
  }
  placeName(a: Agent): string | undefined {
    const x = Math.floor(a.x), y = Math.floor(a.y);
    if (this.inHome(x, y)) return undefined;
    const p = this.places.filter((p) => p.found !== undefined && Math.hypot(p.x - a.x, p.y - a.y) < p.r + 3).sort((p, q) => Math.hypot(p.x - a.x, p.y - a.y) - Math.hypot(q.x - a.x, q.y - a.y))[0];
    if (p) return p.at;
    return x >= 72 ? T.outEast : y >= 60 ? T.outSouth : T.outside;
  }

  private computeFactor() {
    const farmers = this.s.living().filter((a) => a.info.job === "farmer").length;
    const fields = this.s.tiles?.fields.length ?? 0;
    const per = fields / Math.max(1, farmers);
    // diminishing returns: 22 tiles per farmer ≈ the old balance (factor 1); more land helps, more hands on the same land less
    this.factor = farmers ? 1.582 * (1 - Math.exp(-per / 22)) : 1;
    return { farmers, fields };
  }

  // ------------------------------------------------------------ exploration
  private frontierTiles(): Pt[] {
    if (this.frontier) return this.frontier;
    const W = this.W, H = this.s.map.height, out: Pt[] = [];
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const i = y * W + x;
      if (!this.known[i] || !this.s.walkable(i)) continue;
      if (!this.known[i + 1] || !this.known[i - 1] || !this.known[i + W] || !this.known[i - W]) out.push({ x, y });
    }
    this.frontier = out;
    return out;
  }
  private exploring() { let n = 0; for (const id of this.trip.keys()) { const a = this.s.agents.get(id); if (a?.alive && a.task?.kind === "explore") n++; else this.trip.delete(id); } return n; }

  /** leisure "explores the area": sometimes a trip to the edge of the known land (tiles to wander), else undefined */
  explorePool(a: Agent): Pt[] | undefined {
    const s = this.s, r = s.rng;
    if (s.age(a) < 14 || a.info.job === "child" || s.age(a) > 68) return undefined;
    const fr = this.frontierTiles();
    if (!fr.length || this.budget <= 0 || this.exploring() >= 2) return undefined;
    const p = 0.02 + a.info.temperament.curiosity * 0.05 + Math.max(0, a.beliefs.Neues ?? 0) * 0.03 + (this.ration ? 0.03 : 0);
    if (!r.chance(p)) return undefined;
    // prefer the near edge of the known world
    let tgt = fr[0]!, bd = Infinity;
    for (let k = 0; k < 14; k++) {
      const c = r.pick(fr);
      const d = Math.hypot(c.x - CX, c.y - CY) * r.range(0.7, 1.35);
      if (d < bd) { bd = d; tgt = c; }
    }
    const W = this.W, H = this.s.map.height, pool: Pt[] = [];
    for (let y = Math.max(0, tgt.y - 4); y <= Math.min(H - 1, tgt.y + 4); y++) for (let x = Math.max(0, tgt.x - 4); x <= Math.min(W - 1, tgt.x + 4); x++)
      if (s.walkable(y * W + x) && Math.hypot(x - tgt.x, y - tgt.y) <= 4.2) pool.push({ x, y });
    this.trip.set(a.info.id, 0);
    this.cnt("trips");
    return pool.length ? pool : [tgt];
  }

  /** reveal tiles around (x, y); returns the number of newly known tiles */
  private reveal(cx: number, cy: number, rad: number, by: Agent) {
    const W = this.W, H = this.s.map.height;
    let n = 0;
    for (let y = Math.max(0, Math.floor(cy - rad)); y <= Math.min(H - 1, Math.ceil(cy + rad)); y++)
      for (let x = Math.max(0, Math.floor(cx - rad)); x <= Math.min(W - 1, Math.ceil(cx + rad)); x++) {
        const i = y * W + x;
        if (this.known[i] || Math.hypot(x + 0.5 - cx, y + 0.5 - cy) > rad) continue;
        this.known[i] = 1; n++;
      }
    if (!n) return 0;
    this.frontier = undefined;
    this.fogDirty = true;
    this.cnt("revealed", n);
    this.budget -= n;
    this.trip.set(by.info.id, (this.trip.get(by.info.id) ?? 0) + n);
    for (const p of this.places) if (p.found === undefined && this.known[p.y * W + p.x]) this.discover(p, by);
    return n;
  }

  private discover(p: Place, a: Agent) {
    const s = this.s;
    p.found = this.day(); p.by = a.info.name;
    this.cnt("found:" + p.kind);
    const first = this.places.filter((q) => q.kind === p.kind && q.found !== undefined).length === 1;
    const kind = T.kind[p.kind];
    if (first || p.kind === "fertile" || p.kind === "ruins") s.addChron("discovery", T.discoveredChron[p.kind](a.info.name, p.name), [a.info.id], 0);
    else s.story(`ort:${p.id}`, 1, "discovery", T.discoveredStory(a.info.name, kind, p.name), [a.info.id], 0);
    s.remember(a, T.discoveredMemory(kind, p.name));
    s.setEmotion(a, "joy", 0.6);
    if (p.kind === "ruins") {
      const c = Math.round(s.rng.range(15, 40));
      a.coins += c;
      s.remember(a, T.ruinCoins(c));
      s.know.observe(a, 3);
    }
    for (const o of s.living()) if (o !== a && o.info.homeId === a.info.homeId) s.remember(o, T.discoveredHousehold(a.info.name, kind, p.name));
  }

  // ------------------------------------------------------------ per step
  step() {
    const s = this.s;
    if (s.T >= this.nextReveal) {
      this.nextReveal = s.T + 8;
      for (const a of s.agents.values()) {
        if (!a.alive || a.inside || !a.task) continue;
        const t = a.task;
        const rad = t.kind === "explore" ? (this.trip.has(a.info.id) ? 2.5 : 1.8) : t.activity === "exploring" ? 1.5 : t.kind.startsWith("land_") ? 1.2 : 0;
        if (rad) { const n = this.reveal(a.x, a.y, rad, a); if (n) this.cnt("rv:" + t.kind + (this.trip.has(a.info.id) ? "*" : ""), n); }
      }
    }
    if (this.grain && s.T >= this.grain.at) this.deliverGrain();
    if (this.fogDirty && s.T - this.lastFog > 30) {
      this.fogDirty = false; this.lastFog = s.T;
      s.map.known = packBits(this.known);
      s.outbox.push({ type: "fog", known: s.map.known });
      s.indexWorld(); // home-range pools may have grown
    }
  }

  // ------------------------------------------------------------ tasks
  private near(c: Pt, rad: number, list: Pt[]) { return list.filter((p) => Math.abs(p.x - c.x) <= rad && Math.abs(p.y - c.y) <= rad); }
  private placeTiles(p: Place, water = false) {
    const W = this.W, H = this.s.map.height, out: Pt[] = [];
    for (let y = Math.max(0, p.y - p.r); y <= Math.min(H - 1, p.y + p.r); y++) for (let x = Math.max(0, p.x - p.r); x <= Math.min(W - 1, p.x + p.r); x++) {
      const i = y * W + x;
      if (!this.s.walkable(i)) continue;
      if (water && ![i + 1, i - 1, i + W, i - W].some((j) => this.s.map.terrain[j] === "water")) continue;
      out.push({ x, y });
    }
    return out.length ? out : [{ x: p.x, y: p.y }];
  }
  private found(kind: PlaceKind, from: Pt, maxD = 90) {
    return this.places.filter((p) => p.kind === kind && p.found !== undefined && Math.hypot(p.x - from.x, p.y - from.y) < maxD);
  }
  private mk(a: Agent, kind: string, tiles: Pt[], dur: number, intentWalk: string, intentDo: string, onDone?: (x: Agent) => void, carry?: Task["carryDo"], activity: Task["activity"] = "working"): Task {
    const dest = this.s.rng.pick(tiles);
    return { kind, activity, duration: dur, intentWalk, intentDo, dest, wander: { tiles: this.near(dest, 3, tiles), next: 0 }, onDone, carryDo: carry, carryWalk: carry === "herbs" ? "herbs" : "tools" };
  }
  private addFood(n: number, src: string) {
    // [Economy] food arrives as real goods (fish, berries/mushrooms/roots as gemuese, bought grain as korn); n is in rations
    const ec = this.s.economy, g = src === "fisch" ? "fisch" : src === "kauf" ? "korn" : "gemuese";
    if (src !== "kauf") n *= this.s.entw?.mult(src === "fisch" ? "fisch" : "sammeln") ?? 1; // [Development] fish trap, herbalism
    if (ec) ec.add(g, n / (g === "korn" ? 0.75 : g === "gemuese" ? 0.7 : 1), "land:" + src); else this.s.food += n;
    this.cnt("food:" + src, n);
  }

  fishTask(a: Agent, dur: number): Task | undefined {
    const s = this.s, r = s.rng;
    const home = s.bById.get(a.info.homeId)?.door ?? { x: CX, y: CY };
    const spots = this.found("fishing", home, 75);
    const winter = s.season() === "winter" ? 0.6 : 1;
    if (spots.length && r.chance(0.65)) {
      const p = r.pick(spots);
      return this.mk(a, "land_fish", this.placeTiles(p, true), dur, T.fishWalk(p.at), T.fishDo(p.at), (x) => {
        const n = r.range(3, 6) * winter * (r.chance(0.12) ? 0 : 1);
        this.addFood(n, "fisch");
        if (n === 0) s.remember(x, T.noFish(p.at));
        else if (r.chance(0.08)) s.story(`fang:${x.info.id}`, 20, "misc", T.fishCatch(x.info.name, p.at), [x.info.id]);
      }, "tools");
    }
    const river = this.near(home, 16, s.tiles.river);
    if (!river.length) return undefined;
    return this.mk(a, "land_fish", river, dur, T.riverWalk, T.riverDo, () => this.addFood(r.range(1.2, 3) * winter, "fisch"), "tools");
  }

  gatherTask(a: Agent, dur: number, leisure: boolean): Task | undefined {
    const s = this.s, r = s.rng;
    const d = this.day() % DAYS_PER_YEAR;
    const home = s.bById.get(a.info.homeId)?.door ?? { x: CX, y: CY };
    const kid = s.age(a) < 14;
    const maxD = kid ? 40 : 85;
    const berries = d >= 120 && d < 235 ? this.found("berries", home, maxD) : [];
    const mush = d >= 165 && d < 280 ? this.found("mushrooms", home, maxD) : [];
    const pool = [...berries, ...mush];
    if (pool.length && (leisure || r.chance(0.8))) {
      const p = r.pick(pool);
      const what = p.kind === "berries" ? T.berries : T.mushrooms;
      return this.mk(a, "land_gather", this.placeTiles(p), dur, T.gatherWalk(what, p.at), T.gatherDo(what, p.at), (x) => {
        this.addFood(r.range(3, 7) * (kid ? 0.6 : 1), p.kind);
        if (r.chance(0.06)) s.story(`sammeln:${p.id}`, 10, "misc", T.gatherStory(x.info.name, what, p.at), [x.info.id]);
      }, "herbs");
    }
    if (leisure && !this.ration) return undefined;
    // in hunger times: forage at the forest edge (nuts, roots, herbs) – little, but something
    const forest = this.near(home, 18, s.tiles.forest);
    if (!forest.length) return undefined;
    const season = s.season();
    return this.mk(a, "land_gather", forest, dur, T.forageWalk, T.forageDo, () => this.addFood(r.range(1, 3) * (season === "winter" ? 0.5 : 1), "wald"), "herbs");
  }

  private clearTask(a: Agent, dur: number): Task | undefined {
    const c = this.clearing;
    if (!c || c.done >= c.tiles.length) return undefined;
    const p = this.places.find((q) => q.id === c.place);
    if (!p) return undefined;
    const W = this.W;
    const next = c.tiles.slice(c.done, c.done + 8).map((i) => ({ x: i % W, y: (i / W) | 0 }));
    const forest = this.s.map.terrain[c.tiles[c.done]!] === "forest";
    return this.mk(a, "land_clear", next, dur, T.clearWalk(p.at), forest ? T.clearForest : T.clearOpen,
      () => this.clearWork(dur), "tools");
  }

  private stoneTask(a: Agent, dur: number): Task | undefined {
    const s = this.s, r = s.rng;
    const home = s.bById.get(a.info.homeId)?.door ?? { x: CX, y: CY };
    const sites = [...this.found("stone", home), ...this.found("clay", home)];
    if (!sites.length) return undefined;
    const p = r.pick(sites);
    const stone = p.kind === "stone";
    return this.mk(a, "land_stone", this.placeTiles(p), dur, stone ? T.quarryWalk : T.clayWalk, stone ? T.quarryDo : T.clayDo, (x) => {
      const c = r.range(2, 5);
      x.coins += c; s.treasury += c * 0.6; this.cnt("stoneTaler", c * 1.6);
      s.economy?.add(stone ? "stein" : "lehm", dur / 60 * (stone ? 2.2 : 3), stone ? "steinbruch" : "lehmgrube"); // [Economy] real stone / clay
    }, "tools");
  }

  /** work hours: land tasks first (before life.ts trades and the old job tasks); undefined = old behaviour */
  workTask(a: Agent, _wp: unknown, workEnd: number): Task | undefined {
    const s = this.s, r = s.rng, job = a.info.job, season = s.season();
    const left = Math.max(15, (workEnd - s.hour()) * 60);
    const dur = Math.min(left, r.range(70, 150));
    if (left < 60) return undefined; // too late for a long walk
    const hunger = this.ration > 0;
    if (job === "farmer") {
      if (this.clearing && r.chance(season === "winter" ? 0.4 : season === "spring" ? 0.15 : season === "summer" ? 0.1 : 0.03)) { const t = this.clearTask(a, dur); if (t) return t; }
      if (season === "winter" && r.chance(hunger ? 0.55 : 0.3)) return (hunger && r.chance(0.3) ? this.gatherTask(a, dur, false) : undefined) ?? this.fishTask(a, dur);
      if (season === "spring" && hunger && r.chance(0.3)) return this.fishTask(a, dur);
      if (this.newFields.length && season !== "winter" && r.chance(this.newFields.length / Math.max(1, s.tiles.fields.length) * 1.3)) {
        const W = this.W, tiles = this.newFields.map((i) => ({ x: i % W, y: (i / W) | 0 }));
        const verb = season === "spring" ? T.newFieldDo.spring : season === "summer" ? T.newFieldDo.summer : T.newFieldDo.other;
        const dest = r.pick(tiles);
        return { kind: "land_field", activity: "working", duration: dur, intentWalk: T.newFieldWalk, intentDo: verb, dest, wander: { tiles: this.near(dest, 2, tiles), next: 0 }, carryDo: season === "autumn" ? "wheat" : undefined };
      }
      return undefined;
    }
    if (job === "woodcutter") {
      if (this.clearing && r.chance(0.35)) { const t = this.clearTask(a, dur); if (t) return t; }
      if (r.chance(0.06)) return this.stoneTask(a, dur);
      return undefined;
    }
    if (job === "smith" && r.chance(0.05)) return this.stoneTask(a, dur);
    if (hunger && ["weaver", "merchant", "scholar", "watchman", "smith", "teacher"].includes(job) && r.chance(0.2))
      return r.chance(0.5) ? this.fishTask(a, dur) : this.gatherTask(a, dur, false);
    return undefined;
  }

  /** free time: a gathering or fishing trip in season / hunger times; true = assigned */
  freeTime(a: Agent): boolean {
    const s = this.s, r = s.rng, h = s.hour(), age = s.age(a);
    if (age < 9 || age > 72 || h < 8 || h > 17.5) return false;
    const d = this.day() % DAYS_PER_YEAR;
    const season = d >= 120 && d < 280;
    const p = (season ? 0.04 : 0) + (this.ration ? 0.18 : 0);
    if (!p || !r.chance(p)) return false;
    const dur = r.range(60, 120);
    const t = age >= 14 && r.chance(this.ration ? 0.4 : 0.25) ? this.fishTask(a, dur) : this.gatherTask(a, dur, true);
    if (!t) return false;
    s.assign(a, t);
    this.cnt("freeTrips");
    return true;
  }

  /** life.ts hunters: tiles of a known hunting ground (bonus) or the unexplored forest edge */
  huntPool(a: Agent): { tiles: Pt[]; bonus: number } | undefined {
    const s = this.s, r = s.rng;
    const home = s.bById.get(a.info.homeId)?.door ?? { x: CX, y: CY };
    const grounds = this.found("hunting", home, 95);
    if (grounds.length && r.chance(0.6)) return { tiles: this.placeTiles(r.pick(grounds)), bonus: 1.4 };
    if (this.budget > 0 && r.chance(0.12)) {
      const fr = this.frontierTiles().filter((p) => s.map.terrain[p.y * this.W + p.x] === "forest" || r.chance(0.2));
      if (fr.length) { const c = r.pick(fr); return { tiles: this.near(c, 3, fr).concat([c]), bonus: 1 }; }
    }
    return undefined;
  }

  // ------------------------------------------------------------ clearing new fields
  private clearWork(minutes: number) {
    const c = this.clearing;
    if (!c) return;
    c.work += minutes;
    this.cnt("clearMin", minutes);
    const T = this.s.map.terrain;
    while (c.done < c.tiles.length) {
      const cost = T[c.tiles[c.done]!] === "forest" ? CLEAR_COST.forest : CLEAR_COST.open;
      if (c.work < cost) break;
      c.work -= cost; c.done++;
    }
    const pending = c.done - c.converted;
    if (pending >= 8 || (pending > 0 && c.done >= c.tiles.length) || (pending > 0 && this.s.T - c.lastPush > 4 * MINUTES_PER_DAY)) this.convert();
  }

  private convert() {
    const s = this.s, c = this.clearing!, W = this.W, H = s.map.height, TER = s.map.terrain;
    const p = this.places.find((q) => q.id === c.place)!;
    const tiles = c.tiles.slice(c.converted, c.done).filter((i) => TER[i] !== "water" && TER[i] !== "road" && !s.blocked[i]);
    const set = new Set(tiles);
    for (const i of tiles) TER[i] = "field";
    s.map.props = s.map.props.filter((pr) => !set.has(Math.floor(pr.y) * W + Math.floor(pr.x)));
    for (const i of tiles) s.map.props.push({ kind: "wheat", x: (i % W) + 0.5, y: ((i / W) | 0) + 0.5, v: s.rng.next() });
    s.map.props.sort((a, b) => a.y - b.y);
    this.newFields.push(...tiles);
    c.converted = c.done; c.lastPush = s.T;
    if (!c.road) {
      // a cart track from the new fields to the nearest road
      c.road = true;
      let bestI = -1, bd = Infinity;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const t = TER[y * W + x];
        if (t !== "road" && t !== "plaza") continue;
        const d = Math.hypot(x - p.x, y - p.y);
        if (d < bd && d > p.r) { bd = d; bestI = y * W + x; }
      }
      if (bestI >= 0) {
        let from = tiles[0] ?? p.y * W + p.x;
        const path = astar(W, H, (i) => (s.blocked[i] ? Infinity : TER[i] === "road" || TER[i] === "plaza" ? 1 : TER[i] === "water" ? 40 : TER[i] === "field" ? 2 : TER[i] === "forest" ? 6 : TER[i] === "rock" ? 14 : 3), from, bestI, 1);
        for (const i of path ?? []) if (TER[i] !== "plaza" && TER[i] !== "field") TER[i] = "road";
        s.map.props = s.map.props.filter((pr) => TER[Math.floor(pr.y) * W + Math.floor(pr.x)] !== "road");
        void from;
      }
    }
    s.indexWorld();
    this.computeFactor();
    this.cnt("fieldsCleared", tiles.length);
    if (c.done >= c.tiles.length) {
      p.cleared = true;
      this.clearing = undefined;
      s.addChron("event", T.clearedChron(p.name, c.done), [], 0);
      for (const a of s.living().filter((x) => x.info.job === "farmer" || x.info.job === "woodcutter")) s.setEmotion(a, "joy", 0.4);
    } else s.story(`rodung:${p.id}`, 6, "misc", T.clearingProgress(p.at, c.done, c.tiles.length), []);
    // clients rebuild the world (new fields + cart track)
    s.outbox.push(s.initMsg());
  }

  private startClearing(p: Place) {
    if (!p.tiles?.length) return;
    const T = this.s.map.terrain;
    const tiles = p.tiles.filter((i) => T[i] === "grass" || T[i] === "meadow" || T[i] === "forest");
    if (tiles.length < 6) { p.cleared = true; return; }
    this.clearing = { place: p.id, tiles, done: 0, converted: 0, work: 0, started: this.day(), road: false, lastPush: this.s.T };
    this.cnt("clearings");
  }

  // ------------------------------------------------------------ council motions (drama village council)
  private register() {
    const dr = this.s.drama as unknown as { extMotions?: Record<string, unknown>; motion?: (q: unknown) => void; hasMotion?: (e: string, s?: string) => boolean };
    if (this.registered || !dr?.extMotions) return;
    this.registered = true;
    const land = this;
    dr.extMotions["land_korn"] = {
      text: (q: { arg?: string }) => {
        const amt = Number(q.arg ?? 0);
        const M = T.motionGrain;
        return { title: M.title(Math.round(amt * GRAIN_PRICE)), yes: M.yes, no: M.no, lage: M.lage(Math.round(land.reserve), Math.round(land.s.treasury)) };
      },
      lean: (a: Agent) => (a.beliefs.Teilen ?? 0) * 0.35 + a.needs.hunger * 0.8 + (land.ration ? 0.35 : 0) + 0.1 - (a.coins > 300 ? 0.15 : 0),
      apply: (q: { arg?: string }, pass: boolean) => {
        if (!pass) { land.rejected["korn"] = land.day(); return ""; }
        return land.orderGrain(Number(q.arg ?? 0), "Rat");
      },
    };
    dr.extMotions["land_rodung"] = {
      text: (q: { arg?: string }) => {
        const p = land.places.find((x) => x.id === q.arg);
        const M = T.motionClear;
        return { title: M.title(p?.name), yes: M.yes, no: M.no, lage: M.lage(Math.round((land.s.tiles.fields.length) / Math.max(1, land.s.living().filter((x) => x.info.job === "farmer").length))) };
      },
      lean: (a: Agent) => (a.beliefs.Neues ?? 0) * 0.3 + (a.info.job === "farmer" || a.info.job === "woodcutter" ? 0.25 : 0) + a.needs.hunger * 0.5 + (land.ration ? 0.3 : 0) + 0.18 - a.info.temperament.anxiety * 0.1,
      apply: (q: { arg?: string }, pass: boolean) => {
        const p = land.places.find((x) => x.id === q.arg);
        if (!pass || !p) { land.rejected["rodung"] = land.day(); return ""; }
        land.startClearing(p);
        return land.clearing ? T.motionClear.applied(p.at) : "";
      },
    };
  }
  private motion(kind: string, arg: string, prio: number): boolean {
    const dr = this.s.drama as unknown as { extMotions?: Record<string, unknown>; motion?: (q: unknown) => void; hasMotion?: (e: string, s?: string) => boolean };
    if (!dr?.motion || !dr.extMotions?.[kind]) return false;
    if (dr.hasMotion?.(kind) || (kind === "land_korn" && dr.hasMotion?.("kornkauf"))) return true; // [Figures] the master of reckoning may have filed one already
    dr.motion({ kind: "ext", ext: kind, arg, prio });
    this.asked[kind] = this.day();
    return true;
  }

  private orderGrain(amount: number, how: string): string {
    const s = this.s;
    const cost = Math.min(s.treasury, Math.round(amount * GRAIN_PRICE));
    if (cost < 20 || this.grain) return "";
    s.treasury -= cost;
    this.grain = { at: s.T + Math.round(s.rng.range(1.2, 2.2) * MINUTES_PER_DAY), amount: Math.round(cost / GRAIN_PRICE), cost, how };
    this.lastBuy = this.day();
    this.cnt("grainOrders"); this.cnt("grainTaler", cost);
    return T.grainOrdered(cost);
  }
  private deliverGrain() {
    const s = this.s, g = this.grain!;
    this.grain = undefined;
    g.amount += s.gilden?.grainExtra(g.amount, g.cost) ?? 0; // [Guilds] the merchants' guild negotiated the cart
    this.addFood(g.amount, "kauf");
    const market = s.buildings.find((b) => b.kind === "market");
    const helpers = s.rng.shuffle(s.living().filter((a) => s.age(a) >= 16 && !a.inside && a.task?.kind !== "sleep")).slice(0, 5);
    if (market) for (const a of helpers) s.assign(a, { kind: "land_grain", activity: "working", duration: 40, intentWalk: T.grainWalk, intentDo: T.grainDo, dest: market.door, wander: { tiles: s.neighbourTiles(market.door, 2), next: 0 }, carryDo: "wheat" });
    s.addChron("event", T.grainArrived(g.amount, g.cost), helpers.map((a) => a.info.id), 0);
    for (const a of s.living()) if (a.needs.hunger > 0.4 || this.ration) s.setEmotion(a, "joy", 0.35);
  }

  // ------------------------------------------------------------ daily
  daily() {
    const s = this.s, d = this.day(), doy = d % DAYS_PER_YEAR;
    this.register();
    this.budget = Math.min(this.budget + DAILY_REVEAL * (this.s.entw?.mult("erkunden") ?? 1), DAILY_REVEAL * 4); // [Development] Nordstein
    const { farmers } = this.computeFactor();
    const living = s.living();
    const pop = living.length;
    this.cons = Math.max(1, pop * 1.8);
    this.reserve = s.food / this.cons;
    // expected shortfall until summer brings more than is eaten (winter ≈ 0.85, spring ≈ 0.45 of consumption)
    const winterLeft = doy >= 270 ? DAYS_PER_YEAR - doy : 0;
    const springLeft = doy >= 270 ? 90 : doy < 90 ? 90 - doy : 0;
    const deficit = this.cons * (winterLeft * 0.85 + springLeft * 0.45);
    const cover = deficit > 0 ? s.food / deficit : 99;
    const year = String(s.year());
    if (s.food < pop) { this.famineYear[year] = (this.famineYear[year] ?? 0) + 1; this.cnt("famineDays"); }
    // rations
    const old = this.ration;
    let lvl: 0 | 1 | 2 = 0;
    if (this.reserve < 4) lvl = 2;
    else if (this.reserve < 9 || cover < (old ? 0.75 : 0.55)) lvl = 1;
    if (lvl !== old) {
      this.ration = lvl;
      if (lvl > old) s.story(`ration:${lvl}`, 12, "event", lvl === 2 ? T.rationHard : T.rationLight, [], 0);
      else if (lvl === 0) s.story("ration:0", 12, "event", T.rationEnd, [], 0);
    }
    if (this.ration) this.cnt("rationDays");
    // buy grain with the treasury (Dorfrat), emergency purchase without vote
    if (!this.grain && s.treasury >= 60 && d - this.lastBuy >= 20 && (cover < 0.5 || this.reserve < 7) && (doy >= 255 || doy < 100 || this.reserve < 5)) {
      const want = Math.max(this.cons * 25, deficit * 0.75 - s.food);
      const amount = Math.min(want, (s.treasury * 0.7) / GRAIN_PRICE);
      const recentlyRejected = d - (this.rejected["korn"] ?? -999) < 15;
      const asked = d - (this.asked["land_korn"] ?? -999);
      if (this.reserve < 3 && (asked >= 4 || recentlyRejected) && d - (this.asked["notkauf"] ?? -999) >= 20) {
        this.asked["notkauf"] = d;
        const r = this.orderGrain(Math.min(amount, this.cons * 20), "Not");
        if (r) s.addChron("event", T.emergencyBuy(r), [], 0);
      } else if (!recentlyRejected && asked >= 10) {
        if (!this.motion("land_korn", String(Math.round(amount)), 5)) { const r = this.orderGrain(amount, "Rat"); if (r) s.addChron("event", T.councilBuy(r), [], 0); }
      }
    }
    // granary ("kornspeicher") after a hungry year (drama public works)
    const dr = s.drama as unknown as { rules?: { built: string[]; projects: { id: string }[] }; motion?: (q: unknown) => void };
    if (dr.rules && dr.motion && (this.famineYear[year] ?? 0) + (this.stats["grainOrders"] ?? 0) > 3 && !dr.rules.built.includes("kornspeicher")
      && !dr.rules.projects.some((p) => p.id === "kornspeicher") && s.treasury >= 400 && d - (this.asked["kornspeicher"] ?? -999) >= 45) {
      this.asked["kornspeicher"] = d;
      dr.motion({ kind: "project", project: "kornspeicher", prio: 4 });
    }
    // clearing fertile land (the village council decides)
    if (!this.clearing && d - (this.rejected["rodung"] ?? -999) >= 40 && d - (this.asked["land_rodung"] ?? -999) >= 12) {
      const p = this.places.filter((q) => q.kind === "fertile" && q.found !== undefined && !q.cleared).sort((a, b) => Math.hypot(a.x - CX, a.y - CY) - Math.hypot(b.x - CX, b.y - CY))[0];
      if (p && d - p.found! >= 3) {
        if (!this.motion("land_rodung", p.id, 2)) this.startClearing(p);
      }
    }
    // routine exploration news
    for (const [id, n] of this.trip) {
      const a = s.agents.get(id);
      if (!a?.alive || a.task?.kind === "explore") continue;
      this.trip.delete(id);
      if (n >= 18) s.story(`erkundet:${id}`, 8, "misc", T.exploreStory(a.info.name, a.x >= 70 ? "east" : a.y >= 54 ? "south" : "other"), [id]);
    }
    void farmers;
    this.viewCache = undefined;
  }

  // ------------------------------------------------------------ client view
  view(): LandView {
    const s = this.s;
    if (this.viewCache && s.T - this.viewAt < 30) return this.viewCache;
    this.viewAt = s.T;
    const c = this.clearing, cp = c ? this.places.find((p) => p.id === c.place) : undefined;
    this.viewCache = {
      known: Math.round(this.knownShare() * 1000) / 1000,
      fields: s.tiles?.fields.length ?? 0,
      newFields: this.newFields.length,
      farmers: s.living().filter((a) => a.info.job === "farmer").length,
      fieldFactor: Math.round(this.factor * 100) / 100,
      ration: this.ration,
      reserveDays: Math.round(s.food / Math.max(1, s.living().length * 1.8)),
      places: this.places.filter((p) => p.found !== undefined).map((p) => ({ name: p.name, kind: p.kind, x: p.x, y: p.y })),
      ...(c && cp ? { clearing: { name: cp.name, done: c.done, total: c.tiles.length } } : {}),
      ...(this.grain ? { grain: T.grainCart(this.grain.amount) } : {}),
    };
    return this.viewCache;
  }
}
