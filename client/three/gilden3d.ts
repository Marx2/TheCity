// [Guilds] 3D effects of server/gilden.ts:
//   • Night watch: every watchman who is outdoors at night carries a real light – a warm point light plus a soft
//     glow halo that move with the lantern in the hand. A fixed pool of lights (no shader recompiles).
//   • Kollegium im Nebel: "irrlicht" – a pale blue will-o'-the-wisp circling the tower top after a successful
//     spell; "nebel" – a thick mist bank around the tower; "fehlschlag" – a short violet flash after a backfire.
// Also passes the night factor to the tower model (mist + top light are stronger at night).
import * as THREE from "three";
import type { Building, GildenView } from "../../shared/protocol.ts";
import type { AgentView } from "../state.ts";
import { setKollegNight } from "./models/kollegium.ts";

const POOL = 4;

export class GildenFx {
  private lights: THREE.PointLight[] = [];
  private halos: THREE.Sprite[] = [];
  private wisp: THREE.Mesh; private wispLight: THREE.PointLight;
  private bank: THREE.Mesh; private flash: THREE.PointLight;
  private g = new THREE.Group();

  constructor(private scene: THREE.Scene, private heightAt: (x: number, z: number) => number) {
    this.g.name = "gildenFx";
    const tex = haloTexture();
    for (let i = 0; i < POOL; i++) {
      const l = new THREE.PointLight(0xffb45a, 0, 7, 1.6);
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: 0xffc070, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
      s.scale.setScalar(0.55);
      this.lights.push(l); this.halos.push(s);
      this.g.add(l, s);
    }
    const add = (c: number) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
    this.wisp = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), add(0xb0d8ff));
    this.wispLight = new THREE.PointLight(0x9cc8ff, 0, 6, 1.5);
    this.bank = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xdfe8f2, transparent: true, opacity: 0, depthWrite: false }));
    this.flash = new THREE.PointLight(0xc070ff, 0, 8, 1.5);
    this.g.add(this.wisp, this.wispLight, this.bank, this.flash);
    this.g.traverse((o) => { o.userData.dramaFx = true; (o as THREE.Mesh).castShadow = false; });
    scene.add(this.g);
  }

  update(agents: Map<string, AgentView>, buildings: Building[], v: GildenView | undefined, night: number, t: number) {
    setKollegNight(night);
    // ---- lanterns of the night watch
    let n = 0;
    if (night > 0.3) {
      for (const a of agents.values()) {
        if (n >= POOL) break;
        if (a.info.job !== "watchman" || !a.seen || a.st.inside || a.st.activity === "sleeping") continue;
        const l = this.lights[n]!, s = this.halos[n]!;
        const fl = 0.85 + Math.sin(t * 11 + n * 2) * 0.08 + Math.sin(t * 23 + n) * 0.05;
        const y = this.heightAt(a.x, a.y) + 0.34;
        l.position.set(a.x + 0.08, y, a.y + 0.06);
        s.position.copy(l.position);
        l.intensity = 2.4 * night * fl;
        (s.material as THREE.SpriteMaterial).opacity = 0.75 * night * fl;
        n++;
      }
    }
    for (let i = n; i < POOL; i++) { this.lights[i]!.intensity = 0; (this.halos[i]!.material as THREE.SpriteMaterial).opacity = 0; }
    // ---- Kollegium effects
    const tw = buildings.find((b) => b.kind === "kollegium");
    const fx = v?.fx ?? [];
    const has = (k: string) => fx.some((f) => f.kind === k);
    if (tw) {
      const cx = tw.x + tw.w / 2, cz = tw.y + tw.h / 2, base = this.heightAt(cx, cz);
      const wOn = has("irrlicht") ? 1 : 0;
      const a = t * 0.7;
      this.wisp.position.set(cx + Math.cos(a) * 0.9, base + 3.4 + Math.sin(t * 1.7) * 0.25, cz + Math.sin(a) * 0.9);
      this.wispLight.position.copy(this.wisp.position);
      (this.wisp.material as THREE.MeshBasicMaterial).opacity = wOn * (0.75 + Math.sin(t * 5) * 0.2);
      this.wispLight.intensity = wOn * 1.8;
      const bOn = has("nebel") ? 1 : 0;
      this.bank.position.set(cx, base - 0.05, cz);
      this.bank.scale.set(2.6, 0.7 + Math.sin(t * 0.4) * 0.05, 2.6);
      const bm = this.bank.material as THREE.MeshBasicMaterial;
      bm.opacity += ((bOn ? 0.32 : 0) - bm.opacity) * 0.05;
      this.flash.position.set(cx, base + 2.2, cz);
      this.flash.intensity = has("fehlschlag") ? 2 + Math.max(0, Math.sin(t * 9)) * 3 : 0;
    } else { this.wispLight.intensity = 0; this.flash.intensity = 0; }
  }
}

function haloTexture(): THREE.Texture {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const x = c.getContext("2d")!;
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "rgba(255,240,200,1)"); g.addColorStop(0.25, "rgba(255,190,100,0.55)"); g.addColorStop(1, "rgba(255,160,60,0)");
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
