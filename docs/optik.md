# Visuals: Village Life, Details and Individual Residents

Modules: `client/three/people-look.ts` (appearance of the residents), `client/three/people.ts` (figure as one skinned mesh), `client/three/village-detail.ts` (village details and animals). Pure client code: no changes to server, protocol or save.

## 1. Residents (people.ts + people-look.ts)

**Technology:** Every person is now **one** `SkinnedMesh` with rigid weighting (11 bones: body, torso, arms, legs, head as well as eyes, mouth and two brows). The old pivot groups are now bones. The animation (walking, working, praying, drinking …) is unchanged. Tool, load and stick still hang as separate meshes on the bones. Result: **1 instead of 6 draw calls per person**.

**Appearance**, deterministic from agent ID, age (`PEOPLE_ENV.year − birthYear`), wealth (tier of the dwelling, `HouseLook.tier`) and season:
- **Proportions:** Children are smaller by age (toddler 0.5 → 13 years ≈ 0.9) and have larger heads, shorter legs and larger eyes. Adults vary in height (women somewhat smaller), leg length and girth (more with age and wealth, some older men with a belly). The old walk slightly bent.
- **Face:** Eyes with white, iris (7 colors) and pupil. Brows in hair color (bushy and gray on the old), 4 nose shapes, blush (stronger on children), ear size, laugh lines on the old. Beards on men: mustache, full beard, short beard, goatee, sideburns (more frequent with age). Glasses on scholars, the master of arithmetic, some teachers and old people.
- **Facial expression:** The mouth smiles or droops depending on the shown emotion (`shown`/`intensity`). Brows draw together into a V with anger, rise with fear and curiosity and droop with grief. People blink, have their eyes closed when sleeping and praying, move the mouth when talking and occasionally look around when standing.
- **Hair:** Hair color from `look.hair`, somewhat lighter on children, increasingly gray from about age 38. Men: short, bangs, tousled, curly, long, ponytail, bowl cut (boys), receding hairline, bald. Women: bun, braid, two braids with bows, wreath hairstyle, loose with hairband, bonnet (especially the elderly), headscarf. Toddlers: tuft of hair or little cap. Under a hat, curls and bonnet are omitted.
- **Clothing:** Women often wear a bodice over a white blouse (with puffed sleeves), contrasting skirt color, hem border (wealthy), aprons in various colors, shawl (elderly) and necklace (wealthy). Depending on wealth, men wear a waistcoat with buttons, a coat with collar (traders, teachers, scholars, the rich), suspenders (workers, boys), neckerchief, knee breeches with stockings and boots or clogs (the poor). Boys wear leather breeches, girls smock aprons. The poor can be recognized by more muted colors and patches, the rich by stronger colors and gold buttons.
- **Season:** In winter adults wear a cloak open at the front with a hood, plus scarf, wool headscarf (women), fur or pointed cap (men, children with a pompom), mittens and boots. In autumn some have a scarf. In summer workers roll up their sleeves, some wear a straw hat, and poor children go barefoot.
- **Retained:** All job hats and aprons (farmer, baker, miller, smith, hunter with feather, healer, night watchman with coat, weaver, miner's hood, charcoal burner), the tools and loads, and the special figures in their own costume without season or wealth change: juggler, philosopher (beard, hat, cloak), master of arithmetic (beret, collar, glasses), stargazer, Raffael (pilgrim's robe, shell) and Bartimäus (red coat, hat). The priest wears the cassock.
- **Updating:** About every 2–3 s each person (staggered in time) checks the key made of age stage, season, tier, job and hat. If it changes, only this figure is rebuilt, for example in winter, on a birthday or after the dwelling was rebuilt.

## 2. Village details (village-detail.ts)
Everything is placed deterministically from map and buildings, only on explored tiles and never on buildings or trees.
- **Paths:** Curbstones along the roads up to about 9 tiles around the village square, subtle wheel ruts on the village roads (not in winter), **street lanterns** on the inner roads (about every 4 tiles, alternating left and right). They glow at night with glass, halo and a cone of light on the ground. At junctions stand **signposts** with one board per outgoing road.
- **Fields and farms:** Picket fences around the fields (with gaps and gates), fenced **pastures** at the farms (sheep or cows, with a water barrel), **hay stacks** next to the fields (summer/autumn), **vegetable bed** with cabbage, bean poles and turnips (not in winter), barrels and sacks at the farm gate.
- **Workshops and market:** Woodpiles at the woodcutter's and baker's (with a snow cap in winter), flour sacks at the mill and bakery, barrels and crates at the tavern, benches at church and school. At the market stand crates with apples or cabbage, baskets, sacks and pumpkins.
- **Village:** Clotheslines with fluttering laundry behind some houses (not in winter, not at night), benches on the village square (facing the center) and a **maypole** with wreath, ribbons and guild signs on the square. At the edge of the village stand two **wayside crosses** with flowers. In addition there is a **pond** with a stone rim, reeds, cattails, ducks and a bench; in winter it is frozen over.
- **Flower meadows:** On the meadows around the village three palettes bloom: in spring yellow, white and purple, in summer poppy, cornflower and daisy, in autumn asters. They sway in the wind (shader).
- **Animals** (animated, instancing): Chickens at the farm gate (pecking, running around, in the coop at night), sheep and cows on the pasture (grazing with lowered head, wandering, in the stable in winter), dogs at three houses and on the square, ducks on the river near the village and on the pond (bobbing, gone in winter). In the daytime two flocks of birds circle (in winter only one, as crows). Over the meadows butterflies fly in spring and summer by day, fireflies on summer nights.
- **Smoke:** All houses and workshops with a chimney already smoke (`models/smoke.ts`). Nothing was changed there.

**Technology:** Static parts are baked from templates into a few merged, vertex-colored meshes. The large “static” layer is split into 32×32-tile chunks for frustum culling. The season layers (snow, hay, beds, 3 × flowers, laundry, reeds, lantern glass) are one mesh each. Animals, birds and butterflies are InstancedMeshes whose matrices are updated on the CPU (≈ 90 per frame). Fireflies and lantern glow are Points.

## Numbers (SwiftShader software rendering in headless Chromium, incl. shadow pass and post-processing)
| Measurement | before | after |
|---|---|---|
| 91 residents (lineup test page): draw calls | 1 073 | **187** |
| Triangles per resident | 2 454 | 3 461 (summer), ≈ 3 960 (winter with cloak) |
| Game, overview `cam=34,26,48,20`: draw calls / triangles per frame | 1 966 / 2.09 M | 1 504 / 2.26 M |
| of which village details (on/off comparison) | – | +30 calls / +112 k triangles (frame incl. shadows) |
| Game, close `cam=27,25,12,0` | – | 624 calls / 3.31 M (without details: 587 / 3.19 M) |
| Village details static | – | 24 meshes, ≈ 84 k triangles, 9 lanterns, 5 clotheslines; animals: 18 chickens, 7 sheep, 4 cows, 4 dogs, 11 ducks |
| FPS (SwiftShader, not meaningful) | 15–20 | 13–17 (fluctuation depending on time of day/people in view) |

All in all, markedly less is drawn per frame (−23 % draw calls in the overview), with slightly more triangles (+8 %). With a real GPU the scene should run more smoothly than before.

## Hook lines in shared files (all marked `[Visuals]`)
- `client/three/scene.ts`: import `createVillageDetail`; field `detail`; create in `initWorld` (try/catch); dispose in `clearWorld`; in `frame` `this.detail?.update(dt, ts, ls.night, f.season, cam)`.
- `client/main3d.ts`: import `PEOPLE_ENV`; at `init` `PEOPLE_ENV.year` and `PEOPLE_ENV.tierOf`, at every `tick` `PEOPLE_ENV.year`.
- `client/three/people.ts`: rewritten (item geometries taken over unchanged). The API `createPerson`/`PersonModel` stayed the same, as did the `seelen3d` halo/glow on the head bone.

## Testing
- Screenshots: `tools/shot.ts` or Playwright against a dedicated server, URL parameters `cam=x,z,dist,yawDeg`, `minute=`, `season=`, `day=`. In the browser `__city.world.detail.stats()` returns counters and positions of pond, pastures etc.
- Lineup of all residents: a dedicated test page (scratchpad) that calls `createPerson` with the real `AgentInfo`s from `world.json`.

## Known gaps / ideas
- Village details are only built at `init` (also after a house is built). Newly explored tiles only get details after a reload; in practice this only affects tiles far outside.
- There is no LOD for residents: from a great distance the face details are drawn along (≈ +1 000 triangles per person). If needed, a second, simple geometry with the same skeleton can be swapped in depending on camera distance.
- The laundry only sways in the shader (no real cloth). The animals do not make way for residents. Chickens and dogs also walk across paths.
- Pond and pastures depend on free, flat areas. In this village 2 of 3 farms have a pasture.
- The residents' wealth comes from the house tier, not from their own purse (the client knows no coins).
