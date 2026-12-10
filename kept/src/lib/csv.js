export const csvEscape = v => {
  const s = String(v ?? '');
  // Neutralise spreadsheet formula injection, then quote if needed.
  const safe = /^[=+\-@]/.test(s) && Number.isNaN(Number(s)) ? "'" + s : s;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

export function toCSV(tracker, entries) {
  if (tracker.mode === 'habits') {
    const habits = tracker.habits || [];
    const dates = [...new Set(entries.map(e => e.date).filter(Boolean))].sort();
    const rows = dates.map(d => [d, ...habits.map(h => (entries.some(e => e.date === d && e.h === h.id) ? 'yes' : 'no'))]);
    return [['date', ...habits.map(h => h.name)], ...rows].map(r => r.map(csvEscape).join(',')).join('\r\n');
  }
  const isTasks = tracker.mode === 'tasks';
  const head = [isTasks ? 'due' : 'date', ...tracker.fields.map(f => f.label), ...(isTasks ? ['done'] : [])];
  const rows = [...entries]
    .sort((a, b) => (a.date || '').localeCompare(b.date || ''))
    .map(e => [
      e.date || '',
      ...tracker.fields.map(f => {
        const v = e.v?.[f.id];
        return typeof v === 'boolean' ? (v ? 'yes' : 'no') : (v ?? '');
      }),
      ...(isTasks ? [e.done ? 'yes' : 'no'] : [])
    ]);
  return [head, ...rows].map(r => r.map(csvEscape).join(',')).join('\r\n');
}
