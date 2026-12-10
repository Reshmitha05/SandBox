import { esc } from '../lib/util.js';
import { today, formatDate, relativeDay, addDays } from '../lib/dates.js';
import { activityMap, streaks, goalProgress, dailyCounts, upcoming, heatCells, insights, metricUnit, perAdjective } from '../lib/stats.js';
import { ring, heatmap, weekDots } from '../ui/charts.js';
import { onClick, onChange } from '../ui/events.js';
import { openEntryModal } from '../ui/entryForm.js';
import * as store from '../data/store.js';
import { toast } from '../ui/toast.js';
import { buildShareCard } from '../lib/shareCard.js';
import { APP_NAME, TAGLINE } from '../config.js';
import { download } from '../lib/util.js';
import { requestRender } from '../ui/render.js';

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

  const rows = trackers.map(t => {
    const map = activityMap(t, entries[t.id]);
    return { t, map, s: streaks(map, now), g: goalProgress(t, entries[t.id], now, ws), days: dailyCounts(t, entries[t.id], 7, now) };
  });

  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

  // Headline stats
  const best = [...rows].sort((a, b) => b.s.current - a.s.current)[0];
  const weekCount = rows.reduce((n, r) => n + r.days.reduce((m, d) => m + d.count, 0), 0);
  const activeDays30 = new Set(rows.flatMap(r => [...r.map.keys()].filter(d => d <= now && d > addDays(now, -30)))).size;
  const goalRows = rows.filter(r => r.g);
  const goalsMet = goalRows.filter(r => r.g.met).length;

  const due = upcoming(trackers, entries, now, 5);
  const tips = insights({ trackers, entries, now, weekStart: ws });
  const heat = heatCells({ trackers, entries, filterId: heatFilter, now, weekStart: ws });
  const heatTracker = trackers.find(t => t.id === heatFilter);

  el.innerHTML = `
    <header class="page-head">
      <div>
        <p class="eyebrow">${esc(formatDate(now, { weekday: 'long', month: 'long', day: 'numeric' }))}</p>
        <h1>${greeting}</h1>
      </div>
      <div class="head-actions">
        <button class="btn" data-action="share-card" title="Create a picture of your progress">↗ Share progress</button>
        <button class="btn btn-primary" data-action="new-tracker">＋ New tracker</button>
      </div>
    </header>

    <section class="stats" aria-label="Summary">
      ${stat(best.s.current ? `${best.s.current}<small>d</small>` : '—', 'Best current streak', best.s.current ? `${best.t.icon} ${best.t.name}` : 'Log something today')}
      ${stat(weekCount, 'Entries, last 7 days', `${rows.length} tracker${rows.length === 1 ? '' : 's'}`)}
      ${stat(activeDays30, 'Active days, last 30', `${Math.round((activeDays30 / 30) * 100)}% consistency`)}
      ${stat(goalRows.length ? `${goalsMet}<small>/${goalRows.length}</small>` : '—', 'Goals met', goalRows.length ? 'this period' : 'Add a goal to a tracker')}
    </section>

    <div class="grid-2">
      <section class="card" aria-labelledby="today-h">
        <h2 id="today-h" class="card-title">Today</h2>
        <ul class="today-list">
          ${rows.map(r => todayRow(r, now)).join('')}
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
              <input type="checkbox" class="entry-check" data-action="toggle-done" data-tid="${esc(u.t.id)}" data-id="${esc(u.e.id)}" aria-label="Mark done">
              <a href="#/t/${esc(u.t.id)}"><span class="tr-icon" style="--c:${u.t.color}">${esc(u.t.icon)}</span> ${esc(taskTitle(u.t, u.e))}</a>
              <span class="entry-date ${u.overdue ? 'overdue' : ''}">${esc(relativeDay(u.date, now))}</span>
            </li>`).join('')}</ul>`
            : `<p class="muted small">No dated tasks. Add a <b>Tasks</b> tracker to see deadlines here.</p>`}
        </section>
      </div>
    </div>

    ${goalRows.length ? `<section class="card" aria-labelledby="goal-h">
      <h2 id="goal-h" class="card-title">Goals</h2>
      <div class="goal-grid">
        ${goalRows.map(r => goalCard(r)).join('')}
      </div>
    </section>` : ''}

    <section class="card" aria-labelledby="heat-h">
      <div class="card-head">
        <h2 id="heat-h" class="card-title">Consistency <span class="muted small">· last 26 weeks</span></h2>
        <select data-change="heat-filter" aria-label="Tracker to show">
          <option value="">All trackers</option>
          ${trackers.map(t => `<option value="${esc(t.id)}" ${t.id === heatFilter ? 'selected' : ''}>${esc(t.icon)} ${esc(t.name)}</option>`).join('')}
        </select>
      </div>
      ${heatmap(heat, { color: heatTracker?.color })}
      <div class="heat-legend muted small">Less <span class="heat-cell l0"></span><span class="heat-cell l1"></span><span class="heat-cell l2"></span><span class="heat-cell l3"></span><span class="heat-cell l4"></span> More</div>
    </section>`;
}

const stat = (value, label, sub) =>
  `<div class="stat"><div class="stat-value">${value}</div><div class="stat-label">${esc(label)}</div><div class="stat-sub">${esc(sub)}</div></div>`;

function taskTitle(t, e) {
  const f = t.fields.find(f => f.type === 'text' && e.v?.[f.id]);
  return f ? e.v[f.id] : t.name;
}

function todayRow({ t, s, days }, now) {
  const todayCount = days[days.length - 1].count;
  let action;
  if (t.mode === 'tasks') {
    const open = (store.state.entries[t.id] || []).filter(e => !e.done && e.date && e.date <= now).length;
    action = open
      ? `<a class="btn btn-sm" href="#/t/${esc(t.id)}">${open} due</a>`
      : `<a class="btn btn-sm btn-ghost" href="#/t/${esc(t.id)}">Open</a>`;
  } else if (t.quick) {
    action = `<button type="button" class="btn btn-sm check-btn ${todayCount ? 'is-on' : ''}" data-action="checkin" data-id="${esc(t.id)}" aria-pressed="${Boolean(todayCount)}">${todayCount ? '✓ Done' : 'Check in'}</button>`;
  } else {
    action = `<button type="button" class="btn btn-sm ${todayCount ? '' : 'btn-primary'}" data-action="quick-add" data-id="${esc(t.id)}">${todayCount ? `＋ Add (${todayCount} today)` : '＋ Log'}</button>`;
  }
  return `<li class="today-row" style="--c:${t.color}">
    <a class="today-name" href="#/t/${esc(t.id)}"><span class="tr-icon">${esc(t.icon)}</span><span>${esc(t.name)}</span></a>
    ${s.current ? `<span class="streak" title="Current streak">🔥 ${s.current}</span>` : '<span class="streak none"></span>'}
    ${weekDots(days)}
    ${action}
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
onClick('checkin', el => {
  const on = store.toggleCheckIn(el.dataset.id);
  const t = store.getTracker(el.dataset.id);
  toast(on ? `Checked in: ${t.name} 🎉` : 'Check-in removed.');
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
