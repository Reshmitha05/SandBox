// Tracker designer: name it, pick an icon/colour, define your own fields,
// optionally set a goal. This is what makes the app general-purpose.
import { esc } from '../lib/util.js';
import { openModal, confirmDialog } from './modal.js';
import { toast } from './toast.js';
import * as store from '../data/store.js';
import { PALETTE, PALETTE_NAMES, ICONS, TEMPLATES, TASK_FIELDS, instantiate, newHabit } from '../lib/templates.js';

const TYPES = [
  ['text', 'Short text'], ['longtext', 'Long text'], ['number', 'Number'],
  ['select', 'Choice'], ['rating', 'Rating (1–5)'], ['date', 'Date'], ['checkbox', 'Yes / no']
];

const TYPE_LABEL = { log: 'Log', tasks: 'To-do list', habits: 'Habits' };

const blank = () => ({
  name: '', icon: '✨', color: PALETTE[0], mode: 'log',
  fields: [{ id: store.newFieldId(), label: 'Notes', type: 'longtext' }],
  goal: null
});

function fieldRow(f, i, last) {
  return `<div class="bf-row" data-i="${i}">
    <input class="bf-label" type="text" placeholder="Field name" value="${esc(f.label)}" aria-label="Field name" maxlength="40">
    <select class="bf-type" aria-label="Field type">${TYPES.map(([v, l]) => `<option value="${v}" ${f.type === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
    ${f.type === 'select' ? `<input class="bf-extra bf-options" type="text" placeholder="Options, comma separated" value="${esc((f.options || []).join(', '))}" aria-label="Options">` : ''}
    ${f.type === 'number' ? `<input class="bf-extra bf-unit" type="text" placeholder="Unit (min, kg, $…)" value="${esc(f.unit || '')}" maxlength="12" aria-label="Unit">` : ''}
    ${!['select', 'number'].includes(f.type) ? '<span class="bf-extra"></span>' : ''}
    <label class="bf-req" title="Required"><input type="checkbox" class="bf-required" ${f.required ? 'checked' : ''}> req.</label>
    <span class="bf-btns">
      <button type="button" class="icon-btn" data-bf="up" data-i="${i}" ${i === 0 ? 'disabled' : ''} aria-label="Move up">↑</button>
      <button type="button" class="icon-btn" data-bf="down" data-i="${i}" ${last ? 'disabled' : ''} aria-label="Move down">↓</button>
      <button type="button" class="icon-btn" data-bf="del" data-i="${i}" aria-label="Remove field">✕</button>
    </span>
  </div>`;
}

/**
 * @param {{ tracker?: object, template?: object }} [opts]
 *   tracker  -> edit an existing tracker
 *   template -> start a new tracker from a template
 */
export function openBuilder({ tracker = null, template = null } = {}) {
  const base = tracker ? structuredClone(tracker) : (template ? instantiate(template) : blank());
  let fields = base.fields;
  const editing = Boolean(tracker);

  const body = `
    <div class="field-grid">
      <label class="field field-full"><span>Name</span>
        <input type="text" name="name" value="${esc(base.name)}" required maxlength="40" placeholder="e.g. Morning run, Piano, Reading list" autofocus></label>
      <div class="field field-full"><span>Icon</span>
        <div class="icon-pick">
          <input type="text" name="icon" id="bf-icon" value="${esc(base.icon)}" maxlength="4" aria-label="Icon (emoji)">
          <div class="icon-grid">${ICONS.map(i => `<button type="button" class="icon-opt" data-pick-icon="${i}" aria-label="Use ${i}">${i}</button>`).join('')}</div>
        </div>
      </div>
      <div class="field field-full"><span>Colour</span>
        <div class="swatches" role="radiogroup" aria-label="Colour">${PALETTE.map((c, i) => `
          <label class="swatch" style="--c:${c}"><input type="radio" name="color" value="${c}" aria-label="${PALETTE_NAMES[i]}" ${base.color === c ? 'checked' : ''}><span></span></label>`).join('')}</div>
      </div>
      <div class="field field-full"><span>Type</span>
        ${editing
          ? `<input type="hidden" name="mode" value="${esc(base.mode)}"><p class="muted small bf-type-note">${TYPE_LABEL[base.mode] || TYPE_LABEL.log} <span>(type can't be changed after creating)</span></p>`
          : `<div class="seg" role="radiogroup" aria-label="Tracker type">
          <label><input type="radio" name="mode" value="log" ${base.mode === 'log' ? 'checked' : ''}><span><b>Log</b> record things, with streaks &amp; goals</span></label>
          <label><input type="radio" name="mode" value="tasks" ${base.mode === 'tasks' ? 'checked' : ''}><span><b>To-do list</b> tick off tasks, optional deadline</span></label>
          <label><input type="radio" name="mode" value="habits" ${base.mode === 'habits' ? 'checked' : ''}><span><b>Habits</b> tick each habit daily</span></label>
        </div>`}
      </div>
      <label class="field field-full" id="bf-habits-row" hidden><span>Habits <span class="muted small">(one per line)</span></span>
        ${editing
          ? '<span class="muted small">Add, rename and remove habits on the tracker page.</span>'
          : `<textarea name="habitLines" rows="4" placeholder="Drink water&#10;Read 10 pages&#10;Exercise">${esc((base.habits || []).map(h => h.name).join('\n'))}</textarea>`}
      </label>
    </div>

    <div id="bf-log-only">
    <h3 class="bf-h">Fields</h3>
    <p class="muted small">What do you want to record each time? Add whatever fits — numbers, ratings, choices…</p>
    <div id="bf-rows"></div>
    <button type="button" class="btn btn-ghost" data-bf="add">+ Add field</button>

    <h3 class="bf-h">Goal <span class="muted small">(optional)</span></h3>
    <label class="check-row"><input type="checkbox" name="goalOn" id="bf-goal-on" ${base.goal ? 'checked' : ''}><span>Set a target</span></label>
    <div class="goal-row" id="bf-goal">
      <span>Aim for</span>
      <input type="number" name="goalTarget" min="0.1" step="any" value="${esc(base.goal?.target ?? 3)}" aria-label="Target">
      <select name="goalMetric" id="bf-metric" aria-label="What to measure"></select>
      <span>per</span>
      <select name="goalPer" aria-label="Period">
        ${['day', 'week', 'month'].map(p => `<option value="${p}" ${(base.goal?.per || 'week') === p ? 'selected' : ''}>${p}</option>`).join('')}
      </select>
    </div>
    </div>`;

  const dlg = openModal({
    title: editing ? `Edit ${tracker.name}` : (template ? `New tracker · ${template.name}` : 'New tracker'),
    body, wide: true,
    submitLabel: editing ? 'Save tracker' : 'Create tracker',
    extraFooter: editing
      ? `<button type="button" class="btn btn-danger-ghost" data-bf="delete-tracker">Delete</button>
         <button type="button" class="btn btn-ghost" data-bf="tracker-up" title="Move up in the sidebar" aria-label="Move tracker up">↑</button>
         <button type="button" class="btn btn-ghost" data-bf="tracker-down" title="Move down in the sidebar" aria-label="Move tracker down">↓</button>`
      : '',
    onSubmit: fd => {
      sync();
      const name = String(fd.get('name')).trim();
      const mode = fd.get('mode');
      const icon = String(fd.get('icon')).trim() || '✨';
      const color = fd.get('color');
      let def;
      if (mode === 'tasks') {
        def = { name, icon, color, mode, fields: editing && tracker.fields.length ? tracker.fields : structuredClone(TASK_FIELDS), goal: null };
      } else if (mode === 'habits') {
        def = { name, icon, color, mode, fields: [], goal: null };
        if (editing) def.habits = tracker.habits || [];
        else def.habits = String(fd.get('habitLines') || '').split('\n').map(x => x.trim()).filter(Boolean).slice(0, 30).map(n => newHabit(n));
      } else {
        const clean = fields
          .filter(f => f.label.trim())
          .map(f => ({ ...f, label: f.label.trim(), ...(f.type === 'select' ? { options: (f.options || []).filter(Boolean) } : {}) }));
        if (!clean.length) { toast('Add at least one field.'); return false; }
        let goal = null;
        if (fd.get('goalOn') === 'on' && Number(fd.get('goalTarget')) > 0) {
          goal = { target: Number(fd.get('goalTarget')), per: fd.get('goalPer'), metric: fd.get('goalMetric') || 'count' };
          if (goal.metric !== 'count' && !clean.some(f => f.id === goal.metric)) goal.metric = 'count';
        }
        def = { name, icon, color, mode: 'log', fields: clean, goal };
      }
      if (editing) { store.updateTracker(tracker.id, def); toast('Tracker updated.'); }
      else { const t = store.addTracker(def); location.hash = `#/t/${t.id}`; }
    }
  });

  const rowsEl = dlg.querySelector('#bf-rows');
  const metricEl = dlg.querySelector('#bf-metric');

  function draw() {
    rowsEl.innerHTML = fields.map((f, i) => fieldRow(f, i, i === fields.length - 1)).join('') ||
      '<p class="muted small">No fields yet.</p>';
    updateMetric();
  }

  function sync() {
    fields = [...rowsEl.querySelectorAll('.bf-row')].map((row, i) => {
      const prev = fields[i];
      const type = row.querySelector('.bf-type').value;
      const f = { id: prev.id, label: row.querySelector('.bf-label').value, type };
      if (row.querySelector('.bf-required').checked) f.required = true;
      if (type === 'select') f.options = (row.querySelector('.bf-options')?.value || '').split(',').map(s => s.trim()).filter(Boolean);
      if (type === 'number') f.unit = row.querySelector('.bf-unit')?.value.trim() || undefined;
      return f;
    });
  }

  function updateMetric() {
    const keep = metricEl.value || base.goal?.metric || 'count';
    const nums = fields.filter(f => f.type === 'number');
    metricEl.innerHTML = `<option value="count">entries</option>` +
      nums.map(f => `<option value="${esc(f.id)}" ${f.id === keep ? 'selected' : ''}>total ${esc((f.label || 'number').toLowerCase())}</option>`).join('');
    if (keep === 'count') metricEl.value = 'count';
    toggleGoal();
  }

  function toggleGoal() {
    dlg.querySelector('#bf-goal').hidden = !dlg.querySelector('#bf-goal-on').checked;
  }
  function toggleMode() {
    const mode = dlg.querySelector('input[name=mode]:checked, input[name=mode][type=hidden]').value;
    dlg.querySelector('#bf-log-only').hidden = mode !== 'log';
    dlg.querySelector('#bf-habits-row').hidden = mode !== 'habits';
  }

  dlg.addEventListener('click', async e => {
    const pick = e.target.closest('[data-pick-icon]');
    if (pick) { dlg.querySelector('#bf-icon').value = pick.dataset.pickIcon; return; }
    const b = e.target.closest('[data-bf]');
    if (!b) return;
    const i = Number(b.dataset.i);
    switch (b.dataset.bf) {
      case 'add': sync(); fields.push({ id: store.newFieldId(), label: '', type: 'text' }); draw(); rowsEl.querySelector('.bf-row:last-child .bf-label')?.focus(); break;
      case 'del': sync(); fields.splice(i, 1); draw(); break;
      case 'up': sync(); [fields[i - 1], fields[i]] = [fields[i], fields[i - 1]]; draw(); break;
      case 'down': sync(); [fields[i + 1], fields[i]] = [fields[i], fields[i + 1]]; draw(); break;
      case 'tracker-up': store.moveTracker(tracker.id, -1); break;
      case 'tracker-down': store.moveTracker(tracker.id, 1); break;
      case 'delete-tracker': {
        const n = store.state.entries[tracker.id]?.length || 0;
        const ok = await confirmDialog({
          title: `Delete “${tracker.name}”?`,
          message: `This permanently removes the tracker and its ${n} ${n === 1 ? 'entry' : 'entries'}. Export a backup first if you might want them back.`,
          confirmLabel: 'Delete tracker', danger: true
        });
        if (ok) { dlg.close(); store.deleteTracker(tracker.id); location.hash = '#/'; toast('Tracker deleted.'); }
        break;
      }
    }
  });
  dlg.addEventListener('change', e => {
    if (e.target.matches('.bf-type')) { sync(); draw(); }
    else if (e.target.matches('.bf-label, .bf-unit')) { sync(); updateMetric(); }
    else if (e.target.id === 'bf-goal-on') toggleGoal();
    else if (e.target.name === 'mode') toggleMode();
  });

  // Initial render (metric select needs `fields` ids to exist first).
  draw();
  if (base.goal) metricEl.value = base.goal.metric || 'count';
  toggleMode();
}

/** Picker shown from "New tracker": pick a template or start from scratch. */
export function openTemplatePicker() {
  const dlg = openModal({
    title: 'New tracker',
    wide: true,
    body: `<p class="muted">Start from a template, or build your own from scratch. You can change everything afterwards.</p>
      <div class="tpl-grid">
        <button type="button" class="tpl tpl-blank" data-tpl="">
          <span class="tpl-icon">＋</span><b>Blank tracker</b><span class="muted small">Define your own fields</span>
        </button>
        ${TEMPLATES.map(t => `<button type="button" class="tpl" style="--c:${t.color}" data-tpl="${t.id}">
          <span class="tpl-icon">${t.icon}</span><b>${esc(t.name)}</b><span class="muted small">${esc(t.desc)}</span></button>`).join('')}
      </div>`
  });
  dlg.addEventListener('click', e => {
    const b = e.target.closest('[data-tpl]');
    if (!b) return;
    dlg.close();
    openBuilder({ template: TEMPLATES.find(t => t.id === b.dataset.tpl) || null });
  });
}
