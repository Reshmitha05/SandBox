import raw from '../data/colors.json' with { type: 'json' };
import { hexToOklab, deltaE } from '../engine/color.js';

export const COLORS = raw.colors.map(c => ({ ...c, lab: hexToOklab(c.hex) }));
export const BY_NAME = new Map(COLORS.map(c => [c.name, c]));
export const FAMILIES = ['Reds', 'Oranges', 'Yellows', 'Greens', 'Teals', 'Blues', 'Purples', 'Pinks', 'Earths', 'Greys', 'Darks', 'Whites'];

const HUE_WORD = { Reds: 'red', Oranges: 'orange', Yellows: 'yellow', Greens: 'green', Teals: 'teal', Blues: 'blue', Purples: 'purple', Pinks: 'pink', Earths: 'earthy brown', Greys: 'grey', Darks: 'near-black', Whites: 'off-white' };

/** A few words about a colour that don't give the swatch away. Used for mystery orders. */
export function describe(c) {
  const [L, a, b] = c.lab;
  const C = Math.hypot(a, b);
  const light = L > 0.85 ? 'pale' : L > 0.7 ? 'light' : L > 0.5 ? 'mid-tone' : L > 0.35 ? 'deep' : 'very dark';
  const chroma = C > 0.16 ? 'vivid' : C > 0.08 ? 'rich' : C > 0.04 ? 'soft' : 'muted';
  const warm = a > 0.02 && b > 0.0 ? 'warm' : b < -0.02 ? 'cool' : '';
  return [light, chroma, warm, HUE_WORD[c.family]].filter(Boolean).join(' ');
}

/** Nearest game colour to a lab value (optionally only among `pool`). */
export function nearestColor(lab, pool = COLORS) {
  let best = null, bd = Infinity;
  for (const c of pool) {
    const d = deltaE(lab, c.lab);
    if (d < bd) { bd = d; best = c; }
  }
  return { color: best, dE: bd };
}

export const TIER_LABEL = { 1: 'Easy', 2: 'Tricky', 3: 'Fancy', legendary: 'Legendary' };
