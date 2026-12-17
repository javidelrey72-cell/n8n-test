// Envoltorio mínimo de IndexedDB. Todo se guarda solo en el dispositivo.
const DB_NAME = 'forja';
const DB_VERSION = 1;
export const STORES = ['exercises', 'routines', 'workouts'];
let dbPromise;

function open() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const d = req.result;
        for (const s of STORES) if (!d.objectStoreNames.contains(s)) d.createObjectStore(s, { keyPath: 'id' });
        if (!d.objectStoreNames.contains('meta')) d.createObjectStore('meta');
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return dbPromise;
}

async function run(stores, mode, fn) {
  const d = await open();
  return new Promise((resolve, reject) => {
    const t = d.transaction(stores, mode);
    let out;
    try { out = fn(t); } catch (e) { reject(e); return; }
    t.oncomplete = () => resolve(out && typeof out === 'object' && 'result' in out ? out.result : out);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  });
}

export const db = {
  getAll: (store) => run(store, 'readonly', (t) => t.objectStore(store).getAll()),
  get: (store, key) => run(store, 'readonly', (t) => t.objectStore(store).get(key)),
  put: (store, value, key) => run(store, 'readwrite', (t) => { t.objectStore(store).put(value, key); }),
  putMany: (store, values) => run(store, 'readwrite', (t) => { const s = t.objectStore(store); for (const v of values) s.put(v); }),
  del: (store, key) => run(store, 'readwrite', (t) => { t.objectStore(store).delete(key); }),
  replaceAll: (data) => run([...STORES, 'meta'], 'readwrite', (t) => {
    for (const s of STORES) {
      const os = t.objectStore(s);
      os.clear();
      for (const v of data[s] || []) os.put(v);
    }
    const meta = t.objectStore('meta');
    meta.clear();
    if (data.settings) meta.put(data.settings, 'settings');
  }),
};
