// Daily Discord digest of the monthly reports (data/reports/*.md) written since the last post.
// Run by cron once a day. Reads the bot token from ~/.claude/channels/discord/.env (never printed).
// Usage: bun tools/discord-daily.ts [--dry]
import { readdirSync, readFileSync, statSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";

// Channel/user ids from data/discord.json ({"channel": "...", "mention": "..."}) or DISCORD_CHANNEL_ID / DISCORD_MENTION_ID
const CFG: { channel?: string; mention?: string } = (() => { try { return JSON.parse(readFileSync(join(import.meta.dir, "../data/discord.json"), "utf8")); } catch { return {}; } })();
const CHANNEL = process.env.DISCORD_CHANNEL_ID ?? CFG.channel ?? "";
if (!CHANNEL) { console.error("no channel id (data/discord.json)"); process.exit(1); }
const DIR = join(import.meta.dir, "../data/reports");
const STATE = join(import.meta.dir, "../data/discord-daily.json");
const dry = process.argv.includes("--dry");

const last: number = existsSync(STATE) ? JSON.parse(readFileSync(STATE, "utf8")).last ?? 0 : Date.now() - 24 * 3600_000;
const files = existsSync(DIR)
  ? readdirSync(DIR).filter((f) => f.endsWith(".md")).map((f) => ({ f, p: join(DIR, f), m: statSync(join(DIR, f)).mtimeMs }))
      .filter((x) => x.m > last).sort((a, b) => a.m - b.m)
  : [];

function highlights(md: string): string[] {
  // title + bullet lines from the news part (everything before the last "## " section = the villagers' talk section,
  // independent of the world language), max 6
  const title = md.split("\n").find((l) => l.startsWith("# "))?.replace(/^#\s*/, "") ?? "";
  const parts = md.split(/\n(?=## )/);
  const talk = parts.length > 1 ? parts[parts.length - 1]! : "";
  const body = parts.length > 1 ? parts.slice(0, -1).join("\n") : md;
  const bullets = body.split("\n").filter((l) => /^\s*[-*•]\s+/.test(l)).map((l) => l.trim().replace(/^[-*•]\s+/, "• ")).slice(0, 6);
  const gerede = talk.split("\n").filter((l) => /^\s*[-*•]\s+/.test(l)).slice(0, 2).map((l) => "  💬 " + l.trim().replace(/^[-*•]\s+/, ""));
  return [`**${title}**`, ...bullets, ...gerede];
}

let text: string;
if (!files.length) { console.log(`[${new Date().toISOString()}] no new yearly report – nothing posted`); process.exit(0); } // [Yearly report] post only when a new yearly report exists
else {
  const parts = [`📜 **TheCity:** ${files.length === 1 ? "A new yearly report" : `${files.length} new yearly reports`}`];
  for (const x of files.slice(-4)) parts.push(highlights(readFileSync(x.p, "utf8")).join("\n"));
  if (files.length > 4) parts.push(`(… and ${files.length - 4} older ones, see attachments)`);
  text = parts.join("\n\n");
}
if (text.length > 1950) text = text.slice(0, 1940) + "\n…";

if (dry) { console.log(text); console.log("files:", files.map((x) => x.f)); process.exit(0); }

const env = readFileSync(join(homedir(), ".claude/channels/discord/.env"), "utf8");
const token = env.match(/^DISCORD_BOT_TOKEN=(.+)$/m)?.[1]?.trim();
if (!token) { console.error("no token"); process.exit(1); }

const form = new FormData();
form.append("payload_json", JSON.stringify({ content: text, allowed_mentions: { parse: [] } }));
files.slice(-10).forEach((x, i) => form.append(`files[${i}]`, new Blob([readFileSync(x.p)], { type: "text/markdown" }), x.f));
const res = await fetch(`https://discord.com/api/v10/channels/${CHANNEL}/messages`, { method: "POST", headers: { Authorization: `Bot ${token}` }, body: form });
if (!res.ok) { console.error("Discord error", res.status, (await res.text()).slice(0, 300)); process.exit(1); }
writeFileSync(STATE, JSON.stringify({ last: Date.now() }));
console.log(new Date().toISOString(), "posted,", files.length, "reports");
