// One tracker, many habits. Each day you tick the ones you did — nothing else to fill in.
import { esc } from '../lib/util.js';
import { today, addDays, startOfWeek, parse, diffDays } from '../lib/dates.js';
import { habitStats, habitsDoneOn, dailyCounts } from '../lib/stats.js';
import { bars } from '../ui/charts.js';
import { onClick, onChange, onSubmit } from '../ui/events.js';
import { confirmDialog } from '../ui/modal.js';
import { toast } from '../ui/toast.js';
import { requestRender } from '../ui/render.js';
import * as store from '../data/store.js';

const dow = d => parse(d).toLocaleDateString(undefined, { weekday: 'short' });
const dom = d => parse(d).getDate();

export function renderHabits(el, tracker) {
  const now = today();
  const ws = store.state.meta.settings.weekStart;
  const entries = store.state.entries[tracker.id] || [];
  const habits = tracker.habits || [];
  const stats = habitStats(tracker, entries, now);
  const start = startOfWeek(now, ws);
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  const elapsed = diffDays(now, start) + 1;

  const doneToday = habitsDoneOn(tracker, entries, now).length;
  const weekDone = entries.filter(e => e.date >= start && e.date <= now).length;
  const weekPossible = habits.length * elapsed;
  const weekPct = weekPossible ? Math.round((weekDone / weekPossible) * 100) : 0;
  const best = [...stats].sort((a, b) => b.current - a.current)[0];

  const rows = stats.map(({ habit, map, current }) => `
    <tr>
      <th scope="row"><input class="habit-name" type="text" value="${esc(habit.name)}" maxlength="60" data-change="rename-habit" data-tid="${esc(tracker.id)}" data-hid="${esc(habit.id)}" aria-label="Habit name"></th>
      ${days.map(d => {
        const on = map.has(d);
        return `<td><button type="button" class="hcell ${on ? 'on' : ''} ${d === now ? 'is-today' : ''}" data-action="toggle-habit" data-tid="${esc(tracker.id)}" data-hid="${esc(habit.id)}" data-date="${d}"
          aria-pressed="${on}" aria-label="${esc(habit.name)}, ${esc(dow(d))} ${dom(d)}" ${d > now ? 'disabled' : ''}>${on ? '✓' : ''}</button></td>`;
      }).join('')}
      <td class="habit-streak">${current ? `🔥 ${current}` : '<span class="muted">–</span>'}</td>
      <td><button type="button" class="icon-btn" data-action="remove-habit" data-tid="${esc(tracker.id)}" data-hid="${esc(habit.id)}" aria-label="Remove ${esc(habit.name)}" title="Remove habit">✕</button></td>
    </tr>`).join('');

  el.innerHTML = `
    <header class="page-head tracker-head" style="--c:${tracker.color}">
      <div class="th-title">
        <span class="th-icon">${esc(tracker.icon)}</span>
        <div><p class="eyebrow">Habits</p><h1>${esc(tracker.name)}</h1></div>
      </div>
      <div class="head-actions">
        <button class="btn" data-action="edit-tracker" data-id="${esc(tracker.id)}">Edit</button>
        <button class="btn btn-ghost" data-action="export-csv" data-id="${esc(tracker.id)}" title="Download as spreadsheet">CSV</button>
      </div>
    </header>

    <section class="stats stats-3" style="--c:${tracker.color}">
      <div class="stat"><div class="stat-value">${doneToday}<small>/${habits.length}</small></div><div class="stat-label">Done today</div><div class="stat-sub">${habits.length && doneToday === habits.length ? '🎉 Perfect day' : 'Keep going'}</div></div>
      <div class="stat"><div class="stat-value">${best && best.current ? best.current : 0}<small>d</small></div><div class="stat-label">Best current streak</div><div class="stat-sub">${best && best.current ? esc(best.habit.name) : 'Tick a habit to start one'}</div></div>
      <div class="stat"><div class="stat-value">${weekPct}<small>%</small></div><div class="stat-label">This week</div><div class="stat-sub">${weekDone} of ${weekPossible} ticks</div></div>
    </section>

    <section class="card" style="--c:${tracker.color}">
      <div class="card-head"><h2 class="card-title">This week</h2><span class="muted small">Tap a day to tick it — you can fill in earlier days too.</span></div>
      ${habits.length ? `<div class="table-wrap"><table class="habit-table">
        <thead><tr><th scope="col" class="sr-or-left">Habit</th>
          ${days.map(d => `<th scope="col" class="${d === now ? 'is-today' : ''}">${esc(dow(d))}<small>${dom(d)}</small></th>`).join('')}
          <th scope="col">Streak</th><th scope="col"><span class="sr">Remove</span></th></tr></thead>
        <tbody>${rows}</tbody></table></div>`
        : `<div class="empty-inline">No habits yet — add your first one below.</div>`}
      <form class="task-add habit-add" data-form="add-habit" data-tid="${esc(tracker.id)}" autocomplete="off">
        <input id="habit-input" name="name" type="text" placeholder="Add a habit, e.g. “Stretch for 5 minutes”  ( N )" required maxlength="60" aria-label="New habit">
        <button class="btn btn-primary" type="submit" style="background:var(--c);border-color:var(--c);color:#fff">Add habit</button>
      </form>
    </section>

    <section class="card" style="--c:${tracker.color}">
      <div class="card-head"><h2 class="card-title">Habits ticked per day <span class="muted small">· last 4 weeks</span></h2></div>
      ${bars(dailyCounts(tracker, entries, 28, now), { color: tracker.color })}
    </section>`;
}

onClick('toggle-habit', el => {
  store.toggleHabit(el.dataset.tid, el.dataset.hid, el.dataset.date || today());
});

onSubmit('add-habit', form => {
  const name = String(new FormData(form).get('name') || '');
  if (name.trim()) store.addHabit(form.dataset.tid, name);
});

onChange('rename-habit', el => {
  store.renameHabit(el.dataset.tid, el.dataset.hid, el.value);
  requestRender();
});

onClick('remove-habit', async el => {
  const t = store.getTracker(el.dataset.tid);
  const h = t?.habits?.find(x => x.id === el.dataset.hid);
  if (!h) return;
  const n = (store.state.entries[t.id] || []).filter(e => e.h === h.id).length;
  const ok = await confirmDialog({
    title: `Remove “${h.name}”?`,
    message: n ? `This also deletes its ${n} recorded tick${n === 1 ? '' : 's'} and its streak.` : 'It has no recorded ticks yet.',
    confirmLabel: 'Remove habit', danger: true
  });
  if (ok) { store.removeHabit(t.id, h.id); toast('Habit removed.'); }
});
