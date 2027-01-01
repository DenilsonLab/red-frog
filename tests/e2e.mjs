// A whole match between three browsers, over HTTPS and wss: one of them loses its connection and
// comes back, while other clients send garbage. Needs Playwright with Chromium.
import { createRequire } from "node:module";
import { spawn, execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import assert from "node:assert/strict";
import fs from "node:fs";
import net from "node:net";
import tls from "node:tls";
const { chromium, devices } = createRequire(import.meta.url)("playwright");

const here = new URL("..", import.meta.url).pathname;
const https = process.env.RED_HTTPS ?? `${here}../red-https`;
const shots = process.env.SHOTS;
const tmp = fs.mkdtempSync("/tmp/caza-");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
execFileSync(`${https}/scripts/dev-cert.sh`, [tmp]);
const keys = ["--cert", `${tmp}/cert.pem`, "--key", `${tmp}/key.pem`];
const csp = "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self' wss://localhost:9443 wss://localhost:9444; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";
// The page of the player who will be cut connects through the proxy below.
fs.cpSync(`${here}out/web`, `${tmp}/web`, { recursive: true });
fs.writeFileSync(`${tmp}/web/index.html`, fs.readFileSync(`${tmp}/web/index.html`, "utf8").replace('name="red-sync" content=""', 'name="red-sync" content="wss://localhost:9444"'));
const running = [
  spawn(`${https}/out/red-https`, ["--root", `${tmp}/web`, "--port", "8444", "--csp", csp, ...keys], { stdio: "inherit" }),
  spawn(`${https}/out/red-https`, ["--root", `${here}out/web`, "--port", "8443", "--csp", csp, ...keys], { stdio: "inherit" }),
  spawn(`${here}out/caza-ranas`, keys, { stdio: "inherit" }),
];
let died = false;
for (const p of running) p.on("exit", () => { died = true; });

// One of the players goes through here, to cut its connection.
const through = new Set();
let cut = false;
const proxy = net.createServer((a) => {
  if (cut) return a.destroy();
  const b = net.connect(9443, "127.0.0.1");
  for (const [x, y] of [[a, b], [b, a]]) { x.pipe(y); x.on("error", () => {}); x.on("close", () => { y.destroy(); through.delete(x); }); through.add(x); }
}).listen(9444, "127.0.0.1");

const browser = await chromium.launch();
const errors = [];
const open = async (who, options, query = "") => {
  const context = await browser.newContext({ ...options, ignoreHTTPSErrors: true });
  const page = await context.newPage();
  page.on("pageerror", (e) => errors.push(`${who}: ${e.message}`));
  page.on("console", (m) => { if (m.type() === "error" && !(who === "Lupe" && m.text().includes("WebSocket"))) errors.push(`${who}: ${m.text()}`); });
  await page.goto(`https://localhost:${who === "Lupe" ? 8444 : 8443}/${query}`);
  await page.fill("#name", who);
  return page;
};
const screen = async (page, name, ms = 10_000) => {
  try { await page.waitForSelector(`body[data-screen=${name}]`, { timeout: ms, state: "attached" }); } catch {
    throw Error(`no ${name}: ${await page.evaluate(() => [document.body.dataset.screen, ...["problem", "notice"].map((i) => document.getElementById(i).textContent)].join(" / "))}`);
  }
};
const scores = (page) => page.$$eval("#scores li", (l) => l.map((x) => x.textContent));

try {
  await sleep(600);
  const ana = await open("Ana", { viewport: { width: 1280, height: 800 } });
  await ana.click("#create");
  await screen(ana, "lobby");
  const code = await ana.textContent("#room");
  assert.ok(await ana.isDisabled("#start"), "one player alone can't start");

  const iker = await open("Iñaki", devices["iPhone 13"], `?sala=${code}`);
  const lupe = await open("Lupe", { viewport: { width: 1000, height: 700 } }, `?sala=${code}`);
  await iker.tap("#join"); await lupe.press("#code", "Enter");
  await Promise.all([screen(iker, "lobby"), screen(lupe, "lobby")]);
  const wrong = await open("Nadie", {}, "?sala=QQQQ");
  await wrong.click("#join");
  await wrong.waitForFunction(() => document.getElementById("problem").textContent.startsWith("No hay ninguna sala"));
  await wrong.context().close();
  console.log("pass room with a code, and a wrong code is explained");

  await ana.click("#start");
  await Promise.all([ana, iker, lupe].map((p) => screen(p, "playing")));
  const started = Date.now();
  let playing = true;
  const walk = async (page) => {
    while (playing) {
      const key = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"][Math.floor(Math.random() * 4)];
      await page.keyboard.down(key); await page.keyboard.down("Space");
      await sleep(200 + Math.random() * 700);
      await page.keyboard.up(key); await page.keyboard.up("Space");
    }
  };
  // The phone plays with its finger: the net with taps.
  const tap = async (page) => { while (playing) { await page.tap("#throw"); await sleep(1050); } };
  const walks = [walk(ana), walk(lupe), tap(iker)];

  const hostile = (async () => {
    for (let i = 0; playing && i < 400; i++) {
      const s = tls.connect({ host: "127.0.0.1", port: 9443, servername: "localhost", rejectUnauthorized: false }, () => {
        if (i % 2) s.write("GET / HTTP/1.1\r\nHost: localhost:9443\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Version: 13\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nOrigin: https://localhost:8443\r\n\r\n");
        s.write(randomBytes(2000));
      });
      s.on("error", () => {});
      setTimeout(() => s.destroy(), 500);
      await sleep(100);
    }
  })();

  await sleep(15_000);
  if (shots) { await ana.screenshot({ path: `${shots}/match.png` }); await iker.screenshot({ path: `${shots}/match-phone.png` }); }
  cut = true;
  for (const s of through) s.destroy();
  await lupe.waitForFunction(() => document.getElementById("notice").textContent.startsWith("Se cortó"), null, { timeout: 5000 });
  await ana.waitForSelector("#scores .away");
  await sleep(3000);
  cut = false;
  await lupe.waitForFunction(() => document.getElementById("notice").textContent === "", null, { timeout: 8000 });
  await ana.waitForFunction(() => !document.querySelector("#scores .away"));
  assert.equal(await lupe.getAttribute("body", "data-screen"), "playing");
  console.log("pass a cut player comes back to the same match");

  await sleep(2000);
  const seen = await Promise.all([ana, iker, lupe].map(scores));
  assert.equal(seen[0].length, 3);
  await Promise.all([ana, iker, lupe].map((p) => screen(p, "results", 90_000 - (Date.now() - started) + 5000)));
  const took = (Date.now() - started) / 1000;
  assert.ok(took > 86 && took < 94, `${took} s`);
  playing = false;
  await Promise.all([...walks, hostile]);
  const ends = await Promise.all([ana, iker, lupe].map((p) => p.$$eval("#ranking li", (l) => l.map((x) => x.textContent))));
  assert.deepEqual(ends[1], ends[0]); assert.deepEqual(ends[2], ends[0]);
  assert.ok(ends[0].reduce((n, x) => n + Number(x.match(/\d+$/)[0]), 0) > 0, "somebody caught a frog");
  console.log(`pass the three see the same result after ${took.toFixed(0)} s: ${ends[0].join(", ")}; ${await ana.textContent("#winner")}`);
  if (shots) { await ana.screenshot({ path: `${shots}/results.png` }); await iker.screenshot({ path: `${shots}/results-phone.png` }); }

  await sleep(2100);
  await lupe.click("#again");
  await Promise.all([ana, iker, lupe].map((p) => screen(p, "playing")));
  assert.ok((await scores(ana)).every((x) => x.endsWith("0")));
  await lupe.reload(); // leaves, and its seat waits for it
  await ana.waitForSelector("#scores .away");
  console.log("pass another match in the same room");
  assert.deepEqual(errors, []);
  assert.ok(!died, "a server stopped");
  console.log("pass no errors in the pages, and the servers still up");
} catch (e) {
  console.log("FAIL", e.message, errors);
  process.exitCode = 1;
} finally {
  await browser.close();
  proxy.close();
  for (const p of running) { p.removeAllListeners("exit"); p.kill(); }
  fs.rmSync(tmp, { recursive: true });
}
