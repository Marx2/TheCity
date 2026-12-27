// [UI] Villager portraits for the HUD: renders the person's real 3D model (head & shoulders) once into a small
// offscreen render target of the main renderer and caches the result as a data URL. Falls back to null (the UI then
// draws an SVG face from the look colours) when no renderer is registered or WebGL fails.
import * as THREE from "three";
import type { AgentInfo, Season } from "../../shared/protocol.ts";
import { createPerson } from "./people.ts";

let R: THREE.WebGLRenderer | null = null;
/** main3d registers the scene renderer once */
export function setPortraitRenderer(r: THREE.WebGLRenderer) { R = r; }

const SIZE = 128;
const cache = new Map<string, string>();
let scene: THREE.Scene | null = null;
let cam: THREE.PerspectiveCamera | null = null;
let rt: THREE.WebGLRenderTarget | null = null;
let failed = false;

function setup() {
  scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xfff4e0, 0x6a5a48, 1.6));
  const key = new THREE.DirectionalLight(0xfff0d8, 2.6); key.position.set(0.6, 1.2, 1.4); scene.add(key);
  const rim = new THREE.DirectionalLight(0xb8d0ff, 0.9); rim.position.set(-1, 0.6, -0.8); scene.add(rim);
  cam = new THREE.PerspectiveCamera(20, 1, 0.05, 10);
  rt = new THREE.WebGLRenderTarget(SIZE, SIZE, { samples: 4 });
}

const toSrgb = (v: number) => {
  const x = v / 255;
  const t = x / (1 + x * 0.12); // a touch of highlight compression
  return Math.round(255 * (t <= 0.0031308 ? t * 12.92 : 1.055 * Math.pow(t, 1 / 2.4) - 0.055));
};

/** data-URL portrait of this villager (cached per look / age decade / season), or null */
export function portrait(info: AgentInfo, season: Season, year: number): string | null {
  if (!R || failed) return null;
  const key = `${info.id}|${JSON.stringify(info.look)}|${info.job}|${Math.floor((year - info.birthYear) / 8)}|${season}`;
  const hit = cache.get(key);
  if (hit) return hit;
  try {
    if (!scene) setup();
    const model = createPerson(info, { tex: () => null, heightAt: () => 0, season });
    model.root.visible = true;
    model.root.traverse((o) => { o.castShadow = false; });
    model.root.rotation.y = -0.32; // a slight three-quarter view
    scene!.add(model.root);
    model.root.updateMatrixWorld(true);
    const hh = model.headHeight;
    const face = hh - 0.075;
    cam!.position.set(0.12, face + 0.035, 0.74);
    cam!.lookAt(0, face - 0.005, 0);
    const prevRT = R.getRenderTarget(), prevAuto = R.autoClear, prevShadow = R.shadowMap.autoUpdate;
    const prevCol = R.getClearColor(new THREE.Color()), prevA = R.getClearAlpha();
    R.shadowMap.autoUpdate = false;
    R.setRenderTarget(rt); R.setClearColor(0x000000, 0); R.autoClear = true;
    R.clear();
    R.render(scene!, cam!);
    const px = new Uint8Array(SIZE * SIZE * 4);
    R.readRenderTargetPixels(rt!, 0, 0, SIZE, SIZE, px);
    R.setRenderTarget(prevRT); R.setClearColor(prevCol, prevA); R.autoClear = prevAuto; R.shadowMap.autoUpdate = prevShadow;
    scene!.remove(model.root);
    model.dispose();
    let filled = 0;
    for (let i = 3; i < px.length; i += 4) if (px[i]! > 128) filled++;
    if (filled < SIZE * SIZE * 0.06) return null; // nothing (or almost nothing) rendered: the UI keeps its SVG face
    const c = document.createElement("canvas"); c.width = c.height = SIZE;
    const g = c.getContext("2d")!;
    const img = g.createImageData(SIZE, SIZE);
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
      const s = ((SIZE - 1 - y) * SIZE + x) * 4, d = (y * SIZE + x) * 4, a = px[s + 3]!;
      if (!a) continue;
      const k = 255 / a; // un-premultiply the MSAA edge (cleared to black)
      img.data[d] = toSrgb(Math.min(255, px[s]! * k)); img.data[d + 1] = toSrgb(Math.min(255, px[s + 1]! * k)); img.data[d + 2] = toSrgb(Math.min(255, px[s + 2]! * k));
      img.data[d + 3] = a;
    }
    g.putImageData(img, 0, 0);
    const url = c.toDataURL("image/png");
    if (cache.size > 200) cache.delete(cache.keys().next().value!);
    cache.set(key, url);
    return url;
  } catch (e) {
    console.warn("portrait rendering failed", e);
    failed = true;
    return null;
  }
}
