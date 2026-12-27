// Cron: announces in #thecity (once) as soon as enough dialogue training pairs for the distillation have been captured.
// Reads the bot token from ~/.claude/channels/discord/.env without printing it.
import { readFileSync, existsSync, writeFileSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const TARGET = 10000;
// Channel/user ids from data/discord.json ({"channel": "...", "mention": "..."}) or DISCORD_CHANNEL_ID / DISCORD_MENTION_ID
const CFG: { channel?: string; mention?: string } = (() => { try { return JSON.parse(readFileSync(join(import.meta.dir, "../data/discord.json"), "utf8")); } catch { return {}; } })();
const CHANNEL = process.env.DISCORD_CHANNEL_ID ?? CFG.channel ?? "", HAUNIX = process.env.DISCORD_MENTION_ID ?? CFG.mention ?? "";
if (!CHANNEL || !HAUNIX) { console.error("no channel/user id (data/discord.json)"); process.exit(1); }
const FILE = join(import.meta.dir, "../data/llm-capture.jsonl"), FLAG = join(import.meta.dir, "../data/llm-capture.done");
if (existsSync(FLAG) || !existsSync(FILE)) process.exit(0);

let dlg = 0, all = 0, t0 = Infinity, t1 = 0, ms: number[] = [];
for (const l of readFileSync(FILE, "utf8").split("\n")) {
  if (!l) continue;
  let r: any; try { r = JSON.parse(l); } catch { continue; }
  all++; t0 = Math.min(t0, r.ts); t1 = Math.max(t1, r.ts);
  if (r.status === "ok" && String(r.tag).startsWith("brain") && r.out) { dlg++; ms.push(r.ms); }
}
const mb = statSync(FILE).size / 1e6, full = mb >= 1000;
console.log(new Date().toISOString(), `dialogues ${dlg}/${TARGET}, requests ${all}, ${mb.toFixed(0)} MB`);
if (dlg < TARGET && !full) process.exit(0);

ms.sort((a, b) => a - b);
const h = ((t1 - t0) / 3.6e6).toFixed(1);
const text = `<@${HAUNIX}> Data collection for the LLM distillation is complete ✅
• **${dlg}** dialogue training pairs (prompt + answer), ${all} captured requests in total over ${h} hours
• File size ${mb.toFixed(0)} MB (\`data/llm-capture.jsonl\`)${full ? " – the 1 GB limit was reached, capturing has stopped" : ""}
• Nemotron response time for dialogues: median ${(ms[ms.length >> 1]! / 1000).toFixed(1)} s, 95 % ${(ms[Math.floor(ms.length * 0.95)]! / 1000).toFixed(1)} s
Next comes the training plan with model choice and memory requirements. Let me know and I will get started.`;

const env = readFileSync(join(homedir(), ".claude/channels/discord/.env"), "utf8");
const token = env.match(/^DISCORD_BOT_TOKEN=(.+)$/m)?.[1]?.trim();
if (!token) { console.log("no token"); process.exit(1); }
const res = await fetch(`https://discord.com/api/v10/channels/${CHANNEL}/messages`, {
  method: "POST", headers: { Authorization: `Bot ${token}`, "Content-Type": "application/json" },
  body: JSON.stringify({ content: text, allowed_mentions: { users: [HAUNIX] } }),
});
console.log("discord", res.status);
if (res.ok) writeFileSync(FLAG, new Date().toISOString() + "\n");
