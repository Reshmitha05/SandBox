import {
  state, emit, onChange, resetAll, foundCount, stockOf, round2, rescueIfStuck, shelfSlots, helperSecs, maxPayable, RESERVE,
  STOCK_MAX, START_DEBT, LENS, HELPER, SHELF
} from '../game/state.js';
import { COLORS, BY_NAME, FAMILIES, nearestColor } from '../game/data.js';
import { PIGMENTS, PIGMENT_BY_ID } from '../engine/pigments.js';
import { matchOf, describeRecipe, mixHex } from '../engine/mix.js';
import { hexToOklab, inkFor, matchFromDelta } from '../engine/color.js';
import { orderPay, rating, repGain, splitLitres, MIN_MATCH, SAVE_MIN, LEGENDARY_MIN, TIER_LABEL, rarityOf, orderCost } from '../game/economy.js';
import { newOrder, isKnown, laneOf, lockedCount, LINE_MAX, HELPER_LINE_MAX } from '../game/orders.js';
import { lensHints } from '../game/hints.js';
import { createMixer, CAPACITY } from './mixer.js';
import { createBench } from './bench.js';
import { customerSVG, helperSVG, tinSVG, bottleSVG, logoSVG, coinSVG, iconSVG, blobSVG, windowSVG, plantSVG, clockSVG, catSVG } from './art.js';
import { sayFor } from './voice.js';
import { sfx } from './audio.js';

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const app = document.getElementById('app');
const TABS = [['counter', 'Shop', 'shop'], ['lab', 'Lab', 'lab'], ['supplies', 'Supplies', 'supplies'], ['book', 'Colour book', 'book'], ['upgrades', 'Upgrades', 'upgrades']];
const money = n => Math.floor(n).toLocaleString();
const L = n => (Math.round(n * 100) / 100).toString();

let tab = 'counter';
let selectedId = null;
let bench = null;
let mixer = null;
let labTarget = null;            // { name, hex, orderId?, refine? } or null for free mix
let arrivalIn = 4;
let helperT = 0;
let helperNote = '';

const orderById = id => state.orders.find(o => o.id === id);
const mine = () => state.orders.filter(o => laneOf(o) === 'you');
const helperLane = () => state.orders.filter(o => laneOf(o) === 'helper');
const selected = () => mine()[0] || null;   // you serve the front of the line
const pigName = id => PIGMENT_BY_ID[id].name;

// ------------------------------------------------------------ shell
function shell() {
  app.innerHTML = `
    <header class="top">
      <h1 class="logo">${logoSVG()}<span>Pigment &amp; Co.</span></h1>
      <div class="hud" aria-label="Your shop">
        <span class="chip" title="Your coins">${coinSVG(20)} <b id="hud-coins"></b><span class="sr"> coins</span></span>
        <span class="chip loan" title="Shop loan left to pay">${iconSVG('loan', 22)} <b id="hud-debt"></b> <span class="lbl">loan left</span><i class="loanbar"><u id="hud-loanfill"></u></i></span>
        <span class="chip" title="Reputation">${iconSVG('star', 18)} <b id="hud-rep"></b><span class="sr"> reputation</span></span>
        <span class="chip" title="Colours you have found">${iconSVG('palette', 22)} <b id="hud-found"></b><span class="sr"> colours found</span></span>
        <button type="button" class="btn sm" data-act="settings" aria-label="Settings" title="Settings">${iconSVG('gear', 20)}</button>
      </div>
      <nav class="tabs" role="tablist" aria-label="Game sections">
        ${TABS.map(([id, label, ic]) => `<button type="button" role="tab" data-tab="${id}" aria-selected="false"${id === 'lab' ? ' title="Test dish: work out recipes for new colours, or experiment freely"' : ''}>${iconSVG(ic, 20)}<span>${label}</span></button>`).join('')}
      </nav>
    </header>
    <main id="view" tabindex="-1"></main>
    <footer class="credit">Colour names from <a href="https://github.com/meodai/color-name-list" target="_blank" rel="noopener">color-name-list</a> (MIT). Fonts: Jersey 10 and 15 (SIL OFL). Paint mixing by <a href="https://github.com/rvanwijnen/spectral.js" target="_blank" rel="noopener">Spectral.js</a> (MIT).</footer>
    <div id="toasts" aria-live="polite"></div>
    <dialog id="dlg"></dialog>`;
}

function updateHud() {
  const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  set('hud-coins', money(state.coins));
  set('hud-debt', money(state.debt));
  set('hud-rep', (Math.round(state.rep * 10) / 10).toString());
  set('hud-found', `${foundCount()}/${COLORS.length}`);
  const fill = document.getElementById('hud-loanfill');
  if (fill) fill.style.width = `${Math.round((1 - state.debt / START_DEBT) * 100)}%`;
  document.querySelectorAll('[data-tab]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === tab)));
}

export function toast(msg, kind = '') {
  const box = document.getElementById('toasts');
  if (!box) return;
  const t = document.createElement('div');
  t.className = `toast ${kind}`;
  t.textContent = msg;
  box.appendChild(t);
  setTimeout(() => t.classList.add('out'), 2800);
  setTimeout(() => t.remove(), 3300);
}

function dialog(html, onClose) {
  const d = document.getElementById('dlg');
  d.innerHTML = `<div class="dlg-body">${html}</div>`;
  d.onclose = onClose || null;
  if (!d.open) d.showModal();
  return d;
}
const closeDialog = () => { const d = document.getElementById('dlg'); if (d.open) d.close(); };

// ------------------------------------------------------------ orders
/** A customer walks in. With a helper at work, known orders go to the helper's line; new colours come to you. */
function arrive() {
  const o = newOrder(state.orders);
  if (!o) return false;
  if (state.helper && state.helperOn && isKnown(o) && helperLane().length < HELPER_LINE_MAX) o.lane = 'helper';
  else if (mine().length >= LINE_MAX) return false;
  state.orders.push(o);
  return true;
}
function fillStart() { for (let i = 0; i < 12 && state.orders.length < 3; i++) arrive(); }

function removeOrder(id) {
  state.orders = state.orders.filter(o => o.id !== id);
  if (selectedId === id) selectedId = null;
}

function completeOrder(order, match, { litresFromTin = false, who = 'You' } = {}) {
  const pay = orderPay(order, match);
  state.coins += pay;
  state.rep = round2(Math.max(0, state.rep + repGain(match)));
  state.served += 1;
  if (order.legendary) state.legendaryServed[order.name] = true;
  removeOrder(order.id);
  sfx.coin();
  toast(`${who === 'You' ? '' : who + ': '}+${pay} coins · ${rating(match)} (${Math.round(match * 100)}%)`, 'good');
  if (rescueIfStuck()) toast('A supplier dropped off a care package of basic paints.', 'good');
  emit();
}

function addTin(hex, litres, name) {
  if (litres <= 0.04) return;
  const same = state.shelf.find(t => t.name === name && matchOf(t.hex, hex) >= 0.98);
  if (same) { same.litres = round2(same.litres + litres); toast(`${L(litres)} L added to the ${name} tin.`); return; }
  if (state.shelf.length >= shelfSlots()) { toast(`Shelf full: ${L(litres)} L of ${name} went to waste.`, 'bad'); return; }
  state.shelf.push({ id: state.nextId++, hex, litres: round2(litres), name });
  toast(`${L(litres)} L of ${name} saved on the shelf.`);
}

function serveFromBench({ order, match, hex, leftover, lost = 0, tins = [] }) {
  tins.forEach(({ id, litres }) => {
    const t = state.shelf.find(x => x.id === id);
    if (!t) return;
    t.litres = round2(t.litres - litres);
    if (t.litres <= 0.04) state.shelf = state.shelf.filter(x => x.id !== id);
  });
  addTin(hex, leftover, match >= 0.95 ? order.name : 'Leftover mix');
  if (lost > 0.04) toast(`${L(lost)} L of overshoot was lost.`, 'bad');
  completeOrder(order, match);
}

function serveFromTin(tinId) {
  const o = selected();
  const tin = state.shelf.find(t => t.id === tinId);
  if (!o || !tin || tin.litres + 1e-9 < o.litres) return;
  const m = matchOf(tin.hex, o.hex);
  if (m < (o.legendary ? LEGENDARY_MIN : MIN_MATCH)) return;
  tin.litres = round2(tin.litres - o.litres);
  if (tin.litres <= 0.04) state.shelf = state.shelf.filter(t => t.id !== tinId);
  completeOrder(o, m);
}

/** Nearly broke and the customer at the front needs a pigment you've run out of? The supplier drops some off. */
function rescueMissing() {
  if (state.coins >= 10) return false;
  const o = selected();
  if (!o || !isKnown(o)) return false;
  const counts = o.kind === 'primary' ? { [o.pigment]: 1 } : state.found[o.name].counts;
  const marks = splitLitres(counts, o.litres);
  const lacking = Object.keys(marks).filter(id => stockOf(id) + 1e-9 < marks[id]);
  if (!lacking.length) return false;
  lacking.forEach(id => { state.stock[id] = round2(Math.max(stockOf(id), marks[id]) + 0.5); });
  toast(`The supplier dropped off some ${lacking.map(pigName).join(' and ')} so you can finish this order.`, 'good');
  return true;
}

// ------------------------------------------------------------ helper
function helperServe() {
  helperNote = '';
  for (const o of helperLane()) {
    if (!isKnown(o)) continue;
    const counts = o.kind === 'primary' ? { [o.pigment]: 1 } : state.found[o.name].counts;
    const marks = splitLitres(counts, o.litres);
    const lacking = Object.keys(marks).find(id => stockOf(id) + 1e-9 < marks[id]);
    if (lacking) { helperNote = `Out of ${pigName(lacking)}`; continue; }
    const q = o.kind === 'primary' ? 1 : state.found[o.name].quality;
    if (o.legendary && q < LEGENDARY_MIN) { helperNote = 'Legendary orders need your own hands'; continue; }
    Object.entries(marks).forEach(([id, l]) => { state.stock[id] = round2(stockOf(id) - l); });
    helperNote = '';
    completeOrder(o, q, { who: 'Helper' });
    return true;
  }
  if (!helperNote) helperNote = 'Waiting for a customer';
  return false;
}

// ------------------------------------------------------------ views
function render() {
  if (bench) { bench.destroy(); bench = null; }
  if (mixer) { mixer.destroy(); mixer = null; }
  updateHud();
  const v = document.getElementById('view');
  ({ counter: renderCounter, lab: renderLab, supplies: renderSupplies, book: renderBook, upgrades: renderUpgrades }[tab])(v);
}

function go(t) {
  if (t === tab) return;
  if (bench) bench.reset();
  tab = t;
  render();
}

// ---- shop (counter + workbench)
function customerHTML(o, i) {
  const known = isKnown(o);
  const q = o.kind === 'primary' ? 1 : (known ? state.found[o.name].quality : 1);
  const front = i === 0;
  const price = known ? `${orderPay(o, q)}` : `up to ${orderPay(o, 1)}`;
  return `
    <div class="cust${front ? ' front' : ' waiting'} rar-${rarityOf(o).id}" data-cust="${o.id}" ${front ? 'aria-current="true"' : ''}>
      <div class="bubble">
        <span class="sw" style="--c:${o.hex}" role="img" aria-label="Wanted colour"></span>
        <span class="b-text"><b>${known ? esc(o.name) : '? New colour'}</b>
        <small>${L(o.litres)} L · ${price} ${coinSVG(12)}</small></span>
        <em class="tag r-${rarityOf(o).id}">${rarityOf(o).label}</em>
        ${front ? `<p class="says">${esc(sayFor(o, known))}</p>` : ''}
      </div>
      <div class="who" role="img" aria-label="${front ? 'At the counter' : 'Waiting, number ' + (i + 1)}">${customerSVG(o.seed, front ? 7 : 5)}</div>
      ${front
        ? `<div class="cust-btns"><span class="ribbon">At the counter</span><button type="button" class="btn sm" data-act="turn" data-order="${o.id}" title="Send this customer away. It is always free.">Not today</button>${state.helper && known ? `<button type="button" class="btn sm" data-act="give" data-order="${o.id}">Hand to helper</button>` : ''}</div>`
        : `<span class="pos">#${i + 1}</span>`}
    </div>`;
}

function helperCustomerHTML(o) {
  return `
    <div class="cust waiting small rar-${rarityOf(o).id}">
      <div class="bubble"><span class="sw sm" style="--c:${o.hex}"></span><span class="b-text"><b>${esc(o.name)}</b><small>${L(o.litres)} L · ${orderPay(o, state.found[o.name]?.quality ?? 1)} ${coinSVG(12)}</small></span></div>
      <div class="who" role="img" aria-label="Waiting for the helper">${customerSVG(o.seed, 4)}</div>
      <button type="button" class="btn sm ghost" data-act="take" data-order="${o.id}">Take it myself</button>
    </div>`;
}

function shelfHTML() {
  const o = selected();
  const slots = shelfSlots();
  let html = '';
  for (let i = 0; i < slots; i++) {
    const t = state.shelf[i];
    if (!t) { html += `<div class="tin empty">${tinSVG('#ccc', 4, true)}<small>empty</small></div>`; continue; }
    let extra = '', cls = '';
    if (o) {
      const m = matchOf(t.hex, o.hex);
      if (t.litres + 1e-9 >= o.litres && m >= (o.legendary ? LEGENDARY_MIN : MIN_MATCH)) { cls = ' ok'; extra = `<b>${Math.round(m * 100)}%</b>`; }
    }
    html += `<button type="button" class="tin${cls}" data-act="tin" data-tin="${t.id}" ${cls ? '' : 'disabled'} aria-label="${esc(t.name)}, ${L(t.litres)} litres${cls ? ', tap to serve the current customer with it' : ''}">${tinSVG(t.hex, 4)}<small>${esc(t.name)}<br>${L(t.litres)} L</small>${extra}</button>`;
  }
  return html;
}

function bottlesHTML() {
  return PIGMENTS.filter(p => state.owned.includes(p.id)).map(p => {
    const s = stockOf(p.id);
    return `<div class="bottle${s < 1 ? ' low' : ''}">${bottleSVG(p.hex, s / STOCK_MAX, 4)}<small>${p.name}<br><b>${L(s)} L</b></small></div>`;
  }).join('');
}

function renderCounter(v) {
  v.innerHTML = `
    <section class="scene" aria-label="Your paint shop">
      <div class="wall">
        <div class="wall-top" aria-hidden="true">
          <div class="decor">${windowSVG(5)}</div>
          <div class="signboard"><span>Pigment &amp; Co.</span><small>Paint shop</small></div>
          <div class="decor">${clockSVG(4)}${plantSVG(5)}</div>
        </div>
        <div class="shelf"><div class="shelf-items" id="bottles" aria-label="Pigment stock"></div><div class="plank"></div></div>
        <div class="shelf"><div class="shelf-label">Your shelf <button type="button" class="info" data-act="info" data-info="shelf" aria-label="What is the shelf for?">i</button></div><div class="shelf-items" id="tins" aria-label="Leftover tins"></div><div class="plank"></div></div>
      </div>
      <div class="counters${state.helper ? ' two' : ''}">
        <div class="counter"><h2 class="sign" id="line-sign">Your line</h2><div class="custs" id="line"></div><div class="cat" aria-hidden="true">${catSVG(5)}</div></div>
        ${state.helper ? '<div class="counter alt"><h2 class="sign">Helper\'s line</h2><div class="custs" id="hline"></div></div>' : ''}
      </div>
    </section>
    <section class="bench-panel" aria-label="Workbench">
      <div class="helper-bar" id="helper-bar" hidden></div>
      <div id="bench"></div>
    </section>`;
  bench = createBench(document.getElementById('bench'), {
    changed: () => { emit(); },
    onServe: serveFromBench
  });
  refreshScene();
}

function refreshScene() {
  if (tab !== 'counter') return;
  const line = mine();
  selectedId = line[0]?.id ?? null;
  const set = (id, html) => { const el = document.getElementById(id); if (el) el.innerHTML = html; };
  set('line', line.map(customerHTML).join('') || '<p class="empty-note">Quiet in here. The bell above the door will ring soon.</p>');
  const sign = document.getElementById('line-sign');
  if (sign) sign.textContent = line.length > 1 ? `Your line (${line.length} waiting)` : 'Your line';
  set('hline', helperLane().map(helperCustomerHTML).join('') || '<p class="empty-note">No customers for the helper yet.</p>');
  set('tins', shelfHTML());
  set('bottles', bottlesHTML());
  renderHelperBar();
  if (bench) bench.setOrder(selected());
}

function renderHelperBar() {
  const el = document.getElementById('helper-bar');
  if (!el) return;
  el.hidden = !state.helper;
  if (!state.helper) return;
  const pct = Math.min(100, (helperT / helperSecs()) * 100);
  if (!el.dataset.built) {
    el.dataset.built = '1';
    el.innerHTML = `${helperSVG(4)}<div class="hb-main"><b>Your helper</b><small id="hb-note"></small><div class="track"><i class="fill" id="hb-fill"></i></div></div>
      <label class="switch"><input type="checkbox" id="hb-on"> Working</label>`;
  }
  el.querySelector('#hb-on').checked = state.helperOn;
  el.querySelector('#hb-fill').style.width = `${pct}%`;
  el.querySelector('#hb-note').textContent = !state.helperOn ? 'Resting' : helperNote || 'Mixing your known recipes';
}

// ---- lab
function labTargetHTML() {
  const fresh = mine().filter(o => !isKnown(o));
  return `
    <div class="lab-pick" role="group" aria-label="What to match">
      <span class="lab-label">Matching:</span>
      ${fresh.map(o => `<button type="button" class="btn pick${labTarget?.orderId === o.id ? ' on' : ''}" data-act="lab-order" data-order="${o.id}"><span class="sw sm" style="--c:${o.hex}"></span>New colour · ${L(o.litres)} L</button>`).join('')}
      <button type="button" class="btn pick${!labTarget ? ' on' : ''}" data-act="lab-free">Free mix</button>
      ${labTarget && !labTarget.orderId ? `<span class="btn pick on static"><span class="sw sm" style="--c:${labTarget.hex}"></span>Refining ${esc(labTarget.name)}</span>` : ''}
    </div>`;
}

function renderLab(v) {
  v.innerHTML = `
    <section class="lab">
      ${labTargetHTML()}
      <div class="lab-grid">
        <div class="lab-target card" id="lab-target"></div>
        <div class="card lab-mix"><h2>Test dish</h2><div id="mixer-root"></div></div>
        <div class="card lab-side">
          <h2>Colour lens</h2>
          <div id="lab-hints" class="hints" aria-live="polite"></div>
          <div class="save-box" id="save-box"></div>
        </div>
      </div>
    </section>`;
  mixer = createMixer(document.getElementById('mixer-root'), {
    capacity: CAPACITY,
    getTarget: () => labTarget?.hex || null,
    onChange: () => updateLab()
  });
  if (labTarget?.load) { mixer.setCounts(labTarget.load); labTarget.load = null; }
  updateLab();
}

function updateLab() {
  const tgt = document.getElementById('lab-target');
  if (!tgt || !mixer) return;
  const hex = mixer.getHex();
  const counts = mixer.getCounts();
  const known = labTarget && state.found[labTarget.name];
  if (labTarget) {
    const ideal = BY_NAME.get(labTarget.name)?.recipe;
    tgt.innerHTML = `<h2>Wanted colour</h2><span class="sw big" style="--c:${labTarget.hex}" role="img" aria-label="Wanted colour"></span>
      <p><b>${known || labTarget.refine ? esc(labTarget.name) : '???'}</b></p>
      ${known ? `<p class="small">Saved recipe: ${Math.round(known.quality * 100)}% match</p>` : '<p class="small">Mix this colour and save the recipe at 85% or better.</p>'}`;
    const hints = lensHints({ counts, targetHex: labTarget.hex, ideal, capacity: CAPACITY });
    document.getElementById('lab-hints').innerHTML = state.lens
      ? hints.map(h => `<p>${esc(h)}</p>`).join('') || '<p class="small">Add a pigment to get hints.</p>'
      : '<p class="small">You haven\'t bought a colour lens yet. Buy one in Upgrades for hints on which way to go. For now, watch the match meter.</p>';
  } else {
    tgt.innerHTML = '<h2>Free mix</h2><p>Mix anything you like. When it lands within reach of a named colour (85% or better), you can save the recipe.</p>';
    document.getElementById('lab-hints').innerHTML = '<p class="small">The colour lens helps when you are matching a specific colour.</p>';
  }
  // save box
  let best = null, label = 'Save recipe', can = false, msg = '';
  if (hex) {
    if (labTarget) best = { name: labTarget.name, hex: labTarget.hex, q: matchOf(hex, labTarget.hex) };
    else {
      const { color, dE } = nearestColor(hexToOklab(hex));
      best = { name: color.name, hex: color.hex, q: matchFromDelta(dE) };
    }
    const prev = state.found[best.name];
    if (best.q < SAVE_MIN) msg = labTarget ? `At ${Math.round(best.q * 100)}%. You need ${Math.round(SAVE_MIN * 100)}% to save.` : 'Not close to a named colour yet.';
    else if (prev && best.q <= prev.quality + 0.0005) msg = `Your saved recipe (${Math.round(prev.quality * 100)}%) is just as good.`;
    else { can = true; label = prev ? `Save better recipe (${Math.round(prev.quality * 100)}% to ${Math.round(best.q * 100)}%)` : `Save recipe${labTarget ? '' : ': ' + best.name} (${Math.round(best.q * 100)}%)`; }
  } else msg = 'Add some pigment to start.';
  document.getElementById('save-box').innerHTML = `<button type="button" class="btn primary" data-act="save-recipe" ${can ? '' : 'disabled'}>${esc(label)}</button>${msg ? `<p class="small">${esc(msg)}</p>` : ''}`;
}

function saveRecipe() {
  if (!mixer) return;
  const hex = mixer.getHex(), counts = mixer.getCounts();
  if (!hex) return;
  let t = labTarget;
  if (!t) { const { color } = nearestColor(hexToOklab(hex)); t = { name: color.name, hex: color.hex }; }
  const q = matchOf(hex, t.hex);
  if (q < SAVE_MIN) return;
  const prev = state.found[t.name];
  if (prev && q <= prev.quality + 0.0005) return;
  state.found[t.name] = { counts, quality: q, at: Date.now() };
  sfx.discover();
  toast(prev ? `Recipe improved: ${t.name} (${Math.round(q * 100)}%)` : `Discovered ${t.name}! (${Math.round(q * 100)}%)`, 'good');
  emit();
  if (state.paidOff && bookDone() && !state.masterShown) { masterEnding(); }
  if (labTarget?.orderId && !prev) {
    const id = labTarget.orderId;
    labTarget = null;
    tab = 'counter'; render();
  } else updateLab();
}

// ---- supplies
function renderSupplies(v) {
  const rows = PIGMENTS.map(p => {
    if (!state.owned.includes(p.id)) return `<div class="srow locked"><span class="blob">${blobSVG(p.hex, 5)}</span><div class="s-main"><div class="s-title"><b>${p.name}</b><span class="s-price">Locked. Unlock it in Upgrades (${money(p.unlock)} coins).</span></div></div></div>`;
    const s = stockOf(p.id), room = STOCK_MAX - s;
    const btn = (n, label) => {
      const q = Math.min(n, room);
      const cost = Math.ceil(q * p.price);
      return `<button type="button" class="btn sm" data-act="buy" data-id="${p.id}" data-qty="${n}" ${q < 0.1 || state.coins < cost ? 'disabled' : ''}>${label}${q >= 0.1 ? ` · ${cost} ${coinSVG(13)}` : ''}</button>`;
    };
    return `<div class="srow">
      <span class="blob">${blobSVG(p.hex, 5)}</span>
      <div class="s-main"><div class="s-title"><b>${p.name}</b><span class="s-price">${p.price} ${coinSVG(13)} per litre</span></div>
        <div class="track" aria-hidden="true"><i class="fill" style="width:${(s / STOCK_MAX) * 100}%"></i></div>
        <small>${L(s)} of ${STOCK_MAX} L</small></div>
      <div class="s-btns">${btn(1, '+1 L')}${btn(5, '+5 L')}${btn(STOCK_MAX, 'Fill up')}</div>
    </div>`;
  }).join('');
  v.innerHTML = `<section class="card wide"><h2>Supplies</h2><p class="small">Pigments are sold by the litre. Every order uses paint from your stock, so keep an eye on the bottles.</p><div class="slist">${rows}</div></section>`;
}

function buy(id, qty) {
  const p = PIGMENT_BY_ID[id];
  const q = round2(Math.min(qty, STOCK_MAX - stockOf(id)));
  const cost = Math.ceil(q * p.price);
  if (q < 0.1 || state.coins < cost) return;
  state.coins -= cost;
  state.stock[id] = round2(stockOf(id) + q);
  sfx.click();
  emit();
}

// ---- book
function renderBook(v) {
  const found = COLORS.filter(c => state.found[c.name]);
  const groups = FAMILIES.map(f => {
    const all = COLORS.filter(c => c.family === f);
    const mine = all.filter(c => state.found[c.name]);
    const unseen = all.length - mine.length;
    if (!all.length) return '';
    return `<section class="family"><h3>${f} <small>${mine.length}/${all.length}</small></h3>
      <div class="cards">${mine.map(c => {
        const q = state.found[c.name].quality;
        return `<button type="button" class="ccard" data-act="card" data-name="${esc(c.name)}" style="--c:${c.hex}"><span class="cn">${esc(c.name)}</span><span class="cq">${q >= 0.97 ? '★ ' : ''}${Math.round(q * 100)}%</span></button>`;
      }).join('')}${unseen ? `<span class="chip-unseen" aria-label="${unseen} undiscovered">${'?'.repeat(Math.min(unseen, 1))} ${unseen} to find</span>` : ''}</div></section>`;
  }).join('');
  v.innerHTML = `<section class="card wide"><h2>Colour book <small>${found.length} of ${COLORS.length} found</small></h2>
    ${lockedCount() ? `<p class="small">${lockedCount()} colours need a pigment you haven't unlocked yet.</p>` : ''}
    <p class="small">Tap a colour to see its recipe, or to improve it in the lab. A ★ means the recipe is at least 97% accurate.</p>${groups}</section>`;
}

function cardDialog(name) {
  const c = BY_NAME.get(name), f = state.found[name];
  if (!c || !f) return;
  dialog(`<div class="card-d"><span class="sw big" style="--c:${c.hex}"></span>
    <h2>${esc(c.name)}</h2><p class="small">${c.family} · ${TIER_LABEL[c.tier] || ''} · ${c.hex.toUpperCase()}</p>
    <p>Your recipe (${Math.round(f.quality * 100)}% match):</p>
    <p class="recipe-line">${esc(describeRecipe(f.counts))}</p>
    <div class="d-actions"><button type="button" class="btn" data-act="close">Close</button><button type="button" class="btn primary" data-act="refine" data-name="${esc(name)}">Improve it in the lab</button></div></div>`);
}

// ---- upgrades
function pips(level, max) { return `<span class="pips" role="img" aria-label="Level ${level} of ${max}">${Array.from({ length: max }, (_, i) => `<i class="${i < level ? 'on' : ''}"></i>`).join('')}</span>`; }
function upCard({ title, level, max, text, cost, key, extra = '', done = 'Max level' }) {
  const can = cost !== null && state.coins >= cost;
  return `<div class="up"><div class="up-head"><b>${title}</b>${max ? pips(level, max) : ''}</div><p class="small">${text}</p>${extra}
    ${cost === null ? `<span class="maxed">${done}</span>` : `<button type="button" class="btn primary" data-act="up" data-up="${key}" ${can ? '' : 'disabled'}>Buy · ${money(cost)} coins</button>`}</div>`;
}

function renderUpgrades(v) {
  const lens = state.lens;
  const spd = state.helperSpeed;
  const shelfNext = SHELF.levels[state.shelfLevel];
  const premium = PIGMENTS.filter(p => !p.basic);
  const cap = maxPayable();
  const pay = (n) => `<button type="button" class="btn" data-act="pay" data-amt="${n}" ${cap <= 0 || (n !== 'all' && n > cap) ? 'disabled' : ''}>Pay ${n === 'all' ? `all you can${cap > 0 ? ' (' + money(cap) + ')' : ''}` : n}</button>`;
  v.innerHTML = `
    <section class="up-grid">
      <div class="card loan-card">
        <h2>Shop loan</h2>
        <p>You took over the shop with a loan. Pay it back whenever you like. There's no interest and no deadline.</p>
        <div class="loan-big"><b>${money(state.debt)}</b> coins left <i class="loanbar big"><u style="width:${Math.round((1 - state.debt / START_DEBT) * 100)}%"></u></i></div>
        <div class="d-actions">${pay(100)}${pay(500)}${pay('all')}</div>
        <p class="small">Payments always leave ${RESERVE} coins spare, so you can still buy paint.</p>
        ${state.debt <= 0 ? '<p class="good-note">The loan is cleared. The shop is all yours.</p>' : ''}
      </div>
      ${upCard({ title: 'Colour lens', level: lens, max: 4, text: lens ? LENS.slice(0, lens).map(l => l.text).join(' ') : 'Hints for the lab. None yet.', cost: lens < 4 ? LENS[lens].cost : null, key: 'lens', extra: lens < 4 ? `<p class="small next">Next: ${LENS[lens].text}</p>` : '' })}
      ${!state.helper
        ? upCard({ title: 'Hire a helper', level: 0, max: 0, text: 'Mixes orders for colours you already know, on their own. Slow at first. Uses your saved recipes, so a better recipe means better pay.', cost: HELPER.hire, key: 'hire' })
        : upCard({ title: 'Helper speed', level: spd, max: 4, text: `Your helper takes ${helperSecs()} seconds per order.`, cost: spd < 4 ? HELPER.speeds[spd].cost : null, key: 'speed', extra: spd < 4 ? `<p class="small next">Next: ${HELPER.speeds[spd].secs} seconds per order.</p>` : '' })}
      ${upCard({ title: 'Shelf space', level: state.shelfLevel, max: 5, text: `Leftover tins you can keep: ${shelfSlots()}.`, cost: shelfNext ? shelfNext.cost : null, key: 'shelf', extra: shelfNext ? `<p class="small next">Next: ${shelfNext.slots} tins.</p>` : '' })}
      <div class="card wide"><h2>Pigment sellers</h2><p class="small">Unlock new pigments, then buy them by the litre in Supplies. You need them for fancier colours.</p>
        <div class="seller-row">${premium.map(p => {
          const own = state.owned.includes(p.id);
          return `<div class="seller"><span class="blob big">${blobSVG(p.hex, 7)}</span><b>${p.name}</b><small>${p.price} ${coinSVG(13)} per litre</small>${own ? '<span class="maxed">Unlocked</span>' : `<button type="button" class="btn primary" data-act="unlock" data-id="${p.id}" ${state.coins >= p.unlock ? '' : 'disabled'}>${money(p.unlock)} coins</button>`}</div>`;
        }).join('')}</div></div>
    </section>`;
}

function buyUpgrade(key) {
  const spend = c => { if (state.coins < c) return false; state.coins -= c; return true; };
  if (key === 'lens' && state.lens < 4 && spend(LENS[state.lens].cost)) state.lens += 1;
  else if (key === 'hire' && !state.helper && spend(HELPER.hire)) { state.helper = true; helperT = 0; }
  else if (key === 'speed' && state.helper && state.helperSpeed < 4 && spend(HELPER.speeds[state.helperSpeed].cost)) state.helperSpeed += 1;
  else if (key === 'shelf' && state.shelfLevel < 5 && spend(SHELF.levels[state.shelfLevel].cost)) state.shelfLevel += 1;
  else return;
  sfx.discover();
  emit(); render();
}

function payLoan(amt) {
  const cap = maxPayable();
  const n = amt === 'all' ? cap : Math.min(Number(amt), cap);
  const pay = Math.floor(n);
  if (pay <= 0) return;
  state.coins -= pay; state.debt -= pay;
  sfx.coin();
  const cleared = state.debt <= 0 && !state.paidOff;
  if (cleared) state.paidOff = true;
  emit(); render();
  if (cleared) loanEnding();
}

const bookDone = () => foundCount() >= COLORS.length;

function loanEnding() {
  if (bookDone()) { masterEnding(); return; }
  dialog(`<h2>Loan cleared!</h2><p>The shop is all yours. Customers served: <b>${state.served}</b>. Colours found: <b>${foundCount()}</b> of ${COLORS.length}.</p>
    <p>You can finish here, or keep going to find every colour. If you keep going, most customers will ask for colours you haven't found yet.</p>
    <div class="d-actions"><button type="button" class="btn" data-act="finish">Finish the game</button><button type="button" class="btn primary" data-act="hunt">Keep finding colours</button></div>`);
}

function masterEnding() {
  state.masterShown = true; state.ended = true; emit();
  dialog(`<h2>Master colourist</h2><p>The loan is paid and all <b>${COLORS.length}</b> colours are in your book. You've done everything there is to do in this shop.</p>
    <p>Customers served: <b>${state.served}</b>. Thanks for playing!</p>
    <div class="d-actions"><button type="button" class="btn primary" data-act="close">Close</button></div>`);
}

function finishDialog() {
  state.ended = true; emit();
  dialog(`<h2>The shop is yours</h2><p>You paid off the loan and served <b>${state.served}</b> customers. Colours found: <b>${foundCount()}</b> of ${COLORS.length}.</p>
    <p class="small">You can keep playing any time: open Settings and choose "Keep finding colours".</p>
    <div class="d-actions"><button type="button" class="btn primary" data-act="close">Close</button></div>`);
}

// ---- info popups
const INFO = {
  extra: ['Extra for the shelf', `<p>Make more than the customer ordered, in exactly the same mix, and the spare paint is stored in a tin on your shelf.</p>
    <p>A later customer who wants a matching colour can be served straight from the tin. Or, when you pour another order, tap a tin under <b>From the shelf</b> to use it, so there's less to mix.</p>
    <p class="small">You need a free shelf slot. Only the extra you plan counts: if you overshoot a pigment, the surplus is lost.</p>`],
  shelf: ['Your shelf', `<p>The shelf holds tins of leftover paint made with <b>Extra for the shelf</b>. A tin glows when it can fill the customer at the front of the line. Tap it to serve them straight away.</p>
    <p>If a tin isn't a close match for the colour it was made for, it's labelled <b>Leftover mix</b>. You can still use it for any order it matches well.</p>
    <p class="small">Shelf space is limited. Buy more in Upgrades.</p>`]
};
function infoDialog(key) {
  const [title, body] = INFO[key] || ['', ''];
  dialog(`<h2>${title}</h2>${body}<div class="d-actions"><button type="button" class="btn primary" data-act="close">Got it</button></div>`);
}

// ---- settings / intro
function settingsDialog() {
  dialog(`<h2>Settings</h2>
    <label class="check"><input type="checkbox" data-set="mute" ${state.mute ? 'checked' : ''}> Mute sounds</label>
    ${state.paidOff && !state.hunt ? '<div class="d-actions left"><button type="button" class="btn" data-act="hunt">Keep finding colours</button></div>' : ''}
    <div class="d-actions"><button type="button" class="btn" data-act="intro">How to play</button><button type="button" class="btn danger" data-act="reset">Erase my save</button><button type="button" class="btn primary" data-act="close">Done</button></div>`);
}
function introDialog() {
  dialog(`<h2>Welcome to your paint shop</h2>
    <ol class="how">
      <li><b>Serve the line.</b> Customers queue up. You serve whoever is at the front: pour each pigment up to its mark, or turn them away to move on.</li>
      <li><b>Discover.</b> A <em>New</em> colour has no recipe yet. The <b>Lab</b> is your test dish: work out a recipe for a new colour before it reaches the front of the line, or just play around to discover colours on your own. Anything within 85% of a named colour can be saved.</li>
      <li><b>Get paid for accuracy.</b> You earn a multiple of the paint's cost: more the closer your match is, and more again for rarer customers.</li>
      <li><b>Restock and grow.</b> Buy paint in Supplies. Spend profits on a helper, a colour lens, and shelf space. Extra paint you make on purpose goes on the shelf; any overshoot is lost.</li>
      <li><b>Pay off the loan.</b> It has no interest and no deadline.</li>
    </ol>
    <div class="d-actions"><button type="button" class="btn primary" data-act="close" data-intro="1">Open the shop</button></div>`);
}

// ------------------------------------------------------------ events
function onClick(e) {
  const t = e.target.closest('[data-act],[data-tab]');
  if (!t) return;
  if (t.dataset.tab && !t.dataset.act) { sfx.click(); go(t.dataset.tab); return; }
  const a = t.dataset.act;
  switch (a) {
    case 'goto': go(t.dataset.tab); break;
    case 'give': { const o = orderById(Number(t.dataset.order)); if (o && isKnown(o) && helperLane().length < HELPER_LINE_MAX) { o.lane = 'helper'; sfx.click(); emit(); } else toast("The helper's line is full.", 'bad'); break; }
    case 'take': { const o = orderById(Number(t.dataset.order)); if (o) { o.lane = 'you'; sfx.click(); emit(); } break; }
    case 'turn': removeOrder(Number(t.dataset.order)); sfx.undo(); arrivalIn = Math.min(arrivalIn, 4); emit(); break;
    case 'tin': serveFromTin(Number(t.dataset.tin)); break;
    case 'test': {
      const o = orderById(Number(t.dataset.order));
      if (o) { labTarget = { name: o.name, hex: o.hex, orderId: o.id }; go('lab'); }
      break;
    }
    case 'lab-order': { const o = orderById(Number(t.dataset.order)); if (o) { labTarget = { name: o.name, hex: o.hex, orderId: o.id }; render(); } break; }
    case 'lab-free': labTarget = null; render(); break;
    case 'save-recipe': saveRecipe(); break;
    case 'buy': buy(t.dataset.id, Number(t.dataset.qty)); break;
    case 'up': buyUpgrade(t.dataset.up); break;
    case 'hire': buyUpgrade('hire'); break;
    case 'unlock': {
      const p = PIGMENT_BY_ID[t.dataset.id];
      if (p && !state.owned.includes(p.id) && state.coins >= p.unlock) { state.coins -= p.unlock; state.owned.push(p.id); state.stock[p.id] = stockOf(p.id) + 2; sfx.discover(); toast(`${p.name} unlocked, with 2 L to get you started.`, 'good'); emit(); render(); }
      break;
    }
    case 'pay': payLoan(t.dataset.amt); break;
    case 'info': infoDialog(t.dataset.info); break;
    case 'finish': closeDialog(); finishDialog(); break;
    case 'hunt': state.hunt = true; state.ended = false; emit(); closeDialog(); toast('Most customers will now ask for colours you have not found.', 'good'); break;
    case 'card': cardDialog(t.dataset.name); break;
    case 'refine': {
      const f = state.found[t.dataset.name], c = BY_NAME.get(t.dataset.name);
      labTarget = { name: c.name, hex: c.hex, refine: true, load: f.counts };
      closeDialog(); tab = 'lab'; render();
      break;
    }
    case 'settings': settingsDialog(); break;
    case 'intro': introDialog(); break;
    case 'reset': if (confirm('Erase your whole save and start again?')) { resetAll(); closeDialog(); startFresh(); } break;
    case 'close': if (t.dataset.intro) { state.seenIntro = true; emit(); } closeDialog(); break;
    default: break;
  }
}

function onChangeEvt(e) {
  if (e.target.dataset.set === 'mute') { state.mute = e.target.checked; emit(); }
  if (e.target.id === 'hb-on') {
    state.helperOn = e.target.checked;
    if (!state.helperOn) state.orders.forEach(o => { if (laneOf(o) === 'helper') o.lane = 'you'; });
    emit(); renderHelperBar();
  }

}

function startFresh() {
  selectedId = null; labTarget = null; tab = 'counter'; helperT = 0; helperNote = '';
  fillStart();
  arrivalIn = 12;
  render();
  if (!state.seenIntro) introDialog();
}

let last = 0;
function loop(now) {
  const dt = Math.min(2, (now - last) / 1000); last = now;
  if (document.hidden) return;
  let changed = false;
  arrivalIn -= dt;
  if (arrivalIn <= 0) {
    arrivalIn = 10 + Math.random() * 8;
    if (arrive()) changed = true;
  }
  if (state.helper && state.helperOn) {
    helperT += dt;
    if (helperT >= helperSecs()) {
      helperT = 0;
      if (helperServe()) changed = true; else helperT = Math.max(0, helperSecs() - 6);
    }
    if (tab === 'counter') renderHelperBar();
  }
  if (state.coins < 10 && tab === 'counter' && rescueMissing()) changed = true;
  if (changed) { emit(); } else if (tab === 'counter') { bench && bench.refreshStock(); }
}

export function start() {
  shell();
  app.addEventListener('click', onClick);
  app.addEventListener('change', onChangeEvt);
  document.getElementById('dlg').addEventListener('click', e => { if (e.target.id === 'dlg') closeDialog(); });
  onChange(() => { updateHud(); if (tab === 'counter') refreshScene(); else if (tab === 'supplies') renderSupplies(document.getElementById('view')); else if (tab === 'upgrades') renderUpgrades(document.getElementById('view')); });
  document.addEventListener('keydown', e => {
    if (e.target.closest('input,textarea,dialog')) return;
    const n = Number(e.key);
    if (n >= 1 && n <= TABS.length) go(TABS[n - 1][0]);
  });
  fillStart();
  render();
  if (!state.seenIntro) introDialog();
  setInterval(() => loop(performance.now()), 1000);
  last = performance.now();
}
