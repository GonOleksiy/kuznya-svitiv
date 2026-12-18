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
// Розкласти набір клітинок (Set індексів y*W+x) на кілька прямокутників (Г-, Т-подібні будинки): щоразу найбільший
// прямокутник, потім кожен трохи розширюємо, щоб дахи сходилися на спільній стіні
export function splitRects(cells, W) {
  const rem = new Set(cells), out = [];
  const xs = [...cells].map((i) => i % W), ys = [...cells].map((i) => (i / W) | 0);
  const X0 = Math.min(...xs), Y0 = Math.min(...ys), X1 = Math.max(...xs), Y1 = Math.max(...ys);
  while (rem.size >= 6 && out.length < 4) {
    // Найбільший прямокутник у rem (гістограмами по рядках)
    let best = null;
    const hgt = new Array(X1 - X0 + 1).fill(0);
    for (let y = Y0; y <= Y1; y++) {
      for (let x = X0; x <= X1; x++) hgt[x - X0] = rem.has(y * W + x) ? hgt[x - X0] + 1 : 0;
      for (let a = 0; a < hgt.length; a++) {
        let mh = Infinity;
        for (let b2 = a; b2 < hgt.length && hgt[b2]; b2++) {
          mh = Math.min(mh, hgt[b2]);
          const ar = mh * (b2 - a + 1);
          if (!best || ar > best.ar) best = { ar, x: X0 + a, y: y - mh + 1, w: b2 - a + 1, h: mh };
        }
      }
    }
    if (!best || best.w < 3 || best.h < 3) break;
    for (let y = best.y; y < best.y + best.h; y++) for (let x = best.x; x < best.x + best.w; x++) rem.delete(y * W + x);
    out.push({ x: best.x, y: best.y, w: best.w, h: best.h });
  }
  // Крила заходять на спільну стіну з уже наявною частиною
  for (const R of out.slice(1)) {
    const all = (x0, y0, x1, y1) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (!cells.has(y * W + x)) return false; return true; };
    if (all(R.x - 1, R.y, R.x - 1, R.y + R.h - 1)) { R.x--; R.w++; }
    if (all(R.x + R.w, R.y, R.x + R.w, R.y + R.h - 1)) R.w++;
    if (all(R.x, R.y - 1, R.x + R.w - 1, R.y - 1)) { R.y--; R.h++; }
    if (all(R.x, R.y + R.h, R.x + R.w - 1, R.y + R.h)) R.h++;
  }
  return out;
}
export function findBuildings(map) {
  const { width: W, height: H, cells } = map;
  if (!cells || !isOutdoor(map)) return [];
  const seen = new Uint8Array(W * H), boxes = [];
  // Підлога башточок, прибудованих до кута будинку, — не частина прямокутного даху (у них свій конус)
  for (const o of map.round || []) if (o.attach) for (let y = Math.floor(o.y - o.r - 1); y <= Math.ceil(o.y + o.r); y++) for (let x = Math.floor(o.x - o.r - 1); x <= Math.ceil(o.x + o.r); x++) {
    if (x < 0 || y < 0 || x >= W || y >= H || Math.hypot(x + 0.5 - o.x, y + 0.5 - o.y) > o.r) continue;
    const [ax, ay, bx, by] = o.attach;
    if (x <= ax || y <= ay || x >= bx - 1 || y >= by - 1) seen[y * W + x] = 2;
  }
  for (let s = 0; s < W * H; s++) {
    if (seen[s] || cells[s] !== T.FLOOR) continue;
    const st = [s];
    seen[s] = 1;
    let x0 = W, y0 = H, x1 = -1, y1 = -1, open = false, n = 0;
    const region = new Set();
    while (st.length) {
      const i = st.pop(), x = i % W, y = (i / W) | 0;
      n++;
      // Клітинка разом зі стінами довкола
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx, ny = y + dy;
        if (nx >= 0 && ny >= 0 && nx < W && ny < H && seen[ny * W + nx] !== 2) { const c = cells[ny * W + nx]; if (c === T.FLOOR || c === T.WALL || c === T.DOOR) region.add(ny * W + nx); }
      }
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) { open = true; continue; }
        const j = ny * W + nx, c = cells[j];
        if (seen[j] === 2) continue;
        if (c === T.FLOOR) { if (!seen[j]) { seen[j] = 1; st.push(j); } } else if (c !== T.WALL && c !== T.DOOR) open = true;
      }
    }
    if (open || n > W * H * 0.3) continue;
    const box = { x: x0 - 1, y: y0 - 1, w: x1 - x0 + 3, h: y1 - y0 + 3 };
    // Не прямокутна кімната (Г-подібний будинок) — кілька прямокутників
    const rooms = region.size < box.w * box.h * 0.9 ? splitRects(region, W) : [box];
    boxes.push({ ...box, rooms: rooms.length ? rooms : [box], cells: region });
  }
  // Кімнати одного будинку (спільна стіна) — разом
  const touch = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  for (let merged = true; merged;) {
    merged = false;
    for (let i = 0; i < boxes.length && !merged; i++) for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i], b = boxes[j];
      if (!touch(a, b)) continue;
      const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y);
      boxes[i] = { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y, rooms: [...a.rooms, ...b.rooms], cells: new Set([...(a.cells || []), ...(b.cells || [])]) };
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
  // Мідь із патиною: листи зі стоячими фальцами, плями окису
  copper(g, S) {
    g.fillStyle = grey(0.62); g.fillRect(0, 0, S, S);
    for (let k = 0; k < 260; k++) { const v = 0.5 + rnd(k * 3) * 0.5; g.fillStyle = grey(v); g.globalAlpha = 0.25; g.fillRect(rnd(k) * S, rnd(k + 9) * S, 4 + rnd(k + 2) * 10, 3 + rnd(k + 5) * 8); }
    g.globalAlpha = 1;
    for (let c = 0; c < 4; c++) { const x = (c * S) / 4; g.fillStyle = grey(0.95); g.fillRect(x, 0, 2, S); g.fillStyle = grey(0.32); g.fillRect(x + 2, 0, 2, S); }
    for (let r = 1; r < 3; r++) { g.fillStyle = grey(0.42); g.fillRect(0, (r * S) / 3, S, 1.5); }
  },
  // Дерен: трава на даху, стебельця й темніші купини
  turf(g, S) {
    g.fillStyle = grey(0.5); g.fillRect(0, 0, S, S);
    for (let k = 0; k < 40; k++) { g.fillStyle = grey(0.32 + rnd(k * 7) * 0.2); g.globalAlpha = 0.35; g.beginPath(); g.ellipse(rnd(k) * S, rnd(k + 3) * S, 6 + rnd(k + 1) * 10, 4 + rnd(k + 2) * 6, 0, 0, 7); g.fill(); }
    g.globalAlpha = 1;
    for (let k = 0; k < 1100; k++) {
      const x = rnd(k + 0.1) * S, y = rnd(k + 0.6) * S, l = 3 + rnd(k + 0.3) * 6;
      g.strokeStyle = grey(0.5 + rnd(k + 0.9) * 0.5); g.lineWidth = 1;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd(k * 5) - 0.5) * 3, y - l); g.stroke();
    }
  },
  // Жолобчаста (південна) черепиця: ряди напівциліндрів зверху вниз
  clay(g, S) {
    g.fillStyle = grey(0.4); g.fillRect(0, 0, S, S);
    const cols = 6, cw = S / cols, rows = 4, rh = S / rows;
    for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) {
      const x = c * cw, y = r * rh, v = 0.78 + rnd(c * 13 + r) * 0.22;
      const gr = g.createLinearGradient(x, 0, x + cw, 0);
      gr.addColorStop(0, grey(v * 0.55)); gr.addColorStop(0.5, grey(v)); gr.addColorStop(1, grey(v * 0.55));
      g.fillStyle = gr; g.fillRect(x + 1, y, cw - 2, rh - 1);
      g.fillStyle = grey(0.3); g.fillRect(x + 1, y + rh - 3, cw - 2, 2);
    }
  },
  // Фронтон із того ж каменю / цегли, що й стіни (колір — вершинами, тон стін будинку)
  gstone(g, S) {
    g.fillStyle = '#8a8a8a'; g.fillRect(0, 0, S, S);
    const rows = 4, rh = S / rows, bw = S / 2;
    for (let r = 0; r < rows; r++) for (let k = -1; k < 3; k++) {
      const x = k * bw + (r % 2 ? bw / 2 : 0), v = 0.88 + rnd(r * 7 + k + 9) * 0.12;
      g.fillStyle = `rgb(${242 * v | 0},${242 * v | 0},${242 * v | 0})`;
      g.fillRect(x + 3, r * rh + 3, bw - 6, rh - 6);
    }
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
  copper: { colors: [0x5f9e8a, 0x6aa894, 0x548f7c, 0x77b09a], th: 0.07, k: 0.9 },
  turf: { colors: [0x6a8f45, 0x5f8240, 0x7a9a50, 0x587a3c], th: 0.3, k: 0.7 },
  clay: { colors: [0xc8743f, 0xb9653a, 0xd4884f, 0xa95a34], th: 0.1, k: 0.6 },
};
const STYLE_ROOF = {
  gothic: { slate: 3, copper: 1 }, infernal: { slate: 1 }, elven: { shingle: 2, slate: 1, turf: 2, copper: 1 }, swamp: { thatch: 3, shingle: 1, turf: 2 },
  frozen: { shingle: 2, slate: 2, turf: 1 }, cartoon: { tile: 2, shingle: 1, clay: 1 },
};
const KIND_ROOF = { village: { thatch: 5, shingle: 2, turf: 1 }, town: { shingle: 3, tile: 3, thatch: 1, slate: 1, clay: 1 }, city: { tile: 4, slate: 3, shingle: 1, clay: 1 }, capital: { tile: 4, slate: 4, clay: 1 } };
const STYLE_TINT = { infernal: 0x6a2a24, elven: 0x3f7a6a, cartoon: null, swamp: 0x5e6a40, gothic: 0x3c3f4a };
function pickW(table, h) {
  const e = Object.entries(table), sum = e.reduce((a, [, w]) => a + w, 0);
  let x = h * sum;
  for (const [k, w] of e) if ((x -= w) < 0) return k;
  return e[0][0];
}
const hashXY = (x, y, s) => rnd(x * 12.9898 + y * 78.233 + s * 37.719);

// Старість: бруд, потьоки й мох поверх текстури — шум за світовими координатами, тож кожен дах і стіна різні.
// mode: 'roof' — плями, мох на схилах, потьоки; 'wall' — темніше й мох унизу, патьоки від дощу. moss — 0..1
const GRIME_GLSL = `
varying vec3 vGW; varying vec3 vGN; varying float vGY;
float gh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float gnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(gh(i), gh(i + vec2(1.0, 0.0)), f.x), mix(gh(i + vec2(0.0, 1.0)), gh(i + vec2(1.0, 1.0)), f.x), f.y); }
float gfbm(vec2 p){ return gnoise(p) * 0.55 + gnoise(p * 2.03 + 7.1) * 0.3 + gnoise(p * 4.1 + 3.3) * 0.15; }
`;
export function addGrime(mat, mode = 'roof', moss = 1) {
  const prev = mat.onBeforeCompile, prevKey = mat.customProgramCacheKey?.bind(mat);
  mat.onBeforeCompile = (sh, r) => {
    prev?.(sh, r);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGW; varying vec3 vGN; varying float vGY;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
  vec4 gW = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
  gW = instanceMatrix * gW;
#endif
  gW = modelMatrix * gW;
  vGW = gW.xyz; vGY = position.y;
#ifdef USE_INSTANCING
  vGY = (instanceMatrix * vec4(transformed, 1.0)).y - instanceMatrix[3].y;   // висота від низу стіни
#endif
  vGN = normalize((modelMatrix * vec4(objectNormal, 0.0)).xyz);`);
    const roof = `
  float gn = gfbm(vGW.xz * 0.8 + vGW.y * 0.4);
  float gn2 = gfbm(vGW.xz * 2.7 + vec2(vGW.y * 1.7, 17.0));
  diffuseColor.rgb *= mix(0.68, 1.08, gn);                                   // нерівний колір, вигоріле й брудне
  float streak = gnoise(vec2((vGW.x + vGW.z) * 11.0, vGW.y * 0.8));
  diffuseColor.rgb *= 0.88 + 0.16 * streak;                                   // потьоки вздовж схилу
  float moss = smoothstep(0.5, 0.78, gn2 * 0.75 + gn * 0.4) * ${moss.toFixed(2)} * clamp(vGN.y * 1.5, 0.0, 1.0);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.25, 0.33, 0.13) * (0.7 + 0.6 * gn2), moss * 0.8);
  float lich = smoothstep(0.82, 0.9, gnoise(vGW.xz * 9.0 + 5.0)) * ${moss.toFixed(2)};
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.64, 0.42), lich * 0.5); // лишайник плямками`;
    const wall = `
  float gn = gfbm(vGW.xz * 1.1 + vGW.y * 0.6);
  float gn2 = gfbm(vGW.xz * 3.3 + vGW.y * 2.1 + 11.0);
  float low = 1.0 - smoothstep(0.0, 0.5 + 0.25 * gn, vGY);                   // нижня частина стіни
  diffuseColor.rgb *= mix(0.8, 1.05, gn) * (1.0 - 0.3 * low * (0.5 + 0.5 * gn));  // бруд біля землі
  float rain = smoothstep(0.62, 0.92, gnoise(vec2((vGW.x + vGW.z) * 6.0, 4.0))) * clamp(vGY * 0.6, 0.0, 1.0);
  diffuseColor.rgb *= 1.0 - 0.18 * rain;                                      // потьоки від даху
  float moss = low * smoothstep(0.5, 0.72, gn2) * ${moss.toFixed(2)};
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.24, 0.32, 0.13) * (0.75 + 0.5 * gn), moss * 0.75);`;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + GRIME_GLSL)
      .replace('#include <map_fragment>', '#include <map_fragment>' + (mode === 'wall' ? wall : roof));
  };
  mat.customProgramCacheKey = () => `${prevKey ? prevKey() : ''}|grime-${mode}-${moss.toFixed(2)}`;
  return mat;
}

export class GB {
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
  // Форма: gable (двосхилий), gambrel (ламаний), saltbox (несиметричний), shed (односхилий), hip (вальмовий)
  const shape = opt.hip ? 'hip' : opt.shape || 'gable';
  let rise = Math.min(2.4, Math.max(0.7, (S / 2) * R.k * opt.kMul));
  if (shape === 'gambrel') rise = Math.min(2.7, Math.max(0.9, (S / 2) * 1.1 * opt.kMul));
  if (shape === 'shed') rise = Math.min(1.6, Math.max(0.5, S * 0.3 * opt.kMul));
  const k = rise / (S / 2), y0 = -over * k;
  let yLo = y0;
  // Світові координати з канонічних (a — уздовж гребеня, b — упоперек)
  const P = (a, y, c) => (alongX ? [o.x + a, o.y + y, o.z + c] : [o.x + c, o.y + y, o.z + a]);
  const V = (da, dy, dc) => (alongX ? new THREE.Vector3(da, dy, dc) : new THREE.Vector3(dc, dy, da));
  const base = new THREE.Color(opt.color);
  // Колір: темніше біля карниза, світліше до гребеня; у морозному стилі — сніг зверху
  const shade = (p) => {
    const f = Math.max(0, Math.min(1, (p[1] - o.y - yLo) / (rise - yLo)));
    const c = base.clone().multiplyScalar(0.86 + 0.26 * f);
    if (opt.snow) c.lerp(SNOW, 0.55 + 0.35 * f);
    return c;
  };
  const trimC = base.clone().multiplyScalar(0.55), dark = new THREE.Color(0x2a1d14), stone = new THREE.Color(opt.stone);
  const T = B[kind], slopeLen = Math.hypot(S / 2 + over, rise - y0);
  const hip = opt.hip;
  // Профіль даху впоперек гребеня: точки [c, y] від одного карниза до другого
  let prof = null, apexC = S / 2;
  if (!hip) {
    if (shape === 'gambrel') { const bc = S * 0.22, by = rise * 0.7, k1 = by / bc; prof = [[-over, -over * k1], [bc, by], [S / 2, rise], [S - bc, by], [S + over, -over * k1]]; }
    else if (shape === 'saltbox') { const ac = S * 0.36, k1 = rise / ac, k2 = rise / (S - ac); prof = [[-over, -over * k1], [ac, rise], [S + over, -over * k2]]; apexC = ac; }
    else if (shape === 'shed') { const kk = rise / S; prof = [[-over, rise + over * kk], [S + over, -over * kk]]; apexC = 0; }
    else prof = [[-over, y0], [S / 2, rise], [S + over, y0]];
    yLo = Math.min(...prof.map((q) => q[1]));
  }
  const yAt = (c) => {
    if (!prof) return k * Math.min(c, S - c);
    for (let i = 0; i < prof.length - 1; i++) {
      const [c0, a0] = prof[i], [c1, a1] = prof[i + 1];
      if (c >= c0 && c <= c1) return a0 + ((a1 - a0) * (c - c0)) / (c1 - c0 || 1);
    }
    return 0;
  };
  if (!hip) {
    // Відстань уздовж схилу від найближчого карниза — для текстури (рядки черепиці йдуть від карниза)
    const ai = prof.reduce((m, q, i) => (q[1] > prof[m][1] ? i : m), 0);
    const d = [0];
    for (let i = 1; i < prof.length; i++) d.push(d[i - 1] + Math.hypot(prof[i][0] - prof[i - 1][0], prof[i][1] - prof[i - 1][1]));
    const D = d[d.length - 1], v = d.map((x, i) => (i <= ai && ai > 0 ? x : D - x));
    for (let i = 0; i < prof.length - 1; i++) {
      const [c0, a0] = prof[i], [c1, a1] = prof[i + 1], out = V(0, c1 - c0, -(a1 - a0));
      // Схил ділимо на смужки й злегка прогинаємо посередині (старі крокви) + дрібна нерівність черепиці
      const span = L + 2 * gOver, na = Math.max(1, Math.round(span)), nt = 2, sag = opt.sag ?? 0.05;
      const pt = (ia, it) => {
        const u = ia / na, t = it / nt, a = -gOver + span * u;
        const y = a0 + (a1 - a0) * t - sag * Math.sin(Math.PI * u) * Math.sin(Math.PI * t);
        const q = P(a, y, c0 + (c1 - c0) * t);
        if (ia > 0 && ia < na && it > 0 && it < nt) q[1] += (rnd(q[0] * 3.1 + q[2] * 7.7) - 0.5) * 0.05;
        return q;
      };
      for (let ia = 0; ia < na; ia++) for (let it = 0; it < nt; it++) {
        const va = v[i] + ((v[i + 1] - v[i]) * it) / nt, vb = v[i] + ((v[i + 1] - v[i]) * (it + 1)) / nt, ua = (span * ia) / na, ub = (span * (ia + 1)) / na;
        T.poly([pt(ia, it), pt(ia + 1, it), pt(ia + 1, it + 1), pt(ia, it + 1)], [[ua, va], [ub, va], [ub, vb], [ua, vb]], shade, out);
      }
      // Споді, торці схилів
      B.trim.poly([P(-gOver, a0 - th, c0), P(L + gOver, a0 - th, c0), P(L + gOver, a1 - th, c1), P(-gOver, a1 - th, c1)], [[0, 0], [1, 0], [1, 1], [0, 1]], trimC, V(0, -1, 0));
      for (const a of [-gOver, L + gOver]) B.trim.poly([P(a, a0, c0), P(a, a1, c1), P(a, a1 - th, c1), P(a, a0 - th, c0)], [[0, 0], [1, 0], [1, 1], [0, 1]], trimC, V(Math.sign(a - L / 2), 0, 0));
    }
    // Карнизи
    for (const [i, s2] of [[0, -1], [prof.length - 1, 1]]) {
      const [c, y] = prof[i];
      B.trim.poly([P(-gOver, y, c), P(L + gOver, y, c), P(L + gOver, y - th, c), P(-gOver, y - th, c)], [[0, 0], [1, 0], [1, 1], [0, 1]], trimC, V(0, 0, s2));
    }
    // Фронтони з фахверком (багатокутник під профілем) і висока стіна під односхилим дахом
    const gp = [[0, 0], [S, 0]];
    if (yAt(S) - th > 0.03) gp.push([S, yAt(S) - th]);
    for (let i = prof.length - 1; i >= 0; i--) { const [c, y] = prof[i]; if (c > 0.001 && c < S - 0.001 && y - th > 0.03) gp.push([c, y - th]); }
    if (yAt(0) - th > 0.03) gp.push([0, yAt(0) - th]);
    for (const a of [0.02, L - 0.02]) {
      B[opt.gk || 'gable'].poly(gp.map(([c, y]) => P(a, y, c)), gp.map(([c, y]) => [c, y]), opt.gc || WHITE, V(Math.sign(a - L / 2), 0, 0));
      // Віконце на горищі
      if (rise > 1 && shape !== 'shed') {
        const wy = rise * 0.32, ws = Math.min(0.42, S * 0.12), ax = a + Math.sign(a - L / 2) * 0.01;
        B.trim.poly([P(ax, wy, apexC - ws / 2), P(ax, wy, apexC + ws / 2), P(ax, wy + ws * 1.2, apexC + ws / 2), P(ax, wy + ws * 1.2, apexC - ws / 2)], [[0, 0], [1, 0], [1, 1], [0, 1]], dark, V(Math.sign(a - L / 2), 0, 0));
      }
    }
    for (const c of [0.02, S - 0.02]) {
      const yy = yAt(c < S / 2 ? 0 : S) - th;
      if (yy > 0.1) B[opt.gk || 'gable'].poly([P(0, 0, c), P(L, 0, c), P(L, yy, c), P(0, yy, c)], [[0, 0], [L, 0], [L, yy], [0, yy]], opt.gc || WHITE, V(0, 0, c < S / 2 ? -1 : 1));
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
  if (ridgeA1 - ridgeA0 > 0.1 && shape !== 'shed') {
    const len = ridgeA1 - ridgeA0, mid = (ridgeA0 + ridgeA1) / 2;
    const [cx, cy, cz] = P(mid, rise - 0.05, apexC);
    const target = kind === 'thatch' ? T : B.trim;
    const col = kind === 'thatch' ? base.clone().multiplyScalar(0.8) : trimC;
    if (alongX) target.box(cx, cy, cz, len, kind === 'thatch' ? 0.2 : 0.12, kind === 'thatch' ? 0.42 : 0.24, opt.snow ? SNOW : col);
    else target.box(cx, cy, cz, kind === 'thatch' ? 0.42 : 0.24, kind === 'thatch' ? 0.2 : 0.12, len, opt.snow ? SNOW : col);
  }
  // Слухові віконця на довгих крутих дахах
  if (shape === 'gable' && kind !== 'thatch' && kind !== 'turf' && L >= 6 && k > 0.8 && opt.dormers) {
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
    const cb = S / 2 - Math.min(0.7, S * 0.18), ys = yAt(cb) - 0.3, top = Math.max(rise, yAt(cb) + 0.3) + 0.55;
    const [cx, , cz] = P(ca, 0, cb);
    B.trim.box(cx, o.y + ys, cz, 0.46, top - ys, 0.46, stone);
    B.trim.box(cx, o.y + top, cz, 0.58, 0.09, 0.58, stone.clone().multiplyScalar(0.7));
    B.trim.box(cx, o.y + top + 0.09, cz, 0.3, 0.02, 0.3, dark);
  }
  return rise;
}
// Що гріє й димить: над цим ставимо комин
const HEAT = new Set(['fireplace', 'stove', 'forge', 'oven', 'furnace']);
// Комин від (x, y0, z) до y1 — різний: цегляний зі стовщенням, кам'яний із плитою-дашком, тинькований із глиняними
// димарями-горщиками, з бляшаним ковпаком. Повертає точку, звідки йде дим
function chimney(T, x, z, y0, y1, h, stoneC) {
  const kind = Math.floor(h * 4) % 4, hh = y1 - y0;
  const brick = new THREE.Color([0x8e4a36, 0x7f4232, 0x9a5a3e][Math.floor(h * 30) % 3]), stone = new THREE.Color(stoneC || 0x8a7a6a);
  const plaster = new THREE.Color(0xd8cdb8), dark = new THREE.Color(0x1e1a18), clay = new THREE.Color(0xb0643a), iron = new THREE.Color(0x3a3a3e);
  const w = 0.42 + (h * 7 % 1) * 0.14;
  if (kind === 0) { // цегла: широкий низ, вужчий верх, поясок
    T.box(x, y0, z, w + 0.1, hh * 0.55, w + 0.1, brick);
    T.box(x, y0 + hh * 0.55, z, w, hh * 0.45, w, brick.clone().multiplyScalar(1.05));
    T.box(x, y1 - 0.12, z, w + 0.1, 0.07, w + 0.1, brick.clone().multiplyScalar(0.75));
    T.box(x, y1, z, w * 0.6, 0.02, w * 0.6, dark);
    return [x, y1 + 0.05, z];
  }
  if (kind === 1) { // камінь із плитою-дашком на стовпчиках
    T.box(x, y0, z, w, hh, w, stone);
    T.box(x, y1, z, w + 0.12, 0.06, w + 0.12, stone.clone().multiplyScalar(0.8));
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) T.box(x + sx * w * 0.36, y1 + 0.06, z + sz * w * 0.36, 0.07, 0.16, 0.07, stone.clone().multiplyScalar(0.8));
    T.box(x, y1 + 0.22, z, w + 0.18, 0.06, w + 0.18, stone.clone().multiplyScalar(0.7));
    return [x, y1 + 0.18, z];
  }
  if (kind === 2) { // тиньк із глиняними горщиками
    T.box(x, y0, z, w + 0.14, hh, w * 0.8, plaster);
    T.box(x, y1, z, w + 0.2, 0.06, w * 0.8 + 0.06, plaster.clone().multiplyScalar(0.85));
    const n = 1 + Math.floor(h * 13 % 1 * 2.99);
    for (let k = 0; k < n; k++) { const ox = (k - (n - 1) / 2) * 0.18; T.box(x + ox, y1 + 0.06, z, 0.12, 0.2, 0.12, clay); T.box(x + ox, y1 + 0.26, z, 0.08, 0.01, 0.08, dark); }
    return [x, y1 + 0.3, z];
  }
  // Бляшаний ковпак над цегляним димарем
  T.box(x, y0, z, w, hh, w, brick);
  T.box(x, y1, z, 0.12, 0.18, 0.12, iron);
  T.box(x, y1 + 0.18, z, 0.32, 0.04, 0.32, iron);
  T.box(x, y1 + 0.22, z, 0.2, 0.05, 0.2, iron);
  return [x, y1 + 0.2, z];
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

// ⭕ Клітинки круглої споруди (як у citygen.roundCells) і чи вона ще ціла після правок редактором
// Висота, до якої зрізаємо стіни високого будинку, коли його дах сховано (видно перший поверх)
export const CUT_H = 1.5;
// Скло вікна — та сама картинка, що й у звичайних вікнах стін: блакитне скло з відблиском і хрестом рами.
// Варіант solid — непрозорий (для вікон на фасаді й у вежах, за якими нема кімнати): скло лежить на темному тлі
const WIN_TEX = {};
export function windowTexture(solid = false) {
  const k = solid === 'glass' ? 'g' : solid ? 's' : 't';
  if (WIN_TEX[k]) return WIN_TEX[k];
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d');
  if (k === 's') { x.fillStyle = '#2e3a46'; x.fillRect(0, 0, 64, 64); }
  x.fillStyle = 'rgba(160,205,232,.5)';
  x.fillRect(0, 0, 64, 64);
  x.fillStyle = 'rgba(255,255,255,.35)';
  x.beginPath(); x.moveTo(10, 54); x.lineTo(30, 10); x.lineTo(38, 10); x.lineTo(18, 54); x.fill();
  if (k !== 'g') { // скло без рами (рама — справжня, з дерева)
    x.fillStyle = '#5a3d24';
    x.fillRect(0, 0, 64, 6); x.fillRect(0, 58, 64, 6); x.fillRect(0, 0, 6, 64); x.fillRect(58, 0, 6, 64);
    x.fillRect(30, 0, 4, 64); x.fillRect(0, 30, 64, 4);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return (WIN_TEX[k] = t);
}
export function roundValid(map, o) {
  const { width: W, height: H, cells } = map;
  const inside = (x, y) => Math.hypot(x + 0.5 - o.x, y + 0.5 - o.y) <= o.r;
  const list = [];
  let walls = 0, need = 0;
  for (let y = Math.floor(o.y - o.r - 1); y <= Math.ceil(o.y + o.r); y++) for (let x = Math.floor(o.x - o.r - 1); x <= Math.ceil(o.x + o.r); x++) {
    if (x < 0 || y < 0 || x >= W || y >= H || !inside(x, y)) continue;
    const edge = o.solid || !inside(x + 1, y) || !inside(x - 1, y) || !inside(x, y + 1) || !inside(x, y - 1);
    if (!edge) continue;
    need++;
    const c = cells[y * W + x];
    if (c === T.WALL) { walls++; list.push(y * W + x); } else if (c === T.DOOR) walls++;
  }
  return need && walls >= need * 0.6 ? list : null;
}
// Конічний дах над круглою вежею (центр o, радіус R), у будівник T; повертає висоту конуса
function roofCone(T, trim, o, R, rise, color, snow, kind, N = 28, rot = 0) {
  const base = new THREE.Color(color), slant = Math.hypot(R, rise);
  const col = (p) => { const f = Math.max(0, Math.min(1, (p[1] - o.y) / rise)); const c = base.clone().multiplyScalar(0.84 + 0.3 * f); if (snow) c.lerp(SNOW, 0.5 + 0.4 * f); return c; };
  const apex = [o.x, o.y + rise, o.z];
  for (let k = 0; k < N; k++) {
    const a0 = (k / N) * Math.PI * 2 + rot, a1 = ((k + 1) / N) * Math.PI * 2 + rot;
    const p0 = [o.x + Math.cos(a0) * R, o.y, o.z + Math.sin(a0) * R], p1 = [o.x + Math.cos(a1) * R, o.y, o.z + Math.sin(a1) * R];
    const am = (a0 + a1) / 2;
    T.poly([p0, p1, apex], [[a0 * R, 0], [a1 * R, 0], [am * R, slant]], col, new THREE.Vector3(Math.cos(am), 0.6, Math.sin(am)));
    // Карниз із товщиною
    const th = kind === 'thatch' ? 0.2 : 0.08;
    trim.poly([p0, p1, [p1[0], p1[1] - th, p1[2]], [p0[0], p0[1] - th, p0[2]]], [[0, 0], [1, 0], [1, 1], [0, 1]], base.clone().multiplyScalar(0.55), new THREE.Vector3(Math.cos(am), 0, Math.sin(am)));
  }
  // Шпиль із кулькою
  if (N > 4) {
    trim.box(o.x, o.y + rise - 0.1, o.z, 0.08, 0.55, 0.08, new THREE.Color(0x3a3028));
    trim.box(o.x, o.y + rise + 0.42, o.z, 0.16, 0.16, 0.16, new THREE.Color(0xd9a441));
  }
  return rise;
}

// board — щоб узяти висоти стін і рельєф. Повертає групу з дахами; group.userData.list — будівлі ({ userData: { box }, visible })
export function buildRoofs(map, board) {
  const group = new THREE.Group();
  const { width: W, height: H } = map;
  const boxes = findBuildings(map);
  const wallH = board.wallHeight || 0.8;
  const style = map.style || 'classic', kindMap = map.city?.kind;
  const table = STYLE_ROOF[style] || KIND_ROOF[kindMap] || { shingle: 3, thatch: 2, tile: 1 };
  const B = { tile: new GB(), slate: new GB(), shingle: new GB(), thatch: new GB(), copper: new GB(), turf: new GB(), clay: new GB(), gable: new GB(), gstone: new GB(), trim: new GB() };
  const list = [], facades = [];
  const rounds = (map.round || []).filter((o) => (o.top === 'cone' || o.top === 'wood') && roundValid(map, o));
  const inRound = (b) => rounds.some((o) => !o.solid && Math.hypot(b.x + b.w / 2 - o.x, b.y + b.h / 2 - o.y) < o.r);
  for (const o of rounds) {
    let base = 0;
    for (let y = Math.floor(o.y - o.r); y <= Math.ceil(o.y + o.r - 1); y++) for (let x = Math.floor(o.x - o.r); x <= Math.ceil(o.x + o.r - 1); x++) if (x >= 0 && y >= 0 && x < W && y < H) base = Math.max(base, board.cellElev(x, y));
    // Вежі муру — однакові по всьому місту (дах і колір беремо від першої)
    const k0 = o.solid && o.top === 'cone' ? rounds.find((q) => q.solid && q.top === 'cone') : o;
    const h1 = hashXY(Math.floor(k0.x), Math.floor(k0.y), 7), h2 = hashXY(Math.floor(k0.x), Math.floor(k0.y), 8);
    let kind = o.t === 'tower' ? 'slate' : o.top === 'wood' ? (h1 < 0.5 ? 'thatch' : 'shingle') : pickW(table, h1);
    if (kind === 'thatch' && o.solid) kind = 'shingle';
    let color = o.t === 'tower' ? [0x4b4f86, 0x5a3f7a, 0x2f5a72][Math.floor(h2 * 3)] : ROOF[kind].colors[Math.floor(h2 * ROOF[kind].colors.length) % ROOF[kind].colors.length];
    if (STYLE_TINT[style]) color = new THREE.Color(color).lerp(new THREE.Color(STYLE_TINT[style]), 0.5).getHex();
    const ranges = Object.fromEntries(Object.entries(B).map(([k, g]) => [k, [g.count, 0]]));
    const wood = o.top === 'wood';
    const R = wood ? o.r * 1.75 : o.r + (o.solid ? 0.6 : 0.65), rise = wood ? R * 0.9 : o.t === 'tower' ? R * 2.1 : o.solid ? R * 1.5 : R * 1.35;
    roofCone(B[kind], B.trim, { x: o.x - W / 2, y: base + o.h + (wood ? 1.05 : 0), z: o.y - H / 2 }, R, rise, color, style === 'frozen', kind, wood ? 4 : 28, wood ? Math.PI / 4 : 0);
    for (const [k, g] of Object.entries(B)) ranges[k][1] = g.count;
    const bx = Math.floor(o.x - o.r), by = Math.floor(o.y - o.r), bw = Math.ceil(o.x + o.r) - bx, bh = Math.ceil(o.y + o.r) - by;
    list.push({ userData: { box: { x: bx, y: by, w: bw, h: bh, top: base + o.h, rise } }, visible: true, ranges, round: true });
  }
  for (const b of boxes) {
    if (inRound(b)) continue;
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
    if (big && (kind === 'thatch' || kind === 'turf')) kind = 'shingle';
    // Великі кам'яні будівлі міста (храм, маєток, ратуша) — під мідним дахом із патиною
    if (big && (kindMap === 'city' || kindMap === 'capital' || style === 'gothic') && hashXY(b.x, b.y, 11) < 0.4) kind = 'copper';
    const R = ROOF[kind];
    let color = R.colors[Math.floor(h2 * R.colors.length) % R.colors.length];
    if (STYLE_TINT[style]) color = new THREE.Color(color).lerp(new THREE.Color(STYLE_TINT[style]), 0.5).getHex();
    if (style === 'cartoon') color = [0xd9503a, 0x3a7fd9, 0x4fae4a, 0xe0a030, 0xb05ac8][Math.floor(h2 * 5)];
    const opt = {
      color, snow: style === 'frozen', kMul: 0.85 + h3 * 0.3, dormers: h3 > 0.35,
      sag: (kind === 'thatch' || kind === 'turf' ? 0.08 : kind === 'copper' ? 0.01 : 0.035) + hashXY(b.x, b.y, 13) * 0.06,
      chimney: hashXY(b.x, b.y, 4) < (kind === 'thatch' ? 0.35 : 0.6) ? hashXY(b.x, b.y, 5) : 0,
      stone: [0x8a7a6a, 0x7a6e66, 0x96826c][Math.floor(h3 * 3) % 3],
    };
    // Фронтон під колір будинку: кам'яний / цегляний — тим самим тоном, що й стіни; фахверк — лише в сіл,
    // під солом'яним чи дерновим дахом і інколи в містах
    {
      let wt = 0;
      for (let y = b.y; y < b.y + b.h && !wt; y++) for (let x = b.x; x < b.x + b.w; x++) { const i = y * W + x; if (map.cells[i] === T.WALL && map.tone?.[i]) { wt = map.tone[i]; break; } }
      const timber = kind === 'thatch' || kind === 'turf' || kindMap === 'village' || hashXY(b.x, b.y, 31) < 0.22;
      if (!timber) { opt.gk = 'gstone'; opt.gc = new THREE.Color(wt || 0xbdb3a3); }
    }
    const ranges = Object.fromEntries(Object.entries(B).map(([k, g]) => [k, [g.count, 0]]));
    // Кімнати, що разом заповнюють прямокутник (≥ 82 %), — під одним дахом; інакше кожна кімната — своїм (складний дах)
    let covered = b.w * b.h;
    if (b.rooms.length > 1) { const u = new Set(); for (const r of b.rooms) for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) u.add(y * W + x); covered = u.size; }
    let parts = [b];
    if (b.rooms.length > 1 && covered < b.w * b.h * 0.95) { const sp = b.cells ? splitRects(b.cells, W) : b.rooms; if (sp.length) parts = sp; }
    // Пласкі дахи з парапетом — у пустелі й інколи на великих кам'яницях міста
    const flat = style === 'desert' || (big && parts.length === 1 && (kindMap === 'city' || kindMap === 'capital') && hashXY(b.x, b.y, 12) < 0.1);
    let rise = 0, mainShape = null;
    for (const r of parts) {
      const o = { x: r.x - W / 2, y: base + top, z: r.y - H / 2 };
      const ratio = Math.max(r.w, r.h) / Math.min(r.w, r.h), S = Math.min(r.w, r.h), L = Math.max(r.w, r.h);
      let shape;
      if (ratio < 1.35 && hashXY(r.x, r.y, 6) < 0.7) shape = 'hip';
      else if (mainShape) shape = mainShape === 'hip' ? 'hip' : 'gable'; // крило — як головний дах (хрестом)
      else shape = pickW({ gable: 5, hip: 1.5, saltbox: S >= 5 ? 1.5 : 0, gambrel: L >= 7 && S >= 5 ? 1.6 : 0, shed: S <= 5 && L <= 8 ? 1.3 : 0 }, hashXY(r.x, r.y, 9));
      mainShape ||= shape;
      if (flat) rise = Math.max(rise, roofFlat(B, r, o, style === 'desert' ? opt : { ...opt, color: 0x9a948a }));
      else rise = Math.max(rise, roofOne(B, kind, r, o, { ...opt, hip: shape === 'hip', shape, chimney: 0, dormers: opt.dormers }));
    }
    // Комини — над каміном чи піччю всередині (біля стіни, де вони стоять); нема вогнища — нема й комина
    const smoke = [];
    {
      const heat = (map.props || []).filter((p) => HEAT.has(p.type) && p.x >= b.x && p.y >= b.y && p.x < b.x + b.w && p.y < b.y + b.h && map.cells[p.y * W + p.x] === T.FLOOR);
      const used = [];
      for (const p of heat) {
        if (used.length >= 2 || used.some(([x, y]) => Math.abs(x - p.x) + Math.abs(y - p.y) < 3)) continue;
        used.push([p.x, p.y]);
        const d = [[1, 0], [-1, 0], [0, 1], [0, -1]].find(([dx, dy]) => map.cells[(p.y + dy) * W + p.x + dx] === T.WALL) || [0, 0];
        const cx = p.x - W / 2 + 0.5 + d[0] * 0.55, cz = p.y - H / 2 + 0.5 + d[1] * 0.55;
        const y0 = base + top - 0.35, y1 = base + top + (flat ? 0.6 : rise) + 0.35 + hashXY(p.x, p.y, 41) * 0.45;
        smoke.push(chimney(B.trim, cx, cz, y0, y1, hashXY(p.x, p.y, 42), opt.stone));
      }
    }
    if (top >= 1.9) facades.push({ b, top, base, li: list.length });
    for (const [k, g] of Object.entries(B)) ranges[k][1] = g.count;
    list.push({ userData: { box: { x: b.x, y: b.y, w: b.w, h: b.h, top: base + top, rise } }, visible: true, ranges, smoke });
  }
  // Фасади високих будинків: міжповерхові пояси й вікна верхніх поверхів (лишаються, навіть коли дах сховано)
  const F = new GB(), Wn = new GB(), band = new THREE.Color(0x4a3526), white = new THREE.Color(0xffffff), sill = new THREE.Color(0xd9ccb0);
  const facadeMeshes = []; // [меш, 0 — F / 1 — Wn] для показу фасадів лише під дахом
  const solid = (c) => c === T.WALL || c === T.FLOOR || c === T.DOOR;
  for (const { b, top, li } of facades) {
    const f0 = [F.idx.length, Wn.idx.length];
    const ids = b.cells ? [...b.cells] : [];
    if (!ids.length) for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) ids.push(y * W + x);
    for (const i of ids) {
      if (map.cells[i] !== T.WALL) continue;
      const x = i % W, y = (i / W) | 0, e = board.wallBase ? board.wallBase(x, y) : board.cellElev(x, y);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H || solid(map.cells[ny * W + nx])) continue;
        const fx = x - W / 2 + 0.5 + dx * 0.5, fz = y - H / 2 + 0.5 + dy * 0.5, tx = dy ? 1 : 0, tz = dx ? 1 : 0;
        // Пояс між поверхами — над склом вікон першого поверху (вони до 1.3), вікна верхнього поверху — стовпчиками
        // точно над вікнами першого; де їх нема — через клітинку, але не біля кутів
        const ax = dy ? 1 : 0, ay = dx ? 1 : 0, isW = (xx, yy) => xx >= 0 && yy >= 0 && xx < W && yy < H && map.cells[yy * W + xx] === T.WALL;
        const corner = (xx, yy) => (isW(xx + 1, yy) || isW(xx - 1, yy)) && (isW(xx, yy + 1) || isW(xx, yy - 1));
        const nearCorner = corner(x, y) || [-1, 1].some((k) => !isW(x + ax * k, y + ay * k) || corner(x + ax * k, y + ay * k));
        const winNear = [-2, -1, 1, 2].some((k) => map.win?.[(y + ay * k) * W + x + ax * k]);
        const upWin = map.win?.[i] ? true : !nearCorner && !winNear && (dx ? y : x) % 2 === 1;
        for (let st = 1; st < 3; st++) {
          const yb = e + st * 1.38;
          if (yb > e + top - 0.2) break;
          F.box(fx + dx * 0.03, yb, fz + dy * 0.03, dy ? 1.0 : 0.07, 0.08, dx ? 1.0 : 0.07, band);
          if (!upWin) continue;
          // Вікно верхнього поверху — такого ж розміру, як унизу
          const yw = yb + 0.25, wh = Math.min(0.8, e + top - 0.22 - yw);
          if (wh < 0.45) continue;
          const ox = fx + dx * 0.025, oz = fz + dy * 0.025, hw = 0.4;
          // UV: зовні зліва направо, щоб відблиск дивився однаково на всіх стінах
          const fl = dx + dy < 0 ? 1 : 0;
          Wn.poly([[ox - tx * hw, yw, oz - tz * hw], [ox + tx * hw, yw, oz + tz * hw], [ox + tx * hw, yw + wh, oz + tz * hw], [ox - tx * hw, yw + wh, oz - tz * hw]], [[fl, 0], [1 - fl, 0], [1 - fl, 1], [fl, 1]], white, new THREE.Vector3(dx, 0, dy));
          F.box(ox, yw - 0.07, oz, dy ? 0.98 : 0.2, 0.07, dx ? 0.98 : 0.2, sill);
          F.box(ox, yw + wh, oz, dy ? 0.92 : 0.08, 0.07, dx ? 0.92 : 0.08, band);
          for (const sg of [-1, 1]) F.box(ox + tx * sg * (hw + 0.03), yw, oz + tz * sg * (hw + 0.03), dy ? 0.07 : 0.08, wh, dx ? 0.07 : 0.08, band);
        }
      }
    }
    // Без даху високий будинок показуємо «в розрізі»: стіни до першого поверху, без верхніх вікон
    const ent = list[li];
    ent.facade = [f0, [F.idx.length, Wn.idx.length]];
    ent.cut = ids.filter((i) => (map.heights?.[i] || 0) > CUT_H);
  }
  // 🌿 Зелень біля будинків: плющ по стінах, ящики з квітами під вікнами, трава й бур'ян під стінами
  const leafC = [0x3f6b2a, 0x4d7d33, 0x5a8a3a, 0x355e25, 0x6a9442].map((c) => new THREE.Color(c));
  const flowerC = [0xd8484a, 0xe58bb0, 0xf0d050, 0xffffff, 0x9a6ad0, 0xe9873a].map((c) => new THREE.Color(c));
  const boxC = new THREE.Color(0x6b4a2c), grassC = [0x5f8a3a, 0x6f9a44, 0x4f7a30].map((c) => new THREE.Color(c));
  const green = style === 'desert' ? 0.25 : style === 'frozen' || style === 'infernal' ? 0.15 : style === 'swamp' || style === 'elven' ? 1.6 : 1;
  const seen = new Set();
  for (const b of boxes) {
    const ids = b.cells ? [...b.cells] : [];
    if (!ids.length) for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) ids.push(y * W + x);
    const ivyB = hashXY(b.x, b.y, 21) < 0.6 * green; // цей будинок обріс плющем
    for (const i of ids) {
      if (map.cells[i] !== T.WALL || seen.has(i)) continue;
      seen.add(i);
      const x = i % W, y = (i / W) | 0, e = board.cellElev(x, y), wh = map.heights?.[i] || 1.2;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const nc = map.cells[ny * W + nx];
        if (solid(nc) || nc === T.WATER) continue;
        const fx = x - W / 2 + 0.5 + dx * 0.5, fz = y - H / 2 + 0.5 + dy * 0.5, tx = dy ? 1 : 0, tz = dx ? 1 : 0;
        const hh = hashXY(x * 3 + dx, y * 3 + dy, 22);
        // Ящик із квітами під вікном
        if (map.win?.[i] && hh < 0.5 * green + 0.15) {
          const sy = (board.wallBase ? board.wallBase(x, y) : e) + Math.max(wh, 0.01);
          F.box(fx + dx * 0.12, sy - 0.18, fz + dy * 0.12, dy ? 0.8 : 0.24, 0.16, dx ? 0.8 : 0.24, boxC);
          for (let k = 0; k < 5; k++) {
            const t = (k - 2) * 0.13, c = flowerC[(hashXY(x + k, y, 23) * flowerC.length) | 0];
            F.box(fx + dx * 0.13 + tx * t * 1.2, sy - 0.03, fz + dy * 0.13 + tz * t * 1.2, 0.14, 0.13 + (k % 2) * 0.06, 0.14, k % 2 ? leafC[1] : c);
          }
        }
        // Плющ: зелена «пляма» з листочків, що лізе від землі вгору
        if (ivyB && hh < 0.6 && !map.win?.[i]) {
          // Не вище за розріз і з запасом під карнизом (листок не має пролазити в дах)
          const wtop = (board.wallBase ? board.wallBase(x, y) : e) + wh - e - 0.3;
          const ih = Math.min(wtop, CUT_H - 0.3, 0.6 + hashXY(x, y, 24) * 1.9);
          const n = Math.round(Math.max(0, ih) * 22);
          for (let k = 0; k < n; k++) {
            const u = hashXY(x * 7 + k, y * 5 + dx + dy * 3, 25), v = hashXY(x * 5 - k, y * 7 + dx, 26);
            const sz = 0.16 + u * 0.16, yy = e + v * Math.max(0, ih - sz), wdt = 0.95 * (1 - (v * 0.7) * (yy - e) / ih);
            const c = leafC[(u * 7 | 0) % leafC.length];
            F.box(fx + dx * 0.035 + tx * (u - 0.5) * wdt, yy, fz + dy * 0.035 + tz * (u - 0.5) * wdt, dy ? sz : 0.05, sz, dx ? sz : 0.05, c);
          }
        }
        // Трава й бур'ян під стіною
        if (nc === T.GRASS || (nc === T.PATH && hh > 0.7)) {
          for (let k = 0; k < 3; k++) {
            const u = hashXY(x + k * 13, y - k * 7 + dx, 27);
            if (u > 0.8 * green) continue;
            const gh = 0.1 + u * 0.18;
            F.box(fx + dx * 0.08 + tx * (u - 0.5) * 0.9, e, fz + dy * 0.08 + tz * (u - 0.5) * 0.9, 0.07, gh, 0.07, grassC[k]);
          }
        }
      }
    }
  }
  if (F.count) {
    const fm = new THREE.Mesh(F.geometry(), new THREE.MeshLambertMaterial({ vertexColors: true }));
    fm.castShadow = false; fm.receiveShadow = true; fm.userData.kind = 'facade';
    group.add(fm);
    fm.userData.kind = 'facade'; facadeMeshes.push([fm, 0]);
  }
  if (Wn.count) {
    const wm = new THREE.Mesh(Wn.geometry(), new THREE.MeshLambertMaterial({ map: windowTexture(true), vertexColors: true, side: THREE.DoubleSide }));
    wm.castShadow = false; wm.receiveShadow = true; wm.userData.kind = 'facade';
    group.add(wm);
    wm.userData.kind = 'facade'; facadeMeshes.push([wm, 1]);
  }
  const mats = {};
  const mossK = style === 'desert' ? 0.15 : style === 'frozen' || style === 'infernal' ? 0.3 : style === 'swamp' || style === 'elven' ? 1.3 : 1;
  const mat = (key, map) => (mats[key] ||= addGrime(new THREE.MeshLambertMaterial({ map, vertexColors: true, side: THREE.DoubleSide }), 'roof', key === 'copper' ? mossK * 0.3 : key === 'gable' || key === 'gstone' || key === 'trim' ? mossK * 0.4 : mossK));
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
    // Фасадні вікна й пояси — лише в будинків під дахом (у зрізаних верхніх поверхів нема)
    for (const [m, k] of facadeMeshes) {
      const full = m.geometry.userData.full, idx = m.geometry.index;
      let n = 0, from = 0;
      const put = (s, t) => { idx.array.set(full.subarray(s, t), n); n += t - s; };
      for (const e of list) {
        if (!e.facade) continue;
        const [a, b] = [e.facade[0][k], e.facade[1][k]];
        put(from, a); // те, що між фасадами (зелень тощо)
        if (e.visible) put(a, b);
        from = b;
      }
      put(from, full.length);
      m.geometry.setDrawRange(0, n);
      idx.needsUpdate = true;
    }
  };
  group.userData.list = list;
  group.userData.apply = apply;
  // Звідки йде дим: [x, y, z, номер будинку]
  group.userData.smoke = list.flatMap((e, i) => (e.smoke || []).map((q) => [...q, i]));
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
      // Г-подібний будинок — поверх тієї ж форми (b.cells), а не на все подвір'я
      const inB = (x, y) => x >= b.x && y >= b.y && x < b.x + b.w && y < b.y + b.h && (!b.cells || b.cells.has(y * W + x));
      for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) {
        if (!inB(x, y)) continue;
        const i = y * W + x;
        let edge = false;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (!inB(x + dx, y + dy)) edge = true;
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
