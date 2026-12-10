import { esc } from '../lib/util.js';

let timer = null;

/** Show a transient message, optionally with an action button (e.g. Undo). */
export function toast(message, { action, onAction, ms = 4500 } = {}) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.innerHTML = `<span>${esc(message)}</span>${action ? `<button type="button" class="toast-btn">${esc(action)}</button>` : ''}`;
  el.classList.add('show');
  const btn = el.querySelector('.toast-btn');
  if (btn) btn.onclick = () => { el.classList.remove('show'); onAction?.(); };
  clearTimeout(timer);
  timer = setTimeout(() => el.classList.remove('show'), ms);
}
