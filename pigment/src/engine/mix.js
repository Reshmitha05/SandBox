import spectral from 'spectral.js';
import { PIGMENT_BY_ID } from './pigments.js';
import { hexToOklab, deltaE, matchFromDelta } from './color.js';

const colorCache = new Map();
const spec = id => {
  if (!colorCache.has(id)) colorCache.set(id, new spectral.Color(PIGMENT_BY_ID[id].hex));
  return colorCache.get(id);
};

/** counts: { pigmentId: drops }. Fractions are fine (half drops). Returns hex, or null if empty. */
export function mixHex(counts) {
  const parts = Object.entries(counts).filter(([id, n]) => n > 0 && PIGMENT_BY_ID[id]);
  if (!parts.length) return null;
  if (parts.length === 1) return PIGMENT_BY_ID[parts[0][0]].hex.toLowerCase();
  return spectral.mix(...parts.map(([id, n]) => [spec(id), n])).toString().toLowerCase();
}

export const totalDrops = counts => Object.values(counts).reduce((a, b) => a + b, 0);

/** How close (0..1) a mix is to a target hex. */
export function matchOf(mixHexValue, targetHex) {
  if (!mixHexValue) return 0;
  return matchFromDelta(deltaE(hexToOklab(mixHexValue), hexToOklab(targetHex)));
}

/** Human-readable recipe, e.g. "4 Blue, 3 Yellow, 1 White" */
export function describeRecipe(counts) {
  return Object.entries(counts).filter(([, n]) => n > 0)
    .map(([id, n]) => `${n} ${PIGMENT_BY_ID[id].name}`).join(', ');
}

/** Mix any colours by volume: [[hex, litres], ...]. Returns hex, or null if nothing. */
export function mixHexes(parts) {
  const p = parts.filter(([h, n]) => h && n > 0);
  if (!p.length) return null;
  if (p.length === 1) return p[0][0].toLowerCase();
  return spectral.mix(...p.map(([h, n]) => [new spectral.Color(h), n])).toString().toLowerCase();
}
