// Мультиплеєр: пряме з'єднання між браузерами (WebRTC) через бібліотеку PeerJS.
// Майстер — "господар" кімнати й головне джерело правди; гравці під'єднуються до нього.
// Безкоштовний публічний сервер PeerJS лише допомагає браузерам знайти одне одного,
// самі дані йдуть напряму.

const PEER_URL = 'https://cdn.jsdelivr.net/npm/peerjs@1.5.5/dist/peerjs.min.js';
const PREFIX = 'kuznya-svitiv-room-';
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
// 6 знаків із 32 — понад мільярд варіантів: код не вгадати перебором
const makeCode = () => `KZ-${Array.from({ length: 6 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join('')}`;
const CODE_RE = /^KZ-[A-Z0-9]{4,8}$/;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// Постійний id цього браузера: за ним майстер упізнає гравця після обриву зв'язку (а не за ім'ям, яке може взяти будь-хто)
export function clientId() {
  const K = 'kuznya-svitiv.net-cid';
  try {
    let id = localStorage.getItem(K);
    if (!id) { id = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join(''); localStorage.setItem(K, id); }
    return id;
  } catch { return `t${Math.random().toString(36).slice(2)}`; }
}

let peerLib = null;
function loadPeer() {
  if (!peerLib) {
    peerLib = new Promise((resolve, reject) => {
      if (window.Peer) return resolve(window.Peer);
      const s = document.createElement('script');
      s.src = PEER_URL;
      s.onload = () => resolve(window.Peer);
      s.onerror = () => { peerLib = null; reject(new Error('Не вдалося завантажити бібліотеку мультиплеєра — перевір інтернет')); };
      document.head.appendChild(s);
    });
  }
  return peerLib;
}

const ERRORS = {
  'peer-unavailable': 'Кімнату не знайдено — перевір код або попроси майстра створити кімнату знову',
  network: 'Немає зв\'язку із сервером з\'єднання — перевір інтернет',
  'server-error': 'Сервер з\'єднання тимчасово недоступний — спробуй за хвилину',
  'browser-incompatible': 'Цей браузер не підтримує мультиплеєр — спробуй Chrome, Edge або Firefox',
};

// Простий хеш рядка — щоб картинки пересилати лише один раз
export function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i += Math.max(1, Math.floor(s.length / 4096))) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return `${(h >>> 0).toString(36)}-${s.length.toString(36)}`;
}

export class Net {
  // handlers: onClientJoin(id, name), onClientLeave(id, name), onClientMessage(id, name, msg),
  //           onHostMessage(msg), onClosed(reason)
  constructor(handlers) {
    this.h = handlers;
    this.role = null; // 'host' | 'client' | null
    this.peer = null;
    this.code = null;
    this.name = '';
    this.clients = new Map(); // peerId -> { conn, name, cid, assets:Set }
    this.hostConn = null;
    this.known = new Map(); // ім'я гравця → його cid: чуже ім'я не перехопиш, поки майстер пам'ятає власника
    this.banned = new Set(); // cid вигнаних
    this.retry = null;
  }

  get players() { return [...this.clients.values()].map((c) => c.name); }

  // prefer — код попередньої кімнати: після перезавантаження сторінки майстра гравці повертаються за тим самим посиланням
  async host(name, prefer = null) {
    const Peer = await loadPeer();
    this.name = name;
    const tries = CODE_RE.test(prefer || '') ? [prefer, prefer, prefer, prefer, prefer] : [];
    for (let attempt = 0; attempt < tries.length + 4; attempt++) {
      const code = tries[attempt] || makeCode();
      try {
        this.peer = await new Promise((resolve, reject) => {
          const p = new Peer(PREFIX + code, { debug: 0 });
          p.on('open', () => resolve(p));
          p.on('error', (e) => { p.destroy(); reject(e); });
        });
        this.code = code;
        break;
      } catch (e) {
        if (e.type !== 'unavailable-id') throw new Error(ERRORS[e.type] || `Помилка з'єднання: ${e.type || e.message}`);
        if (tries[attempt]) await sleep(2500); // сервер ще тримає старе з'єднання — чекаємо, поки відпустить
      }
    }
    if (!this.peer) throw new Error('Не вдалося створити кімнату — спробуй ще раз');
    this.role = 'host';
    try { this.known = new Map(JSON.parse(localStorage.getItem(`kuznya-svitiv.net-known.${this.code}`) || '[]')); } catch { this.known = new Map(); }
    this.peer.on('connection', (conn) => this.#acceptClient(conn));
    this.peer.on('error', (e) => console.warn('peer error', e));
    this.peer.on('disconnected', () => { try { this.peer.reconnect(); } catch { /* ігноруємо */ } });
    return this.code;
  }

  #acceptClient(conn) {
    conn.on('open', () => {
      const cid = String(conn.metadata?.cid || '').slice(0, 40) || `anon-${conn.peer}`;
      if (this.banned.has(cid)) { conn.send({ t: 'kicked' }); setTimeout(() => conn.close(), 300); return; }
      const want = String(conn.metadata?.name || 'Гравець').slice(0, 24);
      // Той самий браузер повернувся після обриву — старе з'єднання закриваємо, ім'я (а з ним і герой) лишається його
      let name = null;
      for (const [id, c] of this.clients) if (c.cid === cid) { name = c.name; this.clients.delete(id); try { c.conn.close(); } catch { /* вже */ } }
      if (!name) {
        name = want;
        const taken = new Set([this.name, ...this.players]);
        const owned = (n) => this.known.has(n) && this.known.get(n) !== cid;
        for (let i = 2; taken.has(name) || owned(name); i++) name = `${want.slice(0, 20)} ${i}`;
      }
      this.known.set(name, cid);
      try { localStorage.setItem(`kuznya-svitiv.net-known.${this.code}`, JSON.stringify([...this.known])); } catch { /* нема сховища */ }
      this.clients.set(conn.peer, { conn, name, cid, assets: new Set() });
      conn.send({ t: 'welcome', name, code: this.code });
      this.h.onClientJoin?.(conn.peer, name);
    });
    conn.on('data', (msg) => {
      const c = this.clients.get(conn.peer);
      if (c && c.conn === conn && msg && typeof msg === 'object') this.h.onClientMessage?.(conn.peer, c.name, msg);
    });
    const gone = () => {
      const c = this.clients.get(conn.peer);
      if (!c || c.conn !== conn) return;
      this.clients.delete(conn.peer);
      this.h.onClientLeave?.(conn.peer, c.name);
    };
    conn.on('close', gone);
    conn.on('error', gone);
  }

  // Вигнати гравця: більше не зможе зайти з цього браузера до кінця гри
  kick(id) {
    const c = this.clients.get(id);
    if (!c) return;
    this.banned.add(c.cid);
    try { c.conn.send({ t: 'kicked' }); } catch { /* вже */ }
    setTimeout(() => { try { c.conn.close(); } catch { /* вже */ } }, 300);
    this.clients.delete(id);
    this.h.onClientLeave?.(id, c.name);
  }
  idByName(name) { for (const [id, c] of this.clients) if (c.name === name) return id; return null; }

  async join(code, name) {
    await loadPeer();
    this.name = name;
    code = code.trim().toUpperCase();
    if (!code.startsWith('KZ-')) code = `KZ-${code.replace(/^KZ/, '')}`;
    await this.#connect(code);
    this.code = code;
    this.role = 'client';
    return code;
  }

  async #peerReady() {
    if (this.peer && !this.peer.destroyed && !this.peer.disconnected) return this.peer;
    try { this.peer?.destroy(); } catch { /* вже */ }
    const Peer = await loadPeer();
    this.peer = await new Promise((resolve, reject) => {
      const p = new Peer({ debug: 0 });
      p.on('open', () => resolve(p));
      p.on('error', (e) => { p.destroy(); reject(new Error(ERRORS[e.type] || `Помилка з'єднання: ${e.type || e.message}`)); });
    });
    return this.peer;
  }

  async #connect(code) {
    const peer = await this.#peerReady();
    await new Promise((resolve, reject) => {
      const conn = peer.connect(PREFIX + code, { reliable: true, metadata: { name: this.name, cid: clientId() } });
      const timer = setTimeout(() => reject(new Error('Майстер не відповідає — перевір код кімнати')), 15000);
      const onErr = (e) => { clearTimeout(timer); reject(new Error(ERRORS[e.type] || `Помилка з'єднання: ${e.type}`)); };
      peer.once('error', onErr);
      conn.on('open', () => { clearTimeout(timer); peer.off('error', onErr); this.hostConn = conn; resolve(); });
      conn.on('data', (msg) => {
        if (conn !== this.hostConn) return;
        if (msg?.t === 'welcome') this.name = msg.name;
        if (msg?.t === 'kicked') { this.kicked = true; return this.#closed('Майстер прибрав тебе з гри'); }
        this.h.onHostMessage?.(msg);
      });
      conn.on('close', () => { if (conn === this.hostConn && this.role === 'client' && !this.kicked) this.#reconnect(); });
    });
  }

  // Зв'язок обірвався (майстер перезавантажив сторінку, мережа моргнула) — пробуємо повернутися ~2 хвилини
  async #reconnect() {
    if (this.retry) return;
    this.retry = true;
    this.hostConn = null;
    this.h.onReconnecting?.();
    const until = Date.now() + 120000;
    while (this.role === 'client' && Date.now() < until) {
      await sleep(3000);
      if (this.role !== 'client') break;
      try { await this.#connect(this.code); this.retry = null; this.h.onReconnected?.(); return; } catch { /* ще раз */ }
    }
    this.retry = null;
    if (this.role === 'client') this.#closed('Майстер завершив гру або зв\'язок обірвався');
  }

  // Гравець → майстер
  send(msg) { if (this.role === 'client' && this.hostConn?.open) this.hostConn.send(msg); }

  // Майстер → усім гравцям (except — id гравця, якому не слати)
  broadcast(msg, except = null) {
    for (const [id, c] of this.clients) if (id !== except && c.conn.open) c.conn.send(msg);
  }
  sendTo(id, msg) { const c = this.clients.get(id); if (c?.conn.open) c.conn.send(msg); }
  clientAssets(id) { return this.clients.get(id)?.assets; }

  #closed(reason) {
    const was = this.role;
    this.leave();
    if (was) this.h.onClosed?.(reason);
  }

  leave() {
    this.role = null;
    this.kicked = false;
    try { this.peer?.destroy(); } catch { /* вже закрито */ }
    this.peer = null;
    this.hostConn = null;
    this.clients.clear();
    this.code = null;
  }
}
