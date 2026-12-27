# Transport, Jobs & Hearts

Modules: `server/transport.ts` (class `Transport`, `sim.transport`), `server/naehe.ts` (class `Naehe`, `sim.naehe`),
`client/three/transport3d.ts` (carts, hearts, bloomery glow, floating site signs), `client/three/models/sites.ts`
(3D models of pit house/charcoal kiln/bloomery), `client/sites.ts` (building panel, minimap, “To the Mine” buttons).

## 1. Mine, charcoal stack and bloomery as real places
Request: “I can't make out the smelting and the mining on the map.”

- **New building kinds** (`BuildingKind`, additive): `mine`, `kiln`, `smelter`. `Transport.ensureSites()` checks hourly:
  - Charcoal stack built but no charcoal kiln → **“Charcoal Kiln at the Forest Edge”** (`bSiteKiln`): 3×3 area around the stack (live: 4,24), door facing the road.
  - Mine open but no pit house → **“Ore Mine on the Rocky Slope”** (`bSiteMine`): a free 2×2 to 3×2 area next to the adit mouth (live: 9,44, door 9,46 facing south). The mouth and its sides stay clear; A* first checks that the adit remains reachable from the smithy.
  - Mine open but no furnace → **“Bloomery of the Smithy”** (`bSiteOfen`): 1 tile next to the smithy (live: 31,28), not in front of its door.
- A small clearing is cut around each site (trees/bushes within a radius of 1.8–2.2 tiles removed), and a **cart track** (dirt road, at most 30 tiles, tiles are only crossed, not converted) leads to the nearest road (live: 12 tiles in total).
- Then `indexWorld()` and a new `init` go out to the clients (as with house building in life.ts). The buildings are saved with the other buildings; old saves get them on the first step. Fixed IDs → no duplicates after a restart (checked: load → save → load: 42 buildings, 3 sites).
- **Fog**: All three lie within the old 64×48 village board, which is always explored. As a safeguard, `revealSites()` uncovers the surroundings (±4 tiles) in case a site did lie in the fog (live: 0 tiles needed).
- **Bloomery in operation**: Smelting (`smithy.ts` `smithTask`) now visibly takes place **outside at the bloomery** (“walks to the bloomery” / “smelts ore in the bloomery …”). `SmithyView.smelting` (additive) is true while a smith is smelting there. Without a furnace building everything stays as before.

**3D models** (`client/three/models/sites.ts`, kit-based, shared materials):
- *Ore mine*: pit house (plank hut with door, lantern, “Mallet and Pick” sign, window), tall headframe (two A-frames, pulley, red pennant – visible from afar) over the shaft with its collar, **windlass** whose drum turns and raises the bucket while miners work nearby (`SITE_ENV.mining`), two ore bins with rust-brown lumps, a hunt cart on a short track, spoil heap (conical, with plank ramp), pit-prop stack, barrel. The adit mouth in the rock still comes from `smithy3d.ts`.
- *Charcoal kiln*: conical charcoal burner's hut made of poles with turf and smoke hole, two roofed wood stacks, charcoal sacks (one open), charcoal basket, charcoal rake, stack ladder, water barrel, crate. The charcoal stack itself (woodpile → earth dome with smoke → glow) stays in `smithy3d.ts`; the hut and woodpile were removed there (now part of the building).
- *Bloomery*: bulging clay shaft furnace on a stone base, tapping arch, bellows with nozzle, slag heap, bloom on the stone, baskets of charcoal and ore, plank windbreak. While smelting (`transport3d.ts`): glowing throat and tap hole (additive, flickering), point light (always stays in the scene, only the intensity goes to 0 → no shader rebuild), smoke (`Smoke`), sparks.

**Finding them**:
- Floating **site signs** above the three sites from camera distance 15 (“⛏ Ore mine at work”, “♨ Charcoal stack smoldering”, “🔥 Bloomery glowing”); glowing sites have an orange border. Click → camera flies there, panel opens.
- **Minimap**: round symbols (mallet & pick brown, stack dome black with smoke while burning, flame red/yellow while smelting) and small squares for carts on the move (ox cart yellow, wheelbarrow light).
- Overview, box “Smithy & Goods”: buttons **“⛏ To the Mine”, “♨ To the Stack”, “🔥 To the Bloomery”** – they close the overview, zoom to distance ≤ 17 and select the site.
- **Building panel** (`#bSite`, inserted after `#bHouse`): header line “Ore mine with windlass · 1 at work”; current activity (from phase/workers), storage (ore / charcoal / iron), number of workers, route of the goods; list of the miners/charcoal burners/smiths with intent and “here/on the way” (clickable). The general line “Nobody is inside right now” is hidden for these sites.

## 2. Carts
Two sources:
1. **Wheelbarrows from the state of the people** (no message needed): Anyone who is *walking* (`activity=walking`, `moving`) and carrying ore, charcoal, wood, grain or flour pushes a wheelbarrow with a visible load in the client (ore lumps, charcoal sacks, logs, sheaves with a band, flour sacks). The wheel turns with the distance covered. `people.ts` then hides the carried item (`HAND_CART`, 2 lines). At most 14 at a time (the ones nearest the camera).
2. **Trips from the server** (`{ type: "cart"; cart: CartTrip }`, additive): `Transport` observes real handovers by means of the counters of the other modules (deltas) and sends a trip with a path (A*, roads strongly preferred; corner points only) and duration (ox 0.8, wheelbarrow 1.15 tiles per village minute). At most 7 at a time, one per route. The client has ox, cart (two spoked wheels, turning) and carter follow the path; on hand trips a farmhand pushes a wheelbarrow.

| Occasion (real event) | Trip |
|---|---|
| every 3 ore mined (`smithy.stats.ore`) | Ox cart of ore: mine → bloomery |
| Charcoal drawn (`stats.coal`, per ~12 baskets) | Ox cart of charcoal sacks: charcoal kiln → smithy |
| Iron bought from town (`importIron`) | Ox cart of iron: village edge → smithy |
| Surplus sold to traders (`sold:*`) | Ox cart of tools: smithy → village edge |
| Nails taken for house work (`taken:naegel` ≥ 20) | Wheelbarrow of nails: smithy → building site (houses.ts) |
| Tools issued (tools jump to new) | Wheelbarrow of tools: smithy → the person's house (in the morning) |
| new house work (houses.ts job, not paint/flowers/sign/yard) | Ox cart of timber: woodcutter's hut → house |
| Woodcutters work in the forest (8–17 h) | Ox cart of logs: forest edge → woodcutter's hut |
| Harvest time (late summer/autumn), ≥ 2 farmers in the field | Ox cart of sheaves: field → mill |
| every weekday morning | Flour: mill → bakery (ox cart in autumn, otherwise wheelbarrow) |
| every 3 days when tools ≥ 2 | Wheelbarrow of tools: smithy → market |

Daytime only (6:30–19 h). `transport.ts` uses its own random generator (does not change the simulation).
Client: everything instanced (frame, wheel, 8 load types, wagon, wheels, ox, carter → 14 draw calls), its own village clock between ticks (speed, pause); a new client does not see carts that set out before it connected.

## 3. Hearts (`server/naehe.ts`)
Abstract and family-friendly: **Married couples only** (mutual `spouse`), **both at least 18**, both alive and **both at home** (`inside === homeId`), between 21 and 1 h (checked every 30 minutes). Not in mourning, during a plague, injured or very hungry; affection ≥ 0.15, mood ≥ −0.25.
Chance per night = 0.16 × affection^1.3 (0.15…0.75 → 0…1) × age (up to 35: 1, up to 50 falling to ~0.5, then down to 0.12) × mood (0.3…1.2) × fatigue (0.5 when exhausted); at least 2 nights apart.
Effect: mood +0.06, affection +0.012 on both sides, sociability satisfied, soft “love” (0.3) – the house badge shows pink faces. **No chronicle entry, no memory, no text** (checked: 0 new chronicle entries with a connection).
Births: `birthMult(f)` in the daily birth roll: ×1.35 up to 4 days after a moment, otherwise ×0.85 (about equal on average). Not saved (after a restart ×0.85 until the next moment).
Client: message `{ type: "heart"; building }` → three pink heart sprites rise above the roof, pulse slightly, fade (≈ 5 s); size grows with camera distance.

## Hooks in shared files (all `[Transport]`)
- `server/sim.ts`: 2 imports, 2 fields (`transport`, `naehe`), 1 line in `step()`, `birthMult` in the birth roll.
- `shared/protocol.ts`: `BuildingKind` + `mine|kiln|smelter`, `SmithyView.smelting?`, messages `cart` and `heart`, `CartTrip`.
- `server/smithy.ts`: smelting at the bloomery (if present), `smelting` in `view()`.
- `client/ui3d.ts`: import, `KIND`/`KIND_ICON` entries, `updateSitePanel(b)` in the building panel, `drawSiteMarks()` in the minimap.
- `client/main3d.ts`: import, `TransportFx`, click/button navigation, `case "cart"/"heart"`, `transportFx.update(...)` before `world.frame`, `__city.transportFx`.
- `client/three/buildings.ts`: `isSiteKind → buildSite`. `client/three/people.ts`: `HAND_CART` (import + 2 lines). `client/three/smithy3d.ts`: hut/woodpile removed. `client/smithy.ts`: `siteButtons()`. `client/style3d.css`: `[Transport]` block at the end.

## Test
**Offline** (AI off, 120 days from the live state of year 6 day 205, 92 inhabitants, 3 seeds; `scratchpad/transport/offline.ts`):

| | Seed 1 | Seed 2 | Seed 3 |
|---|---|---|---|
| Hearts total / per night | 144 / 1.20 | 133 / 1.11 | 138 / 1.15 |
| Houses with hearts / max. per house | 19 / 15 | 18 / 16 | 19 / 13 |
| Time of day (21 / 22 / 23 / 0 h) | 4 / 33 / 55 / 52 | 6 / 35 / 46 / 46 | 9 / 36 / 56 / 37 |
| Carts total / per day | 621 / 5.2 | 640 / 5.3 | 619 / 5.2 |
| Logs / sheaves / flour / tools / nails / ore / charcoal | 308 / 148 / 104 / 42 / 10 / 7 / 2 | 315 / 156 / 104 / 42 / 11 / 7 / 5 | 313 / 143 / 104 / 42 / 7 / 7 / 3 |
| discarded (cap/route occupied) | 47 | 71 | 65 |
| Births (with / without birthMult) | 1 / 1 | 1 / 1 | 3 / 3 |
| suspicious chronicle entries | 0 (hits of the search pattern come from seelen.ts/drama.ts) | 0 | 0 |

On top of that come the wheelbarrows from the carrying state (farmers with grain to the mill, millers with flour, woodcutters, miners with ore, charcoal burners with charcoal) – 0–4 at a time depending on the time of day.
Ore and charcoal trips are rare because the chain is saturated in the live state (ore 30 = storage full, iron 12 = maximum stock); they follow the real quantities.
Comparison without Transport/Naehe (seed 1): same tool average (0.89 → 0.64 in 120 days, also without this module – due to the smithy's issuing rule), same population.

**Live copy** on port **8447** (8445 was occupied by a foreign process `lineup-server.ts`): AI off for screenshots, then about 2 minutes with Jeff + LLM (87 Jeff decisions, 7 carts, no errors from the new modules; LLM timeouts from the shared vLLM).
Screenshots in `/tmp/claude-1001/s/436387090875/scratchpad/transport/`: `mine3.png` (mine), `kiln1.png`/`panel_kiln.png` (charcoal kiln + panel), `ofen1.png`, `ofen_glow.png` (bloomery, glow forced), `far1.png` (site signs from afar), `goto_mine.png` (button “To the Mine” → camera + panel), `dash.png` (buttons), `hand3.png` (wheelbarrow with sheaves), `demo1.png`/`demo2.png` (ox carts, injected test trips), `heart1.png` (hearts, injected), `heart_live.png` (real heart at midnight, live copy), `minimap_zoom.png` (minimap symbols).

## Known gaps
- The carter/wheelbarrow farmhand of the server trips is an anonymous figure, not a villager.
- Carts drive through other carts and people; at junctions they only turn softly.
- A newly connected client does not see trips already under way (only new ones).
- Ore/charcoal trips are rare when the chain is full (they follow real production).
- `naehe.ts` does not save the last moment (only the spacing and the birth bonus are affected).
- The pit house sits in the narrow rocky basin at (9,44); the trees south of it partly hide it from very shallow viewing angles.
