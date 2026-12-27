# Economy – real goods instead of flat food

The owner's brief: "Food production should really happen and not as a flat amount per inhabitant. Tools have to be made, and so on."

Module: `server/economy.ts` (class `Economy`, saved as `economy` in the save state). It is the village's only warehouse and the production engine. The smithy's goods live in the same object.

## Goods

korn, mehl, brot, fleisch, fisch, gemuese, kaese · holz, bretter, stein, lehm, sand · ziegel, kalk, glas · wolle, flachs, tuch · holzkohle (alias `kohle`), erz, eisen, werkzeug, naegel (pieces), spiesse.
Aliases: `kohle`→holzkohle, `milch`→kaese.

### API for other modules

```ts
s.economy.stock(): Record<Good, number>
s.economy.has(good, n): boolean
s.economy.take(good, n): boolean   // all or nothing; a failure records the need (want)
s.economy.add(good, n, src)        // production from outside (hunting, land, …)
s.economy.demand(good): number     // open demand, shows up in the dashboard as a shortage
s.economy.need(good, n)            // register a need without taking (house upgrades, households)
```

Housing uses holz, bretter, stein, naegel, werkzeug, ziegel, kalk, glas, tuch, brot, with exactly these names.

## Food

- `s.food` remains the sum of the edible goods in rations (korn 0.75, mehl 0.9, brot 1, fleisch 1.2, fisch 1, gemuese 0.7, kaese 1.1). If foreign code changes `s.food`, `economy.step()` distributes the difference proportionally over the edible goods (`sync()`). This way all old readers and writers of `s.food` keep working.
- Every good spoils at its own rate per day (brot 3%, fisch 2.5%, fleisch 1.2%, gemuese 0.6%, kaese 0.2%, mehl 0.15%, korn 0.08%). The granary halves the spoilage of grain and flour. The flat growth of +0.15%/day in drama.ts now applies only without Economy.
- One meal is eaten according to preference and variety (brot > fleisch > kaese > fisch > gemuese > mehl > korn); the seed grain is left alone. Whoever eats a varied diet is in a slightly better mood (+0.03). Whoever always eats the same is in a worse mood (−0.04) and has the memory "Just porridge again".

## Fields through the year

The field tiles are divided into plots of at most 10 tiles. States: fallow → plowing (from day 6) → sowing (until day 100, with a penalty from day 72) → growing (grain 135 days, vegetables 100, flax 110), with weeding along the way → ripe → harvesting. 24 days after ripeness the crop starts to rot, after 60 days it is lost. In winter the fields lie fallow as stubble.

There is work only when a farmer stands on the plot. Work per tile: plowing 260 min, sowing 110, weeding 130, harvesting 360. Without tools the work runs at 35%.

Yield per tile: grain 115, vegetables 180, flax 26, each times quality. Quality depends on weeding, on the year's weather (0.82–1.12), on field laws, on fallowing (law "brache": one seventh rests, ×1.45 the year after), on the moon sowing, and on late sowing. A plague (harvest_fail) sets the standing crop to ×0.45–0.7, otherwise the stores lose 12% (30% if nothing is standing in the field).

Grain goes to the mill (miller: grain → flour), then to the baker (flour → bread, ×1.15). Hunters supply meat; fishers, berries and forest (land.ts) supply fish and vegetables. Cows in the barn give cheese, sheep wool, from which the weaver makes cloth.

## Tools and building materials

- Every working profession needs a tool (`smithy.usesTool`). It wears out, and without a tool work is 35% as fast. The smithy makes tools only from iron and charcoal (chain from smithy.ts).
- Woodcutters fell wood. When stone is scarce, they also pick up stones. The carpenter (new profession `carpenter`) makes boards from wood; the quarry from land.ts supplies stone and clay.
- Workshops (new building kinds with a 3D model and map symbol) are decided by the village council as soon as the village is large enough:
  - Brickworks `brickworks`: from 55 inhabitants, brickmaker, clay + fuel → bricks
  - Lime kiln `limekiln`: from 70, lime burner, stone + fuel → lime
  - Glassworks `glassworks`: from 90, glassmaker, sand + charcoal → glass

  The threshold drops to ×0.75 when there is already demand. Construction starts as soon as the material is there.

## Labor market

`economy.demandTable()` calculates how many people each profession needs:
- Farmers by field area
- Millers from 25 inhabitants
- Bakers one per 70 inhabitants
- Smiths one per 32 tool users
- Woodcutters
- Carpenter from 30 inhabitants
- Hunters, healers one per 40 inhabitants, weavers, merchants, scholars, guards
- Workshop professions as soon as the workshop stands

Shortage professions are preferred. When someone comes of age, they choose their profession by `pickJob` (life.ts/sim.ts comeOfAge, immigration). Oversubscribed professions get no apprentices (`jobDemand` −2).

Retraining: Daily (with a large surplus) or every 3 days a worker from an oversubscribed profession is asked (Jeff `chooseLater`, with a rule as fallback). The chronicle reports this at most every 12 days. Farmers are never pulled away.

## Visible

- Overview: box "Stores & Economy" (`client/economy.ts`, `#dashEcon`) with rations per head, range in days, harvest, stores by group with ± compared to yesterday, a bar of the field states, professions (present/needed) and shortages.
- Fields: The protocol newly has `Stats.economy.fields` (one character per field tile, row by row). The client colors the tiles accordingly: plowed brown → green sprouts → tall/green → golden → overripe/rotting → stubble.
- Map: Workshops as symbols, building labels Brickworks/Lime Kiln/Glassworks.
- Chronicle (with cooldowns): first sowing, first flour/bread/boards, harvest brought in (rich/poor), bread shortage (30 days), tool shortage (30 days), retraining (12 days), council decisions and construction of the workshops.

## Changed files

New:
- `server/economy.ts`
- `client/economy.ts`
- `client/three/models/workshops.ts`

Changes (all marked `[Economy]`):
- `server/sim.ts`:
  - import, SaveState, field
  - indexWorld → onWorldChanged
  - Shirts/hats of the new professions
  - workplaceFor, workTask
  - eat → economy.eat
  - step → economy.step (old flat spoilage removed)
  - updateNeeds: flat eating by farmer and baker replaced by economy.work
  - daily → economy.daily
  - comeOfAge → pickJob
  - harvest_fail → blight
  - stats, save, load
  - populate: 2nd baker → hunter, 2nd merchant → carpenter
- `server/smithy.ts`: goods via economy, tools for all professions, toolMult 0.35 without a tool, migration
- `server/life.ts`: jobDemand → economy, immigration pickJob, hunting loot as meat (×0.6)
- `server/land.ts`: food sources as real goods, quarry supplies stein/lehm
- `server/drama.ts`: granary growth only without Economy
- `server/speech.ts`, `client/labels.ts`: profession names
- `shared/protocol.ts` (additions only): BuildingKind brickworks/limekiln/glassworks, Job carpenter/brickmaker/limeburner/glassmaker, `Stats.economy?: EconomyView`
- Client:
  - `client/ui3d.ts`: dashboard, map symbols, KIND labels
  - `client/main3d.ts`: setFields
  - `client/three/scene.ts`, `client/three/props.ts`, `client/three/api.ts`: field states
  - `client/three/buildings.ts`: workshop models
  - `client/three/people.ts`, `client/three/people-look.ts`: tool and hat of the new professions
  - `client/style3d.css`

## Tests (offline, AI off)

See the section "Results" below. Run with the test runner `scratchpad/wirtschaft/off.ts` (fresh world or copies of saves). The real `data/world.json` was not changed.

## Known gaps

- Wagons (transport.ts) do not carry grain or bread; the flow of goods is abstract (one warehouse).
- Workshops are placed through private helpers of transport.ts (cast). If anything changes there, `placeWorkshop` must be updated.
- The old world (year 42, 401 inhabitants) is not tuned for the new economy. It runs without crashing and retrains smiths, but goes hungry briefly in spring (grain purchases).
- Fish spoils quickly, so there is rarely much fish in the warehouse.
- Cloth is produced only in small amounts (wool from 6 sheep, flax only with weavers).

## Results (offline, AI off, fresh world with 50 inhabitants, 450 days, seeds 1337/4242/99)

Rations per head (mean over 5 runs):

| Point in time | Rations per head | Remark |
|---|---|---|
| Spring Y1 (day 30) | 130–155 | |
| Summer Y1 (day 90–150) | 20–100 | Low before the harvest, the council's grain purchases bridge it |
| Autumn Y1 (day 180–210) | 200–390 | Harvest from about day 150–180 |
| Winter Y1 (day 270–330) | 100–290 | |
| Spring Y2 (day 360–420) | 23–160 | |

- Harvest in the first year: 10–21 thousand grain and 6–11 thousand vegetables, lost 0.
- Deaths from hunger: 0 in 4 runs, 1 isolated case in 2 runs (with a full warehouse, no hunger spiral). Rationing on a few days at most.
- Population: 50 → 59–86 after 450 days. The population control is done by the housing module.
- Professions at the end (example with 86 inhabitants):

  | Profession | Count |
  |---|---|
  | Farmers | 13 |
  | Woodcutters | 4 |
  | Merchants | 3 |
  | Smiths | 2 |
  | Scholars | 2 |
  | Miller | 1 |
  | Baker | 1 |
  | Hunter | 1 |
  | Carpenter | 1 |
  | Brickmaker | 1 |
  | Weaver | 1 |
  | Healer | 1 |

- The brickworks stands from about day 250–330, the lime kiln after that. The glassworks came in 2 of 5 runs (from 90 inhabitants or on demand).
- The warehouse stays limited (sale above caps): holz ~550, bretter ~70, stein ≤400, ziegel ~80, naegel ~400, werkzeug 1–5. The average tool retains 70–95% of its condition.
- Emergency retraining: If baker, miller, smith or woodcutter is unfilled, the least-needed profession gives up a person. Before, the baker could die off, and then the bread was missing.

Old saves:
- `backup-pre-haeuser` (year 5, 79 inhabitants), 120 days: no crash, 0 deaths from hunger, harvest continues (fields from the save count as sown).
- Live copy (year 42, 401 inhabitants), 90 days: no crash, 0 deaths from hunger. Smiths become carpenters, bakers, hunters, guards etc. (41 → 23 smiths in 90 days). Grain purchases are necessary.
- Test server on port 8461 with AI (Jeff): no runtime errors, retraining via Jeff, dashboard and fields checked in the browser.
