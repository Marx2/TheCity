// TheCity server: serves the client and runs the simulation, streaming it over WebSocket.
// Run:  bun run server/main.ts [--fresh] [--port N] [--data DIR] [--lang en|de|pl] [--no-ai]
// Language: chosen once when a world is created (--lang / THECITY_LANG, default en), stored in the save,
//     fixed afterwards. See server/config.ts.
// AI: --no-ai / THECITY_AI=0 disables all. Each *_URL: unset = local default below,
//     explicitly empty (e.g. Compose default) = that backend disabled, "off" (dialogue only)
//     = disabled. If all three URLs are empty, no AIBrain is created at all.
import { ROOT, args, DATA, SAVE, FRESH_FLAG, port, savedWorld, saveError, WORLD_LANG, newGame, NEWGAME_FILE } from "./config.ts"; // must stay the first import: it fixes the world language
import { mkdirSync, existsSync, readFileSync, writeFileSync, renameSync, unlinkSync } from "node:fs";
import { createHash, timingSafeEqual } from "node:crypto"; // [password hardening]
import { join, normalize, resolve } from "node:path";
import {
  WS_PATH, TICKS_PER_SECOND, REAL_SECONDS_PER_VILLAGE_MINUTE,
  type ClientMsg, type GodEvent, type ServerMsg, type SaveMeta, type GameOpError,
} from "../shared/protocol.ts";
import { isLang, type Lang } from "../shared/lang.ts";
import { Sim, type SaveState } from "./sim.ts";
import { activateSave, deleteSave, listSaves, requestNewGame, restartProcess, validName, writeSave } from "./saves.ts"; // [Saves]
import { AIBrain } from "./ai/brain.ts";
import { DRAMA_GODS } from "./drama.ts";
import { FIG_GODS } from "./figures.ts"; // [Figures]
import { SEELEN_GODS } from "./seelen.ts"; // [Angel/Demon]
import { WESEN_GODS } from "./wesen.ts"; // [Being]
import { GILDEN_GODS } from "./gilden.ts"; // [Guilds]
import { ENTW_GODS } from "./entwicklung.ts"; // [Development]
import { GELD_GODS } from "./geld.ts"; // [Money]
import { MONOLOG_GODS } from "./monolog.ts"; // [Monolog]
import { listReports, readReport, toMarkdown } from "./monatsbericht.ts"; // [Monthly report]
import { CAPTURE, getLlmDebug, setLlmDebug } from "./ai/llm.ts"; // [LLM capture] [LLM debug]

const CLIENT = join(ROOT, "client");

// ---------------------------------------------------------------- simulation
const sim = newGame?.seed !== undefined ? new Sim(newGame.seed) : new Sim(); // [Saves] seed chosen in the game menu
if (savedWorld) {
  try {
    sim.load(savedWorld as unknown as SaveState);
    console.log(`[sim] Save loaded (language ${WORLD_LANG}): year ${sim.time().year}, day ${sim.time().day}, ${sim.living().length} inhabitants`);
  } catch (e) {
    console.error("[sim] Save is corrupt, starting a new village:", e);
    sim.initFresh();
  }
} else {
  if (saveError) console.error("[sim] Save is corrupt, starting a new village:", saveError);
  sim.initFresh();
  console.log(`[sim] New village (language ${WORLD_LANG}) with ${sim.living().length} inhabitants`);
  if (existsSync(FRESH_FLAG)) { try { unlinkSync(FRESH_FLAG); } catch {} } // [Restart]
  if (existsSync(NEWGAME_FILE)) { try { unlinkSync(NEWGAME_FILE); } catch {} } // [Saves]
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
  console.log(`[ai] AI active (JEV: ${jevUrl ? "on" : "off"}, LLM: ${llmUrl ? "on" : "off"}, dialogue: ${dialogUrl ? "on" : "off"})`);
  for (const [label, url, model, key] of [["JEV (Ollaya)", jevUrl, process.env.JEV_MODEL ?? "Jeff-1.1-Qwen-4B", jevApiKey], ["writing LLM", llmUrl, process.env.LLM_MODEL ?? "gemma-4-26b", llmApiKey], ["dialogue LLM", dialogUrl, process.env.DIALOG_LLM_MODEL ?? "dorf-dialog", dialogApiKey]] as const) {
    if (url) console.log(`[ai]   ${label}: ${url} model=${model} key=${key ? "yes" : "NO"}`);
  }
} else console.log(aiMasterOff
  ? "[ai] AI off (--no-ai/THECITY_AI) - rules and sentence templates only"
  : "[ai] AI off - no LLM URLs set (empty *_URL) - rules and sentence templates only");
// [Monthly report] report files in DATA/reports; first start writes the retrospective (after AI init: may ask the LLM)
const REPORTS = join(DATA, "reports");
CAPTURE.file = join(DATA, "llm-capture.jsonl"); // [LLM capture]
sim.bericht.dir = REPORTS; sim.bericht.dialogLog = join(DATA, "dialogues.jsonl");
try { sim.bericht.start(); } catch (e) { console.error("[report] retrospective failed:", e); }

let switching = false; // [Saves] the process is about to restart into another world: nothing may overwrite the world file any more
function save() {
  if (switching) return;
  try {
    mkdirSync(DATA, { recursive: true });
    const tmp = SAVE + ".tmp";
    writeFileSync(tmp, JSON.stringify(sim.save()));
    renameSync(tmp, SAVE);
  } catch (e) { console.error("[sim] Saving failed:", e); }
}

// ---------------------------------------------------------------- client build
async function buildClient(file = "main3d.ts"): Promise<Response> {
  const entry = join(CLIENT, file);
  if (!existsSync(entry)) return new Response(`// client/${file} is missing`, { status: 503, headers: { "content-type": "text/javascript" } });
  try {
    const out = await Bun.build({ entrypoints: [entry], target: "browser", sourcemap: "inline", minify: false });
    if (!out.success) {
      const msg = out.logs.map((l) => String(l)).join("\n");
      console.error("[build] Error:\n" + msg);
      return new Response(`console.error(${JSON.stringify("Build error:\n" + msg)})`, { status: 503, headers: { "content-type": "text/javascript" } });
    }
    return new Response(await out.outputs[0]!.text(), { headers: { "content-type": "text/javascript; charset=utf-8", "cache-control": "no-store" } });
  } catch (e) {
    const msg = e instanceof AggregateError ? e.errors.map(String).join("\n") : String(e);
    console.error("[build] Error:\n" + msg);
    return new Response(`console.error(${JSON.stringify("Build error:\n" + msg)})`, { status: 503, headers: { "content-type": "text/javascript" } });
  }
}

/** serve an HTML page with the world language injected before any script runs (shared/i18n.ts reads it) */
async function serveHtml(path: string, edit: (html: string) => string = (h) => h): Promise<Response> {
  let html = edit(await Bun.file(path).text());
  html = html.replace(/<html[^>]*>/i, `<html lang="${WORLD_LANG}">`).replace(/<head>/i, `<head>\n<script>window.__THECITY_LANG__=${JSON.stringify(WORLD_LANG)};</script>`);
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
}

function serveFile(path: string, type?: string): Response {
  const f = Bun.file(path);
  return new Response(f, { headers: { "cache-control": "no-store", ...(type ? { "content-type": type } : {}) } });
}

// ---------------------------------------------------------------- server
// [God password] god mode needs the password in data/god-password.txt (read on every request; missing file = god mode locked)
// [Password hardening] the submitted value is only ever hashed and compared: never parsed, evaluated, fetched,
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
    console.log(`[password] ${f.n} failed attempts from ${ip.replace(/[^0-9a-fA-F:.]/g, "")} - locked for ${Math.round((f.until - now) / 1000)} s`);
  }
  pwFails.set(ip, f);
  if (pwFails.size > 10_000) pwFails.clear(); // memory bound
  return false;
}
// [Saves] game menu: save / load / delete / new village. Load and new restart the process (see server/saves.ts).
const AUTOSAVE = "autosave"; // the running world is kept under this name before a load / new game replaces it
function saveMeta(name: string): SaveMeta {
  const t = sim.time();
  return { name, savedAt: Date.now(), lang: WORLD_LANG, seed: sim.seed, year: t.year, day: t.day, season: t.season, population: sim.living().length };
}
function switchWorld(lang: Lang) {
  switching = true;
  server.publish("world", JSON.stringify({ type: "restarting" } satisfies ServerMsg));
  setTimeout(() => { try { server.stop(true); } catch {} restartProcess(lang); }, 600);
}
function gameMsg(ws: { send(s: string): unknown }, msg: ClientMsg, ip: string) {
  const out = (m: ServerMsg) => ws.send(JSON.stringify(m));
  const op = (o: "save" | "delete" | "load" | "new", error?: GameOpError) => out({ type: "gameOp", op: o, ok: !error, error });
  if (switching) return;
  if (!godPwOk((msg as { pw?: unknown }).pw, ip)) { out({ type: "godAuth", ok: false, ctx: "game" }); console.log("[saves] rejected (password)"); return; }
  switch (msg.type) {
    case "saveList": out({ type: "saves", saves: listSaves(), llmDebug: getLlmDebug() }); break;
    case "llmDebug": {
      const level = Math.max(0, Math.min(2, Math.round(msg.level)));
      setLlmDebug(level);
      console.log(`[llm] debug level ${level} (set from the game menu)`);
      out({ type: "saves", saves: listSaves(), llmDebug: level });
      break;
    }
    case "saveGame": {
      const err = validName(msg.name) ? writeSave(saveMeta(msg.name), sim.save()) : "name";
      if (!err) console.log(`[saves] saved "${msg.name}"`);
      op("save", err); if (!err) out({ type: "saves", saves: listSaves(), llmDebug: getLlmDebug() });
      break;
    }
    case "deleteSave": {
      const err = deleteSave(msg.name);
      op("delete", err); if (!err) { console.log(`[saves] deleted "${msg.name}"`); out({ type: "saves", saves: listSaves(), llmDebug: getLlmDebug() }); }
      break;
    }
    case "loadGame": {
      const r = activateSave(msg.name);
      if ("error" in r) { op("load", r.error); break; }
      if (msg.name !== AUTOSAVE) writeSave(saveMeta(AUTOSAVE), sim.save());
      console.log(`[saves] loading "${msg.name}" (language ${r.lang})`);
      op("load"); switchWorld(r.lang);
      break;
    }
    case "newGame": {
      if (!isLang(msg.lang)) { op("new", "lang"); break; }
      const seed = Number.isSafeInteger(msg.seed) && msg.seed! >= 0 && msg.seed! <= 2_147_483_647 ? msg.seed! : 1 + Math.floor(Math.random() * 2_147_483_646);
      writeSave(saveMeta(AUTOSAVE), sim.save());
      const err = requestNewGame(msg.lang, seed);
      op("new", err);
      if (!err) { console.log(`[saves] new village (language ${msg.lang}, seed ${seed})`); switchWorld(msg.lang); }
      break;
    }
  }
}

const GODS: GodEvent[] = ["harvest_fail", "stranger", "storm", "festival", "plague", "new_priest", "found_purse", "romance_friend", "romance_date_now", "romance_night", ...MONOLOG_GODS /* [Monolog] */, ...DRAMA_GODS, ...FIG_GODS /* [Figures] */, ...SEELEN_GODS /* [Angel/Demon] */, ...WESEN_GODS /* [Being] */, ...GILDEN_GODS /* [Guilds] */, ...ENTW_GODS /* [Development] */, ...GELD_GODS /* [Money] */];

const server = Bun.serve<{ ip: string }, never>({
  hostname: "0.0.0.0",
  port,
  async fetch(req, srv) {
    const url = new URL(req.url);
    const p = url.pathname;
    if (p === WS_PATH) {
      if (srv.upgrade(req, { data: { ip: srv.requestIP(req)?.address ?? "?" } })) return undefined; // [Password hardening] ip for lockout
      return new Response("WebSocket expected", { status: 400 });
    }
    // 3D client is the default; the old 2D client stays reachable at /2d
    if (p === "/" || p === "/index.html") {
      const f = join(CLIENT, "index3d.html");
      if (!existsSync(f)) return new Response("client/index3d.html is missing", { status: 503 });
      return serveHtml(f);
    }
    if (p === "/2d") {
      const f = join(CLIENT, "index.html");
      return serveHtml(f, (html) => html.replace('src="/main.js"', 'src="/main2d.js"'));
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
      if (!f.startsWith(join(CLIENT, "assets") + "/") || !existsSync(f)) return new Response("not found", { status: 404 });
      return serveFile(f);
    }
    // [Monthly report] read-only: GET /reports (index, newest first), /reports/<id> (JSON), /reports/<id>.md (markdown)
    if (p === "/reports") { // [Being report] the live report about the being is always listed first
      const wb = sim.wesen.bericht();
      return Response.json([{ id: wb.id, kind: wb.kind, title: wb.title, year: wb.year, month: 0, dateLabel: wb.dateLabel, toDay: wb.toDay, ai: false }, ...listReports(REPORTS)], { headers: { "cache-control": "no-store" } });
    }
    if (p === "/reports/wesen" || p === "/reports/wesen.json") return Response.json(sim.wesen.bericht(), { headers: { "cache-control": "no-store" } }); // [Being report]
    if (p === "/reports/wesen.md") return new Response(toMarkdown(sim.wesen.bericht(), { omitGossip: true }), { headers: { "content-type": "text/markdown; charset=utf-8", "cache-control": "no-store" } });
    if (p.startsWith("/reports/")) {
      const raw = decodeURIComponent(p.slice("/reports/".length)), md = raw.endsWith(".md");
      const txt = readReport(REPORTS, md ? raw.slice(0, -3) : raw.replace(/\.json$/, ""), md);
      return txt === null ? new Response("not found", { status: 404 })
        : new Response(txt, { headers: { "content-type": md ? "text/markdown; charset=utf-8" : "application/json; charset=utf-8", "cache-control": "no-store" } });
    }
    if (p === "/health") return Response.json({ ok: true, lang: WORLD_LANG, time: sim.time(), population: sim.living().length, ai: sim.ai?.status() ?? { enabled: false } });
    return new Response("not found", { status: 404 });
  },
  websocket: {
    maxPayloadLength: 16 * 1024, // [Password hardening] client messages are tiny
    open(ws) {
      ws.subscribe("world");
      ws.send(JSON.stringify(sim.initMsg()));
    },
    message(ws, raw) {
      let msg: ClientMsg;
      try { msg = JSON.parse(String(raw)); } catch { return; }
      if (!msg || typeof msg !== "object" || typeof (msg as { type?: unknown }).type !== "string") return; // [Password hardening]
      const ip = ws.data?.ip ?? "?";
      switch (msg.type) {
        case "setSpeed": {
          if (!godPwOk(msg.pw, ip)) { ws.send(JSON.stringify({ type: "godAuth", ok: false, ctx: "speed" })); console.log("[speed] rejected (password)"); break; } // [Speed password]
          const s = Number(msg.speed);
          if (Number.isFinite(s)) sim.speed = Math.max(0, Math.min(3600, s));
          break;
        }
        case "inspect": {
          const d = typeof msg.id === "string" && msg.id.length < 64 ? sim.detail(msg.id) : undefined; // [Password hardening]
          if (d) ws.send(JSON.stringify({ type: "agentDetail", detail: d }));
          break;
        }
        case "godAuth": { // [God password]
          ws.send(JSON.stringify({ type: "godAuth", ok: godPwOk(msg.pw, ip) }));
          break;
        }
        case "saveList": case "saveGame": case "deleteSave": case "loadGame": case "newGame": case "llmDebug": gameMsg(ws, msg, ip); break; // [Saves] [LLM debug]
        case "god": {
          if (!godPwOk(msg.pw, ip)) { ws.send(JSON.stringify({ type: "godAuth", ok: false })); console.log("[god] rejected (password)"); break; } // no client text in the log // [God password]
          if (GODS.includes(msg.event)) { console.log(`[god] ${msg.event}`); sim.god(msg.event, msg.target); }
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
  const minutes = (dtReal / REAL_SECONDS_PER_VILLAGE_MINUTE) * sim.nightSpeed(); // [Night fast-forward] quiet nights run fast
  sim.advance(minutes, Date.now());
  for (const m of sim.outbox.splice(0)) server.publish("world", JSON.stringify(m));
  server.publish("world", JSON.stringify(sim.tickMsg()));
}, 1000 / TICKS_PER_SECOND);

setInterval(save, 60_000);
for (const sig of ["SIGINT", "SIGTERM"] as const) {
  process.on(sig, () => { save(); console.log(`[sim] saved, exiting (${sig})`); process.exit(0); });
}

console.log(`[server] TheCity running on http://0.0.0.0:${server.port}  (WebSocket ${WS_PATH}, language ${WORLD_LANG})`);
