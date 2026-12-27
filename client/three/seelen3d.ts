// [Angel/Demon] subtle supernatural hints on the two disguised figures (server/seelen.ts):
//   Raffael (pilgrim)  – a faint ring of light above the head and a soft warm glow around him,
//   Bartimäus (peddler) – a few embers rising from his coat hem and a thin wisp of dark smoke.
// Both are only visible up close or at night (tasteful, not cartoonish). The scene core writes
// SEELEN_ENV once per frame; people.ts attaches the effect to the figure and calls its updater.
import * as THREE from "three";

/** written by scene.ts every frame: night 0..1 and camera distance (world units) */
export const SEELEN_ENV = { night: 0, dist: 40 };

let glowTex: THREE.Texture | null = null;
function glow(): THREE.Texture {
  if (glowTex) return glowTex;
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const x = c.getContext("2d")!;
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "rgba(255,244,214,1)"); g.addColorStop(0.35, "rgba(255,236,190,0.45)"); g.addColorStop(1, "rgba(255,230,180,0)");
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  glowTex = new THREE.CanvasTexture(c);
  glowTex.colorSpace = THREE.SRGBColorSpace;
  return glowTex;
}

/** how visible the hint is: close to the camera or at night */
function visibility() {
  const near = THREE.MathUtils.clamp((15 - SEELEN_ENV.dist) / 9, 0, 1);
  return Math.max(near, THREE.MathUtils.clamp((SEELEN_ENV.night - 0.25) / 0.6, 0, 1) * 0.9);
}

export type SeelenFx = { update(t: number, dt: number): void; dispose(): void };

/** attach the effect for a pilgrim / peddler; `head` = head pivot, `root` = person root */
export function attachSeelenFx(job: string, root: THREE.Object3D, head: THREE.Object3D, headTop: number): SeelenFx | null {
  if (job === "pilgrim") {
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xfff0c4, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.0045, 6, 32), ringMat);
    ring.rotation.x = Math.PI / 2; ring.position.y = headTop + 0.045; ring.renderOrder = 4;
    head.add(ring);
    const sm = new THREE.SpriteMaterial({ map: glow(), color: 0xffe9bc, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
    const halo = new THREE.Sprite(sm);
    halo.scale.set(0.75, 0.9, 1); halo.position.y = 0.26; halo.renderOrder = 4;
    root.add(halo);
    return {
      update(t) {
        const v = visibility();
        ring.visible = halo.visible = v > 0.02;
        if (!ring.visible) return;
        const pulse = 0.85 + 0.15 * Math.sin(t * 1.6);
        ringMat.opacity = 0.55 * v * pulse;
        sm.opacity = 0.13 * v * pulse;
        ring.rotation.z = t * 0.3;
      },
      dispose() { ring.removeFromParent(); halo.removeFromParent(); ring.geometry.dispose(); ringMat.dispose(); sm.dispose(); },
    };
  }
  if (job === "peddler") {
    const emberGeo = new THREE.SphereGeometry(0.0075, 6, 4);
    const embers: { m: THREE.Mesh; mat: THREE.MeshBasicMaterial; ph: number; a: number; r: number }[] = [];
    for (let i = 0; i < 7; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: i % 2 ? 0xff8a3a : 0xffc060, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
      const m = new THREE.Mesh(emberGeo, mat);
      m.renderOrder = 4;
      root.add(m);
      embers.push({ m, mat, ph: i / 7, a: i * 2.4, r: 0.06 + (i % 3) * 0.02 });
    }
    const smokeGeo = new THREE.SphereGeometry(0.05, 8, 6);
    const smoke: { m: THREE.Mesh; mat: THREE.MeshBasicMaterial; ph: number }[] = [];
    for (let i = 0; i < 3; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0x2e2830, transparent: true, opacity: 0, depthWrite: false });
      const m = new THREE.Mesh(smokeGeo, mat);
      root.add(m);
      smoke.push({ m, mat, ph: i / 3 });
    }
    return {
      update(t) {
        const v = visibility();
        const on = v > 0.02;
        for (const e of embers) {
          e.m.visible = on;
          if (!on) continue;
          const k = (t * 0.35 + e.ph) % 1;
          const a = e.a + t * 0.8;
          e.m.position.set(Math.cos(a) * e.r * (1 - k * 0.5), 0.02 + k * 0.32, Math.sin(a) * e.r * (1 - k * 0.5));
          e.mat.opacity = v * 0.9 * Math.sin(Math.PI * k) * (0.6 + 0.4 * Math.sin(t * 9 + e.a));
        }
        for (const s of smoke) {
          s.m.visible = on;
          if (!on) continue;
          const k = (t * 0.12 + s.ph) % 1;
          s.m.position.set(Math.sin(t * 0.4 + s.ph * 6) * 0.05, 0.03 + k * 0.4, -0.04 + Math.cos(t * 0.3 + s.ph * 5) * 0.04);
          s.m.scale.setScalar(0.6 + k * 1.4);
          s.mat.opacity = v * 0.16 * Math.sin(Math.PI * k);
        }
      },
      dispose() {
        for (const e of embers) { e.m.removeFromParent(); e.mat.dispose(); }
        for (const s of smoke) { s.m.removeFromParent(); s.mat.dispose(); }
        emberGeo.dispose(); smokeGeo.dispose();
      },
    };
  }
  return null;
}
