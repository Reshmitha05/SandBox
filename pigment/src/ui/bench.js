import { PIGMENT_BY_ID } from '../engine/pigments.js';
import { mixHex, mixHexes, matchOf } from '../engine/mix.js';
import { state, stockOf, round2, shelfSlots } from '../game/state.js';
import { isKnown } from '../game/orders.js';
import { orderPay, rating, splitLitres, MIN_MATCH, LEGENDARY_MIN, rarityOf } from '../game/economy.js';
import { bucketSVG, coinSVG, blobSVG } from './art.js';
import { sfx } from './audio.js';

const UNIT = 0.05, RATE = 1.4;
const L = n => (Math.round(n * 100) / 100).toFixed(2);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const minFor = o => (o.legendary ? LEGENDARY_MIN : MIN_MATCH);

/** The workbench: pour each pigment up to its mark (or take paint from a shelf tin), then serve the customer. */
export function createBench(root, api) {
  let order = null, known = false, poured = {}, extra = 0, marks = {}, hold = null, tinUse = {};

  const recipeFor = o => (o.kind === 'primary' ? { [o.pigment]: 1 } : state.found[o.name]?.counts);
  const total = () => Object.values(poured).reduce((a, b) => a + b, 0);
  const tinTotal = () => Object.values(tinUse).reduce((a, b) => a + b, 0);
  const need = () => Math.max(0, round2(order.litres - tinTotal()));
  const tol = id => Math.max(0.08, marks[id] * 0.05);
  const tinById = id => state.shelf.find(t => t.id === Number(id));
  const eligibleTins = () => state.shelf.filter(t => t.litres >= 0.1 && matchOf(t.hex, order.hex) >= 0.8);

  function refund() {
    for (const [id, v] of Object.entries(poured)) state.stock[id] = round2(stockOf(id) + v);
    poured = {};
  }

  function plan() {
    const batch = need() + extra;
    marks = batch > 0.04 ? splitLitres(recipeFor(order), batch) : {};
    poured = {};
  }

  function setOrder(o) {
    const k = o ? isKnown(o) : false;
    if (o && order && o.id === order.id && k === known) return;
    if (Object.keys(poured).length) { refund(); api.changed(); }
    order = o; known = k; extra = 0; poured = {}; tinUse = {};
    if (order && known) plan();
    render();
  }

  function payBox() {
    const r = rarityOf(order);
    return `<div class="paybox" aria-live="polite"><small>${r.label} customer · ×${r.mult} on top of accuracy</small><b id="pay-now"></b></div>`;
  }

  function render() {
    stop();
    if (!order) {
      root.innerHTML = '<div class="bench-empty"><p>Nobody is waiting. Customers will walk in soon.</p></div>';
      return;
    }
    if (!known) {
      root.innerHTML = `
        <div class="bench-empty">
          <span class="sw big" style="--c:${order.hex}" role="img" aria-label="Wanted colour"></span>
          <div>
            <h3>${esc(order.litres)} L of a colour you haven't mixed before</h3>
            <p>You don't have a recipe yet. Experiment in the lab and save it at 85% or better, then mix the batch here. Or turn the customer away to move the line along.</p>
            <p class="small">${rarityOf(order).label} customer. Up to ${orderPay(order, 1)} ${coinSVG(14)} for this order if you match it perfectly.</p>
            <div class="d-actions left"><button type="button" class="btn primary" data-act="test" data-order="${order.id}">Test it in the lab</button>
            <button type="button" class="btn" data-act="turn" data-order="${order.id}">Not today</button></div>
          </div>
        </div>`;
      return;
    }
    const ids = Object.keys(marks);
    const tins = eligibleTins();
    root.innerHTML = `
      <div class="bench-head">
        <span class="sw" style="--c:${order.hex}" role="img" aria-label="Wanted colour"></span>
        <div><h3>${esc(order.name)}</h3><small>${order.litres} L wanted</small></div>
        <div class="extra"><small>Extra for the shelf <button type="button" class="info" data-act="info" data-info="extra" aria-label="What is extra for the shelf?">i</button></small>
          <span><button type="button" class="btn sm" data-b="extra-" aria-label="Less extra">-</button>
          <b id="extra-val">${extra ? '+' + extra + ' L' : 'none'}</b>
          <button type="button" class="btn sm" data-b="extra+" aria-label="More extra">+</button></span>
        </div>
      </div>
      ${tins.length ? `<div class="tin-pick" role="group" aria-label="Take paint from the shelf">
        <span class="lab-label">From the shelf:</span>
        ${tins.map(t => `<button type="button" class="btn pick sm${tinUse[t.id] ? ' on' : ''}" data-b="tin" data-tin="${t.id}" aria-pressed="${Boolean(tinUse[t.id])}"><span class="sw sm" style="--c:${t.hex}"></span>${esc(t.name)} · ${L(t.litres)} L · ${Math.round(matchOf(t.hex, order.hex) * 100)}%</button>`).join('')}
      </div>` : ''}
      <div class="bench-body">
        <div class="rows">
          ${ids.length ? ids.map(id => `
            <div class="prow" data-row="${id}">
              <span class="blob">${blobSVG(PIGMENT_BY_ID[id].hex, 5)}</span>
              <div class="pr-main">
                <div class="pr-top"><b>${PIGMENT_BY_ID[id].name}</b><span class="amt" data-amt="${id}"></span></div>
                <div class="track" aria-hidden="true"><i class="fill" data-fill="${id}"></i><span class="tolz" data-tol="${id}"></span><span class="mark" data-mark="${id}"></span></div>
                <small class="stock" data-stock="${id}"></small>
              </div>
              <button type="button" class="pour" data-pour="${id}" aria-label="Hold to pour ${PIGMENT_BY_ID[id].name}">Hold to pour</button>
            </div>`).join('') : '<p class="covered">The tin from the shelf covers this whole order. Nothing to pour.</p>'}
        </div>
        <div class="bucket-col">
          <div id="bucket"></div>
          <p class="b-meter" id="b-meter" aria-live="polite"></p>
          <p class="warn" id="b-warn" hidden></p>
        </div>
      </div>
      <div class="bench-actions">
        <button type="button" class="btn" data-b="reset">Start over</button>
        <span class="grow"></span>
        ${payBox()}
        <button type="button" class="btn primary" data-b="serve" id="b-serve">Serve</button>
      </div>`;
    update();
  }

  function liquid() {
    const parts = Object.keys(tinUse).map(id => [tinById(id)?.hex, tinUse[id]]);
    const pt = total();
    if (pt > 0) parts.push([mixHex(poured), pt]);
    return mixHexes(parts);
  }

  function update() {
    if (!order || !known) return;
    const ids = Object.keys(marks);
    const max = id => Math.max(marks[id] * 1.5, marks[id] + 0.3);
    ids.forEach(id => {
      const p = poured[id] || 0, m = marks[id];
      const row = root.querySelector(`[data-row="${id}"]`);
      root.querySelector(`[data-fill="${id}"]`).style.width = `${Math.min(100, (p / max(id)) * 100)}%`;
      root.querySelector(`[data-mark="${id}"]`).style.left = `${(m / max(id)) * 100}%`;
      const tz = root.querySelector(`[data-tol="${id}"]`);
      tz.style.left = `${((m - tol(id)) / max(id)) * 100}%`; tz.style.width = `${(tol(id) * 2 / max(id)) * 100}%`;
      const ok = Math.abs(p - m) <= tol(id) + 1e-9;
      root.querySelector(`[data-amt="${id}"]`).textContent = `${L(p)} / ${L(m)} L${ok ? '  ✓' : p > m ? '  too much' : ''}`;
      row.classList.toggle('ok', ok); row.classList.toggle('over', p > m + tol(id));
      const short = m - p > stockOf(id) + 1e-9;
      root.querySelector(`[data-stock="${id}"]`).innerHTML = short
        ? `Not enough ${PIGMENT_BY_ID[id].name}: <button type="button" class="link" data-act="goto" data-tab="supplies">buy more</button>`
        : `On the shelf: ${L(stockOf(id))} L`;
      root.querySelector(`[data-pour="${id}"]`).disabled = stockOf(id) < UNIT - 1e-9;
    });
    const vol = total() + tinTotal();
    const hex = liquid();
    root.querySelector('#bucket').innerHTML = bucketSVG(hex, vol / Math.max(order.litres + extra, vol, 0.01));
    const m = hex ? matchOf(hex, order.hex) : 0;
    const enough = vol >= order.litres - 1e-9;
    const okToServe = enough && m >= minFor(order);
    root.querySelector('#b-meter').textContent = hex
      ? `${L(vol)} L ready · ${Math.round(m * 100)}% match · ${rating(m)}`
      : 'Hold a button to pour.';
    root.querySelector('#pay-now').innerHTML = hex && enough && m >= MIN_MATCH ? `Pays ${orderPay(order, m)} ${coinSVG(18)}` : `Up to ${orderPay(order, 1)} ${coinSVG(18)}`;
    const lost = Math.max(0, vol - order.litres - extra);
    const warn = root.querySelector('#b-warn');
    warn.hidden = !(lost > 0.04);
    warn.textContent = `${L(lost)} L over the plan will be lost.`;
    const serve = root.querySelector('#b-serve');
    serve.disabled = !okToServe;
    serve.title = enough && m < minFor(order) ? (order.legendary ? 'A legendary colour needs 93% or better.' : 'Too far off to sell. Start over.') : '';
    root.querySelector('#extra-val').textContent = extra ? `+${extra} L` : 'none';
    const free = state.shelf.length < shelfSlots();
    const touched = Object.keys(poured).length > 0;
    root.querySelectorAll('[data-b^="extra"]').forEach(b => { b.disabled = touched || (b.dataset.b === 'extra+' && (!free || extra >= 4)) || (b.dataset.b === 'extra-' && extra <= 0); });
    root.querySelectorAll('[data-b="tin"]').forEach(b => { b.disabled = touched; });
  }

  // ---- pouring ----
  let acc = 0, last = 0, raf = 0;
  function tick(now) {
    if (!hold) return;
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    // slow down as the bar nears its mark, so it's easy to stop in the green zone
    const rem = marks[hold] - (poured[hold] || 0);
    const rate = rem > 0.5 ? RATE : 0.3 + (RATE - 0.3) * (Math.max(0, rem) / 0.5);
    acc += rate * dt;
    let did = false;
    while (acc >= UNIT) {
      acc -= UNIT;
      if (stockOf(hold) < UNIT - 1e-9) { stop(); return; }
      state.stock[hold] = round2(stockOf(hold) - UNIT);
      poured[hold] = round2((poured[hold] || 0) + UNIT);
      did = true;
    }
    if (did) { update(); if (Math.random() < 0.35) sfx.plip(); }
    raf = requestAnimationFrame(tick);
  }
  function start(id) {
    if (hold || !order || !known) return;
    hold = id; acc = UNIT; last = performance.now();
    raf = requestAnimationFrame(tick);
  }
  function stop() {
    if (!hold) return;
    const id = hold; hold = null; cancelAnimationFrame(raf);
    const p = poured[id] || 0, m = marks[id];
    if (m !== undefined && p > 0 && Math.abs(p - m) <= tol(id) && p !== m) {
      const d = round2(m - p);
      if (d <= stockOf(id) + 1e-9) { state.stock[id] = round2(stockOf(id) - d); poured[id] = m; }
    }
    update(); api.changed();
  }

  root.addEventListener('pointerdown', e => {
    const b = e.target.closest('[data-pour]');
    if (!b || b.disabled || e.button > 0) return;
    e.preventDefault(); start(b.dataset.pour);
  });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(ev => root.addEventListener(ev, e => { if (ev !== 'pointerleave' || e.target.closest?.('[data-pour]')) stop(); }, true));
  root.addEventListener('keydown', e => {
    const b = e.target.closest('[data-pour]');
    if (b && (e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); start(b.dataset.pour); }
  });
  root.addEventListener('keyup', e => { if (e.key === ' ' || e.key === 'Enter') stop(); });
  root.addEventListener('contextmenu', e => { if (e.target.closest('[data-pour]')) e.preventDefault(); });

  root.addEventListener('click', e => {
    const b = e.target.closest('[data-b]');
    if (!b || !order || !known) return;
    const a = b.dataset.b;
    if (a === 'reset') { refund(); sfx.undo(); update(); api.changed(); }
    else if (a === 'extra+' || a === 'extra-') {
      extra = Math.max(0, Math.min(4, extra + (a === 'extra+' ? 0.5 : -0.5)));
      plan(); render();
    } else if (a === 'tin') {
      const t = tinById(b.dataset.tin);
      if (!t) return;
      if (tinUse[t.id]) delete tinUse[t.id];
      else {
        const amt = Math.min(t.litres, need());
        if (amt < 0.05) return;
        tinUse[t.id] = round2(amt);
      }
      sfx.click(); plan(); render();
    } else if (a === 'serve') {
      const vol = total() + tinTotal();
      const hex = liquid();
      const m = matchOf(hex, order.hex);
      if (vol < order.litres - 1e-9 || m < minFor(order)) return;
      const planned = Math.min(extra, Math.max(0, vol - order.litres));   // only the planned extra is kept; any overshoot is lost
      const left = round2(planned);
      const o = order, used = Object.entries(tinUse).map(([id, litres]) => ({ id: Number(id), litres }));
      poured = {}; tinUse = {};
      api.onServe({ order: o, match: m, hex, leftover: left > 0.04 ? left : 0, lost: round2(Math.max(0, vol - o.litres - left)), tins: used });
    }
  });

  return {
    setOrder,
    busyId: () => (order && (Object.keys(poured).length || tinTotal()) ? order.id : null),
    reset() { stop(); if (Object.keys(poured).length) { refund(); api.changed(); } },
    refreshStock() { update(); },
    destroy() { stop(); cancelAnimationFrame(raf); }
  };
}
