import './style.css';
import { mountAuth, signOut } from './auth.js';
import { loadAll, persist as persistRemote, subscribeToChanges } from './store.js';
import { renderDashboard } from './sections/dashboard.js';
import { buildListSection } from './sections/listSection.js';
import { renderGymSection } from './sections/gym.js';
import { setupBackupControls } from './sections/backup.js';
import { todayStr, showToast, escapeHTML } from './utils.js';

const SECTIONS = [
  {id:'dashboard', label:'Dashboard'},
  {id:'courses', label:'Courses & BTP'},
  {id:'gym', label:'Gym & Body'},
  {id:'brain', label:'Brain Training'},
  {id:'gamedev', label:'Game Dev'},
  {id:'news', label:'Current Affairs'},
  {id:'singing', label:'Singing'},
  {id:'skills', label:'Skills Tried'},
  {id:'chores', label:'Chores'},
  {id:'review', label:'Weekly Review'}
];

let state = {};
let currentUser = null;
let unsubscribeRealtime = null;
let activeSection = 'dashboard';
const pendingSelfKeys = new Set();

async function persist(key, value){
  state[key] = value;
  pendingSelfKeys.add(key);
  try{
    await persistRemote(currentUser.id, key, value);
  }catch(e){
    console.error(e);
    showToast('Could not save — check your connection.');
  }finally{
    setTimeout(()=> pendingSelfKeys.delete(key), 2000);
  }
}

function showSection(id){
  activeSection = id;
  document.querySelectorAll('.view').forEach(v=> v.hidden = v.id !== `section-${id}`);
  document.querySelectorAll('.nav-item').forEach(b=> b.classList.toggle('active', b.dataset.nav===id));
  document.getElementById('main')?.scrollTo({top:0});
}

function buildNav(navList){
  navList.innerHTML = SECTIONS.map(s=>`<button type="button" class="nav-item" data-nav="${s.id}">${s.label}</button>`).join('');
  navList.querySelectorAll('.nav-item').forEach(btn=>{
    btn.addEventListener('click', ()=> showSection(btn.dataset.nav));
  });
}

function renderApp(){
  const root = document.getElementById('app');
  root.innerHTML = `
    <nav id="sidebar">
      <div class="brand">
        <div class="brand-mark">LB</div>
        <div>
          <div class="brand-title">Logbook</div>
          <div class="brand-sub">final year · PPO</div>
        </div>
      </div>
      <div class="nav-list" id="navList"></div>
      <div class="backup-block">
        <button type="button" class="btn-ghost" id="export-btn">⬇ Export backup</button>
        <button type="button" class="btn-ghost" id="import-btn">⬆ Import backup</button>
        <input type="file" id="import-input" accept="application/json" style="display:none">
        <button type="button" class="btn-ghost" id="signout-btn">⎋ Sign out</button>
        <p class="backup-hint">Your data syncs live across every device you sign into. Export still works as a standalone backup file.</p>
      </div>
    </nav>
    <main id="main">${SECTIONS.map(s=>`<section id="section-${s.id}" class="view" hidden></section>`).join('')}</main>
  `;

  buildNav(document.getElementById('navList'));
  document.getElementById('signout-btn').addEventListener('click', async ()=>{
    if(unsubscribeRealtime){ unsubscribeRealtime(); unsubscribeRealtime = null; }
    await signOut();
  });

  const dashboardContainer = document.getElementById('section-dashboard');
  const refreshDashboard = () => renderDashboard(dashboardContainer, state);
  refreshDashboard();

  const coursesSection = document.getElementById('section-courses');
  coursesSection.innerHTML = `<div class="block-head"><p class="eyebrow">coursework & research</p><h1>Courses & BTP</h1></div><div id="courses-block"></div><div id="btp-block"></div>`;

  buildListSection(document.getElementById('courses-block'), state, persist, {
    storageKey:'courses', tag:'h2', title:'Courses', addLabel:'Add course',
    fields:[
      {key:'name', label:'Course name', type:'text', placeholder:'e.g. Real Analysis'},
      {key:'code', label:'Code', type:'text', placeholder:'e.g. EE 714'},
      {key:'status', label:'Status', type:'select', options:['Enrolled','Auditing','Completed']},
      {key:'notes', label:'Notes', type:'textarea', placeholder:'Requirements, deadlines…'}
    ],
    summary: e=>`<div class="entry-title">${escapeHTML(e.name)||'Untitled course'} ${e.code?`<span class="mono-tag">${escapeHTML(e.code)}</span>`:''}</div><div class="entry-meta"></div>${e.notes?`<p class="entry-notes">${escapeHTML(e.notes)}</p>`:''}`,
    emptyText:'No courses added yet.'
  });

  buildListSection(document.getElementById('btp-block'), state, persist, {
    storageKey:'btp-milestones', tag:'h2', title:'BTP milestones', addLabel:'Add milestone', onChange: refreshDashboard,
    calendarField:{dateKey:'date', titleKey:'title', statusKey:'status', doneValue:'Done'},
    fields:[
      {key:'title', label:'Milestone', type:'text', placeholder:'e.g. Literature review draft'},
      {key:'status', label:'Status', type:'select', options:['Not started','In progress','Done','Blocked']},
      {key:'date', label:'Target date', type:'date'},
      {key:'notes', label:'Notes', type:'textarea'}
    ],
    summary: e=>`<div class="entry-title">${escapeHTML(e.title)||'Untitled milestone'} ${e.date?`<span class="mono-tag">${escapeHTML(e.date)}</span>`:''}</div><div class="entry-meta"></div>${e.notes?`<p class="entry-notes">${escapeHTML(e.notes)}</p>`:''}`,
    emptyText:'No milestones yet — add your next one above.'
  });

  renderGymSection(document.getElementById('section-gym'), state, persist, refreshDashboard);

  buildListSection(document.getElementById('section-brain'), state, persist, {
    storageKey:'dsa-log', eyebrow:'stay sharp', title:'Brain Training',
    subtitle:'DSA problems, math, anything to keep the muscle warm.',
    addLabel:'Log session', onChange: refreshDashboard,
    fields:[
      {key:'date', label:'Date', type:'date', default: todayStr()},
      {key:'type', label:'Type', type:'select', options:['DSA problem','Math','Other']},
      {key:'topic', label:'Topic / problem', type:'text', placeholder:'e.g. Binary search on answer'},
      {key:'timeSpent', label:'Time', type:'number', unit:'min'},
      {key:'notes', label:'Notes', type:'textarea'}
    ],
    summary: e=>`<div class="entry-title">${escapeHTML(e.topic)||'Untitled'} ${e.type?`<span class="mono-tag">${escapeHTML(e.type)}</span>`:''}</div><div class="entry-meta">${e.date?`<span class="badge badge-neutral">${escapeHTML(e.date)}</span>`:''}${e.timeSpent?`<span class="badge badge-neutral">${escapeHTML(e.timeSpent)} min</span>`:''}</div>${e.notes?`<p class="entry-notes">${escapeHTML(e.notes)}</p>`:''}`,
    emptyText:'Nothing logged yet — solve something and note it here.'
  });

  buildListSection(document.getElementById('section-gamedev'), state, persist, {
    storageKey:'gamedev-milestones', eyebrow:'godot project', title:'Game Dev', addLabel:'Add milestone',
    fields:[
      {key:'title', label:'Milestone', type:'text', placeholder:'e.g. Movement prototype'},
      {key:'status', label:'Status', type:'select', options:['Idea','In progress','Done','Blocked']},
      {key:'date', label:'Date', type:'date'},
      {key:'notes', label:'Notes', type:'textarea'}
    ],
    summary: e=>`<div class="entry-title">${escapeHTML(e.title)||'Untitled milestone'} ${e.date?`<span class="mono-tag">${escapeHTML(e.date)}</span>`:''}</div><div class="entry-meta"></div>${e.notes?`<p class="entry-notes">${escapeHTML(e.notes)}</p>`:''}`,
    emptyText:'No milestones yet.'
  });

  buildListSection(document.getElementById('section-news'), state, persist, {
    storageKey:'current-affairs-log', eyebrow:'newspaper + upsc', title:'Current Affairs', addLabel:'Log reading', onChange: refreshDashboard,
    fields:[
      {key:'date', label:'Date', type:'date', default: todayStr()},
      {key:'source', label:'Source', type:'select', options:['Newspaper','UPSC material','Both']},
      {key:'topics', label:'Topics covered', type:'text', placeholder:'e.g. Editorial on X, GS notes on Y'},
      {key:'notes', label:'Notes', type:'textarea'}
    ],
    summary: e=>`<div class="entry-title">${e.topics?escapeHTML(e.topics):'Reading logged'} ${e.source?`<span class="mono-tag">${escapeHTML(e.source)}</span>`:''}</div><div class="entry-meta">${e.date?`<span class="badge badge-neutral">${escapeHTML(e.date)}</span>`:''}</div>${e.notes?`<p class="entry-notes">${escapeHTML(e.notes)}</p>`:''}`,
    emptyText:'Nothing logged yet.'
  });

  buildListSection(document.getElementById('section-singing'), state, persist, {
    storageKey:'singing-log', eyebrow:'carnatic foundation', title:'Singing', addLabel:'Log practice', onChange: refreshDashboard,
    fields:[
      {key:'date', label:'Date', type:'date', default: todayStr()},
      {key:'focus', label:'What you practiced', type:'text', placeholder:'e.g. Sarali varisai, raga…'},
      {key:'duration', label:'Duration', type:'number', unit:'min'},
      {key:'notes', label:'Notes', type:'textarea'}
    ],
    summary: e=>`<div class="entry-title">${escapeHTML(e.focus)||'Practice logged'}</div><div class="entry-meta">${e.date?`<span class="badge badge-neutral">${escapeHTML(e.date)}</span>`:''}${e.duration?`<span class="badge badge-neutral">${escapeHTML(e.duration)} min</span>`:''}</div>${e.notes?`<p class="entry-notes">${escapeHTML(e.notes)}</p>`:''}`,
    emptyText:'Nothing logged yet.'
  });

  buildListSection(document.getElementById('section-skills'), state, persist, {
    storageKey:'skills-log', eyebrow:'side experiments', title:'Skills Tried',
    subtitle:'ESP32, TinyML, Verilog, or whatever else you poke at outside the DS track.',
    addLabel:'Log a skill',
    fields:[
      {key:'name', label:'Skill / tool', type:'text', placeholder:'e.g. ESP32 GPIO + PWM'},
      {key:'area', label:'Area', type:'select', options:['Hardware','ML / DS','Dev tools','Other']},
      {key:'status', label:'Status', type:'select', options:['Exploring','Comfortable','Parked']},
      {key:'date', label:'Date', type:'date', default: todayStr()},
      {key:'notes', label:'Notes', type:'textarea'}
    ],
    summary: e=>`<div class="entry-title">${escapeHTML(e.name)||'Untitled'} ${e.area?`<span class="mono-tag">${escapeHTML(e.area)}</span>`:''}</div><div class="entry-meta">${e.date?`<span class="badge badge-neutral">${escapeHTML(e.date)}</span>`:''}</div>${e.notes?`<p class="entry-notes">${escapeHTML(e.notes)}</p>`:''}`,
    emptyText:'Nothing tried yet — log your first experiment above.'
  });

  buildListSection(document.getElementById('section-chores'), state, persist, {
    storageKey:'chores', eyebrow:'the boring stuff', title:'Chores', addLabel:'Add chore',
    toggleField:{key:'status', doneValue:'Done', todoValue:'To-do'},
    calendarField:{dateKey:'due', titleKey:'task', statusKey:'status', doneValue:'Done'},
    sortFn:(a,b)=>{
      if(a.status !== b.status) return a.status==='Done' ? 1 : -1;
      const da = a.due || '9999-99-99';
      const db = b.due || '9999-99-99';
      if(da !== db) return da.localeCompare(db);
      return String(b.id||'').localeCompare(String(a.id||''));
    },
    fields:[
      {key:'task', label:'Task', type:'text', placeholder:'e.g. Renew mess card'},
      {key:'due', label:'Due', type:'date'},
      {key:'status', label:'Status', type:'select', options:['To-do','Done']},
      {key:'notes', label:'Notes', type:'textarea'}
    ],
    summary: e=>`<div class="entry-title">${escapeHTML(e.task)||'Untitled chore'}</div>${e.due?`<div class="entry-meta"><span class="badge badge-neutral">${escapeHTML(e.due)}</span></div>`:''}${e.notes?`<p class="entry-notes">${escapeHTML(e.notes)}</p>`:''}`,
    emptyText:'Nothing on the list — add a chore above.'
  });

  buildListSection(document.getElementById('section-review'), state, persist, {
    storageKey:'weekly-reviews', eyebrow:'sunday, five minutes', title:'Weekly Review', addLabel:'Save review',
    fields:[
      {key:'weekOf', label:'Week of', type:'date', default: todayStr()},
      {key:'wentWell', label:'What went well', type:'textarea'},
      {key:'slipped', label:'What slipped', type:'textarea'},
      {key:'adjust', label:'Adjust next week', type:'textarea'}
    ],
    summary: e=>`<div class="entry-title">Week of ${escapeHTML(e.weekOf)}</div>${e.wentWell?`<p class="entry-notes"><strong>Went well:</strong> ${escapeHTML(e.wentWell)}</p>`:''}${e.slipped?`<p class="entry-notes"><strong>Slipped:</strong> ${escapeHTML(e.slipped)}</p>`:''}${e.adjust?`<p class="entry-notes"><strong>Adjust:</strong> ${escapeHTML(e.adjust)}</p>`:''}`,
    emptyText:'No reviews yet — your first Sunday check-in will show up here.'
  });

  setupBackupControls(() => state, persist, async () => {
    state = await loadAll(currentUser.id);
    renderApp();
  });

  showSection(activeSection);
}

async function boot(user){
  currentUser = user;
  state = await loadAll(user.id);
  renderApp();

  if(unsubscribeRealtime) unsubscribeRealtime();
  unsubscribeRealtime = subscribeToChanges(user.id, async (changedKey) => {
    if(pendingSelfKeys.has(changedKey)) return; // our own write echoing back
    state = await loadAll(user.id);
    renderApp();
  });
}

function reset(){
  state = {};
  currentUser = null;
  activeSection = 'dashboard';
}

mountAuth({
  onAuthenticated: boot,
  onSignedOut: reset
});
