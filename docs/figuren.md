# Special Figures

Four special figures arrive one after another as strangers in the village. Each has its own job, an extreme temperament and its own "impulses", which Jeff decides (with a rule-based fallback). All the code is in `server/figures.ts`; all other files only get small hook lines marked `[Figures]`.

| Figure | Name | Job | In brief |
|---|---|---|---|
| Chaotic | Veit Haberkorn (m, 31) | Juggler (`juggler`) | Whirlwind, not evil; rumors, drinking bouts, races, pranks, children's outings, nonsense ideas, fool's motions, matchmaking/wedge-driving, gifts |
| Philosopher | Severin Hagedorn (m, 52) | Philosopher (`philosopher`) | uncomfortable questions (sharing, authority, conscience, strangers, novelty), loosens beliefs, shakes consciences, argues with the priest, letters to the editor, council speeches |
| Mathematician | Konrad Eichler (m, 44) | Master of reckoning (`mathematician`) | counts and measures, makes experiments before witnesses more reliable, refutes superstition, forecasts from the real state, grain-purchase and levy motions; aloof |
| Esoteric | Selma Wendrich (f, 38) | Stargazer (`mystic`) | pendulum, stars, moon herbs; invents new superstitions at runtime, sells amulets, well-blessing motion, mocks the church and the master of reckoning |

Angel and demon are **not** built here. A new figure only needs an entry in `FIG_DEFS` and `KINDS`, an `xxxAct` branch and weights in `options()`.

## Flow
- **Arrival:** Old saves without a `figures` entry schedule the juggler in 2–4 village days, the others in random order 14–28 days apart. Measured from the live state: juggler on day +3/4, the others between +21 and +71. For lodging an empty house is taken; otherwise a host with an open heart, otherwise the inn. After that `life.ensure`, `ai.stranger`, `drama.onArrival`, a chronicle line and first impressions among the villagers follow.
- **Strangers forbidden** (`drama.strangersAllowed()` is false): The village council is asked "May X settle even though strangers may no longer stay?" (ext `einlass`). If the answer is no, the arrival is postponed by 20–40 days and asked again. The scenario test checked this: accepted at 21:16, then moved in.
- **God mode:** Group "Special Figures" with 4 buttons (`fig_chaot`, `fig_philosoph`, `fig_mathematiker`, `fig_esoteriker`). If the figure is already there, no duplicate is created, only the chronicle line "… is already in the village".
- **Impulses:** Each figure has an impulse every few days. `options()` supplies the rule weights from the village state. The juggler rolls pure whim in 35% of cases; otherwise `ai.askChoice` decides (persona plus situation), with the rule as fallback. At most one council motion per figure every 30 days.
- **Everyday life** (`decide` hook): juggling (small income), tinkering, philosophizing in front of the inn and on the square, measuring fields and scales (with a chance of false weights, which triggers a feud with the merchant or miller), amulets, pendulum, moon herbs. The master of reckoning goes to ongoing experiments.
- **Listening** (`hear` hook): With the philosopher the listener is "loosened" for 4 days, with 60% less effective stubbornness; rarely is their conscience shaken. With the juggler the closeness to chaos rises; above a threshold, temperament and beliefs drift slightly (capped at 0.15). The stargazer enchants the fearful and unhappy. The master of reckoning comes across as cool.
- **Camps:** Fans and opponents follow from the relationships. If there are enough opponents of the juggler (≥ 6 and ≥ 25% of the fans, or reputation < −0.25; at the earliest 20 days after arrival; 45 days apart), an opponent moves for **banishment** in the village council (ext `verbannung`, on yes `drama.depart(…, "verbannt")`). Skeptics and devout churchgoers slowly turn against the stargazer, keepers become fond of her. The priest preaches against the figures on Sundays.
- **Council speeches:** In `councilTally` each figure present recommends yes or no, fitting their character. This shifts the leanings of their followers; a story "ratsrede" is created.
- **Superstition:** The stargazer invents new hypotheses `eso_<key>`: 10 false and 3 true herb effects (St. John's wort, willow bark, chamomile), with a 12% chance of a true one. They are stored in `figures.hyps` in the save and re-registered in `HYPS`/`HYP` on loading. The master of reckoning sets the success probability of an experiment before witnesses to 0.97/0.03 instead of 0.88/0.07 and refutes the most widespread false belief with numbers.
- **Forecasts:** The master of reckoning calculates from the 7-day trend of the stores, the population and the season: "The stores won't last until spring". If it is tight, he moves for a grain purchase (ext `kornkauf`). This goes through the grain wagon from `land.ts` (`extMotions.land_korn.apply`), so that nothing is ever bought twice; price 0.4 as there. If the burden is distributed unfairly, he moves for a lower levy (ext `abgabe`). Forecasts are checked afterwards; if one comes true, a story "The master of reckoning was right" is created.
- **Village gazette:** `newspaper.publish` calls `figures.leserbrief(issue)` and appends an article of type `meinung` ("Letter to the editor – …"). The philosopher writes most often; letters answer one another ("In reply to the letter from … in the last issue"). On Sundays a single LLM call optionally words a letter freely.
- **Panel:** `detail()` returns `figur {kind,title,wesen,fans,foes}` (badge "★ Title", nature line, followers and opponents) or, for ordinary villagers, `figurLager` (camp keywords, e.g. "carries an amulet").
- **Persona:** `persona.ts` appends `figures.personaLine(a)`. For the figures this is their persona, for others their attitude toward the figures.
- **Appearance** (`client/three/people.ts`): Juggler with a two-pointed jester's cap with bells, yellow apron and balls. Philosopher with a broad gray traveling hat, a cowl with a rope belt and a walking staff. Master of reckoning with a black beret, white collar and reckoning board. Stargazer with a tall pointed hat with a golden moon, a star-patterned shawl and a pendulum.

## Changed files (hooks, all marked `[Figures]`)
- `server/figures.ts`: **new**, all the logic.
- `server/sim.ts`: import; `figures?` in SaveState; field `figures`; shirt colors for the new jobs; hooks in `decide`, `hear`, `step`, `daily`, `god`, `detail`, `save` and `load`.
- `server/drama.ts`: QKind `"ext"`; `Question.ext/arg/by`; `ExtMotion`; `extMotions`, `motion(q)`, `hasMotion(ext,key?)`; ext cases in `qText`/`lean`/`applyVote`; in `councilTally` the call `figures.councilSpeech`. In addition a small safeguard: a tax question without effect ("from 0% to 0%") is no longer put forward. `land.ts` uses the same ext interface.
- `server/knowledge.ts`: `finishExperiment` uses `figures.experimentOdds(...)` with the default 0.88/0.07.
- `server/newspaper.ts`: `figures.leserbrief(issue)` in `publish()`.
- `server/ai/persona.ts`: one additional line for `personaLine`.
- `server/speech.ts`: JOB_DE entries. `server/main.ts`: `FIG_GODS` in `GODS`.
- `shared/protocol.ts` (additions only): new job values, `AgentDetail.figur?`, `AgentDetail.figurLager?`, 4 GodEvents.
- `client/labels.ts`: job names m/f. `client/figures.ts` (**new**): god buttons and `renderFigur`. `client/ui3d.ts`: import, god group and `renderFigur(d)`. `client/three/people.ts`: hats, clothing, props.

## Tuning (offline, AI off, 120 village days from the live state year 5 day 79, 3 seeds, compared without figures)
With figures all seeds run through without a crash; the save/load round trip is ok; 120 days take about 27–31 s.

| | without figures (seed 0/1/2) | with figures (seed 0/1/2) |
|---|---|---|
| Population (start 71) | 79 / 74 / 73 | 77–80 / 81 / 77 (min. 71) |
| Diversity of beliefs (mean of the SDs, start 0.403) | 0.424 / 0.400 / 0.407 | 0.409–0.427 / 0.406 / 0.407 |
| Spread of false superstitions (start 0.070) | 0.054 / 0.058 / 0.057 | 0.022–0.031 / 0.028 / 0.038 |
| Mean stubbornness (start 0.539) | 0.539 / 0.538 / 0.513 | 0.49–0.50 / 0.48 / 0.47 |

With figures, the mean beliefs shift toward novelty and strangers (+0.05) and away from authority (−0.05).

**What the figures did (typical seed):**
- **Juggler:** about 7 rumors (true, reconciliation or wedge), 3–5 races, 2–5 binges, 2–4 pranks on the priest (feud Franz Wolf against Veit, lvl 1–3, once with a brawl), 3–6 children's outings (a child gets lost and is found again), 4–11 nonsense ideas (one of them led to a real find and new land), 2–3 fool's motions, matchmaking, 3–7 gifts. Around 300–450 chaos-drift steps among followers. Fans 24–26, opponents 4–8.
- **Philosopher:** 5–9 disputations, 3–7 one-on-one conversations, 2–4 quarrels with the priest (feud Wolf against Severin "about God and conscience", up to lvl 2), 2–3 letters to the editor, council motions (poor relief, refuse the levy), 6–10 conscience shakings, several thousand loosening-drift steps.
- **Master of reckoning:** 2–8 refutations, 2–6 forecasts, 3–7 measurements (3–5 false weights discovered, feud with Pichler), 11 experiments counted, grain-purchase motion, levy motion, 2–5 letters to the editor. Reputation around 0, opponents 2–5: difficult, as intended.
- **Stargazer:** 3–5 new superstitions per run. Examples: "The pendulum detects bad water" (4–8 believers), "Silence at shooting stars brings luck" (13), "A full-moon bath grants blessing with children". In seed 0 the true "Chamomile steam against children's cough" was once among them, with 21 convinced. In addition 60–70 amulets, 2–8 fortune tellings, rituals and mockery. Fans 22–26, opponents 5–9. Feuds with the priest (up to lvl 3) and the master of reckoning ("about numbers and stars", up to lvl 2). In seed 0 she married and had a child.

**Village council votes caused by the figures (examples):**
- Grain purchase by the master of reckoning via the grain wagon: 2125 coins for 5313 rations, accepted 32:13 and 22:19.
- Banishment of the juggler: moved 1–2 times in every run, rejected with 19:21, 17:24, 14:28, 12:29 and 11:30. In the scenario with a forced rejection he was banished (35:4).
- Fool's motions: monthly fool's festival accepted 35:9 and 28:9; "the miller's donkey as honorary member" accepted 26:19; abolish the levy accepted 24:13.
- Well blessing (30 coins to Selma): accepted 24:17 and 28:15.
- Lower the levy according to the master of reckoning's calculation: accepted 34:10. Refuse the levy (philosopher): accepted 27:17 and 26:18.
- In addition, almost every council has council speeches: "Veit Haberkorn campaigned mostly in favor …", "Selma Wendrich against …".

## AI run (Nemotron via `ai.dialogue`, figures summoned by god button)
- Severin to the priest: "Wolf, you preach of punishment, but where is the justice when hunger takes one?" and "And whoever prays and still goes hungry – does he not have enough faith?"
- Severin about a found purse: "But to whom does it truly belong?" and "And if the owner herself lies in the dust? Does your conscience not speak then?"
- Severin to Paul: "River? Or dam that breaks when the pressure gets too great?"
- Konrad to Selma: "I counted twenty nights. Always the same. Not once did it move before I looked." Selma answers: "Then keep counting. But the village swears by the sign."
- Konrad to Paula: "A wise man hoards so that tomorrow someone still eats …"
- Selma to the priest: "The signs in the sky are clear. You only preach what you see." and "To be right and to be right – those are two different pairs of shoes."
- Veit to the priest: "Franz, you upright monk. You stare into your Bible, but the world has long since moved on." and "New ideas bring progress, or we will soon starve."

## Known gaps
- Nemotron occasionally swaps the roles of A and B. This is down to the general dialogue system in `brain.ts`, not to the figures.
- Letters to the editor are templates with variants; only on Sundays at most one LLM call words a letter freely.
- Juggler and stargazer accumulate 250–480 coins (village funds about 330).
- The questions "May X stay?" from `drama.onArrival` can also reject a figure. In seed 2 the master of reckoning had to move on (18:19); that is intended.
- For a figure, the normal departure out of unhappiness is switched off: they only leave through banishment, council decision or death.
