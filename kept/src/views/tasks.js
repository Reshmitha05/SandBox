// A deliberately plain checklist: type a task, optionally add a deadline, tick it off.
// No streaks, no charts — that's the point.
import { esc } from '../lib/util.js';
import { today, relativeDay } from '../lib/dates.js';
import { onClick, onSubmit } from '../ui/events.js';
import { toast } from '../ui/toast.js';
import * as store from '../data/store.js';

const titleField = t => t.fields.find(f => f.type === 'text') || { id: 'task' };
const taskTitle = (t, e) => e.v?.[titleField(t).id] || 'Untitled task';

function row(t, e, now) {
  const title = taskTitle(t, e);
  const overdue = !e.done && e.date && e.date < now;
  return `<li class="task ${e.done ? 'is-done' : ''}">
    <input type="checkbox" class="task-check" data-action="toggle-done" data-tid="${esc(t.id)}" data-id="${esc(e.id)}" ${e.done ? 'checked' : ''} aria-label="Mark “${esc(title)}” as done">
    <span class="task-title">${esc(title)}</span>
    ${e.date ? `<span class="deadline ${overdue ? 'overdue' : ''}" title="Deadline">${overdue ? '⚠ ' : '📅 '}${esc(relativeDay(e.date, now))}</span>` : ''}
    <span class="task-actions">
      <button type="button" class="icon-btn" data-action="edit-entry" data-tid="${esc(t.id)}" data-id="${esc(e.id)}" aria-label="Edit task" title="Edit">✎</button>
      <button type="button" class="icon-btn" data-action="delete-entry" data-tid="${esc(t.id)}" data-id="${esc(e.id)}" aria-label="Delete task" title="Delete">🗑</button>
    </span>
  </li>`;
}

export function renderTasks(el, tracker) {
  const now = today();
  const all = store.state.entries[tracker.id] || [];
  const open = all.filter(e => !e.done)
    .sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999') || a.createdAt - b.createdAt);
  const done = all.filter(e => e.done)
    .sort((a, b) => (b.doneOn || '').localeCompare(a.doneOn || ''));
  const pct = all.length ? Math.round((done.length / all.length) * 100) : 0;

  el.innerHTML = `
    <header class="page-head tracker-head" style="--c:${tracker.color}">
      <div class="th-title">
        <span class="th-icon">${esc(tracker.icon)}</span>
        <div><p class="eyebrow">Checklist</p><h1>${esc(tracker.name)}</h1></div>
      </div>
      <div class="head-actions">
        <button class="btn" data-action="edit-tracker" data-id="${esc(tracker.id)}">Edit</button>
      </div>
    </header>

    <form class="task-add" data-form="add-task" data-tid="${esc(tracker.id)}" autocomplete="off" style="--c:${tracker.color}">
      <input id="task-input" name="title" type="text" placeholder="Add a task…  ( N )" required maxlength="200" aria-label="New task">
      <label class="task-date"><span class="sr">Deadline (optional)</span>
        <input type="date" name="date" aria-label="Deadline (optional)" title="Deadline (optional)"></label>
      <button class="btn btn-primary" type="submit" style="background:var(--c);border-color:var(--c);color:#fff">Add</button>
    </form>

    ${all.length ? `<div class="progress" style="--c:${tracker.color}" role="img" aria-label="${done.length} of ${all.length} tasks done">
        <div class="progress-bar"><i style="width:${pct}%"></i></div>
        <span class="muted small">${done.length} of ${all.length} done</span>
      </div>` : ''}

    ${open.length
      ? `<ul class="task-list" aria-label="To do">${open.map(e => row(tracker, e, now)).join('')}</ul>`
      : `<div class="empty-inline">${all.length ? '🎉 All done. Add another task above, or enjoy the rest of your day.' : 'Nothing here yet — add your first task above.'}</div>`}

    ${done.length ? `<div class="list-h-row">
        <h2 class="list-h">Completed · ${done.length}</h2>
        <button type="button" class="btn btn-ghost btn-sm" data-action="clear-completed" data-id="${esc(tracker.id)}">Clear completed</button>
      </div>
      <ul class="task-list" aria-label="Completed">${done.map(e => row(tracker, e, now)).join('')}</ul>` : ''}`;
}

onSubmit('add-task', form => {
  const t = store.getTracker(form.dataset.tid);
  if (!t) return;
  const fd = new FormData(form);
  const title = String(fd.get('title')).trim();
  if (!title) return;
  store.addEntry(t.id, { date: String(fd.get('date') || ''), v: { [titleField(t).id]: title } });
});

onClick('toggle-done', el => store.toggleDone(el.dataset.tid, el.dataset.id));

onClick('clear-completed', el => {
  const tid = el.dataset.id;
  const removed = store.clearCompleted(tid);
  if (removed.length) {
    toast(`Cleared ${removed.length} completed task${removed.length === 1 ? '' : 's'}.`, {
      action: 'Undo', ms: 6000, onAction: () => removed.forEach(e => store.restoreEntry(tid, e))
    });
  }
});
