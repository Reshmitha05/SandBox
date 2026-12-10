import test from 'node:test';
import assert from 'node:assert/strict';
import { COLORS } from '../src/game/data.js';
import { state, rescueIfStuck, stockOf, shelfSlots, helperSecs, START_DEBT, LENS, HELPER, SHELF } from '../src/game/state.js';
import { newOrder, isKnown, laneOf, huntPool, LEGENDARY_UNLOCK, HUNT_SHARE } from '../src/game/orders.js';
import { accMult, orderPay, orderCost, splitLitres, MIN_MATCH, repGain, RARITY, rarityOf, batchCost } from '../src/game/economy.js';
import { lensHints } from '../src/game/hints.js';
import { PIGMENTS } from '../src/engine/pigments.js';

const reset = () => {
  state.owned = ['crimson', 'yellow', 'blue', 'white', 'black'];
  state.found = {}; state.rep = 0; state.served = 5; state.orders = []; state.lens = 0; state.shelf = [];
  state.stock = { crimson: 6, yellow: 6, blue: 6, white: 6, black: 6 }; state.coins = 240; state.shelfLevel = 0; state.helperSpeed = 0;
  state.legendaryServed = {}; state.hunt = false; state.paidOff = false;
};

test('pay multiplier hits your anchors: 1.0x at 70%, 1.2x at 85%, 2x at 100%, nothing below 70%', () => {
  assert.equal(accMult(0.69), 0);
  assert.ok(Math.abs(accMult(0.7) - 1) < 1e-9);
  assert.ok(Math.abs(accMult(0.85) - 1.2) < 1e-9);
  assert.ok(Math.abs(accMult(0.95) - 1.6) < 1e-9);
  assert.ok(Math.abs(accMult(1) - 2) < 1e-9);
  let prev = -1;
  for (let m = 0; m <= 1.0001; m += 0.01) { const f = accMult(m); assert.ok(f >= prev - 1e-9); prev = f; }
});

test('rarity weights add to 100 and multipliers are 1, 1.1, 1.2, 1.5, 2', () => {
  assert.equal(RARITY.reduce((a, r) => a + r.weight, 0), 100);
  assert.deepEqual(RARITY.map(r => r.mult), [1, 1.1, 1.2, 1.5, 2]);
  assert.deepEqual(RARITY.map(r => r.weight), [40, 30, 15, 10, 5]);
});

test('pay = ingredient cost x accuracy multiplier x rarity multiplier, never below cost at 70%+', () => {
  reset();
  for (const c of COLORS.filter(c => c.tier !== 'legendary')) {
    const o = { kind: 'colour', name: c.name, litres: 2, rarity: 'common' };
    assert.ok(orderPay(o, MIN_MATCH) >= Math.round(orderCost(o)) - 1, `${c.name} loses money at the minimum match`);
    assert.ok(orderPay({ ...o, rarity: 'legendary' }, 1) > orderPay({ ...o, rarity: 'common' }, 1));
  }
  const o = { kind: 'primary', pigment: 'blue', name: 'Blue', litres: 2, rarity: 'rare' };
  assert.equal(orderPay(o, 1), Math.round(30 * 2 * 1.2));
});

test('splitLitres adds up exactly, in 0.05 L steps', () => {
  for (const litres of [1, 1.5, 2, 2.5, 3, 4, 5.5]) {
    for (const counts of [{ blue: 1 }, { yellow: 3, blue: 2, white: 1 }, { crimson: 7, yellow: 5, white: 11, black: 1 }]) {
      const m = splitLitres(counts, litres);
      const sum = Object.values(m).reduce((a, b) => a + b, 0);
      assert.ok(Math.abs(sum - litres) < 1e-6);
      Object.values(m).forEach(v => assert.ok(Math.abs(v * 20 - Math.round(v * 20)) < 1e-6));
    }
  }
});

test('orders: never a colour needing pigments we lack, none duplicated, always costed and rated', () => {
  reset();
  for (let i = 0; i < 300; i++) {
    const o = newOrder(state.orders);
    if (!o) { state.orders = []; continue; }
    if (o.kind === 'colour') assert.ok(COLORS.find(x => x.name === o.name).needs.every(id => state.owned.includes(id)));
    assert.ok(!state.orders.some(x => x.name === o.name));
    assert.ok(o.cost > 0 && rarityOf(o));
    state.orders.push(o);
    if (state.orders.length >= 6) state.orders = [];
  }
});

test('rarity mix is close to 40/30/15/10/5 (legendary falls back to epic when not ready)', () => {
  reset(); state.rep = 3;
  const n = {}; const N = 6000;
  for (let i = 0; i < N; i++) { const o = newOrder([]); n[o.rarity] = (n[o.rarity] || 0) + 1; }
  assert.ok(!n.legendary, 'no legendary customers before you are ready');
  assert.ok(n.common / N > 0.37 && n.common / N < 0.43);
  assert.ok(n.uncommon / N > 0.27 && n.uncommon / N < 0.33);
  assert.ok(n.epic / N > 0.13, 'the legendary share folds into epic');
});

test('legendary customers ask for famous colours and only once you are ready', () => {
  reset();
  state.owned.push('cyan', 'viridian', 'violet', 'hotpink', 'ochre'); state.rep = LEGENDARY_UNLOCK.rep;
  COLORS.filter(c => c.tier !== 'legendary').slice(0, LEGENDARY_UNLOCK.found).forEach(c => { state.found[c.name] = { counts: c.recipe, quality: 0.9 }; });
  let leg = 0;
  for (let i = 0; i < 4000; i++) { const o = newOrder([]); if (o.rarity === 'legendary') { leg++; assert.equal(o.legendary, true); assert.equal(COLORS.find(c => c.name === o.name).tier, 'legendary'); } }
  assert.ok(leg > 0);
});

test('after the loan, at least 80% of orders are colours you have not found (and clearly more than before)', () => {
  reset(); state.rep = 3;
  COLORS.filter(c => c.tier === 1).slice(0, 60).forEach(c => { state.found[c.name] = { counts: c.recipe, quality: 0.9 }; });
  const share = () => { let n = 0; const N = 3000; for (let i = 0; i < N; i++) { const o = newOrder([]); if (o.kind === 'colour' && !state.found[o.name]) n++; } return n / N; };
  const before = share();
  state.hunt = true;
  const after = share();
  assert.ok(after >= HUNT_SHARE, `hunt share ${after}`);
  assert.ok(after > before + 0.15, `before ${before}, after ${after}`);
  state.hunt = false;
});

test('hunt mode ignores the reputation gates but still needs the pigments', () => {
  reset(); state.hunt = true; state.rep = 0;
  const names = new Set(); for (let i = 0; i < 4000; i++) names.add(newOrder([]).name);
  const tier2 = COLORS.filter(c => c.tier === 2 && c.needs.every(id => state.owned.includes(id)));
  assert.ok(tier2.some(c => names.has(c.name)), 'tier 2 colours show up without reputation');
  const needing = COLORS.filter(c => c.needs.some(id => !state.owned.includes(id)));
  assert.ok(!needing.some(c => names.has(c.name)));
  state.hunt = false;
});

test('the first order is a simple primary colour', () => {
  reset(); state.served = 0;
  assert.equal(newOrder([]).kind, 'primary');
});

test('known status follows saved recipes', () => {
  reset();
  const c = COLORS[0], o = { kind: 'colour', name: c.name };
  assert.equal(isKnown(o), false);
  state.found[c.name] = { counts: c.recipe, quality: 0.9 };
  assert.equal(isKnown(o), true);
  assert.equal(isKnown({ kind: 'primary' }), true);
});

test('stuck rescue only fires when truly out of everything', () => {
  reset();
  assert.equal(rescueIfStuck(), false);
  state.coins = 2; Object.keys(state.stock).forEach(k => { state.stock[k] = 0.1; });
  assert.equal(rescueIfStuck(), true);
  assert.ok(stockOf('blue') >= 3);
  state.coins = 2; Object.keys(state.stock).forEach(k => { state.stock[k] = 0.1; }); state.shelf = [{ id: 1, hex: '#fff', litres: 1, name: 'x' }];
  assert.equal(rescueIfStuck(), false);
});

test('loan is 5,000 and the whole upgrade tree is reachable with the post-loan income', () => {
  assert.equal(START_DEBT, 5000);
  const tree = LENS.reduce((a, l) => a + l.cost, 0) + HELPER.hire + HELPER.speeds.reduce((a, s) => a + s.cost, 0) + SHELF.levels.reduce((a, l) => a + l.cost, 0) + PIGMENTS.filter(p => !p.basic).reduce((a, p) => a + p.unlock, 0);
  assert.ok(tree < START_DEBT * 5, `tree ${tree}`);
});

test('upgrade tables behave', () => {
  reset();
  assert.equal(shelfSlots(), 2);
  state.shelfLevel = 5; assert.equal(shelfSlots(), 16);
  assert.ok(helperSecs() > 30);
  state.helperSpeed = 4; assert.ok(helperSecs() <= 8);
  reset();
});

test('colour lens gives more with each level', () => {
  reset();
  const counts = { blue: 2, white: 1 };
  const base = { counts, targetHex: '#2e8b57', ideal: { yellow: 2, blue: 1 }, capacity: 24 };
  const n = [];
  for (let l = 0; l <= 4; l++) { state.lens = l; n.push(lensHints(base).length); }
  assert.equal(n[0], 0);
  assert.ok(n[1] >= 1 && n[2] > n[1] && n[3] > n[2] && n[4] > n[3]);
  state.lens = 4;
  assert.match(lensHints(base).join(' '), /Hidden ingredients: Yellow, Blue/);
  state.lens = 0;
});

test('reputation only grows with good accuracy; lanes default to the player', () => {
  assert.equal(repGain(0.99), 1); assert.equal(repGain(0.9), 0.5); assert.equal(repGain(0.75), 0);
  assert.equal(laneOf({}), 'you'); assert.equal(laneOf({ lane: 'helper' }), 'helper');
});

test('loan payments always leave a reserve of coins', async () => {
  const { state, maxPayable, RESERVE } = await import('../src/game/state.js');
  state.debt = 5000; state.coins = 5000;
  assert.equal(maxPayable(), 4900);
  state.coins = 150;
  assert.equal(maxPayable(), 50);
  state.coins = 80;
  assert.equal(maxPayable(), 0);
  state.debt = 30; state.coins = 5000;
  assert.equal(maxPayable(), 30);
  assert.equal(RESERVE, 100);
});
