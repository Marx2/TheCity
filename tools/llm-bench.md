# LLM benchmark (`tools/llm-bench.ts`)

Replays real dialogue requests captured by the game against any OpenAI-compatible server (oMLX, Splash, Splash M1, MTPLX, llama.cpp, vLLM, ...) and measures how fast it answers. The numbers let you compare engines, models and server settings on the same prompts.

Per run and per parallelism level it reports: wall time, requests/s, output tokens/s (aggregate), time to first token (TTFT p50/p95), request latency (p50/p95), decode speed per request (p50), average prompt and output length, truncated answers (`finish_reason=length`) and errors. The result is also written to `data/bench-<label>.json` (ignored by git).

## 1. Get the requests

The game appends every LLM request and answer to `data/llm-capture.jsonl` (see `server/ai/llm.ts`). In Docker Compose that file lives in the `thecity-data` volume, not in the repository:

```bash
docker cp thecity-thecity-1:/app/data/llm-capture.jsonl /tmp/llm-capture.jsonl
```

Play for a while against the server you want to test, so the file has enough distinct prompts (30 is plenty). `bun tools/llm-usage.ts /tmp/llm-capture.jsonl` shows what it contains. The benchmark only uses successful `dialogue` requests (about 1600 prompt tokens and 250 output tokens each) and skips duplicates.

Stop the game while measuring: it uses the same LLM server, and its requests would distort the times.

## 2. Run it

```bash
bun tools/llm-bench.ts --file /tmp/llm-capture.jsonl --label <name> [options]
```

Defaults come from `.env`: `DIALOG_LLM_URL` (`host.docker.internal` is replaced by `localhost`), `DIALOG_LLM_MODEL` and `DIALOG_LLM_API_KEY`.

| Option | Default | Meaning |
|---|---|---|
| `--file` | `data/llm-capture.jsonl` | capture file |
| `--url` | `DIALOG_LLM_URL` | base URL up to `/v1` |
| `--model` | `DIALOG_LLM_MODEL` | model name sent to the server |
| `--key` | `DIALOG_LLM_API_KEY` | bearer token, if the server needs one |
| `--n` | 30 | number of prompts, spread evenly over the capture |
| `--par` | `3` | parallelism levels, comma separated, one phase each (e.g. `1,3` adds a single-request baseline). The game keeps at most 3 requests in flight, so 3 matches real use |
| `--cache` | `off` | `off`: a random tag at the start of the system prompt, so no prefix cache can be reused (cold, comparable). `on`: prompts are sent unchanged |
| `--from` | all | only requests captured from a model whose name contains this text, e.g. `Qwen3.5` |
| `--llm` | `dialogue` | which captured client to replay |
| `--max-tokens` | from capture | override `max_tokens` for every request |
| `--timeout` | 120 | seconds per request |
| `--header` | none | extra request header `"Name: value"`, repeatable |
| `--info` | none | GET URL; its JSON is printed and saved in the result (server settings) |
| `--label` | `run` | name of the result file |

Thinking is switched off in every request (`chat_template_kwargs.enable_thinking=false` and `reasoning_effort="none"`), like the game does. A first request is sent before measuring so a model that is not loaded yet does not skew the first phase.

## 3. Examples

### oMLX

oMLX runs on port 8081 here. Record the scheduler and cache settings with `--info`:

```bash
# baseline, then change one setting and run again with another label
bun tools/llm-bench.ts --file /tmp/llm-capture.jsonl --label omlx-before \
  --info http://localhost:8081/admin/api/global-settings

# change a setting at runtime, no restart needed
curl -s -X POST -H "Content-Type: application/json" \
  -d '{"max_concurrent_requests": 3}' http://localhost:8081/admin/api/global-settings

bun tools/llm-bench.ts --file /tmp/llm-capture.jsonl --label omlx-conc3 \
  --info http://localhost:8081/admin/api/global-settings
```

If the server has an API key, add `--key <key>`; the same key is used for `--info`.

Effect of the prefix cache (hot cache), run twice with identical prompts. The second run is warm, so this is an upper bound for what the game sees (its prompts differ):

```bash
bun tools/llm-bench.ts --file /tmp/llm-capture.jsonl --cache on --par 3 --label omlx-cache-1
bun tools/llm-bench.ts --file /tmp/llm-capture.jsonl --cache on --par 3 --label omlx-cache-2
```

oMLX can also skip its own cache with a header instead of the random tag: `--cache on --header "X-oMLX-Cache: off"`.

### Splash / Splash M1

Splash serves on port 8000 by default and uses the Hugging Face repo as model name:

```bash
splash-m1 serve --model unsloth/Qwen4-35B-A3B-GGUF:UD-Q4_K_M    # in another terminal, wait for "Ready"

bun tools/llm-bench.ts --file /tmp/llm-capture.jsonl --label splash-qwen4 \
  --url http://localhost:8000/v1 --model unsloth/Qwen4-35B-A3B-GGUF:UD-Q4_K_M
```

Splash answers up to 4 requests at once by default (`--max-concurrent-requests`), enough for `--par 3`.

### MTPLX or any other server

```bash
bun tools/llm-bench.ts --file /tmp/llm-capture.jsonl --label mtplx \
  --url http://localhost:<port>/v1 --model <model name>
```

Leave `--model` out if the server has only one model and ignores the field.

### Remote server with a key

```bash
bun tools/llm-bench.ts --file /tmp/llm-capture.jsonl --label remote \
  --url https://example.com/v1 --model some/model --key sk-...
```

### Quick check

```bash
bun tools/llm-bench.ts --file /tmp/llm-capture.jsonl --n 6 --par 1,3 --label smoke
```

## 4. Read the result

```
{
  par: 3, n: 60, errors: 0, wallS: 190.4, reqPerS: 0.31,
  outTokPerS: 79, ttftP50: 4210, ttftP95: 9800, msP50: 12600, msP95: 21000,
  decodeTokPerSP50: 28, promptAvg: 1618, outAvg: 250, truncated: 2,
}
```

- `outTokPerS` is the aggregate throughput for the phase: output tokens over wall time. Compare it between settings or engines at the same `par`.
- `ttftP50` / `ttftP95` are in milliseconds. With about 1600 prompt tokens and a cold cache, TTFT is mostly prefill, so it is the number that shows prompt processing speed. A large gap between `par=1` and `par=3` means requests wait in a queue.
- `decodeTokPerSP50` is the speed of a single answer after the first token, so it excludes prefill and queueing.
- `msP95` is what the game feels. Its dialogue requests time out after 20–30 s (see `timeoutMs` in the capture), so a `msP95` near that means timeouts in the game.
- `truncated` counts answers that hit `max_tokens`. It is a property of the request limits, not of the engine.
- If the server sends no `usage` in the stream, token counts are estimated from stream chunks (roughly one token each) and `promptAvg` is 0.

Change one thing between runs, keep `--n`, `--par` and `--cache` the same, and give each run its own `--label`.
