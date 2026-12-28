// Scan a golden dump (see tools/golden.ts) for text in the wrong language.
// Usage: bun run tools/lang-scan.ts dump.jsonl [maxReports=60] [--lang en|pl] [--en en-dump.jsonl]
//   --lang en (default): lists German text. Run it on an English dump: it should print nothing.
//   --lang pl: lists English and German text. Run it on a Polish dump: it should print nothing.
//   --en <dump>: with --lang pl, also lists multi-word strings that are identical to the same value in an English dump
//                of the same run (untranslated text). Both dumps must come from the same golden.ts run (same days).
import { readFileSync } from "node:fs";

const argv = process.argv.slice(2);
const opt = (name: string): string | undefined => { const i = argv.indexOf(name); if (i < 0) return undefined; const v = argv[i + 1]; argv.splice(i, 2); return v; };
const lang = opt("--lang") ?? "en";
const enDump = opt("--en");
const [file, max = "60"] = argv;
if (!file || (lang !== "en" && lang !== "pl")) { console.error("usage: lang-scan dump.jsonl [max] [--lang en|pl] [--en en-dump.jsonl]"); process.exit(2); }

// function words that are German-only (no English collisions)
const STOP_DE = new Set(("und der das nicht ist eine mit für von zum zur auf dem wird sich aber auch noch schon dass haben sind wir ich nach über bei " +
  "aus vor wenn dann doch kein keine ihre seine seiner einem einen dieser diese dieses nur wie wer wen wem hier dort gerade immer wieder jetzt heute " +
  "gestern morgen abend nacht tag dorf haus kirche markt hof feld wald wasser brot korn mehl holz eisen werkzeug geld münzen jahr jahre jahren").split(" "));
// function words that are English-only (no Polish collisions)
const STOP_EN = new Set(("the and is are was were with for from this that these those have has had not but also still already will would can could " +
  "you your they them their there here when then what which who whom how why into about over under after before village house church market field " +
  "forest water bread grain flour wood iron tools money coins year years day night morning evening").split(" "));
// proper names and wire ids that legitimately stay as they are
const IGNORE_WORDS = /Bartimäus/g;
const IGNORE_EXACT = new Set(["überzeugt", "vermutet", "zweifelt", "verworfen", "holz", "markt", "Playing tag", "haus"]);

const seen = new Map<string, number>();
const flag = (s: string) => seen.set(s, (seen.get(s) ?? 0) + 1);
const words = (v: string) => v.toLowerCase().match(/[a-zäöüßąćęłńóśźż]+/g) ?? [];
const suspicious = (v: string, stop: Set<string>, umlauts: boolean): boolean => {
  const w = words(v);
  const hits = w.filter((x) => stop.has(x));
  return (umlauts && /[äöüß]/i.test(v)) || hits.length >= 2 || (hits.length === 1 && w.length <= 4);
};
const skip = (v: string) => IGNORE_EXACT.has(v) || /^bEntw_/.test(v) || /^#[0-9a-f]{3,8}$/i.test(v) || (lang === "pl" && !/\s/.test(v) && !/[äöüß]/i.test(v));

const walk = (v: unknown): void => {
  if (typeof v === "string") {
    if (skip(v)) return;
    v = v.replace(IGNORE_WORDS, "Bartimaeus");
    const s = v as string;
    if (lang === "en") { if (suspicious(s, STOP_DE, true)) flag(s); }
    else if (suspicious(s, STOP_DE, true) || suspicious(s, STOP_EN, false)) flag(s);
  } else if (Array.isArray(v)) v.forEach(walk);
  else if (v && typeof v === "object") Object.values(v).forEach(walk);
};

// strings identical in both dumps (same line, same path) that look like sentences
const walkSame = (p: unknown, e: unknown): void => {
  if (typeof p === "string") {
    if (p === e && !skip(p) && words(p).length >= 3) flag(p);
  } else if (p && e && typeof p === "object" && typeof e === "object") {
    for (const k of Object.keys(p)) walkSame((p as Record<string, unknown>)[k], (e as Record<string, unknown>)[k]);
  }
};

const lines = readFileSync(file, "utf8").split("\n");
for (const line of lines) if (line) walk(JSON.parse(line));
if (lang === "pl" && enDump) {
  const en = readFileSync(enDump, "utf8").split("\n");
  lines.forEach((line, i) => { if (line && en[i]) walkSame(JSON.parse(line), JSON.parse(en[i]!)); });
}

const sorted = [...seen].sort((x, y) => y[1] - x[1]);
for (const [s, n] of sorted.slice(0, Number(max))) console.log(`${String(n).padStart(5)}  ${s.slice(0, 200).replace(/\n/g, "⏎")}`);
console.log(`${sorted.length} distinct suspicious strings`);
process.exit(sorted.length ? 1 : 0);
