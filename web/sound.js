// Every sound of the game, made here from waves: there is no file to download.
// A browser only lets a page sound after somebody touches it, so `wake` goes in those events.

let audio = null, out = null, hiss = null, muted = false;
try { muted = localStorage.getItem("muted") === "yes"; } catch { /* private window */ }

export const quiet = () => muted;

export function mute(yes) {
  muted = yes;
  try { localStorage.setItem("muted", yes ? "yes" : "no"); } catch { /* private window */ }
  if (out) out.gain.value = yes ? 0 : 1;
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
      hiss = audio.createBuffer(1, audio.sampleRate / 2, audio.sampleRate);
      const data = hiss.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    if (audio.state !== "running") audio.resume().catch(() => {});
  } catch { audio = null; /* no sound here, and the game goes on */ }
}

// Louder at once, and then it fades away.
function fade(volume, at, time) {
  const g = audio.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(volume, at + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, at + time);
  g.connect(out);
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
  press: () => note(420, 300, 0.05, 0.12, { type: "square" }),
  throw: () => air(700, 2600, 0.16, 0.5),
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
  tick: () => note(880, 880, 0.06, 0.14, { type: "square" }),
  go: () => tune([392, 523, 659, 1047], 0.08, 0.3, 0.26),
  end: () => tune([784, 659, 523], 0.13, 0.35, 0.24),
  win: () => tune([523, 659, 784, 1047, 784, 1047], 0.11, 0.3, 0.28),
  croak: () => { for (const wait of [0, 0.13]) note(150, 95, 0.11, 0.3, { type: "sawtooth", wait }); },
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
