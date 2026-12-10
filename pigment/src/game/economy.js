import { PIGMENT_BY_ID } from '../engine/pigments.js';
import { BY_NAME } from './data.js';

export const MIN_MATCH = 0.7;      // below this the customer refuses
export const SAVE_MIN = 0.85;      // lowest quality you can save as a recipe
export const LEGENDARY_MIN = 0.93;
export const TIER_LABEL = { primary: 'Primary', 1: 'Easy', 2: 'Tricky', 3: 'Fancy', legendary: 'Legendary' };

/** Customer rarity: share of customers and a bonus on top of the accuracy multiplier. */
export const RARITY = [
  { id: 'common', label: 'Common', mult: 1, weight: 40 },
  { id: 'uncommon', label: 'Uncommon', mult: 1.1, weight: 30 },
  { id: 'rare', label: 'Rare', mult: 1.2, weight: 15 },
  { id: 'epic', label: 'Epic', mult: 1.5, weight: 10 },
  { id: 'legendary', label: 'Legendary', mult: 2, weight: 5 }
];
export const RARITY_BY_ID = Object.fromEntries(RARITY.map(r => [r.id, r]));
export const rarityOf = o => RARITY_BY_ID[o.rarity] || RARITY[0];

export function rating(m) {
  if (m >= 0.97) return 'Perfect';
  if (m >= 0.95) return 'Lovely';
  if (m >= 0.85) return 'Good';
  if (m >= MIN_MATCH) return 'Close enough';
  return 'Too far off';
}

/** Pay as a multiple of the ingredient cost: 1.0x at 70%, 1.2x at 85%, 1.6x at 95%, 2x at 100%. Below 70% they refuse. */
export function accMult(m) {
  if (m < MIN_MATCH) return 0;
  if (m < 0.85) return 1 + ((m - MIN_MATCH) / 0.15) * 0.2;
  if (m < 0.95) return 1.2 + ((m - 0.85) / 0.1) * 0.4;
  return 1.6 + Math.min(1, (m - 0.95) / 0.05) * 0.4;
}

export const batchCost = marks => Object.entries(marks).reduce((a, [id, l]) => a + l * PIGMENT_BY_ID[id].price, 0);

/** Split `litres` across a recipe's drops in 0.05 L units, adding up exactly. */
export function splitLitres(counts, litres) {
  const entries = Object.entries(counts).filter(([, n]) => n > 0);
  const total = entries.reduce((a, [, n]) => a + n, 0);
  const units = Math.round(litres / 0.05);
  const raw = entries.map(([id, n]) => [id, (n / total) * units]);
  const out = raw.map(([id, v]) => [id, Math.floor(v), v - Math.floor(v)]);
  let left = units - out.reduce((a, [, f]) => a + f, 0);
  out.slice().sort((a, b) => b[2] - a[2]).forEach(o => { if (left > 0) { o[1] += 1; left -= 1; } });
  return Object.fromEntries(out.map(([id, u]) => [id, Math.round(u * 5) / 100]));
}

/** What the ingredients for this order cost at supplier prices. Pay is built on this. */
export function costFor(order) {
  if (order.kind === 'primary') return (PIGMENT_BY_ID[order.pigment]?.price || 5) * order.litres;
  const c = BY_NAME.get(order.name);
  return c ? batchCost(splitLitres(c.recipe, order.litres)) : 5 * order.litres;
}
export const orderCost = order => order.cost ?? costFor(order);

/** Coins for serving this order at this accuracy. */
export const orderPay = (order, match) => {
  const mult = accMult(match);
  return mult === 0 ? 0 : Math.max(1, Math.round(orderCost(order) * mult * rarityOf(order).mult));
};

export function repGain(m) {
  if (m >= 0.95) return 1;
  if (m >= 0.85) return 0.5;
  return 0;
}
