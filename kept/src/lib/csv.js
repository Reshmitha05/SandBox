export const csvEscape = v => {
  const s = String(v ?? '');
  // Neutralise spreadsheet formula injection, then quote if needed.
  const safe = /^[=+\-@]/.test(s) && Number.isNaN(Number(s)) ? "'" + s : s;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

export function toCSV(tracker, entries) {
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
