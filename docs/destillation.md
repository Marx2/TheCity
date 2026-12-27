# Distillation: a small dialogue model ("dorf-dialog") trained on Gemma-4-26B's outputs

> **Update 2026-12-23:** there is now a Qwen3-4B student, and llama-server solves the Ollama truncation problem. See the section "Qwen3-4B student" at the end.

Status: **trained and evaluated, not deployed.** Nothing in the live game was changed. All servers I started (serve.py, a private Ollama instance) are stopped.

**Result in one sentence:** Qwen3-1.7B with LoRA, trained on 10,374 cleaned Gemma dialogues, matches or beats Gemma on every format metric in `tools/ab-dialog.ts`, using the same prompts. Its German is noticeably clumsier, though: about 3x more odd or invented words. With plain transformers it is only a little faster than Gemma (5.4 s vs 6.9 s median). A faster GGUF/Ollama path runs at 2.3 s, but it still drops answers early (about 4–6 % invalid or cut off), so it is not ready to use.

## 1. Data

Source: `data/llm-capture.jsonl`, records with `tag=brain:dialogue`, `status=ok`, `model=gemma-4-26b`.

| Step | Count |
|---|---|
| Gemma dialogue records (all unique prompts) | 14,229 |
| Test set held out first: random 300 prompts (seed 42), **including** Gemma's failures, so the comparison is fair | 300 |
| Left for training | 13,929 |
| dropped: not strict JSON after removing the ``` fences | 1,459 |
| dropped: unknown speaker name in `wer` (Gemma misspells names, e.g. "Kathina") | 1,122 |
| dropped: empty or missing `text` (broken keys such as `"text temper"`) | 416 |
| dropped: `finish=length` | 113 |
| dropped: `ausgang` ≠ planned outcome (when not neutral) | 111 |
| dropped: line > 140 chars | 72 |
| dropped: self-address (own first name followed by , ! ?) | 41 |
| dropped: wrong line count / speakers not alternating | 14 / 7 |
| dropped: repetition loop (duplicate line or a 3-gram ×3) / duplicate target | 0 / 0 |
| **kept** | **10,574** → train 10,374 + val 200 |

Note: about 24 % of Gemma's raw answers are broken in some way. The server's `looseJson` rescues most of them (its last-resort regex pulls out `wer`/`text` pairs), which is why Gemma still reaches "100 % valid JSON" in ab-dialog.

How the targets were changed:
- Bare **minified** JSON with no fences: `{"zeilen":[{"wer":"A","text":"…"}],"ausgang":"…"}`
- `wer` is normalized to **"A"/"B"**. `whoOf()` in brain.ts already handles this, and it saves tokens. The student always emits A/B.
- Whitespace inside the text is collapsed.

Token lengths (Qwen3 tokenizer, short system prompt): prompt mean 979 / p99 1195 / max 1326; answer mean 186 / p99 285 / max 331; total p99 1414, p99.9 1498, max 1593. I set **max_len 1536**, which covers 99.9 %.

## 2. The exact prompt format the student expects

- **System message:** exactly `Dorfdialog als JSON.` (instead of Gemma's ~400-token system prompt, which makes every prefill about 400 tokens shorter).
- **User message:** unchanged. It is the exact `user` string that `brain.ts dialogue()` builds today (Person A/B profiles, Thema, optional Streitfrage/Haltung/Neuigkeit/Idee, "Was zuletzt im Dorf geschah", "Vorgegebener Ausgang: …", "Schreibe N Zeilen, A (X) beginnt, dann B (Y) …"). The model has learned to depend on the lines "Vorgegebener Ausgang: X." and "Schreibe N Zeilen".
- Chat template: Qwen3 with thinking switched off (the prompt ends with `<|im_start|>assistant\n<think>\n\n</think>\n\n`). serve.py always does this, and it ignores `chat_template_kwargs`.
- Sampling: the same as today: `temperature 0.85`, `max_tokens = 80 + nLines*50`, top_p 1.
- Output: bare minified JSON, `wer` ∈ {"A","B"}. It parses with the existing `looseJson` and `whoOf`, so no parser change is needed.
- Server-side change needed for deployment: when the dialogue LLM is `dorf-dialog`, send `system = "Dorfdialog als JSON."` instead of the long system string. The long prompt was not tested with the student, and it would only cost tokens.

## 3. Training

- Base: `Qwen/Qwen3-1.7B` in bf16. LoRA r=32, alpha=64, dropout 0.05, on q/k/v/o/gate/up/down (34.9 M trainable params, 2 %).
- 1 epoch = 529 optimizer steps. Batches are bucketed by length (≤12k padded tokens per micro-batch, grad-accum 2, so about 20 sequences per step). AdamW, lr 2e-4, warmup about 17 steps, cosine to 10 %. Loss only on answer tokens. Gradient checkpointing on.
- Loss: train 2.04 (step 10) → 1.02 (100) → 0.89 (200) → 0.83 (520). **Val loss 1.003 (100) → 0.920 (200) → 0.837 (final).** Full log: `ai/distill/ckpt-1.7b.log.jsonl`.
- **Time: 132 min** for 1 epoch, while sharing the GPU with Gemma, Jeff and the rest. Two epochs would have taken about 4.5 h, so I chose one.
- **Peak memory:** 9.5 GB allocated by torch, about 10.5 GB reserved. Available system memory stayed at about 35 GB during the run.
  - The first attempt reserved 28 GB because of allocator fragmentation from variable-length batches, and available memory fell to 15 GB. I stopped it at step 200 and restarted with `PYTORCH_CUDA_ALLOC_CONF=expandable_segments:True` plus `empty_cache()` every 10 steps. The logs are under `logs/*aborted*`.
  - The script stops itself (and saves a resumable checkpoint) if available memory drops below 13 GB.

## 4. Evaluation (300 held-out prompts, same scoring code as tools/ab-dialog.ts)

Gemma's figures are the **captured live answers** for the same 300 prompts, with the long system prompt. The student ran on the short system prompt with temperature and max_tokens taken from each request.

| Metric (ab-dialog.ts) | Gemma-4-26B (captured, live) | Student HF bf16 (serve.py) | Student Ollama q8_0 (experimental) |
|---|---|---|---|
| valid JSON | 100.0 % | **100.0 %** | 94.3 % |
| exact line count | 89.3 % | **100.0 %** | 95.1 % |
| correct speaker alternation | 95.5 % | **100.0 %** | 98.6 % |
| addresses themselves | 0.1 % | **0.1 %** | 0.0 % |
| lines with dialect/colloquial speech | 1.7 % | **1.9 %** | 2.0 % |
| lines > 110 chars | 5.0 % | **5.0 %** | 4.4 % |
| outcome as planned | 87.1 % | **99.6 %** | 89.8 % |
| truncated | 1.0 % | **0.0 %** | 3.7 % |
| Ø chars per line | 81 | **83** | 83 |
| Ø output tokens | 200 | **192** | 200 |

| Latency / throughput | Gemma-4-26B (live capture, under game load) | Student HF bf16 (serve.py) | Student Ollama q8_0 |
|---|---|---|---|
| single request, median / p95 | 6.96 s / 10.70 s ¹ | **5.35 s / 7.43 s** (37 tok/s) | 2.32 s / 3.94 s |
| 3 concurrent, median / p95 | 6.87 s / 10.70 s ¹ | **6.60 s / 8.11 s** | 3.20 s / 5.07 s |
| throughput with 3 concurrent | – | 27 dialogues/min (87 tok/s total) | 55 dialogues/min (183 tok/s) |

¹ Gemma's times come from the live capture (vLLM, real concurrency in the game), not a controlled test. All student numbers were measured while vLLM/Gemma and Jeff were serving on the same GPU.

Reading the results:
- **Format and planning:** the student is better than Gemma (100 % exact line count, 100 % correct speaker alternation, 99.6 % outcome as planned, 0 truncations). Part of this is by construction, because the training data was filtered to correct examples.
- **Language quality (not measured by ab-dialog):** the content is on topic and refers to the prompt details (names, news, places), but it is clumsier: slightly illogical sentences, made-up compounds, the occasional English word. A rough proxy is the share of words in the dialogue text that never appear anywhere in the training data: **Gemma 0.62 %, student 1.95 %** (examples: "Tafelblickem", "geschauen", "richtigt", "Ernstgewicht", "decides", "Stars").
- **Speed:** plain transformers is only about 20 % faster than Gemma, because HF `generate` is limited by Python overhead (about 37 tok/s for a 1.7B model). The 2–3x gain needs a real engine.
  - Llama.cpp-GGUF via Ollama gives 2.3 s single, but 4–6 % of its answers are invalid. Ollama stops too early with `finish=length` at about 190 of 380 allowed tokens, sometimes after only 3 tokens. Raising num_ctx to 4k and setting repeat_penalty 1 did not fix it. The cause is unclear (q8 quantization, a GGUF/template issue, or Ollama's batching), and I did not dig further.
- **The 1.7B is not "too weak"** by the agreed metrics, so I did not train a 4B. A Qwen3-4B would probably fix most of the clumsy German, but it would train for about 5 h and be slower to serve.

## 5. Side-by-side examples (15, spread evenly over the test set)

The dialogue samples in this section and in Q4 are German on purpose: the model is trained on German dialogues, so prompts and answers are kept in the original language.

### Example 0
**Prompt (end):**  Vorgegebener Ausgang: einigung. Sie finden zusammen: erst unterschiedliche Sicht oder Zweifel, dann Verständnis; am Ende sind sie sich einig oder verabreden etwas Konkretes. Schreibe 6 Zeilen, A (Sebastian) beginnt, dann B (Franz), immer abwechselnd. Meist ohne Gruß direkt zur Sache; wenn überhaupt, ein knapper, zur Tageszeit und Beziehung passender Gruß (nicht immer „Guten Morgen“).

**Gemma-4-26B:**
- Sebastian: Franz, hast du das gehört? Regina Fischer will die Großbäuerin werden.
- Franz: Das behauptet sie wirklich? Kaspar Winkler wird den Titel sicher nicht kampflos abgeben.
- Sebastian: Es wird laut im Dorf, selbst im Gasthaus beim Krug streiten sie sich schon.
- Franz: Das ist doch nur Gerede, während die Kinder bei der Schule den Lärm machen.
- Sebastian: Vielleicht ist es wahr, aber die Leute im Haus Falk sind auch schon am Kochen.
- Franz: Lass uns später im Krug nachsehen, ob die Geschichte wirklich Hand und Fuß hat.
- _(Outcome: einigung)_

**Student:**
- A: Franz, hast du schon gehört? Regina Fischer will endlich Großbäuerin werden.
- B: Das habe ich gehört, Sebastian. Aber Kaspar Winkler weigert sich, den Titel abzugeben.
- A: Warum soll er das? Er hat doch nur gezielt über den Kornwagen gestritten.
- B: Die Leute im Dorf reden viel zu viel. Vielleicht ist es nur Mitleid mit seinem Sinnen.
- A: Vielleicht, aber Regina ist eine kluge Frau. Das sollte wohl gelingen.
- B: Trotzdem wird es klüger, wenn wir es gemeinsam warten.
- _(Outcome: einigung)_

### Example 20
**Prompt (end):**  Vorgegebener Ausgang: einigung. Sie finden zusammen: erst unterschiedliche Sicht oder Zweifel, dann Verständnis; am Ende sind sie sich einig oder verabreden etwas Konkretes. Schreibe 8 Zeilen, A (Ida) beginnt, dann B (Sebastian), immer abwechselnd. Meist ohne Gruß direkt zur Sache; wenn überhaupt, ein knapper, zur Tageszeit und Beziehung passender Gruß (nicht immer „Guten Morgen“).

**Gemma-4-26B:**
- Ida: Sebastian, hast du das mitbekommen? Theresia Hofer hat Konrad Seidl richtig angefahren.
- Sebastian: Echt jetzt? War das so schlimm, wie die Leute im Krug über das Streitgespräch munkeln?
- Ida: Es waren sehr harte Worte. Konrad stand da wie ein verdutztes Huhn.
- Sebastian: Vielleicht hat er auch etwas Dummes gesagt? Die Leute streiten ja ständig.
- Ida: Ich glaube, Theresia war einfach nur sehr wütend auf ihn.
- Sebastian: Glaubst du, das hat etwas mit dem Streit der Falk-Schwestern auf dem Feld zu tun?
- Ida: Das weiß ich nicht, aber wir sollten später mal am Brunnen lauschen.
- Sebastian: Abgemacht, Ida. Treffen wir uns nach dem Mittagsessen dort?
- _(Outcome: einigung)_

**Student:**
- A: Sebastian, hast du das gehört? Theresia Hofer hat Konrad Seidl heute richtig angegangen.
- B: Echt jetzt? War das wegen dem Streit am Brunnen oder den Worten in den Sternen?
- A: Es waren harte Worte, Sebastian. Manche Leute im Dorf suchen wohl bloß nach Streit.
- B: Vielleicht war es wie bei den Falken beim Feld. Man sollte lieber ein ruhiges Gespräch suchen.
- A: Aber die Worte waren so laut, dass sie durch die Hölle gingen, oder?
- B: Ich glaube, es war nur Unruhe. Die Leute im Dorf vergessen zu leben.
- A: Gott bewahre uns vor so viel Zorn. Lass uns später mal zu Veit oder Selma schauen.
- B: Ja, Ida. Wir können es morgen beim Gasthaus mit anderen Tafelblickem abwaschen.
- _(Outcome: einigung)_

### Example 40
**Prompt (end):**  Vorgegebener Ausgang: einigung. Sie finden zusammen: erst unterschiedliche Sicht oder Zweifel, dann Verständnis; am Ende sind sie sich einig oder verabreden etwas Konkretes. Schreibe 4 Zeilen, A (Simon) beginnt, dann B (Emma), immer abwechselnd. Meist ohne Gruß direkt zur Sache; wenn überhaupt, ein knapper, zur Tageszeit und Beziehung passender Gruß (nicht immer „Guten Morgen“).

**Gemma-4-26B:**
- Simon: Emma, Theresia Hofer redet ständig gegen Konrad Seidl. Glaubst du, das ist wahr?
- Emma: Simon, Konrad Eichler zählt doch eh nur seine Zahlen. Er versteht die Sterne nicht.
- Simon: Vielleicht hat sie recht. Aber ich habe Angst, dass das nur Unruhe bringt.
- Emma: Lass uns morgen einfach wieder gemeinsam zum Waldaltar gehen und nachfragen.
- _(Outcome: einigung)_

**Student:**
- A: Emma, hast du gehört? Theresia Hofer schürt Unruhe gegen Konrad Seidl.
- B: Wirklich? Das passt ja, der Rechenmeister versucht doch nur, die Vorräte zu hängen.
- A: Aber er ist ein Unruhestifter. Wir sollten morgen beim Tempel nachfragen, ob es wirklich so ist.
- B: Gut, Simon. Wenn es stimmt, gehen wir gemeinsam nach dem Rechten im Geist.
- _(Outcome: einigung)_

### Example 60
**Prompt (end):**  Vorgegebener Ausgang: einigung. Sie finden zusammen: erst unterschiedliche Sicht oder Zweifel, dann Verständnis; am Ende sind sie sich einig oder verabreden etwas Konkretes. Schreibe 7 Zeilen, A (Walburga) beginnt, dann B (Anton), immer abwechselnd. Meist ohne Gruß direkt zur Sache; wenn überhaupt, ein knapper, zur Tageszeit und Beziehung passender Gruß (nicht immer „Guten Morgen“).

**Gemma-4-26B:**
- Walburga: Anton, darf man heute wirklich aufs Feld, wenn die Wolken so dunkel sind?
- Anton: Der Regen bringt doch nichts Schlechtes, Walburga. Gott lenkt das Wetter.
- Walburga: Aber die Wolken sehen bedrohlich aus. Ist es nicht besser, im Gebet zu verharren?
- Anton: Ich glaube, wir sollten trotzdem schauen, ob die Ernte trocken bleibt.
- Walburga: Vielleicht ist es ein Zeichen, dass wir heute lieber zu Hause bleiben sollten.
- Anton: Wenn wir gemeinsam beten, wird der Regen sicher nicht zu schlimm sein.
- Walburga: Du hast recht, wir warten einfach ab und vertrauen auf den Herrn.
- _(Outcome: einigung)_

**Student:**
- A: Anton, glaubst du etwa, dass wir am Sonntag auf das Feld gehen dürfen, wenn der Himmel so dunkel wird?
- B: Ach Walburga, der Regen ist doch nur ein Zeichen der Natur. Das Feld braucht Pflege, um es zu retten.
- A: Aber der Sonntag ist heilig, der Herr wird uns schützen. Wir sollten lieber am Altar am Waldrand beten.
- B: Ich weiß nicht, vielleicht ist das Wetter ein Zeichen für uns, aber ich finde es unchristlich, wenn wir nur den Regen nennen.
- A: Vielleicht will er uns nur warnen, damit wir nicht an das Schlimme denken. Wir müssen einfach beten.
- B: Du hast recht, wenn wir die Saat geerntet haben, dass ist ein Segen. Wir gehen lieber zum Gottesdienst.
- A: Genau, wir treffen uns beim Pfarrer und schauen, was der Herr sagt.
- _(Outcome: einigung)_

### Example 80
**Prompt (end):**  Vorgegebener Ausgang: einigung. Sie finden zusammen: erst unterschiedliche Sicht oder Zweifel, dann Verständnis; am Ende sind sie sich einig oder verabreden etwas Konkretes. Schreibe 8 Zeilen, A (Luise) beginnt, dann B (Regina), immer abwechselnd. Meist ohne Gruß direkt zur Sache; wenn überhaupt, ein knapper, zur Tageszeit und Beziehung passender Gruß (nicht immer „Guten Morgen“).

**Gemma-4-26B:**
- Luise: Regina, hast du schon gehört? Franz Kern und Regina Seidl sind jetzt eng befreundet.
- Regina: Ach, das ist ja eine Neuigkeit! Die beiden passen eigentlich gar nicht zusammen.
- Luise: Ich weiß nicht, es wirkt auf mich fast ein wenig verdächtig und unruhig.
- Regina: Vielleicht ist es nur eine gute Verbindung, Luise. Es muss doch nichts Schlechtes sein.
- Luise: Aber schau nur, wie Emma Berger seit dem Besuch des Pilgers wirkt. Das ist seltsam.
- Regina: Das stimmt, sie wirkt fast wie eine junge Frau. Vielleicht ist das Glück im Dorf.
- Luise: Ich hoffe nur, dass Selma Wendland mit ihren Amuletten wirklich hilft.
- Regina: Wir sollten morgen gemeinsam zu Selma gehen und nachsehen, ob es hilft.
- _(Outcome: einigung)_

**Student:**
- A: Regina, hast du schon gehört? Franz Kern und Regina Seidl sind nun eng befreundet.
- B: Ach Luise, das klingt ja wunderbar. Nach dem Streit mit dem Rechenmeister Konrad war das eine große Erdbebung.
- A: Vielleicht hat das Wesen am Tempel auch etwas Näheres über das Wesentliche geschworen.
- B: Du meinst sicher das Gebet. Aber ist es nicht auch nur ein freundlicher Moment zwischen den beiden?
- A: Es schadet keiner doppelten Freundschaft. Ein sauberer Geist tut der Welt gut.
- B: Stimmt, wenn sie sich gut verstehen. Selbst die Amulette von Selma wirken sich bei solchen Zeiten erheblich.
- A: Lass die Selma und ihre Orakel ruhen. Ein treuer Freund ist doch ein Edelstein.
- B: Da hast du recht. Wir sollten sie einfach morgen zu unserem Bäckerhaus aufsuchen.
- _(Outcome: einigung)_

### Example 100
**Prompt (end):**  Vorgegebener Ausgang: einigung. Sie finden zusammen: erst unterschiedliche Sicht oder Zweifel, dann Verständnis; am Ende sind sie sich einig oder verabreden etwas Konkretes. Schreibe 7 Zeilen, A (Johanna) beginnt, dann B (Michael), immer abwechselnd. Meist ohne Gruß direkt zur Sache; wenn überhaupt, ein knapper, zur Tageszeit und Beziehung passender Gruß (nicht immer „Guten Morgen“).

**Gemma-4-26B:**
- Johanna: Michael, das Pendel kreiste links und am nächsten Tag hatte der Müller Bauchweh. Mathilde Weber sagt, das Wasser sei verdorben.
- Michael: Guten Morgen, Johanna. Vielleicht liegt es aber auch einfach an den Kräutern, die wir am Waldrand finden?
- Johanna: Meinst du das ernst? Glaubst du wirklich, dass Kräuter so schlimm sein können wie das Wasser?
- Michael: Ich frage mich nur, ob man den Pflanzen dort draußen wirklich vertrauen kann, wenn sie so seltsam wachsen.
- Johanna: Aber die Kräuter sind doch so wertvoll für die Heilung. Vielleicht ist das Pendel nur ein Zeichen?
- Michael: Lass uns doch morgen zusammen zum Waldrand gehen und die Kräuter genau prüfen, Johanna.
- undefined: Ja, das machen wir! Ich bin so gespannt, was wir dort alles entdecken werden.
- _(Outcome: einigung)_

**Student:**
- A: Michael, hast du gehört? Das Pendel kreiste links und der Müller hatte danach Bauchweh.
- B: Ach, Johanna, das ist doch nur Wahnsinn. Die Natur weiß eben kaum etwas von Gutes.
- A: Aber Mathilde Weber sagt, das Wasser hier am Waldrand ist alt, wenn das Pendel kreiste.
- B: Das ist doch alter Aberglaube. Wem die Kräuter hier am Waldrand nicht gefallen, sollte lieber auf den Pfarrer hören.
- A: Aber die Kräuter könnten doch eine Heilung bringen, wenn wir sie richtig nutzen.
- B: Vielleicht, aber wir sollten erst einmal bei den Pilzrinnen nachfragen, bevor wir sie mit neugierigem Blicke ansiehen.
- A: Du hast recht, Michael. Wir schauen gemeinsam nach, wie die Kräuter am Waldrand aussäugen.
- _(Outcome: einigung)_

### Example 120
**Prompt (end):**  Vorgegebener Ausgang: einigung. Sie finden zusammen: erst unterschiedliche Sicht oder Zweifel, dann Verständnis; am Ende sind sie sich einig oder verabreden etwas Konkretes. Schreibe 6 Zeilen, A (Ludwig) beginnt, dann B (Magdalena), immer abwechselnd. Meist ohne Gruß direkt zur Sache; wenn überhaupt, ein knapper, zur Tageszeit und Beziehung passender Gruß (nicht immer „Guten Morgen“).

**Gemma-4-26B:**
- Ludwig: Magdalena, hast du es schon gehört? Der Dorfrat zahlt 25 Taler für das Narrenfest!
- Magdalena: Ein Fest? Glauben die Männer vom Rat das wirklich ernstlich?
- Ludwig: Ja, und Veit Haberkorn führt den ganzen Umzug an!
- Magdalena: Wenn Veit kommt, wird es sicher lustig, aber ist das Geld nicht zu viel?
- Ludwig: Ach, das wird toll! Wir müssen da unbedingt mit dabei sein.
- Magdalena: Na gut, Ludwig, dann treffen wir uns am Festtag auf dem Platz.
- _(Outcome: einigung)_

**Student:**
- A: Magdalena, hast du gehört? Der Dorfrat zahlt 25 Taler für das Narrenfest!
- B: Das ist viel Geld, Ludwig. Glaubst du wirklich, dass Veit Haberkorn den Umzug anführt?
- A: Ja, Veit wird sicher das Beste tun! Es wird sicher wieder ordentlich lachen.
- B: Komm, lass uns lieber zu den anderen gehen. Ich will sehen, wie die Leute tanzen.
- A: Stimmt, wir können uns sofort unter die Leute mischen und tanzen lassen.
- B: Gut, dann treffen wir uns dort am Felsen beim Dorfplatz.
- _(Outcome: einigung)_

### Example 140
**Prompt (end):**  Vorgegebener Ausgang: streit. Es wird ein echter Streit: Widerworte, Vorwürfe, spitze Bemerkungen, wachsender Ärger; am Ende geht mindestens einer verärgert oder beleidigt. Schreibe 6 Zeilen, A (Benedikt) beginnt, dann B (Theresia), immer abwechselnd. Meist ohne Gruß direkt zur Sache; wenn überhaupt, ein knapper, zur Tageszeit und Beziehung passender Gruß (nicht immer „Guten Morgen“).

**Gemma-4-26B:**
- Benedikt: Theresia, wir sollten das Feld der Witwe nicht einfach so bestellen. Es ist uns nicht immer vergönnt, dass wir alles teilen.
- Theresia: Aber Benedikt, man muss doch helfen, wenn die Vorräte knapp werden. Hunger ist eine harte Lehrmeisterin.
- Benedikt: Du bist noch ein Kind und verstehst die Last der Arbeit nicht. Wer weiß schon, ob das Feld uns überhaupt etwas bringt?
- Theresia: Das ist doch Unsinn! Wenn wir die Witwe unterstützen, stärken wir das ganze Dorf, statt nur an uns selbst zu denken.
- Benedikt: Du bist zu blauäugig. Erst hört man den Aberglauben über das Eisen und nun willst du auch noch die Felder der Witwe bewirtschaften.
- Theresia: Du bist einfach nur stur und meckerst nur herum. Ich habe keine Lust mehr, mit dir über so etwas zu reden!
- _(Outcome: streit)_

**Student:**
- A: Theresia, der Himmel ist zu hell. Die Witwe hat doch kaum noch etwas im Vorrat.
- B: Aber Benedikt, wir müssen doch teilen. Wenn wir nicht helfen, vertrunnt sie später ganz.
- A: Ist es ein Gesetz, der den armen Leuten eine Hand zu verschreiben? Ich weiß nicht.
- B: Du bist so stur. Wenn wir nicht helfen, wird das Getier am Waldrand uns auch noch alles wegnehmen.
- A: Vielleicht hast du recht, aber ich bin nicht diejenige, die geistlich Entscheidungen macht.
- B: Du bist nur unvernünftig! Du redest nur über das Alte, aber das Gebot ist klar!
- _(Outcome: streit)_

### Example 160
**Prompt (end):**  Vorgegebener Ausgang: neutral. Ein lebhafter Plausch mit Meinung, Neckerei oder Neuigkeiten, ohne großen Ausgang. Schreibe 5 Zeilen, A (Theresia) beginnt, dann B (Agnes), immer abwechselnd. Meist ohne Gruß direkt zur Sache; wenn überhaupt, ein knapper, zur Tageszeit und Beziehung passender Gruß (nicht immer „Guten Morgen“).

**Gemma-4-26B:**
- Theresia: Agnes, schau doch die dunklen Wolken. Sollen wir am Sonntag wirklich aufs Feld gehen?
- Agnes: Der Regen ist doch egal, Theresia. Aber ist es nicht ein Segen, wenn die Erde trinkt?
- Theresia: Ich hoffe nur, dass Gott uns nicht zürnt, wenn wir die Arbeit im Regen beginnen.
- Agnes: Ach, du bist so ernst. Der Himmel weint doch nur vor Freude über die Ernte.
- Theresia: Vielleicht ist es auch ein Zeichen, dass wir erst einmal beten sollten.
- _(Outcome: neutral)_

**Student:**
- A: Agnes, glaubst du, der Himmel schickt den Regen für uns auf dem Feld?
- B: Gott schützt uns, Theresia, aber die Wolken sehen doch auch so finster aus.
- A: Ich möchte lieber am Sonntag beten, statt den Arbeitstag zu verpassen.
- B: Das ist doch Unsinn, man muss die Arbeit machen, egal wie dunkel es ist.
- A: Aber wenn wir bis zum Abend aufstehen müssen, ist es doch ein schweres Gewissen.
- _(Outcome: neutral)_

### Example 180
**Prompt (end):**  Vorgegebener Ausgang: einigung. Sie finden zusammen: erst unterschiedliche Sicht oder Zweifel, dann Verständnis; am Ende sind sie sich einig oder verabreden etwas Konkretes. Schreibe 7 Zeilen, A (Michael) beginnt, dann B (Sebastian), immer abwechselnd. Meist ohne Gruß direkt zur Sache; wenn überhaupt, ein knapper, zur Tageszeit und Beziehung passender Gruß (nicht immer „Guten Morgen“).

**Gemma-4-26B:**
- Michael: Sebastian, hast du gehört? Severin Hagedorn hat auf dem Dorfplatz Fragen gestellt.
- Sebastian: Ach, Michael, meinst du die Sache mit den Großvätern? Das hat ja ordentlich Wirbel gemacht.
- Michael: Ja, acht Leute haben bis zum Abend gestritten. Sogar Konrad Lindner ist nun ganz verwirrt.
- Sebastian: Es ist seltsam, wie eine einzige Frage so viel Unruhe stiften kann.
- Michael: Vielleicht ist es wie bei Ludwig und Luise im Gasthaus. Wissen und Aberglaube vermischen sich.
- Sebastian: Eigentlich ist es egal, ob die Ahnen Fremde waren. Wir wissen doch, wer wir heute sind.
- Michael: Da hast du recht. Lass uns morgen zu Severin gehen und ihn fragen, was er genau meinte.
- _(Outcome: einigung)_

**Student:**
- A: Sebastian, hast du gehört? Severin Hagedorn hat auf dem Platz Fragen gestellt, die alle durcheinanderbringen.
- B: Was meinte er denn, Michael? Hat er wieder über die Fremden geredet?
- A: Ja, er fragte, ob unsere Großväter nicht auch Fremde hier waren. Sogar die Leute streiten sich völlig durcheinander.
- B: Das klingt nach viel zu viel Unsinn. Vielleicht ist das nur ein Scherz von Severin.
- A: Ich weiß es auch nicht, aber Konrad Lindner wirkt jetzt völlig verunsichert.
- B: Vielleicht sollten wir lieber zu Hause bleiben und nicht über solche Geschichten reden.
- A: Du hast recht, lass uns jetzt bald zu Hause sein und nichts mehr sagen.
- _(Outcome: einigung)_

### Example 200
**Prompt (end):**  Vorgegebener Ausgang: einigung. Sie finden zusammen: erst unterschiedliche Sicht oder Zweifel, dann Verständnis; am Ende sind sie sich einig oder verabreden etwas Konkretes. Schreibe 5 Zeilen, A (Otto) beginnt, dann B (Matthias), immer abwechselnd. Meist ohne Gruß direkt zur Sache; wenn überhaupt, ein knapper, zur Tageszeit und Beziehung passender Gruß (nicht immer „Guten Morgen“).

**Gemma-4-26B:**
- Otto: Matthias, der neue Stall meiner Luise ist endlich fertig.
- Matthias: Das freut mich für dich, Otto, aber ist der Stall nicht viel zu groß?
- Otto: Er ist groß genug für die Ernte, die ich mir am Tempel erhofft habe.
- Matthias: Solange du damit nicht zu viel Aufsehen erregst, ist es gut.
- Otto: Wir werden ihn einfach ruhig und ordentlich führen.
- _(Outcome: einigung)_

**Student:**
- A: Matthias, Mathilde und ich haben den neuen Stall fertiggesetzt. Es ist endlich ein Stück Schein.
- B: Das ist gut, Otto. Aber sag mir, welche Tuerstange wir jetzt benutzen?
- A: Ich habe den Bergwerkstisch hier am Sonnenhang schon für die fertigen Steine bereitgestellt.
- B: Hoffentlich hält das Stallwerk alle die Jahrhunderte. Es ist doch viel zu teuer für so eine kleine Strecke.
- A: Komm, lass uns lieber zu den Fremden gehen. Wir sollten uns nicht an den Wagen verlieren.
- _(Outcome: einigung)_

### Example 220
**Prompt (end):**  Vorgegebener Ausgang: einigung. Sie finden zusammen: erst unterschiedliche Sicht oder Zweifel, dann Verständnis; am Ende sind sie sich einig oder verabreden etwas Konkretes. Schreibe 7 Zeilen, A (Kaspar) beginnt, dann B (Mathilde), immer abwechselnd. Meist ohne Gruß direkt zur Sache; wenn überhaupt, ein knapper, zur Tageszeit und Beziehung passender Gruß (nicht immer „Guten Morgen“).

**Gemma-4-26B:**
- Kaspar: Mathilde, hast du das Gebrüll auf dem Dorfplatz mitbekommen?
- Mathilde: Ach Kaspar, meinst du den Streit zwischen Martin und Sebastian?
- Kaspar: Ja, sie streiten sich wegen des Glaubens, das ist mir ein Gräuel.
- Mathilde: Ich finde, sie sollten lieber über den neuen Dorfboten schreiben, statt zu schreien.
- Kaspar: Aber solche Unruhe bringt nur Unheil über unser Dorf.
- Mathilde: Vielleicht suchen sie nur nach Antworten, so wie ich am Tempel am Waldrand.
- Kaspar: Wenn wir beide morgen nach dem Gebet dorthin gehen, finden wir vielleicht Ruhe.
- _(Outcome: einigung)_

**Student:**
- A: Mathilde, hast du das auch gehört? Martin und Sebastian streiten sich wieder auf dem Platz.
- B: Meinst du die beiden, die sich immer über den Glauben streiten, Kaspar?
- A: Ja, sie haben sich richtig laut gestritten. Das ist doch gefährlich für unser Dorf.
- B: Vielleicht ist es nur der Zeichen des Alls. Die Welt ist voller Fragen, findest du nicht?
- A: Ich vertraue lieber dem Gebet am Waldrand, als auf solche Zweifel.
- B: Aber die Dinge am Tempel sind unheimlich. Wir sollten gemeinsam beten.
- A: Du hast recht, Mathilde. Lass uns morgen gemeinsam zum Waldrand gehen.
- _(Outcome: einigung)_

### Example 240
**Prompt (end):**  Vorgegebener Ausgang: einigung. Sie finden zusammen: erst unterschiedliche Sicht oder Zweifel, dann Verständnis; am Ende sind sie sich einig oder verabreden etwas Konkretes. Schreibe 5 Zeilen, A (Walburga) beginnt, dann B (Agnes), immer abwechselnd. Meist ohne Gruß direkt zur Sache; wenn überhaupt, ein knapper, zur Tageszeit und Beziehung passender Gruß (nicht immer „Guten Morgen“).

**Gemma-4-26B:**
- Walburga: Agnes, hast du gehört? Cäcilia sagt, die Krähen am Zaun bringen Unglück.
- Agnes: Das ist bestimmt wegen des Pflugs, der mittags brach. Aber sag, sollen wir nicht lieber die alte Mühle neu bauen lassen?
- Walburga: Vielleicht bringt uns das Neue mehr als nur Sorgen. Ein neuer Mahlstein wäre doch eine Hilfe.
- Agnes: Genau! Wenn sie wieder richtig mahlt, können wir das Korn schneller verarbeiten.
- Walburga: Du hast recht. Wir sollten das Thema beim nächsten Treffen im Krug ansprechen.
- _(Outcome: einigung)_

**Student:**
- A: Agnes, die Mühle braucht eine neue Tür. Cäcilia Wolf sagt, Krähen am Morgen bringten das Unglück um den Pflug.
- B: Aber Walburga, ist das nicht gut? Eine neue Mühle wäre viel wert, ich finde, das wäre spannend.
- A: Ich weiß nicht, ob das klare Wasser der Altar verdeutlicht. Sogar Cäcilia sieht doch auch nur ein Zeichen.
- B: Vielleicht ist es doch wahr. Wenn wir die Mühle neu bauen, können wir die Ernte sicherer halten.
- A: Du hast recht, lass uns doch gemeinsam zur Schmiede gehen und nachsehen, ob es gelingt.
- _(Outcome: einigung)_

### Example 260
**Prompt (end):**  Vorgegebener Ausgang: einigung. Sie finden zusammen: erst unterschiedliche Sicht oder Zweifel, dann Verständnis; am Ende sind sie sich einig oder verabreden etwas Konkretes. Schreibe 5 Zeilen, A (Walburga) beginnt, dann B (Albert), immer abwechselnd. Meist ohne Gruß direkt zur Sache; wenn überhaupt, ein knapper, zur Tageszeit und Beziehung passender Gruß (nicht immer „Guten Morgen“).

**Gemma-4-26B:**
- Walburga: Albert, hast du es gehört? Mathilde Haller wird im Dorf nun wirklich geächtet.
- Albert: War das nicht schon immer so, Walburga? Warum ist das jetzt so wichtig?
- Walburga: Benedikt Lang hat nun endlich seine Genugtuung. Es ist eine schwere Zeit für sie.
- Albert: Vielleicht ist sie nur eine einsame Frau. Alle reden nur schlecht über sie.
- undefined: Es mag sein, aber wir sollten sie nicht ganz vergessen. Wir sehen uns später am Waldrand.
- _(Outcome: einigung)_

**Student:**
- A: Albert, hast du das gehört? Benedikt Lang hat Mathilde Haller nun endlich gefeiert.
- B: Das ist ja seltsam, Walburga. Warum wird sie nun so schlecht angesehen?
- A: Regina Falk erzählte es mir. Es scheint, als würde der Streit im Dorf nun enden.
- B: Meinst du wirklich? Die Menschen reden nur noch so viel darüber.
- A: Ach Albert, wir sollten lieber zu den Wunderfrauen und dem Gaukler Veit gehen.
- _(Outcome: einigung)_

### Example 280
**Prompt (end):**  Vorgegebener Ausgang: einigung. Sie finden zusammen: erst unterschiedliche Sicht oder Zweifel, dann Verständnis; am Ende sind sie sich einig oder verabreden etwas Konkretes. Schreibe 5 Zeilen, A (Johann) beginnt, dann B (Xaver), immer abwechselnd. Meist ohne Gruß direkt zur Sache; wenn überhaupt, ein knapper, zur Tageszeit und Beziehung passender Gruß (nicht immer „Guten Morgen“).

**Gemma-4-26B:**
- Johann: Xaver, die Vorratskammer ist voll, aber darf man das Korn wirklich nur für sich behalten?
- Xaver: Johann, Konrad Eichler hat es ja auch nur gekauft, damit wir nicht verhungern.
- Johann: Aber was ist mit denen, die nichts haben? Man muss doch auch teilen.
- Xaver: Du hast recht, wenn wir alles horten, hilft das den Armen auch nicht.
- Johann: Dann bringen wir morgen etwas von unserem Getreide zu den Bedürftigen.
- _(Outcome: einigung)_

**Student:**
- A: Xaver, wir müssen das Korn lieber nicht so weit horten, das ist doch unchristlich.
- B: Aber Johann, wenn wir alles weggeben, was bleibt dann, um den Hunger zu stillen?
- A: Die Vorräte sind doch nur für jetzt da, aber wir sollten unseren Bürgern helfen.
- B: Vielleicht hat der Wanderhändler recht und wir sollten das Gold lieber teilen.
- A: Du hast recht, Xaver. Morgen bringen wir den ersten Teil der Speise an die Armen.
- _(Outcome: einigung)_

## 6. Files

- `ai/distill-venv/`: Python env (torch 2.13.0+cu130, transformers 5.27.1, peft 0.22.0, trl 1.20.0 (installed but unused), gguf).
- `ai/distill/qwen3-1.7b-dorf/`: **merged model** (bf16 safetensors + tokenizer, 3.3 GB).
- `ai/distill/qwen3-1.7b-dorf-lora/`: LoRA adapter (144 MB).
- `ai/distill/serve.py`: OpenAI-compatible server (`/v1/chat/completions`, `/v1/models`, `/health`), model name `dorf-dialog`, **127.0.0.1:8015**. It batches requests that arrive together (up to 8, 15 ms window) and honours temperature and max_tokens per request. It uses about 4–5 GB of GPU memory. Start it with:
  `/srv/thecity/ai/distill-venv/bin/python /srv/thecity/ai/distill/serve.py` (it is currently stopped).
- `ai/distill/scripts/prep.py`: cleaning and split; `train.py`: LoRA SFT (resumable); `eval-dialog.ts`: ab-dialog scoring against the test set (`bun ai/distill/scripts/eval-dialog.ts [n] [parallel] [tag] [short|long]`, env `LLM_URL`); `examples.ts`: side-by-side examples.
- `ai/distill/data/`: `train.jsonl`, `val.jsonl`, `test.jsonl` (300 held-out prompts with Gemma's answer and its latency), `stats.json`.
- `ai/distill/eval/`: all metric tables (`*.md`) and raw answers (`*-rows.json`). The HF results are `student-1.7b-par3*` and `student-1.7b-par1*`; the Ollama results are `student-1.7b-q8-ollama-*`.
- `ai/distill/logs/`: training, server and pip logs.
- `ai/distill/ollama/`: experimental. `dorf-q8_0.gguf` (1.8 GB, converted with llama.cpp's `convert_hf_to_gguf.py` in `ai/distill/ext/llama.cpp`) and a `Modelfile` with a no-think template. To try it: run your own `OLLAMA_HOST=127.0.0.1:11435 OLLAMA_MODELS=… ollama serve`, then `ollama create dorf-dialog -f Modelfile`. The model store was deleted.

## 7. Known gaps / next steps

1. **Fluency:** the student writes clumsier German than Gemma. Gemma is fine on structure but sometimes brittle on syntax; the student is the opposite. Options: train a Qwen3-4B the same way, or train the 1.7B for a second epoch (val loss was still falling: 0.920 → 0.837).
2. **Speed:** a fast engine is needed for a real gain. vLLM in its own venv (with a small `--gpu-memory-utilization`) or llama.cpp `llama-server` should give about 2–3 s per dialogue. The Ollama early-stop problem has to be solved or avoided first (try an f16 GGUF or llama-server directly).
3. **Coverage:** the student only knows the `dialogue()` prompt format as it is today. If brain.ts changes the user prompt (new fields, a different "Schreibe N Zeilen" wording), the student needs retraining or at least a re-check.
4. The test prompts come from the same capture period as the training data, so this eval does not show robustness to new world situations.
5. serve.py is single-process HF code with no streaming, no auth, and no queue limit. That is fine for testing, not for production load.

---

# Qwen3-4B student (2026-12-23)

Status: **trained and evaluated, not deployed.** No change to the live game. All servers I started (serve.py, llama-server) are stopped. Jeff (:8013) and vLLM/Gemma (:8000) were never touched.

**Result in short:** the 4B student keeps the perfect format scores of the 1.7B and writes better German: about 30 % fewer odd or invented words. That is still about 2.5–3x as many as Gemma. The Ollama early-stop problem is gone: the same GGUF on plain `llama-server` gives **0 invalid and 0 cut-off answers out of 300**. Speed: the 4B as **q4_K_M on llama-server is 3.0 s median single and 3.9 s with 3 concurrent**. The 1.7B q8_0 on llama-server is 2.2 s / 2.8 s. Gemma live is about 6.9 s.

## Q1. Training (same recipe as for 1.7B)

- Base `Qwen/Qwen3-4B` (HF, bf16), LoRA r=32 / alpha=64 / dropout 0.05 on q/k/v/o/gate/up/down (66 M trainable params, 1.6 %). lr 2e-4, cosine to 10 %, loss on answer tokens only, maxlen 1536, 1 epoch, gradient checkpointing, `PYTORCH_CUDA_ALLOC_CONF=expandable_segments:True`.
- Micro-batches: **tok_budget 8000 × accum 3**, about the same tokens per step as the 1.7B run (12000 × 2). That gives 544 optimizer steps.
- First attempt (12000 × 2): torch reserved 17 GB. While I also ran a llama-server test, available memory drifted to 15 GB, and my watchdog (`scripts/memwatch.sh`, which kills my own PIDs below 15.5 GB) stopped both. I restarted with 8000 × 3 and did not run anything else in parallel. The rerun peaked at 13.6 GB allocated / 14.8 GB reserved, and available memory stayed at about 30 GB the whole time.
- **Time: 261 min.** Checkpoints every 30 steps (`--ck_every 30`). `train.py` got the new flags `--min_avail` and `--ck_every`.
- Val loss: 0.854 (100) → 0.795 (200) → 0.761 (300) → 0.734 (400) → 0.718 (500) → **0.715 final**. The 1.7B reached 0.837. Log: `ai/distill/ckpt-4b.log.jsonl`.

Command used:
```
cd /srv/thecity/ai/distill && PYTORCH_CUDA_ALLOC_CONF=expandable_segments:True ../distill-venv/bin/python scripts/train.py \
  --model Qwen/Qwen3-4B --out /srv/thecity/ai/distill/ckpt-4b --epochs 1 --lr 2e-4 --tok_budget 8000 --accum 3 \
  --maxlen 1536 --r 32 --gc 1 --resume 1 --min_avail 16 --ck_every 30
```

## Q2. Evaluation (300 held-out prompts, ab-dialog scoring, short system prompt, temperature and max_tokens per request)

Gemma = the captured live answers. "par3" = 3 concurrent requests over all 300 prompts. Single-request latency = the first 60 prompts, one at a time. All runs shared the GPU with live Gemma and Jeff.

| Metric | Gemma-4-26B (live) | 1.7B HF bf16 | 1.7B q8_0 llama.cpp | 4B HF bf16 | 4B q8_0 llama.cpp | 4B q4_K_M llama.cpp |
|---|---|---|---|---|---|---|
| valid JSON | 100.0 % | 100.0 % | 100.0 % | 100.0 % | 100.0 % | 100.0 % |
| exact line count | 89.3 % | 100.0 % | 100.0 % | 100.0 % | 100.0 % | 100.0 % |
| correct speaker alternation | 95.5 % | 100.0 % | 100.0 % | 100.0 % | 99.9 % | 100.0 % |
| addresses themselves | 0.1 % | 0.1 % | 0.1 % | 0.0 % | 0.0 % | 0.1 % |
| lines with dialect/colloquial speech | 1.7 % | 1.9 % | 1.8 % | 1.9 % | 2.2 % | 2.3 % |
| lines > 110 chars | 5.0 % | 5.0 % | 5.7 % | 3.5 % | 4.5 % | 5.8 % |
| outcome as planned | 87.1 % | 99.6 % | 100.0 % | 100.0 % | 100.0 % | 100.0 % |
| truncated (finish=length) | 1.0 % | 0.0 % | 0.0 % | 0.0 % | 0.0 % | 0.0 % |
| Ø chars per line | 81 | 83 | 84 | 83 | 83 | 84 |
| Ø output tokens | 200 | 192 | 194 | 191 | 192 | 194 |
| **words unknown vs. training vocab** | **0.60 %** | 1.95 % | 1.76 % | **1.38 %** | **1.33 %** | 1.51 % |
| …of which also not in `/usr/share/dict/ngerman` (≈ invented/misspelt) | **0.17 %** | 0.74 % | 0.65 % | **0.48 %** | **0.49 %** | 0.53 % |
| latency single, median / p95 | 6.71 / 10.70 s ¹ | 5.35 / 7.43 s | **2.18 / 5.22 s** | 10.38 / 14.77 s | 4.16 / 5.94 s | **3.01 / 4.01 s** |
| latency 3 concurrent, median / p95 | 6.87 / 10.70 s ¹ | 6.60 / 8.11 s | **2.79 / 3.99 s** | 12.45 / 15.04 s | 5.37 / 10.47 s | **3.92 / 5.45 s** |
| throughput at 3 concurrent | – | 27 dlg/min | **63 dlg/min** | 14 dlg/min | 31 dlg/min | 45 dlg/min |
| decode speed, single | – | 37 tok/s | 75 tok/s | 19 tok/s | 46 tok/s | 64 tok/s |
| memory used (MemAvailable drop, loaded and warm) | (vLLM, shared) | ~4–5 GB | 4.0 GB | 10.0 GB | 6.8 GB | 5.1 GB |

¹ Gemma's times come from the live capture under real game load, not a controlled test.

The unknown-word proxy is `scripts/vocab.py`: the share of word tokens in the dialogue text that never appear in `train.jsonl`. The second row also requires that the word is missing from the system German word list, which removes valid but rare words such as "hinzuweisen" or "seltenen". Examples of what is left: 1.7B "Erdbebung", "fertiggesetzt", "leichtgültig", "decides"; 4B "schwertmässig", "höhngierig", "Vogelgefeder", "spitzrig"; Gemma "lautstichiger", "ausmachenten".

Reading the results:
- **Format:** both students are perfect and better than Gemma. The 4B shows no regression, and q8 and q4 quantization do not hurt format at all.
- **Language:** the 4B is clearly better than the 1.7B. Sentences hang together more often, and it makes fewer made-up compounds and fewer English leaks (still occasionally "on", "only", "maybe"). It is still not at Gemma's level: some odd logic, a wrong name now and then ("Reginald" for Regina), single invented words. q4_K_M costs a little quality (0.53 % vs 0.49 % invented, 1.51 % vs 1.33 % unknown), but it is still better than the 1.7B at any precision.
- **Speed:** plain HF `generate` is unusable for the 4B (10–12 s). llama.cpp is limited by memory bandwidth on the GB10 while Gemma also runs: about 46 tok/s for 4B q8, 64 tok/s for 4B q4_K_M, 75 tok/s for 1.7B q8. Only the 1.7B clearly beats the "median < 3 s" goal. The 4B q4_K_M is right at it (3.0 s single, 3.9 s under 3 concurrent).
- **Speculative decoding** (4B q8 target + 1.7B dorf q8 draft, `--spec-type draft-simple --spec-draft-n-max 8`) was **slower**: 5.1 s instead of 4.2 s. With sampling at temperature 0.85, only 33–40 % of the drafted tokens were accepted. The probe is in `eval/student-4b-q8-specdraft-probe.md`. Not worth it.

## Q3. The Ollama truncation problem, solved by not using Ollama

- The same `dorf-q8_0.gguf` (1.7B) on `llama-server` built from `ext/llama.cpp` (commit b580dc1, CUDA, sm_121) gives **0/300 invalid, 0/300 `finish=length`**. Ollama gave 11–13/300 `length` and 4–6 % invalid.
- Even with Ollama's runner flags copied onto llama-server (`--context-shift --keep 4 -b 1024 -ub 1024`, the same `-c 12288 -np 3`), there were 0 truncations in 150 prompts (`eval/student-1.7b-ollamaflags.md`). So neither the quantization, the GGUF, the context size nor the batching is the cause. The problem sits in Ollama's own layer (Go template, stop-token handling, or its OpenAI max_tokens → num_predict mapping). I did not dig further, because it is simply avoided.
- Correct llama-server setup (it is in `scripts/llama-serve.sh`):
  - `--jinja --reasoning off`. This uses the GGUF's own Qwen3 template, and the prompt ends with `<|im_start|>assistant\n<think>\n\n</think>\n\n`, exactly as in training. I checked this with `/apply-template`.
  - Do **not** use `--reasoning-format none`. With it, llama-server echoes the prefilled `<think></think>` block into `content`.
  - `--top-k 0 --top-p 1 --min-p 0`, the same sampling as serve.py and training (llama-server's defaults would be top_k 40 / min_p 0.05).
  - The EOG token `<|im_end|>` is taken from the GGUF, so no stop strings are needed.
  - `max_tokens` from the request maps 1:1 to n_predict.
  - `-c 12288 -np 3` gives 4096 tokens per slot (prompt ≤ 1.4k + answer ≤ 480).

## Q4. Side-by-side examples (Gemma / 1.7B HF / 4B q8_0 llama.cpp)

10 prompts spread over the test set; the full file is `ai/distill/eval/student-4b-examples.md`. The students write `A`/`B`; Gemma writes names.

### Example 7
**Prompt (end):**  Vorgegebener Ausgang: einigung. Sie finden zusammen: erst unterschiedliche Sicht oder Zweifel, dann Verständnis; am Ende sind sie sich einig oder verabreden etwas Konkretes. Schreibe 6 Zeilen, A (Hedwig) beginnt, dann B (Ida), immer abwechselnd. Meist ohne Gruß direkt zur Sache; wenn überhaupt, ein knapper, zur Tageszeit und Beziehung passender Gruß (nicht immer „Guten Morgen“).

**Gemma-4-26B:**
- Hedwig: Ida, hast du schon gehört? Der stille Pilger Raffael soll ein Heiliger sein.
- Ida: Echt? Sagten die Leute nicht, dass es dort, wo er war, bald besser wird?
- Hedwig: Fünfundfünzig Leute schwören es. Sogar nach dem Misserfolg mit dem Salz von Regina Seidl.
- Ida: Wenn er wirklich ein Heiliger ist, wird uns das Glück bringen, oder?
- Hedwig: Ich glaube es. Wir sollten ihn bald besuchen, um die Segnungen zu sehen.
- Ida: Ja, lass uns morgen früh gemeinsam zum Waldrand gehen und schauen.
- _(Outcome: einigung)_

**Qwen3-1.7B student:**
- A: Ida, hast du das schon gehört? Der stille Pilger Raffael soll ein Heiliger sein.
- B: Hedwig, meinst du wirklich? Ich habe gehört, dass dort, wo er war, es besser wird.
- A: Fünfzig Leute schwören es sogar! Glaubst du, er kommt wirklich wieder zu uns?
- B: Vielleicht, aber Regina hat doch mit Salz auf die Schwelle nicht geholfen.
- A: Das hat nichts mit dem Pilger zu tun. Wir sollten einfach auf den Segen hoffen.
- B: Du hast recht, Hedwig. Lass uns später zusammen zu den Fremden gehen.
- _(Outcome: einigung)_

**Qwen3-4B student:**
- A: Ida, hast du schon gehört? Man sagt, Raffael sei ein Heiliger.
- B: Hörst du das auch? Fünfzig Leute schwören, dass es dort besser wird.
- A: Ach, glaubst du das wirklich? Regina Seidl hat doch auch nichts mehr glauben wollen.
- B: Vielleicht ist es wahr, auch wenn Reginald mit Salz auf der Schwelle gescheitert war.
- A: Vielleicht ist er einfach ein guter Mann, wie die Leute behaupten.
- B: Lass uns morgen gemeinsam am Waldrand schauen, ob man da etwas Spuren sieht.
- _(Outcome: einigung)_

### Example 37
**Prompt (end):**  Vorgegebener Ausgang: neutral. Ein lebhafter Plausch mit Meinung, Neckerei oder Neuigkeiten, ohne großen Ausgang. Schreibe 5 Zeilen, A (Simon) beginnt, dann B (Elisabeth), immer abwechselnd. Meist ohne Gruß direkt zur Sache; wenn überhaupt, ein knapper, zur Tageszeit und Beziehung passender Gruß (nicht immer „Guten Morgen“).

**Gemma-4-26B:**
- Simon: Elisabeth, die Fischersfrau hat bei Vollmond im Fluss gebadet und kurz darauf ein Kind bekommen.
- Elisabeth: Das ist doch nur Zufall, Simon. Du glaubst wohl bald auch noch, dass der stille Pilger ein Heiliger ist.
- Simon: Es ist kein Zufall, das Wasser trägt den Segen! Ich werde es selbst versuchen, wenn der nächste Mond voll ist.
- Elisabeth: Vorsicht, du wirst nur die Kälte spüren, nicht den Segen. Bleib lieber bei dem, was wir kennen.
- Simon: Du bist zu vorsichtig, aber ich werde dem höheren Wesen am Tempel um Erlaubnis bitten.
- _(Outcome: neutral)_

**Qwen3-1.7B student:**
- A: Elisabeth, hast du es auch gesehen? Die Fischersfrau hat bei Vollmond im Fluss gebadet.
- B: Ach Simon, das ist doch nur Zauberei. Ein Kind kommt bei guter Ernte, nicht bei dem Mond.
- A: Es ist kein Zauberei, das Wetter war anmutig, die Natur lenkt den Segen.
- B: Vielleicht liegt es eher am Rechen. Die Leute sagen, Raffael sei ein Heiliger.
- A: Du bist nur ängstlich. Wenn das Mondlicht so rein ist, ist das Kind sicher.
- _(Outcome: neutral)_

**Qwen3-4B student:**
- A: Elisabeth, hast du gehört? Die Fischersfrau hat bei Vollmond im Fluss gebadet und nun ein Kind bekommen.
- B: Ach Simon, das ist doch nur Zufall. Die Frau war bestimmt einfach gut vorgesorgt.
- A: Nein, es ist ein wahres Zeichen. Ein Bad im Fluss bei Vollmond schenkt den Kindersegen!
- B: Du glaubst wohl wieder jeden Unsinn, den man hier am Waldrand verbreitet.
- A: Tue ich nicht. Ich habe es beim letzten Mal am Tempel gesehen und es ist wahr.
- _(Outcome: neutral)_

### Example 67
**Prompt (end):**  Vorgegebener Ausgang: einigung. Sie finden zusammen: erst unterschiedliche Sicht oder Zweifel, dann Verständnis; am Ende sind sie sich einig oder verabreden etwas Konkretes. Schreibe 6 Zeilen, A (Rosa) beginnt, dann B (Otto), immer abwechselnd. Meist ohne Gruß direkt zur Sache; wenn überhaupt, ein knapper, zur Tageszeit und Beziehung passender Gruß (nicht immer „Guten Morgen“).

**Gemma-4-26B:**
- Rosa: Otto, darf man am Sonntag überhaupt auf das Feld, wenn der Himmel so grau aussieht?
- Otto: Rosa, der Regen ist eine Prüfung Gottes, aber die Arbeit muss doch erledigt werden.
- Rosa: Aber der Pfarrer sagt, der Sonntag ist für den Herrn, nicht für die schwere Arbeit.
- Otto: Vielleicht ist es auch ein Zeichen, dass wir innehalten und beten sollen.
- Rosa: Wenn wir nur säen, während der Regen kommt, ist das dann nicht ein Zeichen von Hochmut?
- undefined: Du hast recht, Rosa, wir sollten lieber erst am Montag wieder auf die Felder gehen.
- _(Outcome: einigung)_

**Qwen3-1.7B student:**
- A: Guten Morgen, Otto. Sollen wir denn das Feld jetzt bestellen?
- B: Ich weiß nicht, Rosa. Das Schnittfeld wirkt so viel blass.
- A: Der Pfarrer sagt, wir sollen auf das Gebet achten. Der Regen ist ein Zeichen.
- B: Aber wenn die Wolken so dunkel sind, ist das Feld doch gefährlich.
- A: Wir müssen warten, bis der Herr uns das richtige Zeichen gibt.
- B: Da hast du recht. Wir gehen morgen früh zu den Himmelen.
- _(Outcome: einigung)_

**Qwen3-4B student:**
- A: Guten Morgen, Otto. Glaubst du wirklich, dass der Himmel uns schon am Sonntag erlaubt, das Feld zu betreten?
- B: Rosa, die Wolken über dem Wald sehen bedrohlich aus. Sollten wir nicht lieber den Segen suchen?
- A: Der Pfarrer würde uns sicher warnen, aber der Regen könnte das Korn beim Säen schwertmässig machen.
- B: Vielleicht ist es ein Zeichen Gottes, dass wir nach der Arbeit zuhause bleiben sollen.
- A: Du hast recht, wir sollten lieber in der Kirche beschwören, statt über die Felder zu reden.
- B: Es ist sicherer, wenn wir am Sonntag im Gebet verharren, statt gegen den Wind zu kämpfen.
- _(Outcome: einigung)_

### Example 97
**Prompt (end):**  Vorgegebener Ausgang: einigung. Sie finden zusammen: erst unterschiedliche Sicht oder Zweifel, dann Verständnis; am Ende sind sie sich einig oder verabreden etwas Konkretes. Schreibe 6 Zeilen, A (Sebastian) beginnt, dann B (Mathilde), immer abwechselnd. Meist ohne Gruß direkt zur Sache; wenn überhaupt, ein knapper, zur Tageszeit und Beziehung passender Gruß (nicht immer „Guten Morgen“).

**Gemma-4-26B:**
- Sebastian: Mathilde, warum blickst du so ernst? Die Wolken bringen doch nur Regen, keinen Segen.
- Mathilde: Sebastian, wir müssen am Sonntag beten, statt auf den Feldern zu arbeiten. Gott fordert Ruhe.
- Sebastian: Glaubst du wirklich, dass die Kirche uns den Regen verbietet? Das ist doch nur altenen Aberglauben.
- Mathilde: Es geht um den Respekt vor dem Höheren, nicht um den Glauben an die Obrigkeit.
- Sebastian: Wenn die Ernte vertrocknet, hilft uns auch kein Gebet am Tempel. Wir müssen das Feld bestellen.
- Mathilde: Na gut, lass uns morgen früh gemeinsam schauen, ob wir die Arbeit rechtzeitig beenden.
- _(Outcome: einigung)_

**Qwen3-1.7B student:**
- A: Mathilde, wenn der Regen am Sonntag kommt, sollte ich lieber nur schauen, ob der Boden unter unseren Köpfen trocken ist.
- B: Sebastian, der Himmel bittet uns doch um Trost, nicht um den Erfolg beim Feld.
- A: Der Herr wird uns schützen, wenn wir den Regen einfach ignorieren.
- B: Aber die Kirche schickt uns Zeichen, wenn das Wetter droht, Sebastian.
- A: Vielleicht ist es auch nur das Wetter, das wir uns im Glauben nicht alles vorstellen wollen.
- B: Komm, wir schauen einfach zu, ob wir uns an die Arbeit halten dürfen, wenn der Himmel so hockt.
- _(Outcome: einigung)_

**Qwen3-4B student:**
- A: Mathilde, die Wolken über dem Waldrand sehen gar nicht gut aus. Warum müssen wir am Sonntag aufs Feld, wenn die Kirche uns betet?
- B: Sebastian, wir müssen beten, damit der Regen kommt. Gott schickt uns das Wetter, wenn wir flehen.
- A: Glaubst du wirklich, dass der Herr uns allein lässt? Die Natur hat ihre eigenen Regeln.
- B: Das höhere Wesen am Waldrand hört unser Gebet. Wenn wir die Arbeit verlassen, bereitet das Schicksal Unheil.
- A: Vielleicht ist es auch nur der Wind, der die Wolken treibt. Aber wir müssen die Ernte retten.
- B: Soll ich die Sonntag friedlich durchbringen oder verspüren? Lass uns am Sonntag früh aufbrechen und beten.
- _(Outcome: einigung)_

### Example 127
**Prompt (end):**  Vorgegebener Ausgang: einigung. Sie finden zusammen: erst unterschiedliche Sicht oder Zweifel, dann Verständnis; am Ende sind sie sich einig oder verabreden etwas Konkretes. Schreibe 7 Zeilen, A (Michael) beginnt, dann B (Agnes), immer abwechselnd. Meist ohne Gruß direkt zur Sache; wenn überhaupt, ein knapper, zur Tageszeit und Beziehung passender Gruß (nicht immer „Guten Morgen“).

**Gemma-4-26B:**
- Michael: Hör mal, Agnes, Lorenz Pichler läuft wohl gerade durch die Wälder.
- Agnes: Meinst du, er sucht nach den Pilzen, die Martin Fischer gestern fand?
- Michael: Vielleicht, aber ich hoffe, er bleibt fern von den Wölfen am Waldrand.
- Agnes: Wieso betest du immer an diesen Steintempel, Michael?
- Michael: Dort oben erfährt man doch Schutz, wenn die Gefahr naht.
- Agnes: Das ist doch nur alter Aberglaube, der nicht wirklich hilft.
- Michael: Du bist noch klein, aber wir gehen später gemeinsam zum Waldrand.
- _(Outcome: einigung)_

**Qwen3-1.7B student:**
- A: Agnes, hast du gehört? Lorenz Pichler wandert jetzt in der Gegend herum.
- B: Das ist ja seltsam, Michael. War das nicht der Wanderer, der uns vorhin erzählte?
- A: Ja, und er scheint sehr eifrig zu sein. Meinst du, er sucht etwas Besonderes?
- B: Vielleicht ist er nur so neugierig. Aber er wirkt doch so unbekannt.
- A: Glaubst du, er könnte etwas Neues oder eine Sache im Dorf finden?
- B: Vielleicht ist er ja wie der Pilger Raffael und bringt uns viel Geschichten.
- A: Komm, wir beobachten ihn einfach mal zusammen. Er ist viel zu interessant.
- _(Outcome: einigung)_

**Qwen3-4B student:**
- A: Agnes, hast du schon gehört? Lorenz Pichler wandert wohl jetzt durch unser Dorf.
- B: Ist er das? Ich bin gespannt, was er bei uns entdeckt.
- A: Konrad Seidl sagt, er erkundet die Gegend. Das klingt nach spannenden Zeiten.
- B: Aber ist das nicht gefährlich? Ich traue fremden Leuten nicht.
- A: Komm, sei nicht so ängstlich. Er hat doch nur Neugierde, wie ich selbst bei neuen Dingen.
- B: Vielleicht hast du recht. Wenn er freundlich bleibt, ist er sicher.
- A: Genau so ist es. Lass uns ihn später gemeinsam beim Brunnen beobachten.
- _(Outcome: einigung)_

### Example 157
**Prompt (end):**  Vorgegebener Ausgang: einigung. Sie finden zusammen: erst unterschiedliche Sicht oder Zweifel, dann Verständnis; am Ende sind sie sich einig oder verabreden etwas Konkretes. Schreibe 6 Zeilen, A (Paul) beginnt, dann B (Konrad), immer abwechselnd. Meist ohne Gruß direkt zur Sache; wenn überhaupt, ein knapper, zur Tageszeit und Beziehung passender Gruß (nicht immer „Guten Morgen“).

**Gemma-4-26B:**
- Paul: Konrad, hast du gehört? Veit Haberkorn legt Kupfer in die Erde!
- Konrad: Ja, Paul. Die Alten schütteln nur den Kopf über diesen Zauber.
- Paul: Aber die Kinder sind so begeistert! Wird das Korn wirklich reich?
- Konrad: Vielleicht ist es nur ein Trick. Aber es ist doch eine interessante Idee.
- Paul: Ich finde, man sollte alles teilen, was man Neues sieht.
- Konrad: Komm, wir schauen morgen nach dem Acker, ob das Kupfer dort liegt.
- _(Outcome: einigung)_

**Qwen3-1.7B student:**
- A: Konrad, hast du gehört? Veit Haberkorn legt Kupfermünzen in die Ackerfurche!
- B: Das klingt nach dem Unsinn des Gauklers, Paul. Die Alten ähnen doch nur vor Verwirrung.
- A: Aber sie sind doch so stolz auf den Erfolg! Die Kinder sind begeistert!
- B: Vielleicht ist es ein Zeichen, aber ich bezweifle, dass die Mehlkorn am Waldrand genau so viel bringt.
- A: Glaubst du, die Münzen bringen reiches Korn? Das wäre doch eine wahre Kraft!
- B: Vielleicht. Wir schauen es morgen beim Gewinn wieder zusammen.
- _(Outcome: einigung)_

**Qwen3-4B student:**
- A: Konrad, hast du das gehört? Veit Haberkorn legt Kupfermünzen in die Ackerfurche!
- B: Ach, das ist doch Unsinn, Paul. Die Alten schütteln nur den Kopf über so einen Tratsch.
- A: Aber die Kinder sind völlig begeistert! Das Korn wird dadurch sicher reichlicher.
- B: Glaubst du wirklich, dass Münzen das Korn bringen? Das klingt nach bloßem Hokuspokus.
- A: Vielleicht hilft es doch, wenn man es einfach so macht? Alles hat einen Sinn.
- B: Vielleicht. Aber ich werde beim nächsten Mal am Altar am Waldrand für das Korn beten.
- _(Outcome: einigung)_

### Example 187
**Prompt (end):**  Vorgegebener Ausgang: einigung. Sie finden zusammen: erst unterschiedliche Sicht oder Zweifel, dann Verständnis; am Ende sind sie sich einig oder verabreden etwas Konkretes. Schreibe 6 Zeilen, A (Georg) beginnt, dann B (Konrad), immer abwechselnd. Meist ohne Gruß direkt zur Sache; wenn überhaupt, ein knapper, zur Tageszeit und Beziehung passender Gruß (nicht immer „Guten Morgen“).

**Gemma-4-26B:**
- Georg: Konrad, hast du es schon gehört? Emil Seidl hat am Forellenbach einen riesigen Fang gemacht.
- Konrad: Das ist ja großartig, Georg! Aber sag mir, ist das nicht eher ein Zeichen für böses Omen?
- Georg: Ach was, das ist doch nur ein Glück beim Fischen. Die Forellen sind dort einfach besonders groß.
- Konrad: Vielleicht, aber ich habe am Waldrand seltsame Dinge gesehen. Das bereitet mir Unbehagen.
- Konrad: Du bist ein optimistisches Kind. Komm, lass uns morgen zusammen zum Bach gehen und nachsehen.
- _(Outcome: undefined)_

**Qwen3-1.7B student:**
- A: Konrad, hast du schon gehört? Emil Seidl hat am Forellenbach einen prächtigen Fang gemacht.
- B: Ein prächtiger Fang? Das klingt nach viel Arbeit, Georg. Hat er viel fischen müssen?
- A: Vielleicht. Ich hoffe, er teilt den Fang mit uns, damit wir auch glücklich sind.
- B: Ich bin unruhig wegen des Wesens am Waldrand. Vielleicht ist das Wasser dort auch gefährlich.
- A: Ach Konrad, das ist doch nur Aberglaube. Die Leute reden nur über fremde Wesen.
- B: Vielleicht hast du recht. Lass uns morgen gemeinsam zum Bach gehen, Georg.
- _(Outcome: einigung)_

**Qwen3-4B student:**
- A: Konrad, hast du schon gehört? Emil Seidl kommt mit einem prächtigen Fang vom Forellenbach zurück!
- B: Das klingt ja großartig, Georg. Hoffentlich bringt er auch ein Stück für uns mit.
- A: Aber wer weiß, ob das nicht nur ein Märchen ist wie das von Bartimäus im Gasthaus.
- B: Ach Georg, sei nicht so skeptisch. Wenn es stimmt, wird das genau das sein, was wir brauchen.
- A: Vielleicht sollten wir morgen gemeinsam zum Bach gehen und nachsehen, ob er wirklich da ist.
- B: Das ist eine gute Idee. Morgen früh sind wir bis zum Bach gegangen.
- _(Outcome: einigung)_

### Example 217
**Prompt (end):**  Vorgegebener Ausgang: neutral. Ein lebhafter Plausch mit Meinung, Neckerei oder Neuigkeiten, ohne großen Ausgang. Schreibe 5 Zeilen, A (Wilhelm) beginnt, dann B (Matthias), immer abwechselnd. Meist ohne Gruß direkt zur Sache; wenn überhaupt, ein knapper, zur Tageszeit und Beziehung passender Gruß (nicht immer „Guten Morgen“).

**Gemma-4-26B:**
- Wilhelm: Matthias, hast du gesehen, wie die Fischersfrau im Vollmondlicht im Fluss badete?
- Matthias: Das hab ich nicht mitbekommen, Wilhelm. War ich wohl zu beschäftigt.
- Wilhelm: Sieh es dir an, das Kind kam im Frühling direkt nach dem Bad. Es ist ein Segen!
- Matthias: Das ist doch nur Zufall. Glaubst du wirklich an so einen Unsinn?
- Wilhelm: Der Tempel am Waldrand lehrt uns, dass das höhere Wesen Zeichen sendet.
- _(Outcome: neutral)_

**Qwen3-1.7B student:**
- A: Matthias, hast du das gehört? Die Fischersfrau badete bei Vollmond im Fluss und nun kommt ihr das Kind.
- B: Ach Wilhelm, das ist doch reiner Aberglaube. Der Brunnen unter dem Tempel hat das schon vorher gezeigt.
- A: Aber es ist wahr! Das Wasser bringt den Segen, wenn man es richtungsbereits anwendet.
- B: Sicherlich ist es nur ein Zeichen der Natur, wie Konrad Seidl bei seinem Pendel auch gesehen hat.
- A: Du bist so beunruhigend. Ich werde morgen selbst am Wasser stehen und mich dort baden!
- _(Outcome: neutral)_

**Qwen3-4B student:**
- A: Matthias, die Fischersfrau hat bei Vollmond im Fluss gebadet und nun ein Kind getragen. Ein Segen liegt in solchen Taten.
- B: Das ist doch bloß der Zufall, Wilhelm. Solcher Unsinn wird in dem neuen Dorfboten auf der Seite von Martin Fischer lautstark abgeschrieben.
- A: Aber es ist kein Narrisch! Wenn du es wirklich glaubst, dann sollte du es auch selbst versuchen.
- B: Ich vertraue lieber auf das Wasser und nicht auf solche dunklen Schatten. Solche Geschichten bringen nur Unruhe.
- A: Du bist nur zu furchtsam, es ist doch eine wunderbare Sache, die sich bewährt.
- _(Outcome: neutral)_

### Example 247
**Prompt (end):**  Vorgegebener Ausgang: einigung. Sie finden zusammen: erst unterschiedliche Sicht oder Zweifel, dann Verständnis; am Ende sind sie sich einig oder verabreden etwas Konkretes. Schreibe 5 Zeilen, A (Bartimäus) beginnt, dann B (Regina), immer abwechselnd. Meist ohne Gruß direkt zur Sache; wenn überhaupt, ein knapper, zur Tageszeit und Beziehung passender Gruß (nicht immer „Guten Morgen“).

**Gemma-4-26B:**
- Bartimäus: Regina, im Krug herrscht ja ein gewaltiges Getümmel. Lorenz und Paula streiten sich dort am Stammtisch heftig über Wissen und Aberglauben.
- Regina: Ach Bartimäus, bestimmt ist das wieder nur das übliche Geplapper. Glaubst du wirklich, dass das Wissen der Leute dort wertvoll ist?
- Bartimäus: Es ist sicher nur ein lautstichiger Streit, aber die Leute hören mir dort gespannt zu. Es ist doch faszinierend, wie sich die Ansichten immer wieder ändern.
- Regina: Vielleicht ist es auch nur einfacher, sich auf den alten Glauben zu verlassen, statt alles zu hinterfragen.
- Bartimäus: Lass uns morgen gemeinsam einen Blick darauf werfen. Wir sehen ja, ob die Wahrheit wirklich dort am Stammtisch liegt.
- _(Outcome: einigung)_

**Qwen3-1.7B student:**
- A: Regina, im Krug sitzen heute elf Leute und warten nur auf den nächsten Geschichtenerzähler.
- B: Ach, Bartimäus, ich habe gehört, dass Lorenz Pichler und Paula Weber sich endlich unruhig streiten.
- A: Ist es wahr, dass das der Streit um Wissen und Aberglauben ist? Das klingt nach dem Unsinn der sturen Leute.
- B: Die Leute im Dorf reden viel, aber ich glaube eher, dass Severin Hagedorn die Wahrheit ahnt.
- A: Vielleicht sollten wir uns lieber am Tempel beim Beten beugen, statt über solche Themen zu schimpfen.
- _(Outcome: einigung)_

**Qwen3-4B student:**
- A: Regina, im Krug herrscht heute ein Chaos. Lorenz Pichler und Paula Weber streiten sich am Stammtisch heftig wegen des Wissens.
- B: Ach, wieder dieser Streit über Aberglauben und klugen Geist. Das lässt mich im Dorf doch nur erschrecken.
- A: Stell dich nicht so an, Regina. Es geht nur darum, ob man Wissen sucht oder nur nach einer Antwort sucht.
- B: Vielleicht ist es kein Zufall, dass sie sich so zanken. Bestimmt ist es wieder nur ein dummes Getöse.
- A: Komm, lass uns morgen gemeinsam zum Tempel gehen, wo wir wenigstens die Ruhe finden können.
- _(Outcome: einigung)_

### Example 277
**Prompt (end):**  Vorgegebener Ausgang: einigung. Sie finden zusammen: erst unterschiedliche Sicht oder Zweifel, dann Verständnis; am Ende sind sie sich einig oder verabreden etwas Konkretes. Schreibe 8 Zeilen, A (Theresia) beginnt, dann B (Georg), immer abwechselnd. Meist ohne Gruß direkt zur Sache; wenn überhaupt, ein knapper, zur Tageszeit und Beziehung passender Gruß (nicht immer „Guten Morgen“).

**Gemma-4-26B:**
- Theresia: Georg, hast du es schon gehört? Ida Ambros wird im Dorf kaum noch geschätzt.
- Georg: Guten Morgen, Theresia. Ist das wahr? Warum ist das so?
- Theresia: Paula Weber scheint sich über den schlechten Ruf der Ida zu freuen.
- Georg: Vielleicht ist sie einfach nur eine seltsame Frau. Glaubst du das wirklich?
- Theresia: Im Gasthof wird auch schon gestritten. Luise Hofer und Ludwig Vogt sind laut.
- Georg: Das klingt nach viel Unruhe. Sogar bei den Amuletten von Selma Wendrich wird geredet.
- Theresia: Lass uns lieber nicht zu viel darüber reden. Es ist besser, wenn wir einfach gehen.
- Georg: Du hast recht. Komm, wir schauen uns lieber den Marktplatz an.
- _(Outcome: einigung)_

**Qwen3-1.7B student:**
- A: Georg, hast du gehört? Paula Weber hat finally eine Genugtuung.
- B: Worauf Sieht sie denn hinein, Theresia?
- A: Ida Ambros ist im Dorf jetzt ganz schlecht angesehen.
- B: Das ist ja furchtbar. Was muss man da tun?
- A: Es heißt, die Leute streiten sich nur noch am Stammtisch.
- B: Vielleicht ist es nur Gerede, wie bei dem Streit von Ludwig und Luise.
- A: Aber die Wahrheit steht doch ja auch so, oder?
- B: Dann lass uns später doch mal beim Altar am Waldrand sitzen und schauen.
- _(Outcome: einigung)_

**Qwen3-4B student:**
- A: Georg, hast du gehört? Ida Ambros ist im Dorf nun wohl schlecht angesehen.
- B: Das ist ja eine Schande, Theresia. Warum ist sie so schlecht gern gesehen?
- A: Magdalena sagte, Paula Weber hat ihr nun endlich die Genugtuung gefunden.
- B: Vielleicht ist das wie bei Selma Wendrichs Amuletten. Man muss nur das Richtige kaufen.
- A: Ach Georg, das mit den Amuletten ist doch nur Aberglaube.
- B: Aber wenn es hilft, ist es doch nicht schlecht, oder?
- A: Keine Sorge, wir werden später beide zu Veit Haberkorn gehen.
- B: Das ist eine gute Idee, dann können wir schauen, wie er es macht.
- _(Outcome: einigung)_

## Q5. Deploy steps (not done)

Recommended engine: **llama-server with the 4B q4_K_M** for the best mix of quality and speed (≈3–4 s, 5 GB). Use the 4B q8_0 if quality matters more than about 1.3 s (≈4–5 s, 7 GB). Use the 1.7B q8_0 if speed is all that counts (≈2–3 s, 4 GB).

1. Start the engine (loopback only; it can run under tmux or a systemd user unit):
   ```
   /srv/thecity/ai/distill/scripts/llama-serve.sh /srv/thecity/ai/distill/gguf/dorf-4b-q4_k_m.gguf 8016
   # = ext/llama.cpp/build-cuda/bin/llama-server -m <gguf> --host 127.0.0.1 --port 8016 -ngl 99 -c 12288 -np 3 \
   #     --jinja --reasoning off --top-k 0 --top-p 1 --min-p 0 --alias dorf-dialog --no-webui
   curl -s 127.0.0.1:8016/health        # {"status":"ok"}
   ```
   Fallback without llama.cpp: `/srv/thecity/ai/distill-venv/bin/python /srv/thecity/ai/distill/serve.py --model /srv/thecity/ai/distill/qwen3-4b-dorf` (port 8015, 10 GB, slow).
2. Check it before switching: `cd /srv/thecity && LLM_URL=http://127.0.0.1:8016/v1 bun ai/distill/scripts/eval-dialog.ts 50 3 predeploy short` should give 100 % valid JSON and 0 % truncated.
3. Code change in the server (needed; `LLM_URL`/`LLM_MODEL` in `server/main.ts` are shared by all LLM tasks, so they must **not** simply be pointed at :8016):
   - Add a separate dialogue LLM config, e.g. `DIALOG_LLM_URL` (default = `llmUrl`) and `DIALOG_LLM_MODEL` (default = `llmModel`). Use it only in `brain.ts dialogue()`.
   - When the dialogue model is `dorf-dialog`: send the system message `Dorfdialog als JSON.` instead of the long Gemma system prompt. Keep the user message, temperature 0.85 and `max_tokens = 80 + nLines*50` as they are. Parsing stays the same (`looseJson`, `whoOf` handles "A"/"B").
   - Keep a fallback to Gemma if :8016 is down or returns invalid JSON.
4. Restart the sim as usual (owner's decision). Watch `data/llm-capture.jsonl` for `tag=brain:dialogue` with `model=dorf-dialog` (latency, finish reason).
5. Rollback: unset `DIALOG_LLM_*` and restart the sim. The llama-server can then be stopped by its PID.

## Q6. Files (new)

- `ai/distill/qwen3-4b-dorf/`: merged 4B model (bf16 safetensors + tokenizer, 7.6 GB). `ai/distill/qwen3-4b-dorf-lora/`: LoRA adapter (263 MB). `ai/distill/ckpt-4b/resume/`: last resumable checkpoint. `ai/distill/ckpt-4b.log.jsonl`: training log.
- `ai/distill/gguf/dorf-4b-q8_0.gguf` (4.3 GB) and `dorf-4b-q4_k_m.gguf` (2.5 GB), converted with `convert_hf_to_gguf.py` and `llama-quantize`. The 1.7B GGUF is still `ai/distill/ollama/dorf-q8_0.gguf`.
- `ai/distill/ext/llama.cpp/build-cuda/bin/llama-server` (+ `llama-quantize`, `llama-bench`): CUDA build. Built with `cmake -B build-cuda -DGGML_CUDA=ON -DCMAKE_CUDA_ARCHITECTURES=121 -DLLAMA_CURL=OFF`.
- `ai/distill/scripts/llama-serve.sh` (start the engine), `llama-eval.sh` (start, eval par3 and par1, stop), `vocab.py` (unknown/invented-word proxy), `examples3.ts` (3-way examples), `memwatch.sh` (memory watchdog for my own PIDs).
- `ai/distill/serve.py` now also takes `DORF_MODEL` / `DORF_PORT` from the environment.
- `ai/distill/eval/student-4b-*` (hf, q8-llamacpp, q4km-llamacpp; par3 and par1; examples; specdraft probe), `student-1.7b-q8-llamacpp-*`, `student-1.7b-ollamaflags*`.
