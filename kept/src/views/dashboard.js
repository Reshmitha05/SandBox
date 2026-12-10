import { esc, download } from '../lib/util.js';
import { today, formatDate, relativeDay, addDays } from '../lib/dates.js';
import { activityMap, streaks, goalProgress, dailyCounts, upcoming, heatCells, insights, metricUnit, perAdjective, isStreakTracker, habitsDoneOn } from '../lib/stats.js';
import { ring, heatmap, weekDots } from '../ui/charts.js';
import { onClick, onChange } from '../ui/events.js';
import { openEntryModal } from '../ui/entryForm.js';
import * as store from '../data/store.js';
import { toast } from '../ui/toast.js';
import { requestRender } from '../ui/render.js';
import { buildShareCard } from '../lib/shareCard.js';
import { APP_NAME, TAGLINE } from '../config.js';

let heatFilter = '';

const fmt = n => (Math.round(n * 10) / 10).toLocaleString();

export function renderDashboard(el) {
  const { trackers, settings } = store.state.meta;
  const { entries } = store.state;
  const now = today();
  const ws = settings.weekStart;

  if (!trackers.length) {
    el.innerHTML = `
      <header class="page-head"><div><p class="eyebrow">${esc(formatDate(now, { weekday: 'long', month: 'long', day: 'numeric' }))}</p><h1>Today</h1></div></header>
      <div class="empty-hero">
        <div class="empty-icon">🌱</div>
        <h2>Nothing to track yet</h2>
        <p class="muted">Create your first tracker — it takes about ten seconds.</p>
        <button class="btn btn-primary" data-action="new-tracker">Create a tracker</button>
      </div>`;
    return;
  }

  // Checklists don't have streaks, goals or heatmaps — only logs and habits are scored.
  const scored = trackers.filter(isStreakTracker);
  const rows = scored.map(t => {
    const map = activityMap(t, entries[t.id]);
    return { t, map, s: streaks(map, now), g: goalProgress(t, entries[t.id], now, ws), days: dailyCounts(t, entries[t.id], 7, now) };
  });

  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

  const best = [...rows].sort((a, b) => b.s.current - a.s.current)[0];
  const weekCount = rows.reduce((n, r) => n + r.days.reduce((m, d) => m + d.count, 0), 0);
  const activeDays30 = new Set(rows.flatMap(r => [...r.map.keys()].filter(d => d <= now && d > addDays(now, -30)))).size;
  const goalRows = rows.filter(r => r.g);
  const goalsMet = goalRows.filter(r => r.g.met).length;

  const due = upcoming(trackers, entries, now, 5);
  const tips = insights({ trackers: scored, entries, now, weekStart: ws });
  const heat = heatCells({ trackers: scored, entries, filterId: heatFilter, now, weekStart: ws });
  const heatTracker = scored.find(t => t.id === heatFilter);

  el.innerHTML = `
    <header class="page-head">
      <div>
        <p class="eyebrow">${esc(formatDate(now, { weekday: 'long', month: 'long', day: 'numeric' }))}</p>
        <h1>${greeting}</h1>
      </div>
      <div class="head-actions">
        ${scored.length ? '<button class="btn" data-action="share-card" title="Create a picture of your progress">↗ Share progress</button>' : ''}
        <button class="btn btn-primary" data-action="new-tracker">＋ New tracker</button>
      </div>
    </header>

    ${scored.length ? `<section class="stats" aria-label="Summary">
      ${stat(best && best.s.current ? `${best.s.current}<small>d</small>` : '—', 'Best current streak', best && best.s.current ? `${best.t.icon} ${best.t.name}` : 'Tick something today')}
      ${stat(weekCount, 'Ticks & entries, last 7 days', `${scored.length} tracker${scored.length === 1 ? '' : 's'}`)}
      ${stat(activeDays30, 'Active days, last 30', `${Math.round((activeDays30 / 30) * 100)}% consistency`)}
      ${stat(goalRows.length ? `${goalsMet}<small>/${goalRows.length}</small>` : '—', 'Goals met', goalRows.length ? 'this period' : 'Add a goal to a tracker')}
    </section>` : ''}

    <div class="grid-2">
      <section class="card" aria-labelledby="today-h">
        <h2 id="today-h" class="card-title">Today</h2>
        <ul class="today-list">
          ${trackers.map(t => todayRow(t, rows.find(r => r.t.id === t.id), now)).join('')}
        </ul>
      </section>

      <div class="stack">
        ${tips.length ? `<section class="card" aria-labelledby="ins-h">
          <h2 id="ins-h" class="card-title">Insights</h2>
          <ul class="insights">${tips.map(i => `<li><span aria-hidden="true">${i.icon}</span><span>${esc(i.text)}</span></li>`).join('')}</ul>
        </section>` : ''}

        <section class="card" aria-labelledby="up-h">
          <h2 id="up-h" class="card-title">Coming up</h2>
          ${due.length ? `<ul class="upcoming">${due.map(u => `
            <li>
              <input type="checkbox" class="entry-check" data-action="toggle-done" data-tid="${esc(u.t.id)}" data-id="${esc(u.e.id)}" aria-label="Mark “${esc(taskTitle(u.t, u.e))}” as done">
              <a href="#/t/${esc(u.t.id)}"><span class="tr-icon" style="--c:${u.t.color}">${esc(u.t.icon)}</span> ${esc(taskTitle(u.t, u.e))}</a>
              <span class="entry-date ${u.overdue ? 'overdue' : ''}">${esc(relativeDay(u.date, now))}</span>
            </li>`).join('')}</ul>`
            : `<p class="muted small">No deadlines. Add a date to any task on a <b>To-do list</b> and it shows up here.</p>`}
        </section>
      </div>
    </div>

    ${goalRows.length ? `<section class="card" aria-labelledby="goal-h">
      <h2 id="goal-h" class="card-title">Goals</h2>
      <div class="goal-grid">
        ${goalRows.map(r => goalCard(r)).join('')}
      </div>
    </section>` : ''}

    ${scored.length ? `<section class="card" aria-labelledby="heat-h">
      <div class="card-head">
        <h2 id="heat-h" class="card-title">Consistency <span class="muted small">· last 26 weeks</span></h2>
        <select data-change="heat-filter" aria-label="Tracker to show">
          <option value="">All trackers</option>
          ${scored.map(t => `<option value="${esc(t.id)}" ${t.id === heatFilter ? 'selected' : ''}>${esc(t.icon)} ${esc(t.name)}</option>`).join('')}
        </select>
      </div>
      ${heatmap(heat, { color: heatTracker?.color })}
      <div class="heat-legend muted small">Less <span class="heat-cell l0"></span><span class="heat-cell l1"></span><span class="heat-cell l2"></span><span class="heat-cell l3"></span><span class="heat-cell l4"></span> More</div>
    </section>` : ''}`;
}

const stat = (value, label, sub) =>
  `<div class="stat"><div class="stat-value">${value}</div><div class="stat-label">${esc(label)}</div><div class="stat-sub">${esc(sub)}</div></div>`;

function taskTitle(t, e) {
  const f = t.fields.find(f => f.type === 'text' && e.v?.[f.id]);
  return f ? e.v[f.id] : 'Task';
}

function todayRow(t, r, now) {
  const link = `<a class="today-name" href="#/t/${esc(t.id)}"><span class="tr-icon">${esc(t.icon)}</span><span>${esc(t.name)}</span></a>`;

  if (t.mode === 'habits') {
    const habits = t.habits || [];
    const done = new Set(habitsDoneOn(t, store.state.entries[t.id] || [], now));
    return `<li class="today-habits" style="--c:${t.color}">
      <div class="th-line">${link}
        <span class="muted small">${done.size}/${habits.length} done${r?.s.current ? ` · 🔥 ${r.s.current}` : ''}</span></div>
      ${habits.length
        ? `<div class="habit-pills">${habits.map(h => `<label class="habit-pill ${done.has(h.id) ? 'on' : ''}">
            <input type="checkbox" data-action="toggle-habit" data-tid="${esc(t.id)}" data-hid="${esc(h.id)}" ${done.has(h.id) ? 'checked' : ''}><span>${esc(h.name)}</span></label>`).join('')}</div>`
        : `<p class="muted small">No habits yet. <a href="#/t/${esc(t.id)}">Add some</a>.</p>`}
    </li>`;
  }

  if (t.mode === 'tasks') {
    const all = store.state.entries[t.id] || [];
    const open = all.filter(e => !e.done);
    const overdue = open.filter(e => e.date && e.date < now).length;
    const label = !all.length ? 'Add tasks' : open.length ? `${open.length} to do${overdue ? ` · ${overdue} overdue` : ''}` : '✓ All done';
    return `<li class="today-row" style="--c:${t.color}">${link}<span></span><span></span>
      <a class="btn btn-sm ${open.length ? '' : 'btn-ghost'}" href="#/t/${esc(t.id)}">${esc(label)}</a></li>`;
  }

  const todayCount = r.days[r.days.length - 1].count;
  return `<li class="today-row" style="--c:${t.color}">
    ${link}
    ${r.s.current ? `<span class="streak" title="Current streak">🔥 ${r.s.current}</span>` : '<span class="streak none"></span>'}
    ${weekDots(r.days)}
    <button type="button" class="btn btn-sm ${todayCount ? '' : 'btn-primary'}" data-action="quick-add" data-id="${esc(t.id)}">${todayCount ? `＋ Add (${todayCount} today)` : '＋ Log'}</button>
  </li>`;
}

function goalCard({ t, g }) {
  const unit = g.metric === 'count' ? (g.target === 1 ? 'entry' : 'entries') : metricUnit(t, g.metric);
  return `<a class="goal" href="#/t/${esc(t.id)}" style="--c:${t.color}">
    ${ring(g.pct, { color: t.color, text: `${Math.round(g.pct * 100)}%` })}
    <div>
      <div class="goal-name">${esc(t.icon)} ${esc(t.name)}</div>
      <div class="goal-num"><b>${fmt(g.value)}</b> / ${fmt(g.target)} ${esc(unit)}</div>
      <div class="muted small">${esc(perAdjective(g.per))}${g.met ? ' · 🎉 done' : ''}</div>
    </div>
  </a>`;
}

onClick('quick-add', el => {
  const t = store.getTracker(el.dataset.id);
  if (t) openEntryModal(t);
});
onChange('heat-filter', el => { heatFilter = el.value; requestRender(); });

onClick('share-card', async () => {
  const { trackers } = store.state.meta;
  const blob = await buildShareCard({ trackers, entries: store.state.entries, now: today(), appName: APP_NAME, tagline: TAGLINE });
  const file = new File([blob], `${APP_NAME.toLowerCase()}-progress-${today()}.png`, { type: 'image/png' });
  try {
    if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: `My progress in ${APP_NAME}` }); return; }
  } catch (e) { if (e.name === 'AbortError') return; }
  download(file.name, blob, 'image/png');
  toast('Progress card downloaded.');
});
