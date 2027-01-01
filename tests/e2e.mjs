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
const tmp = fs.mkdtempSync("/tmp/frog-");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
execFileSync(`${https}/scripts/dev-cert.sh`, [tmp]);
const keys = ["--cert", `${tmp}/cert.pem`, "--key", `${tmp}/key.pem`];
const csp = "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self' wss://localhost:9443 wss://localhost:9444; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'; require-trusted-types-for 'script'; trusted-types 'none'";
// The page of the player who will be cut connects through the proxy below.
fs.cpSync(`${here}out/web`, `${tmp}/web`, { recursive: true });
fs.writeFileSync(`${tmp}/web/index.html`, fs.readFileSync(`${tmp}/web/index.html`, "utf8").replace('name="red-sync" content=""', 'name="red-sync" content="wss://localhost:9444"'));
const running = [
  spawn(`${https}/out/red-https`, ["--root", `${tmp}/web`, "--port", "8444", "--csp", csp, ...keys], { stdio: "inherit" }),
  spawn(`${https}/out/red-https`, ["--root", `${here}out/web`, "--port", "8443", "--csp", csp, ...keys], { stdio: "inherit" }),
  spawn(`${here}out/red-frog`, keys, { stdio: "inherit" }),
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
const open = async (who, options, query = "", fake, before) => {
  const context = await browser.newContext({ ...options, ignoreHTTPSErrors: true });
  const page = await context.newPage();
  if (before) await page.addInitScript(before);
  // A page only takes a made-up server from before it opens.
  if (fake) await page.routeWebSocket(/:9443/, (ws) => ws.onMessage((m) => { if (m[0] === 1) fake(ws); }));
  page.on("pageerror", (e) => errors.push(`${who}: ${e.message}`));
  page.on("console", (m) => { if (m.type() === "error" && !(who === "Lou" && m.text().includes("WebSocket"))) errors.push(`${who}: ${m.text()}`); });
  await page.goto(`https://localhost:${who === "Lou" ? 8444 : 8443}/${query}`);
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
  const ann = await open("Ann", { viewport: { width: 1280, height: 800 } });
  await ann.click("#create");
  await screen(ann, "lobby");
  const code = await ann.textContent("#room");
  assert.match(code, /^[A-Z]{6}$/);
  assert.ok(await ann.isDisabled("#start"), "one player alone can't start");

  const zoe = await open("Zoë", devices["iPhone 13"], `?room=${code}`);
  const lou = await open("Lou", { viewport: { width: 1000, height: 700 } }, `?room=${code}`);
  await zoe.tap("#join"); await lou.press("#name", "Enter");
  await Promise.all([screen(zoe, "lobby"), screen(lou, "lobby")]);
  const wrong = await open("Nobody", {}, "?room=QQQQQQ");
  await wrong.click("#join");
  await wrong.waitForFunction(() => document.getElementById("problem").textContent.startsWith("There is no room"));
  await wrong.context().close();
  console.log("pass room with a code, and a wrong code is explained");

  // Eve cheats. She keeps her real connection to send whatever she wants through it.
  const eve = await open("Eve", {}, `?room=${code}`, null, () => {
    const Real = WebSocket;
    globalThis.WebSocket = class extends Real { constructor(...a) { super(...a); globalThis.wire = this; } };
  });
  await eve.click("#join");
  await screen(eve, "lobby");

  // What takes minutes, or many players, said by a made-up server.
  for (const [answer, words] of [
    [(ws) => { ws.send(Buffer.from([17, 0, ...Buffer.from("ABCDEF"), ...Array(16).fill(7)])); setTimeout(() => ws.close({ code: 4003 }), 300); }, "You didn’t play for 5 minutes"],
    [(ws) => ws.send(Buffer.from([19, 6])), "Too many tries"],
  ]) {
    const page = await open("Max", {}, "", answer);
    await page.click("#create");
    await page.waitForFunction((w) => document.getElementById("problem").textContent.startsWith(w), words, { timeout: 5000 });
    await page.context().close();
  }
  console.log("pass the page explains why a player is out");

  // Only Ann opened the room. Eve tries to start it without the button.
  assert.ok(await zoe.isHidden("#start") && await lou.isHidden("#start"), "only the host has the button");
  await eve.evaluate(() => globalThis.wire.send(Uint8Array.of(4, 2)));
  await sleep(400);
  assert.equal(await ann.getAttribute("body", "data-screen"), "lobby");
  console.log("pass only who opened the room can start");
  await ann.click("#start");
  await Promise.all([ann, zoe, lou, eve].map((p) => screen(p, "playing")));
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
  // The phone plays with its finger: the net with taps. The results hide the button, maybe just now.
  const tap = async (page) => {
    while (await page.getAttribute("body", "data-screen") === "playing") {
      try { await page.tap("#throw", { timeout: 2000 }); } catch (e) { if (await page.getAttribute("body", "data-screen") === "playing") throw e; }
      await sleep(1050);
    }
  };
  const walks = [walk(ann), walk(lou), tap(zoe)];

  // Points for herself in every way she can think of. What breaks the protocol of red-sync would
  // only take her out, so these go as her moves do.
  const forge = (async () => {
    for (let i = 0; playing && i < 130; i++) {
      await eve.evaluate((i) => {
        const state = new Array(200).fill(99);
        state.splice(0, 8, 1, 0, 1, 2, 3, 4, 255, 255);
        const words = (x) => [...new TextEncoder().encode(x)];
        const all = [state, [1], [3, 99, 99], [18, 3, 255, 255], [17, 255, 255, 255, 255], words("score=999"), words('{"score":999}'), [], [1, 255, 255, 0, 0, 0], [2], [1, 0, 0, 224, 9, 255], [1, 0, 0, 240, 200, 77]];
        if (globalThis.wire.readyState === 1) globalThis.wire.send(Uint8Array.of(4, ...all[i % all.length]));
      }, i);
      await sleep(500);
    }
  })();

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
  if (shots) { await ann.screenshot({ path: `${shots}/match.png` }); await zoe.screenshot({ path: `${shots}/match-phone.png` }); }
  cut = true;
  for (const s of through) s.destroy();
  await lou.waitForFunction(() => document.getElementById("notice").textContent.startsWith("Connection lost"), null, { timeout: 5000 });
  await ann.waitForSelector("#scores .away");
  await sleep(3000);
  cut = false;
  await lou.waitForFunction(() => document.getElementById("notice").textContent === "", null, { timeout: 8000 });
  await ann.waitForFunction(() => !document.querySelector("#scores .away"));
  assert.equal(await lou.getAttribute("body", "data-screen"), "playing");
  console.log("pass a cut player comes back to the same match");

  await sleep(2000);
  const seen = await Promise.all([ann, zoe, lou].map(scores));
  assert.equal(seen[0].length, 4);
  const points = seen[0].map((x) => Number(x.match(/\d+$/)[0]));
  assert.deepEqual(points, points.toSorted((a, b) => b - a), "the table is in order");
  await Promise.all([ann, zoe, lou].map((p) => screen(p, "results", 90_000 - (Date.now() - started) + 5000)));
  const took = (Date.now() - started) / 1000;
  assert.ok(took > 86 && took < 94, `${took} s`);
  playing = false;
  await Promise.all([...walks, hostile, forge]);
  const ends = await Promise.all([ann, zoe, lou].map((p) => p.$$eval("#ranking li", (l) => l.map((x) => x.textContent))));
  assert.deepEqual(ends[1], ends[0]); assert.deepEqual(ends[2], ends[0]);
  assert.ok(ends[0].reduce((n, x) => n + Number(x.match(/\d+$/)[0]), 0) > 0, "somebody caught a frog");
  for (const l of [...seen, ...ends]) { const x = l.find((x) => x.startsWith("Eve")); assert.ok(!x || x === "Eve0", `Eve forged ${x}`); }
  assert.ok(ends[0].includes("Eve0"), "Eve is still there, with nothing");
  console.log("pass nobody can forge points");
  for (const p of [ann, zoe, lou]) assert.ok((await scores(p)).length === 0 && await p.isHidden("#sign"), "the table goes away with the match");
  console.log(`pass the three see the same result after ${took.toFixed(0)} s: ${ends[0].join(", ")}; ${await ann.textContent("#winner")}`);
  // Who won dances over the table, in every page.
  const top = Math.max(...ends[0].map((x) => Number(x.match(/\d+$/)[0]))), won = ends[0].filter((x) => x.match(/\d+$/)[0] === `${top}`).length;
  for (const p of [ann, zoe, lou]) {
    assert.equal(await p.$$eval("#dancers canvas", (l) => l.length), Math.min(won, 3));
    const look = () => p.$eval("#dancers canvas", (c) => c.toDataURL());
    const one = await look();
    await p.waitForFunction((one) => document.querySelector("#dancers canvas").toDataURL() !== one, one, { timeout: 3000 });
    const [dancer, title] = await p.evaluate(() => ["dancers", "results"].map((id) => document.getElementById(id).getBoundingClientRect().top));
    assert.ok(dancer >= 0 && dancer < title, `the dancer is over the board and on the screen: ${dancer}, ${title}`);
  }
  if (shots) { await ann.screenshot({ path: `${shots}/results.png` }); await zoe.screenshot({ path: `${shots}/results-phone.png` }); }

  await sleep(2100);
  await ann.click("#again");
  await Promise.all([ann, zoe, lou].map((p) => screen(p, "playing")));
  assert.ok((await scores(ann)).every((x) => x.endsWith("0")));
  await lou.reload(); // leaves, and its seat waits for it
  await ann.waitForSelector("#scores .away");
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
