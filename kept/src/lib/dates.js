// Date helpers. All dates in the app are plain local "YYYY-MM-DD" strings,
// which sidestep timezone bugs and sort lexicographically.

export const pad = n => String(n).padStart(2, '0');
export const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const today = () => ymd(new Date());

export const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return ymd(d); };
export const diffDays = (a, b) => Math.round((parse(a) - parse(b)) / 86400000);

export function startOfWeek(s, weekStart = 1) {
  const d = parse(s);
  d.setDate(d.getDate() - ((d.getDay() - weekStart + 7) % 7));
  return ymd(d);
}
export const startOfMonth = s => s.slice(0, 8) + '01';
export function endOfMonth(s) {
  const d = parse(s);
  return ymd(new Date(d.getFullYear(), d.getMonth() + 1, 0));
}

/** [from, to] inclusive range of the day / week / month containing `s`. */
export function periodRange(per, s, weekStart = 1) {
  if (per === 'day') return [s, s];
  if (per === 'month') return [startOfMonth(s), endOfMonth(s)];
  const a = startOfWeek(s, weekStart);
  return [a, addDays(a, 6)];
}
export const inRange = (d, [a, b]) => d >= a && d <= b;

export function formatDate(s, opts = { weekday: 'short', month: 'short', day: 'numeric' }) {
  return parse(s).toLocaleDateString(undefined, opts);
}

export function relativeDay(s, now = today()) {
  const n = diffDays(s, now);
  if (n === 0) return 'Today';
  if (n === 1) return 'Tomorrow';
  if (n === -1) return 'Yesterday';
  if (n > 1 && n < 7) return `In ${n} days`;
  if (n < -1 && n > -7) return `${-n} days ago`;
  return formatDate(s);
}

export const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
