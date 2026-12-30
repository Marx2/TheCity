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

## 3. Hearts & romance (`server/naehe.ts`, texts in `server/text/naehe.ts`)
Originally only quiet nights of married couples (abstract, nothing written). Now a small relationship system: marriage, courtship, dates, nights together, secret affairs and the gossip about them. Texts are told plainly (no more "abstract, family-friendly") but never graphically. **Nothing intimate ever involves anybody under 18.**

### 3.1 Three kinds of couples
Everybody involved is alive, not in mourning, not related (`Sim.related`: same home / family) and no priest, child, pilgrim, peddler or special figure.

| Kind | Who | When | Where |
|---|---|---|---|
| **married** | mutual `spouse`, both **18+** | at night, 21–1 h, every 30 min | at home, both inside their shared house |
| **dating** ("sweetheart") | two unmarried/widowed people, **16+** (up to 49), opposite sex | **by day**, 10:00–19:30 (Sundays twice as likely) | on a date (see 3.3) |
| **affair** ("lover") | a married adult (20–57) and somebody else (18–59), single or married | **any time of the day**, 8:00–21:00 | on a date, mostly secluded |

Age rules for 16–17 year olds: they may court, but only each other (both under 18, gap ≤ 3 years; a new courtship with an adult never starts), and their dates are strolls, a jug at the inn or a visit – never a hideaway, never intimate. Adults court within 12 years of age.

### 3.2 How a courtship or an affair starts: a real meeting
Nobody falls in love by magic. `Sim.endConv` calls `naehe.onTalk(a, b)` after every real conversation (≥ 2 lines):
- **courtship**: two fitting singles with mutual affinity ≥ 0.25 (each ≥ 0.15): chance 50 % × affinity (0.3…1.3) per conversation, at most 30 % of the singles courting at a time. Two people who could fall in love (fitting singles) talk 5× as often when they meet and gain +0.06 affinity each from such a conversation (`pairKind`, `encounterBoost`, `SPARK` in naehe.ts); this raised courtships from 1–2 to about 3–9 a year in a village of 60–100.
- **affair**: a married person and someone they like (affinity ≥ 0.35, the cheater ≥ 0.3 for the lover): chance 3.5 % per conversation × dissatisfaction with the marriage (happy marriage → ×0.5, bad → ×1.3) × sociability (0.6…1.4) × (1.4 − conscience, at least 0.5) × affinity × (½ if the lover is married too); at most 15 % of the married adults at a time. A fitting pair of a married adult and someone they like talks 1.5× as often when they meet and gains +0.01 affinity per conversation (+0.005 in a happy marriage), so affairs come about twice as often as before: roughly 7–17 a year in a village of 60–100 (**uncommon but regular**). An affair is settled within 30 days (3.6a).
A courtship breaks up with 0.3 % per day (2 % if affinity < 0.3, 12 % if < 0.1). `marryMult` in the marriage roll: a courting pair marries 1.5× as often (after ≥ 10 days; 0.7× before), without courtship as before (1×), a person courting someone else 0.15×. At the wedding the courtship ends; a sweetheart left behind is sad (−0.2 affinity, memory, chronicle entry).

### 3.2a The daily spark and love in talks
Conversations alone are too rare to start many romances, so every village day about 6 % of the villagers who are free to feel it (16–59, no romance yet, not a priest or special figure; at least one) feel a **spark** for somebody who fits (`pairKind`, not an enemy; a content marriage rarely strays in thought): a dream, being struck by how lovely the other looked, catching themselves watching, thinking of them all day, "God told me that they think of me" (then it is true: the other gets a memory and some affinity too), and – only if both are 18 or older – a plainly told rush of desire. Under 18 only the innocent texts are used. The spark writes a memory (importance 78) for the one who feels it, adds +0.04 affinity and then counts like a real talk of the two (`onTalk`: the usual gates and rolls apply). Texts: `spark` in `server/text/naehe.ts`.
In conversations (`Sim.pickTopic`), couples and spouses turn to **love** (couples 50 %, spouses 25 %), a jealous partner to **jealousy** (70 %), and two people who could fall for each other **flirt** (30 %); this is checked before the news of the village (not in mourning). The dialogue prompt then carries the relationship (`bond`) and the tone (`server/text/brain.ts`).

### 3.3 Dates (dating and affairs): both must really be there
A couple whose pause is over (dating 1–3.5 days, affair 2–7) and who are fit (see below) rolls every 30 minutes inside its window (dating 5 %, affair 3 %, × affinity/age/mood factor). The date gets a **venue**:
- *stroll* – river, hills, meadow or the square (public; dating 3, affair 0.5 weight),
- *tavern* – a jug at the inn, from noon (public; dating 1.2, affair 0.15),
- *visit* – at one home (dating: the one with fewer residents; affair: the single person's home; much likelier if nobody is inside),
- *hideaway* – a tile far from any building (adults only; affair 2.2, dating 1; rarer in winter).
Both partners get a task `kind: "date"` (`noTalk`, activity "talking", 30–90 min, intent text "goes to meet X" / "slips away to meet X"). Whoever is free (leisure, exploring, idle, now and then slipping away from work – not priest, innkeeper, teacher) goes at once; the other goes as soon as the current task is over (`Naehe.preDecide` in `Sim.decide`). **The date is on only when both have arrived** (same building, or < 3.5 tiles apart outdoors) within 150 minutes. If only one comes, the one who waited is let down (−0.02 affinity, sadness, memory "waited but X never came").

At the meeting:
- both get a soft glow (mood +0.025, affinity +0.008, sociability satisfied, "love"); affairs add an uneasy conscience (`needs.faith`);
- both say a line (speech bubble; separate sets for dating/affair/intimate);
- a memory in the language of the venue (60 %);
- **intimacy**: only at a private venue (visit/hideaway), both 18+, nobody else inside the visited house, affinity ≥ 0.35 (dating, from the 2nd date) / ≥ 0.4 (affair): chance 35 % (dating) / 60 % (affair) × affinity/age/mood factor. Effect: mood +0.07 (affair +0.05), affinity +0.012, an always-written memory, a heart above the host house (violet for an affair), and for the observer a private chronicle line the first time ("X and Y have become lovers" / "Behind Z's back, X and Y have slept together for the first time"), afterwards 15 %.

### 3.4 Married nights (chance per night, effect, births)
Married couples are checked 21:00–1:00 every 30 minutes, **both at home in the same house**. They must not be mourning, there is no plague, storm or injury, nobody is very hungry (> 0.75), mutual affinity ≥ 0.15 and mood ≥ −0.25.
Chance per night = 0.5 × affinity factor (affinity^1.3 scaled 0.15…0.75 → 0…1) × age factor (up to 35: 1, up to 50 falling to ~0.5, then down to 0.12) × mood factor (0.3…1.2) × fatigue (0.5 when exhausted) × **1.5 if the couple wants a child** (one of them has the active life goal "a child"), capped at 0.9; at least 2 nights apart. The 30-minute checks are turned into the nightly chance (`1 − (1 − p)^(1/8)`).
Measured (150 days, fresh village): **under 25 ≈ 9 nights a month per couple, 25–34 ≈ 9, 35–44 ≈ 5, 45+ ≈ 4** (the first version managed only about 2 a month, which was far too rare; couples that are not both at home in the evening, in mourning etc. are skipped, so the real figure is lower than the chance on paper).
Effect: mood +0.07, affinity +0.012 on both sides, sociability satisfied, soft "love" – the house badge shows pink faces – and a heart above the house. Written: a memory for both (12 %), and a private chronicle line for the observer (1 %, never told).
**Births**: `birthMult(f)` in the daily birth roll depends on how often the couple was together: the nights of the last 14 days are counted (`SaveState.naehe.hist`), multiplier = 0.35 + 0.2 × nights, between 0.35 and 1.2 (3–4 nights in two weeks = the average couple, ≈ ×1.0 – the old overall birth rate); ×1.2 more if they want a child. So a young couple that is often together conceives more often, one that has been apart (mourning, quarrel, illness) hardly at all. There are **no births from dating or affairs** (no pregnancies outside marriage yet).
The same fitness test (`fit`) gates dates: dates need affinity ≥ 0.2 (dating) / ≥ 0.3 (affair), minimum age 16 / 18.

### 3.5 What is written down
Chronicle kind `love` (new in `ChronicleEntry`; label and colour in the client for en/de/pl):
- public: courtship begins, break-up, a jilted sweetheart;
- for the observer only (`Sim.addChron(…, only)`, never told by anybody): quiet nights, the secret start of an affair, the first intimacy;
- **rumours**: at a date somebody may notice – outdoors a person within 11 tiles (7 at a hideaway), at the inn another guest, at a visit a neighbour within 12 tiles. Chance: stroll 30 % (affair 40 %), hideaway 20 % (40 % if intimate), inn 15 % (affair 50 %), visit 12 %. Never the betrayed spouse's household. The entry is known to that one person only (and in their memory) and then spreads through the normal conversations (`Sim.pickTopic` → `hear`, also into the LLM dialogue prompts). Texts differ: seen walking/kissing, seen slipping into a house, seen in the act outdoors (3 versions each for dating and for affairs; three languages).
- the couple never tells it about themselves; the betrayed spouse is shielded (`mayTell`: only a close friend, 30 % of the time);
- persona line for the dialogue/decision models (`personaLine`): "courting X" / "secretly meeting X behind Y's back"; relationship labels "sweetheart"/"lover" in the detail view.
- The weekly gazette does not print `love` entries (the gossip stays at the well); the monthly report weighs them low.

### 3.6 Exposure
At every affair date: the betrayed spouse **sees it** if they are near (same building, or < 7 tiles outdoors; 60 %) or becomes suspicious (3 %); or they **hear the rumour** (`onNews` from `Sim.hear`). Then (`discover`): affinity to the cheater −0.35 (−0.45 in person) and to the lover −0.5 (−0.6), anger or grief, shame for the two, a feud entry in `drama` (`onDispute`), reputation −0.25 / −0.15, memories for all three, a public chronicle entry (kind `conflict`, "caught … together" or "has found out …") which spreads like any news. The affair is then settled the next day (see 3.6a). A lover who dies is mourned in silence.

### 3.6a End of an affair: break-up or divorce
- **Deadline:** an affair lasts 30 days at most (`AFFAIR_MAX_DAYS`). Before that it can end earlier: 0.8–2 % per day plus a ramp (`AFFAIR_RAMP` × (age/30)²), 10 % per day when affinity < 0.15, or the day after it is exposed. Older saves: affairs past 30 days are settled within 0–8 days.
- **Outcome** (`resolveAffair`): divorce chance = 0.6 + 0.6 × (bond to the lover − bond to the spouse(s)) + 0.3 if exposed + 0.15 if the spouse already hates the cheater + 0.15 at the deadline − 0.05 per child under 15 (max 3) − 0.1 × conscience, clamped 0.2…0.95; ×0.3 if the lover is not keen, ×0.6 if it ended by guilt, 0 if it faded or someone is a priest/special figure. Otherwise a **break-up**: the affair ends, the marriage goes on (an exposed cheater and spouse remember the forgiveness).
- **Divorce** (`divorceAffair`, `Sim.divorce`): both marriages end (**double divorce** if the lover was married too), the bond drops to ≤ 0, the leaver gives 40 % of their coins to the left spouse, reputation −0.2, children stay with the left spouse. A `conflict` chronicle entry with `big: true` is known to **every villager** and ranks higher in the weekly paper. The couple becomes an open courtship and the usual marriage roll takes over.
- **Housing** (`rehouse`): the cheater moves in with a single lover if there is room → both move into a free house → family or friends with room, or the inn (up to 8 guests; always possible in a village of ≤ 40) → otherwise they leave the village (`life.depart(…, "scandal")`), together if the lover is free to follow.
- **Remarriage:** for 360 days after a divorce the marriage roll is ×3 and needs affinity ≥ 0.35 (instead of 0.45), a courtship starts ×2.5 more easily from a talk. The same pair never marries again (`exSpouse`). A couple living together is no longer blocked by the "same home = related" rule.

### 3.7 Client and saves
Message `{ type: "heart"; building; secret? }` → three pink (violet if `secret`) heart sprites rise above the roof, pulse slightly, fade (≈ 5 s); size grows with camera distance. State is saved (`SaveState.naehe`: couples with their dates counters, rumour index, last married nights); the date in progress is not saved; old saves start without couples.

### 3.8 Tuning knobs (top of `server/naehe.ts`)
`NIGHT_BASE_MARRIED`, `BABY_WISH_BOOST`, `REL_MIN`, `REL_INTIMATE`, `DATING_MIN_AGE` (16), `INTIMATE_MIN_AGE` (18), `DATING_PER_TALK`, `DATING_CAP`, `AFFAIR_PER_TALK`, `AFFAIR_CAP`, `DATE_HOURS`, `DATE_SLOT_P`, `DATE_PAUSE_DAYS`, `INTIMATE_P`, `CAUGHT_SUSPICION`.

## Hooks in shared files (all `[Transport]`)
- `server/sim.ts`: 2 imports, 2 fields (`transport`, `naehe`), 1 line in `step()`, `birthMult` in the birth roll; [Romance]: `preDecide` (in `decide`), `onTalk` (in `endConv`), `marryMult`, `onMarry`, `onDeath`, `onNews`, `mayTell` (in `pickTopic`), `relKind` (detail view), `save`/`load`, `addChron(…, only)`.
- `shared/protocol.ts`: `BuildingKind` + `mine|kiln|smelter`, `SmithyView.smelting?`, messages `cart` and `heart` (`secret?`), `CartTrip`, `ChronicleEntry.kind` + `love`.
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
- No pregnancies outside marriage, no divorce, no false rumours.
- A date can pull a villager out of ordinary work for about an hour (that task's `onDone` is not run).
- The pit house sits in the narrow rocky basin at (9,44); the trees south of it partly hide it from very shallow viewing angles.
