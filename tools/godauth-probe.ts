// probes godAuth only (read-only, no world change)
const ws = new WebSocket("ws://localhost:8420/ws"); const res: string[] = []; let n = 0;
ws.onopen = () => { ws.send(JSON.stringify({ type: "godAuth", pw: "wrong" })); ws.send(JSON.stringify({ type: "godAuth", pw: process.argv[2] })); };
ws.onmessage = (e) => { const m = JSON.parse(String(e.data)); if (m.type === "godAuth") { res.push(String(m.ok)); if (++n === 2) { console.log(res.join(" ")); process.exit(0); } } };
setTimeout(() => { console.log("timeout", res); process.exit(1); }, 8000);
export {};
