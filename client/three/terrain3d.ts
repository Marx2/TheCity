// Terrain for the 3D client: smooth height field from the protocol's elevation, carved river beds,
// flattened building footprints, splat-textured ground with organic (non-grid) transitions,
// a diorama "earth skirt" around the board, and wooden bridges where roads cross water.
import * as THREE from "three";
import type { Building, Terrain, WorldMap } from "../../shared/protocol.ts";
import { HEIGHT_SCALE } from "./api.ts";
import { LAYER, noiseTexture, terrainArrays } from "./texlib.ts";
import { quality } from "./quality.ts";
import type { GrassInputs } from "./grass.ts";
import { getTexture } from "./texlib.ts";
import { buildRoadMask } from "./roads.ts";
import { fbm } from "../util.ts";

/** Vertices per tile edge. */
export const R = 3;

const TYPE_LAYER: Record<Terrain, number> = {
  grass: LAYER.grass!, meadow: LAYER.meadow!, forest: LAYER.forest_floor!, water: LAYER.riverbed!,
  sand: LAYER.sand!, rock: LAYER.rock!, field: LAYER.field_soil!, road: LAYER.dirt_road!, plaza: LAYER.cobble!,
};

export interface Bridge { x0: number; z0: number; x1: number; z1: number; deckY: number; e0: number; e1: number; axis: "x" | "z" }

/** deck height at t ∈ [0,1] along the bridge: arched between the two banks */
export function bridgeYAt(b: Bridge, t: number): number {
  const ends = b.e0 + (b.e1 - b.e0) * t;
  const bump = Math.sin(t * Math.PI);
  return ends * (1 - bump) + (b.deckY + 0.18 * bump) * bump + 0.02;
}

export interface TerrainData {
  W: number; H: number;
  /** vertex grid ((W*R+1) × (H*R+1)) */
  VW: number; VH: number;
  hv: Float32Array;     // terrain height per vertex
  lv: Float32Array;     // water level per vertex (extended everywhere)
  mv: Float32Array;     // water mask per vertex 0..1
  heightAt(x: number, z: number): number;
  waterLevelAt(x: number, z: number): number;
  isWaterTile(x: number, y: number): boolean;
  bridges: Bridge[];
  plaza: { x: number; z: number };
  minimap: HTMLCanvasElement;
  mesh: THREE.Mesh;
  skirt: THREE.Mesh;
  bridgeGroup: THREE.Group;
  uniforms: TerrainUniforms;
  roadChains: [number, number][][];
  /** [Land] explored tiles (255 = known), sampled by the terrain and water shaders */
  knownTex: THREE.DataTexture;
  /** [Land] update the fog of war (WorldMap.known encoding; undefined = everything known) */
  setKnown(known?: string): void;
  /** [Land] is tile (x, y) explored? */
  isKnown(x: number, y: number): boolean;
  /** [World] textures shared with the GPU grass */
  grassInputs: GrassInputs;
  /** [World] per-tile field state char (EconomyView.fields) for the ground under the crops; null = by season */
  setFields(state: ((x: number, y: number) => string | undefined) | null): void;
  dispose(): void;
}

/** [Land] decode WorldMap.known (base64 bitmask) into one byte per tile (255 = known) */
export function decodeKnown(known: string | undefined, n: number, out: Uint8Array<ArrayBuffer> = new Uint8Array(n)): Uint8Array<ArrayBuffer> {
  if (!known) { out.fill(255); return out; }
  const bin = atob(known);
  for (let i = 0; i < n; i++) out[i] = ((bin.charCodeAt(i >> 3) >> (i & 7)) & 1) ? 255 : 0;
  return out;
}

export interface TerrainUniforms {
  uSnow: { value: number };
  uWheat: { value: number };
  uVegTint: { value: THREE.Color };
  uTime: { value: number };
}

/** [World] field state char → shader code (b fallow, p ploughed, s sown, g green, h tall, r ripe, v vegetables, f rotting, x stubble, w resting) */
const FIELD_CODE: Record<string, number> = { b: 1, p: 2, s: 3, g: 4, h: 5, r: 6, v: 7, f: 8, x: 9, w: 10 };

const sstep = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export function buildTerrain(map: WorldMap, buildings: Building[], maxAniso: number): TerrainData {
  const W = map.width, H = map.height;
  const ti = (x: number, y: number) => y * W + x;
  const tAt = (x: number, y: number): Terrain => map.terrain[ti(Math.max(0, Math.min(W - 1, x)), Math.max(0, Math.min(H - 1, y)))]!;

  // ---- bridges: road tiles with water on both opposite sides
  const isBridgeTile = (x: number, y: number) => {
    if (tAt(x, y) !== "road") return false;
    const wN = tAt(x, y - 1) === "water", wS = tAt(x, y + 1) === "water";
    const wE = tAt(x + 1, y) === "water", wW = tAt(x - 1, y) === "water";
    return (wN && wS) || (wE && wW) || isRoadInRiver(x, y);
  };
  function isRoadInRiver(x: number, y: number) {
    // a road tile whose 3×3 neighbourhood is mostly water
    let n = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (tAt(x + dx, y + dy) === "water") n++;
    return n >= 6;
  }
  const bridgeTile = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (isBridgeTile(x, y)) bridgeTile[ti(x, y)] = 1;
  const wet = (x: number, y: number) => {
    const xx = Math.max(0, Math.min(W - 1, x)), yy = Math.max(0, Math.min(H - 1, y));
    return map.terrain[ti(xx, yy)] === "water" || bridgeTile[ti(xx, yy)] === 1;
  };

  // ---- tile fields
  const blur = (src: Float32Array, passes: number, mask?: (x: number, y: number) => boolean) => {
    let a = src.slice(), b = new Float32Array(W * H);
    for (let p = 0; p < passes; p++) {
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        if (mask && !mask(x, y)) { b[ti(x, y)] = a[ti(x, y)]!; continue; }
        let s = 0, n = 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx, yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
          if (mask && !mask(xx, yy)) continue;
          const w = dx === 0 && dy === 0 ? 2 : 1;
          s += a[ti(xx, yy)]! * w; n += w;
        }
        b[ti(x, y)] = s / n;
      }
      [a, b] = [b, a];
    }
    return a;
  };
  const hb = blur(Float32Array.from(map.elevation, (e) => e * HEIGHT_SCALE), 3);

  // water level: local minimum of land around each water tile, smoothed along the river
  const lvl = new Float32Array(W * H).fill(0);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!wet(x, y)) continue;
    let m = Infinity;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      const xx = x + dx, yy = y + dy;
      if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
      m = Math.min(m, hb[ti(xx, yy)]!);
    }
    lvl[ti(x, y)] = m - 0.08;
  }
  const lvlS = blur(lvl, 6, (x, y) => wet(x, y));
  // extend water level to all tiles (nearest water tile) + distance
  const dist = new Float32Array(W * H).fill(1e9);
  const lvlE = new Float32Array(W * H);
  const q: number[] = [];
  for (let i = 0; i < W * H; i++) if (wet(i % W, (i / W) | 0)) { dist[i] = 0; lvlE[i] = lvlS[i]!; q.push(i); }
  for (let h = 0; h < q.length; h++) {
    const i = q[h]!, x = i % W, y = (i / W) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const xx = x + dx, yy = y + dy;
      if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
      const j = ti(xx, yy);
      if (dist[j]! > dist[i]! + 1) { dist[j] = dist[i]! + 1; lvlE[j] = lvlE[i]!; q.push(j); }
    }
  }
  if (q.length === 0) lvlE.fill(-10);
  const wmask = Float32Array.from({ length: W * H }, (_, i) => (wet(i % W, (i / W) | 0) ? 1 : 0));

  // bilinear sample of a tile field at world point (tile centres at +0.5)
  const sampleT = (f: Float32Array, X: number, Z: number) => {
    const fx = Math.max(0, Math.min(W - 1.0001, X - 0.5)), fz = Math.max(0, Math.min(H - 1.0001, Z - 0.5));
    const x0 = Math.floor(fx), z0 = Math.floor(fz), tx = fx - x0, tz = fz - z0;
    const x1 = Math.min(W - 1, x0 + 1), z1 = Math.min(H - 1, z0 + 1);
    const a = f[ti(x0, z0)]!, b = f[ti(x1, z0)]!, c = f[ti(x0, z1)]!, d = f[ti(x1, z1)]!;
    return (a * (1 - tx) + b * tx) * (1 - tz) + (c * (1 - tx) + d * tx) * tz;
  };

  // ---- vertex grid
  const VW = W * R + 1, VH = H * R + 1;
  const vi = (i: number, j: number) => j * VW + i;
  const hv = new Float32Array(VW * VH), lv = new Float32Array(VW * VH), mv = new Float32Array(VW * VH);
  const roadish = new Float32Array(VW * VH);
  const roadF = Float32Array.from(map.terrain, (t) => (t === "road" || t === "plaza" ? 1 : 0));
  for (let j = 0; j < VH; j++) for (let i = 0; i < VW; i++) {
    const X = i / R, Z = j / R;
    let h = sampleT(hb, X, Z);
    const m = sampleT(wmask, X, Z);
    const L = sampleT(lvlE, X, Z);
    const d = sampleT(dist, X, Z);
    roadish[vi(i, j)] = sampleT(roadF, X, Z);
    // gentle painterly undulation on open land
    h += (fbm(X * 0.35, Z * 0.35, 7, 3) - 0.5) * 0.35 * (1 - roadish[vi(i, j)]! * 0.7);
    if (d < 3.5) h = Math.max(h, L + 0.14 * (1 - sstep(0.3, 0.7, m)) + 0.03 * Math.max(0, 3.5 - d));
    const t = sstep(0.28, 0.72, m);
    const bed = L - 0.42 - (fbm(X * 0.7, Z * 0.7, 9, 2) - 0.5) * 0.15;
    hv[vi(i, j)] = h * (1 - t) + bed * t;
    lv[vi(i, j)] = L;
    mv[vi(i, j)] = m;
  }

  // ---- flatten building footprints (soft edges)
  const flatW = new Float32Array(VW * VH);
  const flatH = new Float32Array(VW * VH);
  for (const b of buildings) {
    // target: mean height over the footprint
    let s = 0, n = 0;
    for (let j = Math.floor(b.y * R); j <= Math.ceil((b.y + b.h) * R); j++) for (let i = Math.floor(b.x * R); i <= Math.ceil((b.x + b.w) * R); i++) {
      if (i < 0 || j < 0 || i >= VW || j >= VH) continue;
      s += hv[vi(i, j)]!; n++;
    }
    if (!n) continue;
    const target = s / n;
    const pad = 1.6;
    const x0 = b.x - 0.25, x1 = b.x + b.w + 0.25, z0 = b.y - 0.25, z1 = b.y + b.h + 0.25;
    for (let j = Math.floor((z0 - pad) * R); j <= Math.ceil((z1 + pad) * R); j++) for (let i = Math.floor((x0 - pad) * R); i <= Math.ceil((x1 + pad) * R); i++) {
      if (i < 0 || j < 0 || i >= VW || j >= VH) continue;
      const X = i / R, Z = j / R;
      const dx = Math.max(x0 - X, 0, X - x1), dz = Math.max(z0 - Z, 0, Z - z1);
      const dd = Math.hypot(dx, dz);
      const w = 1 - sstep(0, pad, dd);
      const k = vi(i, j);
      if (w > flatW[k]!) { flatW[k] = w; flatH[k] = target; }
    }
  }
  for (let k = 0; k < hv.length; k++) if (flatW[k]! > 0 && mv[k]! < 0.5) hv[k] = hv[k]! * (1 - flatW[k]!) + flatH[k]! * flatW[k]!;

  // one smoothing pass on land (keeps the river carve crisp)
  {
    const tmp = hv.slice();
    for (let j = 1; j < VH - 1; j++) for (let i = 1; i < VW - 1; i++) {
      const k = vi(i, j);
      if (flatW[k]! > 0.95) continue;
      tmp[k] = (hv[k]! * 4 + hv[k - 1]! + hv[k + 1]! + hv[k - VW]! + hv[k + VW]!) / 8;
    }
    hv.set(tmp);
  }

  const heightAt = (x: number, z: number) => {
    const fx = Math.max(0, Math.min(VW - 1.0001, x * R)), fz = Math.max(0, Math.min(VH - 1.0001, z * R));
    const i0 = Math.floor(fx), j0 = Math.floor(fz), tx = fx - i0, tz = fz - j0;
    const a = hv[vi(i0, j0)]!, b = hv[vi(i0 + 1, j0)]!, c = hv[vi(i0, j0 + 1)]!, d = hv[vi(i0 + 1, j0 + 1)]!;
    // match the triangle split used by the mesh (diagonal from (i0,j0+1) to (i0+1,j0))
    if (tx + tz <= 1) return a + (b - a) * tx + (c - a) * tz;
    return d + (c - d) * (1 - tx) + (b - d) * (1 - tz);
  };
  const waterLevelAt = (x: number, z: number) => sampleT(lvlE, x, z);

  // ---- terrain mesh
  const pos = new Float32Array(VW * VH * 3);
  for (let j = 0; j < VH; j++) for (let i = 0; i < VW; i++) {
    const k = vi(i, j);
    pos[k * 3] = i / R; pos[k * 3 + 1] = hv[k]!; pos[k * 3 + 2] = j / R;
  }
  const idx = new Uint32Array((VW - 1) * (VH - 1) * 6);
  let p = 0;
  for (let j = 0; j < VH - 1; j++) for (let i = 0; i < VW - 1; i++) {
    const a = vi(i, j), b = vi(i + 1, j), c = vi(i, j + 1), d = vi(i + 1, j + 1);
    idx[p++] = a; idx[p++] = c; idx[p++] = b;
    idx[p++] = b; idx[p++] = c; idx[p++] = d;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  geo.computeVertexNormals();
  { // [World] per vertex: height above the nearest water level, distance to water (tiles) for banks/wetness
    const sh = new Float32Array(VW * VH * 2);
    for (let j = 0; j < VH; j++) for (let i = 0; i < VW; i++) { const k = vi(i, j); sh[k * 2] = hv[k]! - lv[k]!; sh[k * 2 + 1] = sampleT(dist, i / R, j / R); }
    geo.setAttribute("aShore", new THREE.BufferAttribute(sh, 2));
  }
  geo.computeBoundingSphere();

  // terrain type texture (one texel per tile)
  const roads = buildRoadMask(map, (x, y) => bridgeTile[ti(x, y)] === 1);
  const types = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const t = map.terrain[ti(x, y)]!;
    if (bridgeTile[ti(x, y)]) { types[ti(x, y)] = LAYER.riverbed!; continue; }
    if (t === "road" || t === "plaza") {
      // roads/plaza are painted from the smooth masks; underneath use the surrounding ground type
      const count = new Map<number, number>();
      for (let r = 1; r <= 2; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        const nt = tAt(x + dx, y + dy);
        if (nt === "road" || nt === "plaza" || nt === "water" || nt === "rock") continue;
        const l = nt === "field" ? LAYER.grass! : TYPE_LAYER[nt];
        count.set(l, (count.get(l) ?? 0) + 1);
      }
      let best = LAYER.grass!, bn = 0;
      for (const [l, n] of count) if (n > bn) { bn = n; best = l; }
      types[ti(x, y)] = best;
      continue;
    }
    types[ti(x, y)] = TYPE_LAYER[t];
  }
  // building footprints read as trodden ground/grass under the house
  const typeTex = new THREE.DataTexture(types, W, H, THREE.RedFormat, THREE.UnsignedByteType);
  typeTex.magFilter = typeTex.minFilter = THREE.NearestFilter;
  typeTex.needsUpdate = true;
  // [Land] fog of war: explored tiles (linear filtering gives soft edges)
  const knownData = decodeKnown(map.known, W * H);
  const knownTex = new THREE.DataTexture(knownData, W, H, THREE.RedFormat, THREE.UnsignedByteType);
  knownTex.magFilter = knownTex.minFilter = THREE.LinearFilter;
  knownTex.needsUpdate = true;

  const uniforms: TerrainUniforms = {
    uSnow: { value: 0 },
    uWheat: { value: 0 },
    uVegTint: { value: new THREE.Color(1, 1, 1) },
    uTime: { value: 0 },
  };
  // [World] field states per tile (0 = by season; see FIELD_CODE)
  const fieldData = new Uint8Array(W * H);
  const fieldTex = new THREE.DataTexture(fieldData, W, H, THREE.RedFormat, THREE.UnsignedByteType);
  fieldTex.magFilter = fieldTex.minFilter = THREE.NearestFilter;
  fieldTex.needsUpdate = true;
  const arrays = terrainArrays(maxAniso);
  const layers = arrays.albedo;
  const noise = noiseTexture();
  const HQ = quality === "niedrig" ? 0 : 1;
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.94, metalness: 0 });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms, {
      uLayers: { value: layers }, uNrm: { value: arrays.normal }, uTypes: { value: typeTex }, uNoise: { value: noise },
      uMapSize: { value: new THREE.Vector2(W, H) },
      uRoadMask: { value: roads.tex },
      uKnown: { value: knownTex }, // [Land]
      uField: { value: fieldTex }, // [World]
    });
    sh.defines = { ...(sh.defines ?? {}), WELT_HQ: HQ };
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec2 aShore;\nvarying vec3 vWPos;\nvarying vec3 vWNrm;\nvarying vec2 vShore;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvWNrm = normalize(mat3(modelMatrix) * objectNormal);\nvShore = aShore;");
    const L = LAYER;
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>
varying vec3 vWPos;
varying vec3 vWNrm;
varying vec2 vShore;
uniform highp sampler2DArray uLayers;
uniform highp sampler2DArray uNrm;
uniform sampler2D uTypes;
uniform sampler2D uNoise;
uniform sampler2D uRoadMask;
uniform sampler2D uKnown;
uniform sampler2D uField;
uniform vec2 uMapSize;
uniform float uSnow;
uniform float uWheat;
uniform vec3 uVegTint;
float tTypeAt(vec2 c) { return floor(texelFetch(uTypes, ivec2(clamp(c, vec2(0.0), uMapSize - 1.0)), 0).r * 255.0 + 0.5); }
float tFieldAt(vec2 c) { return floor(texelFetch(uField, ivec2(clamp(c, vec2(0.0), uMapSize - 1.0)), 0).r * 255.0 + 0.5); }
float layerScale(float l) {
  return l <= ${L.meadow}.0 ? 0.62 : l == ${L.forest_floor}.0 ? 0.42 : l == ${L.cobble}.0 ? 0.5 : l == ${L.riverbed}.0 ? 0.5
    : (l == ${L.field_soil}.0 || l == ${L.field_wheat}.0 || l == ${L.field_stubble}.0) ? 0.36 : l == ${L.rock}.0 ? 0.28 : l == ${L.snow}.0 ? 0.3 : 0.4;
}
// stochastic anti-tiling: a second, rotated + shifted sample blended in by a macro noise; normals rotated back
const mat2 TROT = mat2(0.6, 0.8, -0.8, 0.6);
void sampleLayer(float l, vec2 wp, float macro, out vec3 c, out vec3 nh) {
  float sc = layerScale(l);
  vec2 uv = wp * sc;
  vec4 a = texture(uLayers, vec3(uv, l), 0.4);
#if WELT_HQ == 1
  vec2 uv2 = TROT * uv * 0.83 + 0.37;
  vec4 b = texture(uLayers, vec3(uv2, l), 1.0);
  vec4 na = texture(uNrm, vec3(uv, l));
  vec4 nb = texture(uNrm, vec3(uv2, l));
  float w = smoothstep(0.3, 0.7, macro);
  // height-aware blend: the taller feature (stone, tuft) wins in the transition
  w = clamp(w + (nb.b - na.b) * 1.2 * w * (1.0 - w) * 4.0, 0.0, 1.0);
  c = mix(a.rgb, b.rgb, w);
  vec2 nxa = na.rg * 2.0 - 1.0, nxb = (nb.rg * 2.0 - 1.0) * TROT;
  nh = vec3(mix(nxa, nxb, w), mix(na.b, nb.b, w));
#else
  c = a.rgb; nh = vec3(0.0, 0.0, dot(a.rgb, vec3(0.33)));
#endif
}
float isVeg(float l) { return l <= ${L.forest_floor}.0 ? 1.0 : 0.0; }
float isPath(float l) { return (l == ${L.dirt_road}.0 || l == ${L.cobble}.0) ? 1.0 : 0.0; }
float layerRough(float l) { return l == ${L.rock}.0 ? 0.82 : l == ${L.cobble}.0 ? 0.8 : l == ${L.snow}.0 ? 0.7 : l == ${L.sand}.0 ? 0.9 : 0.95; }
// one ground layer incl. painterly grading, meadow flowers and field states
void layerCol(float l0, vec2 wp, float macro, vec2 tile, out vec3 c, out vec3 nh) {
  float l = l0 == ${L.meadow}.0 ? ${L.grass}.0 : l0;
  sampleLayer(l, wp, macro, c, nh);
  if (l == ${L.field_soil}.0) {
    float fc = tFieldAt(tile);
    vec3 c2, n2;
    if (fc < 0.5) {
      if (uWheat > 0.01) { sampleLayer(${L.field_wheat}.0, wp, macro, c2, n2); c = mix(c, c2, uWheat); nh = mix(nh, n2, uWheat); }
    } else if (fc < 1.5 || fc > 9.5) {          // b fallow / w resting: grassy fallow
      sampleLayer(${L.grass}.0, wp, macro, c2, n2);
      float g = smoothstep(0.35, 0.65, texture(uNoise, wp * 0.6).g + 0.15);
      c = mix(c, c2 * vec3(1.0, 0.98, 0.82), g * 0.75); nh = mix(nh, n2, g * 0.75);
    } else if (fc < 2.5) {                       // p ploughed: fresh, dark, moist
      c *= vec3(0.82, 0.8, 0.78);
    } else if (fc < 3.5) {                       // s sown: a hint of green
      float rows = smoothstep(0.6, 0.95, sin(wp.y * 9.4) * 0.5 + 0.5) * smoothstep(0.4, 0.7, texture(uNoise, wp * 2.1).g);
      c = mix(c, vec3(0.42, 0.56, 0.22), rows * 0.45);
    } else if (fc < 5.5) {                       // g green / h tall: green rows closing up
      float k = fc < 4.5 ? 0.55 : 0.85;
      sampleLayer(${L.grass}.0, wp * 1.3, macro, c2, n2);
      float rows = smoothstep(0.35 - k * 0.3, 0.9 - k * 0.3, sin(wp.y * 9.4) * 0.5 + 0.5);
      c = mix(c, c2 * vec3(0.95, 1.05, 0.75), rows * k); nh = mix(nh, n2, rows * k);
    } else if (fc < 6.5) {                       // r ripe grain
      sampleLayer(${L.field_wheat}.0, wp, macro, c2, n2); c = c2; nh = n2;
    } else if (fc < 7.5) {                       // v ripe vegetables: dark green rows
      float rows = smoothstep(0.3, 0.7, sin(wp.y * 9.4) * 0.5 + 0.5);
      sampleLayer(${L.grass}.0, wp * 1.6, macro, c2, n2);
      c = mix(c, c2 * vec3(0.7, 0.85, 0.6), rows * 0.8);
    } else if (fc < 8.5) {                       // f faulend: greyish brown, collapsed
      sampleLayer(${L.field_wheat}.0, wp, macro, c2, n2);
      float lum = dot(c2, vec3(0.3, 0.59, 0.11));
      c = mix(c, vec3(lum) * vec3(0.78, 0.7, 0.55), 0.7);
    } else {                                     // x Stoppeln
      sampleLayer(${L.field_stubble}.0, wp, macro, c2, n2); c = c2; nh = n2;
    }
  }
  if (l <= ${L.forest_floor}.0) {
    // richer, warmer, consistent greens with a slow warm/cool drift
    float lum = dot(c, vec3(0.3, 0.59, 0.11));
    c = mix(vec3(lum), c, 1.12) * vec3(1.0, 1.02, 0.9);
    c = mix(c, c * vec3(1.08, 1.02, 0.84), smoothstep(0.3, 0.7, macro) * 0.5);
  }
  if (l0 == ${L.meadow}.0) {
    c *= vec3(1.04, 1.03, 0.92);
    vec3 m = texture(uLayers, vec3(wp * 0.9, ${L.meadow}.0), 0.0).rgb;
    vec3 g = texture(uLayers, vec3(wp * 0.9, ${L.meadow}.0), 4.0).rgb;
    float fl = smoothstep(0.22, 0.4, dot(m - g, vec3(0.33)));
    float clump = smoothstep(0.45, 0.7, texture(uNoise, wp * 0.17).r);
    c = mix(c, m * 1.05, fl * clump * 0.8);
  }
}
`)
      .replace("#include <map_fragment>", `
float tWet = 0.0; float tRough = 0.95;
vec3 tNrmW = normalize(vWNrm);
{
  vec2 wp = vWPos.xz;
  vec4 nz = texture(uNoise, wp * 0.09);
  vec4 nz2 = texture(uNoise, wp * 0.31 + 0.5);
  float macro = texture(uNoise, wp * 0.021).b;
  float macro2 = texture(uNoise, wp * 0.0061 + 0.21).r;
  vec2 jit = (vec2(nz.r, nz.b) - 0.5) * 1.1 + (nz2.rg - 0.5) * 0.45;
  vec2 pp = wp + jit - 0.5;
  vec2 c0 = floor(pp); vec2 f = fract(pp);
  float t00 = tTypeAt(c0), t10 = tTypeAt(c0 + vec2(1.0, 0.0)), t01 = tTypeAt(c0 + vec2(0.0, 1.0)), t11 = tTypeAt(c0 + vec2(1.0, 1.0));
  vec3 col; vec3 nh;
  float veg, path, rough;
  if (t00 == t10 && t00 == t01 && t00 == t11) {
    layerCol(t00, wp, macro, c0, col, nh); veg = isVeg(t00); path = isPath(t00); rough = layerRough(t00);
  } else {
    vec3 c00, c10, c01, c11, n00, n10, n01, n11;
    layerCol(t00, wp, macro, c0, c00, n00); layerCol(t10, wp, macro, c0 + vec2(1.0, 0.0), c10, n10);
    layerCol(t01, wp, macro, c0 + vec2(0.0, 1.0), c01, n01); layerCol(t11, wp, macro, c0 + vec2(1.0, 1.0), c11, n11);
    float w00 = (1.0 - f.x) * (1.0 - f.y), w10 = f.x * (1.0 - f.y), w01 = (1.0 - f.x) * f.y, w11 = f.x * f.y;
    // height-based blending: taller texels (stones, tufts, clods) poke through first
    float h00 = w00 + n00.z * 0.45, h10 = w10 + n10.z * 0.45, h01 = w01 + n01.z * 0.45, h11 = w11 + n11.z * 0.45;
    float hm = max(max(h00, h10), max(h01, h11)) - 0.14;
    w00 = max(h00 - hm, 0.0); w10 = max(h10 - hm, 0.0); w01 = max(h01 - hm, 0.0); w11 = max(h11 - hm, 0.0);
    float ws = w00 + w10 + w01 + w11 + 1e-5;
    col = (c00 * w00 + c10 * w10 + c01 * w01 + c11 * w11) / ws;
    nh = (n00 * w00 + n10 * w10 + n01 * w01 + n11 * w11) / ws;
    veg = (isVeg(t00) * w00 + isVeg(t10) * w10 + isVeg(t01) * w01 + isVeg(t11) * w11) / ws;
    path = (isPath(t00) * w00 + isPath(t10) * w10 + isPath(t01) * w01 + isPath(t11) * w11) / ws;
    rough = (layerRough(t00) * w00 + layerRough(t10) * w10 + layerRough(t01) * w01 + layerRough(t11) * w11) / ws;
  }
  // smooth roads + plaza from the centreline masks: soft worn edges, grass tufts creeping in
  vec2 rmk = texture(uRoadMask, wp / uMapSize).rg;
  float enz = (nz2.b - 0.5) * 0.38 + (nz.r - 0.5) * 0.22;
  float tuft = smoothstep(0.55, 0.78, texture(uNoise, wp * 1.9 + 0.3).g + nz2.r * 0.25);
  float roadRaw = rmk.r + enz;
  float road = smoothstep(0.34, 0.6, roadRaw);
  road *= 1.0 - tuft * (1.0 - smoothstep(0.5, 0.85, roadRaw)) * 0.9;
  float plz = smoothstep(0.38, 0.62, rmk.g + enz * 1.3);
  plz *= 1.0 - tuft * (1.0 - smoothstep(0.55, 0.9, rmk.g + enz)) * 0.8;
  float rim = clamp(max(roadRaw, rmk.g + enz) * 2.2, 0.0, 1.0) * (1.0 - max(road, plz));
  col *= 1.0 - rim * 0.16;                       // trodden, slightly darker and drier verge
  col = mix(col, col * vec3(1.06, 1.0, 0.86), rim * 0.4);
  vec3 rc, rn;
  if (road > 0.001) { layerCol(${L.dirt_road}.0, wp, macro, c0, rc, rn); col = mix(col, rc, road); nh = mix(nh, rn, road); rough = mix(rough, 0.92, road); }
  if (plz > 0.001) { layerCol(${L.cobble}.0, wp, macro, c0, rc, rn); col = mix(col, rc, plz); nh = mix(nh, rn, plz); rough = mix(rough, 0.78, plz); }
  float onPath = max(road, plz);
  veg *= 1.0 - onPath;
  path = max(path, onPath);
  vec3 n = normalize(vWNrm);
  // riverbanks: pebbles + sand near the water line, wet and darker right at the edge
  float shore = vShore.x + (nz.g - 0.5) * 0.08, near = 1.0 - smoothstep(1.2, 2.6, vShore.y);
  float bank = (1.0 - smoothstep(0.08, 0.32, shore)) * near * (1.0 - onPath * 0.6);
  if (bank > 0.001) {
    vec3 bc, bn, sc2, sn2;
    sampleLayer(${L.riverbed}.0, wp, macro, bc, bn);
    sampleLayer(${L.sand}.0, wp, macro, sc2, sn2);
    float sandy = smoothstep(0.35, 0.65, nz2.g + shore * 1.5);
    bc = mix(bc, sc2, sandy * 0.6); bn = mix(bn, sn2, sandy * 0.6);
    float bk = smoothstep(0.0, 0.6, bank + (bn.z - 0.5) * 0.5);
    col = mix(col, bc, bk); nh = mix(nh, bn, bk); veg *= 1.0 - bk;
  }
  tWet = (1.0 - smoothstep(-0.02, 0.14, shore)) * near;
  // steep slopes show rock (triplanar so cliffs don't stretch)
  float slope = 1.0 - n.y;
  float rk = smoothstep(0.2, 0.4, slope + (nz.g - 0.5) * 0.15) * (1.0 - onPath);
  if (rk > 0.001) {
    vec3 an = abs(n); an = pow(an, vec3(4.0)); an /= an.x + an.y + an.z;
    float sc = 0.28;
    vec4 ry = texture(uLayers, vec3(wp * sc, ${L.rock}.0));
    vec4 rx = texture(uLayers, vec3(vWPos.zy * sc, ${L.rock}.0));
    vec4 rz = texture(uLayers, vec3(vWPos.xy * sc, ${L.rock}.0));
    vec3 rcol = rx.rgb * an.x + ry.rgb * an.y + rz.rgb * an.z;
    col = mix(col, rcol, rk); rough = mix(rough, 0.85, rk); veg *= 1.0 - rk;
#if WELT_HQ == 1
    vec4 rny = texture(uNrm, vec3(wp * sc, ${L.rock}.0));
    nh.xy = mix(nh.xy, (rny.rg * 2.0 - 1.0) * 1.5, rk);
#endif
  }
  // seasonal grading on vegetation
  col = mix(col, col * uVegTint, veg);
  // painterly macro variation: patches of lusher / drier ground
  col *= 0.92 + 0.15 * macro;
  col = mix(col, col * vec3(1.06, 1.02, 0.86), veg * smoothstep(0.55, 0.8, macro2) * 0.6);
  col = mix(col, col * vec3(0.9, 1.04, 1.0), veg * (1.0 - smoothstep(0.2, 0.45, macro2)) * 0.5);
  // wet ground: darker, more saturated, glossier
  col *= 1.0 - tWet * 0.38;
  rough = mix(rough, 0.42, tWet);
  // snow on upward faces, patchy at the edges
  float sn = uSnow * smoothstep(0.6, 0.9, n.y) * smoothstep(0.25, 0.55, nz.g * 0.6 + uSnow * 0.55 - path * 0.45 + nh.z * 0.2);
  sn *= 1.0 - path * 0.45;
  sn *= 1.0 - tWet * 0.7;
  vec3 snc = texture(uLayers, vec3(wp * 0.2, ${L.snow}.0)).rgb * 1.05;
  col = mix(col, snc, sn);
  nh.xy *= 1.0 - sn * 0.6;
  rough = mix(rough, 0.75, sn);
  // [Land] unexplored land: darker, desaturated, bluish haze with a ragged edge
  float kn = texture(uKnown, (wp + (nz.rg - 0.5) * 1.8) / uMapSize).r;
  float fogA = 1.0 - smoothstep(0.15, 0.85, kn);
  vec3 hz = vec3(dot(col, vec3(0.3, 0.59, 0.11))) * vec3(0.52, 0.58, 0.7);
  col = mix(col, hz, fogA * 0.82);
  diffuseColor.rgb *= col;
  tRough = rough;
#if WELT_HQ == 1
  // perturb the world normal with the splatted detail normal (tangent ≈ world X, bitangent ≈ world Z)
  tNrmW = normalize(n + vec3(nh.x, 0.0, nh.y) * (0.5 - veg * 0.22) * (1.0 - fogA * 0.8));
#endif
}
`)
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = tRough;")
      .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\nnormal = normalize((viewMatrix * vec4(tNrmW, 0.0)).xyz);");
  };
  mat.customProgramCacheKey = () => "terrain-splat-welt-" + HQ;
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.castShadow = false; // self-shadowing terrain + VSM bleeds into dark blobs
  mesh.name = "terrain";

  // ---- skirt (diorama board edge)
  const skirt = buildSkirt(W, H, VW, VH, (i, j) => Math.max(hv[vi(i, j)]!, mv[vi(i, j)]! > 0.4 ? lv[vi(i, j)]! - 0.02 : -99));

  // ---- bridges
  const bridges: Bridge[] = [];
  const seen = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!bridgeTile[ti(x, y)] || seen[ti(x, y)]) continue;
    // determine axis: water north/south of the run → crossing along x
    const alongX = tAt(x, y - 1) === "water" || tAt(x, y + 1) === "water";
    let x1 = x, y1 = y;
    if (alongX) { while (x1 + 1 < W && bridgeTile[ti(x1 + 1, y)]) x1++; for (let k = x; k <= x1; k++) seen[ti(k, y)] = 1; }
    else { while (y1 + 1 < H && bridgeTile[ti(x, y1 + 1)]) y1++; for (let k = y; k <= y1; k++) seen[ti(x, k)] = 1; }
    // the deck runs over the water until it reaches the banks on both ends
    const wet = (xx: number, yy: number) => tAt(xx, yy) === "water" || bridgeTile[ti(xx, yy)] === 1;
    let x0 = x, z0 = y;
    if (alongX) { while (x0 - 1 >= 0 && wet(x0 - 1, y)) x0--; while (x1 + 1 < W && wet(x1 + 1, y)) x1++; }
    else { while (z0 - 1 >= 0 && wet(x, z0 - 1)) z0--; while (y1 + 1 < H && wet(x, y1 + 1)) y1++; }
    const ext = 0.7;
    const b: Bridge = alongX
      ? { x0: x0 - ext, z0: y + 0.05, x1: x1 + 1 + ext, z1: y + 0.95, deckY: 0, e0: 0, e1: 0, axis: "x" }
      : { x0: x + 0.05, z0: z0 - ext, x1: x + 0.95, z1: y1 + 1 + ext, deckY: 0, e0: 0, e1: 0, axis: "z" };
    b.e0 = alongX ? heightAt(b.x0, y + 0.5) : heightAt(x + 0.5, b.z0);
    b.e1 = alongX ? heightAt(b.x1, y + 0.5) : heightAt(x + 0.5, b.z1);
    b.deckY = Math.max(b.e0, b.e1, waterLevelAt(x + 0.5, y + 0.5) + 0.3) + 0.06;
    bridges.push(b);
  }
  const bridgeGroup = new THREE.Group();
  for (const b of bridges) bridgeGroup.add(buildBridge(b, heightAt, maxAniso));

  // plaza centre
  let px = 0, pz = 0, pn = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (map.terrain[ti(x, y)] === "plaza") { px += x + 0.5; pz += y + 0.5; pn++; }
  const plaza = pn ? { x: px / pn, z: pz / pn } : { x: W / 2, z: H / 2 };

  // minimap colours
  const minimap = document.createElement("canvas");
  minimap.width = W * 4; minimap.height = H * 4;
  const paintMinimap = () => {
    const c = minimap.getContext("2d")!;
    const COL: Record<Terrain, [number, number, number]> = {
      grass: [110, 152, 70], meadow: [132, 170, 84], forest: [58, 96, 50], water: [70, 130, 170], sand: [214, 196, 140],
      rock: [140, 134, 124], field: [176, 140, 80], road: [176, 148, 106], plaza: [168, 160, 150],
    };
    const img = c.createImageData(W * 4, H * 4);
    for (let y = 0; y < H * 4; y++) for (let x = 0; x < W * 4; x++) {
      const tx = x >> 2, ty = y >> 2;
      const t = bridgeTile[ti(tx, ty)] ? "road" : map.terrain[ti(tx, ty)]!;
      const e = sampleT(hb, x / 4, y / 4) / HEIGHT_SCALE;
      const k = 0.78 + e * 0.4;
      const col = COL[t];
      const o = (y * W * 4 + x) * 4;
      // [Land] unexplored tiles: dark haze
      const f = knownData[ti(tx, ty)]! ? 1 : 0;
      const lum = (col[0] * 0.3 + col[1] * 0.59 + col[2] * 0.11) * k;
      img.data[o] = f ? col[0] * k : 28 + lum * 0.28; img.data[o + 1] = f ? col[1] * k : 34 + lum * 0.3; img.data[o + 2] = f ? col[2] * k : 46 + lum * 0.36; img.data[o + 3] = 255;
    }
    c.putImageData(img, 0, 0);
    for (const b of buildings) {
      c.fillStyle = b.kind === "church" ? "#f4efe4" : b.kind === "graveyard" ? "#8a8a80" : "#a4553a";
      c.fillRect(b.x * 4, b.y * 4, b.w * 4, b.h * 4);
    }
  };
  paintMinimap();

  return {
    W, H, VW, VH, hv, lv, mv, heightAt, waterLevelAt,
    isWaterTile: (x, y) => wet(x, y),
    bridges, plaza, minimap, mesh, skirt, bridgeGroup, uniforms, roadChains: roads.chains,
    knownTex,
    grassInputs: { W, H, VW, VH, R, hv, lv, typeTex, roadTex: roads.tex, noise, knownTex },
    setKnown(known?: string) { // [Land]
      decodeKnown(known, W * H, knownData);
      knownTex.needsUpdate = true;
      paintMinimap();
    },
    setFields(state) {
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const c = state && map.terrain[ti(x, y)] === "field" ? state(x, y) : undefined;
        fieldData[ti(x, y)] = c ? (FIELD_CODE[c] ?? 0) : 0;
      }
      fieldTex.needsUpdate = true;
    },
    isKnown: (x, y) => knownData[ti(Math.max(0, Math.min(W - 1, x)), Math.max(0, Math.min(H - 1, y)))]! !== 0,
    dispose() {
      geo.dispose(); mat.dispose(); arrays.dispose(); fieldTex.dispose(); roads.tex.dispose(); noise.dispose(); typeTex.dispose(); knownTex.dispose();
      skirt.geometry.dispose(); (skirt.material as THREE.Material).dispose();
      bridgeGroup.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
    },
  };
}

// ------------------------------------------------------------------ skirt
function buildSkirt(W: number, H: number, VW: number, VH: number, topAt: (i: number, j: number) => number): THREE.Mesh {
  const BOTTOM = -2.6;
  const ring: [number, number][] = [];
  for (let i = 0; i < VW; i++) ring.push([i, 0]);
  for (let j = 1; j < VH; j++) ring.push([VW - 1, j]);
  for (let i = VW - 2; i >= 0; i--) ring.push([i, VH - 1]);
  for (let j = VH - 2; j >= 1; j--) ring.push([0, j]);
  ring.push(ring[0]!);
  const pos: number[] = [], col: number[] = [], idx: number[] = [];
  const layers: [number, [number, number, number]][] = [
    [0.0, [0.36, 0.5, 0.22]],   // grass lip
    [0.08, [0.42, 0.3, 0.18]],  // topsoil
    [0.45, [0.5, 0.38, 0.24]],  // loam
    [0.7, [0.44, 0.4, 0.36]],   // stony layer
    [1.0, [0.3, 0.27, 0.24]],
  ];
  const cAt = (t: number): [number, number, number] => {
    for (let k = 1; k < layers.length; k++) {
      const [t1, c1] = layers[k]!, [t0, c0] = layers[k - 1]!;
      if (t <= t1) { const u = (t - t0) / (t1 - t0); return [c0[0] + (c1[0] - c0[0]) * u, c0[1] + (c1[1] - c0[1]) * u, c0[2] + (c1[2] - c0[2]) * u]; }
    }
    return layers[layers.length - 1]![1];
  };
  const ROWS = layers.length;
  for (let r = 0; r < ring.length; r++) {
    const [i, j] = ring[r]!;
    const top = topAt(i, j);
    for (let k = 0; k < ROWS; k++) {
      const t = layers[k]![0];
      const y = top + (BOTTOM - top) * t;
      pos.push(i / R, y, j / R);
      const c = cAt(t);
      col.push(c[0], c[1], c[2]);
    }
  }
  for (let r = 0; r < ring.length - 1; r++) for (let k = 0; k < ROWS - 1; k++) {
    const a = r * ROWS + k, b = (r + 1) * ROWS + k, c = a + 1, d = b + 1;
    idx.push(a, b, c, b, d, c);
  }
  // bottom plate
  const base = pos.length / 3;
  pos.push(0, BOTTOM, 0, W, BOTTOM, 0, 0, BOTTOM, H, W, BOTTOM, H);
  for (let k = 0; k < 4; k++) col.push(0.25, 0.22, 0.2);
  idx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(g, m);
  mesh.receiveShadow = true;
  mesh.name = "skirt";
  return mesh;
}

// ------------------------------------------------------------------ bridge
function buildBridge(b: Bridge, heightAt: (x: number, z: number) => number, aniso: number): THREE.Group {
  const g = new THREE.Group();
  const wood = getTexture("wood_planks", aniso);
  const along = b.axis === "x";
  const len = along ? b.x1 - b.x0 : b.z1 - b.z0;
  const wid = along ? b.z1 - b.z0 : b.x1 - b.x0;
  const deckMat = new THREE.MeshStandardMaterial({ map: wood, color: 0xd8c0a0, roughness: 0.85 });
  const postMat = new THREE.MeshStandardMaterial({ color: 0x5a3e28, roughness: 0.9 });
  const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2;
  // gently arched deck from segments
  const SEG = 10;
  const yAt = (t: number) => bridgeYAt(b, t);
  for (let s = 0; s < SEG; s++) {
    const t0 = s / SEG, t1 = (s + 1) / SEG;
    const y0 = yAt(t0), y1 = yAt(t1);
    const segLen = Math.hypot(len / SEG, y1 - y0);
    const bg = new THREE.BoxGeometry(segLen + 0.02, 0.07, wid);
    const uv = bg.getAttribute("uv") as THREE.BufferAttribute;
    for (let q = 0; q < uv.count; q++) uv.setXY(q, uv.getX(q) * segLen * 0.6 + s * segLen * 0.6, uv.getY(q) * wid * 0.6);
    const box = new THREE.Mesh(bg, deckMat);
    const tm = (t0 + t1) / 2;
    const ang = Math.atan2(y1 - y0, len / SEG);
    if (along) { box.position.set(b.x0 + len * tm, (y0 + y1) / 2, cz); box.rotation.z = ang; }
    else { box.position.set(cx, (y0 + y1) / 2, b.z0 + len * tm); box.rotation.y = Math.PI / 2; box.rotation.z = ang; }
    box.castShadow = box.receiveShadow = true;
    g.add(box);
  }
  // railings + posts
  for (const side of [-1, 1]) {
    for (let s = 0; s <= 6; s++) {
      const t = 0.08 + (s / 6) * 0.84;
      const y = yAt(t);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.32, 6), postMat);
      if (along) post.position.set(b.x0 + len * t, y + 0.16, cz + side * (wid / 2 - 0.05));
      else post.position.set(cx + side * (wid / 2 - 0.05), y + 0.16, b.z0 + len * t);
      post.castShadow = true;
      g.add(post);
    }
    const pts: THREE.Vector3[] = [];
    for (let s = 0; s <= 12; s++) {
      const t = 0.08 + (s / 12) * 0.84;
      const y = yAt(t) + 0.3;
      pts.push(along ? new THREE.Vector3(b.x0 + len * t, y, cz + side * (wid / 2 - 0.05)) : new THREE.Vector3(cx + side * (wid / 2 - 0.05), y, b.z0 + len * t));
    }
    const rail = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.025, 5), postMat);
    rail.castShadow = true;
    g.add(rail);
  }
  // pillars into the water
  for (const t of [0.33, 0.67]) {
    const y = yAt(t);
    for (const side of [-1, 1]) {
      const pil = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 1.2, 7), postMat);
      if (along) pil.position.set(b.x0 + len * t, y - 0.6, cz + side * (wid / 2 - 0.1));
      else pil.position.set(cx + side * (wid / 2 - 0.1), y - 0.6, b.z0 + len * t);
      g.add(pil);
    }
  }
  return g;
}
