# Graphics: World & Light

“World” area: ground, water, sky, light, post-processing, camera and the global graphics quality. Client code and textures only. Server, protocol and save are unchanged.

## Graphics quality (`client/three/quality.ts`)
- `export type Quality = "niedrig" | "mittel" | "hoch"` and `export let quality` (the ids stay German as stored values; they mean low / medium / high). The value comes from `localStorage["thecity.grafik"]`. Without a stored value it is chosen automatically: software renderers and mobile GPUs get “low”, NVIDIA/AMD/Apple M2+ get “high” (“medium” at devicePixelRatio > 2), everything else “medium”.
- `Q(niedrig, mittel, hoch)` picks a value per level. `setQuality(q)` saves and reloads the page.
- URL parameter `?q=niedrig|mittel|hoch` overrides the level for tests without saving it.
- The top bar has a selector “Graphics: low/medium/high” (`mountQualitySelector`, placed before “Overview”).

| | low | medium | high |
|---|---|---|---|
| Pixel ratio max. | 1 | 1.5 | 2 |
| Anti-aliasing | FXAA | MSAA 4× | MSAA 4× |
| Ambient occlusion (GTAO) | off | half resolution, 8 samples | full resolution, 16 samples |
| Bloom | off | on | on |
| Shadow map | 1024, PCF | 2048, PCF | 4096, PCF |
| Shadow range (× camera distance) | 0.9 | 1.25 | 2.4 |
| Redraw shadow map when the camera is still | every 3rd frame | every 2nd frame | every frame |
| Ground splatting | 1 sample, no normals | stochastic, with normals | like medium, albedo at 1024² |
| Grass tufts | off | spacing 0.15, radius 11 | spacing 0.11, radius 15 |
| Water: cloud reflection, glitter | off | on | on |
| Snowflakes | 1500 | 3000 | 5000 |

## What has changed
**Ground (`terrain3d.ts`, `texlib.ts`)**
- On loading, normal and height maps are computed from the FLUX albedos (`terrainArrays`: luminance, slight blur, Sobel, own bump strength per layer). The detail normals tilt the ground normal (weaker on grass). As a result cobblestones, plowed clods, pebbles and rock catch light and shadow.
- Against visible tile repetition, a second, rotated and shifted sample is blended in per layer via macro noise, weighted by height. In addition there are large-scale color variations (richer or drier patches).
- Layer transitions are blended by height (stones and clods prevail first).
- Steep slopes show rock triplanar, i.e. without distortion at edges.
- Riverbank: pebble and sand band at the waterline. Right at the water the ground is wet, darker and glossier. For this there is the new vertex attribute `aShore` (height above the water, distance to the water).
- Paths: soft, trodden edges, plus grass tufts growing into the edges of paths and squares, and a drier fringe.
- Fields: The ground beneath the crops now follows the field state from `EconomyView.fields`, via `TerrainData.setFields`, which `World3D.setFields` calls next to `props.setFields`. States: fallow/resting grassy, plowed dark and moist, sown with a green hint, green/tall with rows, ripe golden, vegetables dark green, rotting gray-brown, stubble. The coloring of the ears by the economy agent (`props.ts`) remains unchanged. Without field states the season still applies (`uWheat`).
- New or replaced FLUX textures: `field_soil` (previously wood-like stripes, now plowed clods), `field_stubble` (new layer), `rock` (natural rock instead of a slab pattern) and `riverbed` (pebbles with silt). Generated with `tools/gen-welt.py`, which reuses the pipeline from `gen-textures.py`; `--stage DIR` writes to a separate folder for review. The old files are in `scratchpad/welt/texorig/`.

**Grass (`grass.ts`, new)**: GPU grass tufts with one draw call and no CPU work per frame. A grid of instances follows the camera. Each instance decides in the vertex shader whether it grows: by ground type, paths, square, buildings (mask), bank, slope, unexplored land, snow and tuft noise. The grass sways in gusts, has seasonal colors (`uVegTint`), gets Lambert light with shadows, fog and cloud shadows and fades out when zooming out (camera distance 20–30). The pond from `village-detail` is left out.

**Water (`water.ts`)**: Waves flow downstream (flow direction from the gradient of the water surface, flow-map technique with two phases). The color depends on depth: clear shallow zone above the riverbed, deep blue-green in the middle. In addition there are Fresnel reflection of sky gradient and drifting clouds without an additional render pass, sun reflections, glitter at the sun angle, cloud shadows, animated shore foam in bands and moonlight. The ice in winter is retained.

**Sky & atmosphere (`sky.ts`)**
- New light keyframes: sunset glow, golden hour (sun lower and warmer, long shadows), blue hour (lavender horizon), brighter, bluish moonlight. The night is atmospheric but stays legible.
- **Cloud shadows** on everything: A function is hooked globally into `ShaderChunk.lights_fragment_begin` and dampens the direct sunlight. The uniform `weltCloud` is a shared object in `ShaderLib.standard/physical/lambert/phong/toon`, shared by reference. As a result the shadows travel across ground, houses and trees, and no code in other files is needed for it. Custom ShaderMaterials are not affected because the uniform is 0 there and thus has no effect.
- Background: gradient with sun or moon glow, painted cloud veils, twinkling stars and moon.
- Shadows: The shadow camera is fitted tightly around the visible ground (light-space hull of the view frustum, snapped to texels, range limited per level). PCF instead of VSM, because VSM also draws all shadow *receivers* into the shadow map. This saves about 180 draw calls and 0.35 M triangles per frame in the overview.
- Weather: A storm (God event) brings rain, in winter snow. In addition it snows gently on some winter days (cosmetic, deterministic by day; the protocol knows no weather except `storm`). When overcast, sun and fog are dampened.

**Post-processing (`post.ts`)**: GTAO (depth from the MSAA render target, no additional scene pass), applied in the finish pass. Bright, self-illuminated pixels (windows, fire) stay unoccluded. Further points:
- Color correction: slight S-curve, coolly lifted shadows, warm highlights. The golden hour becomes warmer.
- Bloom: stronger at night.
- Tilt-shift: more restrained, mainly at the top edge.
- Vignette: slightly stronger at night.
- Anti-aliasing: FXAA at “low”.
- Exposure: slightly raised at golden hour and dusk.

**Camera (`camera.ts`)**: Dragging has inertia: After release the map keeps gliding and brakes gently. If the mouse is held still before release, nothing glides. Also applies to pushing with the keyboard. Jumps (minimap, follow) stop the gliding. Zoom and rotation were already damped. There is no automatic camera movement.

## Hook lines in foreign files
- `client/ui3d.ts`: import `mountQualitySelector` and a call in `initUI` (both marked with `// [World]`).

All other changes are in own files: `scene.ts`, `post.ts`, `sky.ts`, `water.ts`, `terrain3d.ts`, `texlib.ts`, `camera.ts`, `quality.ts`, `grass.ts`, `tools/gen-welt.py`, textures.

## Measurements
Measured with headless Chromium on the real GPU (GB10 via ANGLE/Vulkan), 1400×900, DPR 1. “ms” is the mean time for a complete render incl. post-processing with GPU sync. Draw calls and triangles refer to one frame incl. shadow pass.

Before (old state, VSM, without AO/grass; in the meantime other agents have also changed houses, trees and residents, so only conditionally comparable):

| View | Calls | Triangles | ms |
|---|---|---|---|
| Overview noon summer | 1586 | 2.13 M | 19.5 |
| Close to square | 541 | 2.75 M | 8.1 |
| Riverbank | 465 | 2.58 M | 12.4 |
| Golden hour | 1161 | 3.28 M | 11.1 |
| Night | 1013 | 3.84 M | 10.6 |
| Winter | 1254 | 2.37 M | 14.5 |

After (see table below and the screenshots `after_<level>_<view>.png`). The triangle counts come mostly from foreign models: props/trees ≈ 0.9–1.6 M, house chunks ≈ 0.95 M, shadow pass ≈ 1.2 M. My parts: ground 0.22 M, grass ≈ 0.06 M (medium) or ≈ 0.1–0.37 M (high), water < 0.05 M.

| View | low calls / triangles / ms | medium | high |
|---|---|---|---|
| Overview noon summer (dist. 60) | 517 / 0.91 M / 5.2 | 967 / 1.73 M / 8.0 | 980 / 2.08 M / 10.4 |
| Close to square (dist. 11) | 290 / 1.09 M / 4.5 | 439 / 2.44 M / 5.6 | 471 / 3.05 M / 7.4 |
| Riverbank | 202 / 0.71 M / 5.1 | 486 / 2.21 M / 5.3 | 546 / 3.47 M / 7.7 |
| Golden hour | 262 / 0.80 M / 4.8 | 336 / 1.17 M / 7.5 | 932 / 3.67 M / 8.4 |
| Night | 217 / 0.68 M / 7.1 | 661 / 2.63 M / 7.1 | 730 / 3.63 M / 9.2 |
| Winter | 245 / 0.57 M / 3.8 | 577 / 1.34 M / 5.8 | 693 / 2.71 M / 7.8 |
| River in winter (ice) | – | 455 / 1.93 M / 5.7 | 484 / 2.52 M / 7.3 |

All levels ran at 60 fps (vsync-limited). Because the shadow map is not redrawn every frame when the camera is still on “medium” and “low”, individual values show a frame without a shadow pass (e.g. the golden hour on “medium”). When the camera moves, the shadow pass is added in every frame, in the overview on “medium” ≈ +390 calls / +1.2 M triangles.

Note: On “medium” the overview is on target at ≈ 1 000 calls (≤ 1 500). The triangles exceed 1.5 M in close-up views, because of the detail levels of the props/trees and the house chunks (another area). The biggest lever there would be for small props to cast no shadows and for instances to be selected more coarsely by distance.

## Screenshots
`/tmp/claude-1001/s/436387090875/scratchpad/welt/shots/`: `before_*.png` (initial state), `after_niedrig_*.png`, `after_mittel_*.png`, `after_hoch_*.png`. Views: overview, plaza, river, golden, night, winter, ice (frozen river).
Tools: `scratchpad/welt/tools/shots.ts` (views + measurement), `perf.ts` (breakdown by group), `inertia.ts` (test of camera inertia).

## Known gaps / ideas
- The cloud shadows hang on the three.js shader chunk. An update of three may change the replacement anchor `getDirectionalLightInfo( directionalLight, directLight );`. Then the cloud shadows silently disappear, but no error occurs.
- Grass does not grow under crops or on fallow fields. New buildings only get a cut-out in the grass mask after a new `init`.
- No real height fog. The aerial perspective comes from the linear fog relative to the zoom.
- PCF shadows use rotated noise and are slightly grainy; GTAO/MSAA smooth that out for the most part.
- The rock areas on flat ground (rock tiles) still look somewhat slab-like from the overview.
