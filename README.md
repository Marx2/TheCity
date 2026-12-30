<p align="center"><img src="client/assets/favicon.png" width="128" alt="TheCity"></p>

# TheCity

*[Deutsche Fassung](README.de.md)*

**A medieval village that tells its own story.** TheCity is a simulation of a village populated by AI agents. 150+ villagers work, trade, gossip, argue, fall in love, pray, discover the (invented) laws of nature of their world, form guilds, vote in a village council, raise children and eventually die. You watch them in a 3D diorama in the browser, read their newspaper and chronicle, and step in as a "god" if you like.

Everything runs locally. No cloud API is needed.

> The UI and all in-game texts come in **English** (default), **German** and **Polish**. The language is chosen once when a world is created and cannot be changed afterwards (see [Language](#language)). Code comments, logs and the design notes in `docs/` are English.

---

## Contents

1. [The idea](#the-idea)
2. [What a villager is](#what-a-villager-is)
3. [What happens in the village](#what-happens-in-the-village)
4. [How the AI is used](#how-the-ai-is-used)
5. [The 3D client](#the-3d-client)
6. [Installation](#installation)
7. [Running with AI models](#running-with-ai-models)
8. [Configuration reference](#configuration-reference)
9. [Language](#language)
10. [Data, saves and backups](#data-saves-and-backups)
11. [Architecture and code layout](#architecture-and-code-layout)
12. [Development and tests](#development-and-tests)
13. [Distilling the dialogue model](#distilling-the-dialogue-model)
14. [Security notes](#security-notes)
15. [License and credits](#license-and-credits)

---

## The idea

If you just let language-model agents chat with each other, you get polite small talk that goes in circles. A world only feels alive when there is **scarcity and consequence**: hunger, money, time, limited housing, things you can lose.

So TheCity is built the other way round:

- **The world runs on hard rules.** Food is grown, milled and baked. Wood is cut. Tools are forged from ore and charcoal. Houses decay. Winters are long. All of this is plain TypeScript simulation (`server/`).
- **The models only decide what a villager wants and what they say.** A small decision model picks between concrete options. A chat model writes the dialogues and the newspaper. Without any model the village still runs, on rules and sentence templates.

Time: at speed 1× one village year takes about one real week. You can run it faster (2×, 5×, 10×, 25×, 50×, 250×). Quiet nights, when nearly everyone sleeps, automatically fast-forward to the morning.

---

## What a villager is

Every agent has:

- **Temperament**, as numbers that act directly in the code, not only in the prompt: curiosity, anxiety, sociability, stubbornness. Children inherit a mix of their parents' values, with a little mutation.
- **A conscience** with a nonlinear curve. Small things don't bother it. Repeated wrongs make it numb. Great need can make it tip. Remorse partly restores it.
- **Emotions**, with a felt state and a shown state that can differ. Listeners read emotions imperfectly, so pretending, sympathy and misunderstandings are possible.
- **Needs** (hunger, rest, company, curiosity…), a job, a home, money and possessions.
- **Memory and relationships**: what they saw and heard, friends, rivals, feuds, reputation. Everyone only knows what they experienced or were told.
- **Beliefs with inertia**: small pushes bounce back. Only repeated experience or a dramatic event shifts them for good. Young villagers are malleable, old ones stubborn.
- **Life goals**: a partner, children, a house of their own, a craft. They age, marry, have children, move in or away, and die. Their lives are kept in the chronicle.

Some **special characters** arrive as strangers over time: a jester, a philosopher, a mathematician and others, each with an extreme temperament and their own ideas. There is also a pair of supernatural visitors whose true nature only the observer knows.

---

## What happens in the village

**Economy:** real goods instead of abstract "food". There are farms and fields, a mill, a bakery, fishing and herding, a forest, a quarry, clay, a smithy with a charcoal kiln, an ore mine and a bloomery. Carts haul goods, and markets and travelling traders buy and sell. A small market tax goes to the village treasury. Upkeep, festivals and the liege lord's yearly tribute take money out of the game again.

**Knowledge:** the world has its own **invented natural laws** that a language model cannot already know, for example a herb that only cures fever after rain. Villagers suspect, test in front of witnesses, are wrong, argue with sceptics and keepers of old lore, and pass knowledge on, imperfectly. A tech tree with six eras unlocks council projects such as stone roads, lanterns, a water pipe, a school, a granary, a town hall or a town wall. At 190 inhabitants the village can be granted town rights.

**Society:**
- A church and a pastor; at some point a new pastor arrives and the village has to come to terms with him.
- An inn as a counterweight to the church.
- A village council that votes on laws and projects, and a village court for thefts.
- Feuds and reputation. Guilds form over time, some of them secret.
- Apprentices, festivals, weddings and funerals.
- Courtship before marriage, break-ups and secret affairs. Neighbours notice, the village gossips, and a betrayed spouse may find out. An affair is settled within a month: back to the marriage, or a divorce that makes the newspaper. The cheater then moves out (or leaves the village), and divorced people marry again more readily.

**A higher being:** a few villagers sense "something at the edge of the forest". Belief spreads through gossip, and the council may vote to build an altar (the pastor is against it). The being grants wishes, both good and bad, speaks in riddles at the change of seasons, and can fade away if nobody believes any more.

**Fate:** an event director keeps the tension up with harvest failures, floods, fires, sickness and strangers bringing rumours, so the village never gets too comfortable.

**Reading the village:**
- a daily **newspaper**
- a **chronicle**, with everyday stories, deaths and turning points
- **monthly and yearly reports** that keep real changes in the simulation apart from things that exist only in gossip
- a live report about the higher being
- an optional daily Discord digest (`tools/discord-daily.ts`)

---

## How the AI is used

TheCity talks to up to three local model servers. All of them are optional.

| Role | What it does | Our setup | Variable |
|---|---|---|---|
| **Decisions** | Scores a villager's concrete options (e.g. "return the purse" vs. "keep it") from persona, values and situation. Returns probabilities, not text. | Jeff-1.1-Qwen-4B, an open JEV-style decision model, served on `:8013` (`ai/run-jeff.sh`) | `JEV_URL`, `JEV_MODEL` |
| **Dialogues** | Writes conversations between two villagers as JSON (4–8 lines, arguments, agreement, emotions), with the outcome given by the rules. | "dorf-dialog", a Qwen3-4B distilled from the large model, 4-bit GGUF in llama.cpp `llama-server` on `:8016` (`ai/run-dorf.sh`) | `DIALOG_LLM_URL`, `DIALOG_LLM_MODEL` |
| **Writing** | Newspaper, chronicle prose, monthly and yearly reports, the oracle, ideas for special characters; also the fallback for dialogues. | Any OpenAI-compatible chat endpoint (we use a ~26B model in vLLM on `:8000`) | `LLM_URL`, `LLM_MODEL` |

Design rules:

- **Rules decide when the models fail.** If a model is slow or down, the decision falls back to the rules and dialogues fall back to templates. The simulation never waits for a model.
- **Budgets and timeouts** keep the number of calls in check. Above 25× speed no AI dialogues are written.
- **Prompts carry words and numbers**, for example temperament, conscience, friends, enemies and the topic of argument. The nonlinear parts, like the conscience curve, stay in code.
- Optionally every chat request is **captured** with its prompt, answer, tokens and latency (`data/llm-capture.jsonl`). This serves as training data for distillation. `tools/llm-usage.ts` summarises it.

---

## The 3D client

The client (`client/`, Three.js) is bundled and served by the server itself. Just open the page.

- An oblique diorama view with soft hills, a river, forest, sun and shadows, a day/night cycle, seasons and weather.
- Individual houses, deterministic from their name and wealth (roof shape, plaster colour, timber, size). Civic buildings have their own style, signs and a village coat of arms. Inaugurations come with garlands and confetti.
- Animated villagers and animals, carts, speech bubbles and emotion markers. Knowledge becomes visible in the world: plough furrows, beehives, glass windows, a windmill…
- **Panels:**
  - person: needs, emotions, relationships, memories, goals
  - house: who is inside and how they feel
  - overview with tabs: history, village order, land, economy, smithy, the scales of souls, the being, guilds, development, treasury
  - chronicle, newspaper and reports
- **Search** (`/` or `Ctrl+F`) for living, dead and departed villagers.
- **God mode** (password protected): trigger events, change the speed.
- Graphics quality: low, medium or high, chosen automatically and adjustable.

**Controls**

| Input | Action |
|---|---|
| Left drag / `W A S D` / arrow keys | pan |
| Right or middle drag, `Shift` + drag | rotate and tilt |
| `Q` / `E` | rotate |
| `R` / `F` | steeper / flatter view |
| Mouse wheel, `+` / `-` | zoom |
| `Home` | reset camera |
| Click | select a person or building |
| `Esc` | close panel |
| `Space` | pause / 1× (password needed) |
| `/`, `Ctrl+F` | search |

URL parameters for fixed views (also used for screenshots): `?cam=x,z,distance,yawDeg&minute=720&season=summer`.

A legacy 2D view is still available at `/2d`. It is read-only, because it cannot send the password.

---

## Installation

Requirements:

- [Bun](https://bun.sh) ≥ 1.4 (runtime, bundler, package manager)
- Linux or macOS; Windows probably works but is untested
- A browser with WebGL2

```bash
git clone <this repository> thecity
cd thecity
bun install
bun run server/main.ts --no-ai
```

Open **http://localhost:8420**. On first start a new village with 50 inhabitants is created in `data/`. The server listens on all interfaces (`0.0.0.0`), so other devices in your network can watch too.

To use god mode and change the speed, create the password file:

```bash
echo 'choose-a-password' > data/god-password.txt
chmod 600 data/god-password.txt
```

The browser asks for it the first time you open god mode.

To keep the server running and restart it after a crash, use `tools/run-server.sh`. `tools/start-tmux.sh` starts it in a tmux session, for example from `@reboot` in cron.

## Docker Compose

Requirements: Docker with Compose v2. No Bun or models needed on the host.

```bash
git clone <this repository> thecity
cd thecity
cp .env.example .env   # optional: set *_URL to enable external LLMs
docker compose up --build
```

Open **http://localhost:8420** (port from `PORT` in `.env`). The whole state lives in the `thecity-data` volume mounted at `/app/data` — the app has no database, `world.json` and reports are plain files there. The `Dockerfile` copies only `server/`, `client/`, `shared/`; the client is bundled at runtime.

The **decision model runs in-stack**: `ollaya` (Rust + ONNX Runtime, CPU) serves Laya behind the wire-identical `POST /v1/systemone` endpoint, and the one-shot `ollaya-init` container pre-pulls the model into the `ollaya_data` volume before the app starts (`thecity` waits for it via `depends_on: service_completed_successfully`). The app is configured with `JEV_URL=http://ollaya:11435` and `JEV_MODEL=laya:multilingual` (100+ languages, for the German village; `laya:en` is English-only, `laya` is a router). Ollaya's published port (`OLLAYA_PORT`, default `11435`) is for debugging from the host; the app uses the Compose network. To use an external decision server instead, set `JEV_URL` in `.env` (e.g. `http://host.docker.internal:8013` for jeff-serve on the host); to turn the decision model off, set `JEV_URL=` explicitly. `OLLAYA_API_KEY` optionally enforces Bearer auth on the ollaya service — the app then presents it via `JEV_API_KEY`/`OLLAYA_API_KEY`.

Writing/dialogue LLMs are **not** part of the Compose stack. They run externally, but Compose has defaults for both: the **writing model** via OpenRouter (`LLM_URL=https://openrouter.ai/api/v1`, `LLM_MODEL=google/gemma-4-26b-a4b-it:free`) and **dialogues** via Muse Glimmer 1.5 30B on the host's Splash server (`DIALOG_LLM_URL=http://host.docker.internal:8000/v1` — the host address is `http://127.0.0.1:8000`; restart Splash with `--allowed-host host.docker.internal` for the container to reach it). Set `OPENAI_API_KEY` (or `LLM_API_KEY`) in the gitignored `.env` for OpenRouter — never commit it or paste it into chat. **Unset a URL for the Compose default, set it explicitly empty (or `off` for dialogues) to disable that backend** — no profiles, no `--no-ai` flag needed. With all three empty the village runs on rules and templates. From inside the container, host services are `http://host.docker.internal:<port>/v1` (not `localhost`). `THECITY_AI=0` disables all AI even if URLs are set.

God mode in Docker: write the password into the volume (re-read on every request):

```bash
docker compose exec thecity sh -c "printf '%s' 'choose-a-password' > /app/data/god-password.txt"
```

---

## Running with AI models

The models, their weights and Python environments are **not** in this repository. You need to set them up yourself. Any combination works; the missing parts fall back to rules.

1. **Writing model (recommended first):** any OpenAI-compatible endpoint, e.g. vLLM, llama.cpp `llama-server`, Ollama or LM Studio. The model must write well in the language of your world (English by default).
   ```bash
   export LLM_URL=http://localhost:8000/v1
   export LLM_MODEL=<model name as the server knows it>
   ```
2. **Dialogue model:** another OpenAI-compatible endpoint. If you don't have a distilled model, point it at the writing model or turn it off; dialogues then go to `LLM_URL`.
   ```bash
   export DIALOG_LLM_URL=http://127.0.0.1:8016/v1   # or: off
   ```
3. **Decision model:** a JEV-compatible server (we use Jeff-1.1-Qwen-4B with its `jeff-serve`; see `ai/run-jeff.sh` for our flags). Without it, decisions are made by the writing model or by the rules.
   ```bash
   export JEV_URL=http://127.0.0.1:8013
   ```

Then start the server without `--no-ai`:

```bash
bun run server/main.ts
```

Every minute the log shows which backends answer, the average latency, timeouts and dialogue counts. `GET /health` returns the same as JSON.

Hardware: we develop on an NVIDIA DGX Spark (GB10, 128 GB unified memory), where all three models run side by side. The simulation itself needs very little: one CPU core and a few hundred MB of RAM.

---

## Configuration reference

| Option / variable | Default | Meaning |
|---|---|---|
| `--port N`, `PORT` | `8420` | HTTP and WebSocket port |
| `--data DIR` | `data/` in the repository | data directory: save game, reports, password |
| `--lang en\|de\|pl`, `THECITY_LANG` | `en` | language of a **new** world; ignored for an existing save, which keeps its own (see [Language](#language)) |
| `--no-ai`, `THECITY_AI=0` | AI on | rules and templates only |
| `LLM_URL` | `http://localhost:8000/v1` (host); `https://openrouter.ai/api/v1` (Docker Compose, unset) | writing model (OpenAI API); **explicitly empty = off** |
| `LLM_MODEL` | `gemma-4-26b` (host); `google/gemma-4-26b-a4b-it:free` (Docker Compose) | model name for `LLM_URL` |
| `LLM_API_KEY`, `OPENAI_API_KEY` | — | Bearer key for the writing model (OpenRouter); `OPENAI_API_KEY` is the fallback. Put it only in the gitignored `.env` |
| `DIALOG_LLM_URL` | `http://127.0.0.1:8016/v1` (host); `http://host.docker.internal:8000/v1` (Docker Compose, unset) | dialogue model; `off` or explicitly empty disables it |
| `DIALOG_LLM_MODEL` | `dorf-dialog` (host); `meta-models/Muse-Glimmer-1.5-30B-GGUF:INT4-Q4_K` (Docker Compose) | model name for dialogues |
| `DIALOG_LLM_API_KEY` | — | Bearer key for the dialogue server, if it enforces one (Splash needs none) |
| `JEV_URL` | `http://127.0.0.1:8013` (host); `http://ollaya:11435` (Docker Compose, unset) | decision model (`POST /v1/systemone`); explicitly empty = off |
| `JEV_MODEL` | `Jeff-1.1-Qwen-4B` (host); `laya:multilingual` (Docker Compose) | model name for decisions |
| `JEV_API_KEY`, `OLLAYA_API_KEY` | — | Bearer key for the decision server, if it enforces one (Ollaya: `OLLAYA_API_KEY` on the server) |
| `OLLAYA_PORT`, `OLLAYA_MODEL` | `11435`, fallback for `JEV_MODEL` | host port for the Ollaya service; model pulled by `ollaya-init` (same resolved value as `JEV_MODEL`) |
| `THECITY_ROOT` | script location | repository root for the shell/Python helpers in `ai/` and `tools/` |
| `data/god-password.txt` | missing = locked | password for god mode and speed changes |
| `data/discord.json` | — | `{"channel": "…", "mention": "…"}` for the Discord helper scripts |

Most game balance values live as named constants at the top of the modules, e.g. `GELD` and `KONSUM` in `server/geld.ts`, the tech tree in `server/wissensbaum.ts` and `HOF` in `server/entwicklung.ts`. `docs/` explains them.

---

## Language

TheCity speaks English, German and Polish. Everything a villager says, the chronicle, the newspaper, the reports, the names, the LLM prompts and the whole UI exist in all three languages.

- The language is chosen **once, when a world is created**: `--lang de`, `--lang pl` or `THECITY_LANG=pl` (default `en`). It is stored in `data/world.json` and cannot be changed later; a different `--lang` for an existing save is ignored with a warning. Saves from before multilingual support are German.
- To start a world in another language, use `--fresh` (or a new `--data` directory). In Docker Compose set `THECITY_LANG` in `.env` before the first start, or remove the data volume.
- `GET /health` reports the language of the running world; the server injects it into the page, so the browser needs no setting.
- Code comments and log lines are English only and are never translated.
- Writing, dialogue and decision models should handle the world's language. The prompts are written per language (`server/text/`), and the JSON keys they exchange with the models are the same in all languages.

**Adding a language:** add its code to `LANGS` in `shared/lang.ts`. The compiler then flags every text table (`server/text/*.ts`, `client/text/*.ts`) that has no entry for it. Each table is written as `const en = {...}; const de: typeof en = {...}; export const T = tx({ en, de });`, so a missing key or a function with a different signature is a compile error.

---

## Data, saves and backups

Everything the running village produces lives in `data/` (git-ignored):

- `world.json`: the save game, written regularly and on shutdown (`SIGINT`)
- `reports/`: monthly reports, yearly reports and look-backs as Markdown
- `dialogues.jsonl`, `llm-capture.jsonl`: dialogue log and optional prompt capture
- `god-password.txt`, `discord.json`: local secrets and settings

To back up the village, copy `data/world.json` while the server is stopped, or any time (it is written atomically). To start a new village, stop the server and move `world.json` away.

---

## Architecture and code layout

```
server/            simulation and server (Bun, TypeScript)
  main.ts          HTTP + WebSocket server, client bundling, auth, save/load loop
  sim.ts           core simulation: time, agents, needs, schedules, movement
  world.ts         map generation (terrain, river, forest, buildings)
  economy.ts       goods, production chains, stores
  smithy.ts        charcoal, ore, iron, tools
  transport.ts     carts, sites, workplaces
  land.ts          fields, clearing, expansion
  knowledge.ts     invented natural laws, experiments, sceptics vs. tradition
  wissensbaum.ts   tech tree, eras and council projects (data and tuning)
  entwicklung.ts   projects, apprentices, visitors, trade, tax, town rights
  geld.ts          upkeep, liege lord, festivals, consumables
  life.ts          life goals, marriage, children, moving, envy
  wohnen.ts, freizeit.ts, houses.ts   housing levels, leisure, renovations
  drama.ts         fate director, feuds, theft and court, council, new pastor
  gilden.ts        guilds, secret societies
  wesen.ts         the higher being and its altar
  figures.ts, seelen.ts   special characters, angel and demon
  newspaper.ts, monatsbericht.ts, speech.ts   texts, reports, templates
  ai/              brain.ts (what to ask whom, budgets), jev.ts (decision client),
                   llm.ts (chat client + capture), persona.ts (prompt building)
shared/protocol.ts message and data types shared by server and client
client/            Three.js client: main3d.ts, ui3d.ts, panels, three/ (scene, models, effects)
tools/             screenshots, test runs, texture generation, Discord helpers, probes
ai/                start scripts for the local models, distillation pipeline (scripts only)
docs/              design notes per feature
```

**Flow:**
1. The server advances the simulation in fixed steps.
2. It asks the AI layer for decisions and dialogues asynchronously and applies the answers when they arrive, or the rule fallback when they don't.
3. It sends compact state updates to all connected browsers over one WebSocket (`/ws`).

Clients are pure viewers. Only authenticated god-mode messages change the world.

Changes to `server/` need a server restart. Client changes only need a browser reload, because the server bundles the client on start.

---

## Development and tests

```bash
bun run check                                     # TypeScript type check
bun run dev                                       # server with --watch
bun server/main.ts --port 8497 --data /tmp/copy --no-ai   # test server on a copy of the world
bun tools/shot.ts "http://localhost:8420/?cam=40,30,30,20" shot.png   # headless screenshot
bun tools/llm-usage.ts                            # what the LLM is used for (needs capture)
bun tools/llm-bench.ts --file data/llm-capture.jsonl   # replay captured requests against an LLM server, see tools/llm-bench.md
```

- Screenshot and UI tools use Playwright (`bunx playwright install chromium` once).
- **Never test against your live data directory.** Copy `data/` and use `--data` and another port.
- `tools/golden.ts` runs the simulation headless without AI and dumps every message as JSON lines: `THECITY_LANG=en bun tools/golden.ts out.jsonl 40`. `tools/golden-diff.ts` compares two dumps, `tools/lang-scan.ts` lists German text left in an English dump (it should print nothing).
- `tools/*-test.ts` and `tools/*-probe.ts` are small scenario tests and WebSocket probes, e.g. for the password check.
- `tools/gen-*.py` generate the textures through a local ComfyUI with FLUX.2 [klein]. The finished textures are already in `client/assets/tex/`.

---

## Distilling the dialogue model

The dialogue model was distilled from the large writing model's own outputs in the game:

1. Prompt capture in `server/ai/llm.ts` → `data/llm-capture.jsonl`
2. Cleaning and splitting: `ai/distill/scripts/prep.py`
3. LoRA fine-tuning of Qwen3 (1.7B and 4B): `ai/distill/scripts/train.py`
4. Merge, convert to GGUF, quantize (llama.cpp)
5. Evaluation against the teacher: `ai/distill/scripts/eval-dialog.ts` checks valid JSON, speaker turns, the required outcome and line length
6. Serving: `ai/distill/scripts/llama-serve.sh` / `ai/run-dorf.sh`

The full write-up, with numbers, is in `docs/destillation.md`.

---

## Security notes

- The server is meant for a **trusted home network**. It speaks plain HTTP and WebSocket (`ws://`), so the god-mode password can be sniffed on the network. Put HTTPS in front (e.g. a reverse proxy) before exposing it to the internet.
- The password is compared as a SHA-256 hash in constant time. After repeated failures the IP address is locked out with increasing delays. Input is length-limited and never executed, logged or passed to a model.
- Model servers should listen on `127.0.0.1` only; the scripts in `ai/` do that.

---

## License and credits

The code is released under the **MIT License**, see `LICENSE`. Fonts, textures and third-party models keep their own licenses:

- Fonts: Yrsa and Cantarell, SIL Open Font License (`client/assets/fonts/OFL.txt`)
- Textures (`client/assets/tex/`): generated locally with FLUX.2 [klein] **9B** via ComfyUI (`tools/gen-*.py`). The model is under the FLUX Non-Commercial License; it says outputs are not derivatives and Black Forest Labs claims no ownership of them, but whether outputs may be used commercially is disputed. The textures are therefore not covered by the MIT License. For commercial use, regenerate them with FLUX.2 [klein] 4B (Apache 2.0) by changing `unet_name` in `tools/gen-textures.py`.
- Decision model: Jeff-1.1-Qwen-4B, CC BY-NC 4.0 (non-commercial), not included
- 3D rendering: [three.js](https://threejs.org), MIT
- Inspired by the Stanford "Generative Agents" (Smallville) experiment and by classic settlement-building games
- Built together with [Claude Code](https://claude.com/claude-code)
