// Every sound of the game, made here from waves: there is no file to download.
// A browser only lets a page sound after somebody touches it, so `wake` goes in those events.

let audio = null, out = null, band = null, hiss = null, muted = false;
try { muted = localStorage.getItem("muted") === "yes"; } catch { /* private window */ }

export const quiet = () => muted;

export function mute(yes) {
  muted = yes;
  try { localStorage.setItem("muted", yes ? "yes" : "no"); } catch { /* private window */ }
  if (out) out.gain.value = yes ? 0 : 1;
  follow();
}

export function wake() {
  try {
    if (!audio) {
      audio = new AudioContext();
      // Many sounds at once don't get louder than one.
      const limit = audio.createDynamicsCompressor();
      out = audio.createGain();
      out.gain.value = muted ? 0 : 1;
      out.connect(limit).connect(audio.destination);
      // The music stays behind: without its high part, and softer.
      const soft = audio.createBiquadFilter();
      soft.type = "lowpass";
      soft.frequency.value = 1600;
      band = audio.createGain();
      band.gain.value = 0.5;
      band.connect(soft).connect(out);
      hiss = audio.createBuffer(1, audio.sampleRate / 2, audio.sampleRate);
      const data = hiss.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    if (audio.state !== "running") audio.resume().catch(() => {});
    follow();
  } catch { audio = null; /* no sound here, and the game goes on */ }
}

// Louder at once, and then it fades away.
function fade(volume, at, time, { to = out, rise = 0.008 } = {}) {
  const g = audio.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(volume, at + rise);
  g.gain.exponentialRampToValueAtTime(0.0001, at + time);
  g.connect(to);
  return g;
}

// A note that goes from one pitch to another, in hertz and seconds.
function note(from, to, time, volume, { type = "triangle", wait = 0 } = {}) {
  const at = audio.currentTime + wait, o = audio.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(from, at);
  o.frequency.exponentialRampToValueAtTime(to, at + time);
  o.connect(fade(volume, at, time));
  o.start(at);
  o.stop(at + time + 0.02);
}

// Air or water: noise around a pitch that moves.
function air(from, to, time, volume, wait = 0) {
  const at = audio.currentTime + wait, s = audio.createBufferSource(), f = audio.createBiquadFilter();
  s.buffer = hiss;
  f.type = "bandpass";
  f.Q.value = 1.2;
  f.frequency.setValueAtTime(from, at);
  f.frequency.exponentialRampToValueAtTime(to, at + time);
  s.connect(f).connect(fade(volume, at, time));
  s.start(at, Math.random() * 0.1);
  s.stop(at + time + 0.02);
}

const tune = (notes, gap, time, volume, type) => notes.forEach((n, i) => note(n, n, time, volume, { type, wait: i * gap }));

const SOUNDS = {
  press: () => note(440, 330, 0.07, 0.16, { type: "sine" }),
  throw: () => air(500, 1700, 0.18, 0.4),
  dash: () => { air(350, 2200, 0.24, 0.32); note(196, 392, 0.16, 0.14, { type: "sine" }); },
  rested: () => note(587, 784, 0.07, 0.05, { type: "sine" }),
  land: () => { note(240, 90, 0.1, 0.22); air(900, 350, 0.1, 0.2); },
  // Never twice the same, because it is the one that is heard most.
  catch: () => { const up = 0.94 + Math.random() * 0.12; tune([523 * up, 784 * up], 0.07, 0.16, 0.3); },
  gold: () => tune([659, 784, 988, 1319], 0.06, 0.22, 0.28),
  other: () => note(392, 494, 0.1, 0.07),
  plop: () => air(1100, 380, 0.11, 0.09),
  whirl: () => { note(220, 880, 0.35, 0.16, { type: "sine" }); air(300, 1800, 0.35, 0.2); },
  ready: () => note(1175, 1175, 0.045, 0.05, { type: "sine" }),
  come: () => tune([440, 587], 0.09, 0.16, 0.2),
  // For who waits in another tab.
  call: () => tune([440, 587, 880, 587, 880], 0.14, 0.3, 0.32),
  gone: () => tune([440, 330], 0.09, 0.16, 0.14),
  tick: () => note(784, 784, 0.09, 0.2),
  go: () => tune([392, 523, 659, 1047], 0.08, 0.3, 0.26),
  end: () => tune([784, 659, 523], 0.13, 0.35, 0.24),
  win: () => tune([523, 659, 784, 1047, 784, 1047], 0.11, 0.3, 0.28),
  croak: () => { for (const wait of [0, 0.13]) note(190, 110, 0.12, 0.4, { wait }); },
};

// The same sound can't come back before this many milliseconds.
const GAP = { plop: 90, other: 80 };
const last = {};

export function play(name) {
  if (muted || audio?.state !== "running") return;
  const now = performance.now();
  if (now - (last[name] ?? -1000) < (GAP[name] ?? 30)) return;
  last[name] = now;
  SOUNDS[name]();
}

// --- Music ---

// Four bars that go round, in C like the other sounds, so that a catch is always in tune. Each bar has
// a bass, a chord, and the notes that the drops choose from. In hertz.
const BARS = [
  { bass: 131, chord: [262, 330, 392], drops: [523, 659, 784, 659] },
  { bass: 110, chord: [262, 330, 440], drops: [523, 659, 880, 659] },
  { bass: 87, chord: [262, 349, 440], drops: [523, 698, 880, 698] },
  { bass: 98, chord: [247, 294, 392], drops: [587, 784, 587, 494] },
];
// Eighth notes. A match has more rhythm than the wait.
const BEAT = { calm: 0.36, match: 0.3 };
// How often a drop falls in each of the eight of a bar.
const FALLS = [0.95, 0.1, 0.5, 0.75, 0.3, 0.1, 0.8, 0.3];

let scene = "calm", timer = 0, next = 0, beat = 0;

export function music(name) { scene = name; }

// It only plays while somebody can hear it, and looks at the page.
function follow() {
  const on = !muted && !document.hidden && audio?.state !== "closed" && !!audio;
  if (on === !!timer) return;
  clearInterval(timer);
  timer = on ? setInterval(compose, 100) : 0;
}
document.addEventListener("visibilitychange", follow);

function tone(pitch, at, time, volume, { type = "sine", rise } = {}) {
  const o = audio.createOscillator();
  o.type = type;
  o.frequency.value = pitch;
  o.connect(fade(volume, at, time, { to: band, rise }));
  o.start(at);
  o.stop(at + time + 0.02);
}

// Writes the next moments, a little ahead, so that a slow frame doesn't break the rhythm.
function compose() {
  if (audio.state !== "running") return;
  // After a pause it goes on from now, and not with all that was missed.
  if (next < audio.currentTime) next = audio.currentTime + 0.05;
  while (next < audio.currentTime + 0.4) {
    const step = beat % 8, bar = BARS[(beat >> 3) % BARS.length], long = BEAT[scene];
    if (step === 0) for (const p of bar.chord) tone(p, next, long * 8.5, 0.028, { rise: long * 2 });
    if (step === 0 || step === 3 || (scene === "match" && step === 6)) tone(bar.bass, next, long * 2, step ? 0.1 : 0.16, { type: "triangle", rise: 0.02 });
    if (Math.random() < FALLS[step]) tone(bar.drops[Math.floor(Math.random() * 4)], next, 0.5, step % 4 ? 0.05 : 0.07, { rise: 0.012 });
    // A brush of water on the weak beats.
    if (scene === "match" && step % 4 === 2) {
      const s = audio.createBufferSource();
      s.buffer = hiss;
      s.connect(fade(0.035, next, 0.12, { to: band, rise: 0.03 }));
      s.start(next);
      s.stop(next + 0.14);
    }
    next += long;
    beat++;
  }
}
