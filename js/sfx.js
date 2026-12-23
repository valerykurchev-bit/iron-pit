// Synthesized sounds (Web Audio). Audio starts after the first click.
let ac = null, out = null;
export function unlock() {
  if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
  try {
    ac = new AudioContext(); out = ac.createGain(); out.gain.value = 0.4; out.connect(ac.destination);
    // a short echo, so shots sound like they are in a big metal room
    const n = ac.sampleRate * 1.4, ir = ac.createBuffer(2, n, ac.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3; }
    const verb = ac.createConvolver(), wet = ac.createGain(); verb.buffer = ir; wet.gain.value = 0.22; out.connect(verb).connect(wet).connect(ac.destination);
    // a low factory hum in the background
    const hum = ac.createOscillator(), hum2 = ac.createOscillator(), hg = ac.createGain(); hum.frequency.value = 55; hum2.frequency.value = 82.5; hum.type = hum2.type = 'sine'; hg.gain.value = 0.025;
    hum.connect(hg); hum2.connect(hg); hg.connect(out); hum.start(); hum2.start();
  } catch (e) { ac = null; }
}
export function setVolume(v) { if (out) out.gain.value = v; }

function tone(f, dur, type = 'square', vol = 0.3, slide = 0, when = 0, pan = 0) {
  if (!ac) return;
  const t = ac.currentTime + when, o = ac.createOscillator(), g = ac.createGain(), p = ac.createStereoPanner();
  o.type = type; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, f + slide), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); p.pan.value = pan;
  o.connect(g).connect(p).connect(out); o.start(t); o.stop(t + dur + 0.05);
}
function noise(dur, vol = 0.3, lp = 4000, when = 0, pan = 0) {
  if (!ac) return;
  const n = Math.floor(ac.sampleRate * dur), b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2;
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), p = ac.createStereoPanner();
  f.type = 'lowpass'; f.frequency.value = lp; g.gain.value = vol; p.pan.value = pan; s.buffer = b;
  s.connect(f).connect(g).connect(p).connect(out); s.start(ac.currentTime + when);
}
// vol/pan from distance for sounds made by others
export function at(dist, pan) { return { v: Math.max(0.05, 1 - dist / 45), pan: Math.max(-1, Math.min(1, pan)) }; }

export const sfx = {
  pistol(k = 1, pan = 0) { tone(880, 0.12, 'square', 0.18 * k, -600, 0, pan); tone(1760, 0.06, 'sawtooth', 0.06 * k, -1200, 0, pan); },
  scatter(k = 1, pan = 0) { noise(0.35, 0.6 * k, 2200, 0, pan); tone(90, 0.25, 'square', 0.25 * k, -50, 0, pan); },
  rocket(k = 1, pan = 0) { noise(0.5, 0.25 * k, 900, 0, pan); tone(160, 0.4, 'sawtooth', 0.15 * k, -100, 0, pan); },
  rail(k = 1, pan = 0) { tone(2400, 0.5, 'sawtooth', 0.12 * k, -2200, 0, pan); tone(300, 0.6, 'sine', 0.3 * k, 400, 0, pan); noise(0.2, 0.2 * k, 8000, 0, pan); },
  boom(k = 1, pan = 0) { noise(0.9, 0.9 * k, 700, 0, pan); tone(60, 0.7, 'sine', 0.6 * k, -30, 0, pan); },
  hit() { tone(1400, 0.05, 'square', 0.12); },
  kill() { tone(660, 0.1, 'square', 0.2); tone(990, 0.18, 'square', 0.2, 0, 0.09); },
  hurt() { tone(220, 0.18, 'sawtooth', 0.25, -120); noise(0.1, 0.2, 1500); },
  die() { tone(300, 0.8, 'sawtooth', 0.3, -260); noise(0.6, 0.3, 900); },
  jump() { tone(300, 0.08, 'triangle', 0.08, 120); },
  land() { noise(0.06, 0.12, 500); },
  pad() { tone(200, 0.4, 'sine', 0.35, 900); tone(400, 0.3, 'triangle', 0.15, 700); },
  pickup() { tone(780, 0.08, 'square', 0.15); tone(1170, 0.12, 'square', 0.15, 0, 0.07); },
  weapon() { tone(500, 0.06, 'square', 0.15); tone(250, 0.1, 'square', 0.15, 0, 0.05); },
  empty() { tone(150, 0.05, 'square', 0.12); },
  lava() { noise(0.3, 0.25, 1200); },
  twin(k = 1, pan = 0) { noise(0.5, 0.85 * k, 1800, 0, pan); tone(70, 0.35, 'square', 0.3 * k, -40, 0, pan); noise(0.15, 0.3 * k, 5000, 0.01, pan); },
  chain(k = 1, pan = 0) { noise(0.08, 0.35 * k, 3000, 0, pan); tone(180, 0.05, 'square', 0.12 * k, -80, 0, pan); },
  rotary(k = 1, pan = 0) { noise(0.06, 0.32 * k, 2600, 0, pan); tone(140, 0.04, 'square', 0.1 * k, -60, 0, pan); },
  spin(k = 1) { tone(120, 0.15, 'sawtooth', 0.04 * k, 60); },
  grenade(k = 1, pan = 0) { tone(120, 0.15, 'square', 0.3 * k, -60, 0, pan); noise(0.12, 0.25 * k, 900, 0, pan); },
  bounce(k = 1, pan = 0) { tone(400, 0.06, 'triangle', 0.15 * k, -200, 0, pan); },
  storm(k = 1, pan = 0) { tone(1200, 0.09, 'sawtooth', 0.09 * k, -500, 0, pan); tone(600, 0.06, 'square', 0.07 * k, 300, 0, pan); },
  charge(k = 1, pan = 0) { tone(110, 1, 'sawtooth', 0.15 * k, 600, 0, pan); tone(220, 1, 'square', 0.06 * k, 1200, 0, pan); },
  nova(k = 1, pan = 0) { noise(1.6, 1 * k, 500, 0, pan); tone(40, 1.4, 'sine', 0.8 * k, -15, 0, pan); tone(900, 0.8, 'sawtooth', 0.15 * k, -800, 0, pan); },
  zap(k = 1, pan = 0) { tone(1600, 0.12, 'sawtooth', 0.08 * k, -1200, 0, pan); },
  overdrive() { tone(110, 1.2, 'sawtooth', 0.25, 330); tone(220, 1.2, 'square', 0.12, 660, 0.1); },
  odHit() { tone(70, 0.2, 'square', 0.2, -20); },
  step(k = 1) { noise(0.05, 0.07 * k, 400 + Math.random() * 300); },
  shell() { tone(2200 + Math.random() * 800, 0.04, 'triangle', 0.03, 0, 0.25); },
  splash() { noise(0.4, 0.25, 2500); },
  // a lamp popping: a bright tick, then falling glass
  glass(k = 1, pan = 0) { tone(2400, 0.05, 'square', 0.12 * k, 800, 0, pan); noise(0.06, 0.3 * k, 9000, 0, pan); for (let i = 0; i < 6; i++) tone(3000 + Math.random() * 3000, 0.04, 'sine', 0.06 * k, 0, 0.05 + i * 0.04 + Math.random() * 0.04, pan); tone(120, 0.2, 'sawtooth', 0.05 * k, -60, 0.02, pan); },
  // a gas tank going up: a hiss, then a deep blast
  tank(k = 1, pan = 0) { noise(0.15, 0.25 * k, 6000, 0, pan); noise(1.4, 0.9 * k, 500, 0.1, pan); tone(42, 1.0, 'sine', 0.6 * k, -22, 0.1, pan); tone(90, 0.4, 'sawtooth', 0.2 * k, -60, 0.1, pan); },
  // fire crackle, played in short bursts
  crackle(k = 1, pan = 0) { for (let i = 0; i < 3; i++) noise(0.02, 0.1 * k, 3500, Math.random() * 0.2, pan); noise(0.3, 0.04 * k, 400, 0, pan); },
  crumble(k = 1, pan = 0) { noise(0.8, 0.55 * k, 650, 0, pan); tone(55, 0.5, 'sine', 0.35 * k, -20, 0, pan); for (let i = 0; i < 4; i++) noise(0.05, 0.18 * k, 2500, 0.08 + i * 0.07 + Math.random() * 0.05, pan); },
};
