// Post-processing ([World], quality-scaled):
//   MSAA render (+ depth texture) → GTAO ambient occlusion (depth-only, no extra scene pass; mittel at half res)
//   → soft bloom (lit windows, fire, lanterns at night) → tone mapping/sRGB (OutputPass)
//   → "finish": AO multiply, tilt-shift blur at the top/bottom edges, colour grade (warm painterly look),
//     vignette, optional FXAA (niedrig has no MSAA).
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { GTAOPass } from "three/examples/jsm/postprocessing/GTAOPass.js";
import { FXAAPass } from "three/examples/jsm/postprocessing/FXAAPass.js";
import { quality } from "./quality.ts";

const FinishShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    tAO: { value: null as THREE.Texture | null },
    uAO: { value: 0 },          // AO strength (0 = off)
    uRes: { value: new THREE.Vector2(1, 1) },
    uBlur: { value: 1.0 },      // max blur radius in px (scaled by DPR)
    uFocus: { value: 0.5 },     // focus line (0 = bottom, 1 = top)
    uBand: { value: 0.2 },      // half-height of the sharp band
    uVignette: { value: 0.3 },
    uWarm: { value: 0.04 },
    uSat: { value: 1.08 },
    uContrast: { value: 1.06 },
    uShadowTint: { value: new THREE.Color(0.02, 0.025, 0.05) }, // lift + tint of the shadows
    uHiTint: { value: new THREE.Color(1.03, 1.0, 0.95) },       // highlight tint
    uNight: { value: 0 },
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform sampler2D tAO; uniform float uAO;
    uniform vec2 uRes; uniform float uBlur, uFocus, uBand, uVignette, uWarm, uSat, uContrast, uNight;
    uniform vec3 uShadowTint, uHiTint;
    varying vec2 vUv;
    const int TAPS = 12;
    vec2 disk[12] = vec2[](vec2(-0.326,-0.406), vec2(-0.840,-0.074), vec2(-0.696,0.457), vec2(-0.203,0.621),
      vec2(0.962,-0.195), vec2(0.473,-0.480), vec2(0.519,0.767), vec2(0.185,-0.893), vec2(0.507,0.064),
      vec2(0.896,0.412), vec2(-0.322,-0.933), vec2(-0.792,-0.598));
    void main(){
      float d = max(0.0, abs(vUv.y - uFocus) - uBand) / (1.0 - uBand);
      float r = uBlur * smoothstep(0.0, 1.0, d);
      vec4 c = texture2D(tDiffuse, vUv);
      if (r > 0.3) {
        vec4 acc = c; float n = 1.0;
        for (int i = 0; i < TAPS; i++) { acc += texture2D(tDiffuse, vUv + disk[i] * r / uRes); n += 1.0; }
        c = acc / n;
      }
      vec3 col = c.rgb;
      if (uAO > 0.0) {
        float ao = texture2D(tAO, vUv).r;
        // keep bright emissive pixels (windows, fire) unoccluded; tint occlusion slightly warm-brown
        float l0 = dot(col, vec3(0.299, 0.587, 0.114));
        float k = uAO * (1.0 - smoothstep(0.75, 1.0, l0));
        col *= mix(vec3(1.0), mix(vec3(0.62, 0.56, 0.6), vec3(1.0), ao), k);
      }
      float l = dot(col, vec3(0.299, 0.587, 0.114));
      // gentle S-curve around mid grey
      col = clamp((col - 0.5) * uContrast + 0.5, 0.0, 1.0);
      col = mix(vec3(l), col, uSat);
      // split toning: cool lifted shadows, warm highlights
      col += uShadowTint * (1.0 - smoothstep(0.0, 0.45, l));
      col *= mix(vec3(1.0), uHiTint, smoothstep(0.35, 0.9, l));
      col += vec3(uWarm, uWarm * 0.4, -uWarm * 0.5) * (1.0 - l);
      vec2 q = vUv - 0.5;
      col *= 1.0 - (uVignette + uNight * 0.12) * smoothstep(0.25, 0.85, dot(q, q) * 2.2);
      gl_FragColor = vec4(col, c.a);
    }`,
};

export class Post {
  readonly composer: EffectComposer;
  readonly bloom: UnrealBloomPass | null;
  readonly finish: ShaderPass;
  readonly gtao: GTAOPass | null;
  private fxaa: FXAAPass | null = null;
  private aoScale: number;
  enabled = true;

  constructor(private renderer: THREE.WebGLRenderer, scene: THREE.Scene, private camera: THREE.PerspectiveCamera, w: number, h: number) {
    const samples = quality === "niedrig" ? 0 : 4;
    const rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples });
    const useAO = quality !== "niedrig";
    if (useAO) {
      rt.depthTexture = new THREE.DepthTexture(w, h);
      rt.depthTexture.type = THREE.UnsignedIntType;
    }
    this.composer = new EffectComposer(renderer, rt);
    this.composer.addPass(new RenderPass(scene, camera));
    this.aoScale = quality === "hoch" ? 1 : 0.5;
    if (useAO) {
      const g = new GTAOPass(scene, camera, w, h, { depthTexture: rt.depthTexture! });
      g.output = GTAOPass.OUTPUT.Off;
      g.needsSwap = false;
      g.updateGtaoMaterial({ radius: 0.55, distanceExponent: 1.6, thickness: 1.2, scale: 1.15, samples: quality === "hoch" ? 16 : 8, distanceFallOff: 1.0 });
      g.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: quality === "hoch" ? 8 : 5, rings: 2, samples: quality === "hoch" ? 16 : 8 });
      const ss = g.setSize.bind(g);
      g.setSize = (W: number, H: number) => ss(Math.max(1, Math.round(W * this.aoScale)), Math.max(1, Math.round(H * this.aoScale)));
      this.composer.addPass(g);
      this.gtao = g;
    } else this.gtao = null;
    if (quality !== "niedrig") {
      this.bloom = new UnrealBloomPass(new THREE.Vector2(w, h), 0.25, 0.55, 0.92);
      this.composer.addPass(this.bloom);
    } else this.bloom = null;
    this.composer.addPass(new OutputPass());
    this.finish = new ShaderPass(FinishShader);
    this.finish.uniforms.tAO!.value = this.gtao ? this.gtao.pdRenderTarget.texture : null;
    this.composer.addPass(this.finish);
    if (quality === "niedrig") { this.fxaa = new FXAAPass(); this.composer.addPass(this.fxaa); }
    this.setSize(w, h);
  }

  setSize(w: number, h: number) {
    this.composer.setSize(w, h);
    const pr = this.renderer.getPixelRatio();
    (this.finish.uniforms.uRes!.value as THREE.Vector2).set(w * pr, h * pr);
  }

  /** zoom01: 0 = close, 1 = far; night 0..1; golden 0..1 (low warm sun) */
  tune(zoom01: number, night: number, golden = 0) {
    const pr = this.renderer.getPixelRatio();
    const u = this.finish.uniforms;
    // tilt-shift: tasteful — mostly at the very top edge, stronger when close
    u.uBlur!.value = (4.2 - zoom01 * 2.6) * pr;
    u.uFocus!.value = 0.47;
    u.uBand!.value = 0.27 + zoom01 * 0.1;
    u.uAO!.value = this.gtao ? (0.85 - zoom01 * 0.35) * (1 - night * 0.4) : 0;
    u.uSat!.value = 1.05 - night * 0.1 + golden * 0.05;
    u.uContrast!.value = 1.05 + golden * 0.03;
    u.uWarm!.value = 0.035 + golden * 0.035 - night * 0.03;
    u.uNight!.value = night;
    (u.uShadowTint!.value as THREE.Color).setRGB(0.012 + night * 0.004, 0.018 + night * 0.012, 0.04 + night * 0.035);
    (u.uHiTint!.value as THREE.Color).setRGB(1.03 + golden * 0.03, 1.0, 0.95 - golden * 0.04);
    if (this.gtao) {
      // AO radius in world units grows a little with zoom so overview still gets contact shading
      this.gtao.gtaoMaterial.uniforms.radius!.value = 0.45 + zoom01 * 1.6;
    }
    if (this.bloom) {
      this.bloom.strength = 0.14 + night * 0.6 + golden * 0.08;
      this.bloom.radius = 0.5 + night * 0.2;
      this.bloom.threshold = 0.92 - night * 0.3;
    }
  }

  render(scene: THREE.Scene, camera: THREE.Camera) {
    if (!this.enabled) { this.renderer.render(scene, camera); return; }
    if (this.gtao) {
      // the scene is rendered into the current read buffer: point AO at its depth
      const dt = this.composer.readBuffer.depthTexture;
      this.gtao.gtaoMaterial.uniforms.tDepth!.value = dt;
      this.gtao.pdMaterial.uniforms.tDepth!.value = dt;
    }
    this.composer.render();
  }
}
