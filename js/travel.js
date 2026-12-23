import { tr, lang } from './i18n.js';
// 🧭 Режим подорожі: день і час, голод і спрага героїв, запаси, мапа світу з мітками, зонами й маршрутом.
// Дані — у state.travel (синхронізується з гравцями як частина сцени); змінює їх лише майстер.
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rid = () => Math.random().toString(36).slice(2, 9);
const r1 = (v) => Math.round(v * 10) / 10;

export const PACES = {
  slow: { name: 'Повільно, крадькома', kmh: 3.2 },
  normal: { name: 'Звичайно', kmh: 4.8 },
  fast: { name: 'Швидко (−5 до уважності)', kmh: 6.4 },
};
const MOVE_H = 8; // годин у дорозі за добу, решта — табір і сон
const RATE = { h: 100 / 72, t: 100 / 24 }; // голод: три доби до краю; спрага — одна
const MEAL = 35, SIP = 50; // пайок знімає 35 голоду (≈ доба), бурдюк — 50 спраги (два на добу)

// Біоми мапи: колір пергаменту, множник швидкості, музика
const BIOMES = [
  { k: 'deep', name: 'море', c: [92, 125, 136], v: 0, mus: 'elven' },
  { k: 'sea', name: 'мілина', c: [128, 160, 160], v: 0, mus: 'elven' },
  { k: 'beach', name: 'узбережжя', c: [216, 196, 146], v: 1, mus: 'tavern' },
  { k: 'steppe', name: 'степ', c: [204, 186, 124], v: 1, mus: 'desert' },
  { k: 'plain', name: 'рівнини', c: [170, 178, 110], v: 1, mus: 'tavern' },
  { k: 'forest', name: 'ліс', c: [116, 140, 82], v: 0.66, mus: 'forest' },
  { k: 'wood', name: 'хаща', c: [90, 116, 66], v: 0.5, mus: 'elven' },
  { k: 'swamp', name: 'болото', c: [112, 124, 92], v: 0.5, mus: 'swamp' },
  { k: 'hills', name: 'пагорби', c: [160, 145, 98], v: 0.66, mus: 'forest' },
  { k: 'mount', name: 'гори', c: [140, 128, 112], v: 0.4, mus: 'cave' },
  { k: 'snow', name: 'сніги', c: [234, 228, 212], v: 0.33, mus: 'frozen' },
  { k: 'desert', name: 'пустеля', c: [222, 196, 134], v: 0.75, mus: 'desert' },
];
const BI = Object.fromEntries(BIOMES.map((b, i) => [b.k, i]));

export const ZONES = {
  danger: { name: 'Небезпека', icon: '☠️', color: '#c0392b', note: 'перевірка зустрічі' },
  weather: { name: 'Негода', icon: '🌧️', color: '#3c7dbf', note: 'швидкість ×0.75' },
  magic: { name: 'Магія', icon: '✨', color: '#8e5bd6', note: 'дивні явища' },
  safe: { name: 'Безпечно', icon: '🛡️', color: '#3f9e5a', note: 'спокійний відпочинок' },
};
export const PINS = ['🏰', '🏘️', '🍺', '⛺', '🕳️', '🏚️', '⛩️', '🗿', '⭐', '☠️', '🐉', '⚓', '🌲', '⛰️', '❓'];

function phase(hour) {
  if (hour < 5) return ['🌙', 'Ніч', 0.5];
  if (hour < 7) return ['🌅', 'Світанок', 0.22];
  if (hour < 12) return ['☀️', 'Ранок', 0];
  if (hour < 17) return ['☀️', 'День', 0];
  if (hour < 20) return ['🌇', 'Вечір', 0.12];
  if (hour < 22) return ['🌆', 'Сутінки', 0.3];
  return ['🌙', 'Ніч', 0.5];
}
export function clockText(T) {
  const d = Math.floor(T.min / 1440) + 1, h = Math.floor((T.min % 1440) / 60), m = Math.floor(T.min % 60);
  return { day: d, hour: h, text: `День ${d} · ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`, ph: phase(h) };
}
const fmtH = (h) => (h < 1 ? `${Math.round(h * 60)} хв` : `${Math.floor(h)} год${Math.round((h % 1) * 60) ? ` ${Math.round((h % 1) * 60)} хв` : ''}`);

export function travelDefaults(T) {
  T = T && typeof T === 'object' ? T : {};
  return {
    mode: false, min: 480, pace: 'normal', food: 10, water: 8, waterMax: 8, auto: true,
    needs: {}, seed: Math.floor(Math.random() * 1e9), w: 1200, h: 800, img: null, name: 'Невідомі землі',
    party: null, markers: [], zones: [], trail: [],
    ...T,
  };
}
const hungerWord = (v) => (v < 30 ? 'ситий' : v < 60 ? 'хоче їсти' : v < 85 ? 'голодний' : 'виснажений голодом');
const thirstWord = (v) => (v < 30 ? 'напився' : v < 60 ? 'хоче пити' : v < 85 ? 'спрага' : 'зневоднення');
// Штраф ОД у «Реверсі» від голоду й спраги
export function needPenalty(T, id) {
  const n = T?.needs?.[id];
  if (!n) return 0;
  return (n.h >= 60 ? 1 : 0) + (n.h >= 85 ? 2 : 0) + (n.t >= 60 ? 1 : 0) + (n.t >= 85 ? 2 : 0);
}


// Назви місць: «Білоград», «Вовчий Брід», «Руїни Старої Вежі»…
const NA = ['Біло', 'Чорно', 'Зелено', 'Старо', 'Ново', 'Ясно', 'Тихо', 'Вовче', 'Орло', 'Сиво', 'Липо', 'Дубо', 'Злато', 'Вітро', 'Медо', 'Туро', 'Соколо', 'Срібно', 'Яро', 'Гордо', 'Вишне', 'Кам\'яно', 'Мохо', 'Ворон'];
const NB = ['град', 'поле', 'брід', 'гора', 'став', 'гай', 'бір', 'діл', 'вежа', 'долина', 'пристань', 'ярок', 'мир', 'слав', 'город', 'гірськ', 'лука', 'хутір'];
const NR = ['Руїни', 'Забута вежа', 'Мертвий храм', 'Стара фортеця', 'Курган', 'Зруйнований форт'];
const NC = ['Печера', 'Лігво', 'Стара копальня', 'Безодня', 'Грот'];
// Англійською назви складаються зі своїх коренів: Whiteford, Oakhaven
const NA_EN = ['White', 'Black', 'Green', 'Old', 'New', 'Bright', 'Still', 'Wolf', 'Eagle', 'Grey', 'Linden', 'Oak', 'Gold', 'Wind', 'Honey', 'Stag', 'Falcon', 'Silver', 'Raven', 'Cherry', 'Stone', 'Moss', 'Thorn', 'Amber'];
const NB_EN = ['burg', 'field', 'ford', 'hill', 'mere', 'grove', 'wood', 'dale', 'tower', 'vale', 'haven', 'gate', 'stead', 'ton', 'wick', 'cliff', 'meadow', 'bridge'];
function placeName(R, kind) {
  const pick = (a) => a[Math.floor(R() * a.length)];
  if (lang === 'en') {
    const base = pick(NA_EN) + pick(NB_EN);
    return kind === 'ruins' || kind === 'cave' ? `${tr(pick(kind === 'ruins' ? NR : NC))} of ${base}` : base;
  }
  const base = pick(NA) + pick(NB);
  if (kind === 'ruins') return `${pick(NR)} ${base}`;
  if (kind === 'cave') return `${pick(NC)} ${base}`;
  return base;
}
export const PLACE_ICON = { capital: '🏰', city: '🏰', town: '🏘️', village: '🏘️', ruins: '🏚️', cave: '🕳️' };
export const PLACE_KIND = { capital: 'Столиця', city: 'Місто', town: 'Містечко', village: 'Село', ruins: 'Руїни', cave: 'Печера' };

// Погода дня: залежить від місцевості, де загін
export const WX = {
  clear: { n: 'Ясно', i: '☀️', v: 1 },
  cloud: { n: 'Хмарно', i: '☁️', v: 1 },
  rain: { n: 'Дощ', i: '🌧️', v: 0.8 },
  fog: { n: 'Туман', i: '🌫️', v: 0.75 },
  storm: { n: 'Гроза', i: '⛈️', v: 0.6 },
  snow: { n: 'Снігопад', i: '🌨️', v: 0.6 },
  heat: { n: 'Спека', i: '🔥', v: 0.85, thirst: 1.6 },
  wind: { n: 'Вітер', i: '🌬️', v: 0.9 },
};
function wxTable(b) {
  if (b === 'desert' || b === 'steppe') return [['clear', 0.45], ['heat', 0.3], ['wind', 0.15], ['cloud', 0.1]];
  if (b === 'snow' || b === 'mount') return [['clear', 0.25], ['cloud', 0.2], ['snow', 0.35], ['wind', 0.15], ['storm', 0.05]];
  if (b === 'swamp') return [['fog', 0.35], ['rain', 0.3], ['cloud', 0.25], ['clear', 0.1]];
  return [['clear', 0.35], ['cloud', 0.25], ['rain', 0.2], ['fog', 0.08], ['storm', 0.07], ['wind', 0.05]];
}

/* ---------- Генератор мапи світу (зерно → рельєф у стилі старої мапи) ---------- */
function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function noise2(seed) {
  const R = rng(seed), P = new Uint16Array(512), V = new Float32Array(256);
  for (let i = 0; i < 256; i++) { P[i] = i; V[i] = R(); }
  for (let i = 255; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [P[i], P[j]] = [P[j], P[i]]; }
  for (let i = 0; i < 256; i++) P[i + 256] = P[i];
  const sm = (t) => t * t * (3 - 2 * t);
  const at = (x, y) => V[P[(P[x & 255] + y) & 511] & 255];
  const n = (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = sm(x - xi), yf = sm(y - yi);
    const a = at(xi, yi), b = at(xi + 1, yi), c = at(xi, yi + 1), d = at(xi + 1, yi + 1);
    return a + (b - a) * xf + (c - a) * yf + (a - b - c + d) * xf * yf;
  };
  return (x, y, oct = 5) => { let s = 0, amp = 0.5, f = 1, norm = 0; for (let o = 0; o < oct; o++) { s += n(x * f, y * f) * amp; norm += amp; amp *= 0.5; f *= 2.03; } return s / norm; };
}
const worldCache = new Map();
function buildWorld(seed, W, H) {
  const key = `${seed}:${W}:${H}`;
  if (worldCache.has(key)) return worldCache.get(key);
  const GW = 900, GH = Math.max(200, Math.round((GW * H) / W));
  const E = noise2(seed), M = noise2(seed + 7), T2 = noise2(seed + 13);
  const elev = new Float32Array(GW * GH), mois = new Float32Array(GW * GH), bio = new Uint8Array(GW * GH);
  const sx = 4.2 / GW, asp = GH / GW;
  for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
    const nx = x / GW - 0.5, ny = (y / GH - 0.5) * asp;
    const fall = Math.sqrt(nx * nx * 1.1 + ny * ny * 1.6);
    let e = E(x * sx, y * sx, 6) - fall * 0.45;
    const ridge = 1 - Math.abs(T2(x * sx * 0.8, y * sx * 0.8, 4) * 2 - 1);
    e += ridge * 0.08;
    const i = y * GW + x;
    elev[i] = e;
    mois[i] = M(x * sx * 1.3 + 9, y * sx * 1.3, 4);
  }
  // Частки місцевості беремо за рангом — тоді будь-яке зерно дає збалансований світ
  const rank = (arr) => { const srt = Float32Array.from(arr).sort(), q = (f) => srt[Math.floor(f * (srt.length - 1))]; return q; };
  const qe = rank(elev), qm = rank(mois);
  const E1 = qe(0.24), E2 = qe(0.32), E3 = qe(0.345), E4 = qe(0.82), E5 = qe(0.935), E6 = qe(0.985);
  const M1 = qm(0.25), M2 = qm(0.55), M3 = qm(0.78), M4 = qm(0.9);
  for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
    const i = y * GW + x, e = elev[i], m = mois[i], lat = y / GH; // північ холодніша, південь сухіший
    let b;
    if (e < E1) b = 'deep';
    else if (e < E2) b = 'sea';
    else if (e < E3) b = 'beach';
    else if (e < E4) {
      if (lat < 0.07 && m < M3) b = 'snow';
      else if (lat > 0.8 && m < M1) b = 'desert';
      else if (m > M4 && e < qe(0.5)) b = 'swamp';
      else b = m < M1 ? 'steppe' : m < M2 ? 'plain' : m < M3 ? 'forest' : 'wood';
    } else if (e < E5) b = m > M3 ? 'forest' : 'hills';
    else if (e < E6) b = 'mount';
    else b = 'snow';
    bio[i] = BI[b];
  }
  // для світлотіні — висота в межах 0…1
  const lo = qe(0), hi = qe(1);
  for (let i = 0; i < elev.length; i++) elev[i] = (elev[i] - lo) / (hi - lo || 1);
  // Малюємо: колір біому + світлотінь + горизонталі + береги + папір
  const cv = document.createElement('canvas');
  cv.width = GW; cv.height = GH;
  const g = cv.getContext('2d'), img = g.createImageData(GW, GH), d = img.data, PR = rng(seed + 99);
  for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
    const i = y * GW + x, b = BIOMES[bio[i]], e = elev[i];
    const ex = elev[Math.min(i + GW + 1, elev.length - 1)];
    let sh = (e - ex) * 9; // світло з північного заходу
    const land = bio[i] > 1;
    if (!land) sh = 0;
    let [r, gg, bb] = b.c;
    if (!land) { const deep = clamp((0.4 - e) * 1.5, 0, 0.35); r -= deep * 60; gg -= deep * 50; bb -= deep * 30; }
    const k = 1 + clamp(sh, -0.35, 0.35);
    r *= k; gg *= k; bb *= k;
    // горизонталі суші
    if (land && x < GW - 1 && y < GH - 1) {
      const c0 = Math.floor(e / 0.05), c1 = Math.floor(elev[i + 1] / 0.05), c2 = Math.floor(elev[i + GW] / 0.05);
      if (c0 !== c1 || c0 !== c2) { r *= 0.88; gg *= 0.86; bb *= 0.82; }
    }
    // берегова лінія
    if (x < GW - 1 && y < GH - 1 && (land !== (bio[i + 1] > 1) || land !== (bio[i + GW] > 1))) { r = 74; gg = 59; bb = 40; }
    const p = (PR() - 0.5) * 10; // зерно паперу
    d[i * 4] = clamp(r + p, 0, 255); d[i * 4 + 1] = clamp(gg + p, 0, 255); d[i * 4 + 2] = clamp(bb + p * 0.8, 0, 255); d[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  // Значки: гори й дерева, як на старих мапах
  const R2 = rng(seed + 5);
  g.lineWidth = 1;
  for (let y = 6; y < GH - 6; y += 11) for (let x = 6; x < GW - 6; x += 11) {
    const jx = x + Math.floor((R2() - 0.5) * 7), jy = y + Math.floor((R2() - 0.5) * 7), b = BIOMES[bio[jy * GW + jx]].k;
    if (b === 'mount' || (b === 'snow' && jy / GH > 0.07)) {
      const s = 5 + R2() * 3;
      g.beginPath(); g.moveTo(jx - s, jy + s * 0.6); g.lineTo(jx, jy - s); g.lineTo(jx + s, jy + s * 0.6);
      g.fillStyle = b === 'snow' ? 'rgba(255,255,255,.7)' : 'rgba(120,105,90,.85)'; g.fill();
      g.strokeStyle = 'rgba(60,45,30,.8)'; g.stroke();
      g.beginPath(); g.moveTo(jx, jy - s); g.lineTo(jx + s * 0.35, jy + s * 0.6); g.lineTo(jx + s, jy + s * 0.6); g.closePath();
      g.fillStyle = 'rgba(60,45,30,.35)'; g.fill();
    } else if ((b === 'forest' || b === 'wood') && R2() < (b === 'wood' ? 0.95 : 0.6)) {
      g.fillStyle = b === 'wood' ? 'rgba(52,78,40,.85)' : 'rgba(70,100,52,.8)';
      g.beginPath(); g.arc(jx, jy - 1, 3, 0, Math.PI * 2); g.fill();
      g.strokeStyle = 'rgba(60,45,30,.7)'; g.beginPath(); g.moveTo(jx, jy + 2); g.lineTo(jx, jy + 4); g.stroke();
    } else if (b === 'hills' && R2() < 0.35) {
      g.strokeStyle = 'rgba(80,62,40,.7)'; g.beginPath(); g.arc(jx, jy + 2, 4, Math.PI * 1.1, Math.PI * 1.9); g.stroke();
    } else if (b === 'swamp' && R2() < 0.5) {
      g.strokeStyle = 'rgba(50,70,60,.75)'; g.beginPath(); g.moveTo(jx - 3, jy); g.lineTo(jx + 3, jy); g.moveTo(jx - 1, jy - 3); g.lineTo(jx - 1, jy); g.moveTo(jx + 1, jy - 2); g.lineTo(jx + 1, jy); g.stroke();
    } else if ((b === 'desert') && R2() < 0.3) {
      g.strokeStyle = 'rgba(150,115,60,.6)'; g.beginPath(); g.arc(jx, jy + 3, 5, Math.PI * 1.2, Math.PI * 1.8); g.stroke();
    }
  }
  // Річки: від гір донизу, поки не дійдуть до моря
  const RR = rng(seed + 21), water = new Uint8Array(GW * GH), rivers = [];
  for (let i = 0; i < bio.length; i++) if (bio[i] <= 1) water[i] = 1;
  const srcs = [];
  for (let k = 0; k < 6000 && srcs.length < 18; k++) {
    const x = Math.floor(RR() * GW), y = Math.floor(RR() * GH), b = BIOMES[bio[y * GW + x]].k;
    if ((b === 'mount' || b === 'hills' || b === 'snow') && srcs.every(([a, c]) => Math.hypot(a - x, c - y) > GW / 16)) srcs.push([x, y]);
  }
  const N8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  for (const [x0, y0] of srcs) {
    let x = x0, y = y0;
    const path = [[x, y]], seen = new Set();
    for (let st = 0; st < 2500; st++) {
      const i = y * GW + x;
      if (water[i]) break;
      seen.add(i);
      let best = null, be = Infinity;
      for (const [dx, dy] of N8) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= GW || ny >= GH) continue;
        const j = ny * GW + nx;
        if (seen.has(j)) continue;
        const e = elev[j] + (RR() - 0.5) * 0.006;
        if (e < be) { be = e; best = [nx, ny]; }
      }
      if (!best) break;
      [x, y] = best;
      path.push([x, y]);
    }
    const end = path[path.length - 1];
    if (path.length > 30 && water[end[1] * GW + end[0]]) { rivers.push(path); for (const [px, py] of path) if (!water[py * GW + px]) water[py * GW + px] = 2; }
  }
  g.lineCap = 'round'; g.lineJoin = 'round';
  for (const p of rivers) {
    const L = p.length;
    for (let s0 = 0; s0 < L - 1; s0 += 6) {
      g.beginPath(); g.moveTo(p[s0][0] + 0.5, p[s0][1] + 0.5);
      for (let k = s0 + 1; k <= Math.min(L - 1, s0 + 6); k++) g.lineTo(p[k][0] + 0.5, p[k][1] + 0.5);
      g.strokeStyle = 'rgba(60,105,125,.9)'; g.lineWidth = 0.8 + (s0 / L) * 2; g.stroke();
    }
  }
  // Поселення: столиця, міста, містечка, села — краще на рівнинах біля води; руїни й печери — у глушині
  const SR = rng(seed + 33), sites = [], names = new Set();
  const nearW = (x, y, r) => { for (let d = 2; d <= r; d += 2) for (const [dx, dy] of N8) { const nx = x + dx * d, ny = y + dy * d; if (nx >= 0 && ny >= 0 && nx < GW && ny < GH && water[ny * GW + nx]) return water[ny * GW + nx]; } return 0; };
  const score = (x, y) => {
    const b = BIOMES[bio[y * GW + x]].k;
    if (!['plain', 'forest', 'beach', 'steppe', 'hills'].includes(b)) return -1;
    return ({ plain: 3, beach: 2.5, steppe: 2, forest: 2, hills: 1.2 })[b] + (nearW(x, y, 10) ? 2 : 0) + SR() * 2;
  };
  const minD = { capital: GW / 5, city: GW / 7, town: GW / 11, village: GW / 17, ruins: GW / 14, cave: GW / 14 };
  const name = (kind) => { for (let k = 0; k < 30; k++) { const n = placeName(SR, kind); if (!names.has(n)) { names.add(n); return n; } } return placeName(SR, kind) + ' ' + (sites.length + 1); };
  for (const [kind, count, need] of [['capital', 1, 5.5], ['city', 3, 4.5], ['town', 6, 3.5], ['village', 10, 3]]) {
    for (let tries = 0, got = 0; tries < 4000 && got < count; tries++) {
      const x = 6 + Math.floor(SR() * (GW - 12)), y = 6 + Math.floor(SR() * (GH - 12));
      if (score(x, y) < need) continue;
      if (sites.some((o) => Math.hypot(o.x - x, o.y - y) < Math.max(minD[kind], minD[o.kind] * 0.6))) continue;
      sites.push({ kind, x, y, river: nearW(x, y, 6) === 2, name: name(kind) }); got++;
    }
  }
  for (let tries = 0, got = 0; tries < 4000 && got < 7; tries++) {
    const x = 6 + Math.floor(SR() * (GW - 12)), y = 6 + Math.floor(SR() * (GH - 12)), b = BIOMES[bio[y * GW + x]].k;
    if (!['hills', 'mount', 'wood', 'swamp', 'desert'].includes(b)) continue;
    if (sites.some((o) => Math.hypot(o.x - x, o.y - y) < GW / 16)) continue;
    const kind = b === 'mount' || b === 'hills' && SR() < 0.4 ? 'cave' : 'ruins';
    sites.push({ kind, x, y, name: name(kind) }); got++;
  }
  // Дороги: мінімальне дерево між поселеннями (через воду не ведемо), з легкими вигинами
  const towns = sites.filter((o) => !['ruins', 'cave'].includes(o.kind)), roads = [];
  const wet = (a, b) => { let n = 0; for (let k = 1; k < 20; k++) { const x = Math.round(a.x + (b.x - a.x) * k / 20), y = Math.round(a.y + (b.y - a.y) * k / 20); if (water[y * GW + x] === 1) n++; } return n > 2; };
  if (towns.length) {
    const inT = new Set([0]);
    while (inT.size < towns.length) {
      let best = null, bd = Infinity;
      for (const i of inT) for (let j = 0; j < towns.length; j++) {
        if (inT.has(j)) continue;
        const d = Math.hypot(towns[i].x - towns[j].x, towns[i].y - towns[j].y) * (wet(towns[i], towns[j]) ? 4 : 1);
        if (d < bd) { bd = d; best = [i, j]; }
      }
      if (!best) break;
      inT.add(best[1]);
      const a = towns[best[0]], b = towns[best[1]];
      if (wet(a, b)) continue; // острів — без дороги
      const L = Math.hypot(b.x - a.x, b.y - a.y), n = Math.max(2, Math.round(L / 10)), px = -(b.y - a.y) / L, py = (b.x - a.x) / L, pts = [];
      for (let k = 0; k <= n; k++) { const f = k / n, wob = k && k < n ? (SR() - 0.5) * 7 : 0; pts.push([a.x + (b.x - a.x) * f + px * wob, a.y + (b.y - a.y) * f + py * wob]); }
      roads.push(pts);
    }
  }
  g.setLineDash([4, 3]); g.lineWidth = 1.6; g.strokeStyle = 'rgba(110,70,30,.85)';
  for (const p of roads) { g.beginPath(); g.moveTo(...p[0]); for (const q of p.slice(1)) g.lineTo(...q); g.stroke(); }
  g.setLineDash([]);
  // Віньєтка пергаменту
  const vg = g.createRadialGradient(GW / 2, GH / 2, Math.min(GW, GH) * 0.35, GW / 2, GH / 2, Math.max(GW, GH) * 0.75);
  vg.addColorStop(0, 'rgba(120,80,30,0)'); vg.addColorStop(1, 'rgba(90,55,20,.45)');
  g.fillStyle = vg; g.fillRect(0, 0, GW, GH);
  const w = { cv, GW, GH, bio, elev, water, sites, roads };
  worldCache.clear();
  worldCache.set(key, w);
  return w;
}

/* ---------- Сам режим ---------- */
export function createTravel(api) {
  // api: { stage, getState, isHost, save, log, toast, heroes, onRest(heroes, starving), onMode(on), roll(n) }
  const T = () => { const s = api.getState(); if (!s.travel || !s.travel.needs || !s.travel.markers) s.travel = travelDefaults(s.travel); return s.travel; };
  let on = false, seenMode = null, tool = 'go', dest = null, sel = null, zoneDraft = null, mapImg = null, mapImgSrc = null;
  const view = { cx: 0, cy: 0, z: 0 };

  const root = document.createElement('div');
  root.id = 'travel';
  root.className = 'hidden';
  root.innerHTML = `<canvas class="tv-map"></canvas><div class="tv-pins"></div>
    <div class="tv-clock"></div>
    <details class="tv-side" open><summary>🎒 Загін і запаси</summary><div class="tv-party"></div></details>
    <div class="tv-card hidden"></div>
    <div class="tv-tools"></div>`;
  api.stage.appendChild(root);
  const cv = root.querySelector('.tv-map'), ctx = cv.getContext('2d'), pins = root.querySelector('.tv-pins');
  const btn = document.getElementById('travel-btn');
  if (window.matchMedia('(max-width: 700px)').matches) root.querySelector('.tv-side').open = false;

  const world = () => { const t = T(); return buildWorld(t.seed, t.w, t.h); };
  function biomeAt(x, y) {
    const t = T();
    if (t.img) return BIOMES[BI.plain];
    const w = world(), gx = clamp(Math.floor((x / t.w) * w.GW), 0, w.GW - 1), gy = clamp(Math.floor((y / t.h) * w.GH), 0, w.GH - 1);
    return BIOMES[w.bio[gy * w.GW + gx]];
  }
  const gk = () => { const t = T(), w = world(); return [w.GW / t.w, w.GH / t.h]; };
  function waterAt(x, y) {
    const t = T();
    if (t.img) return 0;
    const w = world(), [kx, ky] = gk(), gx = clamp(Math.floor(x * kx), 0, w.GW - 1), gy = clamp(Math.floor(y * ky), 0, w.GH - 1);
    return w.water[gy * w.GW + gx];
  }
  // Дороги в кілометрах (для швидкості маршруту)
  let roadCache = null;
  function roadsKm() {
    const t = T();
    if (t.img) return [];
    const key = `${t.seed}:${t.w}:${t.h}`;
    if (roadCache?.key !== key) { const [kx, ky] = gk(); roadCache = { key, list: world().roads.map((p) => p.map(([x, y]) => [x / kx, y / ky])) }; }
    return roadCache.list;
  }
  function onRoad(x, y, tol) {
    for (const p of roadsKm()) for (let i = 0; i < p.length - 1; i++) {
      const [ax, ay] = p[i], [bx, by] = p[i + 1], dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy || 1;
      const f = clamp(((x - ax) * dx + (y - ay) * dy) / L, 0, 1);
      if (Math.hypot(ax + dx * f - x, ay + dy * f - y) <= tol) return true;
    }
    return false;
  }
  // Поселення згенерованої мапи стають мітками (їх можна змінити чи видалити)
  function seedPlaces() {
    const t = T();
    if (t.img || t.autoSeed === t.seed || !host()) return;
    const [kx, ky] = gk();
    t.markers = t.markers.filter((m) => !m.auto);
    world().sites.forEach((o, i) => t.markers.push({ id: `p${t.seed % 100000}_${i}`, auto: true, kind: o.kind, river: !!o.river, x: Math.round(o.x / kx), y: Math.round(o.y / ky), name: o.name, icon: PLACE_ICON[o.kind], note: PLACE_KIND[o.kind] }));
    t.autoSeed = t.seed;
  }
  function curWx() {
    const t = T(), day = Math.floor(t.min / 1440);
    if (t.wx && t.wx.day === day && WX[t.wx.k]) return { k: t.wx.k, ...WX[t.wx.k] };
    const p = t.party || { x: t.w / 2, y: t.h / 2 }, R = rng((t.seed * 31 + day * 977) >>> 0), r = R();
    let acc = 0;
    for (const [k, pr] of wxTable(biomeAt(p.x, p.y).k)) { acc += pr; if (r < acc) return { k, ...WX[k] }; }
    return { k: 'clear', ...WX.clear };
  }
  function ensureParty() {
    const t = T();
    seedPlaces();
    if (t.party) return t.party;
    if (t.img) return (t.party = { x: t.w / 2, y: t.h / 2 });
    const home = t.markers.find((m) => m.auto && m.kind === 'town') || t.markers.find((m) => m.auto && m.kind === 'village');
    if (home) return (t.party = { x: home.x, y: home.y });
    // перша суша ближче до центру
    for (let r = 0; r < Math.max(t.w, t.h); r += 15) for (let a = 0; a < 6.28; a += 0.5) {
      const x = t.w / 2 + Math.cos(a) * r, y = t.h / 2 + Math.sin(a) * r;
      if (x > 0 && y > 0 && x < t.w && y < t.h && biomeAt(x, y).v >= 1) return (t.party = { x: Math.round(x), y: Math.round(y) });
    }
    return (t.party = { x: t.w / 2, y: t.h / 2 });
  }
  const host = () => api.isHost();
  const heroes = () => api.heroes();
  const need = (id) => { const t = T(); t.needs[id] ||= { h: 10, t: 10 }; return t.needs[id]; };

  function fit() {
    const t = T(), cw = cv.clientWidth || 800, ch = cv.clientHeight || 600;
    view.z = Math.min(cw / t.w, ch / t.h) * 0.94;
    view.cx = t.w / 2; view.cy = t.h / 2;
  }
  const toScr = (x, y) => [(x - view.cx) * view.z + cv.clientWidth / 2, (y - view.cy) * view.z + cv.clientHeight / 2];
  const toWorld = (sx, sy) => [(sx - cv.clientWidth / 2) / view.z + view.cx, (sy - cv.clientHeight / 2) / view.z + view.cy];

  /* ----- Час і потреби ----- */
  function passHours(hours, opts = {}) {
    const t = T(), hs = heroes(), ev = { ate: 0, drank: 0, outFood: false, outWater: false };
    api.onHours?.(hours);
    let left = hours;
    while (left > 1e-6) {
      const dt = Math.min(1, left);
      left -= dt;
      t.min += dt * 60;
      const heat = curWx().thirst;
      for (const h of hs) {
        const n = need(h.id);
        n.h = clamp(n.h + RATE.h * dt * (opts.slow || 1), 0, 100);
        n.t = clamp(n.t + RATE.t * dt * (opts.slow || 1) * (heat || 1), 0, 100);
        if (!t.auto) continue;
        if (n.h >= 45) { if (t.food >= 1) { t.food--; n.h = Math.max(0, n.h - MEAL); ev.ate++; } else ev.outFood = true; }
        if (n.t >= 45) { if (t.water >= 1) { t.water--; n.t = Math.max(0, n.t - SIP); ev.drank++; } else ev.outWater = true; }
      }
    }
    t.min = Math.round(t.min);
    for (const h of hs) { const n = need(h.id); n.h = r1(n.h); n.t = r1(n.t); }
    return ev;
  }
  function evText(ev) {
    const a = [];
    if (ev.ate) a.push(`🍞 з'їдено пайків: ${ev.ate}`);
    if (ev.drank) a.push(`💧 випито бурдюків: ${ev.drank}`);
    if (ev.outFood) a.push('⚠️ їжа скінчилась!');
    if (ev.outWater) a.push('⚠️ вода скінчилась!');
    return a.join(' · ');
  }
  function starving() { return heroes().filter((h) => { const n = need(h.id); return n.h >= 85 || n.t >= 85; }); }
  function advance(hours, why) {
    if (!host()) return;
    const before = Math.floor(T().min / 1440);
    const ev = passHours(hours, { slow: why === 'sleep' ? 0.6 : 1 });
    const c = clockText(T());
    api.log(`⏳ ${why === 'sleep' ? '🌙 Ночівля' : `Минає ${fmtH(hours)}`} → <b>${c.text}</b> ${c.ph[0]}${evText(ev) ? ` · ${evText(ev)}` : ''}`, 'info');
    if (why === 'sleep') api.onRest(heroes(), starving());
    if (Math.floor(T().min / 1440) > before) { const w = curWx(); api.toast(`${c.ph[0]} Новий день: ${c.text} · ${w.i} ${w.n}`); api.log(`📅 Новий день — погода: ${w.i} <b>${w.n}</b>${w.v < 1 ? ` (дорога повільніша ×${w.v})` : ''}${w.thirst ? ' — спрага сильніша' : ''}`, 'info'); }
    commit();
  }

  /* ----- Маршрут ----- */
  function route(a, b) {
    const t = T(), dist = Math.hypot(b.x - a.x, b.y - a.y), N = Math.max(8, Math.min(200, Math.round(dist / 3)));
    let slow = 0, water = 0, road = 0;
    const seen = {}, zonesHit = new Set();
    for (let i = 0; i < N; i++) {
      const f = (i + 0.5) / N, x = a.x + (b.x - a.x) * f, y = a.y + (b.y - a.y) * f, bi = biomeAt(x, y), rd = onRoad(x, y, 4);
      if (rd) { slow += 1; road++; } else if (bi.v === 0) { water++; slow += 1; } else slow += 1 / bi.v;
      seen[rd ? 'дорога' : bi.name] = (seen[rd ? 'дорога' : bi.name] || 0) + 1;
      for (const z of t.zones) if (Math.hypot(x - z.x, y - z.y) <= z.r) { zonesHit.add(z); if (z.kind === 'weather') slow += 1 / 0.75 - 1; }
    }
    const pace = PACES[t.pace] || PACES.normal;
    const wx = curWx();
    const moveH = (dist / pace.kmh) * (slow / N) / wx.v;
    const camps = Math.floor(moveH / MOVE_H - 1e-9);
    const total = moveH + camps * (24 - MOVE_H);
    const terr = Object.entries(seen).sort((x, y) => y[1] - x[1]).slice(0, 3).map(([k]) => k);
    return { dist, moveH, camps, total, water: water / N, road: road / N, wx, terr, zones: [...zonesHit] };
  }
  let anim = null;
  function go() {
    if (!host() || !dest) return;
    const t = T(), a = { ...ensureParty() }, b = { ...dest }, R = route(a, b);
    if (R.water > 0.3 && !confirm(tr(`Майже третина шляху — вода (${Math.round(R.water * 100)}%). Загін має корабель чи брід? Вирушити?`))) return;
    // Ночівлі в дорозі: кожні 8 годин руху — табір
    let ev = { ate: 0, drank: 0, outFood: false, outWater: false };
    const add = (e) => { ev.ate += e.ate; ev.drank += e.drank; ev.outFood ||= e.outFood; ev.outWater ||= e.outWater; };
    let left = R.moveH;
    for (let i = 0; i <= R.camps; i++) {
      add(passHours(Math.min(MOVE_H, left)));
      left -= MOVE_H;
      if (i < R.camps) { add(passHours(24 - MOVE_H, { slow: 0.6 })); api.onRest(heroes(), starving(), true); }
    }
    t.trail.push([Math.round(a.x), Math.round(a.y)], [Math.round(b.x), Math.round(b.y)]);
    t.trail = t.trail.slice(-300);
    t.party = { x: Math.round(b.x), y: Math.round(b.y) };
    const c = clockText(t), name = sel?.name || '';
    api.log(`🧭 Загін рушає${name ? ` до «${esc(name)}»` : ''}: ${Math.round(R.dist)} км, ${R.terr.join(', ')} · у дорозі ${fmtH(R.moveH)}${R.camps ? `, ночівель: ${R.camps}` : ''} → <b>${c.text}</b>${evText(ev) ? ` · ${evText(ev)}` : ''}`, 'info');
    for (const z of R.zones) {
      if (z.kind === 'danger') {
        const d = api.roll(6);
        api.log(`☠️ Шлях через «${esc(z.name)}»: перевірка зустрічі к6 = <b>${d}</b>${d <= 2 ? ' — <b>ЗУСТРІЧ!</b> Майстре, готуй сутичку' : ' — минуло спокійно'}`, d <= 2 ? 'fail' : 'info');
      } else api.log(`${ZONES[z.kind]?.icon || '•'} Загін проходить «${esc(z.name)}»${z.note ? `: ${esc(z.note)}` : ''}`, 'info');
    }
    if (biomeAt(b.x, b.y).v === 0) api.log('🌊 Загін посеред води', 'info');
    anim = { a, b, t0: performance.now() };
    dest = null;
    commit();
  }

  /* ----- Малювання ----- */
  let raf = 0;
  const draw = () => { if (!raf) raf = requestAnimationFrame(paint); };
  function paint() {
    raf = 0;
    if (!on) return;
    const t = T(), dpr = Math.min(2, window.devicePixelRatio || 1), cw = cv.clientWidth, ch = cv.clientHeight;
    if (cv.width !== Math.round(cw * dpr) || cv.height !== Math.round(ch * dpr)) { cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr); }
    if (!view.z) fit();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#2a1d12';
    ctx.fillRect(0, 0, cw, ch);
    ctx.setTransform(view.z * dpr, 0, 0, view.z * dpr, (cw / 2 - view.cx * view.z) * dpr, (ch / 2 - view.cy * view.z) * dpr);
    ctx.imageSmoothingEnabled = true;
    if (t.img) {
      if (mapImgSrc !== t.img) { mapImgSrc = t.img; mapImg = new Image(); mapImg.onload = draw; mapImg.src = t.img; }
      if (mapImg?.complete) ctx.drawImage(mapImg, 0, 0, t.w, t.h);
    } else ctx.drawImage(world().cv, 0, 0, t.w, t.h);
    const px = 1 / view.z; // 1 екранний піксель у км
    // рамка й сітка
    ctx.strokeStyle = 'rgba(60,40,20,.9)'; ctx.lineWidth = 3 * px; ctx.strokeRect(0, 0, t.w, t.h);
    const step = view.z * 100 > 60 ? 100 : view.z * 200 > 60 ? 200 : 500;
    ctx.strokeStyle = 'rgba(60,40,20,.18)'; ctx.lineWidth = px;
    ctx.beginPath();
    for (let x = step; x < t.w; x += step) { ctx.moveTo(x, 0); ctx.lineTo(x, t.h); }
    for (let y = step; y < t.h; y += step) { ctx.moveTo(0, y); ctx.lineTo(t.w, y); }
    ctx.stroke();
    // зони
    const zl = [...t.zones, ...(zoneDraft ? [zoneDraft] : [])];
    for (const z of zl) {
      const Z = ZONES[z.kind] || ZONES.danger;
      ctx.beginPath(); ctx.arc(z.x, z.y, Math.max(1, z.r), 0, Math.PI * 2);
      ctx.fillStyle = Z.color + (z.secret ? '22' : '33'); ctx.fill();
      ctx.setLineDash([8 * px, 6 * px]); ctx.strokeStyle = Z.color; ctx.lineWidth = 2 * px; ctx.stroke(); ctx.setLineDash([]);
      if (z.name) {
        ctx.font = `600 ${13 * px}px Cinzel, serif`; ctx.textAlign = 'center';
        ctx.lineWidth = 3 * px; ctx.strokeStyle = 'rgba(255,240,210,.8)'; ctx.strokeText(z.name, z.x, z.y - z.r - 4 * px);
        ctx.fillStyle = Z.color; ctx.fillText(z.name, z.x, z.y - z.r - 4 * px);
      }
    }
    // пройдений шлях
    if (t.trail.length > 1) {
      ctx.strokeStyle = 'rgba(140,30,20,.75)'; ctx.lineWidth = 2.2 * px; ctx.setLineDash([2 * px, 5 * px]); ctx.lineCap = 'round';
      ctx.beginPath();
      for (let i = 0; i < t.trail.length; i += 2) { ctx.moveTo(...t.trail[i]); ctx.lineTo(...t.trail[i + 1]); }
      ctx.stroke(); ctx.setLineDash([]);
    }
    // запланований маршрут
    const P = partyPos();
    if (dest) {
      ctx.strokeStyle = '#7a1a10'; ctx.lineWidth = 3 * px; ctx.setLineDash([10 * px, 7 * px]);
      ctx.beginPath(); ctx.moveTo(P.x, P.y); ctx.lineTo(dest.x, dest.y); ctx.stroke(); ctx.setLineDash([]);
      ctx.beginPath(); ctx.arc(dest.x, dest.y, 6 * px, 0, Math.PI * 2); ctx.fillStyle = '#7a1a10'; ctx.fill();
    }
    // ніч
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const dark = clockText(t).ph[2], wk = curWx().k;
    if (wk === 'fog') { ctx.fillStyle = 'rgba(225,225,215,.28)'; ctx.fillRect(0, 0, cw, ch); }
    if (wk === 'rain' || wk === 'storm') { ctx.fillStyle = 'rgba(40,60,80,.18)'; ctx.fillRect(0, 0, cw, ch); ctx.strokeStyle = 'rgba(200,220,240,.25)'; ctx.lineWidth = 1; ctx.beginPath(); for (let i = 0; i < 140; i++) { const x = (i * 97.3) % cw, y = (i * 61.7 + i * i) % ch; ctx.moveTo(x, y); ctx.lineTo(x - 4, y + 12); } ctx.stroke(); }
    if (wk === 'snow') { ctx.fillStyle = 'rgba(255,255,255,.7)'; for (let i = 0; i < 160; i++) { ctx.beginPath(); ctx.arc((i * 97.3) % cw, (i * 61.7 + i * i) % ch, 1.6, 0, 6.3); ctx.fill(); } }
    if (wk === 'heat') { ctx.fillStyle = 'rgba(255,170,60,.1)'; ctx.fillRect(0, 0, cw, ch); }
    if (dark) { ctx.fillStyle = `rgba(12,18,48,${dark})`; ctx.fillRect(0, 0, cw, ch); }
    // масштаб і роза вітрів
    const km = [10, 25, 50, 100, 200, 500].find((k) => k * view.z > 70) || 500, L = km * view.z;
    ctx.fillStyle = 'rgba(30,20,12,.75)'; ctx.fillRect(12, ch - 70, L + 16, 26);
    ctx.fillStyle = '#e9d7a8'; ctx.fillRect(20, ch - 54, L, 4);
    ctx.font = '12px Alegreya, serif'; ctx.textAlign = 'left'; ctx.fillText(tr(`${km} км`), 20, ch - 58);
    compass(cw - 54, ch - 120);
    placePins();
    if (anim) {
      const k = Math.min(1, (performance.now() - anim.t0) / 1400);
      if (k >= 1) anim = null;
      draw();
    }
  }
  function compass(x, y) {
    ctx.save(); ctx.translate(x, y);
    ctx.fillStyle = 'rgba(30,20,12,.6)'; ctx.beginPath(); ctx.arc(0, 0, 26, 0, Math.PI * 2); ctx.fill();
    for (let i = 0; i < 4; i++) {
      ctx.rotate(Math.PI / 2);
      ctx.beginPath(); ctx.moveTo(0, -22); ctx.lineTo(5, 0); ctx.lineTo(-5, 0); ctx.closePath();
      ctx.fillStyle = i === 3 ? '#d9a441' : '#e9d7a8'; ctx.fill();
    }
    ctx.fillStyle = '#d9a441'; ctx.font = 'bold 11px Cinzel, serif'; ctx.textAlign = 'center'; ctx.fillText(tr('Пн'), 0, -28);
    ctx.restore();
  }
  function partyPos() {
    const p = ensureParty();
    if (!anim) return p;
    const k = Math.min(1, (performance.now() - anim.t0) / 1400), e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
    return { x: anim.a.x + (anim.b.x - anim.a.x) * e, y: anim.a.y + (anim.b.y - anim.a.y) * e };
  }
  // Мітки — DOM поверх мапи (золоті іконки, клік, підказки)
  let pinSig = '';
  function placePins() {
    root.classList.toggle('tv-far', view.z < 0.9);
    root.classList.toggle('tv-mid', view.z < 1.8);
    const t = T(), list = t.markers.filter((m) => host() || !m.secret);
    const sig = JSON.stringify([list.map((m) => [m.id, m.icon, m.name, m.secret]), sel?.id]);
    if (sig !== pinSig) {
      pinSig = sig;
      pins.innerHTML = `<div class="tv-pin tv-us" data-party title="Загін">🧙<span>Загін</span></div>` +
        list.map((m) => `<div class="tv-pin k-${m.kind || 'mark'} ${sel?.id === m.id ? 'on' : ''} ${m.secret ? 'secret' : ''}" data-m="${m.id}" title="${esc(m.note || m.name)}">${m.icon || '⭐'}<span>${esc(m.name)}</span></div>`).join('');
    }
    for (const el of pins.children) {
      const m = el.dataset.m ? t.markers.find((x) => x.id === el.dataset.m) : partyPos();
      if (!m) continue;
      const [x, y] = toScr(m.x, m.y);
      el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
    }
  }

  /* ----- Інтерфейс ----- */
  function renderClock() {
    const t = T(), c = clockText(t), wx = curWx();
    root.querySelector('.tv-clock').innerHTML = `<div class="tv-time"><span class="tv-ph">${c.ph[0]}</span><div><b>${c.text}</b><small>${c.ph[1]} · ${esc(t.name)}</small></div><span class="tv-wx" title="Погода сьогодні${wx.v < 1 ? `: швидкість ×${wx.v}` : ''}${wx.thirst ? ', спрага сильніша' : ''}">${wx.i} ${wx.n}${host() ? '<button data-tv="wx" title="Інша погода">🎲</button>' : ''}</span></div>
      ${host() ? `<div class="tv-tbtn"><button data-tv="t" data-h="0.1667" title="Минає 10 хвилин">+10 хв</button><button data-tv="t" data-h="1" title="Минає година">+1 год</button><button data-tv="t" data-h="4" title="Минає 4 години (короткий привал — 1 год)">+4 год</button><button data-tv="sleep" title="Ночівля: 8 годин сну, довгий відпочинок">🌙 Ночівля</button><button data-tv="t" data-h="24" title="Минає доба">+1 день</button></div>` : ''}`;
    if (btn) btn.title = `Режим подорожі: мапа світу, час, голод і спрага · ${c.text}`;
  }
  // Скільки бурдюків несе загін: по 4 на героя (дві доби води)
  const wMax = () => Math.max(4, heroes().length * 4);
  const bar = (v, cls) => `<span class="tv-bar ${cls}"><i style="width:${Math.round(v)}%"></i></span>`;
  function renderParty() {
    const t = T(), hs = heroes(), H = host();
    const near = !t.img && nearWater();
    root.querySelector('.tv-party').innerHTML = `
      <div class="tv-sup">
        <span title="Пайки: один — їжа героя на добу">🍞 <b>${t.food}</b></span>${H ? `<button data-tv="food" data-d="-1">−</button><button data-tv="food" data-d="1">+</button>` : ''}
        <span title="Бурдюки з водою: героєві треба два на добу, кожен несе до чотирьох">💧 <b>${t.water}</b>/${wMax()}</span>${H ? `<button data-tv="water" data-d="-1">−</button><button data-tv="water" data-d="1">+</button>` : ''}
      </div>
      ${H ? `<div class="tv-acts">
        <button data-tv="feed" title="Кожен герой їсть пайок і п'є">🍖 Нагодувати всіх</button>
        <button data-tv="fill" ${near ? '' : 'disabled'} title="${near ? 'Поруч вода — наповнити бурдюки (30 хв)' : 'Потрібна річка, озеро чи море поруч (до 15 км)'}">🪣 Набрати води</button>
        <button data-tv="hunt" title="Полювання й збиральництво: 4 години, перевірка виживання">🏹 Полювання</button>
        <label class="tv-auto"><input type="checkbox" data-tv="auto" ${t.auto ? 'checked' : ''}> їсти й пити із запасів самим</label>
      </div>` : ''}
      ${hs.length ? hs.map((h) => {
        const n = need(h.id), pen = needPenalty(t, h.id);
        return `<div class="tv-hero" data-h="${h.id}"><div class="tv-hn"><b>${esc(h.name)}</b>${pen && api.isRev() ? `<small class="tv-pen">−${pen} ОД</small>` : ''}
          ${H ? `<span><button data-tv="eat" title="З'їсти пайок">🍞</button><button data-tv="drink" title="Випити бурдюк">💧</button></span>` : ''}</div>
          <div class="tv-need" title="Голод: ${Math.round(n.h)}%">🍖 ${bar(n.h, 'h')}<small>${hungerWord(n.h)}</small></div>
          <div class="tv-need" title="Спрага: ${Math.round(n.t)}%">💧 ${bar(n.t, 't')}<small>${thirstWord(n.t)}</small></div></div>`;
      }).join('') : '<p class="note">Героїв на сцені немає — постав їх на карту, і тут з\'являться голод і спрага.</p>'}
      <p class="note">Голод росте за три доби, спрага — за одну. Від 60% герой слабшає (у «Реверсі» −1 ОД), від 85% — виснаження й відпочинок не лікує.</p>`;
  }
  function nearWater() {
    const p = ensureParty();
    for (let r = 0; r <= 15; r += 5) for (let a = 0; a < 6.28; a += 0.8) if (waterAt(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r)) return true;
    return false;
  }
  function renderTools() {
    const t = T(), H = host();
    const tools = [['go', '🧭', 'Маршрут: клікни, куди йти'], ['mark', '📍', 'Мітка: клікни на мапі'], ['zone', '⭕', 'Зона: тягни коло на мапі']];
    root.querySelector('.tv-tools').innerHTML = `${H ? tools.map(([k, i, tt]) => `<button data-tool="${k}" class="${tool === k ? 'on' : ''}" title="${tt}">${i} ${{ go: 'Маршрут', mark: 'Мітка', zone: 'Зона' }[k]}</button>`).join('') : ''}
      ${H ? `<select data-tv="pace" title="Темп подорожі">${Object.entries(PACES).map(([k, p]) => `<option value="${k}" ${t.pace === k ? 'selected' : ''}>${k === 'slow' ? '🐢' : k === 'fast' ? '🐎' : '🚶'} ${p.name} · ${p.kmh} км/год</option>`).join('')}</select>` : ''}
      <button data-tv="fit" title="Вся мапа">⌖</button><button data-tv="center" title="До загону">🧙</button>
      ${H ? `<button data-tv="world" title="Мапа світу: розмір, назва, нова мапа чи своя картинка">⚙️</button>` : ''}`;
  }
  function renderCard() {
    const card = root.querySelector('.tv-card'), t = T(), H = host();
    let html = '';
    if (dest) {
      const R = route(ensureParty(), dest), c = clockText({ min: t.min + R.total * 60 });
      html = `<div class="tv-ch">🧭 Маршрут${sel ? ` до «${esc(sel.name)}»` : ''}</div>
        <p><b>${Math.round(R.dist)} км</b> · ${R.terr.join(', ')} · ${PACES[t.pace]?.name || ''}</p>
        <p>У дорозі ${fmtH(R.moveH)}${R.camps ? `, ночівель: ${R.camps}` : ''} → прибуття: <b>${c.text}</b> ${c.ph[0]}</p>
        <p>Знадобиться приблизно: 🍞 ${Math.ceil((R.total / 24) * heroes().length)} · 💧 ${Math.ceil((R.total / 12) * heroes().length)}</p>
        ${R.road > 0.2 ? `<p>🛤️ Дорогою: ${Math.round(R.road * 100)}% шляху</p>` : ''}${R.wx.v < 1 ? `<p class="tv-warn">${R.wx.i} ${R.wx.n}: повільніше ×${R.wx.v}</p>` : ''}
        ${R.water > 0.05 ? `<p class="tv-warn">🌊 Вода на шляху: ${Math.round(R.water * 100)}%</p>` : ''}
        ${R.zones.length ? `<p class="tv-warn">${R.zones.map((z) => `${ZONES[z.kind]?.icon} ${esc(z.name)}`).join(' · ')}</p>` : ''}
        ${H ? `<div class="tv-cb"><button class="primary" data-tv="go">🚶 Вирушити</button><button data-tv="cancel">Скасувати</button></div>` : ''}`;
    } else if (sel?.form) {
      const isZ = sel.form === 'zone', x = sel;
      html = `<div class="tv-ch">${isZ ? '⭕ Зона' : '📍 Мітка'}</div>
        <label>Назва<input data-ff="name" maxlength="50" value="${esc(x.name || '')}"></label>
        ${isZ ? `<label>Тип<select data-ff="kind">${Object.entries(ZONES).map(([k, z]) => `<option value="${k}" ${x.kind === k ? 'selected' : ''}>${z.icon} ${z.name} — ${z.note}</option>`).join('')}</select></label>
          <label>Радіус, км<input type="number" data-ff="r" min="5" max="2000" value="${Math.round(x.r || 40)}"></label>`
        : `<div class="tv-icons">${PINS.map((p) => `<button data-ico="${p}" class="${(x.icon || '⭐') === p ? 'on' : ''}">${p}</button>`).join('')}</div>`}
        <label>Нотатка<textarea data-ff="note" rows="2">${esc(x.note || '')}</textarea></label>
        <label class="tv-auto tv-secret"><input type="checkbox" data-ff="secret" ${x.secret ? 'checked' : ''}> 🙈 Таємне — бачить лише майстер</label>
        <div class="tv-cb"><button class="primary" data-tv="fsave">💾 Зберегти</button>${x.id ? '<button data-tv="fdel">🗑️</button>' : ''}<button data-tv="cancel">Скасувати</button></div>`;
    } else if (sel) {
      const p = ensureParty(), d = Math.round(Math.hypot(sel.x - p.x, sel.y - p.y));
      html = `<div class="tv-ch">${sel.icon || '⭐'} ${esc(sel.name)}</div>${sel.note ? `<p>${esc(sel.note)}</p>` : ''}<p><small>${d} км від загону · ${biomeAt(sel.x, sel.y).name}</small></p>
        <div class="tv-cb">${H ? `<button class="primary" data-tv="goto">🧭 Йти сюди</button><button data-tv="enter" title="Згенерувати це місце на сцені й перейти туди">🚪 Увійти</button><button data-tv="edit">✏️</button><button data-tv="here" title="Загін уже тут (без витрати часу)">🧙 Поставити загін</button>` : ''}<button data-tv="cancel">✖</button></div>`;
    } else if (sel === null && tool === 'world' && H) {
      html = `<div class="tv-ch">⚙️ Мапа світу</div>
        <label>Назва<input data-wf="name" maxlength="50" value="${esc(t.name)}"></label>
        <div class="tv-row"><label>Ширина, км<input type="number" data-wf="w" min="50" max="20000" value="${t.w}"></label><label>Висота, км<input type="number" data-wf="h" min="50" max="20000" value="${t.h}"></label></div>
        <div class="tv-cb"><button class="primary" data-tv="wsave">💾 Зберегти</button><button data-tv="wnew" title="Згенерувати інші землі">🎲 Нова мапа</button>
        <label class="file btn" title="Своя картинка мапи">🖼️ Своя мапа<input type="file" accept="image/*" data-tv="wimg" hidden></label>${t.img ? '<button data-tv="wgen">🗺️ Згенерована</button>' : ''}<button data-tv="cancel">✖</button></div>`;
    }
    card.innerHTML = html;
    card.classList.toggle('hidden', !html);
  }
  function renderAll() {
    if (!on) return;
    renderClock(); renderParty(); renderTools(); renderCard(); pinSig = ''; draw();
  }
  function commit() {
    api.save();
    renderAll();
  }

  /* ----- Події ----- */
  root.addEventListener('click', (e) => {
    const t = T();
    let b = e.target.closest('[data-tv], [data-tool], [data-ico], .tv-pin');
    if (!b) return;
    if (b.classList.contains('tv-pin')) {
      if (b.dataset.party) { // загін стоїть на мітці — клік відкриває мітку під ним
        const under = document.elementsFromPoint(e.clientX, e.clientY).find((el) => el !== b && el.classList?.contains('tv-pin') && el.dataset.m);
        if (!under) { sel = null; dest = null; renderCard(); return; }
        b = under;
      }
      sel = t.markers.find((m) => m.id === b.dataset.m) || null; dest = null; renderCard(); pinSig = ''; draw(); return;
    }
    if (b.dataset.tool) { tool = b.dataset.tool; sel = null; dest = null; renderTools(); renderCard(); return; }
    if (b.dataset.ico) { sel.icon = b.dataset.ico; root.querySelectorAll('[data-ico]').forEach((x) => x.classList.toggle('on', x === b)); return; }
    const k = b.dataset.tv, H = host();
    if (k === 'fit') { fit(); return draw(); }
    if (k === 'center') { const p = ensureParty(); view.cx = p.x; view.cy = p.y; view.z = Math.max(view.z, 1.5); return draw(); }
    if (k === 'cancel') { sel = null; dest = null; zoneDraft = null; if (tool === 'world') tool = 'go'; renderTools(); renderCard(); return draw(); }
    if (!H) return;
    if (k === 't') return advance(+b.dataset.h);
    if (k === 'sleep') return advance(8, 'sleep');
    if (k === 'food' || k === 'water') { t[k] = clamp(t[k] + +b.dataset.d, 0, k === 'water' ? wMax() : 999); return commit(); }
    const hid = b.closest('[data-h]')?.dataset.h;
    if (k === 'eat' || k === 'drink') {
      const h = heroes().find((x) => x.id === hid), n = need(hid), f = k === 'eat' ? 'food' : 'water';
      if (t[f] < 1) return api.toast(k === 'eat' ? 'Пайків немає' : 'Води немає', true);
      t[f]--;
      if (k === 'eat') n.h = Math.max(0, n.h - MEAL); else n.t = Math.max(0, n.t - SIP);
      api.log(`${k === 'eat' ? '🍞' : '💧'} ${esc(h?.name || '')} ${k === 'eat' ? 'їсть' : "п'є"}`, 'info');
      return commit();
    }
    if (k === 'feed') {
      let a = 0, d = 0;
      for (const h of heroes()) { const n = need(h.id); if (t.food >= 1) { t.food--; n.h = Math.max(0, n.h - MEAL); a++; } if (t.water >= 1) { t.water--; n.t = Math.max(0, n.t - SIP); d++; } }
      api.log(`🍖 Загін їсть і п'є: пайків ${a}, бурдюків ${d}${t.food < 1 ? ' · ⚠️ їжа скінчилась' : ''}${t.water < 1 ? ' · ⚠️ вода скінчилась' : ''}`, 'info');
      return commit();
    }
    if (k === 'fill') { t.water = Math.max(t.water, wMax()); passHours(0.5); api.log(`🪣 Загін набирає воду: 💧 ${t.water}`, 'info'); return commit(); }
    if (k === 'hunt') {
      const r = api.roll(20), got = r >= 15 ? api.roll(6) + 2 : r >= 10 ? api.roll(4) : 0;
      passHours(4);
      t.food += got;
      api.log(`🏹 Полювання й збиральництво (4 год): к20 = <b>${r}</b> — ${got ? `здобуто 🍞 ${got}` : 'нічого не знайшли'}`, r >= 10 ? 'info' : 'fail');
      return commit();
    }
    if (k === 'go') return go();
    if (k === 'goto') { dest = { x: sel.x, y: sel.y }; renderCard(); return draw(); }
    if (k === 'enter') { const m = sel; sel = null; renderCard(); return api.enterPlace(m, biomeAt(m.x, m.y).k); }
    if (k === 'wx') { const day = Math.floor(t.min / 1440), cur = curWx().k, ks = Object.keys(WX).filter((x) => x !== cur); t.wx = { day, k: ks[api.roll(ks.length) - 1] }; const w = WX[t.wx.k]; api.log(`🌦️ Погода змінюється: ${w.i} <b>${w.n}</b>`, 'info'); return commit(); }
    if (k === 'here') { t.party = { x: sel.x, y: sel.y }; api.log(`🧙 Загін тепер біля «${esc(sel.name)}»`, 'info'); sel = null; return commit(); }
    if (k === 'edit') { sel = { ...sel, form: 'mark' }; return renderCard(); }
    if (k === 'fsave' || k === 'fdel') {
      const card = root.querySelector('.tv-card'), v = (f) => card.querySelector(`[data-ff="${f}"]`);
      const isZ = sel.form === 'zone', list = isZ ? t.zones : t.markers;
      const i = sel.id ? list.findIndex((x) => x.id === sel.id) : -1;
      if (k === 'fdel') { if (i >= 0) list.splice(i, 1); sel = null; zoneDraft = null; return commit(); }
      const o = { id: sel.id || rid(), x: Math.round(sel.x), y: Math.round(sel.y), name: v('name').value.trim().slice(0, 50) || (isZ ? ZONES[v('kind').value]?.name : 'Мітка'), note: v('note').value.slice(0, 300), secret: v('secret').checked };
      if (isZ) { o.kind = ZONES[v('kind').value] ? v('kind').value : 'danger'; o.r = clamp(+v('r').value || 40, 5, 2000); } else o.icon = PINS.includes(sel.icon) ? sel.icon : '⭐';
      if (i >= 0) list[i] = o; else list.push(o);
      sel = isZ ? null : o; zoneDraft = null;
      return commit();
    }
    if (k === 'world') { tool = 'world'; sel = null; dest = null; renderTools(); return renderCard(); }
    if (k === 'wsave') {
      const card = root.querySelector('.tv-card'), v = (f) => card.querySelector(`[data-wf="${f}"]`).value;
      const nw = clamp(+v('w') || 1200, 50, 20000), nh = clamp(+v('h') || 800, 50, 20000);
      const kx = nw / t.w, ky = nh / t.h;
      if (kx !== 1 || ky !== 1) { // мітки й загін тягнемо разом з мапою
        for (const o of [...t.markers, ...t.zones, ...(t.party ? [t.party] : [])]) { o.x = Math.round(o.x * kx); o.y = Math.round(o.y * ky); }
        t.trail = [];
      }
      t.name = v('name').trim().slice(0, 50) || 'Невідомі землі'; t.w = nw; t.h = nh;
      tool = 'go'; fit();
      return commit();
    }
    if (k === 'wnew') {
      if ((t.markers.some((m) => !m.auto) || t.zones.length) && !confirm(tr('Нова мапа — інші землі й поселення. Твої мітки й зони лишаться на своїх місцях. Згенерувати?'))) return;
      t.seed = Math.floor(Math.random() * 1e9); t.img = null; t.party = null; t.trail = [];
      return commit();
    }
    if (k === 'wgen') { t.img = null; return commit(); }
  });
  root.addEventListener('change', async (e) => {
    const t = T(), el = e.target, k = el.dataset.tv;
    if (!host()) return;
    if (k === 'pace') { t.pace = PACES[el.value] ? el.value : 'normal'; return commit(); }
    if (k === 'auto') { t.auto = el.checked; return commit(); }
    if (k === 'wimg' && el.files[0]) {
      try { t.img = await shrink(el.files[0]); t.party = t.party || { x: t.w / 2, y: t.h / 2 }; commit(); } catch { api.toast('Не вдалося прочитати картинку', true); }
    }
  });
  root.addEventListener('keydown', (e) => { if (e.target.matches('input, textarea, select')) e.stopPropagation(); });
  async function shrink(file) {
    const url = URL.createObjectURL(file);
    try {
      const im = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
      const k = Math.min(1, 2048 / Math.max(im.width, im.height)), c = document.createElement('canvas');
      c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
      c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
      return c.toDataURL('image/jpeg', 0.85);
    } finally { URL.revokeObjectURL(url); }
  }

  // Мапа: тягнути — рухати, колесо — масштаб, клік — інструмент
  const ptrs = new Map();
  let drag = null;
  cv.addEventListener('pointerdown', (e) => {
    cv.setPointerCapture(e.pointerId);
    ptrs.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
    if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; drag = { pinch: Math.hypot(a.x - b.x, a.y - b.y), z: view.z }; return; }
    const [wx, wy] = toWorld(e.offsetX, e.offsetY);
    drag = { x: e.offsetX, y: e.offsetY, cx: view.cx, cy: view.cy, moved: false, wx, wy };
    if (tool === 'zone' && host()) zoneDraft = { x: wx, y: wy, r: 0, kind: 'danger' };
  });
  cv.addEventListener('pointermove', (e) => {
    if (!ptrs.has(e.pointerId) || !drag) return;
    ptrs.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
    if (drag.pinch) { const [a, b] = [...ptrs.values()]; view.z = clamp(drag.z * Math.hypot(a.x - b.x, a.y - b.y) / drag.pinch, 0.05, 40); return draw(); }
    const dx = e.offsetX - drag.x, dy = e.offsetY - drag.y;
    if (Math.abs(dx) + Math.abs(dy) > 4) drag.moved = true;
    if (!drag.moved) return;
    if (zoneDraft) { const [wx, wy] = toWorld(e.offsetX, e.offsetY); zoneDraft.r = Math.hypot(wx - zoneDraft.x, wy - zoneDraft.y); }
    else { view.cx = drag.cx - dx / view.z; view.cy = drag.cy - dy / view.z; }
    draw();
  });
  const up = (e) => {
    ptrs.delete(e.pointerId);
    const d = drag;
    if (!d || d.pinch) { if (!ptrs.size) drag = null; return; }
    drag = null;
    const t = T();
    if (zoneDraft) {
      if (zoneDraft.r < 5) zoneDraft.r = 40;
      sel = { ...zoneDraft, form: 'zone', name: '' };
      zoneDraft = { ...zoneDraft };
      renderCard(); return draw();
    }
    if (d.moved || !host()) return;
    const x = clamp(d.wx, 0, t.w), y = clamp(d.wy, 0, t.h);
    if (tool === 'go') { dest = { x, y }; sel = null; }
    else if (tool === 'mark') { sel = { x, y, form: 'mark', icon: '⭐', name: '' }; dest = null; }
    renderCard(); draw();
  };
  cv.addEventListener('pointerup', up);
  cv.addEventListener('pointercancel', up);
  cv.addEventListener('wheel', (e) => {
    e.preventDefault();
    const [wx, wy] = toWorld(e.offsetX, e.offsetY), k = Math.exp(-e.deltaY * 0.0015);
    view.z = clamp(view.z * k, 0.05, 40);
    const [nx, ny] = toWorld(e.offsetX, e.offsetY);
    view.cx += wx - nx; view.cy += wy - ny;
    draw();
  }, { passive: false });
  new ResizeObserver(() => draw()).observe(root);

  function setMode(v, fromHost = false) {
    on = !!v;
    root.classList.toggle('hidden', !on);
    document.body.classList.toggle('travel-on', on);
    if (btn) btn.classList.toggle('on', on);
    if (btn) btn.innerHTML = on ? '🎲 Сцена' : '🧭 Подорож';
    if (host() && !fromHost) { const t = T(); if (t.mode !== on) { t.mode = on; api.save(); } }
    if (on) { ensureParty(); view.z = 0; renderAll(); }
    api.onMode(on);
  }
  btn?.addEventListener('click', () => setMode(!on));

  return {
    get on() { return on; },
    setMode,
    // Після стану від майстра: оновити панелі, піти за майстром у режим/зі режиму
    sync() {
      const t = T();
      if (!host() && seenMode !== t.mode) { seenMode = t.mode; if (t.mode !== on) setMode(t.mode, true); }
      if (host()) seenMode = t.mode;
      if (on) renderAll();
    },
    render: () => renderAll(),
    flavor() { const p = ensureParty(); return biomeAt(p.x, p.y).mus; },
    pack(pack) {
      const t = T();
      return { ...t, img: pack(t.img), markers: t.markers.filter((m) => !m.secret), zones: t.zones.filter((z) => !z.secret) };
    },
    penalty: (id) => needPenalty(T(), id),
  };
}
