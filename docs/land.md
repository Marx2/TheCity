# Land & Food

Brief: "give the possibility to explore more land, I believe the low stores are due to that".
Live state at the start: year 5, spring, 70 inhabitants, stores around 29, after a flood.

## 1. Diagnosis (original code, offline, AI off, 360 days from the live save)

How food was produced before:

- Farmers produced `0.03 × season factor` per minute while working outdoors. The season factors:

  | Spring | Summer | Autumn | Winter |
  |---|---|---|---|
  | 0.4 | 1.2 | 2.6 | 0 |

  On top came +15% per known food law. **The number of field tiles played no role.** There were 332 fields for 15 farmers, so about 22 per farmer.
- Bakers produced about 7 per day.
- Consumption: about 1.75 rations per person per day. Babies cost an additional 17–20 per day (11 children under 3 years).
- Spoilage: 0.2% of the stock per day, so about 40 per day in winter.

Daily balance per season:

| Season | Farmer yield/day | Net/day |
|---|---|---|
| Spring | 72 | −58 |
| Summer | 200 | +49 |
| Autumn | 379 | +241 |
| Winter | 0 | −125 |

**Land was not the bottleneck.** The causes of the low stores:

- The population grew from 50 to 70 (31 children). The number of farmers rose only from 13 to 15.
- In winter nothing is produced, in spring only 0.4.
- The harvest of year 4 brought about 12,000 rations. With 59–65 inhabitants at the time and less knowledge, that was not enough for winter and spring, which need about 20,000.
- The flood on day 72 made things worse.

Offline (old code) the stock fell to about 36 by the end of spring and there were 15 hungry days. At the same time about 6800 coins lay unused in the community treasury.

## 2. What was built

### Server: `server/land.ts` (new, class `Land`)

**Larger world**

- The map grows from 64×48 to **128×96** (`extendWorld`). The old area keeps all coordinates (offset 0) and is taken over unchanged. Buildings, agents, fields and roads therefore remain valid.
- The new wilderness is generated deterministically from the seed:
  - Ridge with a pass to the east
  - East valley with a brook
  - Pond south of the river
  - Rocky outcrop (SE), hills in the SW and north
  - North forest and fir forest
- The roads are continued by A* from the old east and south ends to the map edge.

**Places (14 with the live seed)**

| Kind | Places | Use |
|---|---|---|
| Fertile land | Clearing at Alder Brook, Pond meadow, Sunny slope, East valley floor | can be cleared into fields, max. 44 fields each |
| Berries | Berry thicket at the north forest, Blackberry slope | Gathering |
| Mushrooms | Mushroom grounds in the fir forest | Gathering |
| Hunting | Game trail at the ridge, Stag wallow in the fir forest | Hunting grounds for life.ts hunters, yield ×1.4 |
| Fishing grounds | Fishing ground at the pond, Trout brook | Fishing |
| Clay and stone | Clay pit, Quarry | Coins for workers and treasury |
| Ruin | Old castle ruin | one-time find of 15–40 coins, observation |

**Fog / exploration**

- The known area is stored as a bitmask (`known`, base64). Initially known are the old board and a ragged edge.
- Exploration happens through the existing activity "explores the area":
  - `explorePool` supplies targets at the fog boundary.
  - Hunters, woodcutters, gatherers and fishers also uncover land on the way.
- A rolling budget (13 tiles per day, cap 52) keeps the pace at **about 53% after one year**.
- Finds go into the chronicle:
  - `addChron` for the first place of each kind, for fertile land and for the ruin
  - otherwise `story`

**Fields count now**

- Farmer yield is multiplied by `1.582·(1−exp(−(fields/farmers)/22))`, with diminishing returns. At the old state (332/15) this gives ≈ 1.0, so the village balance is preserved.
- More farmers without more land bring less per head.
- With full clearing of 2–3 places (+82–125 fields) the factor rises to 1.04–1.15.

**Clearing**

- The village council votes on the external motion `land_rodung`. Without the drama module, clearing starts directly.
- Woodcutters and farmers clear: 950 work minutes per open tile, 1900 per forest tile.
- Farmers clear mainly in winter and spring.
- Every 8 tiles become fields with wheat; the first batch gets a cart track to the nearest road.
- The completion is in the chronicle ("New farmland: …").

**New activities**

- **Fishing**: in winter for farmers; more often in times of hunger.
- **Gathering berries and mushrooms**: seasonal, also for children from 9 and in free time.
- **Stone and clay**: for woodcutters and the smithy.

**Famine relief**

- **Rationing**:

  | Level | Trigger | Portion | Hunger |
  |---|---|---|---|
  | 1 | Reserve < 9 days or coverage until summer < 55% | 0.75 | 0.05 |
  | 2 | Reserve < 4 days | 0.55 | 0.1 |

- **Grain purchase**:
  - The village council votes on the motion `land_korn` (prio 5). Price 0.4 coins per ration.
  - The grain wagon arrives after 1–2 days.
  - In the highest need (reserve < 3 days) the council buys without a vote.
  - The "arithmetic master" from figures.ts orders through the same motion. So there is never a double purchase.
- **Granary**: After repeated shortages the council makes a motion for the existing project `kornspeicher` from drama.

### Hook lines in shared files

All hook lines are marked `[Land]`.

**`server/sim.ts`**

| Place | Hook |
|---|---|
| Field / initFresh | Field `land`; `initFresh` calls `land.load()` |
| `load` | `land.load(s.land)` |
| `save` | `land: land.save()` |
| `indexWorld` | Fog tiles are filtered out, fields excepted |
| `step` / `daily` | `land.step()` / `land.daily()` |
| Farmer yield | `× land.farmYield(a)` |
| `eat()` | `land.portion()` |
| `workTask` | `land.workTask` |
| `decide` | `land.freeTime` |
| Exploration | `land.explorePool` |
| `placeOf` | `land.placeName` |
| `stats` | `land: land.view()` |

**Other files**

- `server/life.ts`: The hunter uses `land.huntPool(a)` with a yield bonus.
- `shared/protocol.ts` (additions only):
  - `WorldMap.known?`
  - `Stats.land?`
  - `LandView`, `PlaceKind`
  - ServerMsg `{type:"fog"}`

### Client

- **`client/three/terrain3d.ts`**:
  - The known texture `uKnown` produces a dark, bluish haze over unknown land.
  - The minimap also shows the fog.
  - `setKnown`/`isKnown`.
  - Without `known` (old server) everything counts as known.
- **`client/three/water.ts`**: Haze on the water.
- **`client/three/props.ts`**:
  - Instanced props in chunks of 20×20 tiles.
  - From about 28 units of camera distance low-poly variants (LOD) are shown, only on a large map.
  - Props in the fog are darkened.
- **`client/three/scene.ts`, `camera.ts`, `api.ts`**:
  - `setKnown`, LOD update per frame.
  - Maximum zoom scales with the map size.
- **`client/main3d.ts`**: message `fog`.
- **`client/land.ts`** (new):
  - Overview box "Land & Food": explored %, fields, yield per farmer, range of the stores, rations, clearing, discovered places.
  - Place diamonds on the minimap.
  - Integrated in `ui3d.ts` and `style3d.css`.

## 3. Balance before/after

All runs: offline, AI off, 360 days from the live save (year 5 day 76).

| Run | Hungry days (stock < population) | Stock at end | Population | Explored | Grain purchases |
|---|---|---|---|---|---|
| old, seed 0 | 15 | 18.4k | 70→86 | – | – |
| old, seed 1 | 15 (1 death from hunger) | 9.7k | 70→96 | – | – |
| old, seed 2 | 15 | 19.1k | 70→89 | – | – |
| new, seed 0 | 1 | 9.4k | 70→87 | 53.5% | 2 |
| new, seed 1 | 1 | 16.6k | 70→90 | 53.2% | 2 |
| new, seed 2 | 1 | 18.3k | 70→85 | 53.9% | 2 |
| new + failed harvest (day 185), seed 0 | 1 | 5.8k | 87 | 53% | 6 |
| old + failed harvest, seed 0 | 15 | 11.1k | – | – | – |

**New, without crisis:**

- The first grain wagon arrives immediately, as an emergency purchase without a vote: 2520 rations for 1008 coins. After that there are only 2–3 ration days.
- Seasonal course: stock about 2.2k at the start of summer, 27–31k at the start of winter, 15–22k at the end of winter. So a winter reserve remains.
- Additional food per year:

  | Source | Rations per year |
  |---|---|
  | Fish | 1.6–1.9k |
  | Berries | 1.4–1.6k |
  | Mushrooms | 0.7–1.1k |
  | Grain purchase | 4.5k |

- 2 places are cleared, so +82–84 fields; the yield factor is 1.03–1.13.
- No deaths from hunger.

**With failed harvest:** The council buys grain several times (about 4900 coins). There is still only one hungry day.

## 4. Performance (headless Chromium, 1400×900)

| View | before (64×48) | after (128×96) |
|---|---|---|
| Village close (26,23, distance 14) | 17.6 fps, 2.78 M triangles, 420 calls | 19.7 fps, 3.09 M triangles, 578 calls |
| Clearing close (34,62, distance 22) | – | 14.5 fps, 3.31 M triangles |
| Overview distance 85 | 12.7 fps, 3.10 M triangles | 12.8 fps, 2.13 M triangles |
| whole map, distance 120 | 14.0 fps (old map) | 9.2–10.4 fps, 2.35 M triangles, ~1100–1350 calls |

Close and medium range, performance stays equally good. Only the overall view of the map, now four times as large, is slower, because there are more draw calls from chunks.

## 5. Tests

- Loading is deterministic: loading twice gives identical terrain, props and places.
- The old area stays unchanged: 0 changed tiles, all 1926 old props are preserved.
- Buildings and agent positions are identical.
- Saving and reloading preserve fog, places and clearing.
- A new world (`initFresh`) runs.
- Test server with AI (port 8451, 60×): no errors, fog messages arrive.
- `tsc` is clean.

## 6. Known gaps

- After each clearing batch `init` is resent. This is rare, but it is a complete map update.
- The north and west edge of the map remains the old edge. It grew to the east and south so that no coordinates shift.
- The exploration budget is not saved. After a restart it starts at 30.
- The 2D client is untested.
- The ruin consists only of stone props.
- `land.ts` still has `rv:*` debug counters in the statistics (harmless).
