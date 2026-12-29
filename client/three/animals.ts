// [Residents] Animals: cheap instanced critters with a vertex-shader gait (legs, head, tail, wings swing on the GPU;
// the CPU only moves one matrix per animal).
//  • dogs that follow their owner through the village (and wait at the door while the owner is inside)
//  • cats dozing on doorsteps and walls, now and then strolling a few steps
//  • horses tied at the inn, pigs and geese around the farms
//  • bird flocks crossing the valley at dawn and dusk
//  • the kit (ox, horse, carter) is also used by transport3d.ts for the carts (turning wheels stay there)
// Chickens, sheep, cows, ducks and circling birds live in village-detail.ts ([Visuals]).
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Building, Season } from "../../shared/protocol.ts";
import type { AgentView } from "../state.ts";
import { quality } from "./quality.ts";

// ---------------------------------------------------------------- geometry kit
/** part: geometry, colour, placement, animation code (0 body, 1–4 legs FL FR BL BR, 5 head, 6 tail, 7/8 wings L/R), pivot y, pivot z */
type APart = [THREE.BufferGeometry, number, THREE.Matrix4?, number?, number?, number?];
const M = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
const sph = (r: number, w = 9, h = 7) => new THREE.SphereGeometry(r, w, h);
const cap = (r: number, l: number, s = 7) => new THREE.CapsuleGeometry(r, l, 2, s);
const cyl = (a: number, b: number, h: number, s = 7) => new THREE.CylinderGeometry(a, b, h, s);
const tc = new THREE.Color();
function build(parts: APart[]): THREE.BufferGeometry {
  const gs = parts.map(([g0, col, m, code = 0, py = 0, pz = 0]) => {
    const g = g0.index ? g0.toNonIndexed() : g0;
    if (g !== g0) g0.dispose();
    if (m) g.applyMatrix4(m);
    for (const n of Object.keys(g.attributes)) if (n !== "position" && n !== "normal") g.deleteAttribute(n);
    const n = g.getAttribute("position").count;
    tc.set(col);
    const c = new Float32Array(n * 3), a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { c[i * 3] = tc.r; c[i * 3 + 1] = tc.g; c[i * 3 + 2] = tc.b; a[i * 3] = code; a[i * 3 + 1] = py; a[i * 3 + 2] = pz; }
    g.setAttribute("color", new THREE.BufferAttribute(c, 3));
    g.setAttribute("aLeg", new THREE.BufferAttribute(a, 3));
    return g;
  });
  const out = mergeGeometries(gs, false)!;
  for (const g of gs) g.dispose();
  out.computeBoundingSphere();
  return out;
}
const legs = (xs: number, zf: number, zb: number, h: number, r: number, col: number, hoof: number): APart[] =>
  ([[-xs, zf, 1], [xs, zf, 2], [-xs, zb, 3], [xs, zb, 4]] as const).flatMap(([x, z, code]) => [
    [cyl(r, r * 0.85, h, 6), col, M(x, h / 2, z), code, h, z] as APart,
    [cyl(r * 0.95, r * 1.05, h * 0.12, 6), hoof, M(x, h * 0.06, z), code, h, z] as APart,
  ]);

/** forward = +z, feet on y = 0 (sizes in tiles; a villager is ≈ 0.6 tall) */
export const KIT = {
  horse(): THREE.BufferGeometry {
    const c = 0xffffff, mane = 0x3a2a20, hoof = 0x2a2420, H = 0.3;
    return build([
      [cap(0.12, 0.3, 9), c, M(0, H + 0.1, 0, Math.PI / 2)],
      [cap(0.07, 0.16, 8), c, M(0, H + 0.24, 0.2, -0.7), 5, H + 0.18, 0.18],
      [cap(0.055, 0.12, 8), c, M(0, H + 0.33, 0.33, Math.PI / 2 - 0.5), 5, H + 0.18, 0.18],
      [sph(0.045, 7, 5), 0xd8c8b8, M(0, H + 0.29, 0.41), 5, H + 0.18, 0.18],
      [new THREE.ConeGeometry(0.018, 0.05, 4), c, M(-0.03, H + 0.42, 0.28), 5, H + 0.18, 0.18], [new THREE.ConeGeometry(0.018, 0.05, 4), c, M(0.03, H + 0.42, 0.28), 5, H + 0.18, 0.18],
      [new THREE.BoxGeometry(0.025, 0.06, 0.2), mane, M(0, H + 0.33, 0.2, -0.75), 5, H + 0.18, 0.18],
      [cap(0.03, 0.18, 5), mane, M(0, H + 0.02, -0.27, -0.45), 6, H + 0.12, -0.24],
      [sph(0.018, 5, 4), 0x1a1410, M(-0.045, H + 0.36, 0.36), 5, H + 0.18, 0.18], [sph(0.018, 5, 4), 0x1a1410, M(0.045, H + 0.36, 0.36), 5, H + 0.18, 0.18],
      ...legs(0.07, 0.17, -0.17, H, 0.03, c, hoof),
    ]);
  },
  ox(): THREE.BufferGeometry {
    const c = 0xffffff, dark = 0x3a2a1e, horn = 0xe8dcc0, H = 0.26;
    return build([
      [cap(0.18, 0.36, 10), c, M(0, H + 0.14, 0, Math.PI / 2)],
      [sph(0.15, 9, 7), c, M(0, H + 0.2, 0.2, 0, 0, 0, 1, 1.05, 1)],
      [cap(0.085, 0.1, 8), c, M(0, H + 0.12, 0.43, Math.PI / 2 + 0.6), 5, H + 0.18, 0.3],
      [new THREE.BoxGeometry(0.12, 0.08, 0.07), 0xc8a088, M(0, H + 0.05, 0.52, 0.6), 5, H + 0.18, 0.3],
      [cyl(0.012, 0.025, 0.14, 5), horn, M(-0.09, H + 0.24, 0.42, 0, 0, 1.1), 5, H + 0.18, 0.3], [cyl(0.012, 0.025, 0.14, 5), horn, M(0.09, H + 0.24, 0.42, 0, 0, -1.1), 5, H + 0.18, 0.3],
      [new THREE.BoxGeometry(0.46, 0.05, 0.05), 0x5e3f27, M(0, H + 0.33, 0.33)], // yoke
      [cap(0.015, 0.18, 4), dark, M(0, H + 0.02, -0.38, 0.4), 6, H + 0.12, -0.34],
      ...legs(0.1, 0.22, -0.2, H, 0.042, c, dark),
    ]);
  },
  dog(): THREE.BufferGeometry {
    const c = 0xffffff, H = 0.09;
    return build([
      [cap(0.045, 0.11, 8), c, M(0, H + 0.04, 0, Math.PI / 2)],
      [sph(0.045, 8, 6), c, M(0, H + 0.1, 0.11), 5, H + 0.07, 0.08],
      [cap(0.022, 0.03, 6), c, M(0, H + 0.085, 0.16, Math.PI / 2), 5, H + 0.07, 0.08],
      [sph(0.011, 5, 4), 0x1a1414, M(0, H + 0.09, 0.193), 5, H + 0.07, 0.08],
      [sph(0.02, 5, 4), 0x6a5040, M(-0.035, H + 0.13, 0.1, 0, 0, 0.5, 0.6, 1.3, 0.8), 5, H + 0.07, 0.08], [sph(0.02, 5, 4), 0x6a5040, M(0.035, H + 0.13, 0.1, 0, 0, -0.5, 0.6, 1.3, 0.8), 5, H + 0.07, 0.08],
      [cap(0.009, 0.07, 4), c, M(0, H + 0.08, -0.1, -0.8), 6, H + 0.06, -0.08],
      ...legs(0.03, 0.065, -0.06, H, 0.012, c, c),
    ]);
  },
  cat(): THREE.BufferGeometry {
    const c = 0xffffff, H = 0.05;
    return build([
      [sph(0.045, 8, 6), c, M(0, H + 0.035, -0.01, 0, 0, 0, 0.8, 0.9, 1.2)], // sitting body
      [sph(0.032, 8, 6), c, M(0, H + 0.09, 0.03), 5, H + 0.07, 0.02],
      [new THREE.ConeGeometry(0.012, 0.025, 4), c, M(-0.017, H + 0.12, 0.03), 5, H + 0.07, 0.02], [new THREE.ConeGeometry(0.012, 0.025, 4), c, M(0.017, H + 0.12, 0.03), 5, H + 0.07, 0.02],
      [sph(0.006, 4, 3), 0x8ac040, M(-0.012, H + 0.095, 0.058), 5, H + 0.07, 0.02], [sph(0.006, 4, 3), 0x8ac040, M(0.012, H + 0.095, 0.058), 5, H + 0.07, 0.02],
      [cap(0.008, 0.08, 4), c, M(0.04, H + 0.0, -0.04, Math.PI / 2, 0.9, 0), 6, H, -0.04],
      ...legs(0.02, 0.035, -0.03, H, 0.009, c, c),
    ]);
  },
  pig(): THREE.BufferGeometry {
    const c = 0xf0b0a8, H = 0.07;
    return build([
      [cap(0.07, 0.12, 9), c, M(0, H + 0.06, 0, Math.PI / 2)],
      [sph(0.055, 8, 6), c, M(0, H + 0.07, 0.12), 5, H + 0.06, 0.1],
      [cyl(0.025, 0.028, 0.03, 8), 0xe89a90, M(0, H + 0.06, 0.18, Math.PI / 2), 5, H + 0.06, 0.1],
      [new THREE.ConeGeometry(0.02, 0.035, 4), c, M(-0.03, H + 0.12, 0.11, 0.4), 5, H + 0.06, 0.1], [new THREE.ConeGeometry(0.02, 0.035, 4), c, M(0.03, H + 0.12, 0.11, 0.4), 5, H + 0.06, 0.1],
      [new THREE.TorusGeometry(0.012, 0.004, 4, 8), c, M(0, H + 0.09, -0.14), 6, H + 0.09, -0.13],
      ...legs(0.04, 0.06, -0.06, H, 0.016, c, 0x5a3a30),
    ]);
  },
  goose(): THREE.BufferGeometry {
    const c = 0xffffff, H = 0.05;
    return build([
      [sph(0.05, 8, 6), c, M(0, H + 0.04, 0, 0, 0, 0, 0.85, 0.8, 1.3)],
      [cap(0.014, 0.07, 5), c, M(0, H + 0.1, 0.05, 0.25), 5, H + 0.05, 0.04],
      [sph(0.022, 6, 5), c, M(0, H + 0.15, 0.065), 5, H + 0.05, 0.04],
      [new THREE.ConeGeometry(0.009, 0.03, 4), 0xe8902a, M(0, H + 0.145, 0.095, Math.PI / 2), 5, H + 0.05, 0.04],
      [cyl(0.004, 0.004, H, 3), 0xe8902a, M(-0.02, H / 2, 0), 1, H, 0], [cyl(0.004, 0.004, H, 3), 0xe8902a, M(0.02, H / 2, 0), 2, H, 0],
      [new THREE.ConeGeometry(0.02, 0.04, 4), c, M(0, H + 0.05, -0.07, -1.2), 6, H + 0.05, -0.05],
    ]);
  },
  bird(): THREE.BufferGeometry {
    const c = 0x2a2622;
    const wing = (s: number) => new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0.04, s * 0.16, 0, -0.02, 0, 0, -0.03], 3)).toNonIndexed();
    const wl = wing(-1), wr = wing(1);
    wl.computeVertexNormals(); wr.computeVertexNormals();
    return build([[sph(0.018, 5, 4), c, M(0, 0, 0, 0, 0, 0, 0.8, 0.7, 2)], [wl, c, undefined, 7, 0, 0], [wr, c, undefined, 8, 0, 0]]);
  },
  /** a carter in smock and straw hat; legs/arms swing with the gait (code 1/2 legs, 3/4 arms) */
  carter(): THREE.BufferGeometry {
    const smock = 0x7a6a4a, skin = 0xe8b898, pants = 0x4a4038, hat = 0xd8c07a, H = 0.12;
    return build([
      [cap(0.024, 0.07, 6), pants, M(-0.028, H / 2, 0), 1, H, 0], [cap(0.024, 0.07, 6), pants, M(0.028, H / 2, 0), 2, H, 0],
      [sph(0.026, 6, 5), 0x3a2a20, M(-0.028, 0.012, 0.012, 0, 0, 0, 1, 0.6, 1.5), 1, H, 0], [sph(0.026, 6, 5), 0x3a2a20, M(0.028, 0.012, 0.012, 0, 0, 0, 1, 0.6, 1.5), 2, H, 0],
      [cyl(0.055, 0.07, 0.15, 10), smock, M(0, H + 0.07, 0)],
      [cap(0.02, 0.07, 6), smock, M(-0.075, H + 0.08, 0), 3, H + 0.13, 0], [cap(0.02, 0.07, 6), smock, M(0.075, H + 0.08, 0), 4, H + 0.13, 0],
      [sph(0.02, 6, 5), skin, M(-0.075, H + 0.03, 0), 3, H + 0.13, 0], [sph(0.02, 6, 5), skin, M(0.075, H + 0.03, 0), 4, H + 0.13, 0],
      [sph(0.085, 12, 9), skin, M(0, H + 0.24, 0)],
      [sph(0.011, 5, 4), 0x2a1a14, M(-0.03, H + 0.24, 0.078)], [sph(0.011, 5, 4), 0x2a1a14, M(0.03, H + 0.24, 0.078)],
      [sph(0.012, 5, 4), 0xf09080, M(-0.05, H + 0.215, 0.068, 0, 0, 0, 1, 0.6, 0.5)], [sph(0.012, 5, 4), 0xf09080, M(0.05, H + 0.215, 0.068, 0, 0, 0, 1, 0.6, 0.5)],
      [cyl(0.15, 0.15, 0.012, 14), hat, M(0, H + 0.31, 0)], [cyl(0.07, 0.085, 0.07, 12), hat, M(0, H + 0.35, 0)], [cyl(0.086, 0.086, 0.014, 12), 0x8a3a2a, M(0, H + 0.325, 0)],
      [cyl(0.006, 0.006, 0.55, 4), 0x6a5030, M(0.1, H + 0.15, 0.12, 0.9), 4, H + 0.13, 0], // goad
    ]);
  },
};

// ---------------------------------------------------------------- material with the gait in the vertex shader
const U = { uTime: { value: 0 } };
let animMat: THREE.MeshStandardMaterial | null = null;
/** shared material: instance attribute aAnim = (phase, gait 0..1, head pitch, steps per second) */
export function animalMaterial(): THREE.MeshStandardMaterial {
  if (animMat) return animMat;
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = U.uTime;
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", `#include <common>
        uniform float uTime; attribute vec3 aLeg; attribute vec4 aAnim;
        vec3 rotX(vec3 p, float a, vec2 piv) { p.yz -= piv; float c = cos(a), s = sin(a); p.yz = vec2(c * p.y - s * p.z, s * p.y + c * p.z); p.yz += piv; return p; }`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        {
          float code = aLeg.x; vec2 piv = aLeg.yz;
          float ph = uTime * aAnim.w * 6.2831 + aAnim.x;
          if (code > 0.5 && code < 4.5) {
            float off = (code < 1.5 || (code > 3.5)) ? 0.0 : 3.1416;
            float a = sin(ph + off) * 0.55 * aAnim.y;
            transformed = rotX(transformed, a, piv);
          } else if (code > 4.5 && code < 5.5) {
            transformed = rotX(transformed, aAnim.z + sin(ph * 2.0) * 0.06 * aAnim.y, piv);
          } else if (code > 5.5 && code < 6.5) {
            float a = sin(uTime * 5.0 + aAnim.x) * 0.45;
            vec3 p = transformed; float c = cos(a), s = sin(a);
            p.xz -= vec2(0.0, piv.y); p.xz = vec2(c * p.x + s * p.z, -s * p.x + c * p.z); p.xz += vec2(0.0, piv.y);
            transformed = p;
          } else if (code > 6.5) {
            float a = sin(uTime * 11.0 + aAnim.x) * 0.8 * (code > 7.5 ? 1.0 : -1.0) * max(aAnim.y, 0.15);
            float c = cos(a), s = sin(a);
            transformed.xy = vec2(c * transformed.x - s * transformed.y, s * transformed.x + c * transformed.y);
          }
        }`);
    sh.fragmentShader = sh.fragmentShader.replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
      { float rim = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 2.5); diffuseColor.rgb += rim * (diffuseColor.rgb * 0.35 + 0.02); }`);
  };
  m.customProgramCacheKey = () => "bewohner-animal-v1";
  animMat = m;
  return m;
}
/** advance the shared gait clock (call once per frame) */
export function tickAnimals(t: number) { U.uTime.value = t; }

/** instanced herd of one species: per instance matrix, colour and gait */
export class Herd {
  mesh: THREE.InstancedMesh;
  anim: THREE.InstancedBufferAttribute;
  constructor(geo: THREE.BufferGeometry, public cap: number, shadow = true) {
    this.mesh = new THREE.InstancedMesh(geo, animalMaterial(), cap);
    this.anim = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
    this.anim.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute("aAnim", this.anim);
    this.mesh.count = 0; this.mesh.castShadow = shadow; this.mesh.receiveShadow = false; this.mesh.frustumCulled = false;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < cap; i++) this.mesh.setColorAt(i, tc.setRGB(1, 1, 1));
  }
  set(i: number, m: THREE.Matrix4, phase: number, gait: number, head: number, rate: number) {
    this.mesh.setMatrixAt(i, m);
    this.anim.setXYZW(i, phase, gait, head, rate);
  }
  color(i: number, c: number) { this.mesh.setColorAt(i, tc.set(c)); this.mesh.instanceColor!.needsUpdate = true; }
  commit(n: number) { this.mesh.count = n; this.mesh.instanceMatrix.needsUpdate = true; this.anim.needsUpdate = true; }
}

// ---------------------------------------------------------------- village animals
interface Critter { x: number; z: number; yaw: number; tx: number; tz: number; walk: number; timer: number; phase: number; head: number; home: [number, number]; owner?: string; trail?: [number, number][]; spd: number; r: number }
export interface AnimalsFrame { agents: Map<string, AgentView>; buildings: Building[]; minute: number; season: Season; night: number; camTarget: THREE.Vector3 }

const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sv = new THREE.Vector3(), pv = new THREE.Vector3();
const rnd = (s: number) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };

export class Animals {
  private herds: Record<"dog" | "cat" | "horse" | "pig" | "goose" | "bird", Herd>;
  private dogs: Critter[] = []; private cats: Critter[] = []; private horses: Critter[] = []; private pigs: Critter[] = []; private geese: Critter[] = [];
  private key = "";
  private t = 0;
  constructor(private scene: THREE.Scene, private heightAt: (x: number, z: number) => number) {
    const n = quality === "niedrig" ? 0.5 : 1;
    this.herds = {
      dog: new Herd(KIT.dog(), 8), cat: new Herd(KIT.cat(), 10), horse: new Herd(KIT.horse(), 4), pig: new Herd(KIT.pig(), 12),
      goose: new Herd(KIT.goose(), 16, false), bird: new Herd(KIT.bird(), Math.round(24 * n), false),
    };
    for (const h of Object.values(this.herds)) { h.mesh.name = "bewohner-animals"; scene.add(h.mesh); }
  }

  /** (re)place the animals when the village changes */
  private setup(f: AnimalsFrame) {
    const R = rnd(4242);
    const bs = f.buildings;
    const door = (b: Building): [number, number] => [b.door.x + 0.5, b.door.y + 0.5];
    const mk = (x: number, z: number, spd: number, r: number, extra: Partial<Critter> = {}): Critter =>
      ({ x, z, yaw: R() * 6.28, tx: x, tz: z, walk: 0, timer: R() * 5, phase: R() * 6, head: 0, home: [x, z], spd, r, ...extra });
    // dogs: households with a hunter, watchman or farmer keep one
    const owners: string[] = [];
    for (const [id, v] of f.agents) if (["hunter", "watchman", "farmer", "woodcutter"].includes(v.info.job) && owners.length < 6 && !owners.some((o) => f.agents.get(o)?.info.homeId === v.info.homeId)) owners.push(id);
    const DOGC = [0x8a5a30, 0x3a302a, 0xd8b880, 0xf0e8dc, 0x6a4a30, 0xb07840];
    this.dogs = owners.map((o, i) => { const v = f.agents.get(o)!; const c = mk(v.x, v.y, 1.6, 0, { owner: o }); this.herds.dog.color(i, DOGC[i % DOGC.length]!); return c; });
    const houses = bs.filter((b) => b.kind === "house").sort((a, b) => (a.id < b.id ? -1 : 1));
    const CATC = [0x3a3434, 0xe89a50, 0xf4efe6, 0x8a8a8a, 0xc8a070, 0x2a2420, 0xe8b070];
    this.cats = houses.filter((_, i) => i % 3 === 1).slice(0, 8).map((h, i) => {
      const [x, z] = door(h); const c = mk(x + (R() - 0.5) * 0.6, z + (R() < 0.5 ? -0.25 : 0.3), 0.5, 1.2); this.herds.cat.color(i, CATC[i % CATC.length]!); return c;
    });
    const inn = bs.find((b) => b.kind === "tavern");
    this.horses = inn ? [0, 1].map((i) => { const [x, z] = door(inn); const hx = x + (i ? 0.9 : -0.9), hz = z + 0.45;
      // tied at the rail: they stand still facing the inn and only move their heads (no wandering → no circling)
      const c = mk(hx, hz, 0.4, 0); c.yaw = Math.atan2(inn.x + inn.w / 2 - hx, inn.y + inn.h / 2 - hz) + (i ? 0.25 : -0.25); this.herds.horse.color(i, [0x8a5a34, 0x4a3a30, 0xe8e0d4][i]!); return c; }) : [];
    const farms = bs.filter((b) => b.kind === "farm");
    this.pigs = []; this.geese = [];
    farms.forEach((fm, fi) => {
      const cx = fm.x - 0.6, cz = fm.y + fm.h + 0.6;
      if (fi % 2 === 0) for (let i = 0; i < 3; i++) { this.herds.pig.color(this.pigs.length, i === 0 ? 0xe8a8a0 : 0xf4c0b8); this.pigs.push(mk(cx + (R() - 0.5), cz + (R() - 0.5), 0.25, 1.2)); }
      else for (let i = 0; i < 4; i++) { this.herds.goose.color(this.geese.length, i === 0 ? 0xd8d0c4 : 0xffffff); this.geese.push(mk(fm.x + fm.w + 0.6 + (R() - 0.5) * 0.5, fm.y + (R() - 0.5), 0.3, 1.6)); }
    });
  }

  private ground(x: number, z: number) { return this.heightAt(x, z); }
  private wander(c: Critter, dt: number, R: () => number) {
    if (c.walk > 0) {
      const dx = c.tx - c.x, dz = c.tz - c.z, d = Math.hypot(dx, dz);
      if (d < 0.04) { c.walk = 0; c.timer = 2 + R() * 8; }
      else {
        let dy = Math.atan2(dx, dz) - c.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
        c.yaw += dy * Math.min(1, dt * 5);
        // turn on the spot first, then walk straight at the target: moving along the heading while still
        // turning made animals orbit a close target forever
        if (Math.abs(dy) < 0.5) { const v = Math.min(d, c.spd * dt); c.x += (dx / d) * v; c.z += (dz / d) * v; }
        if ((c.timer -= dt) < -12) { c.walk = 0; c.timer = 2 + R() * 8; }
      }
    } else if ((c.timer -= dt) <= 0) {
      const a = R() * 6.28, r = Math.sqrt(R()) * c.r;
      if (r < 0.05) { c.timer = 3 + R() * 6; return; }
      c.tx = c.home[0] + Math.cos(a) * r; c.tz = c.home[1] + Math.sin(a) * r; c.walk = 1; c.timer = 0;
    }
  }

  update(dt: number, f: AnimalsFrame) {
    dt = Math.min(dt, 0.1);
    this.t += dt;
    tickAnimals(this.t);
    const key = f.buildings.length + ":" + f.agents.size;
    if (key !== this.key && f.buildings.length && f.agents.size) { this.key = key; this.setup(f); }
    const R = Math.random;
    const day = f.night < 0.55;
    // dogs follow their owner (trot to catch up, sit when close); wait at the door while the owner is inside
    this.dogs.forEach((c, i) => {
      const v = c.owner ? f.agents.get(c.owner) : undefined;
      const trail = (c.trail ??= []);
      let gx = c.x, gz = c.z;
      if (v?.st && !v.st.inside) {
        // follow the owner's route (over the bridge, not straight across the river): walk back along his trail
        const last = trail[trail.length - 1];
        if (!last || Math.hypot(v.x - last[0], v.y - last[1]) > 0.15) trail.push([v.x, v.y]);
        if (trail.length > 80) trail.splice(0, trail.length - 80);
        const back = v.st.moving ? 0.45 : 0.3;
        let p: [number, number] | undefined;
        for (let k = trail.length - 1; k >= 0 && !p; k--) if (Math.hypot(trail[k]![0] - v.x, trail[k]![1] - v.y) >= back) p = trail[k];
        if (p) [gx, gz] = p;
        else {
          const side = i % 2 ? 1 : -1;
          const fy = { s: 0, n: Math.PI, e: Math.PI / 2, w: -Math.PI / 2 }[v.st.facing] ?? 0;
          gx = v.x - Math.sin(fy) * back + Math.cos(fy) * side * 0.25; gz = v.y - Math.cos(fy) * back - Math.sin(fy) * side * 0.25;
        }
      } else if (v?.st?.inside) {
        trail.length = 0;
        const b = f.buildings.find((x) => x.id === v.st.inside);
        if (b) { gx = b.door.x + 0.5 + (i % 2 ? 0.3 : -0.3); gz = b.door.y + 0.75; }
      }
      const dx = gx - c.x, dz = gz - c.z, d = Math.hypot(dx, dz);
      if (d > 8) { c.x = gx; c.z = gz; }
      else if (d > 0.12) {
        const want = Math.atan2(dx, dz); let dy = want - c.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
        c.yaw += dy * Math.min(1, dt * 7);
        const sp = Math.min(d, (d > 1 ? 1.9 : 0.9) * dt);
        c.x += Math.sin(c.yaw) * sp; c.z += Math.cos(c.yaw) * sp; c.walk = Math.min(1, d * 2);
      } else { c.walk = Math.max(0, c.walk - dt * 3); if (v?.st && !v.st.moving) { const ty = Math.atan2((v.x - c.x), (v.y - c.z)); c.yaw += Math.atan2(Math.sin(ty - c.yaw), Math.cos(ty - c.yaw)) * Math.min(1, dt * 3); } }
      c.phase += dt;
      e.set(0, c.yaw, 0); m4.compose(pv.set(c.x, this.ground(c.x, c.z), c.z), q.setFromEuler(e), sv.set(1, c.walk > 0.05 ? 1 : 0.92, 1));
      this.herds.dog.set(i, m4, i * 1.7, c.walk, c.walk > 0.05 ? 0 : -0.15 + Math.sin(c.phase * 0.7) * 0.1, d > 1 ? 3.2 : 2.2);
    });
    this.herds.dog.commit(this.dogs.length);
    const simple = (h: Herd, list: Critter[], rate: number, graze: number, visible: boolean) => {
      h.mesh.visible = visible;
      if (!visible) return;
      list.forEach((c, i) => {
        this.wander(c, dt, R);
        c.phase += dt;
        c.head += ((c.walk ? 0 : graze * (0.7 + 0.3 * Math.sin(c.phase * 0.6 + i))) - c.head) * Math.min(1, dt * 3);
        e.set(0, c.yaw, 0); m4.compose(pv.set(c.x, this.ground(c.x, c.z), c.z), q.setFromEuler(e), sv.set(1, 1, 1));
        h.set(i, m4, i * 2.3, c.walk, c.head, rate);
      });
      h.commit(list.length);
    };
    simple(this.herds.cat, this.cats, 2.2, -0.25, true);
    simple(this.herds.horse, this.horses, 1.4, 0.75, day);
    simple(this.herds.pig, this.pigs, 2.6, 0.55, day && f.season !== "winter");
    simple(this.herds.goose, this.geese, 2.8, 0.6, day && f.season !== "winter");
    // bird flocks crossing the valley at dawn (5:30–8:00) and dusk (17:30–19:30): a loose V
    const bird = this.herds.bird, bn = bird.cap;
    const crossing = (m: number, a: number, b: number) => (m > a && m < b ? (m - a) / (b - a) : -1);
    const k = Math.max(crossing(f.minute, 330, 480), crossing(f.minute, 1050, 1170));
    bird.mesh.visible = k >= 0 && f.season !== "winter";
    if (bird.mesh.visible) {
      const T = f.camTarget, dir = f.minute < 720 ? 1 : -1;
      for (let i = 0; i < bn; i++) {
        const row = Math.floor((i + 1) / 2), side = i % 2 ? 1 : -1;
        const along = (k - 0.5) * 120 * dir - row * 0.7 * dir, lat = side * row * 0.6 + Math.sin(this.t * 0.7 + i) * 0.15;
        const x = T.x + along * 0.8 + lat * 0.6, z = T.z - along * 0.6 + lat * 0.8, y = this.ground(T.x, T.z) + 9 + Math.sin(this.t * 0.9 + i * 0.7) * 0.25 + row * 0.05;
        e.set(0, Math.atan2(0.8 * dir, -0.6 * dir), 0); m4.compose(pv.set(x, y, z), q.setFromEuler(e), sv.set(2, 2, 2));
        bird.set(i, m4, i * 1.3, 1, 0, 1);
      }
      bird.commit(bn);
    }
  }
}
