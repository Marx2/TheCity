# Graphics: Nature & Village Odds and Ends ([Nature])

Goal: Forest, river and village feel lush and lived-in – in a painted miniature diorama style.

## What has changed

### Trees (`client/three/props.ts`, completely new)
- **Species**: `tree_oak` → oak / beech / birch (deterministically by position), near water → willow;
  `tree_pine` → spruce / pine. In addition **fruit trees** (apple/pear/cherry) in gardens and small
  orchards near houses, farms, tavern and mill, and **willows** on the riverbank.
- **Crowns**: a few lumpy core volumes + many alpha-tested **leaf cards** with FLUX-painted
  leaf textures (almost grayscale, color comes per tree and season via the instance color).
  Spherical “volume” normals (no flipping on back faces) give the soft, painted crown.
  Core volumes are marked “solid” via `uv + 100` (shader sets alpha = 1) – no holes.
- **Mip chain with coverage preservation**: on loading, alpha is scaled per mip level so that the coverage
  stays the same – crowns do not thin out when zooming out.
- **Trunks & branches**: curved trunks with root flare, main branches to the crown lobes, side branches, twigs
  (winter silhouette). Own barks: birch (white), pine (reddish brown), otherwise the shared bark.
- **Seasons**: spring light green + fruit blossom white/pink, summer rich, autumn red/orange/yellow depending on species
  (some trees already bare), fruit in late summer/autumn, winter bare deciduous trees. Snow via shader on
  all upward-facing surfaces (branches, needles, stones, bushes) – `uSnow`.
- **Wind**: height-weighted sway per instance + slight leaf flutter (vertex shader).
- Spruce: cone core + whorls of drooping needle-twig cards; pine: tall red trunk, flat needle tufts on top.

### Nature on the ground (from the map, `natureExtras()` in props.ts, deterministic)
- Forest floor: ferns, mushroom clusters (summer/autumn), fallen mossy trunks with bracket fungi,
  mossy boulders; forest edge: dense shrub fringe.
- Banks: reeds and cattails (colored by season/bent over in winter), willows.
- Meadows: additional wildflower dabs, single stones; rocks: boulders, scree.
- Stones with moss on top, tree stumps with annual rings, roots, moss.

### Village odds and ends (`client/three/village-detail.ts`, extended)
- Houses: flower beds left/right of the door, flower pots, bench at the door, firewood stack on the
  side wall (with snow in winter), fenced back gardens (picket fence or wattle fence) with
  vegetable bed or beehives; fruit trees in them come from props.ts (`blocked` tiles are respected).
- Farms: parked hay wagon, beehives, chopping block, water trough at the pasture, wattle fence around the vegetable bed.
- Mill/woodcutter: cart with sacks or logs; chopping block at the woodcutter's.
- Fields: scarecrows (one per field area), dry-stone walls instead of picket fences at some field edges.
- Lanterns at tavern, church, school, mill, bakery, smithy (glow at night, like the street lanterns).

### Leisure & Drama
- `freizeit3d.ts`: skittle alley with plank edge, turned pins, ball rack, players' bench with jug;
  dance tree with wreath, flowers, fluttering ribbons, pennant chain, musicians' bench with drum/fiddle/barrel;
  children: hopscotch with chalk, marbles, hoop with stick, wooden horse, jump rope (animated).
  Static parts per group merged into one vertex-colored mesh.
- `drama3d.ts`: round wolves (capsules, neck ruff, snout, yellow eyes, wagging tail);
  fire with a hot core in orange tongues (additive) and a rising column of smoke.

## Performance & quality levels
- Everything instanced (props.ts: instanced per 24×24 chunk and species/variant), odds and ends in a few
  merged meshes per chunk/season layer (village-detail.ts).
- Near/far LOD per chunk: far away only core volumes (deciduous tree ~100–180 triangles) and a simple trunk;
  undergrowth, mushrooms, reeds, flowers, trunks only near. In distant chunks, bushes/boulders are thinned out.
- `quality` (quality.ts): **high** = full cards, undergrowth, 3 oak variants, near radius 30;
  **medium** = 60 % cards/undergrowth, near radius 18, no shadows for bushes/boulders/trunks/odds and ends;
  **low** = no leaf cards (core volumes only), no undergrowth, small stones/stumps faded out when far,
  fewer flowers.
- Small things (stones, stumps, flowers, ferns, mushrooms, reeds) cast no shadows; the odds-and-ends layer
  in village-detail only at “high”.
- Measurements: see below.

## New assets / tools
- `tools/gen-natur.py`: FLUX.2-klein via ComfyUI → `client/assets/tex/leaves_broad|leaves_needle|leaves_willow|leaves_birch.png`
  (512², RGBA, white key, almost grayscale, transparent areas filled with leaf color),
  `bark_birch.jpg`, `bark_pine.jpg` (seamless). Raw images in `data/tex-raw-natur/`. Entries in manifest.json.
- `tools/shot-natur.ts`: screenshot set + measurement (draw calls, triangles, own share of props-/detail-).

## Hooks in foreign files
- `client/three/scene.ts` (1 line, marked `// [Nature]`): `createProps(map.props, this.ctx, { map, buildings })`.

## Known gaps
- Leaf card shadows without wind offset (shadows do not move along).
- Leisure props only visible while a gathering is running (game paused → no screenshot of it).
- Felled trees: only the existing `stump` props of the map; no live conversion tree → stump.
- FPS values from headless Chromium on a shared GPU are only roughly comparable.

## Measurements (headless Chromium, shared GPU – FPS only rough; triangles = renderer.info incl. shadow pass)
Before (old props.ts, forest camera `cam=14,50,10,30`): 244 calls, 2.79 M triangles, 7.6 fps.
Spring view before: 623 calls / 3.25 M; after (high, similar view): 515 calls / 3.24 M.

| View | high | medium | low |
|---|---|---|---|
| Overview (`cam=28,26,30`) | 862 calls · 3.21 M · 11.7 fps | 646 · 0.95 M · 27 fps | 271 · 0.63 M · 12 fps |
| Forest (`cam=14,50,10`) | 387 · 2.57 M · 8.8 fps | 222 · 1.05 M · 13 fps | 239 · 0.63 M · 17 fps |
| Village (`cam=30,28,14`) | 539 · 3.04 M · 9.5 fps | 277 · 1.23 M · 16 fps | 203 · 0.56 M · 16 fps |

“medium” thus stays under the 1.5 M budget. Screenshots: `/tmp/claude-1001/s/436387090875/scratchpad/natur/shots/`
(`before_*` = before, `c1_*`/`c2_*`/`g*_*`/`h_mittel_*` = after).
