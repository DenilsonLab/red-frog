// The files of deploy/, with other ports: the page and a match through nginx, and what one
// address can take. Needs nginx, red-https and Playwright. As root, it also tries the limit of
// connections, with a table of nftables that it takes out at the end.
import { createRequire } from "node:module";
import { spawn, execFileSync } from "node:child_process";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import tls from "node:tls";
const { chromium } = createRequire(import.meta.url)("playwright");

const here = new URL("..", import.meta.url).pathname;
const https = process.env.RED_HTTPS ?? `${here}../red-https`;
const tmp = fs.mkdtempSync("/tmp/frog-deploy-");
fs.chmodSync(tmp, 0o755);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
execFileSync(`${https}/scripts/dev-cert.sh`, [`${tmp}/keys`]);
fs.cpSync(`${here}out/web`, `${tmp}/web`, { recursive: true });
fs.writeFileSync(`${tmp}/web/index.html`, fs.readFileSync(`${tmp}/web/index.html`, "utf8").replace('name="red-sync" content=""', 'name="red-sync" content="/play"'));

const WEB = 9543, PLAIN = 9580;
const moved = (text) => text
  .replaceAll("listen 443", `listen 127.0.0.1:${WEB}`).replaceAll("listen 80", `listen 127.0.0.1:${PLAIN}`)
  .replaceAll("127.0.0.1:18443", "127.0.0.1:9544").replaceAll("127.0.0.1:19443", "127.0.0.1:9545")
  .replaceAll(/\/etc\/letsencrypt\/live\/frogs\.example\/fullchain\.pem/g, `${tmp}/keys/cert.pem`)
  .replaceAll(/\/etc\/letsencrypt\/live\/frogs\.example\/privkey\.pem/g, `${tmp}/keys/key.pem`)
  .replaceAll("/etc/red-frog/ca.pem", `${tmp}/keys/ca.pem`).replaceAll("frogs.example", "localhost");
fs.writeFileSync(`${tmp}/nginx.conf`, `daemon off; master_process off; pid ${tmp}/pid; error_log ${tmp}/error.log warn;
events { worker_connections 2048; }
http { access_log off; ${["client_body", "proxy", "fastcgi", "uwsgi", "scgi"].map((n) => `${n}_temp_path ${tmp}/${n};`).join(" ")}
${moved(fs.readFileSync(`${here}deploy/nginx.conf`, "utf8"))} }`);
// The command of a service, as systemd would run it.
const service = (name, program, changes) => {
  const line = /^ExecStart=(.*)$/m.exec(fs.readFileSync(`${here}deploy/${name}.service`, "utf8"))[1].replaceAll("${CREDENTIALS_DIRECTORY}", `${tmp}/keys`);
  const words = [...line.matchAll(/"([^"]*)"|(\S+)/g)].map((m) => m[1] ?? m[2]).slice(1);
  return spawn(program, words.map((w) => changes[w] ?? w), { stdio: "inherit" });
};
const running = [
  service("red-frog-page", `${https}/out/red-https`, { "18443": "9544", "/web": `${tmp}/web` }),
  service("red-frog", `${here}out/red-frog`, { "19443": "9545" }),
  spawn("nginx", ["-p", tmp, "-c", `${tmp}/nginx.conf`], { stdio: "inherit" }),
];
let died = false;
for (const p of running) p.on("exit", () => { died = true; });

const ca = fs.readFileSync(`${tmp}/keys/ca.pem`);
const open = (from) => new Promise((ok, no) => {
  const s = tls.connect({ host: "127.0.0.1", port: WEB, localAddress: from, servername: "localhost", ca }, () => ok(s));
  s.once("error", no);
});
// The status that the match server answers to a visitor from this address.
const all = [];
const play = async (from, more = "") => {
  const s = await open(from);
  all.push(s);
  s.on("error", () => {});
  s.write(`GET /play HTTP/1.1\r\nHost: localhost:${WEB}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Version: 13\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nOrigin: https://localhost:${WEB}\r\n${more}\r\n`);
  return new Promise((ok) => { s.once("data", (d) => ok(Number(d.toString("latin1").split(" ")[1]))); s.once("close", () => ok(0)); });
};

let browser;
try {
  await sleep(1000);
  const to = await new Promise((ok, no) => http.get(`http://127.0.0.1:${PLAIN}/?room=ABCDEF`, (r) => ok([r.statusCode, r.headers.location])).on("error", no));
  assert.deepEqual(to, [301, "https://localhost/?room=ABCDEF"]);
  console.log("pass http goes to https");

  browser = await chromium.launch();
  const errors = [];
  const enter = async (name, query = "") => {
    const page = await (await browser.newContext({ ignoreHTTPSErrors: true })).newPage();
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
    await page.goto(`https://localhost:${WEB}/${query}`);
    await page.fill("#name", name);
    await page.click(query ? "#join" : "#create");
    await page.waitForSelector("body[data-screen=lobby]", { timeout: 10_000, state: "attached" });
    return page;
  };
  const ann = await enter("Ann");
  const ben = await enter("Ben", `?room=${await ann.textContent("#room")}`);
  await ann.click("#start");
  await ann.waitForSelector("body[data-screen=playing]", { timeout: 10_000, state: "attached" });
  assert.deepEqual(errors, []);
  console.log("pass a match through nginx");
  // The browser refuses to make HTML from text, wherever it comes from.
  const made = await browser.contexts()[0].pages()[0].evaluate(() => { try { document.body.insertAdjacentHTML("beforeend", "<i id=bad></i>"); } catch (e) { return e.name; } return document.getElementById("bad") ? "made" : ""; });
  assert.equal(made, "TypeError");
  console.log("pass the browser makes no HTML from text");

  const got = [];
  for (let i = 0; i < 40; i++) got.push(await play("127.0.1.1", `X-Forwarded-For: 10.0.0.${i}\r\n`));
  assert.deepEqual([got.filter((x) => x === 101).length, got.filter((x) => x === 429).length], [32, 8]);
  assert.equal(await play("127.0.1.2"), 101);
  console.log("pass each visitor has a limit, whatever they say about themselves");

  const create = () => new Promise((ok, no) => {
    const ws = new WebSocket("ws://127.0.0.1:9546");
    ws.binaryType = "arraybuffer";
    ws.onopen = () => ws.send(Uint8Array.of(1, 65));
    ws.onmessage = (e) => { const b = new Uint8Array(e.data); if (b[0] === 17 || b[0] === 19) { all.push({ destroy: () => ws.close() }); ok([...b.slice(0, 2)]); } };
    ws.onerror = () => no(Error("can't connect"));
  });
  const small = spawn(`${here}out/red-frog`, ["--port", "9546", "--rooms", "1"], { stdio: "inherit" });
  running.push(small);
  await sleep(300);
  assert.equal((await create())[0], 17);
  assert.deepEqual(await create(), [19, 5]);
  console.log("pass no more rooms than --rooms");

  if (process.getuid() === 0) {
    const rules = fs.readFileSync(`${here}deploy/limits.nft`, "utf8").replace("{ 80, 443 }", `{ ${PLAIN}, ${WEB} }`).replaceAll("red_frog", "red_frog_test");
    fs.writeFileSync(`${tmp}/limits.nft`, rules);
    execFileSync("nft", ["-f", `${tmp}/limits.nft`]);
    try {
      const silent = await Promise.all(Array.from({ length: 300 }, () => open("127.0.1.3").then((s) => { s.on("error", () => {}); all.push(s); return true; }, () => false)));
      // Arriving all at once, a few more than 64 can slip through.
      const inside = silent.filter((x) => x).length;
      assert.ok(inside >= 64 && inside < 150, `${inside} silent connections`);
      assert.equal(await play("127.0.1.4"), 101);
    } finally { execFileSync("nft", ["delete", "table", "inet", "red_frog_test"]); }
    console.log("pass silent connections have a limit too");
  } else console.log("skip silent connections: it needs root");

  assert.ok(!died);
} catch (e) {
  process.exitCode = 1;
  console.log("FAIL", e.message, fs.existsSync(`${tmp}/error.log`) ? fs.readFileSync(`${tmp}/error.log`, "utf8").slice(-1000) : "");
} finally {
  for (const s of all) s.destroy();
  await browser?.close();
  for (const p of running) p.kill();
  await sleep(300);
  fs.rmSync(tmp, { recursive: true, force: true });
}
process.exit();
