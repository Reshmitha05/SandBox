import { escapeHTML, formatDate, todayStr } from '../utils.js';

/**
 * @param {HTMLElement} container
 * @param {object} state
 * @param {(key:string, value:any) => Promise<void>} persist
 * @param {() => void} onChange - called after save/delete (e.g. to refresh dashboard)
 */
export function renderGymSection(container, state, persist, onChange){
  let editingDate = null;
  let formExercises = [{name:'',sets:'',reps:'',weight:''}];

  function syncExercisesFromDOM(){
    const rows = container.querySelectorAll('.ex-row');
    if(!rows.length) return;
    const arr=[];
    rows.forEach(r=>{
      arr.push({
        name: r.querySelector('[data-f="name"]').value,
        sets: r.querySelector('[data-f="sets"]').value,
        reps: r.querySelector('[data-f="reps"]').value,
        weight: r.querySelector('[data-f="weight"]').value
      });
    });
    formExercises = arr;
  }

  function exerciseRowsHTML(){
    return formExercises.map((ex,i)=>`
      <div class="ex-row">
        <input type="text" data-f="name" placeholder="Exercise" value="${escapeHTML(ex.name)}">
        <input type="text" data-f="sets" placeholder="Sets" value="${escapeHTML(ex.sets)}">
        <input type="text" data-f="reps" placeholder="Reps" value="${escapeHTML(ex.reps)}">
        <input type="text" data-f="weight" placeholder="Weight" value="${escapeHTML(ex.weight)}">
        <button type="button" class="icon-btn" data-ex-remove="${i}" title="Remove exercise">✕</button>
      </div>`).join('');
  }

  function gymEntryCard(date, entry){
    const p = (entry.protein===''||entry.protein===undefined) ? null : Number(entry.protein);
    let proteinCls = 'badge-neutral';
    if(p!==null && !isNaN(p)) proteinCls = p<70 ? 'badge-bad' : (p<=90 ? 'badge-good' : 'badge-mid');
    const exList = (entry.exercises||[]).filter(x=>x.name).map(x=>{
      let s = escapeHTML(x.name);
      if(x.sets || x.reps) s += ` ${escapeHTML(x.sets||'?')}×${escapeHTML(x.reps||'?')}`;
      if(x.weight) s += ` @ ${escapeHTML(x.weight)}`;
      return s;
    }).join(' · ');
    return `<div class="entry-card">
      <div class="entry-main">
        <div class="entry-title">${formatDate(date)} ${entry.sessionType?`<span class="mono-tag">${escapeHTML(entry.sessionType)}</span>`:''}</div>
        <div class="entry-meta">
          ${p!==null && !isNaN(p) ? `<span class="badge ${proteinCls}">${p}g protein</span>` : ''}
          ${entry.sleep?`<span class="badge badge-neutral">${escapeHTML(entry.sleep)}h sleep</span>`:''}
          ${entry.feeling?`<span class="badge badge-neutral">${escapeHTML(entry.feeling)}</span>`:''}
        </div>
        ${exList?`<p class="entry-notes">${exList}</p>`:''}
        ${entry.notes?`<p class="entry-notes">${escapeHTML(entry.notes)}</p>`:''}
      </div>
      <div class="entry-actions">
        <button type="button" class="icon-btn" data-gym-edit="${date}" title="Edit">✎</button>
        <button type="button" class="icon-btn" data-gym-delete="${date}" title="Delete">✕</button>
      </div>
    </div>`;
  }

  function draw(){
    const dlog = state['daily-log'] || {};
    const dates = Object.keys(dlog).sort((a,b)=>b.localeCompare(a));
    const entry = editingDate ? dlog[editingDate] : null;
    if(entry){
      formExercises = (entry.exercises && entry.exercises.length) ? entry.exercises.map(x=>({...x})) : [{name:'',sets:'',reps:'',weight:''}];
    }
    const fDate = editingDate || todayStr();

    container.innerHTML = `
      <div class="block-head">
        <p class="eyebrow">gym & protein</p>
        <h1>Gym & Body</h1>
        <p class="section-sub">Target: 70–90g protein a day. One entry per day — edit it if you add a second session.</p>
      </div>
      <form class="entry-form" id="gym-form" novalidate>
        <div class="field-grid">
          <label class="field"><span>Date</span><input type="date" name="date" value="${fDate}"></label>
          <label class="field"><span>Session</span>
            <select name="sessionType">
              ${['','Upper','Lower','Rest','Other'].map(o=>`<option value="${o}" ${(entry && entry.sessionType || '')===o?'selected':''}>${o||'—'}</option>`).join('')}
            </select>
          </label>
          <label class="field"><span>Protein (g)</span><input type="number" name="protein" min="0" value="${escapeHTML(entry && entry.protein || '')}"></label>
          <label class="field"><span>Sleep (hrs)</span><input type="number" name="sleep" min="0" step="0.5" value="${escapeHTML(entry && entry.sleep || '')}"></label>
          <label class="field"><span>Feeling</span>
            <select name="feeling">
              ${['','Great','Good','Okay','Tired','Sore','Rough'].map(o=>`<option value="${o}" ${(entry && entry.feeling || '')===o?'selected':''}>${o||'—'}</option>`).join('')}
            </select>
          </label>
        </div>
        <div class="exercises-block">
          <span class="ex-label">Exercises</span>
          <div class="ex-header"><span>Name</span><span>Sets</span><span>Reps</span><span>Weight</span><span></span></div>
          <div id="ex-rows">${exerciseRowsHTML()}</div>
          <button type="button" class="btn-ghost" id="add-ex">+ Add exercise</button>
        </div>
        <label class="field field-full"><span>Notes — how did it feel?</span><textarea name="notes" rows="2" placeholder="Anything worth remembering...">${escapeHTML(entry && entry.notes || '')}</textarea></label>
        <div class="form-actions">
          <button type="submit" class="btn-primary">${editingDate? 'Save changes':'Log today'}</button>
          ${editingDate? '<button type="button" class="btn-ghost" id="gym-cancel">Cancel</button>':''}
        </div>
      </form>
      <div class="entry-list">
        ${dates.length? dates.map(d=>gymEntryCard(d, dlog[d])).join(''): `<p class="empty-state">No days logged yet — fill in today above.</p>`}
      </div>
    `;

    const form = container.querySelector('#gym-form');
    container.querySelector('#add-ex').addEventListener('click', ()=>{
      syncExercisesFromDOM();
      formExercises.push({name:'',sets:'',reps:'',weight:''});
      draw();
    });
    container.querySelectorAll('[data-ex-remove]').forEach(btn=>{
      btn.addEventListener('click', ()=>{
        syncExercisesFromDOM();
        const idx = Number(btn.dataset.exRemove);
        formExercises.splice(idx,1);
        if(!formExercises.length) formExercises=[{name:'',sets:'',reps:'',weight:''}];
        draw();
      });
    });
    const cancelBtn = container.querySelector('#gym-cancel');
    if(cancelBtn) cancelBtn.addEventListener('click', ()=>{
      editingDate=null;
      formExercises=[{name:'',sets:'',reps:'',weight:''}];
      draw();
    });

    form.addEventListener('submit', async ev=>{
      ev.preventDefault();
      syncExercisesFromDOM();
      const fd = new FormData(form);
      const newDate = fd.get('date') || todayStr();
      const entryData = {
        sessionType: fd.get('sessionType') || '',
        protein: fd.get('protein') || '',
        sleep: fd.get('sleep') || '',
        feeling: fd.get('feeling') || '',
        notes: (fd.get('notes')||'').toString().trim(),
        exercises: formExercises.filter(x=>x.name && x.name.trim())
      };
      const dlog2 = {...(state['daily-log']||{})};
      if(editingDate && editingDate!==newDate) delete dlog2[editingDate];
      dlog2[newDate] = entryData;
      await persist('daily-log', dlog2);
      editingDate = null;
      formExercises = [{name:'',sets:'',reps:'',weight:''}];
      draw();
      onChange && onChange();
    });

    container.querySelectorAll('[data-gym-edit]').forEach(btn=>{
      btn.addEventListener('click', ()=>{
        editingDate = btn.dataset.gymEdit;
        draw();
        container.querySelector('#gym-form').scrollIntoView({behavior:'smooth', block:'start'});
      });
    });
    container.querySelectorAll('[data-gym-delete]').forEach(btn=>{
      btn.addEventListener('click', async ()=>{
        if(!confirm("Delete this day's log?")) return;
        const d = btn.dataset.gymDelete;
        const dlog2 = {...(state['daily-log']||{})};
        delete dlog2[d];
        await persist('daily-log', dlog2);
        if(editingDate===d) editingDate=null;
        draw();
        onChange && onChange();
      });
    });
  }
  draw();
}
