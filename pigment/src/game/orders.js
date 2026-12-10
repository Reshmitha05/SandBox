import { COLORS } from './data.js';
import { PIGMENTS } from '../engine/pigments.js';
import { state } from './state.js';
import { RARITY, costFor } from './economy.js';

export const LEGENDARY_UNLOCK = { rep: 6, found: 12 };
export const LINE_MAX = 6;       // your line
export const HELPER_LINE_MAX = 4;
export const HUNT_SHARE = 0.8;   // after the loan, this share of orders are colours you haven't found

const LITRES = { primary: [1, 1.5, 2, 2.5, 3, 4], 1: [1, 1.5, 2, 2.5, 3], 2: [1, 2, 3], 3: [1, 1.5, 2], legendary: [1, 1.5] };
const pick = (arr, r = Math.random) => arr[Math.floor(r() * arr.length)];

const ownsAll = c => c.needs.every(id => state.owned.includes(id));
export const isFound = name => Boolean(state.found[name]);
export const isKnown = o => o.kind === 'primary' || isFound(o.name);
export const laneOf = o => o.lane || 'you';

export function availableColors() {
  return COLORS.filter(c => {
    if (c.tier === 'legendary') return false;
    if (c.tier === 2 && state.rep < 2 && Object.keys(state.found).length < 8) return false;
    return ownsAll(c);
  });
}
const legendaryReady = () => state.rep >= LEGENDARY_UNLOCK.rep && Object.keys(state.found).length >= LEGENDARY_UNLOCK.found;
export const legendaryCandidates = () => COLORS.filter(c => c.tier === 'legendary' && !state.legendaryServed[c.name] && ownsAll(c));

/** Colours still missing from the book that you can already make with the pigments you own. */
export const huntPool = () => COLORS.filter(c => !isFound(c.name) && ownsAll(c));
/** Colours in the book you can't reach yet because a pigment is locked. */
export const lockedCount = () => COLORS.filter(c => !isFound(c.name) && !ownsAll(c)).length;

const BASE_W = { basic: 0.28, mixed: 0.57, special: 0.15 };

function rollRarity(r, allowLegendary) {
  const pool = RARITY.filter(x => allowLegendary || x.id !== 'legendary');
  let roll = r() * pool.reduce((a, x) => a + x.weight, 0);
  for (const x of pool) { roll -= x.weight; if (roll <= 0) return x.id; }
  return 'common';
}

const mk = (extra, r) => {
  const o = { id: state.nextId++, seed: Math.floor(r() * 1e9), ...extra };
  o.cost = Math.round(costFor(o) * 100) / 100;
  return o;
};

/** Make one new customer. `existing` is every open order (both lines): no colour repeats. */
export function newOrder(existing = [], r = Math.random) {
  const busy = new Set(existing.map(o => o.name));
  const avail = availableColors().filter(c => !busy.has(c.name));
  const primaryPool = PIGMENTS.filter(p => state.owned.includes(p.id) && !busy.has(p.name));

  const primary = rarity => {
    const p = pick(primaryPool, r);
    return mk({ kind: 'primary', name: p.name, pigment: p.id, hex: p.hex, tier: 'primary', rarity, litres: pick(LITRES.primary, r) }, r);
  };
  const colour = (c, rarity) => mk({ kind: 'colour', name: c.name, hex: c.hex, tier: c.tier, rarity, legendary: rarity === 'legendary', litres: pick(LITRES[c.tier === 'legendary' ? 'legendary' : c.tier] || LITRES[1], r) }, r);

  if (state.served === 0 && existing.length === 0 && primaryPool.length) return primary('common');

  // After the loan is paid, most customers ask for colours you haven't found yet.
  if (state.hunt && r() < HUNT_SHARE) {
    const pool = huntPool().filter(c => !busy.has(c.name));
    if (pool.length) {
      const c = pick(pool, r);
      return colour(c, c.tier === 'legendary' ? 'legendary' : rollRarity(r, false));
    }
  }

  // A legendary customer asks for one of the famous colours, if you're ready for it.
  let rarity = rollRarity(r, true);
  if (rarity === 'legendary') {
    const pool = legendaryReady() ? legendaryCandidates().filter(c => !busy.has(c.name)) : [];
    if (pool.length) return colour(pick(pool, r), 'legendary');
    rarity = 'epic';
  }

  const open = {
    basic: primaryPool.length > 0,
    mixed: avail.some(c => c.tier !== 3),
    special: avail.some(c => c.tier === 3)
  };
  const secs = Object.keys(BASE_W).filter(s => open[s]);
  if (!secs.length) return null;
  let roll = r() * secs.reduce((a, s) => a + BASE_W[s], 0), section = secs[0];
  for (const s of secs) { roll -= BASE_W[s]; if (roll <= 0) { section = s; break; } }

  if (section === 'basic') return primary(rarity);
  const pool = avail.filter(c => (section === 'special' ? c.tier === 3 : c.tier !== 3));
  let fresh = pool.filter(c => !isFound(c.name));
  if (state.served < 3) {
    const easy = fresh.filter(c => c.tier === 1 && c.drops <= 6);
    if (easy.length) fresh = easy;
  }
  const known = pool.filter(c => isFound(c.name));
  const useKnown = known.length && (!fresh.length || r() < (section === 'special' ? 0.4 : 0.45));
  return colour(pick(useKnown ? known : fresh, r), rarity);
}
