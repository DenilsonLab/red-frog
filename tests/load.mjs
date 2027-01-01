// Full rooms against a running server: node tests/load.mjs <ws url> <rooms> <seconds>
// They all come from one address, so start the server with --per-address 0.
const [url = "ws://127.0.0.1:9443", rooms = "40", seconds = "10"] = process.argv.slice(2);
const until = (ws, kind) => new Promise((ok, no) => {
  ws.addEventListener("message", function on(e) { const b = new Uint8Array(e.data); if (b[0] === kind) { ws.removeEventListener("message", on); ok(b); } });
  ws.addEventListener("close", () => no(Error("closed")));
});
const enter = (first) => new Promise((ok, no) => {
  const ws = new WebSocket(url);
  ws.binaryType = "arraybuffer";
  ws.onopen = () => { ws.send(first); };
  ws.onerror = () => no(Error("can't connect"));
  until(ws, 17).then((w) => ok([ws, w]), no);
});
const text = new TextEncoder();
const bots = [];
await Promise.all(Array.from({ length: +rooms }, async () => {
  const [host, welcome] = await enter(Uint8Array.of(1, ...text.encode("bot")));
  const code = welcome.slice(2, 8);
  bots.push(host, ...(await Promise.all(Array.from({ length: 7 }, () => enter(Uint8Array.of(2, ...code, ...text.encode("bot")))))).map(([ws]) => ws));
  host.send(Uint8Array.of(4, 2));
}));
let states = 0, bytes = 0, closed = 0;
const gaps = [];
for (const ws of bots) {
  let last = 0;
  ws.addEventListener("message", (e) => { const now = performance.now(); states++; bytes += e.data.byteLength; if (last) gaps.push(now - last); last = now; });
  ws.addEventListener("close", () => closed++);
}
let seq = 0;
const began = performance.now();
const timer = setInterval(() => {
  while (seq < (performance.now() - began) / (1000 / 30)) {
    seq++;
    for (const [i, ws] of bots.entries()) ws.send(Uint8Array.of(4, 1, seq & 255, seq >> 8, ((seq >> 5) + i) % 16 | 16, seq * 2 & 255, 255));
  }
}, 5);
await new Promise((r) => setTimeout(r, seconds * 1000));
clearInterval(timer);
gaps.sort((a, b) => a - b);
const at = (q) => gaps[Math.floor(gaps.length * q)].toFixed(0);
console.log(`${bots.length} players in ${rooms} rooms: ${(states / seconds).toFixed(0)} states/s, ${(bytes / states).toFixed(0)} bytes each, ${(seq * bots.length / seconds).toFixed(0)} moves/s; ms between states: p50 ${at(.5)}, p99 ${at(.99)}, max ${at(.9999)}; cut: ${closed}`);
process.exit(0);
