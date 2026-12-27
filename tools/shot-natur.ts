// bun shots.ts <prefix> [filter]  — takes the standard nature shot set, prints perf
import { chromium } from "playwright";
const [prefix = "x", filter = ""] = process.argv.slice(2);
const P = "http://localhost:8474/?";
const sets: [string, string][] = [
  ["wide", "cam=28,26,30,20&minute=720&season=summer"],
  ["forest", "cam=14,50,10,30&minute=720&season=summer"],
  ["river", "cam=46,19,8,250&minute=720&season=summer"],
  ["houses", "cam=37,29,8,20&minute=720&season=summer"],
  ["farm", "cam=34,38,7,20&minute=720&season=summer"],
  ["green", "cam=26,23,7,10&minute=720&season=summer"],
  ["spring", "cam=30,28,14,20&minute=720&season=spring"],
  ["summer", "cam=30,28,14,20&minute=720&season=summer"],
  ["autumn", "cam=30,28,14,20&minute=720&season=autumn"],
  ["winter", "cam=30,28,14,20&minute=720&season=winter"],
  ["night", "cam=28,24,10,20&minute=1320&season=summer"],
];
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=gl", "--enable-gpu", "--ignore-gpu-blocklist"] });
for (const [name, q] of sets) {
  if (filter && !filter.split(",").includes(name)) continue;
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  page.on("pageerror", (e) => console.log("[pageerror]", e.message));
  page.on("console", (m) => { if (m.type() === "error") console.log("[err]", m.text()); }); page.on("response", (r) => { if (r.status() >= 400) console.log("[http]", r.status(), r.url()); });
  if (process.env.BY) await page.addInitScript(() => { (window as any).__BY = 1; });
  await page.goto(P + q + (process.env.Q ? "&q=" + process.env.Q : ""));
  await page.waitForTimeout(+(process.env.WAIT ?? 9000));
  const perf = await page.evaluate(async () => {
    const c = (window as any).__city; const f0 = c.frames(); const t0 = performance.now();
    await new Promise((r) => setTimeout(r, 2000));
    const fps = (c.frames() - f0) / ((performance.now() - t0) / 1000);
    const st = c.world.stats ?? {};
    // own share: visible props-/detail- meshes (instanced: tris × count), not frustum-culled estimate
    let pm = 0, pt = 0, dm = 0, dt = 0; const by: Record<string, number[]> = {};
    c.world.scene.traverseVisible((o: any) => {
      if (!o.isMesh) return;
      const g = o.geometry; const tri = (g.index ? g.index.count : (g.attributes.position?.count ?? 0)) / 3 * (o.isInstancedMesh ? o.count : 1);
      if (o.name.startsWith("props-")) { pm++; pt += tri; const k = o.name; const e = (by[k] ??= [Math.round(tri / Math.max(1, o.count)), 0]); e[1] += o.count; } else if (o.name.startsWith("detail-") || o.name.startsWith("natur-")) { dm++; dt += tri; }
    });
    return { fps: +fps.toFixed(1), calls: st.calls, tris: st.tris, props: [pm, Math.round(pt / 1000) + "k"], detail: [dm, Math.round(dt / 1000) + "k"], by: (window as any).__BY ? by : undefined };
  });
  const out = `/tmp/claude-1001/s/436387090875/scratchpad/natur/shots/${prefix}_${name}.png`;
  console.log(name, JSON.stringify(perf), out);
  await page.screenshot({ path: out, timeout: 90000 });
  await page.close();
}
await browser.close();
