import { bowlSVG, blobSVG } from './art.js';
import { PIGMENTS, PIGMENT_BY_ID } from '../engine/pigments.js';
import { mixHex, matchOf, totalDrops, describeRecipe } from '../engine/mix.js';
import { rating } from '../game/economy.js';
import { state } from '../game/state.js';
import { sfx } from './audio.js';

export const CAPACITY = 24;
const fmt = n => (Math.round(n * 100) / 100).toString();

/**
 * The mixing bowl. Builds its DOM once and then only updates what changed,
 * so holding a pigment button isn't interrupted by re-rendering.
 * opts.getTarget(): hex of the colour to match, or null (free mix / hidden).
 */
export function createMixer(root, opts = {}) {
  let counts = {};
  const history = [];
  let holdTimer = null, repeat = null;

  root.innerHTML = `
    <div class="mixer">
      <div class="bowl-wrap">
        <div class="bowl" id="bowl" role="img" aria-label="Your mixing bowl is empty">${bowlSVG()}</div>
        <div class="bowl-meta">
          <div class="drops-bar" aria-hidden="true"><i id="drops-fill"></i></div>
          <p class="recipe" id="recipe" aria-live="polite">Empty bowl</p>
        </div>
      </div>
      <div class="meter" id="meter" hidden>
        <div class="meter-track"><i id="meter-fill"></i></div>
        <span id="meter-text" aria-live="polite"></span>
      </div>
      <div class="pigments" id="pigments" role="group" aria-label="Pigments. Tap to add a drop, hold to pour."></div>
      <div class="mixer-actions">
        <button type="button" class="btn" id="undo">Undo</button>
        <button type="button" class="btn" id="reset">Empty bowl</button>
      </div>
    </div>`;
  const $ = s => root.querySelector(s);
  const bowl = $('#bowl'), pig = $('#pigments');

  function drawPigments() {
    pig.innerHTML = PIGMENTS.filter(p => state.owned.includes(p.id)).map(p => `
      <button type="button" class="pigment" data-id="${p.id}" aria-label="${p.name}: tap for a drop, hold to pour">
        <span class="blob">${blobSVG(p.hex, 5)}</span>
        <span class="pname">${p.name}</span>
        <span class="pcount" data-count="${p.id}" hidden></span>
      </button>`).join('');
  }

  function update(silent) {
    const hex = mixHex(counts);
    const used = totalDrops(counts);
    bowl.style.setProperty('--mix', hex || 'transparent');
    bowl.classList.toggle('empty', !hex);
    bowl.setAttribute('aria-label', hex ? `Your mix: ${describeRecipe(counts)}` : 'Your mixing bowl is empty');
    $('#drops-fill').style.width = `${(used / CAPACITY) * 100}%`;
    $('#recipe').textContent = used ? describeRecipe(counts) : 'Empty bowl';
    root.querySelectorAll('[data-count]').forEach(el => {
      const n = counts[el.dataset.count] || 0;
      el.hidden = !n; el.textContent = fmt(n);
    });
    const target = opts.getTarget && opts.getTarget();
    const meter = $('#meter');
    const showMeter = Boolean(target) && hex;
    meter.hidden = !showMeter;
    if (showMeter) {
      const m = matchOf(hex, target);
      const r = rating(m);
      $('#meter-fill').style.width = `${Math.round(m * 100)}%`;
      $('#meter-fill').dataset.level = m >= 0.95 ? 'great' : m >= 0.8 ? 'good' : m >= 0.55 ? 'ok' : 'low';
      $('#meter-text').textContent = `${Math.round(m * 100)}% match · ${r}`;
    }
    $('#undo').disabled = !history.length;
    if (!silent && opts.onChange) opts.onChange({ counts, hex });
  }

  function drop(id) {
    const hex = PIGMENT_BY_ID[id].hex;
    const d = document.createElement('i');
    d.className = 'drop';
    d.style.setProperty('--c', hex);
    bowl.appendChild(d);
    setTimeout(() => d.remove(), 520);
    bowl.classList.remove('ripple'); void bowl.offsetWidth; bowl.classList.add('ripple');
  }

  function pour(id) {
    const step = 1;
    if (totalDrops(counts) + step > CAPACITY + 1e-9) {
      bowl.classList.remove('shake'); void bowl.offsetWidth; bowl.classList.add('shake');
      sfx.full();
      stop();
      return;
    }
    history.push({ ...counts });
    if (history.length > 80) history.shift();
    counts[id] = (counts[id] || 0) + step;
    drop(id); sfx.plip();
    update();
  }

  function stop() { clearTimeout(holdTimer); clearInterval(repeat); holdTimer = repeat = null; }

  pig.addEventListener('pointerdown', e => {
    const b = e.target.closest('.pigment');
    if (!b || e.button > 0) return;
    e.preventDefault();
    pour(b.dataset.id);
    stop();
    holdTimer = setTimeout(() => { repeat = setInterval(() => pour(b.dataset.id), 190); }, 380);
  });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => pig.addEventListener(ev, stop));
  pig.addEventListener('contextmenu', e => e.preventDefault());
  pig.addEventListener('keydown', e => {
    const b = e.target.closest('.pigment');
    if (b && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); if (!e.repeat) pour(b.dataset.id); }
  });

  $('#undo').addEventListener('click', () => { if (history.length) { counts = history.pop(); sfx.undo(); update(); } });
  $('#reset').addEventListener('click', () => { if (totalDrops(counts)) { history.push({ ...counts }); counts = {}; sfx.undo(); update(); } });

  drawPigments();
  update(true);

  return {
    getCounts: () => ({ ...counts }),
    getHex: () => mixHex(counts),
    reset() { counts = {}; history.length = 0; update(true); },
    setCounts(c) { history.push({ ...counts }); counts = { ...c }; update(); },
    refresh() { drawPigments(); update(true); },
    destroy: stop
  };
}
