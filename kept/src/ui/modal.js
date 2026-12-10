// Modals are native <dialog> elements: focus trapping, Escape-to-close and
// top-layer stacking come from the browser, so they're accessible by default.
import { esc } from '../lib/util.js';

let current = null;

export function closeModal() {
  if (current?.open) current.close();
}

/**
 * @param {object} o
 * @param {string} o.title
 * @param {string} o.body  trusted HTML (escape user data before passing it in)
 * @param {string} [o.submitLabel]  omit for a read-only dialog
 * @param {(fd: FormData, submitter?: HTMLElement) => any} [o.onSubmit]  return false to keep open
 * @param {boolean} [o.wide]
 * @param {boolean} [o.danger]
 * @param {string} [o.extraFooter]  HTML placed at the left of the footer
 */
export function openModal({ title, body, submitLabel, onSubmit, wide = false, danger = false, extraFooter = '', cancelLabel = 'Cancel' }) {
  closeModal();
  const dlg = document.createElement('dialog');
  dlg.className = 'modal' + (wide ? ' wide' : '');
  dlg.setAttribute('aria-labelledby', 'modal-title');
  dlg.innerHTML = `
    <form class="modal-form" novalidate>
      <header class="modal-head">
        <h2 id="modal-title">${esc(title)}</h2>
        <button type="button" class="icon-btn" data-modal-close aria-label="Close">✕</button>
      </header>
      <div class="modal-body">${body}</div>
      <footer class="modal-foot">
        <div class="modal-foot-left">${extraFooter}</div>
        <button type="button" class="btn" data-modal-close>${esc(cancelLabel)}</button>
        ${submitLabel ? `<button type="submit" class="btn ${danger ? 'btn-danger' : 'btn-primary'}">${esc(submitLabel)}</button>` : ''}
      </footer>
    </form>`;
  document.body.appendChild(dlg);

  const form = dlg.querySelector('form');
  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (!form.reportValidity()) return;
    const result = await onSubmit?.(new FormData(form), e.submitter, dlg);
    if (result !== false) dlg.close();
  });
  dlg.addEventListener('click', e => {
    if (e.target === dlg || e.target.closest('[data-modal-close]')) dlg.close();
  });
  dlg.addEventListener('close', () => { dlg.remove(); if (current === dlg) current = null; });

  current = dlg;
  dlg.showModal();
  dlg.querySelector('[autofocus], input:not([type=hidden]):not([type=radio]), select, textarea')?.focus();
  return dlg;
}

/** Promise-based confirm that matches the app's look. */
export function confirmDialog({ title, message, confirmLabel = 'Confirm', danger = false }) {
  return new Promise(resolve => {
    let answered = false;
    const dlg = openModal({
      title,
      body: `<p class="modal-text">${esc(message)}</p>`,
      submitLabel: confirmLabel,
      danger,
      onSubmit: () => { answered = true; resolve(true); }
    });
    dlg.addEventListener('close', () => { if (!answered) resolve(false); });
  });
}
