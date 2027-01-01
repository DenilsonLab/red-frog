// Coming in, going out and playing with fingers, in real pages: links, the host, rooms for anybody,
// names that are refused, and two thumbs on a phone. Needs Playwright with Chromium.
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
const { chromium, devices } = createRequire(import.meta.url)("playwright");

const here = new URL("..", import.meta.url).pathname, shots = process.env.SHOTS;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const TYPES = { html: "text/html", js: "text/javascript", css: "text/css", wasm: "application/wasm", svg: "image/svg+xml", woff2: "font/woff2", png: "image/png" };
const pages = http.createServer((q, a) => {
  const name = new URL(q.url, "http://x").pathname.slice(1) || "index.html";
  if (!/^[\w-]+\.\w+$/.test(name) || !fs.existsSync(`${here}out/web/${name}`)) return a.writeHead(404).end();
  const body = fs.readFileSync(`${here}out/web/${name}`);
  a.writeHead(200, { "content-type": TYPES[name.split(".").pop()] }).end(name === "index.html" ? body.toString().replace('name="red-sync" content=""', 'name="red-sync" content="ws://localhost:9461"') : body);
}).listen(9460, "127.0.0.1");
const server = spawn(`${here}out/red-frog`, ["--port", "9461", "--origin", "http://localhost:9460"], { stdio: "inherit" });
let died = false;
server.on("exit", () => { died = true; });

const browser = await chromium.launch();
const errors = [];
const open = async (who, options = {}, query = "") => {
  const page = await (await browser.newContext(options)).newPage();
  page.on("pageerror", (e) => errors.push(`${who}: ${e.message}`));
  page.on("console", (m) => { if (m.type() === "error" && !m.text().includes("404")) errors.push(`${who}: ${m.text()}`); });
  // To look at what the page sends.
  await page.addInitScript(() => {
    globalThis.sent = [];
    // And to count what sounds.
    globalThis.sounds = globalThis.noises = globalThis.basses = 0;
    for (const Node of [OscillatorNode, AudioBufferSourceNode]) { const real = Node.prototype.start; Node.prototype.start = function (...a) { globalThis.sounds++; if (Node === AudioBufferSourceNode) globalThis.noises++; else if (this.frequency.value < 140) globalThis.basses++; return real.apply(this, a); }; }
    const Real = WebSocket;
    globalThis.WebSocket = class extends Real { send(b) { globalThis.sent.push([...b]); super.send(b); } };
  });
  await page.goto(`http://localhost:9460/${query}`);
  await page.waitForSelector("body[data-screen=menu]");
  if (who) await page.fill("#name", who);
  return page;
};
const on = (page, name, ms = 8000) => page.waitForSelector(`body[data-screen=${name}]`, { timeout: ms, state: "attached" });
const text = (page, id) => page.textContent(`#${id}`);
const first = (page) => page.$eval("#play", (f) => f.querySelector("button").id);
const shoot = async (page, name) => { if (shots) await page.screenshot({ path: `${shots}/${name}.png` }); };
const raw = (...bytes) => new Promise((ok) => {
  const ws = new WebSocket("ws://127.0.0.1:9461");
  ws.binaryType = "arraybuffer";
  ws.onopen = () => ws.send(Uint8Array.from(bytes.flat()));
  ws.onmessage = (e) => { const b = new Uint8Array(e.data); if (b[0] !== 18) { ws.close(); ok([...b]); } };
});

// Both use the room for anybody, so they go one after the other.
const withBots = async () => {
  const ann = await open("Ann");
  await ann.click("#quick");
  await on(ann, "playing", 12_000);
  const names = (p) => p.$$eval("#scores li span", (all) => all.map((s) => s.textContent));
  const alone = await names(ann);
  assert.ok(alone.length === 3 && alone.filter((n) => n.startsWith("Bot ")).length === 2, `${alone}`);
  await sleep(2500);
  await shoot(ann, "r-bots");
  // Ann looks at another tab.
  await ann.evaluate(() => { Object.defineProperty(document, "hidden", { value: true, configurable: true }); document.dispatchEvent(new Event("visibilitychange")); });
  const basses = () => ann.evaluate(() => globalThis.basses);
  const silent = await basses();
  await sleep(3000);
  assert.ok(silent > 3 && await basses() === silent, "the music waits while nobody looks");
  const ben = await open("Ben");
  await ben.click("#quick");
  await on(ben, "playing");
  await ann.waitForFunction(() => document.title === "Ben joined!" && document.getElementById("notice").textContent === "Ben joined");
  assert.ok(await ann.$eval("#scores .you", (li) => !li.classList.contains("new")), "the rows that were there stay still");
  await shoot(ann, "r-joined");
  const both = await names(ann);
  assert.ok(both.length === 3 && both.filter((n) => n.startsWith("Bot ")).length === 1, `${both}`);
  await ann.evaluate(() => { delete document.hidden; document.dispatchEvent(new Event("visibilitychange")); });
  assert.equal(await ann.title(), "Red Frog Hunt");
  // They leave, so that the next ones don't find them.
  for (const p of [ann, ben]) { await p.click("#quit"); await p.click("#quit"); await on(p, "menu"); await p.context().close(); }
};
const strangers = async () => {
  const ann = await open("Ann"), ben = await open("Ben", devices["iPhone 13 landscape"]);
  await ann.click("#quick");
  await on(ann, "lobby");
  assert.ok((await text(ann, "wait")).startsWith("Looking for another player") && await ann.isHidden("#start"));
  await shoot(ann, "r-alone");
  await ben.tap("#quick");
  await on(ben, "lobby");
  await ann.waitForFunction(() => /^0:0?\d/.test(document.getElementById("clock").textContent));
  await shoot(ben, "r-open-side");
  await Promise.all([on(ann, "playing", 13_000), on(ben, "playing", 13_000)]);
  // One touch by mistake doesn't take anybody out of a match.
  await ben.tap("#quit");
  assert.equal(await text(ben, "quit"), "Sure?");
  await sleep(300);
  assert.equal(await ben.getAttribute("body", "data-screen"), "playing");
  await shoot(ben, "r-side");
  await ben.tap("#quit");
  await on(ben, "menu");
  await ann.waitForFunction(() => document.querySelectorAll("#scores li").length === 1);
  await ann.context().close(); await ben.context().close();
};

const checks = {
  async "a link puts joining first, and who leaves gets the usual menu"() {
    const ann = await open("Ann");
    assert.equal(await first(ann), "quick");
    await shoot(ann, "r-menu");
    await ann.click("#create");
    await on(ann, "lobby");
    const code = await text(ann, "room");
    const ben = await open("Ben", devices["iPhone 13"], `?room=${code}`);
    assert.equal(await first(ben), "join");
    assert.equal(await text(ben, "join"), `Join room ${code}`);
    assert.ok(await ben.isVisible("#create") && await ben.isHidden("#code"));
    await shoot(ben, "r-invited");
    await ben.press("#name", "Enter");
    await on(ben, "lobby");
    await ann.waitForFunction(() => document.querySelectorAll("#scores li").length === 2);
    assert.ok(await ben.isHidden("#start") && (await text(ben, "wait")).includes("Waiting for Ann"));
    await shoot(ben, "r-guest"); await shoot(ann, "r-host");
    // Who was a guest leaves, and then the host does.
    await ben.tap("#lobby .leave");
    await on(ben, "menu");
    assert.equal(await first(ben), "quick");
    assert.equal(new URL(ben.url()).search, "");
    await ann.waitForFunction(() => document.querySelectorAll("#scores li").length === 1);
    await ben.goto(`http://localhost:9460/?room=${code}`);
    await ben.tap("#join");
    await on(ben, "lobby");
    await ann.click("#lobby .leave");
    await on(ann, "menu");
    await ben.waitForSelector("#start", { state: "visible" });
    await ann.click("#create");
    await on(ann, "lobby");
    assert.notEqual(await text(ann, "room"), code);
    await ben.tap("#lobby .leave");
    for (const p of [ann, ben]) { await on(p, ann === p ? "lobby" : "menu"); await p.context().close(); }
    // The room of an old link is gone: the other buttons are the way on.
    await sleep(300);
    const late = await open("Late", {}, `?room=${code}`);
    await late.click("#join");
    await late.waitForFunction(() => document.getElementById("problem").textContent.startsWith("There is no room"));
    assert.equal(await first(late), "quick");
    await late.context().close();
  },
  async "who comes alone plays with bots until somebody comes, and strangers meet"() {
    await withBots();
    await strangers();
  },
  async "two thumbs walk any way and throw at once"() {
    const ann = await open("Ann"), ben = await open("Ben", devices["iPhone 13"]);
    await ben.tap("#create");
    await on(ben, "lobby");
    await ann.goto(ben.url()); await ann.fill("#name", "Ann"); await ann.click("#join");
    await on(ann, "lobby");
    await ben.waitForFunction(() => !document.getElementById("start").disabled);
    await ben.tap("#start");
    await on(ben, "playing");
    const cdp = await ben.context().newCDPSession(ben);
    const touch = (type, ...points) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: points.map(([id, x, y]) => ({ id, x, y })) });
    const moves = () => ben.evaluate(() => globalThis.sent.splice(0).filter((m) => m[1] === 1).map((m) => m[4]));
    await moves();
    // Anywhere at the left: here, over the pond.
    await touch("touchStart", [1, 90, 120]);
    await sleep(120);
    assert.ok((await moves()).slice(1).every((m) => m === 0), "a finger that doesn't move doesn't walk");
    const ways = new Set();
    for (let k = 0; k <= 32; k++) {
      await touch("touchMove", [1, 90 + 40 * Math.cos(k * Math.PI / 32), 120 + 40 * Math.sin(k * Math.PI / 32)]);
      await sleep(40);
      for (const m of await moves()) { assert.ok(m === 0 || m & 128, `${m}`); ways.add(m); }
    }
    assert.ok(ways.size > 20, `only ${ways.size} ways`);
    await touch("touchStart", [1, 50, 120], [2, 320, 600]);
    await sleep(150);
    assert.ok((await moves()).at(-1) & 16, "the net, while walking");
    await shoot(ben, "r-thumbs");
    // The stick follows a finger that goes far, so turning back is a short way.
    await touch("touchMove", [1, 180, 300], [2, 320, 600]);
    await sleep(100); await moves();
    await touch("touchMove", [1, 120, 300], [2, 320, 600]);
    await sleep(100);
    const back = (await moves()).at(-1);
    assert.ok(Math.abs(((back & 15) | (back >> 5 & 3) << 4) - 32) < 10, `to the left, and not ${back}`);
    await touch("touchEnd");
    await sleep(120);
    assert.equal((await moves()).at(-1), 0, "nothing stays pressed");
    await ann.context().close(); await ben.context().close();
  },
  async "the mouse aims and throws, and the sound can be turned off"() {
    const ann = await open("Ann");
    await ann.click("#create");
    await on(ann, "lobby");
    assert.ok((await text(ann, "warm")).startsWith("Warm-up") && await ann.isVisible("#warm"));
    await sleep(900);
    const moves = () => ann.evaluate(() => globalThis.sent.splice(0).filter((m) => m[1] === 1));
    const r = await ann.$eval("#pond", (c) => { const { left, top, width, height } = c.getBoundingClientRect(); return { left, top, width, height }; });
    await moves();
    await sleep(120);
    assert.ok((await moves()).every((m) => m[6] === 128), "without the mouse, the net goes ahead");
    // To each corner, while the keys walk to one side.
    await ann.keyboard.down("KeyA");
    for (const [x, y, from, to] of [[1.01, .2, 48, 64], [.98, .98, 0, 16], [.02, .98, 16, 32], [.02, .02, 32, 48]]) {
      await ann.mouse.move(r.left + r.width * x, r.top + r.height * y);
      await sleep(150);
      const m = (await moves()).at(-1);
      assert.ok(m[4] === 1 && m[6] >= from && m[6] <= to, `${m}`);
    }
    await ann.keyboard.up("KeyA");
    // The music has begun, and out of a match only a throw or a frog make noise.
    assert.ok(await ann.evaluate(() => globalThis.basses) > 0, "there is music");
    const before = await ann.evaluate(() => globalThis.noises);
    await ann.mouse.click(r.left + r.width * .5, r.top + r.height * .9);
    await sleep(400);
    assert.ok((await moves()).some((m) => m[4] & 16), "a click throws");
    assert.ok(await ann.evaluate(() => globalThis.noises) > before, "and it sounds");
    await shoot(ann, "r-warm");
    // The space bar throws where they walk.
    await ann.keyboard.press("Space");
    await sleep(100);
    assert.equal((await moves()).at(-1)[6], 128);
    // Muted with the button, and it stays after a reload. The space bar is still for the net.
    await ann.click("#sound");
    assert.equal(await ann.getAttribute("#sound", "aria-pressed"), "true");
    await sleep(1200);
    await moves();
    const muted = await ann.evaluate(() => globalThis.sounds);
    await ann.keyboard.press("Space");
    await sleep(300);
    assert.ok((await moves()).some((m) => m[4] & 16));
    assert.equal(await ann.evaluate(() => globalThis.sounds), muted);
    await ann.reload();
    await ann.waitForSelector("body[data-screen=menu]");
    assert.equal(await ann.getAttribute("#sound", "aria-pressed"), "true");
    await ann.press("body", "KeyM");
    assert.equal(await ann.getAttribute("#sound", "aria-pressed"), "false");
    await ann.context().close();
  },
  async "a dash with the key, the right button and a third finger"() {
    const ann = await open("Ann");
    await ann.click("#create");
    await on(ann, "lobby");
    await sleep(900);
    const moves = (page) => page.evaluate(() => globalThis.sent.splice(0).filter((m) => m[1] === 1));
    const ready = (page) => page.$eval("#dash", (d) => parseFloat(d.style.getPropertyValue("--ready")));
    await moves(ann);
    await ann.keyboard.down("KeyD");
    await ann.keyboard.press("KeyE");
    await sleep(150);
    const m = (await moves(ann)).filter((m) => m[6] & 64);
    assert.ok(m.length > 0 && m.every((m) => m[4] === 8 || m[4] === 2), `${m}`);
    assert.ok(await ready(ann) < 15);
    await shoot(ann, "r-dash");
    await ann.keyboard.up("KeyD");
    await ann.waitForFunction(() => document.getElementById("dash").style.getPropertyValue("--ready") === "100%", null, { timeout: 6000 });
    const r = await ann.$eval("#pond", (c) => { const { left, top, width, height } = c.getBoundingClientRect(); return { left, top, width, height }; });
    await ann.mouse.move(r.left + r.width * .5, r.top + r.height * .8);
    // With the left button already down, the browser only tells of the right one as a move.
    await ann.mouse.down();
    await sleep(100);
    await moves(ann);
    await ann.mouse.down({ button: "right" });
    await sleep(100);
    const both = await moves(ann);
    assert.ok(both.some((m) => m[6] & 64) && both.at(-1)[4] & 16, `${both}`);
    await ann.mouse.up({ button: "right" });
    await ann.mouse.up();
    await sleep(100);
    assert.ok(!((await moves(ann)).at(-1)[4] & 16), "nothing stays pressed");
    assert.ok(await ready(ann) < 15, "the server and the page agree");
    await ann.context().close();

    const ben = await open("Ben", devices["iPhone 13"]);
    await ben.tap("#create");
    await on(ben, "lobby");
    await sleep(900);
    const cdp = await ben.context().newCDPSession(ben);
    const touch = (type, ...points) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: points.map(([id, x, y]) => ({ id, x, y })) });
    const box = async (id) => { const b = await (await ben.$(id)).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
    const dash = await box("#dash"), net = await box("#throw");
    await touch("touchStart", [1, 60, 560]);
    await touch("touchMove", [1, 100, 560]);
    await touch("touchStart", [1, 100, 560], [2, ...net]);
    await moves(ben);
    await touch("touchStart", [1, 100, 560], [2, ...net], [3, ...dash]);
    await sleep(150);
    const three = await moves(ben);
    assert.ok(three.some((m) => m[6] & 64 && m[4] & 16 && m[4] & 128), `${three}`);
    await shoot(ben, "r-dash-phone");
    await touch("touchEnd");
    await ben.context().close();
  },
  async "text with code inside is only text"() {
    // What people can write: a name, a code, a link, and what the browser keeps.
    const names = ["<img src=x>", "<b>hi</b>", "\"><svg>", "&lt;i&gt;", "'-alert()-'", "`${1+1}`", "a</script>"];
    const room = await open("", {}, `?room=${encodeURIComponent('"><img src=x onerror=alert(1)>')}`);
    room.on("dialog", () => errors.push("a dialog opened"));
    assert.equal(await room.$eval("#code", (c) => c.value), "");
    await room.evaluate(() => localStorage.setItem("name", '"><img src=x onerror=alert(1)>'));
    await room.reload();
    await room.waitForSelector("body[data-screen=menu]");
    assert.ok((await room.inputValue("#name")).startsWith('">'));
    await room.fill("#name", "<u>host</u>");
    await room.click("#create");
    await on(room, "lobby");
    const code = new URL(room.url()).searchParams.get("room");
    // All but the rows of the table, which are the same for everybody.
    const made = () => room.evaluate(() => [...document.querySelectorAll("*")].filter((e) => !e.closest("#scores li")).length);
    const before = await made();
    const all = [];
    for (const name of names) {
      const ws = new WebSocket("ws://127.0.0.1:9461");
      await new Promise((ok) => { ws.onopen = ok; });
      ws.send(Uint8Array.from([2, ...new TextEncoder().encode(code + name)]));
      all.push(ws);
    }
    await room.waitForFunction(() => document.querySelectorAll("#scores li").length === 8);
    const shown = await room.$$eval("#scores li span", (l) => l.map((s) => s.textContent));
    for (const name of ["<u>host</u>", ...names]) assert.ok(shown.includes(name), `${name} in ${shown}`);
    await room.waitForFunction(() => document.getElementById("notice").textContent.endsWith("joined"));
    assert.equal(await made(), before, "nobody can add anything to the page");
    assert.equal(await room.$$eval("#scores span *, #notice *, #wait *", (l) => l.length), 0);
    for (const ws of all) ws.close();
    await room.context().close();
    // Lines and zeros in a name don't get to anybody.
    const words = (x) => [...new TextEncoder().encode(x)];
    assert.deepEqual(await raw(1, [0xff, 0xfe]), [19, 3]);
    assert.deepEqual(await raw(1, words("\u202e\u0000\r\n")), [19, 3]);
  },
  async "names with bad words stop at the page, and at the server"() {
    const page = await open("sh1t");
    for (const id of ["quick", "create"]) {
      await page.click(`#${id}`);
      assert.match(await text(page, "problem"), /Choose another name/);
    }
    assert.equal(await page.evaluate(() => globalThis.sent.length), 0);
    await page.fill("#name", "Cassandra");
    await page.click("#create");
    await on(page, "lobby");
    await page.context().close();
    const words = (x) => [...new TextEncoder().encode(x)];
    for (const kind of [1, 6]) assert.deepEqual(await raw(kind, words("f.u.c.k")), [19, 7]);
  },
};
try {
  await sleep(400);
  for (const r of await Promise.allSettled(Object.entries(checks).map(async ([name, f]) => {
    try { await f(); console.log("pass", name); } catch (e) { console.log("FAIL", name, e.message); throw e; }
  }))) if (r.status === "rejected") process.exitCode = 1;
  assert.deepEqual(errors, []);
  assert.ok(!died, "the server stopped");
  console.log("no errors in the pages, and the server still up");
} catch (e) { console.log("FAIL", e.message); process.exitCode = 1; } finally {
  await browser.close();
  pages.close();
  server.removeAllListeners("exit"); server.kill();
}
