// Read-only probe: a speed change without/with wrong password must be refused; speed stays the same.
const ws = new WebSocket("ws://localhost:8420/ws");
let before: number | undefined; const got: string[] = [];
ws.onmessage = (e) => {
  const m = JSON.parse(String(e.data));
  if (m.type === "init" && before === undefined) {
    before = m.time.speed;
    ws.send(JSON.stringify({ type: "setSpeed", speed: 0 }));
    ws.send(JSON.stringify({ type: "setSpeed", speed: 0, pw: "wrong" }));
    setTimeout(() => { const w2 = new WebSocket("ws://localhost:8420/ws"); w2.onmessage = (e2) => { const m2 = JSON.parse(String(e2.data)); if (m2.type === "init") { console.log("before", before, "after", m2.time.speed, "replies", got.join(",")); process.exit(0); } }; }, 1500);
  }
  if (m.type === "godAuth") got.push(`${m.ok}/${m.ctx}`);
};
setTimeout(() => { console.log("timeout"); process.exit(1); }, 10000);
export {};
