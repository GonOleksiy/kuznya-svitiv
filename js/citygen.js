// 🏰 Генератор великих поселень (село, містечко, місто, столиця) і рельєфу.
// Видає те саме, що й інші генератори: сітку, предмети, точку появи — плюс висоти рельєфу (elev),
// висоти стін (heights) і список будівель (areas) для вкладки «Місто».
import { T, Grid, propPlacer } from './mapgen.js';

export const CITY_KINDS = { village: 'Село', town: 'Містечко', city: 'Місто', capital: 'Столиця' };
export const CITY_SIZE = { village: [48, 36], town: [72, 54], city: [96, 72], capital: [120, 90] };
export const RELIEFS = { flat: 'Рівнина', hills: 'Пагорби', mountains: 'Круті пагорби' };
const RELIEF_AMP = { flat: 0, hills: 2.2, mountains: 4 };

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const DIRS4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/* ---------------- Рельєф ---------------- */
// Плавний шум: випадкові вузли через кожні step клітинок, згладжена інтерполяція між ними. Повертає [0..1]
function smoothNoise(w, h, r, step) {
  const gw = Math.ceil(w / step) + 2, gh = Math.ceil(h / step) + 2;
  const nodes = Array.from({ length: gw * gh }, () => r.next());
  const sm = (t) => t * t * (3 - 2 * t);
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const fx = x / step, fy = y / step;
    const ix = Math.floor(fx), iy = Math.floor(fy);
    const tx = sm(fx - ix), ty = sm(fy - iy);
    const n = (i, j) => nodes[(iy + j) * gw + ix + i];
    const a = n(0, 0) + (n(1, 0) - n(0, 0)) * tx;
    const b = n(0, 1) + (n(1, 1) - n(0, 1)) * tx;
    out[y * w + x] = a + (b - a) * ty;
  }
  return out;
}
// Висоти рельєфу (у клітинках). amp — найбільший перепад
export function makeRelief(w, h, r, amp) {
  const e = new Array(w * h).fill(0);
  if (!(amp > 0)) return e;
  const big = smoothNoise(w, h, r, Math.max(8, Math.round(Math.min(w, h) / 3)));
  const small = smoothNoise(w, h, r, 5);
  for (let i = 0; i < w * h; i++) e[i] = big[i] * 0.8 + small[i] * 0.2;
  // Розтягнути на весь діапазон 0..1 (інакше усереднений шум дає ледь помітний перепад)
  let lo = Infinity, hi = -Infinity;
  for (const v of e) { if (v < lo) lo = v; if (v > hi) hi = v; }
  const k = hi > lo ? 1 / (hi - lo) : 0;
  for (let i = 0; i < w * h; i++) e[i] = ((e[i] - lo) * k) ** 1.5 * amp;
  return e;
}
// Вирівняти прямокутник до середньої висоти
function flatten(e, w, x, y, rw, rh) {
  let s = 0, n = 0;
  for (let j = y; j < y + rh; j++) for (let i = x; i < x + rw; i++) { s += e[j * w + i]; n++; }
  const avg = n ? s / n : 0;
  for (let j = y; j < y + rh; j++) for (let i = x; i < x + rw; i++) e[j * w + i] = avg;
}
export const roundElev = (e) => e.map((v) => Math.round(Math.max(0, v) * 20) / 20);

/* ---------------- Назви й нотатки ---------------- */
const CITY_NAMES = ['Вербоград', 'Кам\'янобрід', 'Сріблянка', 'Вовчий Яр', 'Чорнолісся', 'Білозір', 'Залізна Брама', 'Туманець',
  'Соколине', 'Дубовий Гай', 'Мідний Брід', 'Зоряне', 'Сиві Вежі', 'Лисячі Нори', 'Холодний Ключ', 'Золотий Колос'];
const B = {
  tavern: { icon: '🍺', label: 'Таверна', area: 30,
    names: ['Золотий гусак', 'П\'яний дракон', 'Три кухлі', 'Срібний місяць', 'Сонний грифон', 'Дірявий казан', 'Веселий мельник', 'Кривий ріг'],
    notes: ['Тут збираються найманці й ходять чутки.', 'Господар знає всіх у місті — і всі борги.', 'Вечорами грає бард, а в кутку грають у кості на гроші.', 'У підвалі — таємний хід до міських стоків.'] },
  inn: { icon: '🛏️', label: 'Заїзд', area: 30, names: ['Тихий притулок', 'Подорожній', 'Під дубом', 'Остання миля'],
    notes: ['Чисті кімнати по срібняку за ніч.', 'Один із постояльців не виходить із кімнати вже тиждень.', 'Стайня позаду, конюх пильнує коней.'] },
  temple: { icon: '⛪', label: 'Храм', area: 42, names: ['Світанку', 'Тиші', 'Семи зірок', 'Вічного полум\'я'],
    notes: ['Жерці лікують за пожертву.', 'Під вівтарем — склеп зі старими реліквіями.', 'Хтось украв святу реліквію, і жерці шукають допомоги.'] },
  chapel: { icon: '🕯️', label: 'Каплиця', area: 20, names: [],
    notes: ['Старий жрець радо вислухає подорожніх.', 'Дзвін на каплиці б\'є сам опівночі.'] },
  smithy: { icon: '⚒️', label: 'Кузня', area: 20, names: [],
    notes: ['Коваль кує й лагодить зброю та обладунки.', 'Коваль шукає рідкісну руду і добре заплатить.'] },
  shop: { icon: '🛍️', label: 'Крамниця', area: 20, names: ['Усе для мандрів', 'Скриня дивин', 'Крам і товар', 'Мапи та свічки'],
    notes: ['Спорядження для мандрівників за звичайними цінами.', 'Під прилавком — товар, про який не питають уголос.'] },
  guard: { icon: '🛡️', label: 'Варта', area: 24, names: [],
    notes: ['Капітан варти шукає охочих полювати на нечисть за винагороду.', 'У камері сидить в\'язень, що клянеться у своїй невинності.'] },
  warehouse: { icon: '📦', label: 'Склад', area: 24, names: [],
    notes: ['Купецький товар під замком.', 'Нічний сторож дрімає — а на складі щось шкрябає.'] },
  alchemist: { icon: '⚗️', label: 'Алхімік', area: 20, names: [],
    notes: ['Зілля лікування — 50 зм.', 'Алхімік купує рідкісні трави й частини чудовиськ.'] },
  manor: { icon: '🏛️', label: 'Маєток', area: 48, names: [],
    notes: ['Тут живе місцевий шляхтич зі своєю вартою.', 'На балу в маєтку плетуть інтриги.'] },
  library: { icon: '📚', label: 'Бібліотека', area: 30, names: [],
    notes: ['Старий бібліотекар допоможе знайти потрібний сувій.', 'Одна з книг шепоче вночі.'] },
  house: { icon: '🏠', label: 'Будинок', area: 0, names: [], notes: [] },
};
const SPECIALS = {
  village: ['tavern', 'smithy', 'chapel', 'shop'],
  town: ['tavern', 'temple', 'smithy', 'shop', 'shop', 'guard', 'inn', 'alchemist', 'warehouse'],
  city: ['tavern', 'temple', 'smithy', 'shop', 'shop', 'guard', 'inn', 'alchemist', 'warehouse', 'tavern', 'manor', 'library', 'smithy', 'shop', 'warehouse'],
  capital: ['tavern', 'temple', 'smithy', 'shop', 'shop', 'guard', 'inn', 'alchemist', 'warehouse', 'tavern', 'manor', 'library', 'smithy',
    'shop', 'warehouse', 'guard', 'tavern', 'manor', 'shop', 'inn', 'chapel'],
};

// Кольори стін будівель: тиньк, побілка, дерево, пісковик, цегла, камінь
const TONES = {
  house: [0xe8d9b8, 0xf0ece2, 0xa27a56, 0xd2b07e, 0xb8664c, 0xa8a49c, 0xe0c9a0],
  tavern: [0xa27a56, 0x8f6744, 0xe8d9b8], inn: [0xe8d9b8, 0xa27a56, 0xd2b07e],
  temple: [0xece8de, 0xdcd6c8], chapel: [0xece8de, 0xe8d9b8], manor: [0xe4d4b0, 0xb8664c, 0xece8de],
  library: [0xa8a49c, 0xd2b07e], guard: [0x8e8a82, 0x9c968c], warehouse: [0x8f6744, 0x7c6248],
  smithy: [0x77726c, 0x8e8a82], shop: [0xe8d9b8, 0xd2b07e, 0xb8664c, 0xf0ece2], alchemist: [0x9aa08a, 0xa8a49c],
};
// Що лежить біля будівель
const YARD = {
  house: ['flowers', 'flowers', 'bush', 'barrel', 'log', 'crate', 'sack'],
  tavern: ['barrel', 'barrel', 'crate', 'sack'], inn: ['barrel', 'crate', 'sack', 'flowers'],
  smithy: ['log', 'log', 'barrel', 'rock', 'crate'], warehouse: ['crate', 'crate', 'barrel', 'sack', 'log'],
  temple: ['flowers', 'bush', 'candles'], chapel: ['flowers', 'grave', 'bush'], manor: ['flowers', 'bush', 'statue'],
  alchemist: ['flowers', 'mushroom', 'barrel'], guard: ['weapons', 'barrel', 'crate'], shop: ['crate', 'barrel', 'sack', 'flowers'],
};

/* ---------------- Поселення ---------------- */
export function genCity(w, h, r, opts = {}) {
  const kind = CITY_SIZE[opts.kind] ? opts.kind : 'town';
  const big = kind === 'city' || kind === 'capital';
  const village = kind === 'village';
  const hasWalls = opts.walls ?? big;
  const hasRiver = opts.river ?? r.chance(0.5);
  const g = new Grid(w, h, T.GRASS);
  const pp = propPlacer(g);
  const heights = new Array(w * h).fill(0);
  const tone = new Array(w * h).fill(0); // колір стін (0 — як у стилю карти)
  const win = new Array(w * h).fill(0);  // 1 — вікно (низька стіна зі склом)
  const occ = new Uint8Array(w * h); // 1 вулиця, 2 площа, 3 вода, 4 мур, 5 будинок, 6 поле
  const O = (x, y) => (g.in(x, y) ? occ[y * w + x] : 255);
  const setO = (x, y, v) => { if (g.in(x, y)) occ[y * w + x] = v; };
  const areas = [];
  const elev = makeRelief(w, h, r, RELIEF_AMP[opts.relief] ?? RELIEF_AMP.hills);

  // Межі забудови
  const wm = hasWalls ? 3 : 1;
  const bx0 = wm + 1, by0 = wm + 1, bx1 = w - wm - 2, by1 = h - wm - 2;

  // Головні вулиці: перехрестя біля центру
  const sw = big ? 3 : 2;
  const cx = clamp(Math.round(w / 2 + r.int(-w / 12, w / 12)), 8, w - 9);
  const cy = clamp(Math.round(h / 2 + r.int(-h / 12, h / 12)), 8, h - 9);
  const streets = [];
  const street = (x, y, sw2, len, dir) => {
    const s = dir === 'h' ? { x, y, w: len, h: sw2, dir } : { x, y, w: sw2, h: len, dir };
    for (let j = s.y; j < s.y + s.h; j++) for (let i = s.x; i < s.x + s.w; i++) {
      if (!g.in(i, j)) continue;
      if (O(i, j) === 3) continue; // вода — міст поставимо пізніше
      g.set(i, j, T.PATH); setO(i, j, 1);
    }
    streets.push(s);
  };

  // Річка
  const river = [];
  if (hasRiver) {
    const rw = big ? 3 : 2;
    let x = r.chance(0.5) ? r.int(Math.round(w * 0.12), Math.round(w * 0.28)) : r.int(Math.round(w * 0.7), Math.round(w * 0.86));
    if (Math.abs(x - cx) < 8) x = cx + (x < cx ? -9 : 9);
    for (let y = 0; y < h; y++) {
      if (r.chance(0.35)) x = clamp(x + r.int(-1, 1), 2, w - rw - 2);
      if (Math.abs(x - cx) < sw + 4) x += x < cx ? -1 : 1;
      for (let i = 0; i < rw; i++) { g.set(x + i, y, T.WATER); setO(x + i, y, 3); river.push(y * w + x + i); }
    }
  }

  street(0, cy - (sw >> 1), sw, w, 'h');
  if (village) street(cx - (sw >> 1), cy, sw, h - cy, 'v');
  else street(cx - (sw >> 1), 0, sw, h, 'v');
  // Бічні вулиці
  if (!village) {
    const s2 = 2;
    for (const dirSign of [-1, 1]) {
      for (let x = cx + dirSign * r.int(19, 23); x > bx0 + 7 && x < bx1 - 7; x += dirSign * r.int(19, 24)) street(x, by0, s2, by1 - by0 + 1, 'v');
      for (let y = cy + dirSign * r.int(15, 18); y > by0 + 6 && y < by1 - 6; y += dirSign * r.int(16, 20)) street(bx0, y, s2, bx1 - bx0 + 1, 'h');
    }
  } else if (w >= 40) {
    street(r.int(6, cx - 12), cy, 2, r.int(8, 12), 'v');
  }

  // Мости там, де вулиця перетинає річку
  for (const s of streets) {
    for (let j = s.y; j < s.y + s.h; j++) for (let i = s.x; i < s.x + s.w; i++) {
      if (O(i, j) === 3) pp.add('bridge', i, j, s.dir === 'h' ? { rot: 0 } : { rot: 1.57 });
    }
  }

  // Мур із вежами та брамами
  if (hasWalls) {
    const x0 = 2, y0 = 2, x1 = w - 3, y1 = h - 3;
    const wallAt = (x, y, hh) => {
      const o = O(x, y);
      if (o === 1 || o === 3) return; // брама або вода
      g.set(x, y, T.WALL); setO(x, y, 4); heights[y * w + x] = hh; tone[y * w + x] = 0x8e8a82;
    };
    for (let x = x0; x <= x1; x++) { wallAt(x, y0, 2.2); wallAt(x, y1, 2.2); }
    for (let y = y0; y <= y1; y++) { wallAt(x0, y, 2.2); wallAt(x1, y, 2.2); }
    // Вежі: кути й через кожні ~14 клітинок
    const tower = (x, y) => {
      for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) if (O(x + i, y + j) !== 1 && O(x + i, y + j) !== 3) wallAt(x + i, y + j, 3.2);
    };
    tower(x0, y0); tower(x1 - 1, y0); tower(x0, y1 - 1); tower(x1 - 1, y1 - 1);
    for (let x = x0 + 14; x < x1 - 8; x += 14) { if (O(x, y0 + 1) === 0 && O(x + 1, y0 + 1) === 0) tower(x, y0); if (O(x, y1 - 1) === 0) tower(x, y1 - 1); }
    for (let y = y0 + 12; y < y1 - 8; y += 12) { if (O(x0 + 1, y) === 0) tower(x0, y); if (O(x1 - 1, y) === 0) tower(x1 - 1, y); }
    // Смолоскипи біля брам
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (O(x, y) !== 1 || ![x0, x1, y0, y1].includes(x) && ![y0, y1].includes(y)) continue;
      if (!((x === x0 || x === x1) || (y === y0 || y === y1))) continue;
      for (const [dx, dy] of DIRS4) if (O(x + dx, y + dy) === 4 && r.chance(0.5)) pp.add('torch', x, y);
    }
  }

  // Площа з ринком
  const pw = { village: 8, town: 12, city: 16, capital: 20 }[kind];
  const ph = Math.round(pw * 0.7);
  const px0 = clamp(cx - (pw >> 1), bx0, bx1 - pw), py0 = clamp(cy - (ph >> 1), by0, by1 - ph);
  for (let y = py0; y < py0 + ph; y++) for (let x = px0; x < px0 + pw; x++) {
    if (O(x, y) === 3) continue;
    g.set(x, y, T.PATH); setO(x, y, 2);
  }
  flatten(elev, w, px0, py0, pw, ph);
  if (big) {
    pp.add('statue', cx, cy);
    pp.add('well', px0 + 2, py0 + 2);
  } else pp.add('well', cx, cy);
  // Ринкові намети й прилавки по краях площі (не на вулицях)
  const stalls = village ? 2 : big ? 8 : 4;
  let placedStalls = 0;
  for (let k = 0; k < 60 && placedStalls < stalls; k++) {
    const x = r.int(px0 + 1, px0 + pw - 3), y = r.int(py0 + 1, py0 + ph - 3);
    let ok = true;
    for (let j = -1; j < 3 && ok; j++) for (let i = -1; i < 3; i++) if (O(x + i, y + j) !== 2) { ok = false; break; }
    if (!ok || Math.abs(x + 1 - cx) < 2 || Math.abs(y + 1 - cy) < 2) continue;
    if (!pp.add('tent', x, y, { w: 2, h: 2 })) continue;
    placedStalls++;
    for (const [dx, dy] of [[2, 0], [2, 1], [-1, 0], [0, 2]]) if (r.chance(0.5)) pp.add(r.pick(['crate', 'barrel', 'sack', 'table']), x + dx, y + dy);
  }
  for (const [x, y] of [[px0, py0], [px0 + pw - 1, py0], [px0, py0 + ph - 1], [px0 + pw - 1, py0 + ph - 1]]) pp.add('lantern', x, y);

  // Будинки вздовж вулиць
  const builds = [];
  const canBuild = (x, y, bw, bh, front) => {
    if (x < bx0 || y < by0 || x + bw - 1 > bx1 || y + bh - 1 > by1) return false;
    for (let j = y; j < y + bh; j++) for (let i = x; i < x + bw; i++) if (O(i, j) !== 0) return false;
    // Проміжок у клітинку між будинками (крім боку до вулиці)
    for (let j = y - 1; j <= y + bh; j++) for (let i = x - 1; i <= x + bw; i++) {
      const inside = i >= x && i < x + bw && j >= y && j < y + bh;
      if (inside) continue;
      if (front === 'n' && j === y - 1) continue;
      if (front === 's' && j === y + bh) continue;
      if (front === 'w' && i === x - 1) continue;
      if (front === 'e' && i === x + bw) continue;
      if (O(i, j) === 5) return false;
    }
    return true;
  };
  const maxW = big ? 12 : 10, maxD = big ? 9 : 8;
  for (const s of streets) {
    const along = s.dir === 'h' ? [s.x, s.x + s.w] : [s.y, s.y + s.h];
    for (const side of [-1, 1]) {
      for (let pos = along[0] + 1; pos < along[1] - 3;) {
        if (village && r.chance(0.45)) { pos += r.int(2, 5); continue; }
        let placed = null;
        const bw0 = r.int(6, maxW), d0 = r.int(6, maxD);
        for (let d = d0; d >= 4 && !placed; d--) for (let bw = bw0; bw >= 4 && !placed; bw--) {
          let x, y, bwx, bhy, front, door;
          if (s.dir === 'h') {
            bwx = bw; bhy = d; x = pos;
            if (side < 0) { y = s.y - d; front = 's'; door = { x: x + (bw >> 1), y: y + d - 1 }; } else { y = s.y + s.h; front = 'n'; door = { x: x + (bw >> 1), y }; }
          } else {
            bwx = d; bhy = bw; y = pos;
            if (side < 0) { x = s.x - d; front = 'e'; door = { x: x + d - 1, y: y + (bw >> 1) }; } else { x = s.x + s.w; front = 'w'; door = { x, y: y + (bw >> 1) }; }
          }
          if (canBuild(x, y, bwx, bhy, front)) placed = { x, y, w: bwx, h: bhy, front, door };
        }
        if (placed) {
          for (let j = placed.y; j < placed.y + placed.h; j++) for (let i = placed.x; i < placed.x + placed.w; i++) setO(i, j, 5);
          builds.push(placed);
          pos += (s.dir === 'h' ? placed.w : placed.h) + (village ? r.int(2, 4) : 1);
        } else pos++;
      }
    }
  }

  // Призначення будівель: особливі — ближче до площі
  for (const b of builds) b.dist = Math.hypot(b.x + b.w / 2 - cx, b.y + b.h / 2 - cy);
  const byDist = [...builds].sort((a, b) => a.dist - b.dist);
  for (const type of SPECIALS[kind]) {
    const b = byDist.find((x) => !x.type && (x.w - 2) * (x.h - 2) >= B[type].area * 0.5 && x.w * x.h >= B[type].area);
    if (b) b.type = type;
  }
  const usedNames = new Set();
  for (const b of builds) {
    b.type ||= 'house';
    // Стіни, підлога, двері
    flatten(elev, w, b.x, b.y, b.w, b.h);
    const hh = b.type === 'temple' || b.type === 'manor' ? 1.7 : b.type === 'house' ? r.pick([1.2, 1.3, 1.4]) : 1.4;
    const col = r.pick(TONES[b.type] || TONES.house);
    const wallAt = (i, j) => { g.set(i, j, T.WALL); heights[j * w + i] = hh; tone[j * w + i] = col; };
    for (let j = b.y; j < b.y + b.h; j++) for (let i = b.x; i < b.x + b.w; i++) {
      const edge = i === b.x || j === b.y || i === b.x + b.w - 1 || j === b.y + b.h - 1;
      if (edge) wallAt(i, j); else g.set(i, j, T.FLOOR);
    }
    g.set(b.door.x, b.door.y, T.DOOR); heights[b.door.y * w + b.door.x] = 0;
    // Перегородка з дверима: передня й задня кімнати (у більших будинках)
    const noWin = new Set();
    const iw = b.w - 2, ih = b.h - 2;
    if (['house', 'inn', 'manor', 'guard', 'tavern'].includes(b.type) && r.chance(b.type === 'house' ? 0.7 : 0.5)) {
      const across = b.front === 'n' || b.front === 's'; // перегородка паралельно фасаду
      const depth = across ? ih : iw;
      if (depth >= 5 && (across ? iw : ih) >= 3) {
        const front = Math.ceil(depth * 0.55);
        if (across) {
          const py = b.front === 'n' ? b.y + 1 + front : b.y + b.h - 2 - front;
          for (let i = b.x + 1; i < b.x + b.w - 1; i++) wallAt(i, py);
          const dx = r.int(b.x + 1, b.x + b.w - 2);
          g.set(dx, py, T.DOOR); heights[py * w + dx] = 0;
          b.inner = { x: dx, y: py };
          for (const i of [b.x, b.x + b.w - 1]) for (let j = py - 1; j <= py + 1; j++) noWin.add(j * w + i);
        } else {
          const px = b.front === 'w' ? b.x + 1 + front : b.x + b.w - 2 - front;
          for (let j = b.y + 1; j < b.y + b.h - 1; j++) wallAt(px, j);
          const dy = r.int(b.y + 1, b.y + b.h - 2);
          g.set(px, dy, T.DOOR); heights[dy * w + px] = 0;
          b.inner = { x: px, y: dy };
          for (const j of [b.y, b.y + b.h - 1]) for (let i = px - 1; i <= px + 1; i++) noWin.add(j * w + i);
        }
      }
    }
    // Вікна: низька стіна зі склом через кожні 3 клітинки (не в кутах і не біля дверей)
    if (b.type !== 'warehouse') {
      for (let j = b.y; j < b.y + b.h; j++) for (let i = b.x; i < b.x + b.w; i++) {
        const top = j === b.y || j === b.y + b.h - 1, side = i === b.x || i === b.x + b.w - 1;
        if (top === side) continue; // кут або середина
        const k = top ? i - b.x : j - b.y;
        if (k % 3 !== 2 || k >= (top ? b.w : b.h) - 1) continue;
        if (Math.abs(i - b.door.x) + Math.abs(j - b.door.y) <= 1 || noWin.has(j * w + i) || g.get(i, j) !== T.WALL) continue;
        heights[j * w + i] = 0.45; win[j * w + i] = 1;
      }
    }
    furnish(b, g, pp, r);
    // Подвір'я: вивіска й ліхтар біля входу, квіти, бочки, дрова довкола
    const out = { n: [0, -1], s: [0, 1], w: [-1, 0], e: [1, 0] }[b.front];
    const sideCells = b.front === 'n' || b.front === 's' ? [[b.door.x - 1, b.door.y + out[1]], [b.door.x + 1, b.door.y + out[1]]] : [[b.door.x + out[0], b.door.y - 1], [b.door.x + out[0], b.door.y + 1]];
    if (r.chance(0.5)) [sideCells[0], sideCells[1]] = [sideCells[1], sideCells[0]];
    if (b.type !== 'house') pp.add('banner', ...sideCells[0]);
    else if (r.chance(0.4)) pp.add('flowers', ...sideCells[0]);
    if (r.chance(b.type === 'house' ? 0.35 : 0.7)) pp.add('torch', ...sideCells[1]);
    const yard = YARD[b.type] || YARD.house;
    for (let j = b.y - 1; j <= b.y + b.h; j++) for (let i = b.x - 1; i <= b.x + b.w; i++) {
      const ring = i === b.x - 1 || j === b.y - 1 || i === b.x + b.w || j === b.y + b.h;
      if (!ring || O(i, j) !== 0 || g.get(i, j) !== T.GRASS || !r.chance(0.2)) continue;
      pp.add(r.pick(yard), i, j);
    }
    if (b.type !== 'house') {
      const d = B[b.type];
      const name = d.names.filter((n) => !usedNames.has(n));
      const nm = name.length ? r.pick(name) : '';
      if (nm) usedNames.add(nm);
      areas.push({ type: b.type, label: `${d.icon} ${d.label}${nm ? ` «${nm}»` : ''}`, notes: d.notes.length ? r.pick(d.notes) : '', x: b.x, y: b.y, w: b.w, h: b.h });
    }
  }
  const houses = builds.filter((b) => b.type === 'house').length;
  if (houses) areas.push({ type: 'house', label: `🏠 Житлові будинки: ${houses}`, notes: 'Звичайні оселі містян: ліжка, скрині, столи, каміни.', x: 0, y: 0, w: 0, h: 0 });

  // Поля довкола (поза мурами / на околицях села)
  const fields = village ? 5 : big ? 6 : 4;
  for (let k = 0, made = 0; k < 80 && made < fields; k++) {
    const fw = r.int(6, 10), fh = r.int(4, 7);
    const x = r.int(1, w - fw - 2), y = r.int(1, h - fh - 2);
    const insideWalls = hasWalls && x + fw > 2 && x < w - 3 && y + fh > 2 && y < h - 3;
    if (insideWalls) continue;
    let ok = true;
    for (let j = y - 1; j <= y + fh && ok; j++) for (let i = x - 1; i <= x + fw; i++) if (O(i, j) !== 0) { ok = false; break; }
    if (!ok) continue;
    for (let j = y; j < y + fh; j++) for (let i = x; i < x + fw; i++) { setO(i, j, 6); if ((j - y) % 2 === 0) g.set(i, j, T.PATH); }
    made++;
  }

  // Сади, дерева й ліхтарі
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const o = O(x, y);
    if (o === 1 && (x + y) % 11 === 0 && (O(x + 1, y) === 5 || O(x - 1, y) === 5 || O(x, y + 1) === 5 || O(x, y - 1) === 5)) { pp.add('lantern', x, y); continue; }
    if (o !== 0 || g.get(x, y) !== T.GRASS) continue;
    let nearStreet = false, nearDoor = false;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      if (O(x + i, y + j) === 1 || O(x + i, y + j) === 2) nearStreet = true;
      if (g.get(x + i, y + j) === T.DOOR) nearDoor = true;
    }
    if (nearDoor) continue;
    const outside = hasWalls && (x < 2 || y < 2 || x > w - 3 || y > h - 3);
    const roll = r.next();
    if (!nearStreet && roll < (outside ? 0.1 : 0.05)) pp.add('tree', x, y, { v: r.int(0, 3), s: r.range(1.8, 2.8) });
    else if (roll < (outside ? 0.14 : 0.11)) pp.add(r.pick(['bush', 'bush', 'flowers', 'flowers', 'rock']), x, y);
  }
  // Кілька возів на головних вулицях
  for (let k = 0, c = 0; k < 40 && c < (big ? 4 : 2); k++) {
    const s = streets[r.int(0, Math.min(1, streets.length - 1))];
    const x = r.int(s.x, s.x + s.w - 1), y = r.int(s.y, s.y + s.h - 1);
    if (s.dir === 'h' && O(x, y) === 1 && O(x, y + 1) === 1 && (O(x, y - 1) === 5 || O(x, y + 2) === 5) && pp.add('cart', x, y, { w: 1, h: 2 })) c++;
  }

  // Вода — у низинах
  for (const i of river) elev[i] = Math.max(0, elev[i] - 0.5);
  const spawnY = hasWalls ? h - 2 : Math.min(h - 1, cy + 4);
  const spawn = { x: cx, y: village ? cy : spawnY };
  return {
    grid: g, props: pp.props, spawn, heights, tone, win, elev: roundElev(elev), areas,
    name: r.pick(CITY_NAMES), kind,
  };
}

/* ---------------- Обстава будинків ---------------- */
function furnish(b, g, pp, r) {
  const x0 = b.x + 1, y0 = b.y + 1, x1 = b.x + b.w - 2, y1 = b.y + b.h - 2;
  const iw = x1 - x0 + 1, ih = y1 - y0 + 1;
  // Клітинка всередині біля дверей — вільна, щоб можна було зайти
  const din = { x: clamp(b.door.x, x0, x1), y: clamp(b.door.y, y0, y1) };
  const near1 = (p, x, y) => p && Math.abs(x - p.x) + Math.abs(y - p.y) <= 1;
  const nearDoor = (x, y) => near1(din, x, y) || near1(b.inner, x, y);
  const edge = [];
  const center = [];
  const wallNear = (x, y) => DIRS4.some(([dx, dy]) => g.get(x + dx, y + dy) === T.WALL);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    if (nearDoor(x, y) || g.get(x, y) !== T.FLOOR) continue;
    (x === x0 || x === x1 || y === y0 || y === y1 || wallNear(x, y) ? edge : center).push({ x, y });
  }
  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = r.int(0, i); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  shuffle(edge); shuffle(center);
  // Задня стіна — навпроти дверей
  const back = { n: y1, s: y0, w: null, e: null }[b.front];
  const backCells = edge.filter((c) => (b.front === 'n' ? c.y === y1 : b.front === 's' ? c.y === y0 : b.front === 'w' ? c.x === x1 : c.x === x0));
  void back;
  const putEdge = (type, n = 1, extra = {}) => { let k = 0; for (const c of edge) { if (k >= n) break; if (pp.add(type, c.x, c.y, extra)) k++; } return k; };
  const putBack = (type, n = 1) => { let k = 0; for (const c of backCells) { if (k >= n) break; if (pp.add(type, c.x, c.y)) k++; } return k; };
  const putCenter = (type, n = 1, extra = {}) => { let k = 0; for (const c of center) { if (k >= n) break; if (pp.add(type, c.x, c.y, extra)) k++; } return k; };
  const tableWithChairs = (n = 1) => {
    let k = 0;
    for (const c of center) {
      if (k >= n) break;
      if (!pp.add('table', c.x, c.y)) continue;
      k++;
      for (const [dx, dy] of DIRS4) if (r.chance(0.65) && g.get(c.x + dx, c.y + dy) === T.FLOOR && !nearDoor(c.x + dx, c.y + dy)) pp.add('chair', c.x + dx, c.y + dy);
    }
  };
  switch (b.type) {
    case 'tavern': case 'inn': {
      putBack('barrel', 2);
      putEdge('fireplace');
      tableWithChairs(b.type === 'tavern' ? Math.max(2, Math.floor(iw * ih / 9)) : 2);
      if (b.type === 'inn') putEdge('bed', Math.max(2, Math.floor(iw / 2)));
      putEdge('barrel', 1); putEdge('shelf', 1);
      break;
    }
    case 'temple': case 'chapel': {
      putBack('altar');
      putBack('candles', 2);
      if (b.type === 'temple') { putEdge('banner', 2); putEdge('statue', 2); putCenter('pillar', Math.min(6, Math.floor(iw * ih / 8))); }
      else putEdge('candles', 1);
      break;
    }
    case 'smithy': putCenter('anvil'); putEdge('stove'); putEdge('weapons', 2); putEdge('barrel'); putEdge('crate'); break;
    case 'shop': putBack('shelf', 3); putCenter('counter'); putEdge('crate', 2); putEdge('sack'); putEdge('chest'); break;
    case 'guard': putEdge('weapons', 2); putEdge('banner'); tableWithChairs(1); putEdge('bed', 2); putEdge('chest'); break;
    case 'warehouse': {
      for (const c of [...edge, ...center]) if (r.chance(0.55)) pp.add(r.pick(['crate', 'crate', 'barrel', 'sack']), c.x, c.y);
      break;
    }
    case 'alchemist': putCenter('cauldron'); putBack('shelf', 2); putEdge('candles'); putEdge('table'); putEdge('crate'); break;
    case 'manor': putEdge('fireplace'); tableWithChairs(2); putEdge('bed', 2); putBack('shelf', 2); putEdge('statue'); putEdge('chest', 2); putEdge('banner', 2); break;
    case 'library': putEdge('shelf', Math.max(4, Math.floor(edge.length * 0.6))); tableWithChairs(2); putEdge('candles', 2); break;
    default: { // житло
      putEdge('bed');
      putEdge('chest');
      if (r.chance(0.6)) putEdge('fireplace');
      if (iw >= 3 && ih >= 3) tableWithChairs(1);
      putEdge(r.pick(['barrel', 'sack', 'crate', 'shelf']));
    }
  }
}
