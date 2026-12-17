// 🏠 Дахи будинків: будівлі знаходимо самі (кімнати з підлогою, обнесені стінами, на вуличній карті),
// над кожною — двосхилий дах. Дах ховається, коли всередині стоїть фігурка (видно, що там), а фігурка
// з позначкою «на даху» стоїть на схилі. Окремо — генерація других поверхів і підвалів для всіх будинків.
import * as THREE from 'three';
import { T } from './mapgen.js';

const OUTDOOR = new Set([T.GRASS, T.PATH, T.WATER]);
// Чи це вулична карта (місто, село, ліс із хатинкою) — у підземеллі дахів немає
export function isOutdoor(map) {
  if (map.roofs === true) return true;
  let n = 0;
  for (const c of map.cells) if (OUTDOOR.has(c)) n++;
  return n > map.cells.length * 0.25;
}

// Будівлі: зв'язні області підлоги, з усіх боків обнесені стінами/дверима (не торкаються краю карти й вулиці)
export function findBuildings(map) {
  const { width: W, height: H, cells } = map;
  if (!cells || !isOutdoor(map)) return [];
  const seen = new Uint8Array(W * H), boxes = [];
  for (let s = 0; s < W * H; s++) {
    if (seen[s] || cells[s] !== T.FLOOR) continue;
    const st = [s];
    seen[s] = 1;
    let x0 = W, y0 = H, x1 = -1, y1 = -1, open = false, n = 0;
    while (st.length) {
      const i = st.pop(), x = i % W, y = (i / W) | 0;
      n++;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) { open = true; continue; }
        const j = ny * W + nx, c = cells[j];
        if (c === T.FLOOR) { if (!seen[j]) { seen[j] = 1; st.push(j); } } else if (c !== T.WALL && c !== T.DOOR) open = true;
      }
    }
    if (open || n > W * H * 0.3) continue;
    const box = { x: x0 - 1, y: y0 - 1, w: x1 - x0 + 3, h: y1 - y0 + 3 };
    boxes.push({ ...box, rooms: [box] });
  }
  // Кімнати одного будинку (спільна стіна) — разом
  const touch = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  for (let merged = true; merged;) {
    merged = false;
    for (let i = 0; i < boxes.length && !merged; i++) for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i], b = boxes[j];
      if (!touch(a, b)) continue;
      const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y);
      boxes[i] = { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y, rooms: [...a.rooms, ...b.rooms] };
      boxes.splice(j, 1);
      merged = true;
      break;
    }
  }
  return boxes.filter((b) => b.w >= 3 && b.h >= 3);
}

/* ---------- 3D-дахи ---------- */
// Усі дахи карти — кілька спільних мешів (черепиця, сланець, ґонт, солома, фронтони, оздоба): мало викликів відеокарти.
// Окремий дах ховаємо, вирізаючи його трикутники з індексу (setVisible), — без перебудови геометрії.
const TEX = {};
function canvasTex(key, draw, size = 128) {
  if (TEX[key]) return TEX[key];
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  draw(g, size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  t.userData.shared = true;
  return (TEX[key] = t);
}
// Простий детермінований шум для текстур
const rnd = (a) => { const x = Math.sin(a * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const grey = (v) => { const k = Math.round(Math.max(0, Math.min(1, 0.3 + v * 0.75)) * 255); return `rgb(${k},${k},${k})`; };
// Канва: y=0 — гребінь (верх), y=size — карниз (низ); рядки накладаються зверху вниз
const DRAW = {
  // Глиняна черепиця: рядки півкруглих «лусочок» з тінню під кожною
  tile(g, S) {
    g.fillStyle = grey(0.55); g.fillRect(0, 0, S, S);
    const rows = 4, cols = 5, rh = S / rows, cw = S / cols;
    for (let r = 0; r < rows; r++) for (let c = -1; c <= cols; c++) {
      const x = c * cw + (r % 2) * cw / 2, y = r * rh;
      const v = 0.8 + rnd(r * 17 + c) * 0.2;
      const gr = g.createLinearGradient(x, 0, x + cw, 0);
      gr.addColorStop(0, grey(v * 0.72)); gr.addColorStop(0.45, grey(v)); gr.addColorStop(1, grey(v * 0.68));
      g.fillStyle = gr;
      g.beginPath(); g.moveTo(x + 1, y); g.lineTo(x + cw - 1, y); g.lineTo(x + cw - 1, y + rh * 0.78);
      g.quadraticCurveTo(x + cw / 2, y + rh * 1.12, x + 1, y + rh * 0.78); g.closePath(); g.fill();
    }
  },
  // Сланець: прямокутні плитки вперебіг, різні відтінки, темні шви
  slate(g, S) {
    g.fillStyle = grey(0.35); g.fillRect(0, 0, S, S);
    const rows = 5, rh = S / rows;
    for (let r = 0; r < rows; r++) for (let x = -((r % 2) * 13), k = 0; x < S; k++) {
      const w = 18 + rnd(r * 31 + k) * 14, v = 0.7 + rnd(r * 7 + k * 3) * 0.3;
      const gr = g.createLinearGradient(0, r * rh, 0, r * rh + rh);
      gr.addColorStop(0, grey(v * 0.85)); gr.addColorStop(1, grey(v));
      g.fillStyle = gr; g.fillRect(x + 1, r * rh + 1, w - 2, rh - 1);
      g.fillStyle = grey(0.25); g.fillRect(x, r * rh + rh - 2, w, 2);
      x += w;
    }
  },
  // Дерев'яний ґонт: дощечки зі слідами волокон
  shingle(g, S) {
    g.fillStyle = grey(0.45); g.fillRect(0, 0, S, S);
    const rows = 5, rh = S / rows;
    for (let r = 0; r < rows; r++) for (let x = -((r % 2) * 9), k = 0; x < S; k++) {
      const w = 12 + rnd(r * 13 + k) * 10, v = 0.72 + rnd(r * 5 + k * 11) * 0.28;
      g.fillStyle = grey(v); g.fillRect(x + 1, r * rh, w - 1.5, rh - 1);
      g.strokeStyle = grey(v * 0.82); g.lineWidth = 1;
      for (let l = 0; l < 3; l++) { const lx = x + 3 + rnd(k * 9 + l + r) * (w - 6); g.beginPath(); g.moveTo(lx, r * rh + 2); g.lineTo(lx + 1, r * rh + rh - 3); g.stroke(); }
      g.fillStyle = grey(0.3); g.fillRect(x, r * rh + rh - 2.5, w, 2.5);
      x += w;
    }
  },
  // Солома: густі стеблини, нижні краї пучків темніші
  thatch(g, S) {
    g.fillStyle = grey(0.62); g.fillRect(0, 0, S, S);
    for (let k = 0; k < 900; k++) {
      const x = rnd(k) * S, y = rnd(k + 0.5) * S, l = 10 + rnd(k + 0.25) * 16, v = 0.55 + rnd(k + 0.75) * 0.45;
      g.strokeStyle = grey(v); g.lineWidth = 1 + rnd(k * 3) * 0.8;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd(k * 7) - 0.5) * 3, y + l); g.stroke();
    }
    for (let r = 0; r < 3; r++) { const y = (r + 1) * S / 3 - 3; const gr = g.createLinearGradient(0, y - 6, 0, y + 3); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.28)'); g.fillStyle = gr; g.fillRect(0, y - 6, S, 9); }
  },
  // Фронтон: тинькована стіна з балками фахверку
  gable(g, S) {
    g.fillStyle = '#e9dcc0'; g.fillRect(0, 0, S, S);
    for (let k = 0; k < 300; k++) { g.fillStyle = `rgba(120,100,70,${rnd(k) * 0.08})`; g.fillRect(rnd(k + 1) * S, rnd(k + 2) * S, 3, 3); }
    g.fillStyle = '#5a3c26';
    g.fillRect(0, 0, 12, S); // стояк
    g.fillRect(0, S - 12, S, 12); // поперечка
    g.save(); g.translate(6, S - 6); g.rotate(-Math.PI / 4); g.fillRect(0, -5, S * 1.45, 10); g.restore(); // розкіс
  },
};
const ROOF = {
  tile: { colors: [0xb5523a, 0xa8482f, 0xc4663f, 0x9a3f2c, 0xb86a45], th: 0.1, k: 0.85 },
  slate: { colors: [0x5a6472, 0x4a525e, 0x666d7a, 0x434b57, 0x55606a], th: 0.08, k: 1.0 },
  shingle: { colors: [0x7a5a3c, 0x6b4e33, 0x8a6a48, 0x5e4a38, 0x7f6a52], th: 0.09, k: 0.95 },
  thatch: { colors: [0xc9a55a, 0xb8954e, 0xd1b06a, 0xa88c4e], th: 0.24, k: 1.1 },
};
const STYLE_ROOF = {
  gothic: { slate: 1 }, infernal: { slate: 1 }, elven: { shingle: 2, slate: 1 }, swamp: { thatch: 3, shingle: 1 },
  frozen: { shingle: 1, slate: 1 }, cartoon: { tile: 2, shingle: 1 },
};
const KIND_ROOF = { village: { thatch: 5, shingle: 2 }, town: { shingle: 3, tile: 3, thatch: 1, slate: 1 }, city: { tile: 4, slate: 3, shingle: 1 }, capital: { tile: 4, slate: 4 } };
const STYLE_TINT = { infernal: 0x6a2a24, elven: 0x3f7a6a, cartoon: null, swamp: 0x5e6a40, gothic: 0x3c3f4a };
function pickW(table, h) {
  const e = Object.entries(table), sum = e.reduce((a, [, w]) => a + w, 0);
  let x = h * sum;
  for (const [k, w] of e) if ((x -= w) < 0) return k;
  return e[0][0];
}
const hashXY = (x, y, s) => rnd(x * 12.9898 + y * 78.233 + s * 37.719);

class GB {
  constructor() { this.p = []; this.n = []; this.uv = []; this.c = []; this.idx = []; }
  get count() { return this.idx.length; }
  // Опуклий багатокутник; out — куди «назовні» (нормаль розвертаємо туди)
  poly(pts, uvs, col, out) {
    const a = new THREE.Vector3(...pts[0]), b = new THREE.Vector3(...pts[1]), c = new THREE.Vector3(...pts[pts.length - 1]);
    const n = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a)).normalize();
    const flip = out && n.dot(out) < 0;
    if (flip) n.negate();
    const base = this.p.length / 3;
    pts.forEach((p, i) => {
      this.p.push(p[0], p[1], p[2]); this.n.push(n.x, n.y, n.z); this.uv.push(uvs[i][0], uvs[i][1]);
      const cc = typeof col === 'function' ? col(p) : col;
      this.c.push(cc.r, cc.g, cc.b);
    });
    for (let i = 1; i < pts.length - 1; i++) flip ? this.idx.push(base, base + i + 1, base + i) : this.idx.push(base, base + i, base + i + 1);
  }
  // Брусок (центр, розмір), UV у світових одиницях
  box(cx, cy, cz, sx, sy, sz, col) {
    const x0 = cx - sx / 2, x1 = cx + sx / 2, y0 = cy, y1 = cy + sy, z0 = cz - sz / 2, z1 = cz + sz / 2;
    const F = (pts, out, u, v) => this.poly(pts, [[0, 0], [u, 0], [u, v], [0, v]], col, new THREE.Vector3(...out));
    F([[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], [0, 1, 0], sx, sz);
    F([[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]], [0, 0, -1], sx, sy);
    F([[x1, y0, z1], [x0, y0, z1], [x0, y1, z1], [x1, y1, z1]], [0, 0, 1], sx, sy);
    F([[x0, y0, z1], [x0, y0, z0], [x0, y1, z0], [x0, y1, z1]], [-1, 0, 0], sz, sy);
    F([[x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0]], [1, 0, 0], sz, sy);
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(this.idx), 1));
    g.userData.full = new Uint32Array(this.idx);
    g.computeBoundingSphere();
    return g;
  }
}

// Один дах над прямокутником b (клітинки, разом зі стінами). Пише в будівники B[тип], B.gable, B.trim
function roofOne(B, kind, b, o, opt) {
  const alongX = b.w >= b.h;
  const L = alongX ? b.w : b.h, S = alongX ? b.h : b.w;
  const R = ROOF[kind] || ROOF.tile;
  const th = R.th, over = kind === 'thatch' ? 0.38 : 0.3, gOver = kind === 'thatch' ? 0.3 : 0.22;
  const rise = Math.min(2.4, Math.max(0.7, (S / 2) * R.k * opt.kMul));
  const k = rise / (S / 2), y0 = -over * k;
  // Світові координати з канонічних (a — уздовж гребеня, b — упоперек)
  const P = (a, y, c) => (alongX ? [o.x + a, o.y + y, o.z + c] : [o.x + c, o.y + y, o.z + a]);
  const V = (da, dy, dc) => (alongX ? new THREE.Vector3(da, dy, dc) : new THREE.Vector3(dc, dy, da));
  const base = new THREE.Color(opt.color);
  // Колір: темніше біля карниза, світліше до гребеня; у морозному стилі — сніг зверху
  const shade = (p) => {
    const f = Math.max(0, Math.min(1, (p[1] - o.y - y0) / (rise - y0)));
    const c = base.clone().multiplyScalar(0.86 + 0.26 * f);
    if (opt.snow) c.lerp(SNOW, 0.55 + 0.35 * f);
    return c;
  };
  const trimC = base.clone().multiplyScalar(0.55), dark = new THREE.Color(0x2a1d14), stone = new THREE.Color(opt.stone);
  const T = B[kind], slopeLen = Math.hypot(S / 2 + over, rise - y0);
  const hip = opt.hip;
  if (!hip) {
    // Два схили
    T.poly([P(-gOver, y0, -over), P(L + gOver, y0, -over), P(L + gOver, rise, S / 2), P(-gOver, rise, S / 2)], [[0, 0], [L, 0], [L, slopeLen], [0, slopeLen]], shade, V(0, 1, -1));
    T.poly([P(L + gOver, y0, S + over), P(-gOver, y0, S + over), P(-gOver, rise, S / 2), P(L + gOver, rise, S / 2)], [[0, 0], [L, 0], [L, slopeLen], [0, slopeLen]], shade, V(0, 1, 1));
    // Товщина: карнизи, торці схилів, споді
    for (const [c, s] of [[-over, -1], [S + over, 1]]) {
      B.trim.poly([P(-gOver, y0, c), P(L + gOver, y0, c), P(L + gOver, y0 - th, c), P(-gOver, y0 - th, c)], [[0, 0], [1, 0], [1, 1], [0, 1]], trimC, V(0, 0, s));
      B.trim.poly([P(-gOver, y0 - th, c), P(L + gOver, y0 - th, c), P(L + gOver, rise - th, S / 2), P(-gOver, rise - th, S / 2)], [[0, 0], [1, 0], [1, 1], [0, 1]], trimC, V(0, -1, 0));
    }
    for (const a of [-gOver, L + gOver]) for (const c of [-over, S + over]) {
      B.trim.poly([P(a, y0, c), P(a, rise, S / 2), P(a, rise - th, S / 2), P(a, y0 - th, c)], [[0, 0], [1, 0], [1, 1], [0, 1]], trimC, V(Math.sign(a - L / 2), 0, 0));
    }
    // Фронтони з фахверком
    for (const a of [0.02, L - 0.02]) {
      B.gable.poly([P(a, 0, 0), P(a, 0, S), P(a, rise - th, S / 2)], [[0, 0], [S, 0], [S / 2, rise]], WHITE, V(Math.sign(a - L / 2), 0, 0));
      // Віконце на горищі
      if (rise > 1) {
        const wy = rise * 0.32, ws = Math.min(0.42, S * 0.12);
        B.trim.poly([P(a + Math.sign(a - L / 2) * 0.01, wy, S / 2 - ws / 2), P(a + Math.sign(a - L / 2) * 0.01, wy, S / 2 + ws / 2), P(a + Math.sign(a - L / 2) * 0.01, wy + ws * 1.2, S / 2 + ws / 2), P(a + Math.sign(a - L / 2) * 0.01, wy + ws * 1.2, S / 2 - ws / 2)], [[0, 0], [1, 0], [1, 1], [0, 1]], dark, V(Math.sign(a - L / 2), 0, 0));
      }
    }
  } else {
    // Чотирисхилий (вальмовий) дах: короткий гребінь, на кінцях — трикутні схили
    const rl = Math.max(0, (L - S) / 2), a1 = L / 2 - rl, a2 = L / 2 + rl;
    const endLen = Math.hypot(a1 + over, rise - y0);
    T.poly([P(-over, y0, -over), P(L + over, y0, -over), P(a2, rise, S / 2), P(a1, rise, S / 2)], [[0, 0], [L + 2 * over, 0], [over + a2, slopeLen], [over + a1, slopeLen]], shade, V(0, 1, -1));
    T.poly([P(L + over, y0, S + over), P(-over, y0, S + over), P(a1, rise, S / 2), P(a2, rise, S / 2)], [[0, 0], [L + 2 * over, 0], [over + a1, slopeLen], [over + a2, slopeLen]], shade, V(0, 1, 1));
    T.poly([P(-over, y0, S + over), P(-over, y0, -over), P(a1, rise, S / 2)], [[0, 0], [S + 2 * over, 0], [S / 2 + over, endLen]], shade, V(-1, 1, 0));
    T.poly([P(L + over, y0, -over), P(L + over, y0, S + over), P(a2, rise, S / 2)], [[0, 0], [S + 2 * over, 0], [S / 2 + over, endLen]], shade, V(1, 1, 0));
    const ring = [[-over, -over], [L + over, -over], [L + over, S + over], [-over, S + over]];
    for (let i = 0; i < 4; i++) {
      const [a, c] = ring[i], [a2_, c2] = ring[(i + 1) % 4];
      B.trim.poly([P(a, y0, c), P(a2_, y0, c2), P(a2_, y0 - th, c2), P(a, y0 - th, c)], [[0, 0], [1, 0], [1, 1], [0, 1]], trimC, V(Math.sign(a + a2_ - L), 0, Math.sign(c + c2 - S)));
    }
    B.trim.poly(ring.map(([a, c]) => P(a, y0 - th, c)), [[0, 0], [1, 0], [1, 1], [0, 1]], trimC, V(0, -1, 0));
  }
  // Гребінь
  const ridgeA0 = hip ? L / 2 - Math.max(0, (L - S) / 2) : -gOver, ridgeA1 = hip ? L / 2 + Math.max(0, (L - S) / 2) : L + gOver;
  if (ridgeA1 - ridgeA0 > 0.1) {
    const len = ridgeA1 - ridgeA0, mid = (ridgeA0 + ridgeA1) / 2;
    const [cx, cy, cz] = P(mid, rise - 0.05, S / 2);
    const target = kind === 'thatch' ? T : B.trim;
    const col = kind === 'thatch' ? base.clone().multiplyScalar(0.8) : trimC;
    if (alongX) target.box(cx, cy, cz, len, kind === 'thatch' ? 0.2 : 0.12, kind === 'thatch' ? 0.42 : 0.24, opt.snow ? SNOW : col);
    else target.box(cx, cy, cz, kind === 'thatch' ? 0.42 : 0.24, kind === 'thatch' ? 0.2 : 0.12, len, opt.snow ? SNOW : col);
  }
  // Слухові віконця на довгих крутих дахах
  if (!hip && kind !== 'thatch' && L >= 6 && k > 0.8 && opt.dormers) {
    const n = Math.min(3, Math.floor(L / 4));
    for (let i = 0; i < n; i++) {
      const ac = (L * (i + 1)) / (n + 1), bf = Math.max(0.35, S * 0.16), yb = k * bf, hw = 0.38, top = yb + 0.5;
      // Передня стінка з віконцем
      B.gable.poly([P(ac - hw, yb - 0.1, bf), P(ac + hw, yb - 0.1, bf), P(ac + hw, top, bf), P(ac - hw, top, bf)], [[0, 0], [0.76, 0], [0.76, 0.6], [0, 0.6]], WHITE, V(0, 0, -1));
      B.trim.poly([P(ac - 0.18, yb + 0.06, bf - 0.01), P(ac + 0.18, yb + 0.06, bf - 0.01), P(ac + 0.18, yb + 0.4, bf - 0.01), P(ac - 0.18, yb + 0.4, bf - 0.01)], [[0, 0], [1, 0], [1, 1], [0, 1]], dark, V(0, 0, -1));
      for (const s of [-1, 1]) B.gable.poly([P(ac + s * hw, yb - 0.1, bf), P(ac + s * hw, yb - 0.1, bf + 1.2), P(ac + s * hw, top, bf + 1.2), P(ac + s * hw, top, bf)], [[0, 0], [1.2, 0], [1.2, 0.6], [0, 0.6]], WHITE, V(s, 0, 0));
      // Дашок
      const pk = top + 0.32;
      for (const s of [-1, 1]) T.poly([P(ac + s * (hw + 0.1), top - 0.06, bf - 0.14), P(ac, pk, bf - 0.14), P(ac, pk, bf + 1.2), P(ac + s * (hw + 0.1), top - 0.06, bf + 1.2)], [[0, 0], [0.55, 0], [0.55, 1.3], [0, 1.3]], shade, V(s, 1, 0));
      B.gable.poly([P(ac - hw, top, bf), P(ac + hw, top, bf), P(ac, pk - 0.04, bf)], [[0, 0], [0.76, 0], [0.38, 0.3]], WHITE, V(0, 0, -1));
    }
  }
  // Комин
  if (opt.chimney) {
    const ca = hip ? L / 2 + (opt.chimney > 0.5 ? 1 : -1) * Math.min(L / 2 - 0.6, Math.max(0, (L - S) / 2) + 0.2) : L * (opt.chimney > 0.5 ? 0.78 : 0.22);
    const cb = S / 2 - Math.min(0.7, S * 0.18), ys = k * cb - 0.3, top = rise + 0.55;
    const [cx, , cz] = P(ca, 0, cb);
    B.trim.box(cx, o.y + ys, cz, 0.46, top - ys, 0.46, stone);
    B.trim.box(cx, o.y + top, cz, 0.58, 0.09, 0.58, stone.clone().multiplyScalar(0.7));
    B.trim.box(cx, o.y + top + 0.09, cz, 0.3, 0.02, 0.3, dark);
  }
  return rise;
}
// Пласкі дахи (пустеля): плита й парапет
function roofFlat(B, b, o, opt) {
  const c = new THREE.Color(opt.color), d = c.clone().multiplyScalar(0.85);
  B.trim.box(o.x + b.w / 2, o.y, o.z + b.h / 2, b.w + 0.1, 0.1, b.h + 0.1, c);
  const t = 0.16, hgt = 0.28;
  B.trim.box(o.x + b.w / 2, o.y + 0.1, o.z + t / 2, b.w + 0.1, hgt, t, d);
  B.trim.box(o.x + b.w / 2, o.y + 0.1, o.z + b.h - t / 2, b.w + 0.1, hgt, t, d);
  B.trim.box(o.x + t / 2, o.y + 0.1, o.z + b.h / 2, t, hgt, b.h, d);
  B.trim.box(o.x + b.w - t / 2, o.y + 0.1, o.z + b.h / 2, t, hgt, b.h, d);
  if (opt.chimney > 0.6 && b.w > 3 && b.h > 3) B.trim.box(o.x + b.w * 0.3, o.y + 0.1, o.z + b.h * 0.3, 0.5, 0.4, 0.5, d); // вихід на дах
  return 0.38;
}
const SNOW = new THREE.Color(0xf2f6fa), WHITE = new THREE.Color(0xffffff);

// board — щоб узяти висоти стін і рельєф. Повертає групу з дахами; group.userData.list — будівлі ({ userData: { box }, visible })
export function buildRoofs(map, board) {
  const group = new THREE.Group();
  const { width: W, height: H } = map;
  const boxes = findBuildings(map);
  const wallH = board.wallHeight || 0.8;
  const style = map.style || 'classic', kindMap = map.city?.kind;
  const table = STYLE_ROOF[style] || KIND_ROOF[kindMap] || { shingle: 3, thatch: 2, tile: 1 };
  const B = { tile: new GB(), slate: new GB(), shingle: new GB(), thatch: new GB(), gable: new GB(), trim: new GB() };
  const list = [];
  for (const b of boxes) {
    let top = 0, base = 0;
    for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) {
      const i = y * W + x;
      if (map.cells[i] === T.WALL && !map.win?.[i]) top = Math.max(top, map.heights?.[i] || wallH);
      base = Math.max(base, board.cellElev(x, y));
    }
    if (!top) top = wallH;
    const h1 = hashXY(b.x, b.y, 1), h2 = hashXY(b.x, b.y, 2), h3 = hashXY(b.x, b.y, 3);
    const big = b.w * b.h >= 70;
    let kind = pickW(table, h1);
    if (big && kind === 'thatch') kind = 'shingle';
    const R = ROOF[kind];
    let color = R.colors[Math.floor(h2 * R.colors.length) % R.colors.length];
    if (STYLE_TINT[style]) color = new THREE.Color(color).lerp(new THREE.Color(STYLE_TINT[style]), 0.5).getHex();
    if (style === 'cartoon') color = [0xd9503a, 0x3a7fd9, 0x4fae4a, 0xe0a030, 0xb05ac8][Math.floor(h2 * 5)];
    const opt = {
      color, snow: style === 'frozen', kMul: 0.85 + h3 * 0.3, dormers: h3 > 0.35,
      chimney: hashXY(b.x, b.y, 4) < (kind === 'thatch' ? 0.35 : 0.6) ? hashXY(b.x, b.y, 5) : 0,
      stone: [0x8a7a6a, 0x7a6e66, 0x96826c][Math.floor(h3 * 3) % 3],
    };
    const ranges = Object.fromEntries(Object.entries(B).map(([k, g]) => [k, [g.count, 0]]));
    // Кімнати, що разом заповнюють прямокутник (≥ 82 %), — під одним дахом; інакше кожна кімната — своїм (складний дах)
    const area = b.rooms.reduce((a, r) => a + r.w * r.h, 0);
    const parts = b.rooms.length > 1 && area < b.w * b.h * 0.82 ? b.rooms : [b];
    let rise = 0;
    for (const r of parts) {
      const o = { x: r.x - W / 2, y: base + top, z: r.y - H / 2 };
      const ratio = Math.max(r.w, r.h) / Math.min(r.w, r.h);
      if (style === 'desert') rise = Math.max(rise, roofFlat(B, r, o, opt));
      else rise = Math.max(rise, roofOne(B, kind, r, o, { ...opt, hip: ratio < 1.35 && hashXY(r.x, r.y, 6) < 0.75, chimney: r === parts[0] ? opt.chimney : 0, dormers: opt.dormers }));
    }
    for (const [k, g] of Object.entries(B)) ranges[k][1] = g.count;
    list.push({ userData: { box: { x: b.x, y: b.y, w: b.w, h: b.h, top: base + top, rise } }, visible: true, ranges });
  }
  const mats = {};
  const mat = (key, map) => (mats[key] ||= new THREE.MeshLambertMaterial({ map, vertexColors: true, side: THREE.DoubleSide }));
  const meshes = {};
  for (const [k, g] of Object.entries(B)) {
    if (!g.count) continue;
    const m = new THREE.Mesh(g.geometry(), k === 'trim' ? mat('trim', null) : mat(k, canvasTex(k, DRAW[k])));
    m.castShadow = m.receiveShadow = true;
    m.userData.kind = k;
    group.add(m);
    meshes[k] = m;
  }
  // Показати/сховати окремі дахи (за list[i].visible)
  const apply = () => {
    for (const [k, m] of Object.entries(meshes)) {
      const full = m.geometry.userData.full, idx = m.geometry.index;
      let n = 0;
      for (const e of list) {
        if (!e.visible) continue;
        const [s, t] = e.ranges[k];
        idx.array.set(full.subarray(s, t), n);
        n += t - s;
      }
      m.geometry.setDrawRange(0, n);
      m.visible = n > 0;
      idx.needsUpdate = true;
    }
  };
  group.userData.list = list;
  group.userData.apply = apply;
  return group;
}

// Будівля, над якою клітинка (x, y)
export const roofAt = (group, x, y) => group?.userData.list?.find((m) => { const b = m.userData.box; return x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h; }) || null;

/* ---------- 🏚️ Другі поверхи й підвали для всіх будинків ---------- */
// map — готова «намальована» карта (cells, props). Повертає { upper, cellar, links: [{up:{x,y}, down:{x,y}}] } або null
export function houseLevels(map, rnd = Math.random) {
  const boxes = findBuildings(map);
  if (!boxes.length) return null;
  const { width: W, height: H } = map;
  const blank = (base) => ({
    theme: 'custom', base, style: map.style, width: W, height: H, seed: `${map.seed || 'h'}-${base}`,
    cells: new Array(W * H).fill(T.VOID), props: [], heights: new Array(W * H).fill(0), tone: map.tone ? new Array(W * H).fill(0) : null, win: new Array(W * H).fill(0),
    spawn: { x: W >> 1, y: H >> 1 }, roofs: base === 'tavern',
  });
  const upper = blank('tavern'), cellar = blank('dungeon');
  const busy = new Set();
  for (const p of map.props || []) for (let j = 0; j < (p.h || 1); j++) for (let i = 0; i < (p.w || 1); i++) busy.add((p.y + j) * W + p.x + i);
  const free = (x, y) => map.cells[y * W + x] === T.FLOOR && !busy.has(y * W + x)
    && ![[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => map.cells[(y + dy) * W + x + dx] === T.DOOR);
  const links = [];
  for (const b of boxes) {
    // Дві вільні клітинки біля стіни: сходи нагору й униз
    const cand = [];
    for (let y = b.y + 1; y < b.y + b.h - 1; y++) for (let x = b.x + 1; x < b.x + b.w - 1; x++) {
      if (!free(x, y)) continue;
      const wallsNear = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => map.cells[(y + dy) * W + x + dx] === T.WALL).length;
      if (wallsNear) cand.push({ x, y, k: wallsNear });
    }
    cand.sort((a, c) => c.k - a.k);
    if (cand.length < 2) continue;
    const up = cand[0], down = cand.find((c) => Math.abs(c.x - up.x) + Math.abs(c.y - up.y) >= 2) || cand[1];
    for (const lv of [upper, cellar]) {
      for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) {
        const i = y * W + x, edge = x === b.x || y === b.y || x === b.x + b.w - 1 || y === b.y + b.h - 1;
        if (edge) {
          lv.cells[i] = T.WALL;
          lv.heights[i] = lv === cellar ? 1.2 : Math.max(1.1, map.heights?.[i] || 1.2);
          if (lv.tone) lv.tone[i] = map.tone?.[i] || 0;
          // Вікна нагорі — там, де вони є внизу
          if (lv === upper && map.win?.[i]) { lv.win[i] = 1; lv.heights[i] = 0.45; }
        } else lv.cells[i] = T.FLOOR;
      }
    }
    // Перегородки внизу повторюються нагорі (кімнати над кімнатами)
    for (let y = b.y + 1; y < b.y + b.h - 1; y++) for (let x = b.x + 1; x < b.x + b.w - 1; x++) {
      const c = map.cells[y * W + x];
      if (c === T.WALL || c === T.DOOR) { upper.cells[y * W + x] = c; upper.heights[y * W + x] = c === T.WALL ? 1.2 : 0; }
    }
    upper.props.push({ type: 'stairs', x: up.x, y: up.y, dir: 'down' });
    cellar.props.push({ type: 'stairs', x: down.x, y: down.y, dir: 'up' });
    links.push({ up, down });
    // Обстава: нагорі — спальні, у підвалі — припаси
    const taken = new Set([`${up.x},${up.y}`, `${down.x},${down.y}`]);
    const put = (lv, type, extra = {}) => {
      for (let k = 0; k < 30; k++) {
        const x = b.x + 1 + Math.floor(rnd() * (b.w - 2)), y = b.y + 1 + Math.floor(rnd() * (b.h - 2));
        const w = extra.w || 1, h = extra.h || 1;
        let ok = true;
        for (let j = 0; j < h && ok; j++) for (let i = 0; i < w; i++) {
          const xx = x + i, yy = y + j;
          if (xx >= b.x + b.w - 1 || yy >= b.y + b.h - 1 || lv.cells[yy * W + xx] !== T.FLOOR || taken.has(`${xx},${yy}`)) { ok = false; break; }
          if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => lv.cells[(yy + dy) * W + xx + dx] === T.DOOR)) { ok = false; break; }
        }
        // Меблі — під стіною
        if (!ok || ![[-1, 0], [w, 0], [0, -1], [0, h]].some(([dx, dy]) => lv.cells[(y + dy) * W + x + dx] === T.WALL)) continue;
        for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) taken.add(`${x + i},${y + j}`);
        lv.props.push({ type, x, y, ...extra });
        return;
      }
    };
    const area = (b.w - 2) * (b.h - 2);
    for (let k = 0; k < Math.max(1, Math.floor(area / 14)); k++) put(upper, 'bed', { h: 2 });
    put(upper, 'chest'); put(upper, 'table'); if (area > 20) put(upper, 'shelf');
    for (let k = 0; k < Math.max(2, Math.floor(area / 6)); k++) put(cellar, ['barrel', 'crate', 'sack', 'barrel', 'crate'][Math.floor(rnd() * 5)]);
    if (area > 16) put(cellar, 'shelf');
    put(cellar, 'torch');
  }
  if (!links.length) return null;
  return { upper, cellar, links, count: links.length };
}
