# Guilds and the "College in the Mist"

As of: 22 Dec 2026. Module `server/gilden.ts`, client `client/gilden.ts`, `client/three/gilden3d.ts`, `client/three/models/kollegium.ts`.
**Not live yet**: tested only offline and on a separate test server (port 8493, copy of the world).

## What there is

Six guilds. None arises on the first day; they form over the following village months.
Each guild has:
- a name,
- a master with their own title,
- members,
- a treasury,
- a meeting place,
- a reputation in the village,
- for secret guilds, a secrecy flag.

Whether someone founds, joins or does something wrong is asked of Jeff by the module (`AIBrain.askNoul` / `askChoice`). It uses the shared drama budget and additionally has its own cap of 6 questions per day. Without the AI, rules decide: temperament, conscience, hardship, profession, beliefs. Resignations are always decided by the rules.

| Guild | Master | Meeting place | Core |
|---|---|---|---|
| Craftsmen's Guild | Guildmaster | Guild room in the smithy | **Guild price:** weekly surcharge for members. **Quality:** small skill gain. Members' **apprentices** learn faster and are "declared journeymen" (joining). **Guild sign** at the house (`look.sign`). **Guild evening** once a month: Jeff chooses moderate/high/strict. A **bungler** can be expelled (quarrel, reputation). |
| Merchants' Guild | Trade Lord / Trade Lady | Counting house at the market | **Grain wagon** (`land.ts` deliverGrain): +10% rations against a 5% commission from the community treasury. **Market day** once a month. **Grain profiteering** in times of scarcity: surcharge. This leads to conflict with the belief "Teilen" (sharing) and to the council motion "price cap". **Price dispute** with the Craftsmen's Guild. **Alliance** with the Night Watch. |
| Night Watch | Watch Captain | Guardroom at the well | Founded by **decision of the village council** (motion `gilde_nachtwache`). Pay: 4 coins per watchman per week from the community treasury. If the treasury is empty, the watchmen become discontented. Effect: less theft (`theftMult` / `discAdd`), fires are noticed earlier (`fireWatch`), investigations against the thieves. **Corruptible.** **In 3D:** lantern with light. |
| Thieves' Guild (secret) | Shadow King / Shadow Queen | Cellar of the inn | **Cellar meeting** once a week at 22:30. **Organized burglaries:** at most 6 per village year. **Fencing:** goods vanish from the store. **Protection money** from merchants (Jeff per merchant). **Bribery** of night watchmen (moral Jeff question). **Break-in at the tower** of the College. 40% of the normal thieves' loot (`drama.ts`) goes into the treasury. The guild **is exposed** when: a caught thief talks, a repentant thief **betrays** it, or the Night Watch investigates. Then follow chronicle, village court and a banishment motion against the leader; the guild is broken up. Refounding at the earliest after 200 days. |
| Assassins' Guild (secret, very rare) | **Widowmaker** | at night in the graveyard | **Founding:** at the earliest after 150 days, chance 3% per day, only from 60 inhabitants. Founder: aged 22–60, conscience < 0.28. A **contract** needs three things: a deep feud (level ≥ 3, grudge ≥ 0.55), a client with money (≥ 90 coins) and a weak conscience (< 0.4). In addition one moral Jeff question each for the client and the Widowmaker. **Execution:** the client may get cold feet. The attack can fail (injury, chronicle). It can also succeed: a death that looks like an accident. A murder can be solved late; then the whole guild is broken up (banishment or flight, 400 days of pause). |
| College in the Mist | Magister/Magistra (members: Adept) | own tower (`kind: "kollegium"`) | See below. |

### Hard limits of the Widowmaker

`murderOk()` checks these limits at the offer and once more right before the attack:
- **at most 1 murder per village year** (`lastMurderYear`),
- **never below 60 inhabitants**,
- **never against children:** victims must be at least 18. The specification was 14; we stay well above it.

The God button "Contract for the Widowmaker" also respects them. It picks the deepest feud, prefers clients with a weak conscience, never the priest, and if necessary gives the client the 60 coins.

### College in the Mist

**Founding.** A curious, calm founder (first a philosopher or arithmetic master) needs material and money:
- 40 stone, 20 boards and 12 wood from the store,
- 100 coins,
- 1500 work minutes, which the members contribute in their free time.

If the treasury is tight, there is a grant motion in the council.

**The tower.** It stands on 2×2 tiles, 7–20 tiles from the square (fallback: 5–30), preferably on a hill near water. During construction it shows scaffolding and construction progress.

**Sessions** every 2–4 days, in the evening at 20:40 or at dawn at 05:10. Each session has at most 3 actions, of which at most one systematic attempt.

**Research**:
- `knowledge.test()` with better odds: true 0.9 / false 0.06, with an arithmetic master 0.97 / 0.03. Without the College it is 0.7 / 0.25.
- After 4 attempts (with an arithmetic master 3) the matter counts as **proven** and goes into the book. Knowledge in the book no longer dies with the last person who knows it (hook in `knowledge.ts` onDeath).
- Or it counts as **refuted**: superstition loses conviction in the village, "keepers" resist.

**Magic** with invented rules that are found by trial and error:

| Spell | works only … | Effect |
|---|---|---|
| Summon will-o'-the-wisp | at night | bluish light above the tower (3D) |
| Growth charm | at full moon, in spring or summer | fields somewhat more fruitful |
| Healing hands | if the caster has fasted | heals an injury |
| Veil of mist | at dawn, in autumn or winter | fog bank at the tower (3D); thieves are discovered less often |
| Rain call | at full moon, when three call together | somewhat better weather |
| Making gold, love potion | never | are abandoned after 8 failed attempts |

Full moon falls on days 14–16 of a 30-day cycle. Every spell costs strength (energy).

**Failures:** about 60% are harmless (singed eyebrows, green hair), about 30% moderate (injury for a few days, fear), rarely severe. A death through magic is practically ruled out. It is only possible from 60 inhabitants, at most every 3 years, and even then only with a 4% chance after a severe failure. It never occurred in the tests.

**Conflicts:**
- **Priest:** preaches against fresh sorcery (only if spells were cast in the last 14 days). He can propose a **ban on sorcery** in the council.
- **The Being:** sulks over the competition, the next spells fail.
- **Merchants:** want to buy knowledge (Jeff: sell/give away/refuse).
- **Thieves:** break into the tower.
- **Craftsmen:** are given useful knowledge as a gift.

## Chronicle, report, newspaper

- **Chronicle:**
  - Everything goes through `story()` with cooldowns, important things through `addChron`.
  - The module has its own budget: at least 4 days apart, 2 days for important events. What the budget prevents is counted by `story_gespart`.
  - Secret guilds appear only in the observer log (dashboard) until they are exposed.
- **Monthly and annual report:** `berichtItems()` supplies entries for the section "volk". The BIG regex is extended with the guild words.
- **Newspaper:** `headline()` supplies its own headlines for guild news.

## UI

- **Overview → "Guilds" tab:**
  - One card per guild: master with title, members (clickable), treasury, reputation, meeting place, founding, state and the latest events.
  - Secret guilds have a dashed frame and the mark **SECRET**. Exposed ones are marked **EXPOSED**.
  - In addition: relations between the guilds, thefts per year, the College's panel (book, refuted items, spell rules, tower construction).
- **Person panel, "Now" tab:** colored badges with guild and title. Secret memberships are dashed and carry "secret": the observer always sees them, the village does not.
- **Building panel:**
  - at meeting places (smithy, market, well, inn, graveyard) the guild that meets there;
  - at the tower the College's panel.
- **3D:**
  - Tower with a conical slate roof and brass star, annex, lit windows and soft wisps of mist that grow denser at night.
  - Night watchmen carry a lantern outdoors at night: a warm PointLight with a halo that moves with the figure. A fixed pool of 4 lights, so that no shaders have to be recompiled.
  - At the tower there are also the will-o'-the-wisp, the fog bank and a violet flash on failures.
- **God mode** (group "Guilds", password check via the GODS list):
  - "Found guild" (the next missing one),
  - "Expose the thieves",
  - "Contract for the Widowmaker" (the limits apply),
  - "College: Breakthrough" (tower finished, otherwise a spell rule, otherwise a law).

## Hook lines (all marked `[Guilds]`)

Backups of the originals are in `data/backup-pre-gilden/`.

**Server**
- `server/sim.ts`:
  - import, `SaveState.gilden?`, field `gilden`;
  - in the loop: `preDecide`, `freeTime`, `step`, `daily`, `god`;
  - output and save state: `stats.gilden`, `detail`, `save`, `load`.
- `server/drama.ts`:
  - theft tendency (`theftMult`), detection chance (`discAdd`);
  - `onCaught`, `onLoot`;
  - fire watch (`fireWatch`).
- `server/knowledge.ts`:
  - `test(a, id, odds?)` now returns `boolean`;
  - in `onDeath` knowledge from the book is preserved.
- `server/land.ts`: deliverGrain, `grainExtra`.
- `server/ai/persona.ts`: `personaLine`. The person also knows their secret memberships.
- `server/main.ts`: `GILDEN_GODS` in the GODS list.
- `server/monatsbericht.ts`: `berichtItems`, BIG regex.
- `server/newspaper.ts`: `headline`.

**Protocol and client**
- `shared/protocol.ts` (additions only):
  - BuildingKind `kollegium`;
  - `Stats.gilden?`, `GildeView`, `GildenView`, `AgentDetail.gilden?`;
  - 4 GodEvents.
- `client/ui3d.ts`:
  - import, God group, DASH_TABS, `drawGilden`, `updateGildenPanel`, `renderGilden`;
  - KIND/KIND_ICON `kollegium`.
- `client/index3d.html`: tab button "Guilds".
- `client/icons.ts`: icon `kollegium`.
- `client/three/buildings.ts`: `buildKollegium`.
- `client/main3d.ts`: `GildenFx`.

**Save state.** Old `world.json` files without guild data load without errors. The guilds then form over the following months after loading. New fields all have default values. Switching off for comparison runs: `sim.gilden.enabled = false`.

## Test results

Copy of the live world (year 11, day 12, 138 inhabitants, of them 68 children), AI off, 720 village days each (2 village years).

**Founding** (days after the first load):

| Guild | Seed 1 | Seed 2 | Seed 3 |
|---|---|---|---|
| Craftsmen | 25 | 43 | 28 |
| Merchants | 38 | 47 | 56 |
| Night Watch | 46 | 40 | 31 |
| College | 64 (tower finished 69) | 56 (tower 63) | 62 (tower 68) |
| Thieves (first founding) | 122 | 105 | 103 |
| Widowmaker | 198 | 351 | 226 |

The Thieves' Guild is exposed in every run after 20–90 days. After that it refounds itself 1–2 times, each time after a pause of at least 200 days.

**Members** (day 90 / 180 / 360 / 540 / 720, seed 1):
- Craftsmen 20 / 22 / 20 / 19 / 21
- Merchants 6 / 5 / 5 / 4 / 4
- Night Watch 1 / 3 / 2 / 2 / 2
- College 8 / 9 / 9 / 9 / 9
- Thieves 0 / 0 / 0 / 4 / 4
- Widowmaker 0 / 0 / 1 / 0 (broken up) / 0

The other seeds run similarly.

**Thefts per year:**
- Comparison run without the module: 0 in both years. The existing occasional thievery hardly triggers in this world; historically it was 21 in 11 years.
- With the module: 0–2 in the first year, 4–13 in the second (organized, before the cap).
- Since then the cap of 6 organized burglaries per year applies. Two control runs afterwards (seeds 1 and 4, 720 days each): 0–1 thefts in the first year, 7 in the second. No errors, save and load ok, 0 murders, 0 deaths by magic. Avg. mood 0.715 and 0.727.

**Murders:**
- In all normal runs: 0. The Widowmaker never found the necessary feud, the money and the weak conscience at the same time. In one run the guild dissolved because its only member dropped out.
- Stress test with a God contract **on every day**:
  - 720 days, 2 seeds: at most 1 murder per year. In total 1 and 2 murders, the victims were 49 and 44 years old, the population was always ≥ 134. The remaining contracts: failed, withdrawn or exposed. 0 violations.
  - Village reduced to 58 inhabitants, 360 days: as long as it had fewer than 60 inhabitants, there was no contract. Later 4 attempts followed (all failed), 0 murders, 0 violations.

**College:**
- Tower finished after 63–69 days.
- After 2 years: 9 laws in the book (all true), 18–19 superstitions refuted. The progression is stretched: after 1 year only 0–3 proven and 1–5 refuted.
- Spell rules: 5–7 of 7 found (gold and love abandoned as impossible).
- Failures in 2 years: 39–69, of which about 60% harmless, about 30% moderate, 2–3 severe, 0 deaths.

**Population and mood:**

| | Population (start → end) | Avg. mood |
|---|---|---|
| With module | 138 → 150 / 144 / 140 | 0.714 / 0.718 / 0.717 |
| Without module | 138 → 148 / 150 | 0.743 / 0.723 |

With the module the mood is about 0.015 lower (profiteering, sermons, protection money, failures). This is stable, there are no slumps.

**Chronicle:**
- The module writes 45–49 entries in the first year and 56–68 in the second, out of about 1100 chronicle entries per year in total. That is 4–6%, so about one every 6 days.
- The budget additionally suppressed 56–90 messages.

**Saving and loading:**
- After every run: `save()` → new `Sim` → `load()` → 5 more days, without errors.
- The old `world.json` without guild data loads.
- `console.error` in all runs: 0.

**Test server** (port 8493, own data copy, own God password, AI off):
- Screenshots: tower at night, a night watchman's lantern, "Guilds" tab, person panel with "Widowmaker · SECRET".
- 0 page errors (pageerror / console.error).
- All 4 God buttons triggered via WebSocket; a wrong password is rejected.

## Known gaps

- Without the God button, the Widowmaker practically never murders (0 murders in 6 × 2 years). This is intentionally rare, but perhaps too rare for drama.
- After about 2 years the College has worked through all laws of the world. After that only magic remains. More hypotheses in `knowledge.ts` would help.
- The Night Watch shrinks when watchmen die or change profession. New watchmen only join through career choice in the village.
- The College's reputation slowly sinks through the sermons, down to about −0.6. There are hardly any positive counterforces (healings).
- The lantern is a light with a halo, not a model of its own in the hand. With more than 4 watchmen outdoors, only 4 glow.
- No AI run with Jeff was done (only the rule fallback was tested). The Jeff questions use the same pattern as other modules.
