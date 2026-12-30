# Memories (`server/memory.ts`)

Every villager keeps at most 30 memories, newest first. A memory is `{ text, importance, createdAt }`.

- **importance** is a decimal 0–100 given when the memory is written (`Sim.remember(a, text, importance)`; named levels in `IMP`: crucial 90, important 70, love 78, medium 45, minor 20, trivial 10). A strong feeling at the time adds up to 10, a small random jitter keeps scores apart.
- **createdAt** is the absolute village minute. Old saves take it from the day written in the text ("R1 D171: …"); old priorities 1–4 become importance 90 / 70 / 45 / 20.
- **Lifespan**: `7 + 83 × (importance / 100)^1.2` days, so trivia goes after about 7–20 days and a crucial event lasts 90 days. Nothing is remembered longer than 90 days. The nightly pass (`nightlyExpiry`) removes what has outlived its time. No LLM and no decision model take part in ranking or forgetting (a test with JEV, zero-shot, ranked memories no better than chance).
- **Capacity**: when the list overflows, the entry with the lowest *effective* score (importance, fading to 40 % at the end of its life) goes; the oldest on a tie.

## What the models see (`memoriesForPrompt`, `persona(…, { memories })`)

| Use | Memories |
|---|---|
| Dialogue prompts (compact persona, `memories: 3`) | the newest + the best effective score of the rest + one random pick of what remains |
| Decision model (JEV) states | the newest only |
| Non-compact persona | the two newest + one picked by weight (importance, newer slightly more) |

Routine decisions (leisure, visits, faith, hiding feelings) use the short **core** persona (`{ core: true }`: who, temperament, feeling, needs, relations, time): about a quarter of the text and twice as fast for Ollaya. Decisions with moral weight (purse, sharing, strangers, beliefs, council, life) keep the full compact state. The options of every choice question are asked in random order (the model has a position bias).

## Decision model capacity (`server/ai/jev.ts`)

Ollaya runs on CPU: about 0.8 s per routine question (core state), 1.6 s with the full persona, and the throughput does not grow with concurrency. Defaults: 1 request in flight, 2 routine questions may wait, 5 s timeout, 0.6 requests per second started by the app; the think pause of a villager follows the measured latency (1.5–4 s). Env: `JEV_PARALLEL`, `JEV_QUEUE_LOW`, `JEV_TIMEOUT_MS`, `JEV_RATE`.
