# Graphics: Buildings

Overhaul of all buildings (houses, public buildings, workshops, building sites): handmade look with real materials, more detail, fewer draw calls.

## What has changed

**Material system (`client/three/models/surface.ts`, `kit.ts`)**
- One shared material (“surface”) for all opaque building parts. Albedo and normal maps are in two texture arrays (one layer per surface: plaster, loam, beams, boards, brick roof, slate, thatch, shingles, rubble stone, sandstone, brick, foliage, snow, “flat” for color and metal). Layer, roughness, metalness and normal strength come per vertex (`aSurf`). A building thus consists of about 3–5 meshes (body, far details, glass, possibly glow, cloth, water), and all buildings share one shader program.
- Window glass with its own shader: by day a painted sky reflection (gradient, Fresnel, diagonal glints), at night warm light from inside. Each window switches on at its own darkness level, has its own hue and flickers slightly. On the church: stained-glass windows with colorful panes that glow at night.
- Far details (muntins, shutter slats, flower boxes, fence slats, gutters, ridge tiles, wooden pegs, balcony railings …) are in a separate mesh behind a `THREE.LOD` and disappear depending on quality from 22 / 32 / 42 units of distance.
- Chamfered edges: `box(…, r)` now creates a chamfered box (44 triangles) instead of a RoundedBox. On “medium” and “low”, very small chamfers are left out. The size of the texture arrays depends on the quality (albedo 256/512/1024, normal maps 256/512/512).
- Roof surfaces get their own UVs per roof surface (also for hip and half-hip roofs): The rows of tiles run the right way round on every surface.

**Textures (`tools/gen-buildings.py`, FLUX.2 klein via ComfyUI)**
- New: `brick`, `ashlar`, `loam`, `roof_shingle`. Newly generated: `plaster`, `timber_frame`, `wood_planks`, `roof_tiles`, `roof_slate`, `roof_thatch`, `stone_wall`. Every texture has a normal map `<name>_n.jpg` (512², from the height field of the brightness, seamless). The old files are kept as a backup in `scratchpad/gebaeude/tex-backup`.

**Houses by stage (`models/house.ts`)** – Colors, roof shape, extensions, garden, guild signs, mourning and festival decoration as well as the condition are retained per house. The previous random sequence is unchanged, new decisions use a second seed.
- **1 hut:** low loam walls between raw round-timber posts, thick thatch roof with a rolled eave (sometimes shingles), crossed gable boards, board gable, small windows with plank shutters, woodpile at the side.
- **2 timber-frame house:** half-timbering (man, St. Andrew's cross, dense) with braces, rails above the windows and wooden pegs; infill in plaster or brick; oriel on brackets; bargeboards and eaves board; sometimes gutters.
- **3 burgher house:** two stories. Ground floor of sandstone, brick or plaster with quoins, string course, knee wall and eaves cornice. Windows with surrounds, pediments and keystone. Round-arched door with two steps, fanlight, often a canopy and lantern. Roof dormers, gutters with downpipe, oriel or wooden balcony.
- **4 town house:** three stories with two front doors (sometimes plus a back door), wrought-iron balcony with flower pots and French windows, up to 3 dormers, 3 chimneys, quoins also on the upper floors; upper floors partly of brick.
- Everywhere: windows with recessed glass and reveal, frame, sill (stone or wood), lintel, muntins and plank shutters with slats and cutout. Doors with panels, fittings and steps. Chimneys with collar, cover slab and clay cap. Ridge tiles individually. Picket fence with pointed slats, wattle fence, stone wall with coping. Shrubs and flowers at the front of the house.

**Public buildings (`models/kinds.ts`)**
- **Church:** Sandstone plinth, buttresses, stained glass in nave, apse (3 windows) and tower, rose window, round-arched portal with double door and three steps. Belfry with louvers, clock faces with hour marks and golden hands, tower cornices, gable wreath at the spire, golden ball with cross.
- **Inn:** Beer garden with two poles and a sagging string of lights (glows at night) as well as potted trees.
- **Smithy:** Bed of embers made of single coals, bellows and tongs. The shared glow material flickers like fire; this also applies to the bake oven, kilns and glassworks. The sparks in `smithy3d.ts` have remained unchanged.
- **Building site (`models/baustelle.ts`):** The walls arise in the material of the target stage (loam, plaster, sandstone, brick), the roof in thatch, tile or slate; a town house grows to 3 stories.
- Mill (water wheel turns), school, well, market, graveyard, workshops and production sites benefit automatically from the new material system (textures, normal maps, chamfers, windows, doors, roof edges). Their geometry is otherwise unchanged.

## Files
`client/three/buildings.ts` (kit seed per building, glass time), `client/three/models/{kit,surface (new),parts,house,kinds,baustelle}.ts`, `client/assets/tex/{brick,ashlar,loam,roof_shingle}.jpg` (new), newly generated: `roof_tiles`, `roof_slate`, `roof_thatch`, `plaster`, `timber_frame`, `wood_planks`, `stone_wall` (each with `*_n.jpg`), `manifest.json` (only my entries added), `tools/gen-buildings.py`.
No changes to files of other areas, no hook lines needed.

## Performance
- Lab (8 houses, all stages): before 137 draw calls at 81 000 triangles; after 36 draw calls at about 140 000–170 000 triangles (“high”, more detail). Per house that is 4–15 000 triangles in the body and 2–5 000 in the far details.
- **LOD refinement (after a note from the World agent):** Small surface parts (largest extent < 0.3, e.g. quoins, sills, frames, rails) automatically go into a separate LOD level “mid” (gone from 30 / 45 / 90 units at low / medium / high). Far details now disappear from 16 / 24 / 42. Details no longer cast shadows, the mid parts only at “high”. Measured in the game (visible building triangles, “medium”): camera close 191 000 instead of 298 000, camera far 80 000. Whole scene “medium”: 1.14 M triangles, 690 draw calls (before 4.1 M including shadows). There were no 404 errors during the measurement: `foliage_n`/`snow_n` are in `NO_NORMAL` and are not loaded.
- Measurement before the LOD refinement, in the game (developed village, year 3, ~50 buildings): 229 building meshes; the building geometry has 298 000 triangles at “medium” and 510 000 at “high”. Of these, the far details drop out at a distance; shadows double the value. The whole scene is at 927 draw calls and 4.1 M triangles (“medium”), the largest part is made up by other systems (grass, vegetation). The FPS in headless Chromium on the Spark are not meaningful.

## Screenshots (`/tmp/claude-1001/s/436387090875/scratchpad/gebaeude/shots/`)
- Before: `before_overview.png`, `before_plaza.png`, `before_lab_tiers.png`, `before_lab_tiers_night.png`
- After, lab: `t3a.png`/`t4a.png` (hut, timber frame), `t4b.png` (burgher and town house), `t2.png`, `t5c.png` (all stages, variants with mourning crape, wreath, extension, scaffolding), `t5n.png` (night), `l_church.png`, `l_church_n.png`, `l_mill.png`, `l_ws.png`, `l_work2.png` (workshops and building sites), `l_public.png`, `l_work.png`
- After, game: `a_plaza.png`, `a_houses.png`, `a_tiers_fx.png`, `a_mill.png`, `a_smithy.png`, `a_evening.png`, `a_night.png`, `a_night_fx.png` (window light and string of lights with bloom), `a_winter.png`, `a_over_fx.png`

## Known gaps
- Brick relief only via the normal map, not as real geometry. The building body itself has no simplified far model (no substitute roof); in the distance only the mid and detail parts drop out.
- Workshops (brickworks, lime kiln, glassworks, mine, charcoal kiln, bloomery), market, school, well and graveyard were only upgraded through materials and parts, not remodeled.
- The open smithy fire lies under the roof and is hardly visible from above. The mill wheel still lacks splash water and spray.
- The `timber_frame` texture still shows slight plank joints.
