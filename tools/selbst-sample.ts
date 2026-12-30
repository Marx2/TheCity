// Sample of the god action "Tell me about you" (server/monolog.ts): loads data/world.json, takes one person,
// sends the profile to the LLM and prints the 5 statements. Read-only, never writes the world.
//   bun run tools/selbst-sample.ts [name-part] [--template] [--widow]   (--widow: the spouse is dead, in memory only)
//   env SAMPLE_LLM_URL (default http://localhost:8000/v1), SAMPLE_LLM_MODEL, SAMPLE_LLM_KEY
import { savedWorld } from "../server/config.ts";
import { Sim, type SaveState } from "../server/sim.ts";
import { Llm } from "../server/ai/llm.ts";
import { buildPrompt, generate } from "../server/monolog.ts";

if (!savedWorld) throw new Error("no data/world.json");
const sim = new Sim();
sim.load(savedWorld as unknown as SaveState);
const want = process.argv.slice(2).find((x) => !x.startsWith("--"))?.toLowerCase();
const adults = sim.living().filter((a) => sim.age(a) >= 18);
const pick = want ? adults.find((a) => a.info.name.toLowerCase().includes(want))
  : adults.filter((a) => a.spouse && a.memories.length > 3 && Object.keys(a.rel).length > 4).sort((a, b) => b.memories.length - a.memories.length)[0] ?? adults[0];
if (!pick) throw new Error("nobody found");

if (process.argv.includes("--widow") && pick.spouse) { const sp = sim.agents.get(pick.spouse); if (sp) { sp.alive = false; sp.cause = "illness"; pick.spouse = undefined; pick.exSpouse = undefined; pick.rel[sp.info.id] = 0.86; } }
const llm = process.argv.includes("--template") ? undefined : new Llm({
  name: "sample", url: process.env.SAMPLE_LLM_URL ?? "http://localhost:8000/v1",
  model: process.env.SAMPLE_LLM_MODEL ?? "HauhauCS/Qwen3.6-35B-A3B-Uncensored-HauhauCS-Aggressive:Q4_K_M",
  apiKey: process.env.SAMPLE_LLM_KEY || undefined,
});
const { system, user } = buildPrompt(sim, pick);
console.log(`=== ${pick.info.name}, age ${Math.floor(sim.age(pick))}, ${pick.info.job}\n--- prompt (user)\n${user}\n`);
const t0 = Date.now();
const { lines, source } = await generate(sim, pick, llm);
console.log(`--- ${source} (${Date.now() - t0} ms)`);
lines.forEach((l, i) => console.log(`(${i + 1}) ${l}`));
void system;
