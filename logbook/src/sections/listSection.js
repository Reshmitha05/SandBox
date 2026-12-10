import { escapeHTML, gcalLink } from '../utils.js';

function fieldHTML(f, editingEntry){
  const val = editingEntry ? (editingEntry[f.key] ?? '') : (f.default !== undefined ? f.default : '');
  const cls = f.type==='textarea' ? 'field field-full' : 'field';
  if(f.type==='textarea'){
    return `<label class="${cls}"><span>${f.label}</span><textarea name="${f.key}" rows="2" placeholder="${f.placeholder||''}">${escapeHTML(val)}</textarea></label>`;
  }
  if(f.type==='select'){
    return `<label class="${cls}"><span>${f.label}</span><select name="${f.key}">${f.options.map(o=>`<option value="${escapeHTML(o)}" ${o===val?'selected':''}>${escapeHTML(o)||'—'}</option>`).join('')}</select></label>`;
  }
  if(f.type==='number'){
    return `<label class="${cls}"><span>${f.label}${f.unit?` (${f.unit})`:''}</span><input type="number" name="${f.key}" value="${escapeHTML(val)}" min="0" step="any"></label>`;
  }
  if(f.type==='date'){
    return `<label class="${cls}"><span>${f.label}</span><input type="date" name="${f.key}" value="${escapeHTML(val)}"></label>`;
  }
  return `<label class="${cls}"><span>${f.label}</span><input type="text" name="${f.key}" value="${escapeHTML(val)}" placeholder="${f.placeholder||''}"></label>`;
}

function entryCardHTML(e, opts){
  const isDone = opts.toggleField && e[opts.toggleField.key] === opts.toggleField.doneValue;
  const toggle = opts.toggleField ? `<input type="checkbox" class="entry-check" data-toggle="${e.id}" ${isDone?'checked':''} title="Mark done">` : '';
  let calLink = '';
  if(opts.calendarField){
    const cf = opts.calendarField;
    const dateVal = e[cf.dateKey];
    const alreadyDone = cf.statusKey ? e[cf.statusKey]===cf.doneValue : false;
    if(dateVal && !alreadyDone){
      const title = e[cf.titleKey] || 'Reminder';
      calLink = `<a class="icon-btn" href="${gcalLink(title, dateVal)}" target="_blank" rel="noopener" title="Add to Google Calendar">📅</a>`;
    }
  }
  return `<div class="entry-card ${isDone?'is-done':''}">
    <div class="entry-main-row">
      ${toggle}
      <div class="entry-main">${opts.summary(e)}</div>
    </div>
    <div class="entry-actions">
      ${calLink}
      <button type="button" class="icon-btn" data-edit="${e.id}" title="Edit">✎</button>
      <button type="button" class="icon-btn" data-delete="${e.id}" title="Delete">✕</button>
    </div>
  </div>`;
}

function defaultSort(a,b){
  const da = a.date || a.deadline || a.weekOf || '';
  const db = b.date || b.deadline || b.weekOf || '';
  if(da || db) return db.localeCompare(da);
  return String(b.id||'').localeCompare(String(a.id||''));
}

/**
 * @param {HTMLElement} container
 * @param {object} state - shared mutable state object
 * @param {(key:string, value:any) => Promise<void>} persist
 * @param {object} opts - same shape as the original prototype's buildListSection opts
 */
export function buildListSection(container, state, persist, opts){
  let editingId = null;

  function render(){
    const entries = state[opts.storageKey] || [];
    const editingEntry = editingId ? entries.find(e=>e.id===editingId) : null;
    const sorted = [...entries].sort(opts.sortFn || defaultSort);
    const Tag = opts.tag || 'h1';
    container.innerHTML = `
      <div class="block-head">
        ${opts.eyebrow?`<p class="eyebrow">${opts.eyebrow}</p>`:''}
        <${Tag}>${opts.title}</${Tag}>
        ${opts.subtitle?`<p class="section-sub">${opts.subtitle}</p>`:''}
      </div>
      <form class="entry-form" novalidate>
        <div class="field-grid">${opts.fields.map(f=>fieldHTML(f, editingEntry)).join('')}</div>
        <div class="form-actions">
          <button type="submit" class="btn-primary">${editingEntry?'Save changes':(opts.addLabel||'Add entry')}</button>
          ${editingEntry?'<button type="button" class="btn-ghost" data-cancel>Cancel</button>':''}
        </div>
      </form>
      <div class="entry-list">
        ${sorted.length? sorted.map(e=>entryCardHTML(e,opts)).join(''): `<p class="empty-state">${opts.emptyText||'Nothing here yet.'}</p>`}
      </div>
    `;
    const form = container.querySelector('form');
    form.addEventListener('submit', async ev=>{
      ev.preventDefault();
      const fd = new FormData(form);
      const data = {};
      opts.fields.forEach(f=> data[f.key] = (fd.get(f.key)||'').toString().trim());
      let entries2 = state[opts.storageKey] || [];
      if(editingEntry){
        entries2 = entries2.map(e=> e.id===editingEntry.id ? {...e, ...data} : e);
      }else{
        entries2 = [...entries2, {id: crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36)+Math.random().toString(36).slice(2,7), ...data}];
      }
      await persist(opts.storageKey, entries2);
      editingId = null;
      render();
      opts.onChange && opts.onChange();
    });
    const cancelBtn = form.querySelector('[data-cancel]');
    if(cancelBtn) cancelBtn.addEventListener('click', ()=>{ editingId=null; render(); });
    container.querySelectorAll('[data-edit]').forEach(btn=>{
      btn.addEventListener('click', ()=>{
        editingId = btn.dataset.edit;
        render();
        container.querySelector('form').scrollIntoView({behavior:'smooth', block:'start'});
      });
    });
    container.querySelectorAll('[data-delete]').forEach(btn=>{
      btn.addEventListener('click', async ()=>{
        if(!confirm('Delete this entry?')) return;
        const id = btn.dataset.delete;
        const filtered = (state[opts.storageKey]||[]).filter(e=>e.id!==id);
        await persist(opts.storageKey, filtered);
        if(editingId===id) editingId=null;
        render();
        opts.onChange && opts.onChange();
      });
    });
    if(opts.toggleField){
      container.querySelectorAll('[data-toggle]').forEach(cb=>{
        cb.addEventListener('change', async ()=>{
          const id = cb.dataset.toggle;
          const entries2 = (state[opts.storageKey]||[]).map(e=> e.id===id ? {...e, [opts.toggleField.key]: cb.checked ? opts.toggleField.doneValue : opts.toggleField.todoValue} : e);
          await persist(opts.storageKey, entries2);
          render();
          opts.onChange && opts.onChange();
        });
      });
    }
  }
  render();
}
