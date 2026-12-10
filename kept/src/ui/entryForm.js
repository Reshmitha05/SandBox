// Everything about entering and displaying a single entry, generated from a
// tracker's field definitions — so any custom tracker gets a full UI for free.
import { esc } from '../lib/util.js';
import { today, formatDate, relativeDay } from '../lib/dates.js';
import { openModal } from './modal.js';
import { toast } from './toast.js';
import * as store from '../data/store.js';
import { onClick } from './events.js';

const stars = n => '★'.repeat(n) + '☆'.repeat(5 - n);

function inputHTML(f, val) {
  const name = `f_${f.id}`;
  const req = f.required ? 'required' : '';
  switch (f.type) {
    case 'longtext':
      return `<textarea name="${name}" rows="3" ${req}>${esc(val)}</textarea>`;
    case 'number':
      return `<div class="with-unit"><input type="number" name="${name}" step="any" inputmode="decimal" value="${esc(val)}" ${req}>${f.unit ? `<span class="unit">${esc(f.unit)}</span>` : ''}</div>`;
    case 'select':
      return `<select name="${name}" ${req}><option value="">—</option>${(f.options || []).map(o =>
        `<option ${o === val ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
    case 'date':
      return `<input type="date" name="${name}" value="${esc(val)}" ${req}>`;
    case 'checkbox':
      return `<label class="check"><input type="checkbox" name="${name}" ${val ? 'checked' : ''}><span>Yes</span></label>`;
    case 'rating':
      return `<div class="rating" role="radiogroup" aria-label="${esc(f.label)}">
        ${[5, 4, 3, 2, 1].map(n => `<input type="radio" id="${name}-${n}" name="${name}" value="${n}" ${Number(val) === n ? 'checked' : ''}><label for="${name}-${n}" title="${n} of 5">★</label>`).join('')}
        <button type="button" class="rating-clear" data-action="clear-rating" aria-label="Clear rating">clear</button>
      </div>`;
    default:
      return `<input type="text" name="${name}" value="${esc(val)}" ${req}>`;
  }
}

function readValues(tracker, fd) {
  const v = {};
  for (const f of tracker.fields) {
    const raw = fd.get(`f_${f.id}`);
    if (f.type === 'checkbox') { if (raw) v[f.id] = true; continue; }
    if (raw === null || String(raw).trim() === '') continue;
    v[f.id] = f.type === 'number' || f.type === 'rating' ? Number(raw) : String(raw).trim();
  }
  return v;
}

onClick('clear-rating', el => {
  el.closest('.rating').querySelectorAll('input').forEach(i => { i.checked = false; });
});

/** Add (entry = null) or edit an entry in a modal. */
export function openEntryModal(tracker, entry = null) {
  const isTasks = tracker.mode === 'tasks';
  const dateLabel = isTasks ? 'Due date' : 'Date';
  const dateVal = entry ? entry.date : (isTasks ? '' : today());

  const fieldsHTML = tracker.fields.map(f => `
    <label class="field ${f.type === 'longtext' ? 'field-full' : ''}">
      <span>${esc(f.label)}${f.required ? ' <em aria-hidden="true">*</em>' : ''}</span>
      ${inputHTML(f, entry?.v?.[f.id] ?? '')}
    </label>`).join('');

  openModal({
    title: `${entry ? 'Edit' : 'New'} ${isTasks ? 'task' : 'entry'} · ${tracker.name}`,
    body: `<div class="field-grid">
      <label class="field"><span>${dateLabel}</span><input type="date" name="date" value="${esc(dateVal)}" ${isTasks ? '' : 'required'}></label>
      ${fieldsHTML}
    </div>`,
    submitLabel: entry ? 'Save changes' : (isTasks ? 'Add task' : 'Add entry'),
    onSubmit: fd => {
      const date = fd.get('date') || '';
      const v = readValues(tracker, fd);
      if (entry) store.updateEntry(tracker.id, entry.id, { date, v });
      else {
        store.addEntry(tracker.id, { date, v });
        toast(isTasks ? 'Task added.' : 'Entry added.');
      }
    }
  });
}

/* ---------- display ---------- */

export function entryTitle(tracker, e) {
  const textField = tracker.fields.find(f => f.type === 'text' && e.v?.[f.id]);
  if (textField) return e.v[textField.id];
  const any = tracker.fields.find(f => e.v?.[f.id] !== undefined && f.type !== 'longtext' && f.type !== 'rating');
  if (any) return `${e.v[any.id]}${any.unit ? ' ' + any.unit : ''}`;
  return tracker.name;
}

export function entryChips(tracker, e, titleFieldId) {
  const chips = [];
  for (const f of tracker.fields) {
    const v = e.v?.[f.id];
    if (v === undefined || v === '' || f.id === titleFieldId || f.type === 'longtext') continue;
    if (f.type === 'rating') chips.push(`<span class="chip chip-stars" title="${esc(f.label)}: ${v}/5"><span class="sr">${esc(f.label)} </span>${stars(v)}</span>`);
    else if (f.type === 'number') chips.push(`<span class="chip"><b>${esc(v)}</b>${f.unit ? ' ' + esc(f.unit) : ' ' + esc(f.label.toLowerCase())}</span>`);
    else if (f.type === 'checkbox') chips.push(`<span class="chip">✓ ${esc(f.label)}</span>`);
    else if (f.type === 'date') chips.push(`<span class="chip">${esc(f.label)}: ${esc(formatDate(v))}</span>`);
    else chips.push(`<span class="chip">${esc(v)}</span>`);
  }
  return chips.join('');
}

export function entryNotes(tracker, e) {
  return tracker.fields
    .filter(f => f.type === 'longtext' && e.v?.[f.id])
    .map(f => `<p class="entry-note">${tracker.fields.filter(x => x.type === 'longtext').length > 1 ? `<b>${esc(f.label)}:</b> ` : ''}${esc(e.v[f.id])}</p>`)
    .join('');
}

export function entryCard(tracker, e, now = today()) {
  const isTasks = tracker.mode === 'tasks';
  const titleField = tracker.fields.find(f => f.type === 'text' && e.v?.[f.id]);
  const overdue = isTasks && !e.done && e.date && e.date < now;
  const when = e.date ? (isTasks ? `Due ${relativeDay(e.date, now).toLowerCase()}` : relativeDay(e.date, now)) : '';
  return `<article class="entry ${e.done ? 'is-done' : ''}" data-id="${esc(e.id)}">
    ${isTasks ? `<input type="checkbox" class="entry-check" data-action="toggle-done" data-tid="${esc(tracker.id)}" data-id="${esc(e.id)}" ${e.done ? 'checked' : ''} aria-label="Mark done">` : ''}
    <div class="entry-main">
      <div class="entry-top">
        <h3>${esc(entryTitle(tracker, e))}</h3>
        ${when ? `<span class="entry-date ${overdue ? 'overdue' : ''}">${esc(when)}</span>` : ''}
      </div>
      <div class="chips">${entryChips(tracker, e, titleField?.id)}</div>
      ${entryNotes(tracker, e)}
    </div>
    <div class="entry-actions">
      <button type="button" class="icon-btn" data-action="edit-entry" data-tid="${esc(tracker.id)}" data-id="${esc(e.id)}" aria-label="Edit entry" title="Edit">✎</button>
      <button type="button" class="icon-btn" data-action="delete-entry" data-tid="${esc(tracker.id)}" data-id="${esc(e.id)}" aria-label="Delete entry" title="Delete">🗑</button>
    </div>
  </article>`;
}
