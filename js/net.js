// Мультиплеєр: пряме з'єднання між браузерами (WebRTC) через бібліотеку PeerJS.
// Майстер — "господар" кімнати й головне джерело правди; гравці під'єднуються до нього.
// Безкоштовний публічний сервер PeerJS лише допомагає браузерам знайти одне одного,
// самі дані йдуть напряму.

const PEER_URL = 'https://cdn.jsdelivr.net/npm/peerjs@1.5.5/dist/peerjs.min.js';
const PREFIX = 'kuznya-svitiv-room-';
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const makeCode = () => `KZ-${Array.from({ length: 4 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join('')}`;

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
    this.clients = new Map(); // peerId -> { conn, name, assets:Set }
    this.hostConn = null;
  }

  get players() { return [...this.clients.values()].map((c) => c.name); }

  async host(name) {
    const Peer = await loadPeer();
    this.name = name;
    for (let attempt = 0; attempt < 4; attempt++) {
      const code = makeCode();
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
      }
    }
    if (!this.peer) throw new Error('Не вдалося створити кімнату — спробуй ще раз');
    this.role = 'host';
    this.peer.on('connection', (conn) => this.#acceptClient(conn));
    this.peer.on('error', (e) => console.warn('peer error', e));
    this.peer.on('disconnected', () => { try { this.peer.reconnect(); } catch { /* ігноруємо */ } });
    return this.code;
  }

  #acceptClient(conn) {
    conn.on('open', () => {
      let name = String(conn.metadata?.name || 'Гравець').slice(0, 24);
      // Однакові імена розрізняємо номером
      const taken = new Set([this.name, ...this.players]);
      for (let i = 2; taken.has(name); i++) name = `${String(conn.metadata?.name || 'Гравець').slice(0, 20)} ${i}`;
      this.clients.set(conn.peer, { conn, name, assets: new Set() });
      conn.send({ t: 'welcome', name, code: this.code });
      this.h.onClientJoin?.(conn.peer, name);
    });
    conn.on('data', (msg) => {
      const c = this.clients.get(conn.peer);
      if (c && msg && typeof msg === 'object') this.h.onClientMessage?.(conn.peer, c.name, msg);
    });
    const gone = () => {
      const c = this.clients.get(conn.peer);
      if (!c) return;
      this.clients.delete(conn.peer);
      this.h.onClientLeave?.(conn.peer, c.name);
    };
    conn.on('close', gone);
    conn.on('error', gone);
  }

  async join(code, name) {
    const Peer = await loadPeer();
    this.name = name;
    code = code.trim().toUpperCase();
    if (!code.startsWith('KZ-')) code = `KZ-${code.replace(/^KZ/, '')}`;
    this.peer = await new Promise((resolve, reject) => {
      const p = new Peer({ debug: 0 });
      p.on('open', () => resolve(p));
      p.on('error', (e) => { p.destroy(); reject(new Error(ERRORS[e.type] || `Помилка з'єднання: ${e.type || e.message}`)); });
    });
    await new Promise((resolve, reject) => {
      const conn = this.peer.connect(PREFIX + code, { reliable: true, metadata: { name } });
      const timer = setTimeout(() => reject(new Error('Майстер не відповідає — перевір код кімнати')), 15000);
      this.peer.on('error', (e) => { clearTimeout(timer); reject(new Error(ERRORS[e.type] || `Помилка з'єднання: ${e.type}`)); });
      conn.on('open', () => { clearTimeout(timer); this.hostConn = conn; resolve(); });
      conn.on('data', (msg) => {
        if (msg?.t === 'welcome') this.name = msg.name;
        this.h.onHostMessage?.(msg);
      });
      conn.on('close', () => { if (this.role) this.#closed('Майстер завершив гру або зв\'язок обірвався'); });
    });
    this.code = code;
    this.role = 'client';
    return code;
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
    try { this.peer?.destroy(); } catch { /* вже закрито */ }
    this.peer = null;
    this.hostConn = null;
    this.clients.clear();
    this.code = null;
  }
}
