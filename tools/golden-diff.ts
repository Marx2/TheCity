// Compare two golden dumps (see tools/golden.ts) and print where the string values differ.
// Usage: bun run tools/golden-diff.ts a.jsonl b.jsonl [maxReports=15]
import { readFileSync } from "node:fs";

const [a, b, max = "15"] = process.argv.slice(2);
if (!a || !b) { console.error("usage: golden-diff a.jsonl b.jsonl [max]"); process.exit(2); }
const A = readFileSync(a, "utf8").split("\n"), B = readFileSync(b, "utf8").split("\n");
let diffLines = 0, reported = 0;
const diff = (x: unknown, y: unknown, path: string, out: string[]) => {
  if (x === y) return;
  if (typeof x === "object" && typeof y === "object" && x && y) {
    const keys = new Set([...Object.keys(x), ...Object.keys(y)]);
    for (const k of keys) diff((x as Record<string, unknown>)[k], (y as Record<string, unknown>)[k], `${path}.${k}`, out);
  } else out.push(`${path}\n    - ${JSON.stringify(x)?.slice(0, 220)}\n    + ${JSON.stringify(y)?.slice(0, 220)}`);
};
for (let i = 0; i < Math.max(A.length, B.length); i++) {
  if (A[i] === B[i]) continue;
  diffLines++;
  if (reported < Number(max)) {
    reported++;
    const out: string[] = [];
    try { diff(JSON.parse(A[i] ?? "null"), JSON.parse(B[i] ?? "null"), `line ${i + 1}`, out); } catch { out.push(`line ${i + 1}: unparsable`); }
    console.log(out.slice(0, 4).join("\n"));
  }
}
console.log(diffLines === 0 && A.length === B.length ? "IDENTICAL" : `${diffLines} differing lines (of ${Math.max(A.length, B.length)})`);
process.exit(diffLines === 0 ? 0 : 1);
