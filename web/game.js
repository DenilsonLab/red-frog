// The page: keys and fingers to moves, and the drawing to the screen. The rules, the prediction
// and every pixel of the pond come from Blood, in hunt.wasm.
import { connect } from "./red-sync.js";

const $ = (id) => document.getElementById(id);
const W = 480, H = 270, STEP = 1000 / 30, STATE = 1000 / 15, SEATS = 8;
const WAITING = 0, PLAYING = 1, RESULTS = 2;
const LEFT = 1, RIGHT = 2, UP = 4, DOWN = 8, THROW = 16;
const LOOKS = 4, FACE = [24, 20];

const { instance } = await WebAssembly.instantiateStreaming(fetch("hunt.wasm"), {});
const w = instance.exports;
w.__wasm_call_ctors?.();
const room = (bytes) => {
  const at = w.blood_alloc(bytes, 16) >>> 0;
  if (!at) throw Error("out of memory");
  return at;
};
const client = room(w.hunt_size()), quiet = room(w.hunt_pond_size());
const px = room(W * H * 4), back = room(W * H * 4), inbox = room(4096);
w.hunt_reset(client);
const face = room(FACE[0] * FACE[1] * 4);
const random = () => (Math.random() * 2 ** 31) | 0;
w.hunt_quiet(quiet, random(), random() % LOOKS);

// A new view each time: the memory can move when it grows.
const put = (canvas, at, width, height) => canvas.getContext("2d")
  .putImageData(new ImageData(new Uint8ClampedArray(w.memory.buffer, at, width * height * 4), width, height), 0, 0);

// --- Colors ---

const PARTS = ["water", "leaf", "wood", "grass", "frog", "belly", "gold", "foam", "ink"];
const color = (look, which) => {
  const c = w.hunt_color(look, which);
  return `#${[c & 255, c >> 8 & 255, c >> 16 & 255].map((x) => x.toString(16).padStart(2, "0")).join("")}`;
};
let painted = "", look = -1;
// Draws the pond when it is another one, and dresses the page like it.
function dress() {
  const now = `${w.hunt_seed(client)} ${w.hunt_look(client)}`;
  if (now === painted) return;
  painted = now;
  w.hunt_paint(back, W * H, client);
  if (look === w.hunt_look(client)) return;
  look = w.hunt_look(client);
  PARTS.forEach((part, i) => document.documentElement.style.setProperty(`--${part}`, color(look, SEATS + i)));
  document.querySelector("meta[name=theme-color]").content = color(look, SEATS);
}

// --- Screens ---

let inRoom = false, stateAt = 0;
const show = (screen) => { if (document.body.dataset.screen !== screen) document.body.dataset.screen = screen; };
const say = (id, words) => { if ($(id).textContent !== words) $(id).textContent = words; };

const PROBLEMS = {
  "no-room": "There is no room with that code.",
  full: "That room is full. It holds 8.",
  "bad-name": "Enter a name of 1 to 12 letters.",
  expired: "Your seat is gone. Join again.",
  busy: "The server is full. Try again in a while.",
  "too-many": "Too many tries, or too many rooms. Wait a minute.",
  idle: "You didn’t play for 5 minutes, so your seat is free.",
  lost: "The connection to the room was lost.",
  taken: "You are playing in another window.",
  offline: "Can’t reach the match server.",
};

const toMenu = (problem) => {
  inRoom = false;
  w.hunt_reset(client);
  w.hunt_quiet(quiet, random(), random() % LOOKS);
  say("notice", "");
  say("problem", problem ? PROBLEMS[problem] : "");
  for (const id of ["create", "join"]) $(id).disabled = false;
  show("menu");
};

const url = new URL(document.querySelector("meta[name=red-sync]").content || `//${location.hostname}:9443`, location.href);
url.protocol = url.protocol.replace("http", "ws");

const net = connect(url.href, {
  onWelcome({ code }) {
    // The numbers of the moves start again with each connection.
    w.hunt_reset(client);
    inRoom = true;
    stateAt = performance.now();
    say("room", code);
    say("problem", "");
    history.replaceState(null, "", `?room=${code}`);
    release();
    $("pond").focus();
  },
  onState(bytes) {
    if (bytes.length > 4096) return;
    new Uint8Array(w.memory.buffer, inbox, bytes.length).set(bytes);
    w.hunt_state(client, inbox, bytes.length);
    stateAt = performance.now();
    refresh();
  },
  onStatus(status) {
    if (status === "online") say("notice", "");
    if (status === "reconnecting") say("notice", "Connection lost. Reconnecting…");
    if (status === "lost") toMenu(inRoom ? "lost" : "offline");
    if (status === "taken" || status === "idle") toMenu(status);
  },
  onRefused: toMenu,
});

const nameOf = (i) => new TextDecoder().decode(new Uint8Array(w.memory.buffer, inbox, w.hunt_name(client, i, inbox, 64)));
const players = () => [...Array(SEATS).keys()].filter((i) => w.hunt_seat(client, i))
  .map((i) => ({ i, name: nameOf(i), score: w.hunt_score(client, i), you: i === w.hunt_you(client), away: w.hunt_seat(client, i) === 2 }));

// --- The sign ---

const calm = matchMedia("(prefers-reduced-motion: reduce)");
const make = ({ i, name, you }) => {
  const li = document.createElement("li"), head = document.createElement("canvas"), who = document.createElement("span");
  li.dataset.seat = i;
  li.style.setProperty("--seat", color(look, i));
  li.classList.toggle("you", you);
  [head.width, head.height] = FACE;
  w.hunt_face(face, FACE[0] * FACE[1], look, i);
  put(head, face, ...FACE);
  who.textContent = name;
  li.append(head, who, document.createElement("b"));
  return li;
};

// Keeps the row of each player, and slides it to its new place.
function table(list, all, points) {
  const old = new Map([...list.children].map((li) => [li.dataset.seat, { li, top: li.offsetTop }]));
  const rows = all.map((p) => {
    const had = old.get(String(p.i));
    const same = had && had.li.dataset.look === String(look) && had.li.children[1].textContent === p.name;
    const li = same ? had.li : make(p);
    li.dataset.look = look;
    li.classList.toggle("away", p.away);
    li.classList.toggle("first", points && p.score > 0 && p.score === all[0].score);
    const b = li.lastElementChild, before = b.textContent, now = points ? String(p.score) : "";
    if (before !== now) {
      b.textContent = now;
      if (Number(now) > Number(before) && !calm.matches) b.animate([{ transform: "scale(1.9)" }, { transform: "none" }], { duration: 380, easing: "cubic-bezier(.2, 1.6, .4, 1)" });
    }
    return li;
  });
  if (rows.length !== list.children.length || rows.some((li, k) => li !== list.children[k])) list.replaceChildren(...rows);
  if (calm.matches) return;
  for (const li of rows) {
    const had = old.get(li.dataset.seat);
    if (had?.li === li && had.top !== li.offsetTop) li.animate([{ transform: `translateY(${had.top - li.offsetTop}px)` }, { transform: "none" }], { duration: 320, easing: "cubic-bezier(.3, 1.2, .4, 1)" });
  }
}

// The page only changes when something in it does.
let shown = "";
function refresh() {
  dress();
  const phase = w.hunt_phase(client), all = players();
  const seconds = phase === PLAYING ? Math.ceil(w.hunt_left(client) / 30) : 0;
  say("clock", phase === PLAYING ? `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}` : "");
  $("clock").classList.toggle("soon", phase === PLAYING && seconds <= 10);

  const now = JSON.stringify([phase, look, all]);
  if (now !== shown) {
    shown = now;
    const order = phase === WAITING ? all : all.toSorted((a, b) => b.score - a.score || a.i - b.i);
    // The table is there while the match is. Then there is only who won.
    if (phase === RESULTS) $("scores").replaceChildren(); else table($("scores"), order, phase === PLAYING);
    $("start").disabled = all.length < 2;
    say("wait", all.length < 2 ? "Waiting for one more player. Share the code." : `${all.length} players. Ready to start.`);
    if (phase === RESULTS) {
      const best = order.filter((p) => p.score === order[0].score);
      say("winner", best.length > 1 ? "It’s a tie!" : best[0].you ? "You win!" : `${best[0].name} wins`);
      table($("ranking"), order, true);
      $("again").disabled = all.length < 2;
    } else $("ranking").replaceChildren();
  }
  const before = document.body.dataset.screen;
  show(["lobby", "playing", "results"][phase]);
  if (phase === RESULTS && before !== "results") $("results").focus();
  if (phase === PLAYING && before !== "playing") $("pond").focus();
}

// --- Menu ---

const wanted = new URLSearchParams(location.search).get("room");
if (wanted) $("code").value = wanted.slice(0, 6).toUpperCase();
try { $("name").value = localStorage.getItem("name") ?? ""; } catch { /* private window */ }

$("play").addEventListener("submit", (e) => {
  e.preventDefault();
  const name = $("name").value.trim(), code = $("code").value.trim().toUpperCase();
  // Enter in the code box means "join".
  const joining = e.submitter === $("join") || (document.activeElement === $("code") && code !== "");
  if (!name) { say("problem", PROBLEMS["bad-name"]); return $("name").focus(); }
  if (joining && !/^[A-Z]{6}$/.test(code)) { say("problem", "The code has 6 letters."); return $("code").focus(); }
  try { localStorage.setItem("name", name); } catch { /* private window */ }
  say("problem", "");
  for (const id of ["create", "join"]) $(id).disabled = true;
  if (joining) net.join(code, name); else net.create(name);
});

const start = () => net.send(Uint8Array.of(2));
$("start").addEventListener("click", start);
$("again").addEventListener("click", start);
$("exit").addEventListener("click", () => { net.leave(); history.replaceState(null, "", location.pathname); $("code").value = ""; toMenu(); $("create").focus(); });
$("share").addEventListener("click", async () => {
  const link = location.href;
  try {
    if (navigator.share && matchMedia("(pointer: coarse)").matches) return await navigator.share({ title: "Red Frog Hunt", url: link });
    await navigator.clipboard.writeText(link);
    say("share", "Link copied");
  } catch (e) {
    if (e.name === "AbortError") return;
    say("share", "Copy the code");
  }
  setTimeout(() => say("share", "Copy link"), 2000);
});

// --- Keys and fingers ---

const KEYS = { ArrowLeft: LEFT, KeyA: LEFT, ArrowRight: RIGHT, KeyD: RIGHT, ArrowUp: UP, KeyW: UP, ArrowDown: DOWN, KeyS: DOWN, Space: THROW };
// `tapped` keeps a press that starts and ends between two steps.
let held = 0, tapped = 0, stick = 0, thumb = false;
function release() { held = tapped = stick = 0; thumb = false; $("stick").firstElementChild.style.translate = ""; }

addEventListener("keydown", (e) => {
  const bit = KEYS[e.code];
  if (!bit || !inRoom || e.ctrlKey || e.metaKey || e.altKey) return;
  // On a button, space presses it.
  if (e.target.closest("input") || (e.code === "Space" && e.target.closest("button"))) return;
  e.preventDefault();
  held |= bit;
  if (!e.repeat) tapped |= bit;
});
addEventListener("keyup", (e) => { held &= ~(KEYS[e.code] ?? 0); });
addEventListener("blur", release);
document.addEventListener("visibilitychange", () => { if (document.hidden) release(); });

const aim = (e) => {
  const r = $("stick").getBoundingClientRect();
  const x = e.clientX - r.left - r.width / 2, y = e.clientY - r.top - r.height / 2, far = Math.hypot(x, y);
  const k = far > 50 ? 50 / far : 1;
  $("stick").firstElementChild.style.translate = `${x * k}px ${y * k}px`;
  if (far < 14) return (stick = 0);
  stick = [RIGHT, RIGHT | DOWN, DOWN, DOWN | LEFT, LEFT, LEFT | UP, UP, UP | RIGHT][(Math.round(Math.atan2(y, x) / (Math.PI / 4)) + 8) % 8];
};
$("stick").addEventListener("pointerdown", (e) => { e.preventDefault(); $("stick").setPointerCapture(e.pointerId); aim(e); });
$("stick").addEventListener("pointermove", (e) => { if ($("stick").hasPointerCapture(e.pointerId)) aim(e); });
for (const end of ["pointerup", "pointercancel"]) {
  $("stick").addEventListener(end, () => { stick = 0; $("stick").firstElementChild.style.translate = ""; });
  $("throw").addEventListener(end, () => { thumb = false; });
}
$("throw").addEventListener("pointerdown", (e) => { e.preventDefault(); $("throw").setPointerCapture(e.pointerId); thumb = true; tapped |= THROW; });
addEventListener("contextmenu", (e) => { if (e.target.closest("#controls, #pond")) e.preventDefault(); });

// --- Each frame ---

$("pond").getContext("2d", { alpha: false });
let last = performance.now(), late = 0, ready = -1;

const step = () => {
  if (!inRoom) { w.hunt_quiet_step(quiet, client); stateAt = last; return; }
  const buttons = held | stick | tapped | (thumb ? THROW : 0);
  tapped = 0;
  const n = w.hunt_move(client, buttons);
  net.send(Uint8Array.of(1, n & 255, n >> 8, buttons));
  const cool = w.hunt_cool(client);
  if (cool !== ready) { ready = cool; $("throw").style.setProperty("--ready", `${100 - (cool * 100) / 30}%`); }
};

const frame = (now) => {
  try { draw(now); } catch (e) {
    // The memory may be half written: only a new page is sure to be right. The seat waits for it.
    console.error(e);
    return say("notice", "Something broke here. Reload the page to come back.");
  }
  requestAnimationFrame(frame);
};

const draw = (now) => {
  const ms = Math.max(now - last, 0);
  last = now;
  late = Math.min(late + ms, 5 * STEP);
  while (late >= STEP) { late -= STEP; step(); }
  // Reading below, there is no pond to draw.
  if (!inRoom && scrollY > innerHeight) return;
  dress();
  const every = inRoom ? STATE : STEP;
  w.hunt_draw(client, px, W * H, back, W * H, Math.min(256, Math.max(0, ((now - stateAt) / every) * 256)), (late / STEP) * 256, ms);
  put($("pond"), px, W, H);
};

// --- How it was made ---

// Four maps made here, one of each look.
let canvas = 0;
function roll() {
  canvas ||= room(W * H * 4);
  [...$("maps").children].forEach((li, k) => {
    w.hunt_preview(canvas, W * H, random(), k);
    put(li.firstElementChild, canvas, W, H);
  });
}
$("maps").append(...Array.from({ length: LOOKS }, () => {
  const li = document.createElement("li"), c = document.createElement("canvas");
  [c.width, c.height] = [W, H];
  c.setAttribute("role", "img");
  c.setAttribute("aria-label", "A pond made from a random number");
  li.append(c);
  return li;
}));
$("roll").addEventListener("click", roll);
new IntersectionObserver((seen, watch) => { if (seen.some((x) => x.isIntersecting)) { watch.disconnect(); roll(); } }, { rootMargin: "300px" }).observe($("maps"));

show("menu");
requestAnimationFrame(frame);
