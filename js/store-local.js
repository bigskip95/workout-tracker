// Local-mode storage: one device, no account. Same interface as the Firebase store in backend.js:
//   loadAll() -> Promise<{ meta, sessions }>
//   put(key, body)       key is 'meta' or a session key like '2026-12-13_chest'
//   onStatus(fn)         fn({ pending, err })

export function localStore(ns) {
  const K = 'comeback-log:' + ns;
  let data = { meta: null, sessions: {} };
  try { const r = localStorage.getItem(K); if (r) data = JSON.parse(r) || data; } catch (e) { /* private mode */ }
  data.sessions = data.sessions || {};
  const listeners = new Set();
  const emit = st => listeners.forEach(f => f(st));
  return {
    local: true,
    async loadAll() { return JSON.parse(JSON.stringify(data)); },
    put(key, body) {
      if (key === 'meta') data.meta = body; else data.sessions[key] = body;
      try { localStorage.setItem(K, JSON.stringify(data)); emit({ pending: 0, err: null }); }
      catch (e) { emit({ pending: 0, err: e }); }
    },
    onStatus(f) { listeners.add(f); }
  };
}
