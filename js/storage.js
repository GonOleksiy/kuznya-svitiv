// Збереження сцени в браузері + експорт/імпорт у файл.
// Сцена живе в IndexedDB (там сотні мегабайт, а не ~5 МБ localStorage). localStorage — запасна копія,
// поки вміщається: її запис синхронний, тож вона встигає й тоді, коли вкладку закривають посеред збереження.
// Раз на 5 хвилин попереднє збереження відкладається як резервна копія — її можна повернути кнопкою.
const KEY = 'kuznya-svitiv.scene.v1';
const KEY_T = 'kuznya-svitiv.scene.t'; // коли записано копію в localStorage
const DB = 'kuznya-svitiv-scene', ST = 'kv', BAK_EVERY = 5 * 60 * 1000;

let dbp = null;
function db() {
  if (!dbp) dbp = new Promise((res) => {
    try {
      const rq = indexedDB.open(DB, 1);
      rq.onupgradeneeded = () => rq.result.createObjectStore(ST);
      rq.onsuccess = () => res(rq.result);
      rq.onerror = rq.onblocked = () => res(null);
    } catch { res(null); }
  });
  return dbp;
}
async function idb(mode, fn) {
  const d = await db();
  if (!d) return undefined;
  return new Promise((res) => {
    try {
      const tx = d.transaction(ST, mode), s = tx.objectStore(ST);
      const rq = fn(s);
      tx.oncomplete = () => res(mode === 'readonly' ? rq?.result : true);
      tx.onerror = tx.onabort = () => res(undefined);
    } catch { res(undefined); }
  });
}
const get = (k) => idb('readonly', (s) => s.get(k));
const put = (k, v) => idb('readwrite', (s) => s.put(v, k));

// Поточна карта — це посилання на карту поточного поверху: удруге її не пишемо (main.js відновлює state.map з levels)
function pack(state) {
  return JSON.stringify(state.levels?.length ? { ...state, map: null } : state);
}
function parse(raw) {
  try { return raw ? JSON.parse(raw) : null; } catch { return undefined; }
}

export async function load() {
  try { navigator.storage?.persist?.(); } catch { /* браузер сам вирішить */ }
  const rec = await get('scene');
  let lsRaw = null, lsT = 0;
  try { lsRaw = localStorage.getItem(KEY); lsT = +localStorage.getItem(KEY_T) || 0; } catch { /* приватний режим */ }
  // Беремо свіжішу з двох копій; стара сцена лише в localStorage — переїде в IndexedDB при першому збереженні
  const useLs = lsRaw && (!rec || lsT > rec.t);
  const raw = useLs ? lsRaw : rec?.data;
  const s = parse(raw);
  if (s === undefined) {
    // Пошкоджене збереження не затираємо: відкладаємо його окремо, а сцену беремо з резервної копії
    await put('scene.broken', { t: Date.now(), data: raw });
    const bak = parse((await get('scene.bak'))?.data);
    return bak || null;
  }
  if (s && !s.map && s.levels?.length) s.map = s.levels[Math.max(0, Math.min(s.levels.length - 1, s.level | 0))].map;
  if (s && raw) cand = { t: useLs ? lsT : rec.t, data: raw }; // перша резервна копія — сцена, з якою відкрили сторінку
  return s;
}

// Резервна копія: при першому збереженні — сцена, якою вона була при відкритті сторінки, далі — стан 5–10 хвилин тому
let lastBak = 0, cand = null;
export async function save(state) {
  const data = pack(state), t = Date.now();
  let lsOk = false;
  try { localStorage.setItem(KEY, data); localStorage.setItem(KEY_T, String(t)); lsOk = true; } catch {
    // Не влізло в localStorage — прибираємо там стару копію, щоб при завантаженні вона не перемогла свіжу з IndexedDB
    try { localStorage.removeItem(KEY); localStorage.removeItem(KEY_T); } catch { /* немає доступу */ }
  }
  const rec = { t, data };
  if (cand === null) cand = (await get('scene')) || false;
  if (t - lastBak > BAK_EVERY) { if (cand) await put('scene.bak', cand); cand = rec; lastBak = t; }
  const ok = await put('scene', rec);
  return !!ok || lsOk;
}

// Резервна копія: дата й сама сцена
export async function backupInfo() {
  const b = await get('scene.bak');
  return b ? { t: b.t, size: b.data.length } : null;
}
export async function loadBackup() {
  const s = parse((await get('scene.bak'))?.data);
  if (s && !s.map && s.levels?.length) s.map = s.levels[Math.max(0, Math.min(s.levels.length - 1, s.level | 0))].map;
  return s || null;
}

export function exportFile(state, name = 'scena.json') {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export async function importFile(file) {
  return JSON.parse(await file.text());
}
