// [Leisure] small props at leisure gatherings (Stats.freizeit.gatherings from server/freizeit.ts):
//  • Skittles: a plank-edged skittle alley with turned (lathe) pins, a wooden ball rolling towards them,
//    a pin rack and a bench with a beer mug for the players
//  • Dance: a ribbon pole with a green wreath and fluttering bands, a string of bunting, a bench with a drum
//    and a fiddle case, a little barrel
//  • Kinder: a chalk hopscotch, coloured marbles, a skipping rope, a hoop and a stick
// [Nature] style pass: vertex-coloured merged pieces (one draw call per static group), soft shapes, shadows.
// One small group per kind, created once, only moved and shown/hidden.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { FreizeitView } from "../../shared/protocol.ts";

const vcMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });
const flagMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide });
const mat = (c: number) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8 });

type Part = [THREE.BufferGeometry, number, THREE.Matrix4?];
function Mx(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) {
  return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(s, s, s));
}
/** merge coloured parts into one vertex-coloured geometry */
function merged(parts: Part[]): THREE.BufferGeometry {
  const c = new THREE.Color();
  const gs = parts.map(([g0, col, m]) => {
    const g = g0.index ? g0.toNonIndexed() : g0;
    if (m) g.applyMatrix4(m);
    for (const n of Object.keys(g.attributes)) if (n !== "position" && n !== "normal") g.deleteAttribute(n);
    if (!g.getAttribute("normal")) g.computeVertexNormals();
    c.setHex(col);
    const n = g.getAttribute("position").count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
    g.setAttribute("color", new THREE.BufferAttribute(a, 3));
    return g;
  });
  const out = mergeGeometries(gs, false)!;
  gs.forEach((g) => g.dispose());
  return out;
}
const lathe = (pts: [number, number][], seg = 10) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);
const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
const cyl = (a: number, b: number, h: number, s = 8) => new THREE.CylinderGeometry(a, b, h, s);
const COLS = [0xd83a2a, 0x2a6ad8, 0xf0c020, 0x3aa84a, 0xe8e8e0, 0xc050b0];
const wood = 0x8a6040, woodD = 0x5e4028;

export class FreizeitFx {
  private groups = new Map<string, THREE.Group>();
  private ball?: THREE.Mesh;
  private ribbons: THREE.Mesh[] = [];
  private bunting?: THREE.Mesh;
  private rope?: THREE.Mesh;
  constructor(private scene: THREE.Scene, private heightAt: (x: number, z: number) => number) {}

  private make(kind: string): THREE.Group | undefined {
    const g = new THREE.Group();
    const add = (geo: THREE.BufferGeometry, m: THREE.Material = vcMat, shadow = true) => { const o = new THREE.Mesh(geo, m); o.castShadow = shadow; o.receiveShadow = true; g.add(o); return o; };
    if (kind === "kegeln") {
      const p: Part[] = [];
      // alley: packed clay strip with plank edges, a back board
      p.push([box(1.7, 0.012, 0.28), 0xa89068, Mx(0.35, 0.006, 0)]);
      p.push([box(1.7, 0.05, 0.03), 0x7a5634, Mx(0.35, 0.025, 0.155)], [box(1.7, 0.05, 0.03), 0x7a5634, Mx(0.35, 0.025, -0.155)]);
      p.push([box(0.04, 0.16, 0.36), 0x6a4a30, Mx(1.22, 0.08, 0)]);
      // nine turned pins in a diamond, red neck band
      const pin = (x: number, z: number) => {
        p.push([lathe([[0, 0], [0.02, 0], [0.026, 0.04], [0.018, 0.085], [0.011, 0.1], [0.016, 0.12], [0.012, 0.138], [0, 0.142]], 8), 0xf2ede0, Mx(x, 0, z)]);
        p.push([cyl(0.0125, 0.0125, 0.012, 8), 0xb83a2a, Mx(x, 0.1, z)]);
      };
      [[0], [-1, 1], [-2, 0, 2], [-1, 1], [0]].forEach((row, i) => row.forEach((k) => pin(0.88 + i * 0.07, k * 0.045)));
      // bench for the players with a mug, a rack with spare balls
      p.push([box(0.42, 0.025, 0.1), 0x8b5e3a, Mx(-0.35, 0.13, 0.42)], [box(0.03, 0.13, 0.09), woodD, Mx(-0.53, 0.065, 0.42)], [box(0.03, 0.13, 0.09), woodD, Mx(-0.17, 0.065, 0.42)]);
      p.push([cyl(0.018, 0.016, 0.045, 8), 0x9a8a78, Mx(-0.25, 0.165, 0.42)], [new THREE.TorusGeometry(0.012, 0.003, 4, 8, Math.PI), 0x9a8a78, Mx(-0.232, 0.165, 0.42, 0, 0, -Math.PI / 2)]);
      p.push([box(0.3, 0.02, 0.1), 0x7a5634, Mx(-0.6, 0.08, -0.3)], [box(0.02, 0.08, 0.1), woodD, Mx(-0.74, 0.04, -0.3)], [box(0.02, 0.08, 0.1), woodD, Mx(-0.46, 0.04, -0.3)]);
      for (const x of [-0.66, -0.56]) p.push([new THREE.SphereGeometry(0.04, 10, 8), 0x6b4426, Mx(x, 0.13, -0.3)]);
      add(merged(p));
      this.ball = new THREE.Mesh(new THREE.SphereGeometry(0.04, 12, 9), mat(0x6b4426)); this.ball.castShadow = true; this.ball.position.set(-0.4, 0.04, 0); g.add(this.ball);
    } else if (kind === "tanz") {
      const p: Part[] = [];
      // pole: white/blue spiral, stone foot, green wreath with flowers, small crown
      const H = 1.7, n = 14;
      for (let i = 0; i < n; i++) p.push([cyl(0.032, 0.034, H / n, 8), i % 2 ? 0x3a6ab0 : 0xf2ede0, Mx(0, (i + 0.5) * (H / n), 0, 0, i * 0.4, 0)]);
      p.push([lathe([[0, 0], [0.1, 0], [0.085, 0.06], [0, 0.07]], 8), 0x8a8478]);
      p.push([new THREE.TorusGeometry(0.17, 0.03, 6, 18), 0x3f6a3a, Mx(0, 1.48, 0, Math.PI / 2)]);
      for (let i = 0; i < 9; i++) p.push([new THREE.IcosahedronGeometry(0.022, 0), [0xd83a3a, 0xf0d040, 0xffffff][i % 3]!, Mx(Math.cos(i * 0.7) * 0.17, 1.49, Math.sin(i * 0.7) * 0.17)]);
      p.push([new THREE.ConeGeometry(0.1, 0.22, 8), 0x3f6a3a, Mx(0, H + 0.1, 0)]);
      // musicians' bench with drum, a small barrel
      p.push([box(0.5, 0.025, 0.12), 0x8b5e3a, Mx(0.7, 0.13, 0.45)], [box(0.03, 0.13, 0.1), woodD, Mx(0.48, 0.065, 0.45)], [box(0.03, 0.13, 0.1), woodD, Mx(0.92, 0.065, 0.45)]);
      p.push([cyl(0.075, 0.075, 0.1, 12), 0xa0603a, Mx(0.6, 0.2, 0.45)], [cyl(0.077, 0.077, 0.006, 12), 0xf0e4c8, Mx(0.6, 0.253, 0.45)]);
      for (let k = 0; k < 6; k++) p.push([cyl(0.003, 0.003, 0.1, 3), 0xe8dcc0, Mx(0.6 + Math.cos(k) * 0.076, 0.2, 0.45 + Math.sin(k) * 0.076, 0, 0, 0.3)]);
      p.push([lathe([[0, 0], [0.06, 0], [0.072, 0.075], [0.06, 0.15], [0, 0.15]], 10), 0x8a5a33, Mx(0.95, 0, 0.2)]);
      p.push([lathe([[0, 0], [0.03, 0.0], [0.04, 0.04], [0.025, 0.08], [0.035, 0.12], [0, 0.13]], 8), 0x9a5a2a, Mx(0.82, 0.145, 0.45, Math.PI / 2, 0, 0.3)]);
      add(merged(p));
      cols6(this.ribbons, g);
      // bunting from the wreath to two short posts
      const bp: Part[] = [];
      for (const [x, z] of [[1.3, -0.4], [-1.2, 0.5]] as const) {
        bp.push([cyl(0.02, 0.025, 1.1, 6), woodD, Mx(x, 0.55, z)]);
        const segs = 9;
        for (let i = 0; i < segs; i++) {
          const t = (i + 0.5) / segs;
          const px = x * t, pz = z * t, py = 1.45 + (1.08 - 1.45) * t - Math.sin(t * Math.PI) * 0.12;
          const tri = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute([-0.045, 0, 0, 0.045, 0, 0, 0, -0.09, 0], 3));
          bp.push([tri, COLS[i % COLS.length]!, Mx(px, py, pz, 0, Math.atan2(-z, x), 0)]);
        }
      }
      this.bunting = add(merged(bp), flagMat, false);
      g.add(this.bunting);
    } else if (kind === "kinder") {
      const p: Part[] = [];
      // chalk hopscotch on the ground
      const chalk = 0xf4f0e8;
      const sq = (x: number, z: number) => { for (const [w, d, ox, oz] of [[0.2, 0.012, 0, 0.1], [0.2, 0.012, 0, -0.1], [0.012, 0.2, 0.1, 0], [0.012, 0.2, -0.1, 0]] as const) p.push([box(w, 0.004, d), chalk, Mx(x + ox, 0.004, z + oz)]); };
      [[0, 0], [0.2, 0], [0.4, -0.1], [0.4, 0.1], [0.6, 0], [0.8, -0.1], [0.8, 0.1]].forEach(([x, z]) => sq(x! - 0.3, z! - 0.6));
      p.push([new THREE.TorusGeometry(0.1, 0.006, 3, 14, Math.PI), chalk, Mx(0.6, 0.004, -0.6, -Math.PI / 2, 0, -Math.PI / 2)]);
      // marbles in a chalk circle
      p.push([new THREE.TorusGeometry(0.25, 0.006, 3, 24), chalk, Mx(0, 0.005, 0, Math.PI / 2)]);
      COLS.slice(0, 5).forEach((c, i) => p.push([new THREE.SphereGeometry(0.018, 8, 6), c, Mx(Math.cos(i * 1.3) * 0.12, 0.018, Math.sin(i * 1.3) * 0.12)]));
      // hoop and stick lying in the grass, a little wooden horse
      p.push([new THREE.TorusGeometry(0.16, 0.01, 5, 20), 0xc8a060, Mx(-0.5, 0.012, 0.3, Math.PI / 2)], [cyl(0.006, 0.006, 0.3, 4), woodD, Mx(-0.3, 0.008, 0.42, Math.PI / 2, 0.8, 0)]);
      p.push([new THREE.CapsuleGeometry(0.035, 0.12, 3, 8), 0xb07040, Mx(0.4, 0.13, 0.4, 0, 0, Math.PI / 2)], [new THREE.CapsuleGeometry(0.025, 0.05, 3, 8), 0xb07040, Mx(0.49, 0.19, 0.4, 0, 0, -0.6)]);
      for (const [x, z] of [[0.35, 0.37], [0.35, 0.43], [0.45, 0.37], [0.45, 0.43]]) p.push([cyl(0.01, 0.01, 0.1, 4), 0x8a5030, Mx(x, 0.06, z)]);
      p.push([box(0.2, 0.012, 0.05), woodD, Mx(0.4, 0.008, 0.4)]);
      add(merged(p));
      // skipping rope (animated)
      this.rope = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.006, 4, 20, Math.PI), mat(0xc8a870)); this.rope.position.set(0.6, 0.3, 0); g.add(this.rope);
    } else return undefined;
    g.visible = false;
    this.scene.add(g);
    return g;
  }

  update(v: FreizeitView | undefined, t: number) {
    const seen = new Set<string>();
    for (const x of v?.gatherings ?? []) {
      let g = this.groups.get(x.kind);
      if (g === undefined && !this.groups.has(x.kind)) { g = this.make(x.kind); this.groups.set(x.kind, g as THREE.Group); }
      if (!g) continue;
      seen.add(x.kind);
      const px = x.kind === "tanz" ? x.x + 0.2 : x.x, pz = x.kind === "tanz" ? x.y + 0.2 : x.y;
      g.position.set(px, this.heightAt(px, pz), pz);
      g.visible = true;
    }
    for (const [k, g] of this.groups) if (g && !seen.has(k)) g.visible = false;
    if (this.ball?.parent?.visible) { const ph = (t * 0.4) % 1; this.ball.position.x = -0.4 + ph * 1.25; this.ball.rotation.z = -ph * 30; }
    for (const r of this.ribbons) if (r.parent?.visible) { const a = r.userData.a + t * 1.2; r.position.set(Math.cos(a) * 0.22, 1.0, Math.sin(a) * 0.22); r.rotation.y = -a; r.rotation.z = Math.sin(t * 3 + r.userData.a) * 0.15; }
    if (this.bunting?.parent?.visible) this.bunting.rotation.y = Math.sin(t * 1.7) * 0.01;
    if (this.rope?.parent?.visible) this.rope.rotation.x = t * 6;
  }
}

/** six coloured ribbons hanging from the wreath (animated around the pole) */
function cols6(list: THREE.Mesh[], g: THREE.Group) {
  COLS.forEach((c, i) => {
    const geo = new THREE.PlaneGeometry(0.03, 0.95, 1, 4);
    const p = geo.getAttribute("position");
    for (let k = 0; k < p.count; k++) p.setZ(k, Math.sin((p.getY(k) + 0.5) * 4) * 0.02);
    geo.computeVertexNormals();
    const r = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: c, roughness: 0.7, side: THREE.DoubleSide }));
    const a = (i / COLS.length) * Math.PI * 2;
    r.position.set(Math.cos(a) * 0.2, 1.0, Math.sin(a) * 0.2); r.userData.a = a; r.castShadow = true;
    g.add(r); list.push(r);
  });
}
