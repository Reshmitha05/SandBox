import { hexToOklab } from '../engine/color.js';
import { mixHex, matchOf, totalDrops } from '../engine/mix.js';
import { PIGMENT_BY_ID } from '../engine/pigments.js';
import { state } from './state.js';

/** Hint lines for the test dish, depending on the colour lens level. */
export function lensHints({ counts, targetHex, ideal, capacity }) {
  const level = state.lens;
  if (!level) return [];
  const hex = mixHex(counts);
  if (!hex) return level >= 4 && ideal ? [ingredients(ideal)] : ['Add a pigment and the lens will tell you how to improve it.'];
  const lines = [];
  const m = hexToOklab(hex), t = hexToOklab(targetHex);
  const dL = t[0] - m[0];
  lines.push(Math.abs(dL) < 0.025 ? 'Lightness: about right.' : dL > 0 ? 'Lightness: too dark. It needs lightening.' : 'Lightness: too light. It needs darkening.');
  if (level >= 2) {
    const da = t[1] - m[1], db = t[2] - m[2];
    if (Math.hypot(da, db) < 0.02) lines.push('Hue: about right.');
    else if (Math.abs(da) > Math.abs(db)) lines.push(da > 0 ? 'Hue: it needs to lean redder (less green).' : 'Hue: it needs to lean greener (less red).');
    else lines.push(db > 0 ? 'Hue: it needs to lean yellower (less blue).' : 'Hue: it needs to lean bluer (less yellow).');
  }
  if (level >= 3) {
    const base = matchOf(hex, targetHex);
    let best = null, bm = base;
    if (totalDrops(counts) + 1 <= capacity) {
      for (const id of state.owned) {
        const mm = matchOf(mixHex({ ...counts, [id]: (counts[id] || 0) + 1 }), targetHex);
        if (mm > bm + 0.002) { bm = mm; best = id; }
      }
    }
    lines.push(best ? `Best next drop: ${PIGMENT_BY_ID[best].name}.` : 'No single drop helps. Try changing the balance instead.');
  }
  if (level >= 4 && ideal) lines.push(ingredients(ideal));
  return lines;
}

const ingredients = ideal => `Hidden ingredients: ${Object.keys(ideal).map(id => PIGMENT_BY_ID[id].name).join(', ')}.`;

