// [Drama] small, optional 3D effects for server/drama.ts events:
//  • burning house: darkened + flickering orange light and flames; burned-down house: charred (dark tint)
//  • wolves: a small grey pack trotting at the forest edge
import * as THREE from "three";
import type { VillageView } from "../../shared/protocol.ts";

type Tinted = { mesh: THREE.Mesh; orig: THREE.Material | THREE.Material[] };

export class DramaFx {
  private tinted = new Map<string, { list: Tinted[]; fire?: THREE.Group; state: "burning" | "charred" }>();
  private wolves: THREE.Group | null = null;
  private wolfBase: { x: number; y: number }[] = [];

  constructor(private scene: THREE.Scene, private heightAt: (x: number, z: number) => number) {}

  update(v: VillageView | undefined, tSec: number) {
    this.updateHouses(v, tSec);
    this.updateWolves(v, tSec);
  }

  // ------------------------------------------------------------ houses
  private updateHouses(v: VillageView | undefined, t: number) {
    const want = new Map<string, "burning" | "charred">();
    for (const id of v?.burning ?? []) want.set(id, "burning");
    for (const id of v?.charred ?? []) want.set(id, "charred");
    for (const [id, e] of this.tinted) if (want.get(id) !== e.state) this.restore(id);
    for (const [id, st] of want) {
      if (this.tinted.has(id)) continue;
      const root = this.scene.getObjectByName(`building-${id}`);
      if (!root) continue;
      const list: Tinted[] = [];
      const k = st === "burning" ? 0.45 : 0.18;
      root.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh || o.userData.dramaFx) return;
        const orig = m.material;
        const dark = (mat: THREE.Material) => {
          const c = mat.clone() as THREE.MeshStandardMaterial;
          if (c.color) c.color.multiplyScalar(k);
          return c;
        };
        m.material = Array.isArray(orig) ? orig.map(dark) : dark(orig);
        list.push({ mesh: m, orig });
      });
      let fire: THREE.Group | undefined;
      if (st === "burning") {
        fire = new THREE.Group();
        fire.userData.dramaFx = true;
        const light = new THREE.PointLight(0xff7a20, 6, 9, 1.6);
        light.position.set(0, 2.2, 0);
        fire.add(light);
        // [Nature] layered flames (hot yellow core inside orange tongues, additive) and a dark smoke column
        const outer = new THREE.MeshBasicMaterial({ color: 0xff7a20, transparent: true, opacity: 0.75, depthWrite: false, blending: THREE.AdditiveBlending });
        const inner = new THREE.MeshBasicMaterial({ color: 0xffd060, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending });
        const smoke = new THREE.MeshStandardMaterial({ color: 0x3a3632, transparent: true, opacity: 0.55, depthWrite: false, roughness: 1 });
        for (let i = 0; i < 6; i++) {
          const h = 1.0 + (i % 3) * 0.35, r0 = 0.24 + (i % 2) * 0.1;
          const f = new THREE.Mesh(new THREE.ConeGeometry(r0, h, 7, 1, true), outer);
          f.position.set(Math.cos(i * 1.1) * 0.7, 1.7 + h / 2 - 0.3, Math.sin(i * 1.1) * 0.6);
          f.userData.dramaFx = true;
          const c = new THREE.Mesh(new THREE.ConeGeometry(r0 * 0.55, h * 0.6, 6, 1, true), inner);
          c.position.y = -h * 0.18; c.userData.dramaFx = true;
          f.add(c);
          fire.add(f);
        }
        for (let i = 0; i < 4; i++) {
          const sm = new THREE.Mesh(new THREE.IcosahedronGeometry(0.45 + i * 0.15, 1), smoke);
          sm.position.set(Math.sin(i) * 0.3, 3.0 + i * 0.75, Math.cos(i) * 0.2);
          sm.userData.dramaFx = true; sm.userData.smoke = i;
          fire.add(sm);
        }
        root.add(fire);
      }
      this.tinted.set(id, { list, fire, state: st });
    }
    // flicker
    for (const e of this.tinted.values()) {
      if (!e.fire) continue;
      e.fire.children.forEach((c, i) => {
        if ((c as THREE.PointLight).isPointLight) (c as THREE.PointLight).intensity = 5 + Math.sin(t * 13) * 1.5 + Math.sin(t * 7.3) * 1;
        else if (c.userData.smoke !== undefined) { const k = c.userData.smoke as number; c.position.y = 3.0 + ((k * 0.75 + t * 0.4) % 3); c.scale.setScalar(0.7 + ((k * 0.75 + t * 0.4) % 3) * 0.35); }
        else c.scale.set(1 + 0.1 * Math.sin(t * 9 + i), 0.8 + 0.35 * Math.abs(Math.sin(t * 6 + i * 1.7)), 1 + 0.1 * Math.cos(t * 8 + i));
      });
    }
  }
  private restore(id: string) {
    const e = this.tinted.get(id);
    if (!e) return;
    for (const { mesh, orig } of e.list) {
      const cur = mesh.material;
      (Array.isArray(cur) ? cur : [cur]).forEach((m) => m.dispose());
      mesh.material = orig;
    }
    if (e.fire) {
      e.fire.removeFromParent();
      e.fire.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.geometry.dispose(); });
    }
    this.tinted.delete(id);
  }

  // ------------------------------------------------------------ wolves
  private makeWolf(): THREE.Group {
    // [Nature] soft rounded wolf: capsule body, chest ruff, wedge head with snout and ears, bushy tail
    const g = new THREE.Group();
    const fur = new THREE.MeshStandardMaterial({ color: 0x77716a, roughness: 0.95 });
    const light = new THREE.MeshStandardMaterial({ color: 0xb8b0a4, roughness: 0.95 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x3e3a36, roughness: 0.95 });
    const m = (geo: THREE.BufferGeometry, mt: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => {
      const o = new THREE.Mesh(geo, mt); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.scale.set(sx, sy, sz); g.add(o); return o;
    };
    m(new THREE.CapsuleGeometry(0.1, 0.32, 4, 10), fur, 0, 0.32, 0, 0, 0, Math.PI / 2, 1, 1, 0.9);
    m(new THREE.SphereGeometry(0.12, 10, 8), light, 0.17, 0.33, 0, 0, 0, 0, 0.8, 1.05, 0.95);
    m(new THREE.SphereGeometry(0.09, 10, 8), fur, 0.32, 0.43, 0, 0, 0, 0, 1.1, 0.9, 0.85);
    m(new THREE.ConeGeometry(0.045, 0.14, 8), light, 0.44, 0.41, 0, 0, 0, -Math.PI / 2, 1, 1, 0.85);
    m(new THREE.SphereGeometry(0.016, 6, 5), dark, 0.51, 0.415, 0);
    for (const z of [-0.045, 0.045]) m(new THREE.ConeGeometry(0.028, 0.08, 4), dark, 0.3, 0.52, z, 0, 0, -0.15);
    for (const z of [-0.035, 0.035]) m(new THREE.SphereGeometry(0.009, 5, 4), new THREE.MeshBasicMaterial({ color: 0xe8c050 }), 0.4, 0.455, z);
    const tail = m(new THREE.CapsuleGeometry(0.04, 0.2, 3, 8), fur, -0.32, 0.3, 0, 0, 0, -1.0);
    tail.userData.tail = true;
    for (const [x, z] of [[0.17, 0.06], [0.17, -0.06], [-0.17, 0.06], [-0.17, -0.06]] as const) {
      const leg = m(new THREE.CapsuleGeometry(0.025, 0.17, 3, 6), dark, x, 0.12, z);
      leg.userData.leg = true;
    }
    g.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = true; });
    g.scale.setScalar(1.15);
    return g;
  }
  private updateWolves(v: VillageView | undefined, t: number) {
    const pts = v?.wolves;
    if (!pts?.length) {
      if (this.wolves) { this.wolves.removeFromParent(); this.wolves.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } }); this.wolves = null; }
      return;
    }
    if (!this.wolves) {
      this.wolves = new THREE.Group();
      for (let i = 0; i < pts.length; i++) this.wolves.add(this.makeWolf());
      this.scene.add(this.wolves);
    }
    this.wolfBase = pts;
    this.wolves.children.forEach((w, i) => {
      const b = this.wolfBase[i] ?? this.wolfBase[0]!;
      // slow prowl on a small loop
      const a = t * 0.25 + i * 2.1;
      const x = b.x + Math.cos(a) * 0.9, z = b.y + Math.sin(a * 0.8) * 0.7;
      w.position.set(x, this.heightAt(x, z), z);
      w.rotation.y = -Math.atan2(Math.cos(a * 0.8) * 0.56, -Math.sin(a) * 0.9) ;
      w.children.forEach((c, k) => { if (c.userData.leg) c.rotation.z = Math.sin(t * 6 + k * Math.PI) * 0.4; if (c.userData.tail) c.rotation.x = Math.sin(t * 3) * 0.15; });
    });
  }
}
