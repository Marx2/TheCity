# Life (server/life.ts): life goals, arrivals/departures, apprenticeship, festivals, money & envy

## What was built
- **Life goals** (`a.life.goals`, 1–2 per person from age 14): familie (woos a specific person, proposal, wedding), kind (child), haus (buy an empty house or build: building plot, building site, friends help, topping-out feast, new building including path; clients get a new `init` message), meister (skill 0..1, one master title per craft, master's examination), reich (wealth), entdecken (discover; uses `knowledge.ts` read-only: `observe`, `convinced`), ansehen (standing), rache (revenge; feud strength from `drama.feuds`, otherwise from `a.rel`; agitation, confronting, reconciliation), fromm (piety; prayer/alms, then pilgrimage), welt (world; leaving or staying in the end).
  In their free time Jeff decides with `AIBrain.choose` between a step toward the goal and ordinary leisure; without AI the rule applies. Reached goals bring joy, mood, a memory and a chronicle entry. Failing or giving up makes people bitter.
  Friction: two court the same person, quarrel over the last empty house, master's examination, “won't give up the title”.
- **Arrivals**: every 28–52 days (more often below 45 inhabitants, less often above 70, never from 80), alone, as a couple or as a family with 1–2 children; partly extreme temperament and extreme beliefs; job according to need, often a new one. Lodging: empty house, host family (whoever is open toward strangers) or inn (then with a house goal). Respects `drama.strangersAllowed()` and calls `drama.onArrival`.
  **Departures**: after 25 unhappy days (Jeff decides in the background) or through the goal “welt”; at most one per 30 days and only with more than 48 inhabitants. Close ones mourn. Those who left have `alive=false` and `cause="weggezogen"`; the client shows “→ moved away”.
- **Apprenticeship**: Children from 14 (young farmers between 15 and 19 also retroactively) choose among the four best jobs according to village need and aptitude, Jeff decides. The master is the title holder or the most skilled. Plus a dowry from the parents; at the end “journeyman”.
  New jobs: **healer** (gathers herbs, nurses the sick, the old and the grieving; `hazardMult` lowers mortality risk, more with real healing knowledge), **hunter** (food from the forest, more in winter), **weaver** (cloth and sales: money flows from the rich to the weaver), **night watchman** (rounds 21–5 h, sleeps in the morning; `life.nightWatch()` supplies 0..0.7 protection against drama/theft/fire).
- **Festivals & joy**: spring festival (day 30), summer festival (150), harvest thanksgiving (200), church consecration festival (250), festival of lights (320), each in the afternoon. Wedding feast on the following day (guests: family and friends) with dowry, christening feast after births, good harvest.
- **Surnames**: at a wedding the bride takes the husband's surname (`Sim.takeHusbandName`) and gets a memory. It is skipped if either spouse is a special figure, if the husband has no surname, if the surnames already match, or if the new full name is already taken by a living person. Children take the father's surname (`Sim.birth`), falling back to the mother's if he has none. Seeded and immigrant couples already share a surname. Divorce does not restore the maiden name.
  Mood: `moodBonus = content + joy − bitter` (capped to −0.35..0.6) plus mild summer evenings. `content` is calculated daily from partner, children, friends, housing situation, goal progress, poverty and envy. `joy` and `bitter` come from events and fade away.
- **Money outflow & envy**: daily purchases (0.22 %, the rich an additional 0.3 % luxury; 40 % go to traders, weaver, baker or smith, the rest leaves the village), festival and wedding costs, house purchase (flows into `sim.treasury`) and house building, weekly alms of the generous, donations.
  Envy: large wealth differences among acquaintances lower the relationship, depress satisfaction and lead to whispering. The drama module splits up the inheritance (inheritance dispute).

## Hooks in shared files (all marked `[Life]`)
- `server/sim.ts`: import; `Agent.life`; `SaveState.life`; field `life`; shirt colors and hats for the new jobs; `workplaceFor`; in `decide`: `preDecide` (before sleeping) and `freeTime` (before `ai.leisure`); `workTask`; `moodBonus` in the mood target; `daily`; `hazardMult`; `onMarry`; `onBirth`; `onDeath`; `detail` (`goals`, `lifeNotes`); `save`/`load`.
- `shared/protocol.ts`: job values `healer|hunter|weaver|watchman`, `GoalView`, `AgentDetail.goals?`/`lifeNotes?` (additions only).
- `server/ai/brain.ts`: `choose()` (with pause) and `chooseLater()` (background, own budget `lifeBudget` 0.5/s).
- `server/ai/persona.ts`: line with the life goals.
- `server/speech.ts`, `client/labels.ts`: job names.
- `client/three/people.ts`: bow, lantern, spindle and basket; hats (hunter's hat with feather, headscarf, wide night watchman's hat, weaver's cap) and aprons.
- `client/three/scene.ts`: marker “→ moved away”.
- `client/index3d.html`, `client/ui3d.ts`, `client/style3d.css`, new `client/life.ts`: section “Life goals” in the person panel.

## Tuning (offline, 120 village days from the live save, without AI, 3 seeds)
| | Start | Seed 1 | Seed 2 | Seed 3 |
|---|---|---|---|---|
| Inhabitants | 59 | 64 | 68 | 65 |
| Avg. mood (sd) | 0.12 (baseline after 120 d: 0.13) | 0.49 (0.20) | 0.36 (0.29)* | 0.49 (0.19) |
| Gini (from 15 y.) | 0.476 (baseline after 120 d: 0.452) | 0.384 | 0.408 | 0.377 |
| Coins total | 23 120 (baseline: 26 284, growing) | 16 533 | 14 863 | 17 528 |
| Goals reached / failed / abandoned | | 14/2/2 | 17/5/1 | 15/3/5 |
| Arrivals (persons) / departures | | 3 (4) / 0 | 3 (6) / 0 | 3 (6) / 1 |
| Apprenticeships / festivals / wedding feasts | | 2 / 2 / 1 | 2 / 2 / 1 | 2 / 2 / 1 |

\* Seed 2: failed harvest from the drama module, food at 0, mood drops (intended spread).
The money supply declines, also because of drama (levy, tax collector). If it falls too far in the long run: lower `dailyMoney` (0.0022).
Test scripts: `/tmp/claude-1001/s/436387090875/scratchpad/life/offline.ts`, `/tmp/claude-1001/s/436387090875/scratchpad/life/scenario.ts` (house building, arrival, departure, saving and loading).

## Known gaps
- The night watchman only has an effect once drama queries `sim.life.nightWatch()`. Hunters do not automatically feed into drama's wolf hunt (`life.hunters()` is ready).
- A house construction rebuilds the world in the client via `init` (brief scene reload, rare).
- In the relationships part of the panel, those who moved away appear with “†”, because `detail()` lists them as not alive.
- Only briefly tested with Jeff: `chooseLater` (apprenticeship choice, answer ≈ 1.7 s) and the server on port 8442 (2 min, no errors). The goal decision via `choose` only applies at 1–10× speed; above that the rules decide.
