// DOM overlays projected from 3D: speech bubbles, emotion badges, name tags, death markers.
// Crisp text and vector icons at any zoom; pooled elements, positions updated per frame.
import * as THREE from "three";
import type { Emotion } from "../../shared/protocol.ts";
import { T } from "../text/three.ts";

export const EMO_COLOR: Record<Emotion, string> = {
  calm: "#9fb7c9", joy: "#f6c945", sadness: "#6f9fd8", anger: "#e2574c", fear: "#a487d6",
  curious: "#4fc3b4", love: "#ef7fae", grief: "#7d7f99", shame: "#e8957a",
};

// Small vector faces (24×24), drawn on a coloured disc.
const FACE: Record<Emotion, string> = {
  calm: `<circle cx="9" cy="10.5" r="1.3"/><circle cx="15" cy="10.5" r="1.3"/><path d="M8.5 15.5h7" stroke-width="1.6" fill="none"/>`,
  joy: `<path d="M7.5 10.5q1.5-2 3 0M13.5 10.5q1.5-2 3 0" stroke-width="1.5" fill="none"/><path d="M7.5 14q4.5 5 9 0z"/>`,
  sadness: `<circle cx="9" cy="10.5" r="1.3"/><circle cx="15" cy="10.5" r="1.3"/><path d="M8.5 17q3.5-3.5 7 0" stroke-width="1.6" fill="none"/><path d="M16.8 12.5q1 1.6 0 2.4q-1-.8 0-2.4z" fill="#d8ecff" stroke="none"/>`,
  anger: `<path d="M7 8.5l4 1.6M17 8.5l-4 1.6" stroke-width="1.6" fill="none"/><circle cx="9.3" cy="11.5" r="1.2"/><circle cx="14.7" cy="11.5" r="1.2"/><path d="M8.5 17q3.5-2.6 7 0" stroke-width="1.6" fill="none"/>`,
  fear: `<circle cx="9" cy="10.5" r="1.9" fill="#fff"/><circle cx="15" cy="10.5" r="1.9" fill="#fff"/><circle cx="9" cy="10.7" r=".9"/><circle cx="15" cy="10.7" r=".9"/><ellipse cx="12" cy="16.3" rx="1.8" ry="2.2"/>`,
  curious: `<path d="M9.6 9.2a2.6 2.6 0 1 1 3.4 2.5c-.8.3-1 .8-1 1.6" stroke-width="1.8" fill="none" stroke-linecap="round"/><circle cx="12" cy="16.6" r="1.2"/>`,
  love: `<path d="M12 18s-5.5-3.4-5.5-7a3 3 0 0 1 5.5-1.6A3 3 0 0 1 17.5 11c0 3.6-5.5 7-5.5 7z" fill="#fff" stroke="none"/>`,
  grief: `<path d="M7.5 10.5q1.5 1.2 3 0M13.5 10.5q1.5 1.2 3 0" stroke-width="1.4" fill="none"/><path d="M8.5 16.5q3.5-2.4 7 0" stroke-width="1.5" fill="none"/><path d="M8.6 12.2q1 1.8 0 2.8q-1-1 0-2.8zM15.4 12.2q1 1.8 0 2.8q-1-1 0-2.8z" fill="#d8ecff" stroke="none"/>`,
  shame: `<path d="M7.5 11q1.5 1 3 0M13.5 11q1.5 1 3 0" stroke-width="1.4" fill="none"/><ellipse cx="7.6" cy="13.6" rx="1.6" ry="1" fill="#ffb3a0" stroke="none"/><ellipse cx="16.4" cy="13.6" rx="1.6" ry="1" fill="#ffb3a0" stroke="none"/><path d="M10 16.5h4" stroke-width="1.5" fill="none"/>`,
};

export function emoIcon(e: Emotion): string {
  // [UI] coin-like token: dark rim, coloured face, soft top highlight
  return `<svg viewBox="0 0 24 24" width="22" height="22"><circle cx="12" cy="12" r="11.2" fill="#2a1c12"/><circle cx="12" cy="12" r="10" fill="${EMO_COLOR[e]}"/>` +
    `<ellipse cx="12" cy="7.6" rx="6.8" ry="4" fill="#fff" opacity=".28"/><circle cx="12" cy="12" r="10" fill="none" stroke="rgba(255,255,255,.35)" stroke-width=".8"/>` +
    `<g fill="#33241a" stroke="#33241a" stroke-linecap="round">${FACE[e]}</g></svg>`;
}

/** [UI] optional resolver for the building hover label (icon svg + kind name), set by the HUD */
let bLabel: (id: string) => { icon: string; kind: string } | null = () => null;
export function setBuildingLabel(fn: typeof bLabel) { bLabel = fn; }

interface Item {
  root: HTMLDivElement;
  emo: HTMLDivElement;
  bubble: HTMLDivElement;
  name: HTMLDivElement;
  emoKey: string;
  sayKey: string;
  nameKey: string;
  x: number; y: number; vis: boolean;
  s: number;          // [UI] distance scale
  fade: number;       // [UI] timer id of a fading-out bubble (0 = none)
  t0: number;         // [DEBUG] performance.now() when the current bubble appeared (0 = none)
  off: number;        // [UI] bubble lifted by this many px to clear a neighbour
  txt: string;        // [DEBUG] text of the current bubble
}

/** [DEBUG] bubble lifetimes: every finished bubble is pushed to window.__bubbleLog; short ones (< 6 s) are also console.warn'ed. Set window.__bubbleDebug = false to silence. */
interface BubbleRec { id: string; ms: number; why: string; text: string; zoomCap: number }
const bubbleLog: BubbleRec[] = [];
(window as unknown as { __bubbleLog: BubbleRec[] }).__bubbleLog = bubbleLog;

export interface OverlayInput {
  id: string;
  pos: THREE.Vector3;       // head position (world)
  name: string;
  showName: boolean;
  emotion: Emotion | null;  // null = no badge
  say: string | null;
  sayTo: string | null;
  priority: number;         // higher = more important (selected, hover)
  dim?: boolean;
}

const v = new THREE.Vector3();
const escHtml = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export interface BuildingBadgeInput {
  id: string;
  pos: THREE.Vector3;      // top of building (world)
  count: number;
  emos: Emotion[];         // shown emotions, most intense first
  selected: boolean;
}

interface BB { el: HTMLDivElement; key: string; vis: boolean; x: number; y: number; s: number }

export class Overlay {
  private items = new Map<string, Item>();
  private bbs = new Map<string, BB>();
  private bname: HTMLDivElement | null = null;
  onBuildingClick: (id: string) => void = () => {};
  private markers: { el: HTMLDivElement; pos: THREE.Vector3; t0: number }[] = [];
  constructor(private host: HTMLElement) {}

  private make(id: string): Item {
    const root = document.createElement("div");
    root.className = "ov";
    const bubble = document.createElement("div"); bubble.className = "ov-bubble";
    const emo = document.createElement("div"); emo.className = "ov-emo";
    const name = document.createElement("div"); name.className = "ov-name";
    bubble.style.display = emo.style.display = name.style.display = "none";
    root.append(bubble, emo, name);
    this.host.appendChild(root);
    const it: Item = { root, emo, bubble, name, emoKey: "", sayKey: "", nameKey: "", x: -1, y: -1, vis: false, s: 1, fade: 0, t0: 0, off: 0, txt: "" };
    this.items.set(id, it);
    return it;
  }

  private maxB = 0;
  private why = new Map<string, string>();
  private endBubble(id: string, it: Item, why: string) {
    if (!it.t0) return;
    const ms = Math.round(performance.now() - it.t0);
    const rec = { id, ms, why, text: it.txt.slice(0, 40), zoomCap: this.maxB };
    bubbleLog.push(rec); if (bubbleLog.length > 500) bubbleLog.shift();
    if (ms < 6000 && (window as unknown as { __bubbleDebug?: boolean }).__bubbleDebug !== false) console.warn("[bubble] short", rec);
    it.t0 = 0;
  }

  remove(id: string) {
    const it = this.items.get(id);
    if (it) { it.root.remove(); this.items.delete(id); }
  }

  /** Called every frame with the candidate list (already filtered for visibility/inside). */
  update(list: OverlayInput[], cam: THREE.Camera, w: number, h: number, maxBubbles: number, maxBadges: number, now: number) {
    // project + choose
    this.maxB = maxBubbles; this.why.clear();
    const proj: { inp: OverlayInput; x: number; y: number; d: number; s: number }[] = [];
    for (const inp of list) {
      const cd = cam.position.distanceTo(inp.pos); // [UI] labels shrink a little with distance
      v.copy(inp.pos).project(cam);
      if (v.z > 1 || v.x < -1.1 || v.x > 1.1 || v.y < -1.1 || v.y > 1.1) { this.why.set(inp.id, "offscreen"); continue; }
      const x = (v.x * 0.5 + 0.5) * w, y = (-v.y * 0.5 + 0.5) * h;
      const d = Math.hypot(x - w / 2, y - h / 2) / Math.max(w, h) - inp.priority;
      const s = inp.priority > 0 ? 1 : Math.max(0.74, Math.min(1.06, 16 / Math.max(1, cd)));
      proj.push({ inp, x, y, d, s: Math.round(s * 20) / 20 });
    }
    const shown = (p: typeof proj[number]) => { const k = this.items.get(p.inp.id)?.sayKey; return k && k !== "\u0000" ? 1 : 0; };
    proj.sort((a, b) => shown(b) - shown(a) || a.d - b.d); // bubbles already on screen keep their place, they are not cut short by a newer neighbour
    const active = new Set<string>();
    let nb = 0, ne = 0;
    // simple bubble de-overlap: keep placed rects
    const rects: [number, number, number, number][] = [];
    const emoPts: number[] = []; // [UI] declutter: no two emotion tokens closer than ~20 px
    for (const p of proj) {
      const { inp } = p;
      const wantBubble = !!inp.say && (nb < maxBubbles || inp.priority > 0);
      let wantEmo = !!inp.emotion && (ne < maxBadges || inp.priority > 0);
      if (wantEmo && inp.priority <= 0) {
        for (let k = 0; k < emoPts.length; k += 2) if (Math.abs(emoPts[k]! - p.x) < 20 && Math.abs(emoPts[k + 1]! - p.y) < 20) { wantEmo = false; break; }
      }
      const wantName = inp.showName;
      if (!wantBubble) this.why.set(inp.id, !inp.say ? (inp.dim ? "inside" : "say-null") : "cap");
      if (!wantBubble && !wantEmo && !wantName) continue;
      let it = this.items.get(inp.id);
      if (!it) it = this.make(inp.id);
      active.add(inp.id);
      // contents
      let sk = "", bOff = 0;
      if (wantBubble) {
        // avoid overlapping bubbles: skip if colliding with a placed one (unless important)
        const bw = Math.min(230, 26 + inp.say!.length * 6.6) * p.s, bh = (15 + Math.ceil((inp.say!.length * 6.6) / 204) * 19) * p.s;
        const r: [number, number, number, number] = [p.x - bw / 2, p.y - 12 * p.s - bh, p.x + bw / 2, p.y - 10 * p.s];
        // overlap: lift the bubble above whatever it collides with (priority bubbles stay put)
        let off = 0;
        if (inp.priority <= 0) {
          for (let tries = 0; tries < 6; tries++) {
            const q = rects.find((q) => r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1]);
            if (!q) break;
            const d = r[3] - q[1] + 4;
            r[1] -= d; r[3] -= d; off += d;
          }
        }
        const hit = rects.some((q) => r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1]) || off > 160;
        if (!hit || inp.priority > 0) { rects.push(r); sk = (inp.emotion ?? "") + "|" + inp.say!; nb++; bOff = Math.round(off / p.s); }
        else this.why.set(inp.id, "collide");
      }
      if (bOff !== it.off) { it.off = bOff; it.bubble.style.bottom = bOff ? `${12 + bOff}px` : ""; }
      if (sk !== it.sayKey) {
        const had = it.sayKey !== "" && it.sayKey !== "\u0000";
        const newTxt = sk.slice(sk.indexOf("|") + 1);
        if (it.t0 && !(sk && newTxt === it.txt)) this.endBubble(inp.id, it, sk ? "replaced" : this.why.get(inp.id) ?? "say-null");
        it.sayKey = sk;
        if (sk && !it.t0) { it.t0 = performance.now(); it.txt = newTxt; }
        if (it.fade) { clearTimeout(it.fade); it.fade = 0; }
        it.bubble.classList.remove("out");
        if (sk) {
          const bar = sk.indexOf("|");
          const emo = sk.slice(0, bar) as Emotion | "";
          it.bubble.innerHTML = `<span class="ov-txt">${emo ? `<span class="ov-bemo">${emoIcon(emo)}</span>` : ""}${escHtml(sk.slice(bar + 1))}</span>`;
          it.bubble.style.display = "";
          it.bubble.classList.remove("pop"); void it.bubble.offsetWidth; it.bubble.classList.add("pop");
        } else if (had && it.bubble.style.display !== "none") { // [UI] fade out instead of vanishing
          it.bubble.classList.add("out");
          const b = it.bubble;
          it.fade = window.setTimeout(() => { b.style.display = "none"; b.classList.remove("out"); it.fade = 0; }, 320);
        } else it.bubble.style.display = "none";
      }
      const ek = wantEmo && !sk ? inp.emotion! : "";
      if (ek !== it.emoKey) { it.emoKey = ek; it.emo.innerHTML = ek ? emoIcon(inp.emotion!) : ""; it.emo.style.display = ek ? "" : "none"; }
      if (wantEmo) { ne++; if (ek) emoPts.push(p.x, p.y); }
      const nk = wantName ? inp.name : "";
      if (nk !== it.nameKey) { it.nameKey = nk; it.name.textContent = nk; it.name.style.display = nk ? "" : "none"; }
      it.root.classList.toggle("dim", !!inp.dim);
      it.root.classList.toggle("has-bubble", !!sk);
      if (Math.abs(p.x - it.x) > 0.3 || Math.abs(p.y - it.y) > 0.3 || it.s !== p.s) {
        it.x = p.x; it.y = p.y; it.s = p.s;
        it.root.style.transform = `translate3d(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px,0)${p.s !== 1 ? ` scale(${p.s})` : ""}`;
      }
      if (!it.vis) { it.vis = true; it.root.style.display = ""; }
    }
    for (const [id, it] of this.items) {
      if (!active.has(id) && it.vis) {
        it.vis = false; it.root.style.display = "none";
        this.endBubble(id, it, this.why.get(id) ?? "not-in-list(inside/unseen)");
        it.sayKey = "\u0000"; // force refresh next time
      }
    }
    // death markers
    this.markers = this.markers.filter((m) => {
      const age = (now - m.t0) / 1000;
      if (age > 6) { m.el.remove(); return false; }
      v.copy(m.pos).project(cam);
      const x = (v.x * 0.5 + 0.5) * w, y = (-v.y * 0.5 + 0.5) * h - age * 8;
      m.el.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`;
      m.el.style.opacity = String(Math.min(1, 6 - age) * Math.min(1, age * 3));
      return true;
    });
  }

  /** badges above buildings with people inside; plus the hover name tag of a building */
  updateBuildings(list: BuildingBadgeInput[], hover: { id: string; pos: THREE.Vector3; name: string } | null, cam: THREE.Camera, w: number, h: number, dist: number) {
    const show = dist < 70;
    const scale = dist < 32 ? 1.1 : dist < 48 ? 0.95 : 0.8;
    const active = new Set<string>();
    if (show) for (const b of list) {
      v.copy(b.pos).project(cam);
      if (v.z > 1 || v.x < -1.05 || v.x > 1.05 || v.y < -1.05 || v.y > 1.1) continue;
      const x = (v.x * 0.5 + 0.5) * w, y = (-v.y * 0.5 + 0.5) * h;
      let bb = this.bbs.get(b.id);
      if (!bb) {
        const el = document.createElement("div");
        el.className = "ov-bb";
        el.title = T.whoIsInside;
        const id = b.id;
        el.addEventListener("pointerdown", (e) => { e.stopPropagation(); this.onBuildingClick(id); });
        this.host.appendChild(el);
        bb = { el, key: "", vis: true, x: -1, y: -1, s: 0 };
        this.bbs.set(b.id, bb);
      }
      active.add(b.id);
      const faces = b.emos.slice(0, 4);
      const key = `${b.count}|${faces.join(",")}|${b.selected ? 1 : 0}`;
      if (key !== bb.key) {
        bb.key = key;
        bb.el.innerHTML = `<span class="n">${b.count}</span>${faces.map((e) => emoIcon(e)).join("")}${b.count > 4 ? `<span class="more">+${b.count - 4}</span>` : ""}`;
        bb.el.classList.toggle("sel", b.selected);
      }
      if (!bb.vis) { bb.vis = true; bb.el.style.display = ""; }
      if (Math.abs(x - bb.x) > 0.3 || Math.abs(y - bb.y) > 0.3 || bb.s !== scale) {
        bb.x = x; bb.y = y; bb.s = scale;
        bb.el.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) scale(${scale})`;
      }
    }
    for (const [id, bb] of this.bbs) if (!active.has(id) && bb.vis) { bb.vis = false; bb.el.style.display = "none"; }
    // hover name
    if (hover) {
      if (!this.bname) { this.bname = document.createElement("div"); this.bname.className = "ov-bname"; this.host.appendChild(this.bname); }
      v.copy(hover.pos).project(cam);
      const x = (v.x * 0.5 + 0.5) * w, y = (-v.y * 0.5 + 0.5) * h;
      if (this.bname.dataset.id !== hover.id || this.bname.dataset.name !== hover.name) { // [UI] icon + name + kind
        this.bname.dataset.id = hover.id; this.bname.dataset.name = hover.name;
        const lab = bLabel(hover.id);
        this.bname.innerHTML = (lab ? lab.icon : "") + `<span>${escHtml(hover.name)}</span>` + (lab && lab.kind !== hover.name ? `<small>${escHtml(lab.kind)}</small>` : "");
      }
      this.bname.style.display = "";
      const above = this.bbs.get(hover.id)?.vis ? 38 : 6;
      this.bname.style.transform = `translate3d(${x.toFixed(1)}px,${(y - above).toFixed(1)}px,0)`;
    } else if (this.bname) this.bname.style.display = "none";
  }

  marker(pos: THREE.Vector3, text: string, now: number) {
    const el = document.createElement("div");
    el.className = "ov-marker";
    el.textContent = text;
    this.host.appendChild(el);
    this.markers.push({ el, pos: pos.clone(), t0: now });
  }
}
