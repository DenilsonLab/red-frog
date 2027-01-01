// The page: keys and fingers to moves, and the drawing to the screen. The rules, the prediction
// and every pixel of the pond come from Blood, in hunt.wasm.
import { connect } from "./red-sync.js";
import { music, mute, play, quiet as muted, wake } from "./sound.js";

const $ = (id) => document.getElementById(id);
const W = 480, H = 270, STEP = 1000 / 30, STATE = 1000 / 15, SEATS = 8;
const WAITING = 0, PLAYING = 1, RESULTS = 2;
const LEFT = 1, RIGHT = 2, UP = 4, DOWN = 8, THROW = 16, DASH = 32;
// Steps from the end of a match to the next one, in a room for anybody: `NEXT` in pond.blood.
const NEXT = 12 * 30;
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

const calm = matchMedia("(prefers-reduced-motion: reduce)");
let inRoom = false, stateAt = 0;
// --- Sound ---

for (const when of ["pointerup", "keydown", "click"]) addEventListener(when, wake);
function hush(yes) {
  mute(yes);
  $("sound").setAttribute("aria-pressed", yes);
  $("sound").title = yes ? "Sound on (M)" : "Mute (M)";
}
hush(muted());
$("sound").addEventListener("click", () => { hush(!muted()); play("press"); });
addEventListener("keydown", (e) => {
  if (e.code === "KeyM" && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && !e.target.closest("input")) hush(!muted());
});
addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  if (b.id !== "sound") play("press");
  // The space bar is for the net, and not for the last button that the mouse touched.
  if (inRoom && e.detail > 0 && document.body.dataset.screen !== "results") $("pond").focus();
});
$("frog").addEventListener("pointerdown", () => {
  wake();
  play("croak");
  if (!calm.matches) $("frog").animate([{ translate: "-50% 0" }, { translate: "-50% -34px", offset: .4 }, { translate: "-50% 0" }], { duration: 420, easing: "ease-out" });
});

// What `hunt_heard` says, in the order of its bits.
const NEWS = ["throw", "land", "catch", "gold", "other", "plop", "whirl", "ready", "dash", "rested"];
function listen() {
  const news = w.hunt_heard(client);
  if (!inRoom || !news) return;
  NEWS.forEach((name, i) => { if (news >> i & 1) play(name); });
  const gold = news & 8;
  if (news & 256) navigator.vibrate?.(15);
  if (news & 512 && !calm.matches) $("dash").animate([{ transform: "scale(1.1)" }, { transform: "none" }], { duration: 180, easing: "ease-out" });
  if (news & 4 || gold) navigator.vibrate?.(gold ? [20, 40, 30] : 25);
  if (gold && !calm.matches) $("pond").animate([{ translate: "0 0" }, { translate: "3px -2px" }, { translate: "-2px 2px" }, { translate: "0 0" }], { duration: 160 });
  if (news & 128 && !calm.matches) $("throw").animate([{ transform: "scale(1.1)" }, { transform: "none" }], { duration: 180, easing: "ease-out" });
}

const show = (screen) => {
  if (document.body.dataset.screen === screen) return;
  document.body.dataset.screen = screen;
  music(screen === "playing" ? "match" : "calm");
};
const say = (id, words) => { if ($(id).textContent !== words) $(id).textContent = words; };

const PROBLEMS = {
  "no-room": "There is no room with that code.",
  full: "That room is full. It holds 8.",
  "bad-name": "Enter a name of 1 to 12 letters.",
  "not-allowed": "Choose another name. That one has a word we don’t allow.",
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
  for (const id of ENTER) $(id).disabled = false;
  if (!problem || problem === "no-room") history.replaceState(null, "", location.pathname);
  invite(new URLSearchParams(location.search).get("room"));
  show("menu");
};

// Who comes with a link wants to join: that is the first button, and the others come later.
const ENTER = ["quick", "create", "join"];
function invite(link) {
  const code = (link ?? "").slice(0, 6).toUpperCase(), yes = /^[A-Z]{6}$/.test(code);
  if (yes) $("code").value = code;
  $("menu").classList.toggle("invited", yes);
  $("join").classList.toggle("main", yes);
  $("quick").classList.toggle("main", !yes);
  say("join", yes ? `Join room ${code}` : "Join");
  if (yes) { $("play").insertBefore($("join"), $("quick")); $("join").after($("create")); }
  else { $("code").after($("join")); $("create").before($("quick")); }
}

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
  .map((i) => ({ i, name: nameOf(i), score: w.hunt_score(client, i), you: i === w.hunt_you(client), host: !w.hunt_open(client) && i === w.hunt_host(client), away: w.hunt_seat(client, i) === 2, bot: w.hunt_seat(client, i) === 3 }));

// --- The sign ---

const make = ({ i, name, you }) => {
  const li = document.createElement("li"), head = document.createElement("canvas"), who = document.createElement("span");
  li.dataset.seat = i;
  li.style.setProperty("--seat", color(look, i));
  li.classList.toggle("you", you);
  // Only who arrives is seen to arrive: the other rows also go out and in of the list when it changes.
  li.classList.add("new");
  li.addEventListener("animationend", () => li.classList.remove("new"));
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
    const b = li.lastElementChild, before = b.textContent, now = points ? String(p.score) : p.host ? "host" : "";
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

// Who won dances over the table. With no points nobody does, and a tie has up to three.
const DANCE = [36, 44], floor = room(DANCE[0] * DANCE[1] * 4);
let danced = -1;
function crown(best) {
  const now = best.map((p) => p.i).join();
  if ($("dancers").dataset.seats === now && $("dancers").childElementCount === best.length) return;
  $("dancers").dataset.seats = now;
  $("dancers").replaceChildren(...best.map(({ i }) => {
    const c = document.createElement("canvas");
    [c.width, c.height] = DANCE;
    c.dataset.seat = i;
    return c;
  }));
  danced = -1;
}
function dance(now) {
  if (document.body.dataset.screen !== "results") return;
  const beat = calm.matches ? 0 : Math.floor(now / 130) % 16;
  if (beat === danced) return;
  danced = beat;
  [...$("dancers").children].forEach((c, k) => {
    w.hunt_dance(floor, DANCE[0] * DANCE[1], look, Number(c.dataset.seat), (beat + k * 4) % 16);
    put(c, floor, ...DANCE);
  });
}

// The sounds of the room: who comes and goes, the last seconds, the start and the end.
let crowd = new Map(), second = 0;
const TITLE = document.title;
// Who waits in another tab sees it in the title of this one.
const call = (words) => { if (document.hidden) document.title = words; };
document.addEventListener("visibilitychange", () => { if (!document.hidden) document.title = TITLE; });
let passing = 0;
function announce(words) {
  // What is said about the connection matters more.
  if ($("notice").textContent && !passing) return;
  clearTimeout(passing);
  say("notice", words);
  passing = setTimeout(() => { passing = 0; if ($("notice").textContent === words) say("notice", ""); }, 2500);
}
function tell(phase, before, seconds, all) {
  const was = { lobby: WAITING, playing: PLAYING, results: RESULTS }[before];
  // Bots come and go without a word.
  const people = new Map(all.filter((p) => !p.bot).map((p) => [`${p.i} ${p.name}`, p]));
  if (was !== undefined) {
    const came = [...people].find(([who]) => !crowd.has(who))?.[1], left = [...crowd].find(([who]) => !people.has(who))?.[1];
    if (came) { play(document.hidden ? "call" : "come"); announce(`${came.name} joined`); call(`${came.name} joined!`); }
    else if (left) { play("gone"); announce(`${left.name} left`); }
    if (phase === PLAYING && was !== PLAYING) { play("go"); call("The match started!"); }
    if (phase === RESULTS && was === PLAYING) play(all.some((p) => p.you && p.score > 0 && all.every((q) => q.score <= p.score)) ? "win" : "end");
    if (seconds !== second && seconds > 0 && seconds <= (phase === PLAYING ? 10 : 3)) play("tick");
  }
  crowd = people;
  second = seconds;
}

// The page only changes when something in it does.
let shown = "";
function refresh() {
  dress();
  const phase = w.hunt_phase(client), all = players();
  const open = w.hunt_open(client), host = all.find((p) => p.host);
  // A room for anybody also counts down to its first match.
  const seconds = phase === RESULTS ? 0 : Math.ceil(w.hunt_left(client) / 30);
  say("clock", seconds ? `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}` : "");
  $("clock").classList.toggle("soon", phase === PLAYING && seconds <= 10);

  const now = JSON.stringify([phase, look, all, open]);
  if (now !== shown) {
    shown = now;
    const order = phase === WAITING ? all : all.toSorted((a, b) => b.score - a.score || a.i - b.i);
    // The table is there while the match is. Then there is only who won.
    if (phase === RESULTS) $("scores").replaceChildren(); else table($("scores"), order, phase === PLAYING);
    $("start").disabled = all.length < 2;
    $("start").hidden = $("again").hidden = open || !host?.you;
    say("wait", open ? (all.length < 2 ? "Looking for another player, or else bots."
      : all.some((p) => p.bot) ? "Bots play until people come." : "The match is about to start.")
      : all.length < 2 ? "Waiting for one more player. Share the link."
      : host?.you ? `${all.length} players. Ready to start.` : `Waiting for ${host?.name} to start.`);
    if (phase === RESULTS) {
      const best = order.filter((p) => p.score === order[0].score);
      say("winner", best.length > 1 ? "It’s a tie!" : best[0].you ? "You win!" : `${best[0].name} wins`);
      table($("ranking"), order, true);
      crown(best[0].score > 0 ? best.slice(0, 3) : []);
      $("again").disabled = all.length < 2;
    } else $("ranking").replaceChildren();
  }
  if (phase === RESULTS) {
    say("next", open ? `Next match in ${Math.max(Math.ceil((NEXT - w.hunt_left(client)) / 30), 0)}` : all.length < 2 ? "Everybody else left." : host?.you ? "" : `Waiting for ${host?.name} to play again.`);
  }
  const before = document.body.dataset.screen;
  tell(phase, before, seconds, all);
  show(["lobby", "playing", "results"][phase]);
  if (phase === RESULTS && before !== "results") $("results").focus();
  if (phase === PLAYING && before !== "playing") $("pond").focus();
}

// --- Menu ---

invite(new URLSearchParams(location.search).get("room"));
try { $("name").value = localStorage.getItem("name") ?? ""; } catch { /* private window */ }

$("play").addEventListener("submit", (e) => {
  e.preventDefault();
  const name = $("name").value.trim(), code = $("code").value.trim().toUpperCase();
  // Enter in the code box means "join".
  const joining = e.submitter === $("join") || (document.activeElement === $("code") && code !== "");
  if (!name) { say("problem", PROBLEMS["bad-name"]); return $("name").focus(); }
  const letters = new TextEncoder().encode(name).slice(0, 256);
  new Uint8Array(w.memory.buffer, inbox, letters.length).set(letters);
  if (!w.hunt_decent(inbox, letters.length)) { say("problem", PROBLEMS["not-allowed"]); return $("name").focus(); }
  if (joining && !/^[A-Z]{6}$/.test(code)) { say("problem", "The code has 6 letters."); return $("code").focus(); }
  try { localStorage.setItem("name", name); } catch { /* private window */ }
  say("problem", "");
  for (const id of ENTER) $(id).disabled = true;
  if (joining) net.join(code, name); else if (e.submitter === $("create")) net.create(name); else net.play(name);
});

const start = () => net.send(Uint8Array.of(2));
$("start").addEventListener("click", start);
$("again").addEventListener("click", start);
let sure = 0;
const calmDown = () => { clearTimeout(sure); sure = 0; say("quit", "Leave"); };
for (const b of document.querySelectorAll(".leave")) b.addEventListener("click", () => {
  // In a match, one touch by mistake would lose the points.
  if (b.id === "quit" && !sure) { say("quit", "Sure?"); sure = setTimeout(calmDown, 3000); return; }
  calmDown();
  net.leave();
  $("code").value = "";
  toMenu();
  $("name").focus({ preventScroll: true });
});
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

const KEYS = { ArrowLeft: LEFT, KeyA: LEFT, ArrowRight: RIGHT, KeyD: RIGHT, ArrowUp: UP, KeyW: UP, ArrowDown: DOWN, KeyS: DOWN, Space: THROW, KeyE: DASH };
// `tapped` keeps a press that starts and ends between two steps.
let held = 0, tapped = 0, stick = 0;
// The fingers: one that walks, one for the net, and one to dash.
let walker = null, thumb = null, dasher = null;
function rest() { walker = null; stick = 0; $("stick").style.translate = $("stick").firstElementChild.style.translate = ""; $("stick").classList.remove("on"); }
function release() { held = tapped = 0; clicking = false; mouse = null; thumb = dasher = null; $("throw").classList.remove("on"); $("dash").classList.remove("on"); rest(); }

// The mouse: where it is over the pond, if it aims. The last one that throws, mouse or space bar,
// says how the net goes.
let mouse = null, clicking = false;
const AHEAD = 128;
function pointed() {
  if (!mouse) return AHEAD;
  const r = $("pond").getBoundingClientRect();
  const x = (mouse.x - r.left) / r.width * W - w.hunt_x(client), y = (mouse.y - r.top) / r.height * H - w.hunt_y(client);
  return Math.hypot(x, y) < 3 ? AHEAD : (Math.round(Math.atan2(y, x) / (Math.PI / 32)) + 64) % 64;
}
const inPond = (e) => inRoom && e.pointerType === "mouse" && document.body.dataset.screen !== "results";
addEventListener("keydown", (e) => {
  const bit = KEYS[e.code];
  if (!bit || !inRoom || e.ctrlKey || e.metaKey || e.altKey) return;
  // On a button, space presses it.
  if (e.target.closest("input") || (e.code === "Space" && e.target.closest("button"))) return;
  e.preventDefault();
  held |= bit;
  if (!e.repeat) tapped |= bit;
  if (bit === THROW) mouse = null;
});
addEventListener("keyup", (e) => { held &= ~(KEYS[e.code] ?? 0); });
addEventListener("blur", release);
document.addEventListener("visibilitychange", () => { if (document.hidden) release(); });

// The stick goes to where the finger touches, and follows it, so nobody has to look for it. The left
// half of the screen walks and the right one throws.
const REACH = 46, STILL = 9;
const aim = (e) => {
  let x = e.clientX - walker.x, y = e.clientY - walker.y;
  const far = Math.hypot(x, y);
  if (far > REACH) {
    const over = 1 - REACH / far;
    walker.x += x * over; walker.y += y * over;
    x -= x * over; y -= y * over;
  }
  $("stick").style.translate = `${walker.x - walker.home.x}px ${walker.y - walker.home.y}px`;
  $("stick").firstElementChild.style.translate = `${x}px ${y}px`;
  stick = far < STILL ? 0 : w.hunt_stick((Math.round(Math.atan2(y, x) / (Math.PI / 32)) + 64) % 64);
};
const stage = $("stage");
stage.addEventListener("pointerdown", (e) => {
  if (!inRoom || e.pointerType === "mouse" || document.body.dataset.screen === "results" || e.target.closest("button, #room")) return;
  e.preventDefault();
  if (e.target.closest("#dash")) {
    if (dasher !== null) return;
    dasher = e.pointerId;
    tapped |= DASH;
    $("dash").classList.add("on");
  } else if (e.target.closest("#throw") || e.clientX > innerWidth / 2) {
    if (thumb !== null) return;
    thumb = e.pointerId;
    tapped |= THROW;
    $("throw").classList.add("on");
    if (w.hunt_cool(client) === 0) navigator.vibrate?.(12);
  } else if (!walker) {
    const r = $("stick").getBoundingClientRect();
    walker = { id: e.pointerId, x: e.clientX, y: e.clientY, home: { x: r.left + r.width / 2, y: r.top + r.height / 2 } };
    $("stick").classList.add("on");
    aim(e);
  } else return;
  stage.setPointerCapture(e.pointerId);
});
stage.addEventListener("pointermove", (e) => { if (walker?.id === e.pointerId) aim(e); });
for (const end of ["pointerup", "pointercancel"]) stage.addEventListener(end, (e) => {
  if (walker?.id === e.pointerId) rest();
  if (thumb === e.pointerId) { thumb = null; $("throw").classList.remove("on"); }
  if (dasher === e.pointerId) { dasher = null; $("dash").classList.remove("on"); }
});
// Anywhere on the screen, because next to an edge the net also goes out of the pond.
stage.addEventListener("pointermove", (e) => { if (inPond(e)) mouse = { x: e.clientX, y: e.clientY }; });
stage.addEventListener("pointerleave", () => { if (!clicking) mouse = null; });
// The left button throws and the right one dashes. While one is down, the other only comes as a move.
let down = 0;
function press(e) {
  if (e.pointerType !== "mouse") return;
  const fresh = e.buttons & ~down;
  down = e.buttons;
  if (!(down & 1)) clicking = false;
  if (!fresh || !inPond(e) || e.target.closest("button, #sign")) return;
  e.preventDefault();
  $("pond").focus();
  stage.setPointerCapture(e.pointerId);
  mouse = { x: e.clientX, y: e.clientY };
  if (fresh & 1) { clicking = true; tapped |= THROW; }
  if (fresh & 2) tapped |= DASH;
}
for (const when of ["pointerdown", "pointermove", "pointerup", "pointercancel"]) stage.addEventListener(when, press);
addEventListener("contextmenu", (e) => { if (e.target.closest("#stage") && inRoom) e.preventDefault(); });

// --- Each frame ---

$("pond").getContext("2d", { alpha: false });
let last = performance.now(), late = 0, ready = -1, rested = -1;

// How far the frogs are between the last two states, from 0 to 256.
const between = (now) => Math.min(256, Math.max(0, ((now - stateAt) / (inRoom ? STATE : STEP)) * 256));

const step = () => {
  if (!inRoom) { w.hunt_quiet_step(quiet, client); stateAt = last; return; }
  const keys = held | tapped | (thumb !== null || clicking ? THROW : 0) | (dasher !== null ? DASH : 0);
  const buttons = stick ? stick | (keys & THROW) : keys & ~DASH;
  // The bit of a dash goes with the aim.
  const dash = keys & DASH ? 64 : 0;
  tapped = 0;
  const target = pointed() | dash;
  const n = w.hunt_move(client, buttons, target);
  net.send(Uint8Array.of(1, n & 255, n >> 8, buttons, w.hunt_seen(client, between(last)), target));
  const cool = w.hunt_cool(client);
  if (cool !== ready) { ready = cool; $("throw").style.setProperty("--ready", `${100 - (cool * 100) / 30}%`); }
  const rush = w.hunt_rush(client);
  if (rush !== rested) { rested = rush; $("dash").style.setProperty("--ready", `${100 - (rush * 100) / 120}%`); }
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
  w.hunt_draw(client, px, W * H, back, W * H, between(now), (late / STEP) * 256, ms);
  put($("pond"), px, W, H);
  listen();
  dance(now);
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
