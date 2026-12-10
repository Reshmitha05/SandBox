// Ctrl/⌘+K command palette: jump anywhere, add an entry, toggle theme.
import { esc } from '../lib/util.js';
import * as store from '../data/store.js';
import { openEntryModal } from './entryForm.js';
import { openTemplatePicker } from './builder.js';

/** Add something to a tracker: a modal for logs, the inline input for tasks/habits. */
export function addTo(t) {
  if (t.mode === 'log') { openEntryModal(t); return; }
  const sel = t.mode === 'tasks' ? '#task-input' : '#habit-input';
  const focus = () => { const el = document.querySelector(sel); if (el) el.focus(); return Boolean(el); };
  if (location.hash === `#/t/${t.id}` && focus()) return;
  location.hash = `#/t/${t.id}`;
  setTimeout(focus, 80);
}

function commands() {
  const { trackers, settings } = store.state.meta;
  const cmds = [{ label: 'Go to Today', hint: 'Dashboard', icon: '🏠', run: () => { location.hash = '#/'; } }];
  for (const t of trackers) {
    cmds.push({ label: `Go to ${t.name}`, hint: 'Tracker', icon: t.icon, run: () => { location.hash = `#/t/${t.id}`; } });
  }
  for (const t of trackers) {
    const label = t.mode === 'tasks' ? `Add task: ${t.name}` : t.mode === 'habits' ? `Add habit: ${t.name}` : `New entry: ${t.name}`;
    cmds.push({ label, hint: 'Action', icon: '＋', run: () => addTo(t) });
  }
  cmds.push(
    { label: 'Create a new tracker', hint: 'Action', icon: '✨', run: openTemplatePicker },
    { label: 'Settings & data', hint: 'Page', icon: '⚙️', run: () => { location.hash = '#/settings'; } },
    {
      label: 'Toggle dark mode', hint: 'Appearance', icon: '🌓',
      run: () => {
        const dark = document.documentElement.dataset.theme === 'dark';
        store.setSetting('theme', dark ? 'light' : 'dark');
      }
    }
  );
  void settings;
  return cmds;
}

export function openPalette() {
  if (document.querySelector('dialog.palette')) return;
  const all = commands();
  let shown = all;
  let sel = 0;

  const dlg = document.createElement('dialog');
  dlg.className = 'palette';
  dlg.setAttribute('aria-label', 'Command palette');
  dlg.innerHTML = `
    <input type="text" class="palette-input" placeholder="Type a command or tracker name…" aria-label="Search commands" autocomplete="off" spellcheck="false"
      role="combobox" aria-expanded="true" aria-controls="palette-list" aria-autocomplete="list">
    <ul class="palette-list" id="palette-list" role="listbox" aria-label="Commands" tabindex="-1"></ul>
    <div class="palette-foot"><kbd>↑</kbd><kbd>↓</kbd> navigate <kbd>↵</kbd> select <kbd>esc</kbd> close</div>`;
  document.body.appendChild(dlg);
  const input = dlg.querySelector('input');
  const list = dlg.querySelector('ul');

  function draw() {
    list.innerHTML = shown.length
      ? shown.map((c, i) => `<li role="option" id="pal-opt-${i}" aria-selected="${i === sel}" class="${i === sel ? 'sel' : ''}" data-i="${i}">
          <span class="pi">${esc(c.icon)}</span><span class="pl">${esc(c.label)}</span><span class="ph">${esc(c.hint)}</span></li>`).join('')
      : '<li class="empty">No matches</li>';
    if (shown.length) input.setAttribute('aria-activedescendant', `pal-opt-${sel}`); else input.removeAttribute('aria-activedescendant');
    list.querySelector('.sel')?.scrollIntoView({ block: 'nearest' });
  }
  const run = i => { const c = shown[i]; if (!c) return; dlg.close(); setTimeout(c.run, 0); };

  input.addEventListener('input', () => {
    const q = input.value.trim().toLowerCase();
    shown = q ? all.filter(c => q.split(/\s+/).every(w => c.label.toLowerCase().includes(w))) : all;
    sel = 0;
    draw();
  });
  input.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown') { sel = Math.min(sel + 1, shown.length - 1); draw(); e.preventDefault(); }
    else if (e.key === 'ArrowUp') { sel = Math.max(sel - 1, 0); draw(); e.preventDefault(); }
    else if (e.key === 'Enter') { run(sel); e.preventDefault(); }
  });
  list.addEventListener('click', e => { const li = e.target.closest('[data-i]'); if (li) run(Number(li.dataset.i)); });
  dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
  dlg.addEventListener('close', () => dlg.remove());

  draw();
  dlg.showModal();
  input.focus();
}
