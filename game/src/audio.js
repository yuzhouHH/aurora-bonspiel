// Aurora Bonspiel — synthesized sound, no audio files. Stone rumble,
// granite clacks, broom swishes and a small crowd that oohs and cheers.

let ctx = null;
let muted = false;
let rumbleGain = null;

function ensure() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  return ctx;
}

export function toggleMute() {
  muted = !muted;
  if (muted) stopRumble();
  return muted;
}

function tone(freq, dur, type = "sine", gain = 0.12, slideTo = null, delay = 0) {
  const ac = ensure();
  if (!ac || muted) return;
  const t = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(ac.destination);
  osc.start(t); osc.stop(t + dur + 0.05);
}

function noise(dur, filterFreq, gain, type = "bandpass", delay = 0) {
  const ac = ensure();
  if (!ac || muted) return;
  const t = ac.currentTime + delay;
  const len = Math.max(1, Math.floor(ac.sampleRate * dur));
  const buffer = ac.createBuffer(1, len, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = type; filter.frequency.value = filterFreq;
  const g = ac.createGain();
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(filter).connect(g).connect(ac.destination);
  src.start(t);
}

export function clack(strength) {
  const s = Math.min(1, strength / 3);
  noise(0.07, 2400, 0.10 + s * 0.22, "highpass");
  tone(190 + s * 120, 0.12, "triangle", 0.08 + s * 0.14, 90);
}

export function release() {
  noise(0.25, 700, 0.06);
}

export function sweepSwish() {
  noise(0.16, 1500, 0.045);
}

export function startRumble() {
  const ac = ensure();
  if (!ac || muted || rumbleGain) return;
  const len = ac.sampleRate * 2;
  const buffer = ac.createBuffer(1, len, ac.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    last = last * 0.96 + (Math.random() * 2 - 1) * 0.04;
    data[i] = last * 3;
  }
  const src = ac.createBufferSource();
  src.buffer = buffer; src.loop = true;
  const filter = ac.createBiquadFilter();
  filter.type = "lowpass"; filter.frequency.value = 320;
  rumbleGain = ac.createGain();
  rumbleGain.gain.value = 0.0;
  src.connect(filter).connect(rumbleGain).connect(ac.destination);
  src.start();
  rumbleGain._src = src;
}

export function setRumble(level) {
  if (!ctx || !rumbleGain) return;
  rumbleGain.gain.setTargetAtTime(muted ? 0 : Math.min(0.16, level * 0.16),
    ctx.currentTime, 0.08);
}

export function stopRumble() {
  if (!rumbleGain) return;
  try { rumbleGain._src.stop(); } catch { /* already stopped */ }
  rumbleGain = null;
}

export function cheer(big = false) {
  const notes = big ? [523, 659, 784, 1047] : [523, 659, 784];
  notes.forEach((f, i) => tone(f, 0.34, "triangle", 0.10, null, i * 0.11));
  noise(0.9, 1100, big ? 0.10 : 0.05, "bandpass", 0.05);
}

export function groan() {
  tone(220, 0.4, "sine", 0.09, 155);
  noise(0.5, 600, 0.04, "bandpass", 0.02);
}

export function click() {
  tone(660, 0.06, "triangle", 0.06);
}
