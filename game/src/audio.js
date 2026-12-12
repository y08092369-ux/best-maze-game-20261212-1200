// Synthesised sound: every noise is a WebAudio oscillator or filtered
// burst made here, so the game ships no audio files and stays offline.
// The context is created on the first user gesture, as browsers require.
let ctx = null;
let muted = false;

export function wakeAudio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) ctx = new AC();
  }
  if (ctx && ctx.state === 'suspended') ctx.resume();
}

export function toggleMute() {
  muted = !muted;
  return muted;
}
export const isMuted = () => muted;

function tone(freq, dur, { type = 'sine', gain = 0.12, slide = 0, delay = 0 } = {}) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
  amp.gain.setValueAtTime(0, t0);
  amp.gain.linearRampToValueAtTime(gain, t0 + 0.012);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(amp).connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

function rustle(dur, gain = 0.05, freq = 900) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime;
  const len = Math.max(1, (ctx.sampleRate * dur) | 0);
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = freq;
  const amp = ctx.createGain();
  amp.gain.value = gain;
  src.connect(filter).connect(amp).connect(ctx.destination);
  src.start(t0);
}

export const sfx = {
  step: () => rustle(0.07, 0.028, 520 + Math.random() * 240),
  bump: () => tone(90, 0.09, { type: 'triangle', gain: 0.06, slide: -30 }),
  shard: () => { tone(1318, 0.16, { gain: 0.08 }); tone(1975, 0.22, { gain: 0.05, delay: 0.05 }); },
  flask: () => { tone(523, 0.14, { type: 'triangle', gain: 0.1 }); tone(784, 0.2, { type: 'triangle', gain: 0.09, delay: 0.07 }); },
  key: () => [880, 1174, 1568].forEach((f, i) => tone(f, 0.24, { type: 'triangle', gain: 0.1, delay: i * 0.08 })),
  gate: () => { rustle(0.5, 0.09, 300); tone(196, 0.6, { type: 'triangle', gain: 0.12, slide: 98 }); },
  locked: () => { tone(220, 0.12, { type: 'square', gain: 0.04 }); tone(185, 0.16, { type: 'square', gain: 0.04, delay: 0.1 }); },
  chalk: () => rustle(0.12, 0.06, 2400),
  flare: () => { rustle(0.45, 0.12, 1600); tone(1046, 0.4, { gain: 0.05, slide: 700 }); },
  wisp: () => tone(740, 0.35, { type: 'sawtooth', gain: 0.045, slide: -480 }),
  dash: () => rustle(0.18, 0.05, 1200),
  clear: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.4, { type: 'triangle', gain: 0.11, delay: i * 0.11 })),
  victory: () => [523, 659, 784, 1046, 1318, 1568].forEach((f, i) => tone(f, 0.55, { type: 'triangle', gain: 0.11, delay: i * 0.13 })),
  dark: () => tone(392, 0.9, { type: 'triangle', gain: 0.1, slide: -260 }),
};
