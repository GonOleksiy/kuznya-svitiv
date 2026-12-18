// Офлайн-режим «Кузні Світів»: після першого відкриття сторінка, скрипти, стилі й картинки беруться з кешу,
// тож стіл працює в залі без інтернету. Сторінка — спершу з мережі (щоб оновлення приходили одразу), решта — з кешу.
// Номер версії вписує publish.ps1: новий sw.js → браузер ставить його заново, а старі кеші прибираються
const CACHE = 'kuznya-202612181641';

// Під час встановлення кладемо в кеш сторінку й усі модулі з import map поточної версії
self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    try {
      const res = await fetch('./', { cache: 'no-cache' });
      const html = await res.clone().text();
      await c.put('./', res);
      const urls = new Set(['./manifest.webmanifest', './assets/app/icon-192.png', './assets/app/icon-512.png']);
      for (const m of html.matchAll(/["'](\.\/(?:js|css)\/[^"']+\?v=\d+|css\/[^"']+\?v=\d+)["']/g)) urls.add(m[1]);
      for (const m of html.matchAll(/["'](https:\/\/cdn\.jsdelivr\.net\/npm\/three@[^"']+\.js)["']/g)) urls.add(m[1]);
      await Promise.allSettled([...urls].map((u) => c.add(u)));
    } catch { /* без мережі — закешуємо пізніше */ }
    self.skipWaiting();
  })());
});

// Прибираємо кеші попередніх версій (разом зі старими моделями й картинками) і файли зі старим ?v= у поточному
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('kuznya-') && k !== CACHE) await caches.delete(k);
    const c = await caches.open(CACHE);
    const page = await c.match('./');
    const v = page ? ((await page.text()).match(/\?v=(\d+)/) || [])[1] : null;
    if (v) {
      for (const req of await c.keys()) {
        const m = req.url.match(/\?v=(\d+)/);
        if (m && m[1] !== v) await c.delete(req);
      }
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.protocol !== 'https:' && url.hostname !== 'localhost' && url.hostname !== '127.0.0.1') return;
  // ШІ, мультиплеєр і генерація картинок — лише наживо
  if (url.origin !== location.origin && !/cdn\.jsdelivr\.net|fonts\.(googleapis|gstatic)\.com/.test(url.hostname)) return;

  // Сторінка: спершу мережа, без неї — збережена копія
  if (req.mode === 'navigate') {
    e.respondWith((async () => {
      const c = await caches.open(CACHE);
      try {
        const res = await fetch(req);
        if (res.ok) c.put('./', res.clone());
        return res;
      } catch {
        return (await c.match('./')) || Response.error();
      }
    })());
    return;
  }

  // Решта: з кешу, а якщо нема — з мережі й одразу в кеш
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    const hit = await c.match(req);
    if (hit) return hit;
    try {
      const res = await fetch(req);
      if (res.ok || res.type === 'opaque') c.put(req, res.clone());
      return res;
    } catch {
      return Response.error();
    }
  })());
});
