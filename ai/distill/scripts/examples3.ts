// bun ai/distill/scripts/examples3.ts <tagA> <tagB> [n=10] [out] -> side-by-side Gemma / A / B (rows by prompt index)
import { readFileSync, writeFileSync } from "node:fs";
import { looseJson } from "../../../server/ai/llm.ts";
const [TA, TB] = [process.argv[2]!, process.argv[3]!], N = Number(process.argv[4] ?? 10), OUT = process.argv[5] ?? `ai/distill/eval/${TB}-examples3.md`;
const load = (t: string) => new Map<number, any>(JSON.parse(readFileSync(`ai/distill/eval/${t}-rows.json`, "utf8")).map((r: any) => [r.i, r]));
const A = load(TA), B = load(TB); const ids = [...B.keys()].filter((i) => A.has(i)).sort((a, b) => a - b);
const fmt = (out: string) => { const j = looseJson(out); if (!j?.zeilen) return "```\n" + out.slice(0, 600) + "\n```"; return j.zeilen.map((z: any) => `- ${z.wer}: ${z.text}`).join("\n") + `\n- _(outcome: ${j.ausgang})_`; };
let md = "";
for (let k = 0; k < N; k++) { const i = ids[Math.floor((k * ids.length) / N) + 7]!; const a = A.get(i), b = B.get(i);
  md += `#### Example ${i}\n**Task (end):** ${b.tail}\n\n**Gemma-4-26B:**\n${fmt(b.gemma)}\n\n**Qwen3-1.7B student:**\n${fmt(a.student)}\n\n**Qwen3-4B student:**\n${fmt(b.student)}\n\n`; }
writeFileSync(OUT, md); console.log(md);
