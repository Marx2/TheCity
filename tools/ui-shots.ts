// [UI] UI screenshot + click-through harness.
// Usage: bun run tools/ui-shots.ts <baseUrl> <outDir> [w] [h]
// Opens the 3D client, screenshots the full screen and every panel (agent, building, dashboard, god mode, chronicle,
// reports, newspaper), clicks every top-bar / panel button and reports page errors plus renderer stats.
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";

const [base = "http://localhost:8475", out = "/tmp/ui-shots", w = "1600", h = "900"] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: +w, height: +h } });
const errors: string[] = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
const url = base + (base.includes("?") ? "&" : "/?") + "minute=720&season=summer";
await page.goto(url);
await page.waitForTimeout(9000);
const shot = async (name: string) => { await page.screenshot({ path: `${out}/${name}.png` }); console.log("shot", name); };
type W = { __city: any };
const ev = <T>(fn: () => T) => page.evaluate(fn);

// perf: count frames over 3 s
const perf = await page.evaluate(async () => {
  const c = (window as unknown as W).__city;
  const f0 = c.frames(), t0 = performance.now();
  await new Promise((r) => setTimeout(r, 3000));
  const info = c.world.renderer.info;
  return { fps: ((c.frames() - f0) / ((performance.now() - t0) / 1000)).toFixed(1), calls: info.render.calls, tris: info.render.triangles, dom: document.querySelectorAll("#overlay *").length };
});
console.log("perf", JSON.stringify(perf));
await shot("01-full");

const click = async (sel: string, label = sel) => {
  const el = await page.$(sel);
  if (!el) { errors.push(`missing: ${label}`); return false; }
  await el.click({ force: true }); await page.waitForTimeout(500); return true;
};
const isOpen = (sel: string) => page.$eval(sel, (e) => getComputedStyle(e).display !== "none").catch(() => false);
const check = async (sel: string, want: boolean, what: string) => { const o = await isOpen(sel); if (o !== want) errors.push(`${what}: expected ${want ? "open" : "closed"}`); };

// agent panel: pick the agent with most memories (any)
await ev(() => { const c = (window as unknown as W).__city; const ids = [...c.S.agents.keys()]; c.select(ids[3] ?? ids[0], true); });
await page.waitForTimeout(2500);
await check("#panel", true, "agent panel");
await shot("02-agent");
for (const t of await page.$$("#pTabs [data-tab]")) { await t.click(); await page.waitForTimeout(300); const n = await t.getAttribute("data-tab"); await shot(`02-agent-tab-${n}`); }
await click("#followBtn"); await click("#followBtn");
await click("#panelClose"); await check("#panel", false, "close agent panel");

// building panels: a house, the tavern, a site
for (const kind of ["house", "tavern", "mine", "baustelle"]) {
  const ok = await page.evaluate((k) => { const c = (window as unknown as W).__city; const b = c.S.buildings.find((x: any) => x.kind === k); if (!b) return false; c.selectBuilding(b.id); c.cc.jumpTo(b.x + b.w / 2, b.y + b.h / 2, true); return true; }, kind);
  if (!ok) continue;
  await page.waitForTimeout(1500);
  await check("#bpanel", true, `building panel ${kind}`);
  await shot(`03-building-${kind}`);
}
await click("#bClose"); await check("#bpanel", false, "close building panel");

// dashboard
await click("#dashBtn"); await page.waitForTimeout(800); await check("#dashboard", true, "dashboard");
await shot("04-dashboard");
for (const t of await page.$$("#dashTabs [data-tab]")) { await t.click(); await page.waitForTimeout(400); const n = await t.getAttribute("data-tab"); await shot(`04-dashboard-tab-${n}`); }
await click("#dashClose"); await check("#dashboard", false, "close dashboard");

// god panel
await click("#godBtn"); await check("#godPanel", true, "god mode"); await shot("05-god");
await click("#godBtn"); await check("#godPanel", false, "close god mode");

// chronicle toggle
await click("#chronToggle"); await shot("06-chronicle-collapsed"); await click("#chronToggle");

// reports
await click("#berichtBtn"); await page.waitForTimeout(1200); await check("#berichte", true, "reports"); await shot("07-reports");
await page.keyboard.press("Escape"); await page.waitForTimeout(300); await check("#berichte", false, "reports Escape");
// newspaper
await click("#zeitungBtn"); await page.waitForTimeout(800); await check("#zeitung", true, "newspaper"); await shot("08-newspaper");
await click("#zOld"); await click("#zNew"); await click("#zClose"); await check("#zeitung", false, "close newspaper");

// speed buttons (restore pause)
const speeds = await page.$$("#speed button");
if (speeds.length < 5) errors.push(`only ${speeds.length} speed buttons`);
await speeds[1]?.click(); await page.waitForTimeout(700);
const on = await page.$eval("#speed button.on", (e) => (e as HTMLElement).dataset.speed).catch(() => "?");
if (on !== "1") errors.push(`speed 1× not active (${on})`);
await speeds[0]?.click(); await page.waitForTimeout(500);

// minimap click-to-jump
const before = await ev(() => { const c = (window as unknown as W).__city; return [c.cc.tx, c.cc.tz]; });
const mm = await page.$("#minimap"); const bb = await mm!.boundingBox();
await page.mouse.click(bb!.x + bb!.width * 0.2, bb!.y + bb!.height * 0.3); await page.waitForTimeout(600);
const after = await ev(() => { const c = (window as unknown as W).__city; return [c.cc.tx, c.cc.tz]; });
if (Math.hypot(after[0] - before[0], after[1] - before[1]) < 1) errors.push("minimap click does not move the camera");

// keyboard: zoom and escape
await page.keyboard.press("+"); await page.keyboard.press("Escape");

// close-up with bubbles
await ev(() => { const c = (window as unknown as W).__city; const p = c.world.terrain.plaza; c.cc.dist = 9; c.cc.jumpTo(p.x, p.z, true); });
await (await page.$$("#speed button"))[2]?.click(); await page.waitForTimeout(7000); await shot("09-closeup");
await (await page.$$("#speed button"))[0]?.click(); await page.waitForTimeout(500);
// hover a building for its name label
await ev(() => { const c = (window as unknown as W).__city; const b = c.S.buildings.find((x: any) => x.kind === "tavern"); if (b) { c.cc.dist = 22; c.cc.jumpTo(b.x + b.w / 2, b.y + b.h / 2, true); } });
await page.waitForTimeout(1200); await page.mouse.move(+w / 2, +h / 2); await page.waitForTimeout(800); await shot("09b-hover");
await ev(() => { const c = (window as unknown as W).__city; c.cc.dist = 60; c.cc.jumpTo(c.cc.tx, c.cc.tz, true); });
await page.waitForTimeout(1500); await shot("10-far");

console.log(errors.length ? "ERRORS:\n" + errors.join("\n") : "all buttons ok");
await browser.close();
