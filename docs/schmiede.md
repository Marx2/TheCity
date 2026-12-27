# Smithy & production chain (tier 1): server/smithy.ts

Chain: The **charcoal burner** burns charcoal from wood in the charcoal stack. **Miners** hew ore in the ore mine.
The **smith** smelts iron from it in the bloomery and forges tools, nails/fittings and spears.
Everything lives in `server/smithy.ts` (class `Smithy`, `sim.smithy`). The shared files contain only small hooks, marked `[Smithy]`.

## API for other modules (e.g. server/houses.ts)
```ts
const sm = (sim as any).smithy;
sm?.have?.("naegel")        // number: stock (nails in pieces)
sm?.take?.("naegel", 150)   // boolean: true = deducted. false = not enough; then nothing is deducted and the need is noted, the smith preferably forges nails
sm?.toolMult?.(agent)       // 0.86..1.14: tool factor for work output (1 for professions without a tool)
sm?.wear?.(agent, 0.01)     // wear the tool down additionally
sm?.huntBonus?.(n)          // drama.ts wolf hunt: +0..0.16 chance of success through spears
```
- Goods: `"holzkohle" | "erz" | "eisen" | "werkzeug" | "naegel" | "spiesse"`.
- Nails are counted in pieces. Rules of thumb: building a house about 150, a repair about 40. One iron yields 60 nails.
- Starting stock for old saves: 6 charcoal, 3 iron, 1 tool, 300 nails, 3 spears.

## What was built
**Charcoal stack**
- The site is found automatically: open ground at the forest edge near the woodcutter's hut, at a distance from buildings. In the live state it is at tile (5,25).
- Procedure:
  - Stacking phase (*schichten*): charcoal burners cut billet wood (2.6 wood per hour × tool), woodcutters occasionally deliver 5 wood each.
  - At 60 wood the stack is lit. Burning phase (*brennt*): 5 to 7 days.
  - Cooling phase (*kuehlt*): 1 day.
  - Afterwards the charcoal burner breaks the stack open. Yield: 0.5 charcoal per wood, so about 30 baskets.
- Night watch: A charcoal burner keeps watch at the stack from 20:30 to 22:30 and then sleeps in the charcoal burner's hut next to it.
- Fire risk per night: 0.6% with a watch, 7% without. A fire destroys about 65% of the charcoal and goes into the chronicle via `addChron`.

**Ore mine on the rocky slope**
- The site is a rock face in the SW rock massif (tile (11,42), entrance (11,43)). It was chosen because the land module has not yet explored the quarry at the rocky outcrop (109,83) and it lies too far away.
- Yield: 0.27 ore per hour × tool × skill.
- The work is tiring (−0.07 energy per shift).
- Accidents: 0.35% per shift of 100 minutes. Consequences: `drama.injured` for 3 to 8 days, fear among friends, a `story` entry.
- Miners cart ore to the smithy (carried item `ore`).

**Forge**
- Smelting: 2 ore + 2 charcoal yield 1 iron.
- Forging: 1 iron + 0.5 charcoal yield 1 tool, 60 nails or 2 spears.
- Order of jobs:
  1. open orders
  2. spears when wolves are about
  3. nails when scarce or below 200 pieces
  4. small stock
- Without iron the smith mends worn tools. This brings them to 0.55 at most, never to "new".
- As long as there is no ore of our own, a merchant brings 2 iron from the town every 6 days for 18 coins (smith and treasury pay).
- Surplus above the maximum stocks goes to outside merchants (coins for smith and treasury).

**Tools**
- Applies to farmers, woodcutters, miners and charcoal burners. Condition 0..1, hardened 1.15.
- Wear: 0.005 per workday, hardened ×0.6.
- Effect: factor `0.86 + 0.24·q` on farmer yield, felled wood and ore.
- Ordering: below 0.3 the household orders a new tool. The smithy issues orders and heavily worn tools (below 0.45), at most 3 per day. Price: 6 coins to the smith.
- **Oak bark**: If a living smith is convinced of the law "eichenrinde" (knowledge.ts), hardened tools are made. The first time is recorded in the chronicle via `addChron`.

**Spears**
- `drama.huntEnd` raises the chance of success of the wolf hunt by up to 0.16.
- In 35% of hunts a spear breaks.

**Village council**
- Motion "smithy_meiler" (40 coins from the treasury): when charcoal is below 10 or the tools are on average below 0.6.
- Then motion "smithy_grube" (90 coins), at the earliest 8 days after the stack motion and only with iron below 6.
- Priority 4 while iron is missing, otherwise 3. The proposer is the best smith.
- After a rejection, it is not asked again for 45 days.

**Workforce**
- Target: 1 charcoal burner once the stack stands (2 with charcoal shortage and an open mine). 1 miner once the mine is open (2 with ore shortage).
- Recruited only from professions with a surplus: woodcutters above 2, farmers above 18% of the inhabitants, merchants above 2, weavers above 1. Age 17 to 50, no apprentices, no injured.
- The most suitable person is asked (temperament). **Jeff decides** via `ai.chooseLater` (yes/no). Without the AI the rule applies: yes with the probability of suitability. Whoever declines is not asked again for 60 days.
- Downsizing: With a full warehouse (ore above 20 or charcoal above 30) the second worker goes back to their old profession. With scarce rations (`land.ration > 0`) the new workers go back to the field (miners first), and for 30 days nobody is newly hired.

**Chronicle**
- `addChron` (once or rarely): first stack, first charcoal, first ore, first iron of our own, hardened tool, stack fire, hirings.
- `story` with cooldowns: new stack fire (20 d), charcoal drawn (25 d), new tool per person (30 d), request for a tool (40 d), mine accident (20 d), iron purchase (45 d), motion (30 d), return to the old profession (30 d).

**Client**
- Overview: box "Smithy & Goods" (`client/smithy.ts`).
- Person panel: line "⚒ Scythe: worn" with a bar.
- 3D (`client/three/smithy3d.ts`):
  - Charcoal stack: woodpile, then earth dome with turf and smoke, embers during a fire. Plus charcoal burner's hut and woodpile.
  - Ore mine: adit mouth with timber door frame, boulders, ore heap, mine cart.
  - Sparks at the anvil while a smith is working.
  - `people.ts`: carried items ore basket and charcoal sack, pickaxe and shovel, miner's hood and charcoal burner's cap.

## Hooks in shared files (all `[Smithy]`)
- `server/sim.ts`: import; `SaveState.smithy`; field `smithy`; shirt colors and hats; `workplaceFor`; `decide` (`smithy.preDecide` after `life.preDecide`); `workTask` (after land); farmer yield `* this.smithy.toolMult(a)`; `daily`; `stats.smithy`; `detail`; `save`/`load`.
- `server/drama.ts` `huntEnd`: spear bonus (one line, in try/catch).
- `shared/protocol.ts` (additions only): Job `charcoaler|miner`, carrying `ore|charcoal`, `Stats.smithy?: SmithyView`, `AgentDetail.werkzeug?`.
- `server/speech.ts` (job labels: charcoal burner, miner; m/f), `client/labels.ts`, `client/sprites.ts` (carry colors).
- `client/ui3d.ts` (3 lines), `client/main3d.ts` (3 lines), `client/style3d.css` (`#dashSmithy`), `client/three/people.ts`.

## Test (offline, AI off, 120 days from the live state year 5 day 156)
| | Seed 1 | Seed 2 | Seed 3 | Seed 4 | Seed 3 without smithy |
|---|---|---|---|---|---|
| Inhabitants (start 78) | 83 | 83 | 84 | 81 | 81 |
| Food day 120 (start 2759, minimum) | 29,512 (2644) | 28,812 (2641) | 27,258 (2666) | 25,262 (2630) | 25,902 (2666) |
| Stack / mine | yes / rejected | yes / yes | yes / yes | yes / yes | – |
| Fires, charcoal total | 0, 60 | 0, 173 | 1, 188 | 0, 149 | – |
| Ore / iron smelted / iron bought | 0 / 0 / 34 | 105 / 37 / 14 | 128 / 49 / 8 | 106 / 38 / 14 | – |
| Tools made / issued | 22 / 20 | 26 / 21 | 27 / 21 | 25 / 22 | – |
| Nails made / taken (houses) | 720 / 590 | 420 / 310 | 840 / 580 | 720 / 500 | 0 / 300 (then empty) |
| Tools on average (start ≈0.6) | 0.99 | 0.93 | 0.94 | 0.95 | 0.57 |
| Charcoal burners / miners (peak, at the end) | 1/0, 1/0 | 2/2, 1/1 | 2/2, 1/1 | 2/2, 1/1 | – |
| Farmers / woodcutters at the end (start 16/4) | 16/3 | 15/3 | 16/3 | 16/3 | 16/5 |

Night watches after the conversion to the charcoal burner's hut: 40 of 40 and 31 of 31 nights guarded. Mine accidents: 0 to 1 in 120 days.
Typical timeline: stack motion on day 1, accepted after about 12 days, first charcoal after about 22 days, mine and first iron of our own after about 30 to 40 days.

Live copy on port 8442 with Jeff and LLM: about 7 village days without errors from the module. The LLM timeouts in the log come from the shared vLLM.
Screenshots: `/tmp/claude-1001/s/436387090875/scratchpad/schmiede/{meiler,pit,dash,panel}.png`.
Scripts: `offline.ts` (tuning), `scenario.ts` (forcing stack and mine, saving and loading, old save, take/have), `ui.ts` (overview and panel).

## Known gaps
- Tier 1 still has no wood as a good. The woodcutter yield counts only as stack wood.
- Construction helpers wear their tools only when houses.ts calls `wear()`.
- The ore mine lies at the SW rock massif ("rocky slope") and not at the distant rocky outcrop.
- Stack and mine are not `Building` objects. They block no tiles and have no building panel. In the client they are drawn only from `stats.smithy`.
- With full stocks the chain is oversaturated (ore 30, iron 12 to 14). The downsizing to 1+1 workers takes effect, but only after about 20 days.
- The Jeff decision when hiring ran only in the live copy. Whether someone was actually hired via Jeff there has not been checked individually.
