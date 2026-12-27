// TheCity server: serves the client and runs the simulation, streaming it over WebSocket.
// Run:  bun run server/main.ts [--fresh] [--port N] [--data DIR] [--no-ai]
// AI: --no-ai / THECITY_AI=0 disables all. Each *_URL: unset = local default below,
//     explicitly empty (e.g. Compose default) = that backend disabled, "off" (dialogue only)
//     = disabled. If all three URLs are empty, no AIBrain is created at all.
import { mkdirSync, existsSync, readFileSync, writeFileSync, renameSync } from "node:fs";
import { createHash, timingSafeEqual } from "node:crypto"; // [Passwort-Härtung]
import { join, normalize, resolve } from "node:path";
import {
  PORT, WS_PATH, TICKS_PER_SECOND, REAL_SECONDS_PER_VILLAGE_MINUTE,
  type ClientMsg, type GodEvent,
} from "../shared/protocol.ts";
import { Sim, type SaveState } from "./sim.ts";
import { AIBrain } from "./ai/brain.ts";
import { DRAMA_GODS } from "./drama.ts";
import { FIG_GODS } from "./figures.ts"; // [Figuren]
import { SEELEN_GODS } from "./seelen.ts"; // [Engel/Dämon]
import { WESEN_GODS } from "./wesen.ts"; // [Wesen]
import { GILDEN_GODS } from "./gilden.ts"; // [Gilden]
import { ENTW_GODS } from "./entwicklung.ts"; // [Entwicklung]
import { GELD_GODS } from "./geld.ts"; // [Geld]
import { listReports, readReport, toMarkdown } from "./monatsbericht.ts";
import { CAPTURE } from "./ai/llm.ts"; // [LLM-Erfassung] // [Monatsbericht]

const ROOT = resolve(import.meta.dir, "..");
const CLIENT = join(ROOT, "client");
const args = process.argv.slice(2);
const dataArg = args.indexOf("--data");
const DATA = dataArg >= 0 ? resolve(args[dataArg + 1]!) : join(ROOT, "data");
const SAVE = join(DATA, "world.json");
const FRESH_FLAG = join(DATA, "FRESH"); // [Neustart] marker file: start a fresh village once
const fresh = args.includes("--fresh") || existsSync(FRESH_FLAG);
const portArg = args.indexOf("--port");
const port = portArg >= 0 ? Number(args[portArg + 1]) : (Number(process.env.PORT) || PORT);

// ---------------------------------------------------------------- simulation
const sim = new Sim();
if (!fresh && existsSync(SAVE)) {
  try {
    sim.load(JSON.parse(readFileSync(SAVE, "utf8")) as SaveState);
    console.log(`[sim] Spielstand geladen: Jahr ${sim.time().year}, Tag ${sim.time().day}, ${sim.living().length} Bewohner`);
  } catch (e) {
    console.error("[sim] Spielstand defekt, starte neu:", e);
    sim.initFresh();
  }
} else {
  sim.initFresh();
  console.log(`[sim] Neues Dorf mit ${sim.living().length} Bewohnern`);
  if (existsSync(FRESH_FLAG)) { try { require("node:fs").unlinkSync(FRESH_FLAG); } catch {} } // [Neustart]
}
sim.outbox.length = 0; // init carries everything so far

// ---------------------------------------------------------------- AI (JEV decisions + LLM dialogue)
// Unset *_URL → local default (existing host setup). Explicitly empty *_URL → that
// backend off (this is the Compose default: `${LLM_URL:-}` interpolates to "" when
// the user has not configured an external LLM). DIALOG_LLM_URL=off also disables it.
// In Docker Compose JEV_URL defaults to the bundled Ollaya service
// (http://ollaya:11435; only an explicitly empty JEV_URL disables it) and
// JEV_MODEL defaults to laya:multilingual there — on the host both stay
// Jeff-1.1-Qwen-4B / 127.0.0.1:8013 unless set. JEV_API_KEY / OLLAYA_API_KEY,
// if set, is sent as Bearer (Ollaya only enforces it when OLLAYA_API_KEY is
// configured on the server).
const envUrl = (name: string, fallback: string): string | undefined => {
  const v = process.env[name];
  if (v === undefined) return fallback;
  const t = v.trim();
  return t === "" ? undefined : t;
};
const jevApiKey = (process.env.JEV_API_KEY ?? process.env.OLLAYA_API_KEY)?.trim() || undefined;
// LLM_API_KEY / DIALOG_LLM_API_KEY; OPENAI_API_KEY is the conventional fallback
// for the writing model only (e.g. OpenRouter). Secrets never go in git: they
// belong in the gitignored .env, which Compose passes through as these vars.
const llmApiKey = (process.env.LLM_API_KEY ?? process.env.OPENAI_API_KEY)?.trim() || undefined;
const dialogApiKey = process.env.DIALOG_LLM_API_KEY?.trim() || undefined;
const jevUrl = envUrl("JEV_URL", "http://127.0.0.1:8013");
const llmUrl = envUrl("LLM_URL", "http://localhost:8000/v1");
const dialogUrlRaw = envUrl("DIALOG_LLM_URL", "http://127.0.0.1:8016/v1");
const dialogUrl = dialogUrlRaw === "off" ? undefined : dialogUrlRaw;
const aiMasterOff = args.includes("--no-ai") || ["0", "false", "off"].includes((process.env.THECITY_AI ?? "").trim().toLowerCase());
const aiOn = !aiMasterOff && !!(jevUrl || llmUrl || dialogUrl);
if (aiOn) {
  sim.ai = new AIBrain(sim, {
    jevUrl,
    jevModel: process.env.JEV_MODEL ?? "Jeff-1.1-Qwen-4B",
    jevApiKey,
    llmUrl,
    llmModel: process.env.LLM_MODEL ?? "gemma-4-26b", // [Gemma] since 2026-12-22 (A/B test: data/ab-dialog.md); before: nemotron-3.5-lightning
    llmApiKey,
    dialogLog: join(DATA, "dialogues.jsonl"),
    dialogUrl,
    dialogModel: process.env.DIALOG_LLM_MODEL ?? "dorf-dialog",
    dialogApiKey,
  });
  setInterval(() => console.log("[ai] " + sim.ai!.statsLine()), 60_000);
  console.log(`[ai] KI aktiv (JEV: ${jevUrl ? "ja" : "aus"}, LLM: ${llmUrl ? "ja" : "aus"}, Dialog: ${dialogUrl ? "ja" : "aus"})`);
} else console.log(aiMasterOff
  ? "[ai] KI aus (--no-ai/THECITY_AI) – nur Regeln und Satzvorlagen"
  : "[ai] KI aus – keine LLM-URLs gesetzt (leere *_URL) – nur Regeln und Satzvorlagen");
// [Monatsbericht] report files in DATA/reports; first start writes the Rückblick (after AI init: may ask Nemotron)
const REPORTS = join(DATA, "reports");
CAPTURE.file = join(DATA, "llm-capture.jsonl"); // [LLM-Erfassung]
sim.bericht.dir = REPORTS; sim.bericht.dialogLog = join(DATA, "dialogues.jsonl");
try { sim.bericht.start(); } catch (e) { console.error("[bericht] Rückblick fehlgeschlagen:", e); }

function save() {
  try {
    mkdirSync(DATA, { recursive: true });
    const tmp = SAVE + ".tmp";
    writeFileSync(tmp, JSON.stringify(sim.save()));
    renameSync(tmp, SAVE);
  } catch (e) { console.error("[sim] Speichern fehlgeschlagen:", e); }
}

// ---------------------------------------------------------------- client build
async function buildClient(file = "main3d.ts"): Promise<Response> {
  const entry = join(CLIENT, file);
  if (!existsSync(entry)) return new Response(`// client/${file} fehlt noch`, { status: 503, headers: { "content-type": "text/javascript" } });
  try {
    const out = await Bun.build({ entrypoints: [entry], target: "browser", sourcemap: "inline", minify: false });
    if (!out.success) {
      const msg = out.logs.map((l) => String(l)).join("\n");
      console.error("[build] Fehler:\n" + msg);
      return new Response(`console.error(${JSON.stringify("Build-Fehler:\n" + msg)})`, { status: 503, headers: { "content-type": "text/javascript" } });
    }
    return new Response(await out.outputs[0]!.text(), { headers: { "content-type": "text/javascript; charset=utf-8", "cache-control": "no-store" } });
  } catch (e) {
    const msg = e instanceof AggregateError ? e.errors.map(String).join("\n") : String(e);
    console.error("[build] Fehler:\n" + msg);
    return new Response(`console.error(${JSON.stringify("Build-Fehler:\n" + msg)})`, { status: 503, headers: { "content-type": "text/javascript" } });
  }
}

function serveFile(path: string, type?: string): Response {
  const f = Bun.file(path);
  return new Response(f, { headers: { "cache-control": "no-store", ...(type ? { "content-type": type } : {}) } });
}

// ---------------------------------------------------------------- server
// [Gottpasswort] god mode needs the password in data/god-password.txt (read on every request; missing file = god mode locked)
// [Passwort-Härtung] the submitted value is only ever hashed and compared: never parsed, evaluated, fetched,
// rendered, logged or handed to an LLM — a link or an instruction as "password" is just a wrong password.
// Constant-time comparison; per-IP lockout with growing wait after repeated wrong attempts.
const PW_MAX_LEN = 256, PW_FREE_TRIES = 5, PW_LOCK_BASE_MS = 30_000, PW_LOCK_MAX_MS = 15 * 60_000;
const pwFails = new Map<string, { n: number; until: number; last: number }>();
const sha = (x: string) => createHash("sha256").update(x, "utf8").digest();
function godPwOk(pw: unknown, ip = "?"): boolean {
  const now = Date.now();
  const f = pwFails.get(ip);
  if (f && now < f.until) return false; // locked: don't even compare
  if (typeof pw !== "string" || pw.length === 0 || pw.length > PW_MAX_LEN) return pwFail(ip, now);
  let want = "";
  try { want = readFileSync(join(DATA, "god-password.txt"), "utf8").trim(); } catch { return false; }
  if (!want) return false;
  if (!timingSafeEqual(sha(pw), sha(want))) return pwFail(ip, now);
  pwFails.delete(ip);
  return true;
}
function pwFail(ip: string, now: number): false {
  const f = pwFails.get(ip) ?? { n: 0, until: 0, last: 0 };
  if (now - f.last > 60 * 60_000) f.n = 0; // forget after an hour of quiet
  f.n++; f.last = now;
  if (f.n >= PW_FREE_TRIES) {
    f.until = now + Math.min(PW_LOCK_MAX_MS, PW_LOCK_BASE_MS * 2 ** (f.n - PW_FREE_TRIES));
    console.log(`[passwort] ${f.n} Fehlversuche von ${ip.replace(/[^0-9a-fA-F:.]/g, "")} – gesperrt für ${Math.round((f.until - now) / 1000)} s`);
  }
  pwFails.set(ip, f);
  if (pwFails.size > 10_000) pwFails.clear(); // memory bound
  return false;
}
const GODS: GodEvent[] = ["harvest_fail", "stranger", "storm", "festival", "plague", "new_priest", "found_purse", ...DRAMA_GODS, ...FIG_GODS /* [Figuren] */, ...SEELEN_GODS /* [Engel/Dämon] */, ...WESEN_GODS /* [Wesen] */, ...GILDEN_GODS /* [Gilden] */, ...ENTW_GODS /* [Entwicklung] */, ...GELD_GODS /* [Geld] */];

const server = Bun.serve<{ ip: string }, never>({
  hostname: "0.0.0.0",
  port,
  async fetch(req, srv) {
    const url = new URL(req.url);
    const p = url.pathname;
    if (p === WS_PATH) {
      if (srv.upgrade(req, { data: { ip: srv.requestIP(req)?.address ?? "?" } })) return undefined; // [Passwort-Härtung] ip for lockout
      return new Response("WebSocket erwartet", { status: 400 });
    }
    // 3D client is the default; the old 2D client stays reachable at /2d
    if (p === "/" || p === "/index.html") {
      const f = join(CLIENT, "index3d.html");
      if (!existsSync(f)) return new Response("client/index3d.html fehlt noch", { status: 503 });
      return serveFile(f, "text/html; charset=utf-8");
    }
    if (p === "/2d") {
      const f = join(CLIENT, "index.html");
      const html = (await Bun.file(f).text()).replace('src="/main.js"', 'src="/main2d.js"');
      return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
    }
    if (p === "/main.js") return buildClient("main3d.ts");
    if (p === "/main2d.js") return buildClient("main.ts");
    if (p === "/style.css" || p === "/style3d.css") {
      const f = join(CLIENT, p.slice(1));
      return existsSync(f) ? serveFile(f, "text/css; charset=utf-8") : new Response("", { status: 404 });
    }
    if (p === "/favicon.ico") return new Response(Bun.file(join(CLIENT, "assets", "favicon.ico")), { headers: { "Content-Type": "image/x-icon", "Cache-Control": "max-age=86400" } }); // [Favicon]
    if (p.startsWith("/assets/")) {
      const rel = normalize(decodeURIComponent(p.slice("/assets/".length)));
      const f = resolve(CLIENT, "assets", rel);
      if (!f.startsWith(join(CLIENT, "assets") + "/") || !existsSync(f)) return new Response("nicht gefunden", { status: 404 });
      return serveFile(f);
    }
    // [Monatsbericht] read-only: GET /reports (index, newest first), /reports/<id> (JSON), /reports/<id>.md (markdown)
    if (p === "/reports") { // [Wesenbericht] the live report about the being is always listed first
      const wb = sim.wesen.bericht();
      return Response.json([{ id: wb.id, kind: wb.kind, title: wb.title, year: wb.year, month: 0, dateLabel: wb.dateLabel, toDay: wb.toDay, ai: false }, ...listReports(REPORTS)], { headers: { "cache-control": "no-store" } });
    }
    if (p === "/reports/wesen" || p === "/reports/wesen.json") return Response.json(sim.wesen.bericht(), { headers: { "cache-control": "no-store" } }); // [Wesenbericht]
    if (p === "/reports/wesen.md") return new Response(toMarkdown(sim.wesen.bericht()).replace(/\n## Worüber das Dorf spricht[\s\S]*?\n(?=-# )/, "\n"), { headers: { "content-type": "text/markdown; charset=utf-8", "cache-control": "no-store" } });
    if (p.startsWith("/reports/")) {
      const raw = decodeURIComponent(p.slice("/reports/".length)), md = raw.endsWith(".md");
      const txt = readReport(REPORTS, md ? raw.slice(0, -3) : raw.replace(/\.json$/, ""), md);
      return txt === null ? new Response("nicht gefunden", { status: 404 })
        : new Response(txt, { headers: { "content-type": md ? "text/markdown; charset=utf-8" : "application/json; charset=utf-8", "cache-control": "no-store" } });
    }
    if (p === "/health") return Response.json({ ok: true, time: sim.time(), population: sim.living().length, ai: sim.ai?.status() ?? { enabled: false } });
    return new Response("nicht gefunden", { status: 404 });
  },
  websocket: {
    maxPayloadLength: 16 * 1024, // [Passwort-Härtung] client messages are tiny
    open(ws) {
      ws.subscribe("world");
      ws.send(JSON.stringify(sim.initMsg()));
    },
    message(ws, raw) {
      let msg: ClientMsg;
      try { msg = JSON.parse(String(raw)); } catch { return; }
      if (!msg || typeof msg !== "object" || typeof (msg as { type?: unknown }).type !== "string") return; // [Passwort-Härtung]
      const ip = ws.data?.ip ?? "?";
      switch (msg.type) {
        case "setSpeed": {
          if (!godPwOk(msg.pw, ip)) { ws.send(JSON.stringify({ type: "godAuth", ok: false, ctx: "speed" })); console.log("[tempo] abgelehnt (Passwort)"); break; } // [Tempopasswort]
          const s = Number(msg.speed);
          if (Number.isFinite(s)) sim.speed = Math.max(0, Math.min(3600, s));
          break;
        }
        case "inspect": {
          const d = typeof msg.id === "string" && msg.id.length < 64 ? sim.detail(msg.id) : undefined; // [Passwort-Härtung]
          if (d) ws.send(JSON.stringify({ type: "agentDetail", detail: d }));
          break;
        }
        case "godAuth": { // [Gottpasswort]
          ws.send(JSON.stringify({ type: "godAuth", ok: godPwOk(msg.pw, ip) }));
          break;
        }
        case "god": {
          if (!godPwOk(msg.pw, ip)) { ws.send(JSON.stringify({ type: "godAuth", ok: false })); console.log("[god] abgelehnt (Passwort)"); break; } // no client text in the log // [Gottpasswort]
          if (GODS.includes(msg.event)) { console.log(`[god] ${msg.event}`); sim.god(msg.event); }
          break;
        }
      }
    },
    close(ws) { ws.unsubscribe("world"); },
  },
});

// ---------------------------------------------------------------- loop
let last = performance.now();
setInterval(() => {
  const now = performance.now();
  const dtReal = Math.min(1, (now - last) / 1000); // cap after stalls
  last = now;
  const minutes = (dtReal / REAL_SECONDS_PER_VILLAGE_MINUTE) * sim.nightSpeed(); // [Nachtraffer] quiet nights run fast
  sim.advance(minutes, Date.now());
  for (const m of sim.outbox.splice(0)) server.publish("world", JSON.stringify(m));
  server.publish("world", JSON.stringify(sim.tickMsg()));
}, 1000 / TICKS_PER_SECOND);

setInterval(save, 60_000);
for (const sig of ["SIGINT", "SIGTERM"] as const) {
  process.on(sig, () => { save(); console.log(`[sim] gespeichert, beende (${sig})`); process.exit(0); });
}

console.log(`[server] TheCity läuft auf http://0.0.0.0:${server.port}  (WebSocket ${WS_PATH})`);
