import { esc, download } from '../lib/util.js';
import { today } from '../lib/dates.js';
import { generateICSText } from '../lib/ics.js';
import { APP_NAME, REPO_URL } from '../config.js';
import { onClick, onChange } from '../ui/events.js';
import { openModal, confirmDialog } from '../ui/modal.js';
import { toast } from '../ui/toast.js';
import { TEMPLATES } from '../lib/templates.js';
import * as store from '../data/store.js';
import * as cloud from '../data/cloud.js';

export function renderSettings(el) {
  const { settings, trackers } = store.state.meta;
  const { mode, user } = store.state;
  const total = Object.values(store.state.entries).reduce((n, l) => n + l.length, 0);

  el.innerHTML = `
    <header class="page-head"><div><p class="eyebrow">Preferences</p><h1>Settings & data</h1></div></header>

    <section class="card">
      <h2 class="card-title">Appearance</h2>
      <div class="row">
        <div><b>Theme</b><div class="muted small">Follows your system by default.</div></div>
        <div class="seg seg-inline" role="radiogroup" aria-label="Theme">
          ${['system', 'light', 'dark'].map(t => `<label><input type="radio" name="theme" value="${t}" data-change="set-theme" ${settings.theme === t ? 'checked' : ''}><span>${t[0].toUpperCase() + t.slice(1)}</span></label>`).join('')}
        </div>
      </div>
      <div class="row">
        <div><b>Week starts on</b><div class="muted small">Affects weekly goals and charts.</div></div>
        <select data-change="set-weekstart" aria-label="Week starts on">
          <option value="1" ${settings.weekStart === 1 ? 'selected' : ''}>Monday</option>
          <option value="0" ${settings.weekStart === 0 ? 'selected' : ''}>Sunday</option>
          <option value="6" ${settings.weekStart === 6 ? 'selected' : ''}>Saturday</option>
        </select>
      </div>
    </section>

    <section class="card">
      <h2 class="card-title">Sync across devices</h2>
      ${syncBlock(mode, user)}
    </section>

    <section class="card">
      <h2 class="card-title">Your data</h2>
      <p class="muted small">${trackers.length} tracker${trackers.length === 1 ? '' : 's'} · ${total} entr${total === 1 ? 'y' : 'ies'} · stored ${mode === 'cloud' ? 'in your synced account' : 'only on this device'}.</p>
      <div class="btn-row">
        <button class="btn" data-action="export-json">⬇ Download backup (JSON)</button>
        <button class="btn" data-action="import-json">⬆ Restore from backup</button>
        <input type="file" id="import-file" accept="application/json,.json" hidden data-change="import-file">
        <button class="btn" data-action="export-ics">📅 Task deadlines (.ics)</button>
      </div>
      <p class="muted small">Each tracker also has its own CSV export on its page.</p>
    </section>

    <section class="card">
      <h2 class="card-title">Sample data & reset</h2>
      <div class="btn-row">
        <button class="btn" data-action="load-sample">Add sample trackers</button>
        <button class="btn btn-danger-ghost" data-action="erase-all">Erase everything…</button>
      </div>
    </section>

    <section class="card">
      <h2 class="card-title">Keyboard shortcuts</h2>
      <dl class="kbd-list">
        <div><dt><kbd>Ctrl</kbd>/<kbd>⌘</kbd> + <kbd>K</kbd></dt><dd>Command palette</dd></div>
        <div><dt><kbd>N</kbd></dt><dd>New entry on a tracker page</dd></div>
        <div><dt><kbd>/</kbd></dt><dd>Search entries</dd></div>
        <div><dt><kbd>G</kbd> then <kbd>T</kbd></dt><dd>Go to Today</dd></div>
      </dl>
    </section>

    <p class="muted small center footnote">${esc(APP_NAME)} is open source — <a href="${esc(REPO_URL)}" target="_blank" rel="noopener">view the code</a>. Your data is yours; export it any time.</p>`;
}

function syncBlock(mode, user) {
  if (!store.cloudAvailable) {
    return `<p class="muted">Cloud sync is <b>optional</b> and currently off — your data stays on this device.</p>
      <p class="muted small">Self-hosters can enable it by adding Supabase credentials (see the README, “Optional cloud sync”).</p>`;
  }
  if (mode === 'cloud') {
    return `<p>✅ Syncing as <b>${esc(user?.email || 'your account')}</b>. Changes appear on all your signed-in devices.</p>
      <div class="btn-row"><button class="btn" data-action="cloud-signout">Sign out (keep a copy here)</button></div>`;
  }
  return `<p class="muted">Sign in to keep the same trackers on your phone and laptop. Your current data comes with you.</p>
    <div class="btn-row"><button class="btn btn-primary" data-action="cloud-signin">Sign in or create account</button></div>`;
}

/* ---------- actions ---------- */

onChange('set-theme', el => store.setSetting('theme', el.value));
onChange('set-weekstart', el => store.setSetting('weekStart', Number(el.value)));

onClick('export-json', () => {
  download(`kept-backup-${today()}.json`, JSON.stringify(store.exportAll(), null, 2));
  toast('Backup downloaded.');
});
onClick('import-json', () => document.getElementById('import-file')?.click());
onChange('import-file', async el => {
  const file = el.files[0];
  el.value = '';
  if (!file) return;
  let obj;
  try { obj = JSON.parse(await file.text()); } catch { toast('That file is not valid JSON.'); return; }
  const ok = await confirmDialog({
    title: 'Restore this backup?',
    message: 'This replaces everything currently in the app with the contents of the file.',
    confirmLabel: 'Restore', danger: true
  });
  if (!ok) return;
  try { await store.importAll(obj); toast('Backup restored.'); } catch (e) { toast(e.message); }
});

onClick('export-ics', () => {
  const events = [];
  for (const t of store.state.meta.trackers) {
    if (t.mode !== 'tasks') continue;
    for (const e of store.state.entries[t.id] || []) {
      if (!e.done && e.date) {
        const f = t.fields.find(f => f.type === 'text' && e.v?.[f.id]);
        events.push({ uid: e.id, date: e.date, title: `${t.name}: ${f ? e.v[f.id] : 'Task'}` });
      }
    }
  }
  if (!events.length) { toast('No open tasks with due dates to export.'); return; }
  download(`kept-deadlines-${today()}.ics`, generateICSText(events, APP_NAME), 'text/calendar');
  toast('Calendar file downloaded.');
});

onClick('load-sample', () => {
  const have = new Set(store.state.meta.trackers.map(t => t.name));
  const ids = TEMPLATES.filter(t => !have.has(t.name)).slice(0, 4).map(t => t.id);
  if (!ids.length) { toast('All sample trackers are already added.'); return; }
  store.seed(ids, { sample: true });
  toast('Sample trackers added.');
});

onClick('erase-all', async () => {
  const ok = await confirmDialog({
    title: 'Erase everything?',
    message: 'All trackers and entries will be permanently deleted' + (store.state.mode === 'cloud' ? ' from your synced account too.' : ' from this device.') + ' This cannot be undone.',
    confirmLabel: 'Erase everything', danger: true
  });
  if (!ok) return;
  await store.eraseEverything();
  location.hash = '#/';
  toast('Everything erased.');
});

/* ---------- cloud auth ---------- */

onClick('cloud-signin', () => openAuth());
onClick('cloud-signout', async () => {
  await store.disconnectCloud();
  toast('Signed out. Your data is saved on this device.');
});

export function openAuth(signup = false) {
  const dlg = openModal({
    title: signup ? 'Create your account' : 'Sign in',
    body: `
      <div class="field-grid">
        <label class="field field-full"><span>Email</span><input type="email" name="email" required autocomplete="email" autofocus></label>
        <label class="field field-full"><span>Password</span><input type="password" name="password" required minlength="6" autocomplete="${signup ? 'new-password' : 'current-password'}"></label>
      </div>
      <p class="auth-msg small" id="auth-msg" role="alert"></p>`,
    submitLabel: signup ? 'Create account' : 'Sign in',
    extraFooter: `<button type="button" class="btn btn-ghost" data-auth-toggle>${signup ? 'I have an account' : 'Create an account'}</button>`,
    onSubmit: async fd => {
      const msg = document.getElementById('auth-msg');
      try {
        const email = String(fd.get('email')).trim(), password = String(fd.get('password'));
        let session;
        if (signup) {
          ({ session } = await cloud.signUp(email, password));
          if (!session) { msg.textContent = 'Account created. Confirm your email, then sign in.'; return false; }
        } else {
          session = await cloud.signIn(email, password);
        }
        await finishConnect(session);
      } catch (e) {
        msg.textContent = e.message || 'Something went wrong.';
        return false;
      }
    }
  });
  dlg.querySelector('[data-auth-toggle]').addEventListener('click', () => { dlg.close(); openAuth(!signup); });
}

async function finishConnect(session) {
  const hasRemote = await store.remoteHasData(session);
  const hasLocal = store.state.meta.trackers.length > 0;
  if (!hasRemote) { await store.connectCloud(session, 'device'); toast('Sync is on.'); return; }
  if (!hasLocal) { await store.connectCloud(session, 'cloud'); toast('Sync is on.'); return; }
  // Both sides have data: make the person choose; never merge silently, and
  // treat dismissing the dialog (Esc, backdrop) as "cancel", not as a choice.
  const choice = await new Promise(resolve => {
    let done = false;
    const settle = v => { if (!done) { done = true; resolve(v); } };
    const d = openModal({
      title: 'Which data should win?',
      body: `<p class="modal-text">Your account already has trackers, and so does this device. Pick one — they won't be merged, and the other copy is replaced.</p>`,
      submitLabel: 'Use my account’s data',
      extraFooter: '<button type="button" class="btn btn-danger-ghost" data-choice="device">Upload this device’s data</button>',
      onSubmit: () => settle('cloud')
    });
    d.querySelector('[data-choice]').addEventListener('click', () => { settle('device'); d.close(); });
    d.addEventListener('close', () => settle(null), { once: true });
  });
  if (!choice) {
    await cloud.signOut();
    toast('Sync not enabled — nothing was changed.');
    return;
  }
  await store.connectCloud(session, choice);
  toast('Sync is on.');
}
