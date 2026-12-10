import { addDays, parse } from './dates.js';

const compact = s => s.replaceAll('-', '');
const escapeICS = s => String(s).replace(/([\\,;])/g, '\\$1').replace(/\r?\n/g, '\\n');

/** events: [{ uid, title, date: 'YYYY-MM-DD' }] -> all-day iCalendar text. */
export function generateICSText(events, appName = 'Kept') {
  const stamp = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', `PRODID:-//${appName}//EN`, 'CALSCALE:GREGORIAN'];
  for (const ev of events) {
    parse(ev.date); // throws on garbage in dev
    lines.push(
      'BEGIN:VEVENT',
      `UID:${ev.uid}@${appName.toLowerCase()}`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${compact(ev.date)}`,
      `DTEND;VALUE=DATE:${compact(addDays(ev.date, 1))}`,
      `SUMMARY:${escapeICS(ev.title)}`,
      'END:VEVENT'
    );
  }
  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}
