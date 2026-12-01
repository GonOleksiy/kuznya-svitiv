// Сховище в IndexedDB браузера (вміщує сотні картинок):
//  library — персонажі й монстри, підготовлені заздалегідь;
//  maps    — збережені сцени («Мої карти»).
const DB_NAME = 'kuznya-svitiv';
const DB_VERSION = 3;
let dbPromise = null;

function db() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const d = req.result;
        if (!d.objectStoreNames.contains('library')) d.createObjectStore('library', { keyPath: 'id' });
        if (!d.objectStoreNames.contains('maps')) d.createObjectStore('maps', { keyPath: 'id' });
        if (!d.objectStoreNames.contains('sheets')) d.createObjectStore('sheets', { keyPath: 'id' });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return dbPromise;
}

async function run(store, mode, fn) {
  const d = await db();
  return new Promise((resolve, reject) => {
    const tx = d.transaction(store, mode);
    const req = fn(tx.objectStore(store));
    tx.oncomplete = () => resolve(req?.result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

const byUpdated = (a, b) => (b.updated || 0) - (a.updated || 0);

/* ---------- Бібліотека персонажів ---------- */
export async function libAll() {
  return ((await run('library', 'readonly', (s) => s.getAll())) || []).sort(byUpdated);
}
export const libPut = (entry) => run('library', 'readwrite', (s) => s.put({ ...entry, updated: Date.now() }));
export const libDelete = (id) => run('library', 'readwrite', (s) => s.delete(id));

/* ---------- Мої карти ---------- */
// Список без важких даних сцени (лише назва, мініатюра, дата)
export async function mapsList() {
  const all = (await run('maps', 'readonly', (s) => s.getAll())) || [];
  return all.map(({ id, name, thumb, updated, info }) => ({ id, name, thumb, updated, info })).sort(byUpdated);
}
export const mapGet = (id) => run('maps', 'readonly', (s) => s.get(id));
export const mapPut = (entry) => run('maps', 'readwrite', (s) => s.put({ ...entry, updated: Date.now() }));
export const mapDelete = (id) => run('maps', 'readwrite', (s) => s.delete(id));

/* ---------- Аркуші героїв (конструктор персонажа) ---------- */
export async function sheetsAll() {
  return ((await run('sheets', 'readonly', (s) => s.getAll())) || []).sort(byUpdated);
}
export const sheetPut = (entry) => run('sheets', 'readwrite', (s) => s.put({ ...entry, updated: Date.now() }));
export const sheetDelete = (id) => run('sheets', 'readwrite', (s) => s.delete(id));
