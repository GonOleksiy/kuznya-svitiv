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
    furnish(b, g, pp, r, (x, y) => win[y * w + x] === 1);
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

/* ---------------- Обстава будинків ----------------
   Будинок ділиться на кімнати (перегородка → передня й задня), і кожна кімната має роль: світлиця з кухнею, спальня,
   зала таверни, кухня, казарма… Меблі стоять «як у житті»: ліжко 1×2 головою до стіни, біля нього тумба зі свічкою
   й скриня в ногах; стіл посередині, стільці обличчям до нього, а на стільниці — миски, кухлі, свічки (on: true);
   шафи, полиці й камін — під глухими стінами, не перед вікнами; прохід від дверей лишається вільним. */
const DV = { n: [0, -1], s: [0, 1], w: [-1, 0], e: [1, 0] };
const OPP = { n: 's', s: 'n', w: 'e', e: 'w' };
const SIDES = ['n', 's', 'w', 'e'];
const FOOD = ['kk_plate_food_a', 'kk_plate_food_b', 'kk_plate', 'q_mug', 'q_mug', 'kk_bottle_a_brown', 'q_pot_1'];
const STUDY = ['q_book_stack_1', 'q_scroll_1', 'kk_candle_lit', 'q_book_stack_1', 'q_potion_2'];
const BOTTLES = ['kk_bottle_a_brown', 'kk_bottle_b_green', 'kk_bottle_a_labeled_green', 'kk_bottle_c_brown', 'q_potion_1', 'q_potion_2'];

function furnish(b, g, pp, r, isWin) {
  const X0 = b.x + 1, Y0 = b.y + 1, X1 = b.x + b.w - 2, Y1 = b.y + b.h - 2;
  // ── Кімнати ──
  let rooms = [{ x0: X0, y0: Y0, x1: X1, y1: Y1, front: true }];
  if (b.inner) {
    const { x: px, y: py } = b.inner;
    let a, c;
    if (b.front === 'n' || b.front === 's') { a = { x0: X0, y0: Y0, x1: X1, y1: py - 1 }; c = { x0: X0, y0: py + 1, x1: X1, y1: Y1 }; }
    else { a = { x0: X0, y0: Y0, x1: px - 1, y1: Y1 }; c = { x0: px + 1, y0: Y0, x1: X1, y1: Y1 }; }
    const aFront = b.front === 'n' || b.front === 'w';
    rooms = aFront ? [{ ...a, front: true }, c] : [{ ...c, front: true }, a];
  }
  for (const R of rooms) { R.w = R.x1 - R.x0 + 1; R.h = R.y1 - R.y0 + 1; R.cx = (R.x0 + R.x1) / 2; R.cy = (R.y0 + R.y1) / 2; }
  const inR = (R, x, y) => x >= R.x0 && x <= R.x1 && y >= R.y0 && y <= R.y1;

  // ── Вільний прохід: клітинки біля дверей і стежка від входу до внутрішніх дверей ──
  const res = new Set();
  const K = (x, y) => `${x},${y}`;
  const doors = [b.door, b.inner].filter(Boolean);
  const inside = (d) => DIRS4.map(([dx, dy]) => ({ x: d.x + dx, y: d.y + dy })).filter((c) => c.x >= X0 && c.x <= X1 && c.y >= Y0 && c.y <= Y1 && g.get(c.x, c.y) === T.FLOOR);
  for (const d of doors) for (const c of inside(d)) {
    res.add(K(c.x, c.y));
    const dx = c.x - d.x, dy = c.y - d.y;
    if (g.get(c.x + dx, c.y + dy) === T.FLOOR) res.add(K(c.x + dx, c.y + dy)); // ще крок углиб
  }
  if (b.inner) {
    const a = inside(b.door).find((c) => inR(rooms[0], c.x, c.y)), z = inside(b.inner).find((c) => inR(rooms[0], c.x, c.y));
    if (a && z) {
      for (let x = Math.min(a.x, z.x); x <= Math.max(a.x, z.x); x++) res.add(K(x, a.y));
      for (let y = Math.min(a.y, z.y); y <= Math.max(a.y, z.y); y++) res.add(K(z.x, y));
    }
  }
  const floorOk = (x, y) => g.get(x, y) === T.FLOOR && !res.has(K(x, y));
  const fits = (x, y, w = 1, h = 1) => {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (!floorOk(i, j)) return false;
    return pp.free(x, y, w, h);
  };
  const put = (type, x, y, extra = {}) => fits(x, y, extra.w || 1, extra.h || 1) && pp.add(type, x, y, extra);
  const obj = (m, x, y, extra = {}) => put('obj', x, y, { m, ...extra });
  // Дрібниця на поверхні (не займає клітинку)
  const onTop = (m, fx, fz) => pp.props.push({ type: 'obj', m, x: Math.floor(fx), y: Math.floor(fz), fx: +fx.toFixed(2), fz: +fz.toFixed(2), on: true });
  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = r.int(0, i); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const wallAt = (x, y) => g.get(x, y) === T.WALL;

  // Місця під стіною в кімнаті: { x, y, d — бік зі стіною, win — там вікно, corner — кут, far — відстань від входу }
  const slots = (R) => {
    const out = [];
    for (let y = R.y0; y <= R.y1; y++) for (let x = R.x0; x <= R.x1; x++) for (const d of SIDES) {
      const [dx, dy] = DV[d];
      if (!wallAt(x + dx, y + dy)) continue;
      const walls = SIDES.filter((s) => wallAt(x + DV[s][0], y + DV[s][1])).length;
      out.push({ x, y, d, win: isWin(x + dx, y + dy), corner: walls >= 2, far: Math.hypot(x - b.door.x, y - b.door.y) });
    }
    return shuffle(out);
  };
  // Предмет під стіною обличчям до кімнати; tall — не ставити перед вікном
  const atWall = (R, type, { tall = false, corner = null, n = 1, m = null, far = false, extra = {} } = {}) => {
    const list = slots(R).filter((s) => !(tall && s.win) && (corner == null || s.corner === corner));
    if (far) list.sort((a, c) => c.far - a.far);
    let k = 0;
    for (const s of list) {
      if (k >= n) break;
      const ex = { face: OPP[s.d], ...extra };
      if (type === 'obj') { ex.m = typeof m === 'function' ? m() : m; ex.hug = true; }
      if (put(type, s.x, s.y, ex)) k++;
    }
    return k;
  };
  // Ліжко 1×2 головою до стіни (краще в кутку, подалі від дверей), тумба біля голови, скриня в ногах
  const bed = (R, { stand = true, chest = 0.6 } = {}) => {
    const list = slots(R).sort((a, c) => (c.corner - a.corner) || (c.far - a.far));
    for (const s of list) {
      const f = OPP[s.d], [fx, fy] = DV[f];
      const x = fx < 0 ? s.x - 1 : s.x, y = fy < 0 ? s.y - 1 : s.y;
      const w = fx ? 2 : 1, h = fy ? 2 : 1;
      if (!inR(R, s.x + fx, s.y + fy) || !put('bed', x, y, { w, h, face: f })) continue;
      if (stand) { // тумба поруч з узголів'ям, уздовж тієї ж стіни
        for (const [ax, ay] of fx ? [[0, 1], [0, -1]] : [[1, 0], [-1, 0]]) {
          if (obj('q_nightstand_shelf', s.x + ax, s.y + ay, { face: f, hug: true })) {
            onTop(r.pick(['kk_candle_lit', 'kk_candle_melted', 'q_book_stack_1']), s.x + ax + 0.5, s.y + ay + 0.5);
            break;
          }
        }
      }
      if (r.chance(chest)) put('chest', s.x + fx * 2, s.y + fy * 2, { face: f });
      return true;
    }
    return false;
  };
  // Стіл зі стільцями обличчям до нього; size — довжина (1…4). Повертає прямокутник столу
  const tableSet = (R, { size = 0, items = FOOD, chairs = 0.8 } = {}) => {
    const len = size || (Math.max(R.w, R.h) >= 6 ? 3 : Math.max(R.w, R.h) >= 4 ? 2 : 1);
    const horiz = R.w >= R.h;
    const w = horiz ? len : 1, h = horiz ? 1 : len;
    const cands = [];
    for (let y = R.y0 + 1; y + h - 1 <= R.y1 - 1; y++) for (let x = R.x0 + 1; x + w - 1 <= R.x1 - 1; x++) {
      cands.push({ x, y, k: Math.hypot(x + w / 2 - 0.5 - R.cx, y + h / 2 - 0.5 - R.cy) + r.next() * 0.6 });
    }
    if (!cands.length) { atWall(R, 'table', { corner: false }); return null; } // мала кімната — стіл під стіною
    cands.sort((a, c) => a.k - c.k);
    for (const c of cands) {
      if (!put('table', c.x, c.y, w > 1 || h > 1 ? { w, h } : {})) continue;
      // Стільці по довгих боках (і по торцях, якщо стіл короткий)
      const ring = [];
      for (let i = 0; i < len; i++) {
        if (horiz) ring.push([c.x + i, c.y - 1, 's'], [c.x + i, c.y + 1, 'n']);
        else ring.push([c.x - 1, c.y + i, 'e'], [c.x + 1, c.y + i, 'w']);
      }
      if (len <= 2) {
        if (horiz) ring.push([c.x - 1, c.y, 'e'], [c.x + w, c.y, 'w']);
        else ring.push([c.x, c.y - 1, 's'], [c.x, c.y + h, 'n']);
      }
      for (const [x, y, f] of ring) if (r.chance(chairs)) put('chair', x, y, { face: f });
      // Дрібниці на стільниці
      if (items.length) {
        const n = Math.max(1, Math.round(len * r.range(1, 2.2)));
        for (let i = 0; i < n; i++) {
          const fx = c.x + (horiz ? r.range(0.25, len - 0.25) : r.range(0.3, 0.7));
          const fz = c.y + (horiz ? r.range(0.3, 0.7) : r.range(0.25, len - 0.25));
          onTop(r.pick(items), fx, fz);
        }
        if (r.chance(0.6)) onTop('kk_candle_lit', c.x + w / 2, c.y + h / 2);
      }
      return { x: c.x, y: c.y, w, h };
    }
    return null;
  };
  const rug = (R, at) => { // килим під столом або посеред кімнати (лише малюнок на підлозі)
    const x = at ? at.x - 1 : Math.round(R.cx) - 1, y = at ? at.y - 1 : Math.round(R.cy) - 1;
    const w = at ? at.w + 2 : 3, h = at ? at.h + 2 : 2;
    if (x >= R.x0 && y >= R.y0 && x + w - 1 <= R.x1 && y + h - 1 <= R.y1) pp.props.push({ type: 'rug', x, y, w, h });
  };
  const clutter = (R, list, n) => atWall(R, 'obj', { n, m: () => r.pick(list) }); // дрібне під стінами
  const stuff = (R, types, n) => { let k = 0; for (let i = 0; i < n * 3 && k < n; i++) k += atWall(R, r.pick(types), { corner: r.chance(0.6) ? true : null }); return k; };
  const area = (R) => R.w * R.h;
  const backOf = { n: 's', s: 'n', w: 'e', e: 'w' }[b.front]; // бік задньої стіни

  // ── Ролі кімнат ──
  const living = (R, { fire = true } = {}) => { // світлиця з кухнею
    if (fire) atWall(R, r.chance(0.7) ? 'fireplace' : 'stove', { tall: true, far: true });
    const t = tableSet(R, { items: FOOD });
    if (t && area(R) >= 16 && r.chance(0.5)) rug(R, t);
    atWall(R, 'obj', { tall: true, m: () => r.pick(['q_cabinet', 'q_shelf_arch', 'q_cabinet']) });
    clutter(R, ['q_bucket_wooden_1', 'q_barrel_apples', 'q_vase_2', 'q_farmcrate_apple'], r.int(1, 2));
    stuff(R, ['barrel', 'sack', 'crate'], r.int(1, 2));
  };
  const bedroom = (R, beds = 1) => {
    for (let i = 0; i < beds; i++) bed(R, { chest: beds > 2 ? 0.3 : 0.6 });
    atWall(R, 'obj', { tall: true, m: () => r.pick(['q_cabinet', 'q_bookcase_2', 'q_cabinet']) });
    if (beds <= 2 && area(R) >= 9) rug(R);
    if (r.chance(0.5)) clutter(R, ['q_vase_4', 'q_bucket_wooden_1', 'q_bookstand'], 1);
  };
  const cottage = (R) => { // одна кімната: ліжко в кутку, вогнище, стіл, скриня
    bed(R);
    atWall(R, r.chance(0.6) ? 'fireplace' : 'stove', { tall: true });
    tableSet(R, { size: 1, items: FOOD, chairs: 0.6 });
    if (r.chance(0.6)) atWall(R, 'obj', { tall: true, m: 'q_cabinet' });
    stuff(R, ['barrel', 'sack', 'crate', 'chest'], r.int(1, 2));
  };
  const hall = (R) => { // зала таверни: шинквас уздовж задньої стіни, за ним бочки й полиці з пляшками
    const horiz = backOf === 'n' || backOf === 's';
    const len = Math.min(4, (horiz ? R.w : R.h) - 2);
    if (len >= 2) {
      const wallLine = backOf === 'n' ? R.y0 : backOf === 's' ? R.y1 : backOf === 'w' ? R.x0 : R.x1;
      const inward = backOf === 'n' || backOf === 'w' ? 1 : -1;
      const along0 = horiz ? R.x0 + r.int(0, Math.max(0, R.w - len - 1)) : R.y0 + r.int(0, Math.max(0, R.h - len - 1));
      const cx = horiz ? along0 : wallLine + inward, cy = horiz ? wallLine + inward : along0;
      if (put('counter', cx, cy, horiz ? { w: len, h: 1 } : { w: 1, h: len })) {
        for (let i = 0; i < len; i++) {
          const bx = horiz ? cx + i : wallLine, by = horiz ? wallLine : cy + i;
          if (i % 2) put('barrel', bx, by);
          else obj(r.pick(['q_shelf_small_bottles', 'q_cabinet', 'q_shelf_arch']), bx, by, { face: OPP[backOf], hug: true });
          onTop(r.pick(['q_mug', 'q_mug', 'kk_bottle_a_brown', 'kk_plate']), (horiz ? cx + i : cx) + 0.5, (horiz ? cy : cy + i) + 0.5);
        }
      }
    }
    atWall(R, 'fireplace', { tall: true, far: true });
    const n = Math.max(1, Math.floor(area(R) / 12));
    for (let i = 0; i < n; i++) tableSet(R, { size: r.pick([1, 2, 2]), items: ['q_mug', 'q_mug', 'kk_plate_food_a', 'kk_bottle_a_brown', 'kk_plate_food_b'] });
    stuff(R, ['barrel', 'barrel'], 1);
  };
  const kitchen = (R) => {
    atWall(R, 'stove', { tall: true });
    atWall(R, 'obj', { tall: true, n: 2, m: () => r.pick(['q_cabinet', 'q_shelf_arch']) });
    tableSet(R, { size: 2, items: ['kk_plate_food_a', 'kk_plate_food_b', 'kk_plate_stack', 'q_pot_1', 'q_bucket_metal'], chairs: 0.2 });
    stuff(R, ['barrel', 'sack', 'crate'], r.int(2, 4));
    clutter(R, ['q_barrel_apples', 'q_bucket_wooden_1', 'q_farmcrate_apple'], 1);
  };
  const barracks = (R) => {
    for (let i = 0; i < 6; i++) bed(R, { stand: false, chest: 0.8 });
    atWall(R, 'weapons', { tall: true });
  };

  // ── Що в якій будівлі ──
  const [A, Bk] = rooms;
  switch (b.type) {
    case 'tavern':
      hall(A);
      if (Bk) kitchen(Bk); else stuff(A, ['barrel', 'crate'], 2);
      break;
    case 'inn':
      hall(A);
      if (Bk) { for (let i = 0; i < 6; i++) bed(Bk, { chest: 0.3 }); } else bedroom(A, 2);
      break;
    case 'manor': {
      atWall(A, 'fireplace', { tall: true, far: true });
      const t = tableSet(A, { size: Math.max(2, Math.min(4, Math.max(A.w, A.h) - 3)), items: FOOD, chairs: 0.95 });
      if (t) rug(A, t);
      atWall(A, 'statue', { corner: true, n: 2 });
      atWall(A, 'banner', { n: 2 });
      atWall(A, 'obj', { tall: true, m: 'q_bookcase_2' });
      if (Bk) { bedroom(Bk, 1); atWall(Bk, 'obj', { tall: true, m: 'q_bookcase_2' }); atWall(Bk, 'chest'); }
      else bed(A);
      break;
    }
    case 'guard':
      tableSet(A, { size: 2, items: ['q_mug', 'q_scroll_1', 'kk_candle_lit', 'q_book_stack_1'] });
      atWall(A, 'weapons', { tall: true, n: 2 });
      atWall(A, 'banner');
      atWall(A, 'obj', { tall: true, m: 'q_weaponstand' });
      atWall(A, 'chest', { corner: true });
      if (Bk) barracks(Bk); else for (let i = 0; i < 2; i++) bed(A, { stand: false });
      break;
    case 'temple': case 'chapel': {
      // Вівтар біля задньої стіни, лави рядами обличчям до нього, прохід посередині
      const altarSlots = slots(A).filter((s) => s.d === backOf).sort((a, c) => Math.abs(a.x - A.cx) + Math.abs(a.y - A.cy) - Math.abs(c.x - A.cx) - Math.abs(c.y - A.cy));
      for (const s of altarSlots) if (put('altar', s.x, s.y, { face: b.front })) break;
      atWall(A, 'candles', { n: 2, far: true });
      const horiz = backOf === 'n' || backOf === 's'; // лави вздовж x
      const lo = horiz ? A.x0 : A.y0, hi = horiz ? A.x1 : A.y1;
      const mid = Math.round((lo + hi) / 2);
      const step = backOf === 'n' || backOf === 'w' ? 1 : -1;
      let row = horiz ? (backOf === 'n' ? A.y0 + 2 : A.y1 - 2) : (backOf === 'w' ? A.x0 + 2 : A.x1 - 2);
      for (let k = 0; k < 6; k++, row += step * 2) {
        if (horiz ? row < A.y0 + 1 || row > A.y1 - 1 : row < A.x0 + 1 || row > A.x1 - 1) break;
        for (const [a0, a1] of [[lo, mid - 1], [mid + 1, hi]]) {
          for (let p = a0; p + 1 <= a1; p += 2) {
            if (horiz) obj('q_bench', p, row, { w: 2, h: 1, face: b.front });
            else obj('q_bench', row, p, { w: 1, h: 2, face: b.front });
          }
        }
      }
      if (b.type === 'temple') { atWall(A, 'banner', { n: 2 }); atWall(A, 'statue', { corner: true, n: 2 }); }
      if (Bk) { tableSet(Bk, { size: 1, items: STUDY, chairs: 0.5 }); bed(Bk); atWall(Bk, 'obj', { tall: true, m: 'q_bookcase_2' }); }
      break;
    }
    case 'smithy':
      atWall(A, 'stove', { tall: true, far: true });
      put('anvil', Math.round(A.cx), Math.round(A.cy));
      atWall(A, 'obj', { m: () => r.pick(['ks_workbench', 'q_workbench', 'ks_workbench_grind']), n: 2 });
      atWall(A, 'weapons', { tall: true, n: 2 });
      stuff(A, ['barrel', 'crate', 'log'], 2);
      clutter(A, ['q_bucket_metal', 'q_bucket_wooden_1'], 1);
      break;
    case 'shop':
      atWall(A, 'shelf', { tall: true, n: 3, far: true });
      tableSet(A, { size: 2, items: ['q_vase_4', 'q_book_stack_1', 'kk_bottle_b_green', 'q_pot_1', 'q_scroll_2'], chairs: 0 });
      stuff(A, ['crate', 'sack', 'barrel', 'chest'], 3);
      clutter(A, ['q_vase_2', 'q_barrel_apples', 'q_farmcrate_apple'], 2);
      break;
    case 'alchemist':
      put('cauldron', Math.round(A.cx), Math.round(A.cy));
      atWall(A, 'obj', { tall: true, n: 2, m: 'q_shelf_small_bottles' });
      atWall(A, 'obj', { tall: true, m: 'q_bookcase_2' });
      tableSet(A, { size: 2, items: BOTTLES, chairs: 0.3 });
      atWall(A, 'obj', { m: 'q_bookstand' });
      stuff(A, ['crate', 'barrel'], 1);
      break;
    case 'library':
      atWall(A, 'obj', { tall: true, n: Math.max(4, Math.floor((A.w + A.h) * 0.7)), m: () => r.pick(['q_bookcase_2', 'q_bookcase_2', 'q_shelf_arch']) });
      for (let i = 0; i < 2; i++) tableSet(A, { size: 2, items: STUDY, chairs: 0.7 });
      atWall(A, 'obj', { m: 'q_bookstand' });
      atWall(A, 'candles', { n: 2 });
      break;
    case 'warehouse':
      // Ряди штабелів із проходами між ними
      for (let y = A.y0; y <= A.y1; y++) for (let x = A.x0; x <= A.x1; x++) {
        const aisle = (b.front === 'n' || b.front === 's') ? (x - A.x0) % 3 === 1 : (y - A.y0) % 3 === 1;
        if (!aisle && r.chance(0.7)) put(r.pick(['crate', 'crate', 'barrel', 'sack']), x, y);
      }
      break;
    default: // житло
      if (Bk) {
        living(A);
        bedroom(Bk, area(Bk) >= 12 && r.chance(0.6) ? 2 : 1);
      } else if (area(A) >= 20) {
        // Велика кімната без перегородки: спальний куток подалі від дверей + світлиця
        bed(A);
        if (r.chance(0.5)) bed(A, { stand: false });
        living(A);
      } else cottage(A);
  }
}
