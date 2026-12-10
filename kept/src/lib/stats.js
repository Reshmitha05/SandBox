// Pure analytics over trackers + entries. No DOM access, so it is unit-tested
// under plain Node (see tests/stats.test.js).
import { addDays, diffDays, periodRange, inRange, startOfWeek, parse, DAY_NAMES } from './dates.js';

/** The day an entry "counts" for streaks/goals. Tasks count when completed. */
export function activityDate(tracker, e) {
  if (tracker.mode === 'tasks') return e.done ? (e.doneOn || e.date || null) : null;
  return e.date || null;
}

/** Map of date -> number of countable entries. */
export function activityMap(tracker, entries) {
  const m = new Map();
  for (const e of entries || []) {
    const d = activityDate(tracker, e);
    if (d) m.set(d, (m.get(d) || 0) + 1);
  }
  return m;
}

/**
 * Current and longest streak (consecutive active days). A streak is still
 * "alive" if today has no activity yet but yesterday did.
 */
export function streaks(map, now) {
  let current = 0;
  let d = map.has(now) ? now : addDays(now, -1);
  while (map.has(d)) { current++; d = addDays(d, -1); }

  let longest = 0, run = 0, prev = null;
  for (const k of [...map.keys()].filter(k => k <= now).sort()) {
    run = prev && diffDays(k, prev) === 1 ? run + 1 : 1;
    if (run > longest) longest = run;
    prev = k;
  }
  return { current, longest, activeToday: map.has(now) };
}

/** Progress toward a tracker's goal in the current day/week/month. */
export function goalProgress(tracker, entries, now, weekStart = 1) {
  const g = tracker.goal;
  if (!g || !Number(g.target)) return null;
  const range = periodRange(g.per, now, weekStart);
  const metric = g.metric || 'count';
  let value = 0;
  for (const e of entries || []) {
    const d = activityDate(tracker, e);
    if (!d || !inRange(d, range)) continue;
    value += metric === 'count' ? 1 : (Number(e.v?.[metric]) || 0);
  }
  const target = Number(g.target);
  return { value, target, pct: Math.min(1, value / target), met: value >= target, per: g.per, metric, range };
}

/** Trackers that make sense to score (checklists don't have streaks). */
export const isStreakTracker = t => t.mode !== 'tasks';

/** Per-habit streaks for a habits tracker. */
export function habitStats(tracker, entries, now) {
  return (tracker.habits || []).map(habit => {
    const map = new Map();
    for (const e of entries || []) if (e.h === habit.id && e.date) map.set(e.date, 1);
    return { habit, map, ...streaks(map, now) };
  });
}

export function habitsDoneOn(tracker, entries, date) {
  const done = new Set((entries || []).filter(e => e.date === date).map(e => e.h));
  return (tracker.habits || []).filter(h => done.has(h.id)).map(h => h.id);
}

/** Counts per day for the last `days` days, oldest first. */
export function dailyCounts(tracker, entries, days, now) {
  const map = activityMap(tracker, entries);
  return Array.from({ length: days }, (_, i) => {
    const date = addDays(now, i - (days - 1));
    return { date, count: map.get(date) || 0 };
  });
}

/** Open dated tasks, soonest first. */
export function upcoming(trackers, entries, now, limit = 6) {
  const items = [];
  for (const t of trackers) {
    if (t.mode !== 'tasks') continue;
    for (const e of entries[t.id] || []) {
      if (!e.done && e.date) items.push({ t, e, date: e.date, overdue: e.date < now });
    }
  }
  items.sort((a, b) => a.date.localeCompare(b.date));
  return items.slice(0, limit);
}

/** Calendar-heatmap cells: `weeks` columns x 7 rows, ending this week. */
export function heatCells({ trackers, entries, filterId = '', weeks = 26, now, weekStart = 1 }) {
  const start = addDays(startOfWeek(now, weekStart), -(weeks - 1) * 7);
  const total = new Map();
  for (const t of trackers) {
    if (filterId && t.id !== filterId) continue;
    for (const [d, c] of activityMap(t, entries[t.id])) total.set(d, (total.get(d) || 0) + c);
  }
  let max = 0;
  const cells = [];
  for (let i = 0; i < weeks * 7; i++) {
    const date = addDays(start, i);
    const count = total.get(date) || 0;
    if (count > max) max = count;
    cells.push({ date, count, future: date > now });
  }
  return { cells, max };
}
export const heatLevel = (count, max) => (count <= 0 ? 0 : Math.max(1, Math.ceil((4 * count) / Math.max(max, 1))));

const PER_ADJ = { day: 'daily', week: 'weekly', month: 'monthly' };
export const perAdjective = per => PER_ADJ[per] || per;

export function metricUnit(tracker, metric) {
  if (!metric || metric === 'count') return '';
  const f = tracker.fields.find(f => f.id === metric);
  return f ? (f.unit || f.label.toLowerCase()) : '';
}

/** Short, human-readable observations. Deterministic - no AI needed. */
export function insights({ trackers, entries, now, weekStart = 1 }) {
  const out = [];
  const items = trackers.map(t => {
    const map = activityMap(t, entries[t.id]);
    return { t, map, s: streaks(map, now) };
  });

  const top = [...items].sort((a, b) => b.s.current - a.s.current)[0];
  if (top && top.s.current >= 2) {
    out.push({
      icon: '🔥',
      text: `${top.s.current}-day streak on ${top.t.name}` +
        (top.s.current >= top.s.longest ? ' — your longest yet.' : ` (best: ${top.s.longest}).`)
    });
  }

  // Like-for-like: compare the same number of elapsed days in each week.
  const thisStart = startOfWeek(now, weekStart);
  const prevStart = addDays(thisStart, -7);
  const elapsed = diffDays(now, thisStart);
  let cur = 0, prev = 0;
  for (const { map } of items) {
    for (const [d, c] of map) {
      if (inRange(d, [thisStart, now])) cur += c;
      else if (inRange(d, [prevStart, addDays(prevStart, elapsed)])) prev += c;
    }
  }
  if (prev >= 3) {
    const pct = Math.round(((cur - prev) / prev) * 100);
    if (Math.abs(pct) >= 10) {
      out.push({ icon: pct > 0 ? '📈' : '📉', text: `Activity is ${pct > 0 ? 'up' : 'down'} ${Math.abs(pct)}% compared with the same point last week.` });
    }
  }

  const dow = Array(7).fill(0);
  let total = 0;
  for (const { map } of items) for (const [d, c] of map) { dow[parse(d).getDay()] += c; total += c; }
  if (total >= 14) {
    out.push({ icon: '📅', text: `${DAY_NAMES[dow.indexOf(Math.max(...dow))]} is your most active day.` });
  }

  const near = trackers
    .map(t => ({ t, g: goalProgress(t, entries[t.id], now, weekStart) }))
    .filter(x => x.g && !x.g.met && x.g.value > 0)
    .sort((a, b) => b.g.pct - a.g.pct)[0];
  if (near) {
    const left = Math.round((near.g.target - near.g.value) * 10) / 10;
    const what = near.g.metric === 'count' ? (left === 1 ? 'entry' : 'entries') : metricUnit(near.t, near.g.metric);
    out.push({ icon: '🎯', text: `${left} more ${what} to hit your ${perAdjective(near.g.per)} goal for ${near.t.name}.` });
  }

  const lapsed = items
    .filter(x => x.map.size >= 3)
    .map(x => ({ ...x, gap: diffDays(now, [...x.map.keys()].sort().pop()) }))
    .filter(x => x.gap >= 7)
    .sort((a, b) => b.gap - a.gap)[0];
  if (lapsed) out.push({ icon: '💤', text: `It's been ${lapsed.gap} days since your last ${lapsed.t.name} entry.` });

  return out.slice(0, 4);
}
