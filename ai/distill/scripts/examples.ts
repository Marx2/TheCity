// bun ai/distill/scripts/examples.ts <tag> [n=15] -> ai/distill/eval/<tag>-examples.md
import { readFileSync, writeFileSync } from "node:fs";
import { looseJson } from "../../../server/ai/llm.ts";
const TAG = process.argv[2] ?? "student", N = Number(process.argv[3] ?? 15);
const rows: any[] = JSON.parse(readFileSync(`ai/distill/eval/${TAG}-rows.json`, "utf8")).sort((a: any, b: any) => a.i - b.i);
const fmt = (out: string) => { const j = looseJson(out); if (!j?.zeilen) return "```\n" + out.slice(0, 600) + "\n```"; return j.zeilen.map((z: any) => `- ${z.wer}: ${z.text}`).join("\n") + `\n- _(outcome: ${j.ausgang})_`; };
let md = "";
for (let k = 0; k < N; k++) { const r = rows[Math.floor((k * rows.length) / N)]; md += `### Example ${r.i}\n**Task (end):** ${r.tail}\n\n**Gemma-4-26B:**\n${fmt(r.gemma)}\n\n**Student:**\n${fmt(r.student)}\n\n`; }
writeFileSync(`ai/distill/eval/${TAG}-examples.md`, md); console.log(md.length);
