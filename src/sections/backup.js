import { todayStr, showToast } from '../utils.js';
import { STORAGE_KEYS } from '../store.js';

function exportData(state){
  const payload = {};
  STORAGE_KEYS.forEach(k=> payload[k] = state[k]);
  const blob = new Blob([JSON.stringify(payload, null, 2)], {type:'application/json'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `logbook-backup-${todayStr()}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  showToast('Backup downloaded.');
}

async function importDataFromFile(file, persist, onImported){
  let parsed;
  try{
    const text = await file.text();
    parsed = JSON.parse(text);
  }catch(e){
    showToast('Could not read that file — is it a logbook backup?');
    return;
  }
  if(!confirm('This replaces your current data in this tracker with the file\'s data. Continue?')) return;
  for(const k of STORAGE_KEYS){
    if(parsed[k] !== undefined){
      await persist(k, parsed[k]);
    }
  }
  showToast('Backup imported.');
  onImported && await onImported();
}

/**
 * @param {() => object} getState
 * @param {(key:string, value:any) => Promise<void>} persist
 * @param {() => Promise<void>} onImported - called after import completes to refresh the UI
 */
export function setupBackupControls(getState, persist, onImported){
  document.getElementById('export-btn').addEventListener('click', () => exportData(getState()));
  const importInput = document.getElementById('import-input');
  document.getElementById('import-btn').addEventListener('click', ()=> importInput.click());
  importInput.addEventListener('change', ()=>{
    const file = importInput.files[0];
    if(file) importDataFromFile(file, persist, onImported);
    importInput.value = '';
  });
}
