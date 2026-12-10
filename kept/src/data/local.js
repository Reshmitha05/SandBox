// Device storage adapter. This is the default: zero setup, works offline,
// and nothing ever leaves the browser.
const PREFIX = 'kept:data:';

export function createLocalAdapter() {
  return {
    name: 'local',

    async load() {
      const raw = {};
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k.startsWith(PREFIX)) continue;
        try { raw[k.slice(PREFIX.length)] = JSON.parse(localStorage.getItem(k)); } catch { /* skip corrupt key */ }
      }
      return raw;
    },

    async save(key, value) {
      localStorage.setItem(PREFIX + key, JSON.stringify(value));
    },

    async remove(key) {
      localStorage.removeItem(PREFIX + key);
    },

    /** Fires when *another tab* changes data (the storage event never fires in the writer). */
    subscribe(cb) {
      const onStorage = e => { if (e.key && e.key.startsWith(PREFIX)) cb([e.key.slice(PREFIX.length)]); };
      window.addEventListener('storage', onStorage);
      return () => window.removeEventListener('storage', onStorage);
    }
  };
}
