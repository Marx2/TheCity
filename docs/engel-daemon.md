# Angel & Demon: Raffael and Bartimäus

Two supernatural figures, original creations (no borrowing from well-known models). The villagers see only a quiet pilgrim and a charming traveling peddler. Only the observer knows what the two really are: they show in the overview, in the agent panel and in the 3D view.

## The figures

**Raffael** (angel, job `pilgrim` = "pilgrim")
- Age 56, conscience 0.98. He lodges with hosts.
- Arrives 2–5 days after the save is loaded.
- His deeds ("impulses", chosen by Jeff with a rule-based fallback as in figures.ts):
  - `heilen`: He visits the sick or injured. The next morning at 6 o'clock they have recovered ("Strange: X recovered overnight after the quiet pilgrim had been with them.").
  - `troesten`: He comforts the bereaved.
  - `gewissen`: He appeals to the conscience of someone who carries a secret from drama.ts. This can lead to a confession, and stolen goods are returned.
  - `versoehnen`: He mediates in a feud from drama.ts.
  - `gegenlicht`: He follows up on someone who has succumbed to Bartimäus.
  - `helfen`: He works in the field without pay or brings bread.
  - `beten`: He gathers new strength.
- His quiet presence slightly awakens the conscience of the people near him (aura).
- **Limits:**
  - Whether a villager listens to him is decided by Jeff (`ai.jev.decide`, type `noul`, priority low, 4 s timeout, own budget 0.25/s with a reserve of 5). Without AI, a rule based on conscience, faith, stubbornness and hardness of heart applies.
  - He has a **strength** of 0–1. If the village is hard-hearted (hardness of heart = a mix of conscience hardening, shadows, open feuds and dulled feeling), it fades. Every deed costs a little; prayers only help if the village is not too dark.
  - Below 0.3 strength he looks "gray and exhausted" (chronicle, at most every 30 days). Below 0.1 he goes into the mountains for 6–12 days and returns rested.
  - He bears no grudges and has no feuds. He envies no one.

**Bartimäus** (demon, job `peddler` = "traveling peddler")
- Age 55, conscience 0.05. He lodges at the inn.
- Arrives 6–10 days after the save is loaded, so after Raffael.
- His impulses:
  - `neid`: He whispers envy.
  - `diebstahl`: He incites theft via the theft timer of drama.ts. At most every 9 days and only if the village is stable.
  - `betrug`: He tempts people into false weights at the market. Gets found out with 22% per day.
  - `stolz`: He awakens pride.
  - `eifersucht`: He sows jealousy and flirtation, suitable for all ages.
  - `tratsch`: He spreads gossip.
  - `fehde`: He stirs up feuds. Only small ones (level ≤ 2), every 7 days.
  - `gluecksbringer`: He sells "lucky coins". This is a real superstition hypothesis `daemon_glueckstaler` in knowledge.ts, which can be tested and refuted.
  - `geschichten`: He tells stories at the inn.
- He lowers the conscience of those who succumb to him. The conscience drift is limited to −0.15 to +0.12 and decays by 2% per day.
- **Limits:**
  - He cannot harm anyone directly. He avoids the church and the Sunday service.
  - The priest and the very devout are immune to him ("bounced off").
  - Whether someone succumbs to him is decided by Jeff (personality, faith, conscience). Otherwise the rule applies.
  - If distrust grows (more than 35% of the adults believe "the peddler brings bad luck"), he moves on for 12–25 days. After that he has 25 days of grace, and the distrust has faded considerably by the time he returns.
  - In addition there are occasional trading trips.

**Both**
- **Immortal:** hazard multiplier 0. Raffael's blessing lowers the mortality risk of the healed for a while (×0.4). They do not marry (relationships capped), do not actively vote in the village council, do not write letters and do not recommend anything.
- **Wager for the soul of the village:**
  - Every 6–10 nights they meet secretly at the well, at 23:00.
  - The exchange is built from templates using the real deeds of the last few days.
  - At most every 10 days it is reworded by an LLM, and only at speed ≤ 60.
  - Sometimes a night owl sees the two ("…quarreled quietly like two who have known each other forever").
- **Elastic scales:** Neither wins. The further the scales tip to one side, the harder it is for that side to make the next gain (factor 0.25–1.75).
- **Rumors:**
  - "The pilgrim is a saint" and "the peddler brings bad luck" grow by hearsay and appear in the chronicle from 6 believers on.
  - If the priest himself is distrustful, he preaches against "the sweet tongue that sows discord".
  - Once, he invites the pilgrim into the church.
  - The rumors also flow into the persona line of the dialogues (Nemotron), so that both speak in conversations according to their nature.

## UI

- **God mode, group "Angel & Demon":**
  - "Send Raffael" and "Send Bartimäus": arrival, or return if the figure is currently away.
  - "Raffael acts" and "Bartimäus whispers": an immediate impulse.
- **Overview → scales of souls:**
  - Pointer from Bartimäus to Raffael.
  - Values: scales, light/shadow, souls (light / undecided / shadow), Ø conscience, hardness of heart.
  - State of both figures (in the village or away, Raffael's strength), rumors.
  - Trend curve of the scales.
  - One dot per villager, colored by leaning (tooltip with values).
  - Deed counters and the last conversation at the well.
  - The overview is now scrollable (style3d.css). Before, its lower part was cut off at 900 px height.
- **Agent panel:** a "Light ▮▮ Shadow ▮▮" row with notes (e.g. "takes the pilgrim for a saint", "carries a lucky coin"). For the two figures themselves, the figure card from figures.ts with strength and balance appears as well.
- **3D rendering:**
  - Raffael: light robe with a hem, scallop shell and staff. A faint halo (additive ring) and a soft shimmer.
  - Bartimäus: dark red coat with tails, gold buttons, crimson neckerchief, dark hat with a red band, coins in his hand. A few embers and small puffs of dark smoke.
  - The effects are visible only up close (camera distance below ~15) or at night.

## Files

- `server/seelen.ts` (new, ~1230 lines): all the logic.
  - Class `Seelen` with save state `SeelenSave`: inf, drift, holy, dread, blessed, kraft, away, charm, deeds, counters, hist etc.
  - All fields have defaults, so old saves load unchanged.
- `client/seelen.ts` (new): god buttons, scales of souls, souls row in the panel.
- `client/three/seelen3d.ts` (new): halo, embers and smoke.
- **Hook points**, all marked `[Angel/Demon]`:
  - `shared/protocol.ts` (additive):
    - Jobs `pilgrim` and `peddler`.
    - `Stats.seelen?: SeelenView` and `AgentDetail.seele?`.
    - GodEvents `fig_engel`, `fig_daemon`, `seelen_raffael`, `seelen_bartimaeus`.
  - `server/figures.ts`:
    - FIG_DEFS `engel` and `daemon`, FIG_GODS, `SEELEN_KINDS`.
    - Arrival schedule and lodging.
    - decide, options and act are passed on to seelen.ts.
    - Neither village council recommendation nor letters.
    - Persona addition, "send" god event when absent.
  - `server/sim.ts`:
    - Import, save field and `seelen = new Seelen(this)`.
    - Calls of preDecide, onHear, step, daily, hazardMult, god, view (Stats), detail, save and load.
    - Shirt colors.
  - `server/main.ts`: `SEELEN_GODS` in GODS.
  - `server/speech.ts` and `client/labels.ts`: job names.
  - `server/houses.ts:577`: The pilgrim envies no houses.
  - `client/ui3d.ts`: god group, `renderSeele`, `drawSeelen`.
  - `client/three/people.ts`: clothing, tool, effects.
  - `client/three/scene.ts`: night and camera distance for the effects. "weitergezogen" (moved on) is marked as "fortgezogen" (moved away).
  - `client/style3d.css:117`: scrollable overview.

## Tuning (offline, 120 days, AI off, save at year 5 day ~276, 81 villagers)

| Run | Pop. end (min) | min. stores | min. mood | Thefts | Brawls | Feuds lvl 2/3/4 | Reconciliations | Ø conscience | Scales end |
|---|---|---|---|---|---|---|---|---|---|
| without, seed 0 | 83 (80) | 7081 | 0.23 | 0 | 4 | 6/5/6 | 5 | 0.594 | – |
| without, seed 1 | 87 (81) | 7349 | 0.05 | 0 | 7 | 8/7/8 | 7 | 0.596 | – |
| without, seed 2 | 83 (81) | 5283 | 0.06 | 2 | 6 | 9/6/4 | 11 | 0.593 | – |
| with, seed 0 | 86 (81) | 7350 | 0.23 | 0 | 4 | 8/6/7 | 15 | 0.625 | +0.03 (L 0.21 / S 0.19; 18 light / 15 middle / 13 shadow) |
| with, seed 1 | 86 (81) | 8610 | 0.20 | 1 | 7 | 9/7/7 | 11 | 0.602 | −0.06 (L 0.20 / S 0.23; 13/16/17) |
| with, seed 2 | 88 (81) | 8064 | 0.25 | 1 | 5 | 7/5/3 | 16 | 0.606 | 0.00 (L 0.22 / S 0.22; 16/15/14) |

- **Scales:** fluctuate over the 120 days between about −0.10 and +0.05. Neither side wins.
- **Deeds per run:**
  - Raffael: 2–5 healings, 5–7 reconciliations, occasionally a confession with restitution.
  - Bartimäus: succumbed to 5–10 times, resisted 18–32 times, 1–4 frauds, 0–1 incited thefts.
  - Lucky coins are sold a few times (the hypothesis is sometimes tested and refuted).
  - Meetings at the well: 12–14.
- **Village:** stays stable. No theft cascades. Mood is slightly better (min. 0.20–0.25 versus 0.05–0.23 without), Ø conscience slightly higher (+0.01 to +0.03), but no saints.
- **Bartimäus' absences:** 0–1 trading trips per run.
- **Stress test** (12 artificial feuds, conscience −0.2, dulled feeling 0.4): Raffael's strength drops to 0 in ~24 days, he goes into the mountains for 9 days and returns rested.
- **Save/load:** Round trip is identical. An old save without `seelen` loads.
- **Before the tuning** (first version) Raffael won clearly (scales ~+0.5), and Bartimäus oscillated back and forth 3–4 times because of distrust. Fixed by:
  - elastic scales,
  - grace period after the return,
  - faster fading distrust,
  - weaker aura,
  - Bartimäus' beliefs moderated (previously too many quarrels with him).

## Short AI run (copy of the live state, port 8443)

- Both sent via God mode, "acts" and "whispers" triggered, ~6 village days run.
- Jeff was asked for the soul decisions. Overall the JEV calls stayed within the usual budget (Ø ~400 ms, few rejections).
- Dialogues with Raffael and Bartimäus sound fitting, e.g.
  - Raffael: "Then test it yourself. Drink a glass and see what happens within you."
  - Bartimäus: "Peace. Even a fool can be right – sometimes without even knowing it."
- The LLM-reworded conversation at the well: "The scales tip; I hold my breath." – "The shadow laughs softly; I wait for the storm."
- Screenshots: halo clearly visible at night, but subtle. Bartimäus with hat and red coat. Scales of souls in the overview. At night the selection ring tints the figures warm.

## Gaps / ideas

- Confessions are rare (0–1 per run) because there are only a few secrets from drama.ts.
- The rumor threshold (6 believers) is rarely reached offline. In live play with AI conversations it should be reached more often.
- The god button "Raffael acts" only works when he is in the village. If he is away, "Send Raffael" brings him back.
- Bartimäus inherits everyday goals from the general goal system (e.g. "Envies X's prosperity"). That fits, but is not specially designed.
- The trend curve has one data point per village day (max. 120 points); the offline report shows only every 10th.
- The old 2D frontend (client/main.ts) does not show the scales of souls, only 3D does.
