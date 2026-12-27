# The Being – a higher being and its altar

Modules: `server/wesen.ts` (logic), `client/wesen.ts` (UI), `client/three/wesen3d.ts` (effects), `client/three/models/altar.ts` (models).

## Idea
The Being has no body and no morality of its own. It can only be seen in its effects. It mirrors and amplifies what the village wishes for. Its `macht` (power, 0..2) grows through visits, prayers and real offerings and slowly declines without worship.

## Course of events
1. **Inkling** (`unbekannt` -> `geahnt`): The curious, the grieving or the pious sense “something at the forest edge” at night or while roaming about. Gossip (`onHear`) only makes others *aware* (faith up to 0.3). Whether someone really becomes a believer (from 0.4) is decided daily by `convert()`: The rate grows with the number of believers, speeds up after miracles and oracle words, and slows down at about 30 % of the villagers. There are doubts, apostasy (whoever no longer goes to the altar) and counter-speech from the pious and from skeptics. Each person's faith (`glaube`) is saved.
2. **Altar**: From max(5, 7 % of the adults) believers, the village council votes on an Ext motion `wesen_altar` (Jeff votes as with other motions; the priest is against). If the council drops the motion, it is brought up again soon. After 2 rejections the believers build anyway. The site lies 11–26 tiles from the village square at the forest edge or on a rise (2x2). Construction consumes real goods from the economy and the believers' working time.
   Stages: 1 pile of stones (25 stone), 2 shrine (25 wood, 10 boards, 20 stone), 3 altar (70 stone, 15 boards, 10 wood), 4 temple (160 stone, 50 wood, 30 boards; needs a second village council resolution `wesen_tempel`).
3. **Worship**: Believers go to the altar in their free time, pray, light candles and sacrifice food from their stores or coins. Jeff decides via `chooseLater` *what* they wish for. The options arise from circumstances, needs, feuds, grief and envy. If Jeff is unavailable, weighted rules apply. Bartimäus whispers dark wishes. Raffael warns (askNoul, rule: conscience). The priest preaches against idolatry, and quarrels arise between believers and churchgoers (reputation, relationships, conflict entries). The wishes end up weighted in the wish pot.
4. **Miracles** (`maybeMiracle`, daily): The strongest wish is granted. Miracles of the same kind within 60 days become rarer. Small miracles occur at the earliest every 8 days, big ones only at power ≥ 0.7 and at the earliest 30 days after the last. Miracles are double-edged:
   Rain (can become a flood as a big miracle), harvest, healing (someone else falls ill for it), end of the plague, child (birth after 20–45 days, twins), wealth (envy), love (jealousy, marriage), peace, protection from wolves, blessing, revenge/misfortune/punishment (injury, fire via `drama.fireEvent(haus)`, death via `sim.die`. A curse can fall back on the one who wished it).
   Brakes: at most 1 dead per miracle, no deadly miracle below 40 inhabitants, at most 1 big miracle per 30 days. Blessing and curse change the mortality risk via `hazardMult`.
5. **Oracle**: On the last day of each season, believers gather for the midnight vigil at 22 h. At midnight of the first day of the new season the Being speaks to 1–2 of those present, unless it is silent. Frequent visitors, big offerings and the desperate are preferred. Nemotron generates the words via `s.ai.llm.chat` (1–3 cryptic sentences). If it is not available, hand-written templates are used. The listeners interpret the words as a good or bad sign (memory, faith). Sometimes a prophecy arises from them. A chronicle entry “Midnight at …” is only created if someone was present.
6. **Vanishing**: Power declines daily (×0.988 − 0.001). If no believer has come to the altar for 360 days, the Being vanishes with a daily rising probability, and the altar becomes a ruin (the building remains). Prayers at the ruin bring it back with a small probability.

## Chronicle and reports
Everything goes through `addChron("wesen")` or a story budget of its own: at most one story per 10 days, important ones every 6 days. Whisperings and warnings make it into the chronicle only in 30 % of cases. In the annual report (`monatsbericht.ts`), `berichtItems()` supplies status, first inkling, altar construction, miracles and oracle words. The newspaper has the section “Strange Happenings at the Forest Edge”.

## UI
- Building panel “Altar of the Being”: stage, power, believers and churchgoers, construction progress with material, wish pot (top 5 with names), latest miracles, latest words.
- Overview, tab “The Being”: state, power, believers versus churchgoers, miracles, latest miracle, strongest wish, latest words.
- God mode, group “The Being”: Awaken the Being / Strengthen the Being / Weaken the Being (`wesen_erwecken|wesen_staerken|wesen_schwaechen`).
- 3D: models per stage plus ruin. Effects: pillar of light at miracles, glow at the oracle hour, golden sparks at blessings, red light and dark clouds at curses.
- Jeff persona: line about faith in the Being (also in the short form).

## Hook lines in shared files (all marked `[Being]`; backups in `data/backup-pre-wesen/`)
- `shared/protocol.ts`: BuildingKind `"altar"`, `Building.altar?`, ChronicleEntry kind `"wesen"`, `Stats.wesen?: WesenView`, interface `WesenView`, GodEvent `wesen_*` (all additive).
- `server/sim.ts`: import, `SaveState.wesen?`, field `wesen`, `decide` (freeTime before wohnen), `hear` (onHear), `step`, `daily`, hazard factor (`hazardMult`), `god`, `stats`, `save`, `load`.
- `server/drama.ts`: `fireEvent(targetHouse?)` is public and has an optional target house.
- `server/ai/persona.ts`: faith line.
- `server/main.ts`: `...WESEN_GODS` in the god list.
- `server/monatsbericht.ts`: Being entries in the annual report, regex for highlights, weight `wesen: 3`.
- `server/newspaper.ts`: weight and headline for `wesen`.
- `client/ui3d.ts`, `client/labels.ts`, `client/icons.ts`, `client/index3d.html`, `client/main3d.ts`, `client/three/buildings.ts`: panel, overview, God mode, colors and labels, icon, tab button, effects, rebuilding the building on stage change, model call.

## Tests (offline, AI off, copy of data/world.json, approx. 128 inhabitants)
| Seed | first inkling | altar stands | stage at the end | believers / churchgoers (end) | small / big miracles | dead from miracles | oracle (hours / spoken) | Being chronicle per 30 days | population |
|---|---|---|---|---|---|---|---|---|---|
| 0 (400 d) | day 16 | day 56 | 3 | 51 / 8 | 5 / 0 | 0 | 4 / 3 | max 4 (avg 2.8) | 127–139 |
| 1 (400 d) | day 40 | day 76 | 3 | 59 / 7 | 9 / 1 | 0 | 4 / 2 | max 4 (avg 2.8) | 127–138 |
| 2 (400 d, after the last fine-tuning) | day 23 | day 124 | 3 | 52 / 10 | 4 / 1 | 1 (punishment miracle, “struck by lightning”) | 3 / 2 | max 5 (avg 2.4) | 127–134 |

Vanishing (save with altar, faith deleted, power 0.05): The Being vanished on day 467, the altar became a ruin. Afterwards 30 inserted believers prayed at the ruin, and on day 497 the Being returned (power 0.38). The population stayed stable (138–152).

Short run with AI on a dedicated test server (port 8491, copy of the save, about 4 minutes): Jeff 210 requests without errors, no console errors. The oracle path with Nemotron was forced directly and delivered two sayings from the AI (e.g. “Watchers stand still. Blood forgets the forest. The hunt never ends.”).

## Known gaps
- There is no moon cycle, so the Being only speaks at the start of the seasons.
- `lastVisitOf` (last visit per person) is not saved. After a restart the stage change counts as the last visit.
- After about a year roughly half of the village believes and the churchgoers become noticeably fewer. The ceiling only slows conversions. Oracle words and miracles push further people over the threshold. If needed, lower `CEILING`.
- The doubt rate is deliberately kept simple. Churchgoer effects only work through the sermon and the quarrel.
