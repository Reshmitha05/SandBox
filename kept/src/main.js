import './style.css';
import { APP_NAME } from './config.js';
import * as store from './data/store.js';
import { esc } from './lib/util.js';
import { onClick } from './ui/events.js';
import { setRenderer } from './ui/render.js';
import { openPalette, addTo } from './ui/palette.js';
import { openTemplatePicker } from './ui/builder.js';
import { toast } from './ui/toast.js';
import { confirmDialog } from './ui/modal.js';
import { renderOnboarding, logo } from './views/onboarding.js';
import { renderDashboard } from './views/dashboard.js';
import { renderTracker } from './views/tracker.js';
import { renderSettings } from './views/settings.js';

const app = document.getElementById('app');

/* ---------- theme ---------- */

const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');
function applyTheme() {
  const pref = store.state.meta.settings.theme;
  const dark = pref === 'dark' || (pref === 'system' && darkQuery.matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', dark ? '#111312' : '#f5f4ef');
}
darkQuery.addEventListener('change', applyTheme);

/* ---------- routing ---------- */

function route() {
  const h = location.hash.replace(/^#\/?/, '');
  if (h.startsWith('t/')) return { name: 'tracker', id: decodeURIComponent(h.slice(2)) };
  if (h === 'settings') return { name: 'settings' };
  return { name: 'today' };
}

/* ---------- shell ---------- */

let shellBuilt = false;

function buildShell() {
  app.innerHTML = `
    <div class="app">
      <header class="topbar">
        <button class="icon-btn" data-action="toggle-nav" aria-label="Open menu" aria-expanded="false">☰</button>
        <a class="brand" href="#/"><span class="logo-mark sm">${logo()}</span><b>${esc(APP_NAME)}</b></a>
        <button class="icon-btn" data-action="open-palette" aria-label="Search and commands">⌕</button>
      </header>
      <aside id="sidebar" aria-label="Main navigation"></aside>
      <div class="scrim" data-action="toggle-nav"></div>
      <main id="main" tabindex="-1"></main>
    </div>`;
  shellBuilt = true;
}

function renderSidebar(r) {
  const { trackers } = store.state.meta;
  const { mode, user } = store.state;
  document.getElementById('sidebar').innerHTML = `
    <a class="brand" href="#/"><span class="logo-mark">${logo()}</span><b>${esc(APP_NAME)}</b></a>
    <button class="palette-btn" data-action="open-palette"><span>Search…</span><kbd>${/Mac/i.test(navigator.platform) ? '⌘' : 'Ctrl'} K</kbd></button>
    <nav>
      <a class="nav-link ${r.name === 'today' ? 'active' : ''}" href="#/" ${r.name === 'today' ? 'aria-current="page"' : ''}><span class="ni">🏠</span> Today</a>
      <div class="nav-label">Trackers</div>
      ${trackers.map(t => `<a class="nav-link ${r.name === 'tracker' && r.id === t.id ? 'active' : ''}" style="--c:${t.color}" href="#/t/${esc(t.id)}" ${r.name === 'tracker' && r.id === t.id ? 'aria-current="page"' : ''}>
        <span class="ni">${esc(t.icon)}</span><span class="nl">${esc(t.name)}</span></a>`).join('')}
      <button class="nav-link nav-add" data-action="new-tracker"><span class="ni">＋</span> New tracker</button>
    </nav>
    <div class="side-foot">
      <a class="nav-link ${r.name === 'settings' ? 'active' : ''}" href="#/settings"><span class="ni">⚙️</span> Settings & data</a>
      <a class="sync-chip" href="#/settings" title="${mode === 'cloud' ? 'Synced to your account' : 'Stored only in this browser'}">
        <i class="${mode === 'cloud' ? 'on' : ''}"></i>${mode === 'cloud' ? `Synced · ${esc(user?.email || '')}` : (store.cloudAvailable ? 'On this device · Sign in to sync' : 'Saved on this device')}
      </a>
    </div>`;
}

function render() {
  if (!store.state.ready) return;
  applyTheme();

  const { onboarded, trackers } = store.state.meta;
  if (!onboarded && !trackers.length) {
    shellBuilt = false;
    if (!app.querySelector('.onboard')) renderOnboarding(app);
    document.title = `${APP_NAME} — track anything`;
    return;
  }
  if (!shellBuilt || !document.getElementById('main')) buildShell();

  const r = route();
  const main = document.getElementById('main');
  const focusId = document.activeElement?.id;
  const sel = document.activeElement?.selectionStart;
  const scroll = window.scrollY;

  let title = 'Today';
  if (r.name === 'tracker') {
    const t = store.getTracker(r.id);
    if (!t) { location.hash = '#/'; return; }
    renderTracker(main, t);
    title = t.name;
  } else if (r.name === 'settings') {
    renderSettings(main);
    title = 'Settings';
  } else {
    renderDashboard(main);
  }
  if (store.hasSampleData() && r.name !== 'settings') {
    main.insertAdjacentHTML('afterbegin', `
      <div class="banner" role="note">
        <span><b>You're looking at sample data.</b> Explore freely — then clear it to start with your own.</span>
        <span class="banner-btns">
          <button class="btn btn-sm" data-action="sample-keep">Keep it</button>
          <button class="btn btn-sm btn-primary" data-action="sample-clear">Clear sample data</button>
        </span>
      </div>`);
  }
  renderSidebar(r);
  document.title = `${title} · ${APP_NAME}`;

  window.scrollTo(0, scroll);
  if (focusId) {
    const el = document.getElementById(focusId);
    if (el) { el.focus(); if (sel != null && el.setSelectionRange) try { el.setSelectionRange(sel, sel); } catch { /* not a text input */ } }
  }
  if (store.state.error) { toast(store.state.error); store.clearError(); }
}

setRenderer(render);

let lastRoute = '';
window.addEventListener('hashchange', () => {
  document.body.classList.remove('nav-open');
  if (location.hash !== lastRoute) window.scrollTo(0, 0);
  lastRoute = location.hash;
  render();
  document.getElementById('main')?.focus({ preventScroll: true });
});

/* ---------- global actions & shortcuts ---------- */

onClick('toggle-nav', () => {
  const open = document.body.classList.toggle('nav-open');
  document.querySelector('.topbar [data-action=toggle-nav]')?.setAttribute('aria-expanded', String(open));
});
onClick('open-palette', () => { document.body.classList.remove('nav-open'); openPalette(); });
onClick('new-tracker', () => { document.body.classList.remove('nav-open'); openTemplatePicker(); });

onClick('sample-keep', () => { store.keepSampleData(); toast('Sample trackers are now yours to edit.'); });
onClick('sample-clear', async () => {
  const ok = await confirmDialog({
    title: 'Clear sample data?',
    message: 'Only the sample trackers are removed. Anything you created yourself stays.',
    confirmLabel: 'Clear sample data', danger: true
  });
  if (ok) { store.removeSampleData(); location.hash = '#/'; toast('Sample data cleared.'); }
});

let gPending = false;
document.addEventListener('keydown', e => {
  const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName) || document.activeElement?.isContentEditable;
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openPalette(); return; }
  if (typing || e.metaKey || e.ctrlKey || e.altKey || document.querySelector('dialog[open]')) return;

  if (gPending) { gPending = false; if (e.key === 't') location.hash = '#/'; return; }
  if (e.key === 'g') { gPending = true; setTimeout(() => { gPending = false; }, 1000); return; }

  const r = route();
  if (r.name === 'tracker') {
    if (e.key === 'n') { e.preventDefault(); const t = store.getTracker(r.id); if (t) addTo(t); }
    if (e.key === '/') { e.preventDefault(); document.getElementById('q')?.focus(); }
  }
});

/* ---------- boot ---------- */

store.subscribe(() => render());

store.init().catch(err => {
  console.error(err);
  app.innerHTML = `<main class="onboard"><h1>Something went wrong</h1><p class="muted">${esc(err.message)}</p></main>`;
});

