import { esc, download, slug } from '../lib/util.js';
import { today } from '../lib/dates.js';
import { activityMap, streaks, goalProgress, dailyCounts, metricUnit, perAdjective } from '../lib/stats.js';
import { toCSV } from '../lib/csv.js';
import { ring, bars } from '../ui/charts.js';
import { onClick, onInput, onChange } from '../ui/events.js';
import { openEntryModal, entryCard } from '../ui/entryForm.js';
import { openBuilder } from '../ui/builder.js';
import { toast } from '../ui/toast.js';
import { requestRender } from '../ui/render.js';
import * as store from '../data/store.js';

// View-local UI state, reset when you switch trackers.
const PAGE = 40;
const view = { id: null, q: '', filter: '', sort: 'new', limit: PAGE };

const fmt = n => (Math.round(n * 10) / 10).toLocaleString();

function filtered(tracker) {
  const q = view.q.trim().toLowerCase();
  const selectField = tracker.fields.find(f => f.type === 'select');
  let list = [...(store.state.entries[tracker.id] || [])];
  if (q) list = list.filter(e => Object.values(e.v || {}).some(v => String(v).toLowerCase().includes(q)) || (e.date || '').includes(q));
  if (view.filter && selectField) list = list.filter(e => e.v?.[selectField.id] === view.filter);
  if (tracker.mode === 'tasks') {
    return list.sort((a, b) =>
      (a.done - b.done) || ((a.date || '9999').localeCompare(b.date || '9999')) || (b.createdAt - a.createdAt));
  }
  const dir = view.sort === 'old' ? 1 : -1;
  return list.sort((a, b) => dir * ((a.date || '').localeCompare(b.date || '') || (a.createdAt - b.createdAt)));
}

function listHTML(tracker) {
  const list = filtered(tracker);
  const now = today();
  if (!list.length) {
    const any = (store.state.entries[tracker.id] || []).length;
    return `<div class="empty-inline">${any ? 'Nothing matches your filters.' : (tracker.mode === 'tasks' ? 'No tasks yet — add your first one.' : 'No entries yet — add your first one.')}</div>`;
  }
  if (tracker.mode === 'tasks') {
    const open = list.filter(e => !e.done), done = list.filter(e => e.done);
    return (open.length ? `<h3 class="list-h">To do · ${open.length}</h3>${open.map(e => entryCard(tracker, e, now)).join('')}` : '') +
      (done.length ? `<h3 class="list-h">Completed · ${done.length}</h3>${done.map(e => entryCard(tracker, e, now)).join('')}` : '');
  }
  const shown = list.slice(0, view.limit);
  return shown.map(e => entryCard(tracker, e, now)).join('') +
    (list.length > shown.length
      ? `<button type="button" class="btn more-btn" data-action="show-more">Show ${Math.min(PAGE, list.length - shown.length)} more · ${list.length - shown.length} hidden</button>` : '');
}

export function renderTracker(el, tracker) {
  if (view.id !== tracker.id) Object.assign(view, { id: tracker.id, q: '', filter: '', sort: 'new', limit: PAGE });
  const { settings } = store.state.meta;
  const entries = store.state.entries[tracker.id] || [];
  const now = today();
  const map = activityMap(tracker, entries);
  const s = streaks(map, now);
  const g = goalProgress(tracker, entries, now, settings.weekStart);
  const days = dailyCounts(tracker, entries, 28, now);
  const week = days.slice(-7).reduce((n, d) => n + d.count, 0);
  const selectField = tracker.fields.find(f => f.type === 'select');
  const isTasks = tracker.mode === 'tasks';
  const openTasks = isTasks ? entries.filter(e => !e.done).length : 0;

  el.innerHTML = `
    <header class="page-head tracker-head" style="--c:${tracker.color}">
      <div class="th-title">
        <span class="th-icon">${esc(tracker.icon)}</span>
        <div>
          <p class="eyebrow">${isTasks ? 'Tasks' : tracker.quick ? 'Check-in habit' : 'Log'}</p>
          <h1>${esc(tracker.name)}</h1>
        </div>
      </div>
      <div class="head-actions">
        <button class="btn" data-action="edit-tracker" data-id="${esc(tracker.id)}">Edit</button>
        <button class="btn btn-ghost" data-action="export-csv" data-id="${esc(tracker.id)}" title="Download as spreadsheet">CSV</button>
        ${tracker.quick ? `<button class="btn ${map.has(now) ? '' : 'btn-primary'} check-btn ${map.has(now) ? 'is-on' : ''}" data-action="checkin-here" data-id="${esc(tracker.id)}">${map.has(now) ? '✓ Done today' : 'Check in today'}</button>` : ''}
        <button class="btn btn-primary" data-action="add-entry" data-id="${esc(tracker.id)}" style="background:var(--c);border-color:var(--c);color:#fff">＋ ${isTasks ? 'Add task' : 'New entry'}</button>
      </div>
    </header>

    <section class="stats stats-3" style="--c:${tracker.color}">
      <div class="stat"><div class="stat-value">${s.current}<small>d</small></div><div class="stat-label">Current streak</div><div class="stat-sub">Best: ${s.longest} day${s.longest === 1 ? '' : 's'}</div></div>
      <div class="stat"><div class="stat-value">${isTasks ? openTasks : week}</div><div class="stat-label">${isTasks ? 'Open tasks' : 'Last 7 days'}</div><div class="stat-sub">${entries.length} total ${isTasks ? 'tasks' : 'entries'}</div></div>
      ${g
        ? `<div class="stat stat-goal">${ring(g.pct, { size: 56, stroke: 6, color: tracker.color, text: `${Math.round(g.pct * 100)}%` })}
            <div><div class="stat-label">${esc(perAdjective(g.per))} goal</div><div class="stat-sub"><b>${fmt(g.value)}</b> / ${fmt(g.target)} ${esc(g.metric === 'count' ? 'entries' : metricUnit(tracker, g.metric))}</div></div></div>`
        : `<div class="stat"><div class="stat-value">—</div><div class="stat-label">No goal set</div><div class="stat-sub"><a href="#" data-action="edit-tracker" data-id="${esc(tracker.id)}">Add one</a></div></div>`}
    </section>

    <section class="card">
      <div class="card-head"><h2 class="card-title">Last 4 weeks</h2></div>
      ${bars(days, { color: tracker.color })}
    </section>

    <section class="list-tools">
      <input id="q" type="search" placeholder="Search entries…  ( / )" value="${esc(view.q)}" data-input="entry-search" aria-label="Search entries">
      ${selectField ? `<select data-change="entry-filter" aria-label="Filter by ${esc(selectField.label)}">
        <option value="">All ${esc(selectField.label.toLowerCase())}</option>
        ${(selectField.options || []).map(o => `<option ${o === view.filter ? 'selected' : ''}>${esc(o)}</option>`).join('')}
      </select>` : ''}
      ${isTasks ? '' : `<select data-change="entry-sort" aria-label="Sort order">
        <option value="new" ${view.sort === 'new' ? 'selected' : ''}>Newest first</option>
        <option value="old" ${view.sort === 'old' ? 'selected' : ''}>Oldest first</option>
      </select>`}
    </section>

    <section id="entry-list" class="entry-list" aria-live="polite">${listHTML(tracker)}</section>`;
}

/* ---------- actions ---------- */

const tracker = id => store.getTracker(id);

onClick('add-entry', el => { const t = tracker(el.dataset.id); if (t) openEntryModal(t); });
onClick('edit-tracker', (el, e) => { e.preventDefault(); const t = tracker(el.dataset.id); if (t) openBuilder({ tracker: t }); });
onClick('checkin-here', el => {
  const on = store.toggleCheckIn(el.dataset.id);
  toast(on ? 'Checked in 🎉' : 'Check-in removed.');
});
onClick('export-csv', el => {
  const t = tracker(el.dataset.id);
  if (!t) return;
  download(`${slug(t.name)}-${today()}.csv`, toCSV(t, store.state.entries[t.id] || []), 'text/csv');
  toast('CSV downloaded.');
});
onClick('edit-entry', el => {
  const t = tracker(el.dataset.tid);
  const e = t && store.state.entries[t.id].find(x => x.id === el.dataset.id);
  if (e) openEntryModal(t, e);
});
onClick('delete-entry', el => {
  const tid = el.dataset.tid;
  const removed = store.deleteEntry(tid, el.dataset.id);
  if (removed) toast('Entry deleted.', { action: 'Undo', onAction: () => store.restoreEntry(tid, removed), ms: 6000 });
});
// A <input type=checkbox> toggled from the list or the dashboard.
onClick('toggle-done', el => {
  // click fires before the checkbox state matters; rely on store as the source of truth.
  store.toggleDone(el.dataset.tid, el.dataset.id);
});

onClick('show-more', () => { view.limit += PAGE; requestRender(); });

onInput('entry-search', el => {
  view.q = el.value;
  view.limit = PAGE;
  const t = store.getTracker(view.id);
  const list = document.getElementById('entry-list');
  if (t && list) list.innerHTML = listHTML(t); // re-render only the list so the input keeps focus
});
onChange('entry-filter', el => { view.filter = el.value; requestRender(); });
onChange('entry-sort', el => { view.sort = el.value; requestRender(); });

