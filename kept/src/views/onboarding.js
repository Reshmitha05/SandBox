import { esc } from '../lib/util.js';
import { TEMPLATES } from '../lib/templates.js';
import { APP_NAME, TAGLINE } from '../config.js';
import { onClick } from '../ui/events.js';
import * as store from '../data/store.js';
import { toast } from '../ui/toast.js';
import { openAuth } from './settings.js';

const DEFAULT_PICKS = ['habits', 'study', 'workout', 'todo'];

export function renderOnboarding(el) {
  el.innerHTML = `
    <main class="onboard">
      <div class="onboard-hero">
        <div class="logo-mark" aria-hidden="true">${logo()}</div>
        <h1>${esc(APP_NAME)}</h1>
        <p class="tagline">${esc(TAGLINE)}</p>
        <p class="lede">Habits, workouts, study time, projects, spending — build a tracker for whatever matters to you, see your streaks and progress, and keep your data private on your own device.</p>
      </div>

      <section aria-labelledby="pick-h">
        <h2 id="pick-h">Pick a few to start with</h2>
        <p class="muted">You can add, rename or redesign any of them later — or create your own from scratch.</p>
        <div class="tpl-grid" id="onb-grid">
          ${TEMPLATES.map(t => `
            <label class="tpl selectable" style="--c:${t.color}">
              <input type="checkbox" name="tpl" value="${t.id}" ${DEFAULT_PICKS.includes(t.id) ? 'checked' : ''}>
              <span class="tpl-icon">${t.icon}</span>
              <b>${esc(t.name)}</b>
              <span class="muted small">${esc(t.desc)}</span>
              <span class="tpl-tick" aria-hidden="true">✓</span>
            </label>`).join('')}
        </div>
      </section>

      <div class="onboard-actions">
        <button type="button" class="btn btn-primary btn-lg" data-action="onb-start">Start tracking</button>
        <button type="button" class="btn btn-lg" data-action="onb-sample">Explore with sample data</button>
        <button type="button" class="btn btn-ghost btn-lg" data-action="onb-blank">Start from a blank slate</button>
      </div>
      <p class="muted small center">Everything stays in your browser unless you choose to sync. No account needed.</p>
      ${store.cloudAvailable ? `<p class="center signin-line">Already have an account on another device? <button type="button" class="link-btn" data-action="onb-signin">Sign in</button></p>` : ''}
    </main>`;
}

const picked = () => [...document.querySelectorAll('#onb-grid input:checked')].map(i => i.value);

onClick('onb-start', () => {
  const ids = picked();
  if (!ids.length) { toast('Pick at least one template, or start blank.'); return; }
  store.seed(ids);
  location.hash = '#/';
});
onClick('onb-sample', () => {
  const ids = picked();
  store.seed(ids.length ? ids : DEFAULT_PICKS, { sample: true });
  location.hash = '#/';
  toast('Sample data loaded — wipe it any time in Settings.');
});
onClick('onb-signin', () => openAuth());
onClick('onb-blank', () => {
  store.seed([]);
  location.hash = '#/';
});

export function logo() {
  return `<svg viewBox="0 0 48 48" width="100%" height="100%" aria-hidden="true"><rect width="48" height="48" rx="12" fill="currentColor"/><path d="M13 25.5l7.5 7.5L35 16" fill="none" stroke="var(--logo-fg,#fff)" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}
