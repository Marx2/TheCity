# Graphics: Residents and Animals

“Residents” area of the graphics overhaul. Files: `client/three/people.ts`, `client/three/people-look.ts`, `client/three/animals.ts` (new), `client/three/transport3d.ts` (draft animals and carter), `client/three/seelen3d.ts` (unchanged, effects remain attached to the head bone). Pure client code: server, protocol and save are unchanged.

## Appearance (people-look.ts)
- **Proportions:** Stylized miniature figures with large heads (adults ×1.24, children ×1.3–1.5) and shorter legs. The silhouette stays easy to read from the oblique top-down view.
- **Face:** Softer, rounder head shape with chubby cheeks. Large dark eyes with two highlights, a sweep of lashes on women. Small, lower-set nose, stronger blush. Facial expression comes from `shown`/`intensity`: mouth, brows and now also the eye opening (squeezed shut with joy, wide open with fear and curiosity). The mouth moves when talking, preaching and singing.
- **Hair:** Fuller back of the head and a parting. New hairstyles: side parting, crew cut (boys), bob, bun puffs with bows (girls), wavy long and top knot. All previous hairstyles are still there, 23 in total. Curls sit flatter on the head.
- **Clothing, hats, beards, season and wealth:** Everything from [Visuals] is retained, adapted to the new body. Suspenders now lie flat. The forearms have sleeve cuffs, the hands have thumbs.
- **Fabric effect (shader):** Fine weave pattern on fabric and strands of hair. Both fade out with distance so that nothing flickers. Skin looks warm thanks to a slight self-glow, eyes and metal shine. A soft rim light sets the figures off from the ground, and the feet are slightly darker so that the figures stand on the ground. Roughness per material class (skin, fabric, hair, gloss).
- **Special figures:** Raffael (pilgrim) has a faint inner light on skin and robe. In addition, as before, a light ring and glow (seelen3d.ts) up close or at night. Bartimäus (trader) has a smoldering red gleam in his eyes. Both remain in their disguise.

## Animation (people.ts)
15 bones: body, torso, head, upper arms and **forearms (elbow)**, thighs and **shins (knee)**, eyes, mouth and two brows. All poses are procedural and blended smoothly.
- **Walking:** The stride frequency follows the actual speed, so the feet do not slide. In addition there are knee bending in the swing leg, opposite arm swing with elbow, hip rotation against shoulder rotation, weight shift and up and down. Children walk more lively and run when playing. The old walk more slowly, bent and with a stick. When strolling they keep their hands behind their backs.
- **Standing:** Breathing, weight shift from leg to leg, looking around and tilting the head. Every person has habitual postures: hands behind the back, arms crossed, hands on hips or folded in front of the belly.
- **Work** (from activity, intent text and job): hoeing, sowing (seed bag and throwing motion), harvesting with the sickle, chopping wood overhead, sawing, smithing (hammer and tongs), tinkering, kneading dough, shoveling, hewing ore, spinning, preaching with open arms, singing, reading, calculating at the slate, gathering herbs (crouching), milking, counting money, hawking wares, polishing glasses, drawing a bow, raising a lantern and looking out (hand at the forehead).
- **Social:** Whoever is currently speaking (`say`) gestures with both hands, nods and moves the mouth. When angry they clench a fist, when happy they open their arms. Listeners nod and tilt their heads. Feelings also show in posture: Grief makes head and shoulders sink, shame averts the gaze, fear draws the arms in.
- **Leisure:** Dancing (hopping, turning, arms in a round dance), clapping, fiddle, flute, drum, skittles (swinging back, lunge, throw), setting up pins, tag and romping, jump rope, marbles, hide-and-seek, fishing. Whoever “sits” or “chats in front of the house” sits on a little bench. When praying the figures kneel, when mourning they fold their hands.
- **Objects:** Tool in the hand, gripped by the handle. The figures carry sacks, wood and flour on the shoulder, baskets on the forearm, crates with both arms. When walking they have the tool of their job with them.

## Technology and performance
- **Batches instead of single meshes:** All residents of a scene share `SkinnedMesh` chunks of 24 people each with a common bone texture. This gives 1 draw call per 24 people instead of 1 per person. The shadows come from a separate chunk mesh with the light version, which draws nothing in the color pass. The highlight on hover or selection sits in the unused 4th row of the bone matrix and needs no draw call of its own.
- **Only the visible in the geometry:** People in buildings and outside the (extended) view frustum drop out at the next rebuild. The rebuild is throttled to at most every 0.4 s; until then the bone texture folds them away. For people out of sight the pose is calculated only every 0.5 s.
- **LOD:** Full figure with about 4000 triangles, light figure with about 1600. The boundary lies at 13 / 21 / 30 units of camera distance (quality low / medium / high).
- **Objects:** One `InstancedMesh` per object kind, 29 kinds in all.
- **Portraits** (portrait.ts) keep working: Until the first `update()` in a scene, a person draws itself as its own mesh.

Measurement in the test setup (`scratchpad/bew/stage.ts`, crowd, camera 14 units, same scene; headless Chromium/ANGLE, FPS not meaningful there):

| People | Draw calls old → new | Triangles old → new | CPU/frame old → new |
|---|---|---|---|
| 150 | 224 → 62 | 643k → 546k | 4.4 → 4.1 ms |
| 250 | 369 → 80 | 1.07M → ≈0.9M | 6.8 → ≈6.5 ms |

In the game (75 residents, 47 of them outside, village square close): The residents need about 34 draw calls including objects and shadows. Before it was about 1 draw call per person plus 1 per object, both twice with shadows.

## Animals (animals.ts)
- **Gait in the vertex shader:** Legs, head, tail and wings swing on the GPU. Per animal and frame only one matrix and one vec4 (phase, gait, head tilt, step rate) is set. One `InstancedMesh` per species.
- **Dogs** belong to the households of hunters, night watchmen, farmers and woodcutters. They follow their owner (trotting when they fall behind), sit down next to him when he stops, and wait at the door while he is inside.
- **Cats** sit on doorsteps, groom themselves, flick their tails and now and then stroll a few steps.
- **Horses** are tied up at the inn and graze. **Pigs** root around at every second farm, **geese** roam at the other farms. At night and in winter they are in the stable.
- **Flocks of birds** fly in the morning (5:30–8:00) and evening (17:30–19:30) in loose V formation over the valley.
- **Carts** (transport3d.ts): Heavy loads are pulled by an ox, light ones (tools, nails, flour) by a horse. Both walk with a real gait. The carter is a small figure with a straw hat who walks along. The wheels turn as before.
- Chickens, sheep, cows, ducks and circling birds remain in village-detail.ts ([Visuals]).

## Hook lines in foreign files
- `client/main3d.ts`: import of `Animals`, `const animals = new Animals(...)` and `animals.update(...)` before `world.frame` (marked with `// [Residents]`).

## Known gaps
- Residents in the inn stay invisible, that is how scene.ts wants it. Outside, only people whose intent reads “sits …” sit; a beer garden scene is missing.
- The rope when jumping rope and the marbles are not drawn, only the movement.
- The animals from village-detail.ts still have the old, rigid representation. They could be switched over to `Herd`/`KIT` from animals.ts.
- The FPS in headless Chromium are not meaningful. Draw calls, triangles and CPU time were measured.

## Screenshots
Before: `/tmp/claude-1001/s/436387090875/scratchpad/bew/before/` (overview, plaza, smithy, inn_evening, farm1/2, mid, lineup, lineup_close, crowd_75/150/250).
After: `/tmp/claude-1001/s/436387090875/scratchpad/bew/after/`: st_talk, st_talk_c, st_farm, st_smith, st_kids, st_inn, st_kegeln, st_special (close-ups in the test setup), plaza and carts (in the game, carts with ox/horse and carter, dog) as well as crowd_75/150/250.
