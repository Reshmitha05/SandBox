import { escapeHTML, formatDate, todayStr, last7Days, generateICS, showToast } from '../utils.js';

function getHabits(state){
  return [
    {key:'gym', label:'Gym', test: d => !!(state['daily-log'][d] && state['daily-log'][d].exercises && state['daily-log'][d].exercises.length)},
    {key:'protein', label:'Protein', test: d => !!(state['daily-log'][d] && state['daily-log'][d].protein !== '' && Number(state['daily-log'][d].protein) >= 70)},
    {key:'brain', label:'Brain', test: d => (state['dsa-log']||[]).some(e=>e.date===d)},
    {key:'news', label:'Current affairs', test: d => (state['current-affairs-log']||[]).some(e=>e.date===d)},
    {key:'singing', label:'Singing', test: d => (state['singing-log']||[]).some(e=>e.date===d)}
  ];
}

function computeStats(state){
  const days7 = last7Days();
  const dlog = state['daily-log'] || {};
  const proteinVals = days7.map(d=>dlog[d] && dlog[d].protein).filter(v=>v!==undefined && v!=='' && v!==null).map(Number).filter(v=>!isNaN(v));
  const avgProtein = proteinVals.length ? Math.round(proteinVals.reduce((a,b)=>a+b,0)/proteinVals.length) : null;
  const brainSessions = (state['dsa-log']||[]).filter(e=>days7.includes(e.date)).length;
  const btpOpen = (state['btp-milestones']||[]).filter(m=>m.status!=='Done').length;
  const btpTotal = (state['btp-milestones']||[]).length;
  const choresPending = (state['chores']||[]).filter(c=>c.status!=='Done').length;
  return {avgProtein, brainSessions, btpOpen, btpTotal, choresPending};
}

function upcomingItems(state){
  const items = [];
  (state['btp-milestones']||[]).forEach(m=>{ if(m.status!=='Done' && m.date) items.push({label:m.title||'Milestone', date:m.date, tag:'BTP'}); });
  (state['chores']||[]).forEach(c=>{ if(c.due && c.status!=='Done') items.push({label:c.task||'Chore', date:c.due, tag:'Chore'}); });
  items.sort((a,b)=>a.date.localeCompare(b.date));
  return items.slice(0,4);
}

function exportDeadlinesICS(state){
  const events = [];
  (state['btp-milestones']||[]).forEach(m=>{ if(m.status!=='Done' && m.date) events.push({title:'BTP: '+(m.title||'Milestone'), date:m.date}); });
  (state['chores']||[]).forEach(c=>{ if(c.status!=='Done' && c.due) events.push({title:'Chore: '+(c.task||'Task'), date:c.due}); });
  if(!events.length){ showToast('No dated deadlines to export yet.'); return; }
  const blob = new Blob([generateICS(events)], {type:'text/calendar'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = `logbook-deadlines-${todayStr()}.ics`;
  document.body.appendChild(a); a.click(); a.remove();
  URL.revokeObjectURL(url);
  showToast('Calendar file downloaded.');
}

export function renderDashboard(container, state){
  if(!container) return;
  const stats = computeStats(state);
  const days7 = last7Days();
  const today = todayStr();
  const upcoming = upcomingItems(state);
  const HABITS = getHabits(state);

  container.innerHTML = `
    <div class="block-head">
      <p class="eyebrow">${formatDate(today)}</p>
      <h1>Dashboard</h1>
    </div>
    <div class="stat-grid">
      <div class="stat-card"><span class="stat-value">${stats.btpOpen}<span class="stat-of">/${stats.btpTotal}</span></span><span class="stat-label">BTP milestones open</span></div>
      <div class="stat-card"><span class="stat-value">${stats.choresPending}</span><span class="stat-label">Chores pending</span></div>
      <div class="stat-card"><span class="stat-value">${stats.avgProtein!==null? stats.avgProtein+'g':'—'}</span><span class="stat-label">Avg protein, 7d</span></div>
      <div class="stat-card"><span class="stat-value">${stats.brainSessions}</span><span class="stat-label">Brain sessions, 7d</span></div>
    </div>
    <div class="week-strip">
      <p class="strip-title">This week</p>
      <div class="strip-grid" style="grid-template-columns:110px repeat(7,1fr);">
        <div></div>
        ${days7.map(d=>`<div class="strip-day ${d===today?'is-today':''}">${new Date(d+'T00:00:00').toLocaleDateString('en-IN',{weekday:'narrow'})}<span>${new Date(d+'T00:00:00').getDate()}</span></div>`).join('')}
        ${HABITS.map(h=>`
          <div class="strip-label">${h.label}</div>
          ${days7.map(d=>`<div class="strip-cell ${h.test(d)?'is-on':''} ${d===today?'is-today':''}"></div>`).join('')}
        `).join('')}
      </div>
    </div>
    <div class="upcoming">
      <p class="strip-title">Coming up</p>
      ${upcoming.length? `<ul class="upcoming-list">${upcoming.map(u=>`<li><span class="mono-tag">${u.tag}</span> ${escapeHTML(u.label)} <span class="upcoming-date ${u.date<today?'is-overdue':''}">${formatDate(u.date)}</span></li>`).join('')}</ul>` : `<p class="empty-state">Nothing on deck — add a BTP milestone or chore deadline to see it here.</p>`}
      <button type="button" class="btn-ghost" id="ics-export-btn" style="margin-top:12px;">⬇ Download deadlines as calendar file (.ics)</button>
    </div>
  `;
  container.querySelector('#ics-export-btn').addEventListener('click', () => exportDeadlinesICS(state));
}
