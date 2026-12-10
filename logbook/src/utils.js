export const STATUS_CLASS = {
  'Done':'badge-good','Completed':'badge-good','Offer':'badge-good','Comfortable':'badge-good',
  'Blocked':'badge-bad','Rejected':'badge-bad',
  'In progress':'badge-mid','Applied':'badge-mid','OA':'badge-mid','Interview':'badge-mid','Auditing':'badge-mid','Enrolled':'badge-mid','Exploring':'badge-mid',
  'Not started':'badge-neutral','Idea':'badge-neutral','Wishlist':'badge-neutral','Parked':'badge-neutral'
};

export function genId(){ return Date.now().toString(36) + Math.random().toString(36).slice(2,7); }

export function escapeHTML(s){
  return String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}

export function statusBadge(v){
  if(!v) return '';
  const cls = STATUS_CLASS[v] || 'badge-neutral';
  return `<span class="badge ${cls}">${escapeHTML(v)}</span>`;
}

export function dateStr(d){
  const y=d.getFullYear(), m=String(d.getMonth()+1).padStart(2,'0'), day=String(d.getDate()).padStart(2,'0');
  return `${y}-${m}-${day}`;
}
export function todayStr(){ return dateStr(new Date()); }
export function formatDate(dstr){
  if(!dstr) return '';
  const d = new Date(dstr + 'T00:00:00');
  if(isNaN(d)) return dstr;
  return d.toLocaleDateString('en-IN', {weekday:'short', day:'numeric', month:'short'});
}
export function last7Days(){
  const days=[];
  for(let i=6;i>=0;i--){
    const d = new Date();
    d.setDate(d.getDate()-i);
    days.push(dateStr(d));
  }
  return days;
}

export function compactDate(d){
  const y=d.getFullYear(), m=String(d.getMonth()+1).padStart(2,'0'), day=String(d.getDate()).padStart(2,'0');
  return `${y}${m}${day}`;
}
export function gcalLink(title, dateVal){
  const start = new Date(dateVal + 'T00:00:00');
  const end = new Date(start); end.setDate(end.getDate()+1);
  const params = new URLSearchParams({
    action:'TEMPLATE',
    text: title,
    dates: `${compactDate(start)}/${compactDate(end)}`
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}
export function escapeICS(s){ return String(s).replace(/([,;])/g, '\\$1'); }
export function generateICS(events){
  const lines = ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Logbook//EN'];
  events.forEach(ev=>{
    const start = new Date(ev.date + 'T00:00:00');
    const end = new Date(start); end.setDate(end.getDate()+1);
    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${genId()}@logbook`);
    lines.push(`DTSTAMP:${new Date().toISOString().replace(/[-:]/g,'').split('.')[0]}Z`);
    lines.push(`DTSTART;VALUE=DATE:${compactDate(start)}`);
    lines.push(`DTEND;VALUE=DATE:${compactDate(end)}`);
    lines.push(`SUMMARY:${escapeICS(ev.title)}`);
    lines.push('END:VEVENT');
  });
  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

let toastTimer = null;
export function showToast(msg){
  const el = document.getElementById('toast');
  if(!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(()=> el.classList.remove('show'), 3000);
}
