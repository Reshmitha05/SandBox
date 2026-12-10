import test from 'node:test';
import assert from 'node:assert/strict';
import { activityMap, streaks, goalProgress, heatCells, heatLevel, upcoming, insights, dailyCounts, habitStats, habitsDoneOn, isStreakTracker } from '../src/lib/stats.js';
import { addDays, startOfWeek, periodRange, diffDays, relativeDay } from '../src/lib/dates.js';
import { toCSV, csvEscape } from '../src/lib/csv.js';
import { generateICSText } from '../src/lib/ics.js';
import { TEMPLATES, instantiate, sampleEntries } from '../src/lib/templates.js';
import { mulberry32 } from '../src/lib/util.js';

const NOW = '2026-12-10'; // a Thursday
const log = { id: 't', name: 'Log', mode: 'log', fields: [{ id: 'm', label: 'Minutes', type: 'number', unit: 'min' }], goal: null };
const e = (date, v = {}, extra = {}) => ({ id: date + Math.random(), date, v, ...extra });

test('date helpers', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2026-03-01', -1), '2026-02-28');
  assert.equal(diffDays('2026-12-10', '2026-12-01'), 9);
  assert.equal(startOfWeek(NOW, 1), '2026-12-07');
  assert.equal(startOfWeek(NOW, 0), '2026-12-06');
  assert.deepEqual(periodRange('week', NOW, 1), ['2026-12-07', '2026-12-13']);
  assert.deepEqual(periodRange('month', NOW), ['2026-12-01', '2026-12-31']);
  assert.equal(relativeDay(NOW, NOW), 'Today');
  assert.equal(relativeDay('2026-12-11', NOW), 'Tomorrow');
});

test('date helpers are DST-safe', () => {
  // US clocks change 2026-03-08; spanning it must still be exactly 1 day apart.
  assert.equal(diffDays('2026-03-09', '2026-03-08'), 1);
  assert.equal(addDays('2026-03-07', 2), '2026-03-09');
});

test('streak: counts consecutive days ending today', () => {
  const map = activityMap(log, [e(NOW), e(addDays(NOW, -1)), e(addDays(NOW, -2)), e(addDays(NOW, -4))]);
  assert.deepEqual(streaks(map, NOW), { current: 3, longest: 3, activeToday: true });
});

test('streak: stays alive if only yesterday is logged, dies after a gap', () => {
  const alive = streaks(activityMap(log, [e(addDays(NOW, -1)), e(addDays(NOW, -2))]), NOW);
  assert.equal(alive.current, 2);
  assert.equal(alive.activeToday, false);
  const dead = streaks(activityMap(log, [e(addDays(NOW, -2)), e(addDays(NOW, -3))]), NOW);
  assert.equal(dead.current, 0);
  assert.equal(dead.longest, 2);
});

test('streak: longest is tracked independently of current', () => {
  const dates = [-30, -29, -28, -27, -26, -1, 0].map(n => e(addDays(NOW, n)));
  const s = streaks(activityMap(log, dates), NOW);
  assert.equal(s.current, 2);
  assert.equal(s.longest, 5);
});

test('streak: multiple entries in one day count once', () => {
  const s = streaks(activityMap(log, [e(NOW), e(NOW), e(NOW)]), NOW);
  assert.equal(s.current, 1);
});

test('tasks count toward activity only when done, on the day they were completed', () => {
  const tasks = { id: 'k', name: 'Tasks', mode: 'tasks', fields: [] };
  const map = activityMap(tasks, [
    e('2026-12-20', {}, { done: false }),
    e('2026-12-01', {}, { done: true, doneOn: NOW }),
    e('2026-12-02', {}, { done: true }) // legacy: falls back to due date
  ]);
  assert.equal(map.get(NOW), 1);
  assert.equal(map.get('2026-12-02'), 1);
  assert.equal(map.has('2026-12-20'), false);
});

test('goal progress: count metric within the current week', () => {
  const t = { ...log, goal: { target: 3, per: 'week', metric: 'count' } };
  const g = goalProgress(t, [e('2026-12-07'), e('2026-12-09'), e('2026-12-06') /* last week */], NOW, 1);
  assert.equal(g.value, 2);
  assert.equal(g.met, false);
  assert.ok(Math.abs(g.pct - 2 / 3) < 1e-9);
});

test('goal progress: sum metric, caps pct at 1, respects week start', () => {
  const t = { ...log, goal: { target: 60, per: 'week', metric: 'm' } };
  const entries = [e('2026-12-06', { m: 45 }), e('2026-12-08', { m: 50 }), e('2026-12-09', { m: 'junk' })];
  const mon = goalProgress(t, entries, NOW, 1);
  assert.equal(mon.value, 50); // Sunday 6th belongs to the previous Mon-start week
  const sun = goalProgress(t, entries, NOW, 0);
  assert.equal(sun.value, 95);
  assert.equal(sun.pct, 1);
  assert.equal(sun.met, true);
});

test('goal progress: no goal -> null', () => {
  assert.equal(goalProgress(log, [], NOW), null);
  assert.equal(goalProgress({ ...log, goal: { target: 0, per: 'day' } }, [], NOW), null);
});

test('dailyCounts returns oldest-first window ending today', () => {
  const d = dailyCounts(log, [e(NOW), e(NOW), e(addDays(NOW, -1))], 3, NOW);
  assert.deepEqual(d.map(x => x.count), [0, 1, 2]);
  assert.equal(d[2].date, NOW);
});

test('heatCells covers whole weeks, marks future days, and levels scale', () => {
  const t = { ...log, id: 'a' };
  const { cells, max } = heatCells({ trackers: [t], entries: { a: [e(NOW), e(NOW), e(NOW), e(NOW)] }, weeks: 4, now: NOW, weekStart: 1 });
  assert.equal(cells.length, 28);
  assert.equal(cells[0].date, addDays(startOfWeek(NOW, 1), -21));
  assert.equal(max, 4);
  assert.ok(cells.some(c => c.future));
  assert.equal(heatLevel(0, 4), 0);
  assert.equal(heatLevel(1, 4), 1);
  assert.equal(heatLevel(4, 4), 4);
});

test('upcoming lists open dated tasks, soonest first, flags overdue', () => {
  const t = { id: 't', name: 'T', mode: 'tasks', fields: [] };
  const items = upcoming([t], { t: [e('2026-12-20', {}, { done: false }), e('2026-12-08', {}, { done: false }), e('2026-12-09', {}, { done: true }), e('', {}, { done: false })] }, NOW);
  assert.deepEqual(items.map(i => i.date), ['2026-12-08', '2026-12-20']);
  assert.equal(items[0].overdue, true);
  assert.equal(items[1].overdue, false);
});

test('insights: streak + week-over-week + nearly-there goal', () => {
  const t = { ...log, id: 'a', name: 'Run', goal: { target: 5, per: 'week', metric: 'count' } };
  const entries = [
    ...[0, 1, 2, 3].map(n => e(addDays(NOW, -n))),          // this week (Mon..Thu): 4
    e(addDays(NOW, -7)), e(addDays(NOW, -8)), e(addDays(NOW, -9)) // same point last week: 3
  ];
  const out = insights({ trackers: [t], entries: { a: entries }, now: NOW, weekStart: 1 });
  const text = out.map(o => o.text).join(' | ');
  assert.match(text, /4-day streak on Run/);
  assert.match(text, /up 33%/);
  assert.match(text, /1 more entry to hit your weekly goal for Run/);
});

test('insights: ignores week-over-week noise when last week had too little data', () => {
  const t = { ...log, id: 'a' };
  const out = insights({ trackers: [t], entries: { a: [e(NOW), e(addDays(NOW, -7))] }, now: NOW, weekStart: 1 });
  assert.ok(!out.some(o => /compared with/.test(o.text)));
});

test('insights: empty data produces no insights and does not throw', () => {
  assert.deepEqual(insights({ trackers: [], entries: {}, now: NOW }), []);
  assert.deepEqual(insights({ trackers: [log], entries: { t: [] }, now: NOW }), []);
});

test('CSV: quoting and formula-injection protection', () => {
  assert.equal(csvEscape('a,b'), '"a,b"');
  assert.equal(csvEscape('say "hi"'), '"say ""hi"""');
  assert.equal(csvEscape('=SUM(A1:A9)'), "'=SUM(A1:A9)");
  assert.equal(csvEscape('-5'), '-5'); // real negative numbers stay numeric
  const csv = toCSV(log, [e('2026-12-02', { m: 30 }), e('2026-12-01', { m: 10 })]);
  assert.equal(csv.split('\r\n')[0], 'date,Minutes');
  assert.equal(csv.split('\r\n')[1], '2026-12-01,10'); // sorted by date
});

test('ICS: valid all-day events with escaped text', () => {
  const ics = generateICSText([{ uid: 'x1', date: '2026-12-31', title: 'Pay; rent, now' }]);
  assert.match(ics, /BEGIN:VCALENDAR/);
  assert.match(ics, /DTSTART;VALUE=DATE:20261231/);
  assert.match(ics, /DTEND;VALUE=DATE:20270101/);
  assert.match(ics, /SUMMARY:Pay\\; rent\\, now/);
  assert.match(ics, /\r\nEND:VCALENDAR$/);
});

test('every template is self-consistent', () => {
  for (const tpl of TEMPLATES) {
    const t = instantiate(tpl);
    const ids = t.fields.map(f => f.id);
    assert.equal(new Set(ids).size, ids.length, `${tpl.id}: duplicate field ids`);
    if (t.goal && t.goal.metric !== 'count') {
      const f = t.fields.find(f => f.id === t.goal.metric);
      assert.ok(f && f.type === 'number', `${tpl.id}: goal metric must reference a number field`);
    }
    for (const f of t.fields) if (f.type === 'select') assert.ok(f.options?.length, `${tpl.id}: select needs options`);
    const rows = sampleEntries(tpl, NOW, mulberry32(1), t);
    assert.ok(rows.length > 0, `${tpl.id}: sample data should not be empty`);
    for (const r of rows) assert.ok(r.date <= addDays(NOW, 40), `${tpl.id}: sample date sane`);
  }
});

test('sample data is deterministic', () => {
  const tpl = TEMPLATES.find(t => t.id === 'study');
  const a = JSON.stringify(sampleEntries(tpl, NOW, mulberry32(7), instantiate(tpl)));
  const b = JSON.stringify(sampleEntries(tpl, NOW, mulberry32(7), instantiate(tpl)));
  assert.equal(a, b);
});

test('habits: one tracker, per-habit streaks and per-day ticks', () => {
  const t = { id: 'h', mode: 'habits', fields: [], habits: [{ id: 'a', name: 'Water' }, { id: 'b', name: 'Read' }] };
  const rows = [
    { id: '1', date: NOW, h: 'a', v: {} }, { id: '2', date: addDays(NOW, -1), h: 'a', v: {} },
    { id: '3', date: addDays(NOW, -1), h: 'b', v: {} }
  ];
  const [a, b] = habitStats(t, rows, NOW);
  assert.equal(a.current, 2);
  assert.equal(b.current, 1); // read yesterday only: streak still alive
  assert.equal(b.activeToday, false);
  assert.deepEqual(habitsDoneOn(t, rows, NOW), ['a']);
  assert.deepEqual(habitsDoneOn(t, rows, addDays(NOW, -1)), ['a', 'b']);
});

test('habits CSV has one yes/no column per habit', () => {
  const t = { id: 'h', name: 'Habits', mode: 'habits', fields: [], habits: [{ id: 'a', name: 'Water' }, { id: 'b', name: 'Read' }] };
  const csv = toCSV(t, [{ id: '1', date: NOW, h: 'a', v: {} }]);
  const lines = csv.trim().split(/\r?\n/);
  assert.equal(lines[0], 'date,Water,Read');
  assert.match(lines[1], new RegExp(NOW + ',yes,(no)?'));
});

test('checklists are not scored like streak trackers', () => {
  assert.equal(isStreakTracker({ mode: 'tasks' }), false);
  assert.equal(isStreakTracker({ mode: 'habits' }), true);
  assert.equal(isStreakTracker({ mode: 'log' }), true);
});
