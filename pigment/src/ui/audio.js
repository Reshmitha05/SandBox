// Tiny synthesized sounds: no audio files needed.
import { state } from '../game/state.js';

let ctx = null;
function ac() {
  if (state.mute) return null;
  try {
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  } catch { return null; }
}

function tone(freq, { dur = 0.15, type = 'sine', vol = 0.12, slide = 0, delay = 0 } = {}) {
  const a = ac();
  if (!a) return;
  const t = a.currentTime + delay;
  const o = a.createOscillator(), g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

export const sfx = {
  plip: () => tone(520 + Math.random() * 160, { dur: 0.12, slide: -260, vol: 0.1 }),
  full: () => tone(150, { dur: 0.18, type: 'triangle', vol: 0.12, slide: -40 }),
  undo: () => tone(380, { dur: 0.1, slide: 120, vol: 0.07 }),
  coin: () => { tone(880, { dur: 0.1, type: 'triangle', vol: 0.1 }); tone(1320, { dur: 0.18, type: 'triangle', vol: 0.1, delay: 0.08 }); },
  ding: stars => [0, 1, 2, 3].slice(0, 2 + (stars || 0)).forEach((i) => tone(660 * 2 ** (i * 4 / 12), { dur: 0.35, vol: 0.1, delay: i * 0.09 })),
  discover: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, { dur: 0.4, vol: 0.09, delay: i * 0.1 })),
  nope: () => { tone(220, { dur: 0.16, type: 'triangle', vol: 0.1 }); tone(165, { dur: 0.24, type: 'triangle', vol: 0.1, delay: 0.12 }); },
  click: () => tone(700, { dur: 0.05, vol: 0.05 })
};
