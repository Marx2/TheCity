# Knowledge & Chronicle (agent "Knowledge & Chronicle")

## What was built

### 1. Knowledge versus superstition (`server/knowledge.ts`)
- **Stance** (`Knowledge.haltung(a)`, from age 16, continuously computed from temperament and beliefs):
  - *Skeptic*: curious, calm, not very pious (score 0.9·curiosity + 0.7·(1−fear) − 0.45·faith + 0.25·novelty …). Wants evidence, talks others out of superstition.
  - *Keeper of the old knowledge*: fearful and/or pious, clings to the old (priest +0.3). Likes tradition, explains experiments away.
  - In the live state: 5 skeptics (among them teacher Martin Fischer, scholars Jakob Wagner and Lena Ambros), about 8 keepers (among them priest Franz Wolf).
- **Experiment before witnesses** (`maybeExperiment` / `finishExperiment`): Scholars, the teacher, skeptics or curious, calm adults invite others in their free time to a fair comparison, on the village square or in the field. 5 to 9 people are invited (friends, the curious, the opinionated), bystanders count too. A *disputed* topic is chosen. Result: True laws are confirmed 88 % of the time, false ideas only “work” 7 % of the time. Seeing counts for far more than hearing: Confidence moves by 0.7 toward the result (×1.2 for skeptics). Keepers refute them only ×0.25, they “refuse to accept it”. The new field `Idea.seen` counts as evidence (`convinced()`: `seen>=1` is enough). For the chronicle there are 3 sentence variants each for occasion and result, plus who was convinced, who no longer believes and who denies. Afterwards a quarrel between a skeptic and a keeper occasionally arises (“blasphemy” / “foolish superstition”).
  - Brakes against repetition: village-wide at most one experiment every 5 days, per idea a pause of 25 days and at most 4 experiments (stored in `knowAnnounced` under `expT:/expN:/expLast`, i.e. without a new save field). If fewer than 3 witnesses show up, the experiment is cancelled. An experiment that is left lying around is discarded after 6 h.
  - The old rules for individual experiments remain unchanged (lastTest cooldown, at most 4 tests, `probe:` stories).
- **Conversations**: `shareable()` now also allows *refuting*. Whoever discards an idea (conf ≤ −0.25), especially a skeptic, brings it up with someone who believes in it. `describeForDialogue()` then tells Nemotron: “A considers this superstition and wants to talk B out of it …”. `personaLine()` names the stance and “Considers superstition: …”. `sayIdea()` has templates for refuting.
- **Shaking convictions**: A firm conviction can only be shaken with one's own counter-evidence (seen oneself or tried unsuccessfully several times). Even that only works if the conviction rests merely on hearsay and not on one's own successes. Keepers push back angrily; this yields the story `aberstreit:` (conflict) and the relationship suffers.
- **Teaching**: A skeptical teacher also warns the children about superstition he has seen refuted.
- **Priest as keeper**: If superstition was refuted recently, he preaches against the experiments on Sundays. The pious then cling to it more firmly (+0.12).
- Practiced superstition that has no effect is sometimes noticed by non-keepers (−0.12).
- Bug fixed: Never-tested *negative* hypotheses used to drift below −1 without limit. Now they slowly fade toward 0.
- New statistics (`Stats`): `truthSpread`, `superstitionSpread` (0..1), `skeptiker`, `hueter`. The overview has two new curves.
- Person panel: badges “Skeptic”, “Keeper of the old knowledge”, “Chronicler” (`AgentDetail.haltung`, `AgentDetail.chronist`).

### 2. Chronicle without repetitions (`server/newspaper.ts`, `Chronik.filter`)
- `Sim.story()` asks `chronik.filter(key, kind, text, ids)` for the previous cooldowns. It returns the (possibly enriched) text, or `null` for “do not write”.
- Every kind of story has a boredom value that decays by 5 % per day (half-life about 13 days). It is kept per category (key prefix) **and** per text signature: names become X, buildings B, numbers N, and the first 6 words are compared. Texts that differ only in names or numbers thus count as the same kind.
- Chance of inclusion = base rate · exp(−1.4 · boredom) + 0.5 · noteworthiness. Dice are rolled once a day per category, so many attempts on the same day do not add up.
- Base rate: Routine stories have a low one (church service and inn 0.06, advice from the priest 0.10, worries and exploring 0.25, sharing 0.3, trials 0.4, dispute 0.3 …). **Unknown categories** from other modules get 0.7: The first entries get through, repetitions become rarer.
- Noteworthy is for example: record number (clearly above the old record, at most every 14 days, text “As many as never before!”), the first time for this person (only for per-person keys), a new place (no dwellings), a **sermon on a new topic** (text is supplemented: comfort after a death, harvest, sharing in hardship, “warns against challenging God with experiments” …, compared with the last 6 topics) or an **unusual guest** in the inn (priest, newcomers, a regulars' table quarrel between skeptic and keeper, an old man).
- Never filtered: `addChron` (death, birth, discoveries, events) as well as stories with `kind` birth/death and the category `saison`.
- The state (boredom, records, things already seen, latest sermons) is saved in `SaveState.chronik`.

### 3. Village newspaper “The Village Messenger” (`server/newspaper.ts`, `client/zeitung.ts`)
- Role **chronicler**: the teacher, otherwise the most curious literate adult. The role stays with the same person. Founding and changes go into the chronicle.
- Every Monday (`dayAbs % 7 === 0`) an issue appears made from the week's chronicle entries. Only what the village knows is printed: no secrets from God's point of view such as “Nobody knows it …”, and only entries that the chronicler or at least 2 people know.
- **One** Nemotron call per issue (1100 tokens, timeout 60 s, temperature 0.7). Persona, stance, friends and opponents as well as the point of dispute go into the prompt. Output as JSON: title plus 3 to 5 articles, of which exactly one is an opinion piece. The slant comes through selection and word choice, not through invented facts.
- Fallback to a template if the AI is off, unavailable or faulty. The template also has a slant (friends are praised, opponents belittled with “As one hears …”) and an opinion piece depending on the stance. The issue is dated when the week ends.
- The last 20 issues are saved (`SaveState.chronik.issues`). The init message contains `zeitung`; new issues arrive as `{type:"zeitung", issue}`.
- About half of the literate read the issue. It ends up as a memory “Read in the Village Messenger: …”, for opponents “typical X, one-sided as ever”. This is how the newspaper flows into gossip and dialogues via the persona.
- Client: “Newspaper” button in the top bar (red dot for a new issue) and a panel in the style of old newspapers (paper texture, serif type, masthead, two columns, drop cap, set-off opinion box, paging with ‹ Older / Newer ›, Esc closes). `client/zeitung.ts` creates styles and DOM itself.

## Changed files
- Own: `server/knowledge.ts`, `server/newspaper.ts` (new), `client/zeitung.ts` (new).
- Changes to shared files (all marked `[Knowledge & Chronicle]`):
  - `server/sim.ts`: import; field `chronik = new Chronik(this)`; `SaveState.chronik?`; in `story()` four lines of filter hook; `daily()` → `this.chronik.daily()`; `initMsg` → `zeitung`; `detail()` → `...know.detailExtra(a), ...chronik.detailExtra(a)`; one line each in `save()`/`load()`.
  - `shared/protocol.ts` (additive only): Stats fields, `AgentDetail.haltung/chronist`, ServerMsg `zeitung`, `ZeitungIssue`, `init.zeitung?`.
  - `client/main3d.ts`: import, `initZeitung()`, `setZeitung` at init, `case "zeitung"`.
  - `client/ui3d.ts`: import, badges in `updateDetail`, two dashboard curves.

## Measurements (offline, without AI, 120 village days from live state Y4 D238; including the drama and life modules)
| | original code | new code, filter off | new code, filter on |
|---|---|---|---|
| Entries (per day) | 371 (3.1) | 659 (5.5) | 258 (2.1) |
| largest 3 kinds together | 47.8 % | 29.8 % | 15.5 % |
| “seeks counsel from the priest” | 43 | 46 | 7 |
| “Full house at the inn” | 29 | 40 | 11 (mostly with record or guest) |
| “Sunday service” | 17 | 17 | 4 (new sermon topic or record) |
| largest single share | 20.8 % | 13.7 % | 5.8 % |

Spread (share of those aged 12 and older who are convinced; mean over the 6 true and the 8 false ideas respectively):
- Start: true 75 %, superstition 37 %. Old code after 120 days: true 77 %, superstition 44 % (superstition kept growing).
- New code after 120 days (several runs): true 63–77 %, superstition 11–25 %. Mainly oak leaves (≈ 40 %), full-moon harvest and red berries remain stubborn. Horseshoe, salt and crows almost entirely disappear. The share of truth sometimes drops because newcomers arrive without knowledge (31 → 34–37 persons aged 12+).
- About 12–24 experiments before witnesses per 120 days, 17 newspaper issues.

Test script: `/tmp/claude-1001/s/436387090875/scratchpad/chron/offline.ts` (`bun offline.ts 120 [--nofilter] [--out=x.json]`).

## Known gaps
- A failed experiment (12 %) on a true law can significantly depress its spread (once fever herb fell from 24 to 9). This is intentionally realistic, but fluctuates a lot.
- Nemotron mostly sticks to the reports, but occasionally embellishes (first person, repetitions in the opinion piece).
- Hearsay about an experiment (gossip about the chronicle entry) does not change the conviction directly. That only works through the witnesses, who are more convincing afterwards with evidence (`seen`).
- At speed 600× an AI issue may appear a few village days later (but it is dated to the weekend).
