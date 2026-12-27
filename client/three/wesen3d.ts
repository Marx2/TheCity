// [Being] 3D effects of the higher being (server/wesen.ts) – it has no body, only effects at its altar:
//   saeule (pillar) — a soft golden pillar of light above the altar (a miracle, a new tier, the oracle speaking)
//   orakel — a pale floating glow and a cool light over the altar during the midnight vigil
//   segen  — golden sparks rising slowly around the altar (a blessing)
//   fluch  — a dark, low storm cloud with a red glow flickering underneath (a curse)
// Few triangles, additive materials, everything parked on one group at the altar.
import * as THREE from "three";
import type { Building, WesenView } from "../../shared/protocol.ts";

type Kind = "saeule" | "orakel" | "segen" | "fluch";

export class WesenFx {
  private g = new THREE.Group();
  private pillar: THREE.Mesh; private pillarCore: THREE.Mesh; private pillarLight: THREE.PointLight;
  private orb: THREE.Mesh; private orbLight: THREE.PointLight;
  private sparks: THREE.Points; private sparkBase: Float32Array;
  private cloud: THREE.Group; private redLight: THREE.PointLight;
  private level: Record<Kind, number> = { saeule: 0, orakel: 0, segen: 0, fluch: 0 };
  private at?: string;
  // [Aura] permanent glow around the altar, scaled by faith (believers + power)
  private aura = new THREE.Group(); private auraDisc: THREE.Mesh; private auraDome: THREE.Mesh; private auraLight: THREE.PointLight;
  private auraMotes: THREE.Points; private auraLevel = 0; private auraAt?: string;

  constructor(private scene: THREE.Scene, private heightAt: (x: number, z: number) => number) {
    this.g.name = "wesenFx";
    this.g.visible = false;
    const add = (c: number, o: number) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    // pillar: two open cylinders, wide faint + narrow bright, fading to the top via a vertex alpha trick (cone)
    this.pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.5, 16, 16, 1, true), add(0xffe2a0, 0));
    this.pillar.position.y = 8;
    this.pillarCore = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.16, 16, 10, 1, true), add(0xfff4d0, 0));
    this.pillarCore.position.y = 8;
    this.pillarLight = new THREE.PointLight(0xffd890, 0, 10, 1.6);
    this.pillarLight.position.y = 1.5;
    // oracle orb
    this.orb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.22, 2), add(0xcfe0ff, 0));
    this.orb.position.y = 1.6;
    this.orbLight = new THREE.PointLight(0xb8d0ff, 0, 8, 1.6);
    this.orbLight.position.y = 1.6;
    // sparks
    const N = 60;
    this.sparkBase = new Float32Array(N * 3);
    const pos = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) { const a = Math.random() * Math.PI * 2, r = 0.4 + Math.random() * 1.6; this.sparkBase[i * 3] = Math.cos(a) * r; this.sparkBase[i * 3 + 1] = Math.random(); this.sparkBase[i * 3 + 2] = Math.sin(a) * r; }
    const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    this.sparks = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xffd870, size: 0.09, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    // curse cloud: a few dark blobs + red light under them
    this.cloud = new THREE.Group();
    const dark = new THREE.MeshStandardMaterial({ color: 0x2a2428, transparent: true, opacity: 0, depthWrite: false, roughness: 1 });
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.7 + (i % 3) * 0.25, 1), dark);
      m.position.set(Math.cos(i * 1.3) * 1.2, 3.6 + (i % 2) * 0.35, Math.sin(i * 1.3) * 0.9);
      m.scale.set(1.3, 0.6, 1.1);
      this.cloud.add(m);
    }
    this.redLight = new THREE.PointLight(0xff3020, 0, 9, 1.5);
    this.redLight.position.y = 2.2;
    this.g.add(this.pillar, this.pillarCore, this.pillarLight, this.orb, this.orbLight, this.sparks, this.cloud, this.redLight);
    this.g.traverse((o) => { o.userData.dramaFx = true; (o as THREE.Mesh).castShadow = false; });
    scene.add(this.g);
    // [Aura] radial ground glow + soft dome + warm light + slowly circling motes
    const cv = document.createElement("canvas"); cv.width = cv.height = 128;
    const cx2 = cv.getContext("2d")!, gr = cx2.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, "rgba(255,236,170,1)"); gr.addColorStop(0.35, "rgba(255,210,120,0.55)"); gr.addColorStop(1, "rgba(255,190,90,0)");
    cx2.fillStyle = gr; cx2.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    const addT = (o: number) => new THREE.MeshBasicMaterial({ map: tex, color: 0xffffff, transparent: true, opacity: o, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    this.auraDisc = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), addT(0));
    this.auraDisc.rotation.x = -Math.PI / 2; this.auraDisc.position.y = 0.06;
    this.auraDome = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xffd98a, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.BackSide }));
    this.auraLight = new THREE.PointLight(0xffcf7a, 0, 14, 1.4); this.auraLight.position.y = 1.4;
    const M = 40, mp = new Float32Array(M * 3);
    for (let i = 0; i < M; i++) { const a = (i / M) * Math.PI * 2, r = 1.2 + (i % 5) * 0.35; mp[i * 3] = Math.cos(a) * r; mp[i * 3 + 1] = 0.3 + (i % 7) * 0.3; mp[i * 3 + 2] = Math.sin(a) * r; }
    const mg = new THREE.BufferGeometry(); mg.setAttribute("position", new THREE.BufferAttribute(mp, 3));
    this.auraMotes = new THREE.Points(mg, new THREE.PointsMaterial({ color: 0xffe6a0, size: 0.08, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.aura.add(this.auraDisc, this.auraDome, this.auraLight, this.auraMotes);
    this.aura.name = "wesenAura"; this.aura.visible = false;
    this.aura.traverse((o) => { o.userData.dramaFx = true; (o as THREE.Mesh).castShadow = false; });
    scene.add(this.aura);
  }

  /** [Aura] faith 0..1 from believers and power; 0 when the being is gone or the altar a ruin */
  private updateAura(v: WesenView | undefined, b: Building | undefined, t: number, dt: number, night: number) {
    let want = 0;
    if (b && v && !v.ruine && v.phase !== "verschwunden") {
      const glaube = Math.min(1, v.believers / 25), macht = Math.min(1, v.macht / 2);
      want = 0.2 + 0.55 * glaube + 0.25 * macht; // even a lonely altar glows a little, so it can be found
    }
    this.auraLevel += (want - this.auraLevel) * Math.min(1, dt * 0.8);
    const A = this.auraLevel;
    this.aura.visible = !!b && A > 0.01;
    if (!b || !this.aura.visible) return;
    if (this.auraAt !== b.id + b.x + b.y) {
      this.auraAt = b.id + b.x + b.y;
      const cx = b.x + b.w / 2, cz = b.y + b.h / 2;
      this.aura.position.set(cx, this.heightAt(cx, cz), cz);
    }
    const breathe = 0.88 + 0.12 * Math.sin(t * 1.1), nb = 0.6 - 0.3 * night; // [Aura] softer at night, the dark makes it stand out anyway
    const r = 2.2 + 3.3 * A; // radius grows with faith
    this.auraDisc.scale.set(r * 2, r * 2, 1);
    (this.auraDisc.material as THREE.MeshBasicMaterial).opacity = Math.min(1, 0.35 + 0.45 * A) * breathe * nb;
    this.auraDome.scale.set(r, r * 0.9, r);
    (this.auraDome.material as THREE.MeshBasicMaterial).opacity = 0.05 * A * breathe * nb;
    this.auraLight.intensity = (2 + 7 * A) * breathe * nb;
    this.auraLight.distance = 6 + 10 * A;
    this.auraMotes.rotation.y = t * 0.15;
    this.auraMotes.scale.setScalar(0.6 + 0.6 * A);
    this.auraMotes.position.y = Math.sin(t * 0.5) * 0.15;
    (this.auraMotes.material as THREE.PointsMaterial).opacity = Math.min(1, A * 1.3) * (0.6 + 0.4 * night);
  }

  update(v: WesenView | undefined, buildings: Building[], t: number, dt: number, night: number) {
    const b = v?.altarId ? buildings.find((x) => x.id === v.altarId) : undefined;
    this.updateAura(v, b, t, dt, night); // [Aura]
    const want: Record<Kind, number> = { saeule: 0, orakel: 0, segen: 0, fluch: 0 };
    if (b && v && !v.ruine) for (const f of v.fx ?? []) want[f.kind] = Math.max(want[f.kind], Math.min(1, f.left / 40)); // fade out over the last ~40 village minutes
    let any = false;
    for (const k of Object.keys(want) as Kind[]) { this.level[k] += (want[k] - this.level[k]) * Math.min(1, dt * 1.5); if (this.level[k] > 0.01) any = true; }
    this.g.visible = !!b && any;
    if (!b || !any) return;
    if (this.at !== b.id + b.x + b.y) {
      this.at = b.id + b.x + b.y;
      const cx = b.x + b.w / 2, cz = b.y + b.h / 2;
      this.g.position.set(cx, this.heightAt(cx, cz), cz);
    }
    const L = this.level, nightBoost = 0.55 + 0.45 * night;
    // pillar
    const pulse = 0.85 + 0.15 * Math.sin(t * 2.2);
    (this.pillar.material as THREE.MeshBasicMaterial).opacity = 0.16 * L.saeule * pulse * nightBoost;
    (this.pillarCore.material as THREE.MeshBasicMaterial).opacity = 0.35 * L.saeule * pulse * nightBoost;
    this.pillar.rotation.y = t * 0.2;
    this.pillarLight.intensity = 5 * L.saeule * pulse;
    // oracle orb
    (this.orb.material as THREE.MeshBasicMaterial).opacity = 0.55 * L.orakel * (0.75 + 0.25 * Math.sin(t * 1.3));
    this.orb.position.y = 1.5 + Math.sin(t * 0.9) * 0.12;
    this.orb.scale.setScalar(1 + 0.12 * Math.sin(t * 1.7));
    this.orbLight.intensity = 4 * L.orakel * (0.8 + 0.2 * Math.sin(t * 1.3));
    // sparks rising
    const pa = this.sparks.geometry.getAttribute("position") as THREE.BufferAttribute;
    const arr = pa.array as Float32Array, base = this.sparkBase;
    for (let i = 0; i < arr.length / 3; i++) {
      const ph = (base[i * 3 + 1]! + t * 0.12) % 1;
      arr[i * 3] = base[i * 3]! * (1 - ph * 0.3) + Math.sin(t + i) * 0.05;
      arr[i * 3 + 1] = 0.2 + ph * 3.2;
      arr[i * 3 + 2] = base[i * 3 + 2]! * (1 - ph * 0.3);
    }
    pa.needsUpdate = true;
    (this.sparks.material as THREE.PointsMaterial).opacity = 0.9 * L.segen;
    // curse cloud
    this.cloud.rotation.y = t * 0.15;
    this.cloud.children.forEach((c, i) => { ((c as THREE.Mesh).material as THREE.MeshStandardMaterial).opacity = 0.78 * L.fluch; c.position.y = 3.6 + (i % 2) * 0.35 + Math.sin(t * 0.7 + i) * 0.12; });
    this.redLight.intensity = L.fluch * (3 + Math.sin(t * 11) * 1.2 + Math.sin(t * 5.3) * 0.8);
  }
}
