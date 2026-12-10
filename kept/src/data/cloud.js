// Optional cloud sync via Supabase. The SDK is imported lazily, so people who
// never turn sync on never download it.
import { SUPABASE, TABLE } from '../config.js';

let clientPromise = null;

export function getClient() {
  if (!SUPABASE.enabled) return Promise.resolve(null);
  clientPromise ??= import('@supabase/supabase-js').then(({ createClient }) =>
    createClient(SUPABASE.url, SUPABASE.key));
  return clientPromise;
}

export async function getSession() {
  const sb = await getClient();
  if (!sb) return null;
  const { data } = await sb.auth.getSession();
  return data.session;
}

export async function signIn(email, password) {
  const sb = await getClient();
  const { data, error } = await sb.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return data.session;
}

/** Resolves with { session } — session is null when email confirmation is required. */
export async function signUp(email, password) {
  const sb = await getClient();
  const { data, error } = await sb.auth.signUp({ email, password });
  if (error) throw error;
  return { session: data.session };
}

export async function signOut() {
  const sb = await getClient();
  if (sb) await sb.auth.signOut();
}

const isOurKey = k => k === 'meta' || k.startsWith('e:');

/** Storage adapter backed by the existing `logbook_data (user_id, key, value)` table. */
export async function createCloudAdapter(userId) {
  const sb = await getClient();
  return {
    name: 'cloud',

    async load() {
      const { data, error } = await sb.from(TABLE).select('key,value').eq('user_id', userId);
      if (error) throw error;
      const raw = {};
      for (const row of data || []) if (isOurKey(row.key)) raw[row.key] = row.value;
      return raw;
    },

    async save(key, value) {
      const { error } = await sb.from(TABLE).upsert(
        { user_id: userId, key, value, updated_at: new Date().toISOString() },
        { onConflict: 'user_id,key' }
      );
      if (error) throw error;
    },

    async remove(key) {
      const { error } = await sb.from(TABLE).delete().eq('user_id', userId).eq('key', key);
      if (error) throw error;
    },

    subscribe(cb) {
      const channel = sb
        .channel(`kept_${userId}`)
        .on('postgres_changes',
          { event: '*', schema: 'public', table: TABLE, filter: `user_id=eq.${userId}` },
          p => {
            const key = p.new?.key || p.old?.key;
            if (key && isOurKey(key)) cb([key]);
          })
        .subscribe();
      return () => sb.removeChannel(channel);
    }
  };
}
