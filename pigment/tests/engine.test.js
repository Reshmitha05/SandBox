import test from 'node:test';
import assert from 'node:assert/strict';
import { mixHex, matchOf, describeRecipe } from '../src/engine/mix.js';
import { hexToOklab, deltaE, matchFromDelta, hexToRgb, familyOf } from '../src/engine/color.js';
// economy tests live in orders.test.js
import colors from '../src/data/colors.json' with { type: 'json' };

const g = hex => { const [r, gg, b] = hexToRgb(hex); return { r, g: gg, b }; };

test('blue + yellow paint makes green, not grey', () => {
  const c = g(mixHex({ blue: 1, yellow: 1 }));
  assert.ok(c.g > c.r && c.g > c.b, 'green channel should dominate');
});
test('red + yellow is orange', () => {
  const c = g(mixHex({ crimson: 1, yellow: 1 }));
  assert.ok(c.r > c.g && c.g > c.b);
});
test('only proportions matter, not total amount', () => {
  assert.equal(mixHex({ blue: 2, yellow: 2 }), mixHex({ blue: 1, yellow: 1 }));
  assert.equal(mixHex({ blue: 0.5, yellow: 1.5 }), mixHex({ blue: 1, yellow: 3 }));
});
test('empty bowl is null, single pigment is itself', () => {
  assert.equal(mixHex({}), null);
  assert.equal(mixHex({ blue: 3 }), '#1f3fa8');
});
test('match: identical is 1, far apart is low', () => {
  assert.equal(matchOf('#336699', '#336699'), 1);
  assert.ok(matchOf('#ff0000', '#0000ff') < 0.1);
  assert.equal(matchOf(null, '#336699'), 0);
  assert.equal(matchFromDelta(0), 1);
  assert.equal(matchFromDelta(99), 0);
});
test('deltaE is symmetric and zero on itself', () => {
  const a = hexToOklab('#336699'), b = hexToOklab('#996633');
  assert.equal(deltaE(a, a), 0);
  assert.equal(deltaE(a, b), deltaE(b, a));
});
test('describeRecipe reads well', () => {
  assert.equal(describeRecipe({ blue: 4, yellow: 3, white: 1 }), '4 Blue, 3 Yellow, 1 White');
});
test('families classify obvious colours', () => {
  assert.equal(familyOf('#ff0000'), 'Reds');
  assert.equal(familyOf('#0000ff'), 'Blues');
  assert.equal(familyOf('#ffffff'), 'Whites');
});

test('every shipped colour has a recipe that really reaches it', () => {
  assert.ok(colors.colors.length >= 200);
  for (const c of colors.colors) {
    const m = matchOf(mixHex(c.recipe), c.hex);
    assert.ok(m >= 0.85, `${c.name} only reaches ${m.toFixed(2)}`);
    assert.ok(Array.isArray(c.needs));
    for (const id of c.needs) assert.ok(c.recipe[id] > 0, `${c.name} claims to need ${id}`);
  }
});
test('names are unique', () => {
  const names = colors.colors.map(c => c.name);
  assert.equal(new Set(names).size, names.length);
});
