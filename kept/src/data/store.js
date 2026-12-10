// The single source of truth. Views read `state` and call actions; every action
// mutates state, notifies subscribers (re-render), then persists in the background.
import { createLocalAdapter } from './local.js';
import { SUPABASE } from '../config.js';
import * as cloud from './cloud.js';
import { uid, shortId, mulberry32 } from '../lib/util.js';
import { today } from '../lib/dates.js';
import { TEMPLATES, instantiate, sampleEntries, newHabit } from '../lib/templates.js';

const MODE_KEY = 'kept:mode';

const defaultMeta = () => ({
  v: 1,
  onboarded: false,
  settings: { theme: 'system', weekStart: 1 },
  trackers: []
});

export const state = {
  ready: false,
  meta: defaultMeta(),
  entries: {},       // trackerId -> entry[]
  mode: 'local',     // 'local' | 'cloud'
  user: null,
  error: null
};

const listeners = new Set();
export const subscribe = fn => { listeners.add(fn); return () => listeners.delete(fn); };
const emit = why => listeners.forEach(fn => fn(why));

let adapter = null;
let unwatch = null;
const pending = new Set(); // keys we just wrote, so realtime echoes don't re-render us

/* ---------- loading ---------- */

function assemble(raw) {
  const base = defaultMeta();
  const meta = raw.meta
    ? { ...base, ...raw.meta, settings: { ...base.settings, ...(raw.meta.settings || {}) }, trackers: raw.meta.trackers || [] }
    : base;
  const entries = {};
  for (const t of meta.trackers) entries[t.id] = Array.isArray(raw['e:' + t.id]) ? raw['e:' + t.id] : [];
  return { meta, entries, hasData: Boolean(raw.meta) };
}

async function reload() {
  const { meta, entries } = assemble(await adapter.load());
  state.meta = meta;
  state.entries = entries;
}

function watch() {
  unwatch?.();
  unwatch = adapter.subscribe(async keys => {
    if (keys.every(k => pending.has(k))) return;
    try { await reload(); emit('remote'); } catch (e) { console.error(e); }
  });
}

export async function init() {
  adapter = null;
  if (localStorage.getItem(MODE_KEY) === 'cloud' && SUPABASE.enabled) {
    try {
      const session = await cloud.getSession();
      if (session) {
        adapter = await cloud.createCloudAdapter(session.user.id);
        state.mode = 'cloud';
        state.user = session.user;
        await reload();
      }
    } catch (e) {
      console.error(e);
      state.error = 'Could not reach your synced account — showing data stored on this device.';
      adapter = null;
      state.mode = 'local';
      state.user = null;
    }
  }
  if (!adapter) {
    adapter = createLocalAdapter();
    state.mode = 'local';
    await reload();
  }
  watch();
  state.ready = true;
  emit('ready');
}

/* ---------- persistence ---------- */

async function save(key, value) {
  pending.add(key);
  try {
    await adapter.save(key, value);
  } catch (e) {
    console.error(e);
    state.error = 'Could not save — check your connection.';
    emit('error');
  } finally {
    setTimeout(() => pending.delete(key), 3000);
  }
}
const saveMeta = () => save('meta', state.meta);
const saveEntries = id => save('e:' + id, state.entries[id]);

function change(persist) {
  emit('change');
  return persist();
}

/* ---------- trackers ---------- */

export const getTracker = id => state.meta.trackers.find(t => t.id === id);

export function addTracker(def) {
  const t = { ...def, id: uid() };
  state.meta.trackers.push(t);
  state.meta.onboarded = true;
  state.entries[t.id] = [];
  change(async () => { await saveMeta(); await saveEntries(t.id); });
  return t;
}

export function updateTracker(id, patch) {
  const i = state.meta.trackers.findIndex(t => t.id === id);
  if (i < 0) return;
  state.meta.trackers[i] = { ...state.meta.trackers[i], ...patch, id };
  change(saveMeta);
}

export function deleteTracker(id) {
  state.meta.trackers = state.meta.trackers.filter(t => t.id !== id);
  delete state.entries[id];
  change(async () => { await saveMeta(); await adapter.remove('e:' + id).catch(console.error); });
}

export function moveTracker(id, dir) {
  const a = state.meta.trackers;
  const i = a.findIndex(t => t.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= a.length) return;
  [a[i], a[j]] = [a[j], a[i]];
  change(saveMeta);
}

/* ---------- entries ---------- */

export function addEntry(tid, { date, v = {} }) {
  const e = { id: uid(), date: date || '', v, createdAt: Date.now() };
  if (getTracker(tid)?.mode === 'tasks') e.done = false;
  state.entries[tid].push(e);
  change(() => saveEntries(tid));
  return e;
}

export function updateEntry(tid, id, patch) {
  const list = state.entries[tid];
  const i = list.findIndex(e => e.id === id);
  if (i < 0) return;
  list[i] = { ...list[i], ...patch };
  change(() => saveEntries(tid));
}

export function deleteEntry(tid, id) {
  const list = state.entries[tid];
  const i = list.findIndex(e => e.id === id);
  if (i < 0) return null;
  const [removed] = list.splice(i, 1);
  change(() => saveEntries(tid));
  return removed;
}

export function restoreEntry(tid, entry) {
  if (!state.entries[tid] || state.entries[tid].some(e => e.id === entry.id)) return;
  state.entries[tid].push(entry);
  change(() => saveEntries(tid));
}

export function toggleDone(tid, id) {
  const e = state.entries[tid].find(e => e.id === id);
  if (!e) return;
  updateEntry(tid, id, e.done ? { done: false, doneOn: undefined } : { done: true, doneOn: today() });
}

/* ---------- habits (one tracker, many habits) ---------- */

/** Tick / untick one habit on one day. */
export function toggleHabit(tid, habitId, date = today()) {
  const list = state.entries[tid];
  if (!list) return false;
  const existing = list.find(e => e.h === habitId && e.date === date);
  if (existing) { deleteEntry(tid, existing.id); return false; }
  list.push({ id: uid(), date, h: habitId, v: {}, createdAt: Date.now() });
  change(() => saveEntries(tid));
  return true;
}

export function addHabit(tid, name) {
  const t = getTracker(tid);
  const clean = String(name).trim().slice(0, 60);
  if (!t || !clean) return;
  updateTracker(tid, { habits: [...(t.habits || []), newHabit(clean)] });
}

export function renameHabit(tid, habitId, name) {
  const t = getTracker(tid);
  const clean = String(name).trim().slice(0, 60);
  if (!t || !clean) { emit('change'); return; }
  updateTracker(tid, { habits: (t.habits || []).map(h => (h.id === habitId ? { ...h, name: clean } : h)) });
}

export function removeHabit(tid, habitId) {
  const t = getTracker(tid);
  if (!t) return;
  state.entries[tid] = state.entries[tid].filter(e => e.h !== habitId);
  state.meta.trackers = state.meta.trackers.map(x => (x.id === tid ? { ...x, habits: (x.habits || []).filter(h => h.id !== habitId) } : x));
  change(async () => { await saveMeta(); await saveEntries(tid); });
}

/** Remove all ticked-off tasks; returns them so the caller can offer Undo. */
export function clearCompleted(tid) {
  const done = state.entries[tid].filter(e => e.done);
  state.entries[tid] = state.entries[tid].filter(e => !e.done);
  change(() => saveEntries(tid));
  return done;
}

/* ---------- settings ---------- */

export function setSetting(key, value) {
  state.meta.settings = { ...state.meta.settings, [key]: value };
  change(saveMeta);
}

/* ---------- bulk operations ---------- */

/** Create trackers from template ids, optionally with realistic sample entries. */
export function seed(templateIds, { sample = false } = {}) {
  const rnd = mulberry32(20240607);
  const now = today();
  for (const id of templateIds) {
    const tpl = TEMPLATES.find(t => t.id === id);
    if (!tpl) continue;
    const t = { ...instantiate(tpl), id: uid(), ...(sample ? { sample: true } : {}) };
    state.meta.trackers.push(t);
    state.entries[t.id] = sample
      ? sampleEntries(tpl, now, rnd, t).map(e => ({ id: uid(), createdAt: Date.now(), ...e }))
      : [];
  }
  state.meta.onboarded = true;
  change(saveAll);
}

export const hasSampleData = () => state.meta.trackers.some(t => t.sample);

/** Delete only the trackers that came from sample data; the user's own are untouched. */
export function removeSampleData() {
  const ids = state.meta.trackers.filter(t => t.sample).map(t => t.id);
  state.meta.trackers = state.meta.trackers.filter(t => !t.sample);
  ids.forEach(id => delete state.entries[id]);
  change(async () => { await saveMeta(); await Promise.all(ids.map(id => adapter.remove('e:' + id).catch(console.error))); });
}

/** Turn sample trackers into ordinary ones. */
export function keepSampleData() {
  state.meta.trackers = state.meta.trackers.map(t => (t.sample ? { ...t, sample: false } : t));
  change(saveMeta);
}

async function saveAll() {
  await saveMeta();
  await Promise.all(state.meta.trackers.map(t => saveEntries(t.id)));
}

export function exportAll() {
  return {
    app: 'kept', version: 1, exportedAt: new Date().toISOString(),
    meta: state.meta, entries: state.entries
  };
}

/** Validates and replaces everything. Throws a readable Error on bad input. */
export async function importAll(obj) {
  if (!obj || obj.app !== 'kept' || !obj.meta || !Array.isArray(obj.meta.trackers) || typeof obj.entries !== 'object') {
    throw new Error("That file doesn't look like a Kept backup.");
  }
  const { meta, entries } = assemble({
    meta: obj.meta,
    ...Object.fromEntries(obj.meta.trackers.map(t => ['e:' + t.id, obj.entries[t.id]]))
  });
  const removed = state.meta.trackers.filter(t => !meta.trackers.some(n => n.id === t.id));
  meta.onboarded = true;
  state.meta = meta;
  state.entries = entries;
  emit('change');
  await saveAll();
  await Promise.all(removed.map(t => adapter.remove('e:' + t.id).catch(console.error)));
}

export async function eraseEverything() {
  const ids = state.meta.trackers.map(t => t.id);
  state.meta = defaultMeta();
  state.entries = {};
  emit('change');
  await Promise.all([...ids.map(id => adapter.remove('e:' + id)), adapter.remove('meta')]).catch(console.error);
}

/* ---------- cloud sync ---------- */

export const cloudAvailable = SUPABASE.enabled;

/**
 * Switch to a signed-in cloud account.
 * strategy: 'cloud' keeps the account's existing data, 'device' uploads this device's data.
 */
export async function connectCloud(session, strategy) {
  const local = exportAll();
  const next = await cloud.createCloudAdapter(session.user.id);
  const remote = assemble(await next.load());

  unwatch?.();
  adapter = next;
  state.user = session.user;
  state.mode = 'cloud';
  localStorage.setItem(MODE_KEY, 'cloud');

  if (remote.hasData && strategy === 'cloud') {
    state.meta = remote.meta;
    state.entries = remote.entries;
  } else {
    // Upload device data (and clear any stale remote tracker rows).
    const stale = remote.meta.trackers.filter(t => !local.meta.trackers.some(n => n.id === t.id));
    await Promise.all(stale.map(t => adapter.remove('e:' + t.id).catch(console.error)));
    await saveAll();
  }
  watch();
  emit('change');
}

export async function remoteHasData(session) {
  const next = await cloud.createCloudAdapter(session.user.id);
  return assemble(await next.load()).hasData;
}

/** Leave the account but keep a full copy of the data on this device. */
export async function disconnectCloud() {
  const snapshot = exportAll();
  unwatch?.();
  await cloud.signOut();
  adapter = createLocalAdapter();
  state.mode = 'local';
  state.user = null;
  localStorage.setItem(MODE_KEY, 'local');
  state.meta = snapshot.meta;
  state.entries = snapshot.entries;
  await saveAll();
  watch();
  emit('change');
}

export const clearError = () => { state.error = null; };
export const newFieldId = () => 'f_' + shortId();
