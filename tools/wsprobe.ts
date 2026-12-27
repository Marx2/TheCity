// Probe a running TheCity server over WebSocket and validate the protocol.
// Usage: bun run tools/wsprobe.ts [ws://localhost:8420/ws]
import { PORT, WS_PATH, type ServerMsg, type AgentState } from "../shared/protocol.ts";

const url = process.argv[2] ?? `ws://localhost:${PORT}${WS_PATH}`;
// The probe changes speed and triggers god events — never run it against the live world by accident.
if (url.includes(`:${PORT}`) && !process.argv.includes("--allow-live")) {
  console.error(`Aborted: ${url} is the live world. Test against a separate server (e.g. --port 8430 with a copy of data/) or pass --allow-live.`);
  process.exit(2);
}
const errors: string[] = [];
const check = (cond: unknown, msg: string) => { if (!cond) errors.push(msg); };
const counts: Record<string, number> = {};
let init: Extract<ServerMsg, { type: "init" }> | undefined;
const ticks: Extract<ServerMsg, { type: "tick" }>[] = [];
const chronicle: { kind: string; text: string }[] = [];
let detail: Extract<ServerMsg, { type: "agentDetail" }> | undefined;

const ws = new WebSocket(url);
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
await new Promise<void>((res, rej) => { ws.onopen = () => res(); ws.onerror = () => rej(new Error("connect failed: " + url)); });
ws.onmessage = (ev) => {
  const m = JSON.parse(String(ev.data)) as ServerMsg;
  counts[m.type] = (counts[m.type] ?? 0) + 1;
  if (m.type === "init") init = m;
  if (m.type === "tick") ticks.push(m);
  if (m.type === "chronicle") chronicle.push({ kind: m.entry.kind, text: m.entry.text });
  if (m.type === "agentDetail") detail = m;
};

await wait(5200);

// ---- init
check(init, "no init message");
if (init) {
  const { map, buildings, agents } = init;
  check(map.terrain.length === map.width * map.height, "terrain length mismatch");
  check(map.elevation.length === map.width * map.height, "elevation length mismatch");
  check(buildings.length >= 25, `few buildings: ${buildings.length}`);
  for (const k of ["church", "tavern", "market", "mill", "well", "school", "graveyard", "bakery", "smithy", "woodcutter", "farm"]) check(buildings.some((b) => b.kind === k), `missing building ${k}`);
  check(agents.length >= 40, `few agents: ${agents.length}`);
  for (const a of agents) check(a.id && a.name && a.look?.skin && a.temperament, `bad agent info ${a.id}`);
  for (const b of buildings) check(map.terrain[b.door.y * map.width + b.door.x] !== "water", `door in water ${b.name}`);
}

// ---- ticks
check(ticks.length >= 20, `expected ~25 ticks in 5 s, got ${ticks.length}`);
const validAct = new Set(["sleeping", "walking", "working", "eating", "praying", "drinking", "talking", "trading", "exploring", "learning", "idle", "mourning"]);
const first = ticks[0], lastT = ticks[ticks.length - 1];
if (first && lastT) {
  for (const s of lastT.agents) {
    check(Number.isFinite(s.x) && Number.isFinite(s.y), `NaN pos ${s.id}`);
    check(validAct.has(s.activity), `bad activity ${s.activity}`);
    check(["n", "e", "s", "w"].includes(s.facing), `bad facing ${s.facing}`);
    check(typeof s.intent === "string", `no intent ${s.id}`);
  }
  const pos = new Map(first.agents.map((s) => [s.id, s] as [string, AgentState]));
  let moved = 0, dist = 0;
  for (const s of lastT.agents) { const p = pos.get(s.id); if (p) { const d = Math.hypot(s.x - p.x, s.y - p.y); if (d > 0.3) moved++; dist += d; } }
  console.log(`Movement in 5 s (speed ${lastT.time.speed}): ${moved} agents > 0.3 tiles, total ${dist.toFixed(1)} tiles`);
  check(moved >= 5, `too few agents moving at speed 1: ${moved}`);
  const tickBytes = JSON.stringify(lastT).length;
  console.log(`Tick size ${tickBytes} B, time ${JSON.stringify(lastT.time)}`);
  const act: Record<string, number> = {};
  for (const s of lastT.agents) act[s.activity] = (act[s.activity] ?? 0) + 1;
  console.log("Activities:", act, "Speech bubbles:", lastT.agents.filter((s) => s.say).map((s) => s.say!.text).slice(0, 4));
}

// ---- commands
const someId = init?.agents[0]?.id;
if (someId) ws.send(JSON.stringify({ type: "inspect", id: someId }));
ws.send(JSON.stringify({ type: "setSpeed", speed: 60 }));
ws.send(JSON.stringify({ type: "god", event: "stranger" }));
ws.send(JSON.stringify({ type: "god", event: "festival" }));
const before = ticks.length;
await wait(3000);
const after = ticks[ticks.length - 1];
check(after?.time.speed === 60, "speed not applied");
check(detail?.detail.id === someId, "no agentDetail reply");
check(counts.agentAdded, "stranger did not produce agentAdded");
// language independent: select the chronicle entries by kind, not by wording
check(chronicle.some((c) => c.kind === "arrival"), "no stranger chronicle");
check(chronicle.some((c) => c.kind === "festival"), "no festival chronicle");
if (after) {
  const busy = after.agents.filter((s) => s.activity !== "sleeping" && s.intent).length;
  console.log(`After festival event: ${busy} agents awake with an intent; time ${JSON.stringify(after.time)}; ticks ${ticks.length - before}`);
}
if (detail) console.log("Detail:", detail.detail.age, "y,", detail.detail.relationships.length, "relationships,", detail.detail.beliefs.map((b) => `${b.topic} ${b.value}`).join(", "));
// restore speed so a running server isn't left in fast-forward
ws.send(JSON.stringify({ type: "setSpeed", speed: 1 }));
await wait(300);
ws.close();

console.log("Messages:", counts);
console.log("Chronicle (new):", chronicle.slice(-5).map((c) => c.text));
if (errors.length) { console.log("ERRORS:\n - " + errors.join("\n - ")); process.exit(1); }
console.log("OK – protocol clean.");
process.exit(0);
