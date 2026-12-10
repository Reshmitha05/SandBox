// Starter templates. Everything here is deliberately generic: the point of the
// app is that *you* decide what to track, so these are only starting points.
//
// Three kinds of tracker (`mode`):
//   log     - entries with your own fields (study sessions, workouts, spending…)
//   tasks   - a plain checklist: tick items off, optional deadline
//   habits  - one tracker holding many habits; tick the ones you did each day
import { addDays } from './dates.js';
import { shortId } from './util.js';

export const PALETTE = ['#34806c', '#396dd4', '#bd4f2d', '#8a4fbf', '#c14469', '#0d7d8d', '#926a09', '#6b7280'];
export const PALETTE_NAMES = ['Green', 'Blue', 'Orange', 'Purple', 'Pink', 'Teal', 'Gold', 'Grey'];
export const ICONS = ['✅', '📚', '💪', '📖', '🎯', '🌤', '✔️', '🚀', '💸', '🗓', '🧘', '🎵', '🧠', '💧', '🛌', '🎨', '💻', '🌱', '🏃', '🍎', '✍️', '🧹', '🎮', '📝'];

export const TASK_FIELDS = [{ id: 'task', label: 'Task', type: 'text', required: true }];

const pick = (r, a) => a[Math.floor(r() * a.length)];
const int = (r, lo, hi) => lo + Math.floor(r() * (hi - lo + 1));

export const TEMPLATES = [
  {
    id: 'habits', name: 'Daily habits', icon: '✅', color: PALETTE[0], mode: 'habits',
    desc: 'Several habits in one place. Just tick what you did today.',
    fields: [],
    habits: ['Drink water', 'Read 10 pages', 'Exercise', 'Meditate'],
    sample: { habitP: [0.85, 0.62, 0.5, 0.7] }
  },
  {
    id: 'todo', name: 'To-do list', icon: '✔️', color: PALETTE[7], mode: 'tasks',
    desc: 'A simple checklist. Add tasks, tick them off, set a deadline if you want.',
    fields: TASK_FIELDS,
    sampleTasks: [
      { v: { task: 'Book dentist appointment' }, offset: 1 },
      { v: { task: 'Renew passport' }, offset: 5 },
      { v: { task: 'Reply to pending emails' }, offset: -1 },
      { v: { task: 'Plan next week' }, offset: null },
      { v: { task: 'Buy a birthday gift' }, offset: 9 },
      { v: { task: 'Pay electricity bill' }, offset: -3, doneAgo: 3 },
      { v: { task: 'Clean the workspace' }, offset: null, doneAgo: 1 },
      { v: { task: 'Back up photos' }, offset: 0, doneAgo: 0 }
    ]
  },
  {
    id: 'study', name: 'Study sessions', icon: '📚', color: PALETTE[1],
    desc: 'Log focused time by subject.',
    fields: [
      { id: 'subject', label: 'Subject', type: 'text', required: true },
      { id: 'minutes', label: 'Duration', type: 'number', unit: 'min' },
      { id: 'focus', label: 'Focus', type: 'rating' },
      { id: 'notes', label: 'Notes', type: 'longtext' }
    ],
    goal: { target: 300, per: 'week', metric: 'minutes' },
    sample: { p: 0.7, make: r => ({ subject: pick(r, ['Mathematics', 'Chemistry', 'History', 'Spanish', 'Statistics']), minutes: int(r, 25, 95), focus: int(r, 2, 5) }) }
  },
  {
    id: 'workout', name: 'Workouts', icon: '💪', color: PALETTE[2],
    desc: 'Sessions, duration and how hard it felt.',
    fields: [
      { id: 'type', label: 'Type', type: 'select', options: ['Strength', 'Cardio', 'Mobility', 'Sport', 'Other'] },
      { id: 'minutes', label: 'Duration', type: 'number', unit: 'min' },
      { id: 'effort', label: 'Effort', type: 'rating' },
      { id: 'notes', label: 'Notes', type: 'longtext' }
    ],
    goal: { target: 3, per: 'week', metric: 'count' },
    sample: { p: 0.45, make: r => ({ type: pick(r, ['Strength', 'Strength', 'Cardio', 'Mobility', 'Sport']), minutes: int(r, 25, 70), effort: int(r, 2, 5) }) }
  },
  {
    id: 'reading', name: 'Reading', icon: '📖', color: PALETTE[3],
    desc: 'Books, articles, pages read.',
    fields: [
      { id: 'title', label: 'Title', type: 'text', required: true },
      { id: 'pages', label: 'Pages', type: 'number', unit: 'pages' },
      { id: 'rating', label: 'Rating', type: 'rating' },
      { id: 'notes', label: 'Notes', type: 'longtext' }
    ],
    goal: { target: 100, per: 'week', metric: 'pages' },
    sample: { p: 0.6, make: r => ({ title: pick(r, ['The Pragmatic Programmer', 'Deep Work', 'Atomic Habits', 'Sapiens', 'Thinking, Fast and Slow']), pages: int(r, 8, 45), rating: int(r, 3, 5) }) }
  },
  {
    id: 'practice', name: 'Skill practice', icon: '🎯', color: PALETTE[5],
    desc: 'Music, language, coding, drawing — anything you drill.',
    fields: [
      { id: 'skill', label: 'What you practised', type: 'text', required: true },
      { id: 'minutes', label: 'Duration', type: 'number', unit: 'min' },
      { id: 'notes', label: 'Notes', type: 'longtext' }
    ],
    goal: { target: 150, per: 'week', metric: 'minutes' },
    sample: { p: 0.55, make: r => ({ skill: pick(r, ['Scales', 'Vocabulary drills', 'Sketching', 'Algorithm problems', 'Chord changes']), minutes: int(r, 15, 50) }) }
  },
  {
    id: 'mood', name: 'Mood & journal', icon: '🌤', color: PALETTE[6],
    desc: 'A quick daily check-in with yourself.',
    fields: [
      { id: 'mood', label: 'Mood', type: 'rating' },
      { id: 'energy', label: 'Energy', type: 'rating' },
      { id: 'gratitude', label: 'One good thing today', type: 'longtext' }
    ],
    goal: { target: 5, per: 'week', metric: 'count' },
    sample: { p: 0.6, make: r => ({ mood: int(r, 2, 5), energy: int(r, 2, 5), gratitude: pick(r, ['A long walk after lunch.', 'Finished something I had been putting off.', 'Coffee with a friend.', 'Slept properly for once.']) }) }
  },
  {
    id: 'spending', name: 'Spending', icon: '💸', color: PALETTE[0],
    desc: 'Track what you spend and where.',
    fields: [
      { id: 'item', label: 'Item', type: 'text', required: true },
      { id: 'amount', label: 'Amount', type: 'number' },
      { id: 'category', label: 'Category', type: 'select', options: ['Food', 'Transport', 'Home', 'Fun', 'Health', 'Other'] }
    ],
    goal: { target: 200, per: 'week', metric: 'amount' },
    sample: { p: 0.6, make: r => ({ item: pick(r, ['Groceries', 'Coffee', 'Bus pass', 'Lunch out', 'Cinema', 'Pharmacy']), amount: int(r, 3, 45), category: pick(r, ['Food', 'Food', 'Transport', 'Fun', 'Home', 'Health']) }) }
  },
  {
    id: 'review', name: 'Weekly review', icon: '🗓', color: PALETTE[1],
    desc: 'Five calm minutes to reflect and reset.',
    fields: [
      { id: 'well', label: 'What went well', type: 'longtext' },
      { id: 'slipped', label: 'What slipped', type: 'longtext' },
      { id: 'next', label: 'Focus for next week', type: 'longtext' }
    ],
    goal: { target: 1, per: 'week', metric: 'count' },
    sample: { p: 0.14, make: r => ({ well: pick(r, ['Stayed consistent with my routine.', 'Shipped the thing.']), slipped: pick(r, ['Late nights.', 'Skipped a couple of workouts.']), next: pick(r, ['Protect the morning block.', 'One thing at a time.']) }) }
  }
];

export const newHabit = name => ({ id: 'h_' + shortId(), name });

/** A template -> a tracker definition (without id). */
export function instantiate(tpl) {
  const t = {
    name: tpl.name,
    icon: tpl.icon,
    color: tpl.color,
    mode: tpl.mode || 'log',
    fields: tpl.fields.map(f => ({ ...f, options: f.options ? [...f.options] : undefined })),
    goal: tpl.goal ? { ...tpl.goal } : null
  };
  if (tpl.habits) t.habits = tpl.habits.map(newHabit);
  return t;
}

/** Plausible entries for the last ~10 weeks, so a fresh install looks alive. */
export function sampleEntries(tpl, now, rnd, tracker) {
  const out = [];
  const days = 70;
  if (tpl.sample?.habitP && tracker?.habits) {
    for (let i = days; i >= 0; i--) {
      tracker.habits.forEach((h, k) => {
        // Recent days are a bit busier, like someone building momentum.
        const p = (tpl.sample.habitP[k] ?? 0.5) * (0.75 + 0.35 * ((days - i) / days));
        if (rnd() < p) out.push({ date: addDays(now, -i), h: h.id, v: {} });
      });
    }
  } else if (tpl.sample?.make) {
    for (let i = days; i >= 0; i--) {
      const p = tpl.sample.p * (0.75 + 0.35 * ((days - i) / days));
      if (i === 0) continue;
      if (rnd() < p) out.push({ date: addDays(now, -i), v: tpl.sample.make(rnd) });
    }
  }
  for (const t of tpl.sampleTasks || []) {
    const date = t.offset === null ? '' : addDays(now, t.offset);
    out.push(t.doneAgo === undefined
      ? { date, v: t.v, done: false }
      : { date, v: t.v, done: true, doneOn: addDays(now, -t.doneAgo) });
  }
  return out;
}
