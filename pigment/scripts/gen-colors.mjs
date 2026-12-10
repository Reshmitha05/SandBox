// Builds src/data/colors.json: a game-ready list of named colours, each with a known-good recipe.
// Names come from the MIT-licensed "color-name-list" (meodai). Run: npm run gen:colors
import fs from 'node:fs';
import { PIGMENTS, BASIC_IDS } from '../src/engine/pigments.js';
import { mixHex } from '../src/engine/mix.js';
import { hexToOklab, deltaE, familyOf } from '../src/engine/color.js';

const dist = new URL('../node_modules/color-name-list/dist/', import.meta.url);
const bestof = JSON.parse(fs.readFileSync(new URL('colornames.bestof.json', dist), 'utf8'));
const all = JSON.parse(fs.readFileSync(new URL('colornames.json', dist), 'utf8'));

const LEGENDARY_NAMES = [
  'International Klein Blue', 'Tyrian Purple', 'Prussian Blue', 'Vermilion', 'Ultramarine', 'Persian Blue',
  'Cadmium Yellow', 'Viridian', 'Burnt Sienna', 'Rose Madder', 'Indian Yellow', 'Lapis Lazuli', 'Cerulean',
  'Carmine', 'Cobalt Blue', 'Malachite', 'Saffron', 'Verdigris', 'Alizarin Crimson', 'Raw Umber', 'Imperial Purple',
  'Egyptian Blue', 'Paris Green', 'Scheele\'s Green', 'Titian Red', 'Naples Yellow', 'Han Purple', 'Venetian Red'
];

// seeded RNG so output is stable
function rng(seed) { return () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32; }

function recipes(ids, maxDrops) {
  const out = [];
  const counts = new Array(ids.length).fill(0);
  (function rec(i, left) {
    if (i === ids.length) {
      const used = counts.reduce((a, b) => a + b, 0);
      if (!used) return;
      const c = {};
      ids.forEach((id, k) => { if (counts[k]) c[id] = counts[k]; });
      const hex = mixHex(c);
      out.push({ counts: c, drops: used, hex, lab: hexToOklab(hex) });
      return;
    }
    for (let n = 0; n <= left; n++) { counts[i] = n; rec(i + 1, left - n); }
    counts[i] = 0;
  })(0, maxDrops);
  return out;
}

function nearest(list, lab) {
  let best = null, bd = Infinity;
  for (const r of list) {
    const d = deltaE(lab, r.lab) + r.drops * 0.02; // tiny preference for simpler recipes
    if (d < bd) { bd = d; best = r; }
  }
  return { r: best, d: deltaE(lab, best.lab) };
}

console.time('recipes');
const basics = recipes(BASIC_IDS, 10);
const everything = recipes(PIGMENTS.map(p => p.id), 8);
console.timeEnd('recipes');
console.log('basic recipes', basics.length, 'all recipes', everything.length);

const premium = new Set(PIGMENTS.filter(p => !p.basic).map(p => p.id));
const chromatic = id => !['white', 'black'].includes(id);

function analyse(entry) {
  const lab = hexToOklab(entry.hex);
  const b = nearest(basics, lab);
  if (b.d <= 4) {
    const n = Object.keys(b.r.counts).filter(chromatic).length;
    return { tier: n <= 2 ? 1 : 2, recipe: b.r.counts, drops: b.r.drops, dE: b.d, needs: [] };
  }
  const a = nearest(everything, lab);
  if (a.d <= 4) {
    const needs = Object.keys(a.r.counts).filter(id => premium.has(id));
    if (needs.length) return { tier: 3, recipe: a.r.counts, drops: a.r.drops, dE: a.d, needs };
  }
  return null;
}

const rand = rng(7);
const pool = bestof
  .filter(c => /^[A-Za-z' -]{3,22}$/.test(c.name))
  .map(c => ({ ...c, sort: rand() }))
  .sort((x, y) => x.sort - y.sort);

const kept = [];
const keptLabs = [];
const quota = { 1: 120, 2: 200, 3: 130 };
const got = { 1: 0, 2: 0, 3: 0 };
for (const c of pool) {
  const a = analyse(c);
  if (!a || got[a.tier] >= quota[a.tier]) continue;
  const lab = hexToOklab(c.hex);
  if (keptLabs.some(l => deltaE(l, lab) < 4.5)) continue;
  kept.push({ name: c.name, hex: c.hex.toLowerCase(), family: familyOf(c.hex), tier: a.tier, needs: a.needs, recipe: a.recipe, drops: a.drops, dE: +a.dE.toFixed(2) });
  keptLabs.push(lab);
  got[a.tier]++;
}

// Legendary colours: famous names that need a premium pigment and can be matched very closely.
const legendary = [];
const byName = new Map(all.map(c => [c.name.toLowerCase(), c]));
for (const n of LEGENDARY_NAMES) {
  const c = byName.get(n.toLowerCase());
  if (!c) continue;
  const lab = hexToOklab(c.hex);
  const a = nearest(everything, lab);
  const needs = Object.keys(a.r.counts).filter(id => premium.has(id));
  if (a.d <= 2.2 && needs.length) {
    legendary.push({ name: c.name, hex: c.hex.toLowerCase(), family: familyOf(c.hex), tier: 'legendary', needs, recipe: a.r.counts, drops: a.r.drops, dE: +a.d.toFixed(2) });
  }
}

console.log('tiers', got, 'legendary', legendary.map(l => l.name));
const families = {};
for (const k of [...kept, ...legendary]) families[k.family] = (families[k.family] || 0) + 1;
console.log('families', families);
const legendNames = new Set(legendary.map(l => l.name));
const finalKept = kept.filter(k => !legendNames.has(k.name));
fs.writeFileSync(new URL('../src/data/colors.json', import.meta.url), JSON.stringify({ colors: [...finalKept, ...legendary] }));
console.log('wrote', finalKept.length + legendary.length, 'colours');
