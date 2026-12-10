import { supabase } from './supabaseClient.js';
import { genId } from './utils.js';

export const STORAGE_KEYS = [
  'courses','btp-milestones','daily-log','dsa-log','gamedev-milestones',
  'current-affairs-log','singing-log','skills-log','chores','weekly-reviews'
];

const TABLE = 'logbook_data';

function defaultValue(key){
  if(key==='daily-log') return {};
  if(key==='courses') return [{id:genId(), name:'Real Analysis (audit)', code:'EE 714', status:'Auditing', notes:'Homework submissions are the primary requirement.'}];
  if(key==='btp-milestones') return [
    {id:genId(), title:'BTP-1 registration', status:'In progress', date:'2026-08-15', notes:''},
    {id:genId(), title:'CODS-COMAD camera-ready submission', status:'In progress', date:'2026-08-13', notes:"Young Researchers' Symposium track."}
  ];
  return [];
}

export async function loadAll(userId){
  const { data, error } = await supabase
    .from(TABLE)
    .select('key,value')
    .eq('user_id', userId);

  if(error) throw error;

  const byKey = {};
  (data || []).forEach(row => { byKey[row.key] = row.value; });

  const result = {};
  const missing = [];
  for(const k of STORAGE_KEYS){
    if(byKey[k] !== undefined){
      result[k] = byKey[k];
    }else{
      result[k] = defaultValue(k);
      missing.push(k);
    }
  }

  // Seed defaults for a brand new account so they persist server-side too.
  if(missing.length){
    await Promise.all(missing.map(k => persist(userId, k, result[k])));
  }

  return result;
}

export async function persist(userId, key, value){
  const { error } = await supabase
    .from(TABLE)
    .upsert(
      { user_id: userId, key, value, updated_at: new Date().toISOString() },
      { onConflict: 'user_id,key' }
    );
  if(error) throw error;
}

export function subscribeToChanges(userId, onRemoteChange){
  const channel = supabase
    .channel(`logbook_data_${userId}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: TABLE, filter: `user_id=eq.${userId}` },
      payload => {
        const key = payload.new?.key || payload.old?.key;
        if(key) onRemoteChange(key);
      }
    )
    .subscribe();

  return () => supabase.removeChannel(channel);
}
