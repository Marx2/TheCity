// Scan a golden dump (see tools/golden.ts) for German text. Run it on an English dump: it should print nothing.
// Usage: bun run tools/lang-scan.ts dump.jsonl [maxReports=60]
import { readFileSync } from "node:fs";

const [file, max = "60"] = process.argv.slice(2);
if (!file) { console.error("usage: lang-scan dump.jsonl [max]"); process.exit(2); }
// function words that are German-only (no English collisions)
const STOP = new Set(("und der das nicht ist eine mit für von zum zur auf dem wird sich aber auch noch schon dass haben sind wir ich nach über bei " +
  "aus vor wenn dann doch kein keine ihre seine seiner einem einen dieser diese dieses nur wie wer wen wem hier dort gerade immer wieder jetzt heute " +
  "gestern morgen abend nacht tag dorf haus kirche markt hof feld wald wasser brot korn mehl holz eisen werkzeug geld münzen jahr jahre jahren").split(" "));
// proper names and wire ids that legitimately stay as they are
const IGNORE_WORDS = /Bartimäus/g;
const IGNORE_EXACT = new Set(["überzeugt", "vermutet", "zweifelt", "verworfen", "holz", "markt", "Playing tag", "haus"]);
const seen = new Map<string, number>();
const walk = (v: unknown): void => {
  if (typeof v === "string") {
    if (IGNORE_EXACT.has(v) || /^bEntw_/.test(v)) return;
    v = v.replace(IGNORE_WORDS, "Bartimaeus");
    const words = v.toLowerCase().match(/[a-zäöüß]+/g) ?? [];
    const hits = words.filter((w) => STOP.has(w));
    if (/[äöüß]/i.test(v) || hits.length >= 2 || (hits.length === 1 && words.length <= 4)) seen.set(v, (seen.get(v) ?? 0) + 1);
  } else if (Array.isArray(v)) v.forEach(walk);
  else if (v && typeof v === "object") Object.values(v).forEach(walk);
};
for (const line of readFileSync(file, "utf8").split("\n")) if (line) walk(JSON.parse(line));
const sorted = [...seen].sort((x, y) => y[1] - x[1]);
for (const [s, n] of sorted.slice(0, Number(max))) console.log(`${String(n).padStart(5)}  ${s.slice(0, 200).replace(/\n/g, "⏎")}`);
console.log(`${sorted.length} distinct suspicious strings`);
process.exit(sorted.length ? 1 : 0);
