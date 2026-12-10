import { BASIC_IDS } from '../engine/pigments.js';

const KEY = 'pigment:v3';
const listeners = new Set();

export const STOCK_MAX = 30;
export const START_DEBT = 5000;

const fresh = () => ({
  v: 3,
  coins: 240,
  debt: START_DEBT,
  rep: 0,
  owned: [...BASIC_IDS],
  stock: Object.fromEntries(BASIC_IDS.map(id => [id, 6])), // litres per pigment
  shelf: [],            // leftover tins: { id, hex, litres, name }
  found: {},            // colour name -> { counts, quality, at }
  orders: [],           // open customer orders
  nextId: 1,
  served: 0,
  legendaryServed: {},
  lens: 0,              // colour lens level 0..4
  helper: false,
  helperSpeed: 0,       // 0..4
  helperOn: true,
  shelfLevel: 0,        // 0..5
  mute: false,
  seenIntro: false,
  paidOff: false,
  hunt: false,          // after the loan: keep going until every colour is found
  ended: false,
  masterShown: false
});

function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s && s.v === 3) return { ...fresh(), ...s };
  } catch { /* ignore broken saves */ }
  return fresh();
}

export const state = load();
let timer = null;

export function save() {
  clearTimeout(timer);
  timer = setTimeout(() => {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* storage full or blocked */ }
  }, 150);
}
export function onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }
export function emit() { save(); listeners.forEach(fn => fn(state)); }

export function resetAll() {
  try { localStorage.removeItem(KEY); } catch { /* ignore */ }
  Object.keys(state).forEach(k => delete state[k]);
  Object.assign(state, fresh());
  emit();
}

export const foundCount = () => Object.keys(state.found).length;
export const stockOf = id => state.stock[id] || 0;
export const round2 = n => Math.round(n * 100) / 100;

// ---- upgrades ----
export const LENS = [
  { cost: 150, text: 'Tells you if your mix is too light or too dark.' },
  { cost: 450, text: 'Also tells you which way the colour leans (too green, too blue...).' },
  { cost: 1200, text: 'Suggests the single best pigment to add next.' },
  { cost: 3500, text: 'Names the pigments hidden inside the colour. Not the amounts.' }
];
export const HELPER = { hire: 600, base: 45, speeds: [
  { cost: 400, secs: 32 }, { cost: 900, secs: 22 }, { cost: 1800, secs: 14 }, { cost: 3500, secs: 8 }
] };
export const helperSecs = () => (state.helperSpeed ? HELPER.speeds[state.helperSpeed - 1].secs : HELPER.base);
export const SHELF = { base: 2, levels: [
  { cost: 200, slots: 4 }, { cost: 450, slots: 6 }, { cost: 900, slots: 9 }, { cost: 1800, slots: 12 }, { cost: 3000, slots: 16 }
] };
export const shelfSlots = () => (state.shelfLevel ? SHELF.levels[state.shelfLevel - 1].slots : SHELF.base);

/** Give a small care package if the player has nothing left to work with. Returns true if it fired. */
export function rescueIfStuck() {
  const none = state.owned.every(id => stockOf(id) < 0.3);
  if (state.coins < 10 && none && !state.shelf.length) {
    ['crimson', 'yellow', 'blue', 'white', 'black'].forEach(id => { state.stock[id] = round2(stockOf(id) + 3); });
    return true;
  }
  return false;
}

/** Paying the loan always leaves this many coins spare, so you can never pay yourself out of paint. */
export const RESERVE = 100;
export const maxPayable = () => Math.max(0, Math.min(state.debt, Math.floor(state.coins) - RESERVE));
