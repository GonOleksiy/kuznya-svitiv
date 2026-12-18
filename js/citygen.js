// 🏰 Генератор великих поселень (село, містечко, місто, столиця) і рельєфу.
// Видає те саме, що й інші генератори: сітку, предмети, точку появи — плюс висоти рельєфу (elev),
// висоти стін (heights) і список будівель (areas) для вкладки «Місто».
import { T, Grid, propPlacer, grove } from './mapgen.js';
import { roomKit, K, OPP, FOOD, STUDY, BOTTLES } from './roomkit.js';
import { dress } from './dress.js';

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
// Круглі будівлі (вежі): стіни по колу, конічний дах
Object.assign(B, {
  tower: { icon: '🔮', label: 'Вежа мага', area: 36, round: true,
    names: ['Зоряний шпиль', 'Сива вежа', 'Око бурі', 'Срібний кристал', 'Тиха обсерваторія'],
    notes: ['Маг рідко виходить — але купує дивні інгредієнти й платить золотом.', 'Нагорі телескоп; кажуть, маг бачить звідти інші світи.', 'Двері відчиняються лише тим, хто назве пароль.', 'Учень мага зник тиждень тому — ніхто не шукає.'] },
  watch: { icon: '🗼', label: 'Сторожова вежа', area: 25, round: true,
    names: [],
    notes: ['Вартові стежать за дорогою й подають сигнал вогнем.', 'Нагорі — дзвін тривоги.', 'Варта тут нудьгує й охоче бере хабарі.'] },
});
// 🎯 Призначення поселення: заради чого його збудували. Обирається з місцевості (річка, пагорби, перехрестя доріг)
// і визначає, які будівлі й місця в ньому будуть. Так і в історії: міста виростали біля бродів і перехресть (торгівля),
// біля руди (копальні), лісу (лісопилки), родючих полів, кордонів (фортеці) чи святинь (прощі).
export const PURPOSES = {
  trade: { icon: '⚖️', label: 'Торгове', add: ['shop', 'inn', 'warehouse', 'shop', 'tavern', 'shop'],
    why: ['стоїть на перехресті торгових шляхів', 'сюди сходяться дороги з чотирьох сторін світу'],
    notes: 'Великий ринок, заїзди й склади; на околиці стають табором каравани. Тут купують і продають усе — і чутки теж.' },
  port: { icon: '⚓', label: 'Річкова пристань', river: true, add: ['warehouse', 'tavern', 'warehouse', 'shop', 'inn'],
    why: ['виросло біля зручної пристані на річці', 'стоїть там, де річка стає судноплавною'],
    notes: 'Причали з бочками й ящиками, склади над водою, корчми для човнярів. Контрабанда пливе вночі.' },
  craft: { icon: '⚒️', label: 'Ремісниче', add: ['smithy', 'warehouse', 'smithy', 'shop', 'alchemist'],
    why: ['славиться своїми майстрами', 'тут працюють цехи ковалів, гончарів і чинбарів'],
    notes: 'Ремісничий квартал біля брами й річки: кузні, майстерні, дровітні, чани чинбарів. Цехи ревно бережуть свої таємниці.' },
  mining: { icon: '⛏️', label: 'Гірниче', add: ['smithy', 'tavern', 'guard', 'warehouse', 'smithy'],
    why: ['виросло біля рудних жил у пагорбах', 'стоїть біля копальні, що годує всю округу'],
    notes: 'Копальня в пагорбі з возиками руди, кузні й плавильні. Гірники розповідають, що в глибині чути стукіт — хоч там уже ніхто не копає.' },
  farm: { icon: '🌾', label: 'Хліборобське', add: ['warehouse', 'inn', 'chapel'],
    why: ['оточене родючими полями', 'годує хлібом увесь край'],
    notes: 'Широкі поля, тік зі скиртами сіна, комори з зерном. Свято врожаю — головна подія року.' },
  lumber: { icon: '🪓', label: 'Лісорубне', add: ['warehouse', 'smithy', 'tavern'],
    why: ['стоїть на краю великого лісу', 'живе з лісу: деревина йде річкою й шляхами'],
    notes: 'Лісопилка з горами колод, гаї довкола. У лісі за містом лісоруби бачать вогники.' },
  fort: { icon: '🛡️', label: 'Прикордонна фортеця', walls: true, add: ['guard', 'guard', 'smithy', 'watch', 'watch'],
    why: ['стереже кордон', 'збудоване як твердиня на шляху ворогів'],
    notes: 'Мури, вежі зі стрілометами, плац для муштри й казарми. Комендант не довіряє чужинцям.' },
  pilgrim: { icon: '⛪', label: 'Паломницьке', add: ['temple', 'inn', 'chapel', 'shop', 'inn'],
    why: ['виросло довкола давньої святині', 'сюди йдуть прочани до чудотворного вівтаря'],
    notes: 'Храм на головній площі, заїзди для прочан, старий цвинтар. Святиня приваблює і вірних, і шахраїв.' },
};
// Яке призначення пасує місцевості: вага кожного варіанта
function choosePurpose(r, kind, hasRiver, relief, walls) {
  const village = kind === 'village', big = kind === 'city' || kind === 'capital';
  const wt = {
    trade: 1.5 + (big ? 2.5 : kind === 'town' ? 1 : 0) + (hasRiver ? 0.5 : 0),
    port: hasRiver ? (village ? 1.2 : 3) : 0,
    craft: village ? 0.4 : 1.8,
    mining: relief === 'mountains' ? 5 : relief === 'hills' ? 2 : 0,
    farm: (village ? 4 : kind === 'town' ? 1.6 : 0.3) + (relief === 'flat' ? 2 : 0),
    lumber: village ? 2.5 : kind === 'town' ? 1.2 : 0.3,
    fort: (walls ? 1.5 : 0.4) + (relief === 'mountains' ? 1 : 0),
    pilgrim: 1,
  };
  let sum = 0;
  for (const v of Object.values(wt)) sum += v;
  let x = r.next() * sum;
  for (const [k, v] of Object.entries(wt)) { x -= v; if (x <= 0 && v > 0) return k; }
  return 'trade';
}
const SPECIALS = {
  village: ['tavern', 'smithy', 'chapel', 'shop', 'watch'],
  town: ['tavern', 'temple', 'smithy', 'shop', 'shop', 'guard', 'inn', 'alchemist', 'warehouse', 'tower', 'watch'],
  city: ['tavern', 'temple', 'smithy', 'shop', 'shop', 'guard', 'inn', 'alchemist', 'warehouse', 'tavern', 'manor', 'library', 'smithy', 'shop', 'warehouse', 'tower', 'watch', 'watch'],
  capital: ['tavern', 'temple', 'smithy', 'shop', 'shop', 'guard', 'inn', 'alchemist', 'warehouse', 'tavern', 'manor', 'library', 'smithy',
    'shop', 'warehouse', 'guard', 'tavern', 'manor', 'shop', 'inn', 'chapel', 'tower', 'tower', 'watch', 'watch'],
};

// Особливі «кольори» стін, які 3D малює інакше: частокіл і дерев'яна вежа
export const PALISADE_TONE = 0x6b4a2c, WOODTOWER_TONE = 0x7a5634, ROCK_TONE = 0x7d746b;
// Кольори стін будівель: тиньк, побілка, дерево, пісковик, цегла, камінь
const TONES = {
  house: [0xe8d9b8, 0xf0ece2, 0xa27a56, 0xd2b07e, 0xb8664c, 0xa8a49c, 0xe0c9a0],
  tavern: [0xa27a56, 0x8f6744, 0xe8d9b8], inn: [0xe8d9b8, 0xa27a56, 0xd2b07e],
  temple: [0xece8de, 0xdcd6c8], chapel: [0xece8de, 0xe8d9b8], manor: [0xe4d4b0, 0xb8664c, 0xece8de],
  library: [0xa8a49c, 0xd2b07e], guard: [0x8e8a82, 0x9c968c], warehouse: [0x8f6744, 0x7c6248],
  smithy: [0x77726c, 0x8e8a82], shop: [0xe8d9b8, 0xd2b07e, 0xb8664c, 0xf0ece2], alchemist: [0x9aa08a, 0xa8a49c],
  tower: [0x9c968c, 0x8a8f9c, 0xb0a890, 0x7f8a96], watch: [0x8e8a82, 0x9c968c, 0xa8a49c],
};

// ⭕ Кругла споруда: клітинки в колі радіуса r навколо (cx, cy). solid — суцільна (вежа муру, башточка),
// інакше — стіна по краю й підлога всередині. Записує в round (як малювати 3D) і повертає клітинки
export function roundCells(cx, cy, r, w, h) {
  const inside = (x, y) => Math.hypot(x + 0.5 - cx, y + 0.5 - cy) <= r;
  const out = [];
  for (let y = Math.floor(cy - r - 1); y <= Math.ceil(cy + r); y++) for (let x = Math.floor(cx - r - 1); x <= Math.ceil(cx + r); x++) {
    if (x < 0 || y < 0 || x >= w || y >= h || !inside(x, y)) continue;
    const edge = !inside(x + 1, y) || !inside(x - 1, y) || !inside(x, y + 1) || !inside(x, y - 1);
    out.push({ x, y, edge });
  }
  return out;
}
// Що лежить біля будівель
const YARD = {
  house: ['flowers', 'flowers', 'bush', 'barrel', 'log', 'crate', 'sack'],
  tavern: ['barrel', 'barrel', 'crate', 'sack'], inn: ['barrel', 'crate', 'sack', 'flowers'],
  smithy: ['log', 'log', 'barrel', 'rock', 'crate'], warehouse: ['crate', 'crate', 'barrel', 'sack', 'log'],
  temple: ['flowers', 'bush', 'candles'], chapel: ['flowers', 'grave', 'bush'], manor: ['flowers', 'bush', 'statue'],
  alchemist: ['flowers', 'mushroom', 'barrel'], guard: ['weapons', 'barrel', 'crate'], shop: ['crate', 'barrel', 'sack', 'flowers'],
};

// Предмети з наборів моделей (паркани, городина, сіно, лави)
const OBJ = (pp, m, x, y, rot = 0, w = 1, h = 1) => pp.add('obj', x, y, { m, rot, w, h });
const CROPS = ['kn_crops_wheatstageb', 'kn_crops_cornstaged', 'kn_crop_pumpkin', 'kn_crop_melon'];
// Паркан по краях прямокутника [x0..x1]×[y0..y1], крім боку skip ('n'|'s'|'w'|'e'); посередині одного боку — хвіртка.
// Секції по 2 клітинки; непарний залишок закриває секція, що трохи заходить на сусідню (без проміжків)
function fenceRect(pp, r, x0, y0, x1, y1, skip, model) {
  const gate = r.pick(['n', 's', 'w', 'e'].filter((d) => d !== skip));
  const run = (a0, a1, side, put) => {
    if (side === skip || a1 - a0 < 1) return;
    const starts = [];
    for (let a = a0; a + 1 <= a1; a += 2) starts.push(a);
    if ((a1 - a0 + 1) % 2) starts.push(a1 - 1);
    const g = side === gate ? starts[Math.floor(starts.length / 2)] : null;
    for (const a of starts) if (a !== g) put(a);
  };
  const push = (x, y, rot) => pp.props.push({ type: 'obj', m: model, x, y, rot, w: rot ? 1 : 2, h: rot ? 2 : 1 });
  run(x0, x1, 'n', (a) => push(a, y0, 0));
  run(x0, x1, 's', (a) => push(a, y1, 0));
  run(y0 + 1, y1 - 1, 'w', (a) => push(x0, a, 1));
  run(y0 + 1, y1 - 1, 'e', (a) => push(x1, a, 1));
  // Клітинки паркану зайняті
  for (let x = x0; x <= x1; x++) for (const y of [y0, y1]) pp.free(x, y) && pp.add('_', x, y);
  for (let y = y0; y <= y1; y++) for (const x of [x0, x1]) pp.free(x, y) && pp.add('_', x, y);
  pp.props.splice(0, pp.props.length, ...pp.props.filter((p) => p.type !== '_'));
}

/* ---------------- Поселення ---------------- */
export function genCity(w, h, r, opts = {}) {
  const kind = CITY_SIZE[opts.kind] ? opts.kind : 'town';
  const big = kind === 'city' || kind === 'capital';
  const village = kind === 'village';
  const hasRiver = opts.river ?? r.chance(0.5);
  // 🎯 Мета поселення: обирає сама місцевість (або майстер)
  let purpose = PURPOSES[opts.purpose] ? opts.purpose : choosePurpose(r, kind, hasRiver, opts.relief || 'hills', opts.walls ?? big);
  if (PURPOSES[purpose].river && !hasRiver) purpose = 'trade';
  const P = PURPOSES[purpose];
  const hasWalls = (opts.walls ?? big) || !!P.walls;
  // Мури як у давнину: села й містечка — частокіл із дерев'яними вежами, міста — камінь
  const wallType = opts.wallType === 'wood' || opts.wallType === 'stone' ? opts.wallType : big ? 'stone' : 'wood';
  const g = new Grid(w, h, T.GRASS);
  const pp = propPlacer(g);
  const heights = new Array(w * h).fill(0);
  const tone = new Array(w * h).fill(0); // колір стін (0 — як у стилю карти)
  const win = new Array(w * h).fill(0);  // 1 — вікно (низька стіна зі склом)
  const occ = new Uint8Array(w * h); // 1 вулиця, 2 площа, 3 вода, 4 мур, 5 будинок, 6 поле
  const O = (x, y) => (g.in(x, y) ? occ[y * w + x] : 255);
  const setO = (x, y, v) => { if (g.in(x, y)) occ[y * w + x] = v; };
  const areas = [];
  const round = []; // круглі вежі (для 3D)
  const elev = makeRelief(w, h, r, RELIEF_AMP[opts.relief] ?? RELIEF_AMP.hills);

  // Межі забудови
  const wm = hasWalls ? (wallType === 'stone' ? 4 : 3) : 1; // кам'яний мур — у дві клітинки завтовшки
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
    // Село: кілька коротких провулків від головної вулиці
    street(r.int(6, cx - 12), cy, 2, r.int(8, 12), 'v');
    street(r.int(cx + 10, w - 8), cy - r.int(8, 12), 2, r.int(8, 12), 'v');
  }

  // Мости там, де вулиця перетинає річку
  for (const s of streets) {
    for (let j = s.y; j < s.y + s.h; j++) for (let i = s.x; i < s.x + s.w; i++) {
      if (O(i, j) === 3) pp.add('bridge', i, j, s.dir === 'h' ? { rot: 0 } : { rot: 1.57 });
    }
  }

  // Мур із вежами та брамами. Камінь: товстий мур із бойовим ходом і зубцями, однакові вежі, брами з аркою.
  // Частокіл: загострені колоди й дерев'яні вежі на палях
  const crenel = [], gates = [], towers = []; // зубці: [клітинка, бічні грані назовні: 1 пн, 2 пд, 4 зх, 8 сх]; брами: прорізи під аркою
  if (hasWalls && wallType === 'stone') {
    const x0 = 2, y0 = 2, x1 = w - 3, y1 = h - 3;
    const wallTone = 0x8e8a82, wallH = kind === 'capital' ? 3.2 : kind === 'city' ? 2.8 : 2.6, towerH = wallH + 2.3;
    // Вежі в усього міста однакові: круглі (із зубцями чи конусом) або квадратні з зубцями
    const square = r.chance(0.45), cone = !square && r.chance(0.45);
    const cmask = new Map(), wt = [];
    const wallAt = (x, y, hh, t = wallTone) => {
      const o = O(x, y);
      if (o === 1 || o === 3) return false; // брама або вода
      g.set(x, y, T.WALL); setO(x, y, 4); heights[y * w + x] = hh; tone[y * w + x] = t;
      return true;
    };
    const cren = (x, y, m) => { if (g.in(x, y)) cmask.set(y * w + x, (cmask.get(y * w + x) || 0) | m); };
    for (let x = x0; x <= x1; x++) {
      if (wallAt(x, y0, wallH)) cren(x, y0, 1); if (wallAt(x, y0 + 1, wallH)) cren(x, y0 + 1, 2);
      if (wallAt(x, y1, wallH)) cren(x, y1, 2); if (wallAt(x, y1 - 1, wallH)) cren(x, y1 - 1, 1);
    }
    for (let y = y0; y <= y1; y++) {
      if (wallAt(x0, y, wallH)) cren(x0, y, 4); if (wallAt(x0 + 1, y, wallH)) cren(x0 + 1, y, 8);
      if (wallAt(x1, y, wallH)) cren(x1, y, 8); if (wallAt(x1 - 1, y, wallH)) cren(x1 - 1, y, 4);
    }
    // Вежа з центром (cx, cy) на осі муру (координати — межі клітинок). Не влазить (брама, вода) — не ставимо
    const tower = (cx, cy) => {
      if (round.some((o) => Math.hypot(o.x - cx, o.y - cy) < 4.5) || crenel.some((t) => t.tw && Math.hypot(t.cx - cx, t.cy - cy) < 4.5)) return;
      if (square) {
        const cells = [];
        for (let j = cy - 2; j < cy + 2; j++) for (let i = cx - 2; i < cx + 2; i++) cells.push([i, j]);
        if (cells.some(([i, j]) => !g.in(i, j) || O(i, j) === 1 || O(i, j) === 3)) return;
        for (const [i, j] of cells) {
          wallAt(i, j, towerH);
          cmask.set(j * w + i, (j === cy - 2 ? 1 : 0) | (j === cy + 1 ? 2 : 0) | (i === cx - 2 ? 4 : 0) | (i === cx + 1 ? 8 : 0));
        }
        crenel.push({ tw: true, cx, cy });
        wt.push({ x: cx, y: cy, r: 2, h: towerH });
        return;
      }
      const cs = roundCells(cx, cy, 1.9, w, h);
      if (cs.some((c) => O(c.x, c.y) === 1 || O(c.x, c.y) === 3)) return;
      for (const c of cs) { wallAt(c.x, c.y, towerH); cmask.delete(c.y * w + c.x); }
      round.push({ x: cx, y: cy, r: 1.9, h: towerH, solid: true, top: cone ? 'cone' : 'crenel', tone: wallTone });
      wt.push({ x: cx, y: cy, r: 1.9, h: towerH });
    };
    // Брами: арка над проїздом крізь усю товщу муру, по вежі з кожного боку
    const gateRuns = (cells) => {
      const runs = [];
      let a = null;
      cells.forEach(([x, y], k) => {
        const gate = O(x, y) === 1;
        if (gate && a == null) a = k;
        if (!gate && a != null) { runs.push([a, k - 1]); a = null; }
      });
      return runs;
    };
    for (const [horiz, fixed, isEnd] of [[true, y0, false], [true, y1, true], [false, x0, false], [false, x1, true]]) {
      const from = (horiz ? x0 : y0) + 3, to = (horiz ? x1 : y1) - 3;
      const cells = Array.from({ length: to - from + 1 }, (_, k) => (horiz ? [from + k, fixed] : [fixed, from + k]));
      for (const [a, b] of gateRuns(cells)) {
        const g0 = from + a, g1 = from + b, f0 = isEnd ? fixed - 1 : fixed, axis = isEnd ? fixed : fixed + 1;
        gates.push(horiz ? { x: g0, y: f0, w: g1 - g0 + 1, h: 2, horiz: true, out: isEnd ? 1 : -1, wallH } : { x: f0, y: g0, w: 2, h: g1 - g0 + 1, horiz: false, out: isEnd ? 1 : -1, wallH });
        if (horiz) { tower(g0 - 2, axis); tower(g1 + 3, axis); } else { tower(axis, g0 - 2); tower(axis, g1 + 3); }
        const inward = isEnd ? -2 : 2;
        for (const q of [g0 - 1, g1 + 1]) { const [tx, ty] = horiz ? [q, fixed + inward] : [fixed + inward, q]; if (O(tx, ty) === 0) pp.add('torch', tx, ty); }
      }
    }
    // Кутові вежі й проміжні через кожні ~13 клітинок
    tower(x0 + 1, y0 + 1); tower(x1, y0 + 1); tower(x0 + 1, y1); tower(x1, y1);
    for (let x = x0 + 13; x < x1 - 6; x += 13) { tower(x, y0 + 1); tower(x, y1); }
    for (let y = y0 + 12; y < y1 - 6; y += 12) { tower(x0 + 1, y); tower(x1, y); }
    for (const [i, m] of cmask) if (m && g.c[i] === T.WALL) crenel.push([i, m]);
    // Двері веж: унизу — з боку міста, нагорі — на бойовий хід (туди, де до вежі примикає мур)
    for (const t of wt) {
      const doors = [];
      for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
        const px = Math.floor(t.x + dx * (t.r + 0.5) - (dx ? 0 : 0.5)), py = Math.floor(t.y + dy * (t.r + 0.5) - (dy ? 0 : 0.5));
        if (!g.in(px, py)) continue;
        const k = py * w + px;
        if (g.c[k] === T.WALL && Math.abs(heights[k] - wallH) < 0.01) doors.push([dx, dy, 1]);
        else if (px > x0 + 1 && px < x1 - 1 && py > y0 + 1 && py < y1 - 1 && !doors.some((d) => !d[2])) {
          // Перед дверима — дві вільні клітинки завширшки у дві (без будинків, води й муру)
          let free = true;
          for (let s1 = 0; s1 < 2 && free; s1++) for (let s2 = -1; s2 <= 0 && free; s2++) {
            const qx = dx ? px + dx * s1 : Math.floor(t.x) + s2, qy = dy ? py + dy * s1 : Math.floor(t.y) + s2;
            if (![0, 1, 2, 6].includes(O(qx, qy))) free = false;
          }
          if (free) {
            doors.push([dx, dy, 0]);
            for (let s1 = 0; s1 < 2; s1++) for (let s2 = -1; s2 <= 0; s2++) {
              const qx = dx ? px + dx * s1 : Math.floor(t.x) + s2, qy = dy ? py + dy * s1 : Math.floor(t.y) + s2;
              if (O(qx, qy) === 0 || O(qx, qy) === 6) { g.set(qx, qy, T.PATH); setO(qx, qy, 2); }
            }
          }
        }
      }
      t.doors = doors;
    }
    towers.push(...wt);
    for (let k = crenel.length - 1; k >= 0; k--) if (crenel[k].tw) crenel.splice(k, 1);
    areas.push({ type: 'walls', label: '🏰 Кам\'яні мури з вежами',
      notes: `Мури у дві сажні завтовшки з бойовим ходом за зубцями, ${square ? 'квадратні' : 'круглі'} вежі й брами з аркою та стулками. На мури не вилізеш без мотузки й кішки (Атлетика, СК 15); нагору — сходами у вежах.`, x: 0, y: 0, w: 0, h: 0 });
  } else if (hasWalls) {
    const x0 = 2, y0 = 2, x1 = w - 3, y1 = h - 3;
    const wood = wallType === 'wood';
    const wallTone = wood ? PALISADE_TONE : 0x8e8a82, wallH = wood ? 1.7 : kind === 'capital' ? 2.6 : 2.2, towerH = wood ? 2.4 : wallH + 1;
    const wallAt = (x, y, hh, t = wallTone) => {
      const o = O(x, y);
      if (o === 1 || o === 3) return; // брама або вода
      g.set(x, y, T.WALL); setO(x, y, 4); heights[y * w + x] = hh; tone[y * w + x] = t;
    };
    for (let x = x0; x <= x1; x++) { wallAt(x, y0, wallH); wallAt(x, y1, wallH); }
    for (let y = y0; y <= y1; y++) { wallAt(x0, y, wallH); wallAt(x1, y, wallH); }
    // Вежа: (x, y) — лівий верхній кут квадрата 2×2 на лінії муру
    const tower = (x, y) => {
      if (round.some((o) => Math.hypot(o.x - (x + 1), o.y - (y + 1)) < 3.2)) return;
      if (wood) {
        for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) if (O(x + i, y + j) === 1 || O(x + i, y + j) === 3) return;
        for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) wallAt(x + i, y + j, towerH, WOODTOWER_TONE);
        round.push({ x: x + 1, y: y + 1, r: 1, h: towerH, solid: true, top: 'wood', tone: WOODTOWER_TONE });
        return;
      }
      const cs = roundCells(x + 1, y + 1, 1.6, w, h);
      if (cs.some((c) => O(c.x, c.y) === 1 || O(c.x, c.y) === 3)) {
        for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) if (O(x + i, y + j) !== 1 && O(x + i, y + j) !== 3) wallAt(x + i, y + j, towerH);
        return;
      }
      for (const c of cs) wallAt(c.x, c.y, towerH);
      round.push({ x: x + 1, y: y + 1, r: 1.6, h: towerH, solid: true, top: 'crenel', tone: 0x8e8a82 });
    };
    // Брами: по вежі з кожного боку проїзду
    const gateRuns = (cells) => {
      const runs = [];
      let a = null;
      cells.forEach(([x, y], k) => {
        const gate = O(x, y) === 1;
        if (gate && a == null) a = k;
        if (!gate && a != null) { runs.push([a, k - 1]); a = null; }
      });
      return runs;
    };
    const sideCells = (horiz, fixed, from, to) => Array.from({ length: to - from + 1 }, (_, k) => (horiz ? [from + k, fixed] : [fixed, from + k]));
    for (const [horiz, fixed, isEnd] of [[true, y0, false], [true, y1, true], [false, x0, false], [false, x1, true]]) {
      const from = (horiz ? x0 : y0) + 3, to = (horiz ? x1 : y1) - 3, cells = sideCells(horiz, fixed, from, to);
      for (const [a, b] of gateRuns(cells)) {
        const p0 = from + a - 2, p1 = from + b + 1, f = isEnd ? fixed - 1 : fixed;
        if (horiz) { tower(p0, f); tower(p1, f); } else { tower(f, p0); tower(f, p1); }
        // Смолоскипи обабіч брами (з боку міста)
        const inward = isEnd ? -1 : 1;
        for (const q of [from + a - 1, from + b + 1]) { const [tx, ty] = horiz ? [q, fixed + inward] : [fixed + inward, q]; if (O(tx, ty) === 0) pp.add('torch', tx, ty); }
      }
    }
    // Кутові вежі й проміжні через кожні ~14 клітинок
    tower(x0, y0); tower(x1 - 1, y0); tower(x0, y1 - 1); tower(x1 - 1, y1 - 1);
    for (let x = x0 + 12; x < x1 - 6; x += wood ? 12 : 14) { if (O(x, y0 + 1) === 0 && O(x + 1, y0 + 1) === 0) tower(x, y0); if (O(x, y1 - 1) === 0) tower(x, y1 - 1); }
    for (let y = y0 + 11; y < y1 - 6; y += wood ? 11 : 12) { if (O(x0 + 1, y) === 0) tower(x0, y); if (O(x1 - 1, y) === 0) tower(x1 - 1, y); }
    areas.push({ type: 'walls', label: wood ? '🪵 Частокіл із дерев\'яними вежами' : '🏰 Кам\'яні мури з вежами',
      notes: wood ? 'Загострені колоди в людський зріст і вежі на палях. Частокіл можна підпалити або перелізти (Атлетика, СК 12).'
        : 'Високі мури з зубцями, круглі вежі й брами з вартою. На мури не вилізеш без мотузки й кішки (Атлетика, СК 15).', x: 0, y: 0, w: 0, h: 0 });
  }

  // Площа з ринком
  const pw = Math.round({ village: 8, town: 12, city: 16, capital: 20 }[kind] * (purpose === 'trade' ? 1.25 : 1));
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
    const ddx = cx - (x + 1), ddy = cy - (y + 1);
    const face = Math.abs(ddx) > Math.abs(ddy) ? (ddx > 0 ? 'e' : 'w') : (ddy > 0 ? 's' : 'n');
    if (!pp.add('tent', x, y, { w: 2, h: 2, face })) continue;
    placedStalls++;
    for (const [dx, dy] of [[2, 0], [2, 1], [-1, 0], [0, 2]]) if (r.chance(0.5)) pp.add(r.pick(['crate', 'barrel', 'sack', 'table']), x + dx, y + dy);
  }
  for (const [x, y] of [[px0, py0], [px0 + pw - 1, py0], [px0, py0 + ph - 1], [px0 + pw - 1, py0 + ph - 1]]) pp.add('lantern', x, y);

  // 🎯 Ділянку під головне місце поселення (копальня, лісопилка, плац…) відводимо ще до забудови
  const site = reserveSite({ g, r, w, h, O, setO, elev, purpose, cx, cy });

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
        if (village && r.chance(0.25)) { pos += r.int(2, 4); continue; }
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
          pos += (s.dir === 'h' ? placed.w : placed.h) + (village ? r.int(1, 3) : 1);
        } else pos++;
      }
    }
  }

  // Хто де стоїть (як у старих містах): храм — на ринковій площі, маєток знаті — на найвищому місці,
  // кузні, склади й заїзди — ближче до брам і річки, звичайні хати — довкола
  for (const b of builds) {
    b.dist = Math.hypot(b.x + b.w / 2 - cx, b.y + b.h / 2 - cy);
    let e = 0;
    for (let j = b.y; j < b.y + b.h; j++) for (let i = b.x; i < b.x + b.w; i++) e += elev[j * w + i];
    b.high = e / (b.w * b.h);
    b.wet = river.length ? Math.min(...[[0, 0], [b.w, 0], [0, b.h], [b.w, b.h]].map(([dx, dy]) => { let m = 99; for (let k = -6; k <= 6; k++) { if (O(b.x + dx + k, b.y + dy) === 3 || O(b.x + dx, b.y + dy + k) === 3) m = Math.min(m, Math.abs(k)); } return m; })) : 99;
  }
  const addN = { village: 2, town: 3, city: 4, capital: 5 }[kind];
  // Спершу — те, заради чого поселення живе; а щоб лишилися й звичайні хати, особливих не більше ~40 %
  const specials = [...P.add.slice(0, addN), ...SPECIALS[kind]].slice(0, Math.max(3, Math.floor(builds.length * 0.42)));
  const PRIO = { temple: 0, chapel: 1, guard: 2, manor: 3, tavern: 4, shop: 5, inn: 6, library: 7, alchemist: 8, tower: 9, smithy: 10, warehouse: 11, watch: 12 };
  specials.sort((a, b) => (PRIO[a] ?? 20) - (PRIO[b] ?? 20));
  const fits = (b, type) => !b.type && (b.w - 2) * (b.h - 2) >= B[type].area * 0.5 && b.w * b.h >= B[type].area;
  const best = (type, key) => builds.filter((b) => fits(b, type)).sort(key)[0];
  const maxDist = Math.max(...builds.map((b) => b.dist), 1);
  for (const type of specials) {
    let b;
    if (type === 'manor' || type === 'tower') b = best(type, (a, c) => c.high - a.high || a.dist - c.dist);
    else if (type === 'smithy' || type === 'warehouse') b = best(type, (a, c) => (purpose === 'port' || purpose === 'craft' ? a.wet - c.wet : 0) || (c.dist - a.dist));
    else if (type === 'watch') b = best(type, (a, c) => c.dist - a.dist);
    else if (type === 'inn') b = best(type, (a, c) => Math.abs(a.dist - maxDist * 0.6) - Math.abs(c.dist - maxDist * 0.6));
    else b = best(type, (a, c) => a.dist - c.dist);
    if (b) b.type = type;
  }
  const usedNames = new Set();
  const ctx = { g, pp, heights, tone, win, w, h, r, O, setO, elev, usedNames, areas, round, kind };
  for (const b of builds) buildOne(b, ctx);
  // 🏡 Садиби: за хатою — огороджене подвір'я з городом, сіном і дровами (село; околиці містечка)
  const fenceM = village ? 'kn_fence_simple' : 'kn_fence_planks';
  let yards = 0;
  for (const b of builds) {
    if (b.type !== 'house' || !(village || (kind === 'town' && b.dist > Math.min(w, h) * 0.28 && r.chance(0.6)))) continue;
    const back = { n: 's', s: 'n', w: 'e', e: 'w' }[b.front];
    let rect = null;
    for (let dep = r.int(4, 6); dep >= 3 && !rect; dep--) {
      const q = back === 's' ? [b.x - 1, b.y + b.h, b.x + b.w, b.y + b.h + dep - 1] : back === 'n' ? [b.x - 1, b.y - dep, b.x + b.w, b.y - 1]
        : back === 'e' ? [b.x + b.w, b.y - 1, b.x + b.w + dep - 1, b.y + b.h] : [b.x - dep, b.y - 1, b.x - 1, b.y + b.h];
      let ok = q[0] >= 1 && q[1] >= 1 && q[2] < w - 1 && q[3] < h - 1;
      for (let j = q[1]; j <= q[3] && ok; j++) for (let i = q[0]; i <= q[2]; i++) if (O(i, j) !== 0 || g.get(i, j) !== T.GRASS) { ok = false; break; }
      if (ok) rect = q;
    }
    if (!rect) continue;
    const [x0, y0, x1, y1] = rect;
    for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) setO(i, j, 9);
    pp.clear(x0, y0, x1, y1, (p) => p.type === 'torch' || p.type === 'banner');
    fenceRect(pp, r, x0, y0, x1, y1, b.front === 'n' || b.front === 's' ? (back === 's' ? 'n' : 's') : (back === 'e' ? 'w' : 'e'), fenceM);
    // Город рядками, у кутку — сіно, дрова, відро; іноді — фруктове дерево
    const crop = r.pick(CROPS);
    const horiz = x1 - x0 >= y1 - y0;
    for (let j = y0 + 1; j < y1; j++) for (let i = x0 + 1; i < x1; i++) {
      const lane = horiz ? (j - y0) % 2 === 0 : (i - x0) % 2 === 0;
      if (lane && r.chance(0.85)) OBJ(pp, crop, i, j);
    }
    const corners = [[x0 + 1, y0 + 1], [x1 - 1, y0 + 1], [x0 + 1, y1 - 1], [x1 - 1, y1 - 1]].sort(() => r.next() - 0.5);
    const extras = [['kg_hay_bale'], ['ks_resource_wood'], ['q_bucket_wooden_1'], ['tree']];
    corners.forEach(([i, j], k) => {
      const [m] = extras[k];
      if (m === 'tree') { if (r.chance(0.6)) pp.add('tree', i, j, { v: r.int(0, 3), s: r.range(1.6, 2.2) }); }
      else OBJ(pp, m, i, j, r.int(0, 3));
    });
    yards++;
  }
  if (yards) areas.push({ type: 'yard', label: `🏡 Садиби з городами: ${yards}`, notes: 'Огороджені подвір\'я: грядки, сіно, дрова. Через паркан можна перелізти (Атлетика) або сховатися між грядками.', x: 0, y: 0, w: 0, h: 0 });
  const houses = builds.filter((b) => b.type === 'house').length;
  if (houses) areas.push({ type: 'house', label: `🏠 Житлові будинки: ${houses}`, notes: 'Звичайні оселі містян: ліжка, скрині, столи, каміни.', x: 0, y: 0, w: 0, h: 0 });

  // 🪧 Дороговкази на розі головного перехрестя
  for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]].sort(() => r.next() - 0.5).slice(0, 2)) {
    const x = cx + (dx < 0 ? -(sw >> 1) - 1 : sw - (sw >> 1)), y = cy + (dy < 0 ? -(sw >> 1) - 1 : sw - (sw >> 1));
    if (O(x, y) === 0 || O(x, y) === 2) OBJ(pp, dx > 0 === dy > 0 ? 'ks_signpost' : 'ks_signpost_single', x, y, r.int(0, 3));
  }
  // 🌳 Сквери й гаї: вільні ділянки між будинками стають зеленими куточками зі стежками й лавою
  const inWalls = (x, y) => !hasWalls || (x > 3 && y > 3 && x < w - 4 && y < h - 4);
  const parks = { village: 1, town: 2, city: 3, capital: 4 }[kind];
  for (let k = 0, made = 0; k < 300 && made < parks; k++) {
    const pw2 = r.int(6, 10), ph2 = r.int(5, 8);
    const x = r.int(bx0, Math.max(bx0, bx1 - pw2)), y = r.int(by0, Math.max(by0, by1 - ph2));
    let ok = true;
    for (let j = y - 1; j <= y + ph2 && ok; j++) for (let i = x - 1; i <= x + pw2; i++) { const o = O(i, j); if (o !== 0 && !(o === 1 && (j === y - 1 || j === y + ph2 || i === x - 1 || i === x + pw2))) { ok = false; break; } }
    if (!ok || !inWalls(x, y) || !inWalls(x + pw2, y + ph2)) continue;
    for (let j = y; j < y + ph2; j++) for (let i = x; i < x + pw2; i++) setO(i, j, 7);
    // Стежка навхрест і ліхтарі
    const my = y + (ph2 >> 1), mx = x + (pw2 >> 1);
    for (let i = x; i < x + pw2; i++) g.set(i, my, T.PATH);
    for (let j = y; j < y + ph2; j++) g.set(mx, j, T.PATH);
    pp.add(village ? 'well' : r.pick(['statue', 'well', 'statue']), mx, my);
    pp.add('lantern', x, my); pp.add('lantern', x + pw2 - 1, my);
    // Лави обабіч стежки
    for (const bx of [mx - 3, mx + 2]) if (bx > x && bx + 1 < x + pw2) { OBJ(pp, 'q_bench', bx, my - 1, 0, 2, 1); OBJ(pp, 'q_bench', bx, my + 1, 2, 2, 1); }
    const okP = (i, j) => i >= x && j >= y && i < x + pw2 && j < y + ph2 && g.get(i, j) === T.GRASS;
    for (const [qx, qy] of [[x + 1, y + 1], [x + pw2 - 2, y + 1], [x + 1, y + ph2 - 2], [x + pw2 - 2, y + ph2 - 2]]) grove(pp, r, qx, qy, r.range(1.3, 2), okP);
    areas.push({ type: 'park', label: village ? '🌳 Сад' : '🌳 Сквер', notes: 'Тінисті дерева, лави й стежки — місце для зустрічей, плітки й засідки.', x, y, w: pw2, h: ph2 });
    made++;
  }
  // 🌲 Алеї: дерева рядами обабіч головних вулиць, де немає будинків
  for (const st of streets.slice(0, 2)) {
    const along = st.dir === 'h' ? st.w : st.h;
    for (let k = 1; k < along - 1; k += 3) for (const side of [-1, 1]) {
      const x = st.dir === 'h' ? st.x + k : side < 0 ? st.x - 1 : st.x + st.w;
      const y = st.dir === 'h' ? (side < 0 ? st.y - 1 : st.y + st.h) : st.y + k;
      if (O(x, y) !== 0 || g.get(x, y) !== T.GRASS) continue;
      let door = false;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (g.get(x + i, y + j) === T.DOOR) door = true;
      if (!door && pp.add('tree', x, y, { v: (x + y) % 4, s: r.range(2.0, 2.5) })) setO(x, y, 8);
    }
  }
  // Гаї за мурами / на околицях
  const okOut = (x, y) => O(x, y) === 0 && g.get(x, y) === T.GRASS && (!hasWalls || x < 2 || y < 2 || x > w - 3 || y > h - 3 || !inWalls(x, y));
  for (let k = 0, n = (village ? 3 : 2 + (big ? 2 : 0)) * (purpose === 'lumber' ? 3 : 1); k < n; k++) {
    const edge = r.int(0, 3);
    const gx = edge === 0 ? r.int(1, 4) : edge === 1 ? r.int(w - 5, w - 2) : r.int(2, w - 3);
    const gy = edge === 2 ? r.int(1, 4) : edge === 3 ? r.int(h - 5, h - 2) : r.int(2, h - 3);
    grove(pp, r, gx, gy, r.range(2, 3.5), village ? (x, y) => O(x, y) === 0 && g.get(x, y) === T.GRASS : okOut);
  }

  purposeSites({ g, pp, r, w, h, O, setO, elev, heights, tone, areas, builds, river, purpose, kind, cx, cy, streets, hasWalls, site });

  // Поля довкола (поза мурами / на околицях села)
  const fields = Math.round((village ? 5 : big ? 6 : 4) * (purpose === 'farm' ? 2 : purpose === 'mining' || purpose === 'fort' ? 0.5 : 1));
  for (let k = 0, made = 0; k < 160 && made < fields; k++) {
    const fw = r.int(6, 10), fh = r.int(4, 7);
    const x = r.int(1, w - fw - 2), y = r.int(1, h - fh - 2);
    const insideWalls = hasWalls && x + fw > 2 && x < w - 3 && y + fh > 2 && y < h - 3;
    if (insideWalls) continue;
    let ok = true;
    for (let j = y - 1; j <= y + fh && ok; j++) for (let i = x - 1; i <= x + fw; i++) if (O(i, j) !== 0) { ok = false; break; }
    if (!ok) continue;
    const crop = r.pick(CROPS);
    for (let j = y; j < y + fh; j++) for (let i = x; i < x + fw; i++) {
      setO(i, j, 6);
      if ((j - y) % 2 === 0) g.set(i, j, T.PATH);
      else if (r.chance(0.9)) OBJ(pp, crop, i, j);
    }
    // Тюки сіна й дороговказ на краю поля
    for (let k = 0; k < r.int(1, 3); k++) OBJ(pp, 'kg_hay_bale', r.pick([x - 1, x + fw]), r.int(y, y + fh - 1), r.int(0, 3));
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
    // Більше зелені: дерева в дворах, кущі й квіти вздовж вулиць
    if (!nearStreet && roll < (outside ? 0.13 : 0.09)) pp.add('tree', x, y, { v: r.int(0, 3), s: r.range(1.6, 2.8) });
    else if (nearStreet && roll < 0.025) pp.add('tree', x, y, { v: r.int(0, 3), s: r.range(1.3, 1.9) });
    else if (roll < (outside ? 0.24 : 0.22)) pp.add(r.pick(['bush', 'bush', 'bush', 'flowers', 'flowers', 'rock']), x, y);
  }
  // Кілька возів на головних вулицях
  for (let k = 0, c = 0; k < 40 && c < (big ? 4 : 2); k++) {
    const s = streets[r.int(0, Math.min(1, streets.length - 1))];
    const x = r.int(s.x, s.x + s.w - 1), y = r.int(s.y, s.y + s.h - 1);
    if (s.dir === 'h' && O(x, y) === 1 && O(x, y + 1) === 1 && (O(x, y - 1) === 5 || O(x, y + 2) === 5) && pp.add('cart', x, y, { w: 1, h: 2 })) c++;
  }

  // Вода — у низинах
  for (const i of river) elev[i] = Math.max(0, elev[i] - 0.5);
  // Дрібниці на полицях і столах, вивіски біля дверей, декор біля входів
  const typeAt = (x, y) => builds.find((b) => x >= b.x && y >= b.y && x < b.x + b.w && y < b.y + b.h)?.type || null;
  dress(pp.props, g, r, typeAt);
  const spawnY = hasWalls ? h - 2 : Math.min(h - 1, cy + 4);
  const spawn = { x: cx, y: village ? cy : spawnY };
  return {
    grid: g, props: pp.props, spawn, heights, tone, win, elev: roundElev(elev), areas, round, crenel, gates, towers,
    name: r.pick(CITY_NAMES), kind, purpose,
    intro: `${P.icon} ${P.label}: ${r.pick(P.why)}. ${P.notes}`,
  };
}

/* ---------------- 🎯 Місця, заради яких поселення живе ---------------- */
// Знайти вільну ділянку fw×fh (трава, нічого не збудовано) з найкращою оцінкою score(x, y)
function findSpot({ g, O, r, w, h }, fw, fh, score, tries = 900) {
  let bestS = -Infinity, best = null;
  for (let k = 0; k < tries; k++) {
    const x = r.int(1, w - fw - 2), y = r.int(1, h - fh - 2);
    let ok = true;
    // Сама ділянка — вільна трава; кільце довкола може бути й вулицею чи деревами
    for (let j = y - 1; j <= y + fh && ok; j++) for (let i = x - 1; i <= x + fw; i++) {
      const edge = j < y || j >= y + fh || i < x || i >= x + fw, o = O(i, j);
      if (edge ? !(o === 0 || o === 1 || o === 8) : o !== 0 || g.get(i, j) !== T.GRASS) { ok = false; break; }
    }
    if (!ok) continue;
    const sc = score(x, y);
    if (sc > bestS) { bestS = sc; best = { x, y }; }
  }
  return best;
}
const SITE_SIZE = { mining: [9, 7], lumber: [8, 6], farm: [7, 5], fort: [8, 6], pilgrim: [8, 6], trade: [8, 6] };
function reserveSite(c) {
  const { w, h, elev, purpose, cx, cy, setO, r } = c;
  const sz = SITE_SIZE[purpose];
  if (!sz) return null;
  const [fw, fh] = sz;
  const edgeD = (x, y) => Math.min(x, y, w - x, h - y);
  const avgE = (x, y) => { let e = 0; for (let j = y; j < y + fh; j++) for (let i = x; i < x + fw; i++) e += elev[j * w + i]; return e / (fw * fh); };
  const score = {
    mining: (x, y) => avgE(x, y) * 3 - edgeD(x + fw / 2, y + fh / 2) * 0.15,           // найвищий пагорб, ближче до краю
    lumber: (x, y) => -edgeD(x + fw / 2, y + fh / 2) + r.next() * 3,                     // на околиці, біля лісу
    farm: (x, y) => -Math.abs(Math.hypot(x - cx, y - cy) - Math.min(w, h) * 0.35),       // між хатами й полями
    fort: (x, y) => -Math.hypot(x + fw / 2 - cx, y + fh / 2 - cy) * 0.3 + r.next(),    // ближче до серця фортеці
    pilgrim: (x, y) => -Math.hypot(x + fw / 2 - cx, y + fh / 2 - cy),                    // церковний цвинтар біля площі
    trade: (x, y) => -edgeD(x + fw / 2, y + fh / 2) * 2 - Math.min(Math.abs(y + fh / 2 - cy), Math.abs(x + fw / 2 - cx)) * 0.3, // біля в'їзду
  }[purpose];
  let s = findSpot(c, fw, fh, score, 1500);
  if (!s) s = findSpot(c, fw, fh, () => r.next(), 3000);
  if (!s) return null;
  for (let j = s.y; j < s.y + fh; j++) for (let i = s.x; i < s.x + fw; i++) setO(i, j, 10);
  return { ...s, fw, fh };
}
function purposeSites(c) {
  const { g, pp, r, w, h, O, setO, elev, heights, tone, areas, builds, river, purpose, kind, cx, cy, streets, hasWalls } = c;
  const big = kind === 'city' || kind === 'capital';
  const take = (x, y, fw, fh, v = 10) => { for (let j = y; j < y + fh; j++) for (let i = x; i < x + fw; i++) setO(i, j, v); };
  const put = (m, x, y, rot = 0, ww = 1, hh = 1) => OBJ(pp, m, x, y, rot, ww, hh);
  const avgE = (x, y, fw, fh) => { let e = 0; for (let j = y; j < y + fh; j++) for (let i = x; i < x + fw; i++) e += elev[j * w + i]; return e / (fw * fh); };
  const edgeD = (x, y) => Math.min(x, y, w - x, h - y);
  const area = (label, notes, x, y, fw, fh) => areas.push({ type: 'site', label, notes, x, y, w: fw, h: fh });

  if (purpose === 'mining') {
    // ⛏️ Копальня: скеля з входом у штольню на найвищому пагорбі, колія до міста, купи руди
    const fw = 9, fh = 7;
    const s = c.site;
    if (s) {
      take(s.x, s.y, fw, fh);
      const rock = ROCK_TONE, mid = s.x + (fw >> 1);
      // Скеля підковою: задня частина вища, посередині передньої стіни — вхід
      for (let j = 0; j < 4; j++) for (let i = 0; i < fw; i++) {
        const x = s.x + i, y = s.y + j;
        if (j === 3 && Math.abs(i - (fw >> 1)) <= 1) continue;
        if ((j >= 1 && Math.abs(i - (fw >> 1)) <= 1) && j < 3) { g.set(x, y, T.PATH); if (j === 1) pp.add('rubble', x, y); continue; } // штольня
        if ((i === 0 || i === fw - 1) && j === 0) continue;
        g.set(x, y, T.WALL); heights[y * w + x] = 1.2 + (3 - j) * 0.45 + r.range(0, 0.4); tone[y * w + x] = rock;
      }
      // Кріплення входу, вагонетка, колія, купи руди й кирки
      put('kt_pillar_wood', mid - 1, s.y + 3); put('kt_pillar_wood', mid + 1, s.y + 3);
      pp.add('cart', mid, s.y + 4, { w: 1, h: 2 });
      for (let y = s.y + 3; y < s.y + fh; y++) g.set(mid, y, T.PATH);
      for (const [dx, dy] of [[-3, 4], [-2, 5], [3, 4], [2, 5], [-3, 6], [3, 6]]) pp.add(r.chance(0.5) ? 'rock' : 'rubble', mid + dx, s.y + dy);
      put('kn_rock_talla', s.x, s.y); put('kn_rock_largea', s.x + fw - 1, s.y, 1);
      pp.add('lantern', mid - 2, s.y + 3); pp.add('barrel', mid + 2, s.y + 3); pp.add('crate', mid + 3, s.y + 5);
      area('⛏️ Копальня', 'Штольня в пагорбі: вагонетки з рудою, кріплення з колод. Глибше — старі виробки, де гасне світло й щось шкрябає.', s.x, s.y, fw, fh);
    }
  } else if (purpose === 'lumber') {
    // 🪓 Лісопилка: подвір'я з колодами, верстатом і пнями на краю гаю
    const fw = 8, fh = 6;
    const s = c.site;
    if (s) {
      take(s.x, s.y, fw, fh);
      fenceRect(pp, r, s.x, s.y, s.x + fw - 1, s.y + fh - 1, null, 'kn_fence_simple');
      put('kn_log_stacklarge', s.x + 1, s.y + 1); put('kn_log_stacklarge', s.x + 3, s.y + 1);
      put('kn_log_stack', s.x + 5, s.y + 1); put('kn_log_large', s.x + 1, s.y + 3, 1);
      put('ks_workbench_anvil', s.x + 4, s.y + 3); pp.add('stump', s.x + 6, s.y + 3); pp.add('stump', s.x + 2, s.y + 4);
      put('ks_resource_wood', s.x + 5, s.y + 4); pp.add('cart', s.x + 6, s.y + 1, { w: 1, h: 2 });
      area('🪓 Лісопилка', 'Гори колод, верстати й пні. Звідси возять деревину по всьому краю; лісоруби знають лісові стежки.', s.x, s.y, fw, fh);
    }
  } else if (purpose === 'port' && river.length) {
    // ⚓ Пристань: причали з дощок у воду, бочки й ящики на березі
    let made = 0;
    for (let k = 0; k < 400 && made < (big ? 4 : 2); k++) {
      const i = river[r.int(0, river.length - 1)], x = i % w, y = (i / w) | 0;
      if (y < 4 || y > h - 5) continue;
      for (const dx of [-1, 1]) {
        const bx = x + dx;
        if (O(bx, y) !== 0 || O(bx, y + 1) !== 0 || O(bx, y - 1) === 1) continue;
        if (made && areas.some((a) => a.type === 'pier' && Math.abs(a.y - y) < 6)) continue;
        // Дошки йдуть у воду, поки вона є (до 3 клітинок)
        let len = 0;
        for (let q = x; O(q, y) === 3 && len < 3; q -= dx) { pp.add('bridge', q, y, { rot: 0 }); pp.add('bridge', q, y + 1, { rot: 0 }); len++; }
        if (!len) continue;
        for (const [ox, oy] of [[0, 0], [0, 1], [dx, 0], [dx, 1]]) setO(bx + ox, y + oy, 10);
        pp.add(r.pick(['barrel', 'crate']), bx, y); pp.add(r.pick(['crate', 'sack']), bx, y + 1);
        if (r.chance(0.6)) pp.add('lantern', bx + dx, y);
        areas.push({ type: 'pier', label: '⚓ Причал', notes: 'Дощаний причал: тут вантажать бочки й ящики на човни. Уночі — найкраще місце для темних оборудок.', x: Math.min(bx, x), y, w: 3, h: 2 });
        made++;
        break;
      }
    }
  } else if (purpose === 'craft') {
    // ⚒️ Майстерні: біля кузень і складів — ковадла, колеса, дровітні; біля річки — чани чинбарів
    let n = 0;
    for (const b of builds.filter((b) => b.type === 'smithy' || b.type === 'warehouse')) {
      const ring = [];
      for (let j = b.y - 2; j <= b.y + b.h + 1; j++) for (let i = b.x - 2; i <= b.x + b.w + 1; i++) if (O(i, j) === 0 && g.get(i, j) === T.GRASS) ring.push([i, j]);
      ring.sort(() => r.next() - 0.5);
      for (const m of ['q_anvil', 'kt_wheel', 'kn_log_stack', 'ks_workbench_anvil', 'q_barrel']) { const q = ring.pop(); if (q) put(m, q[0], q[1], r.int(0, 3)); }
      n++;
    }
    if (river.length) for (let k = 0, made = 0; k < 300 && made < 4; k++) {
      const i = river[r.int(0, river.length - 1)], x = i % w, y = (i / w) | 0;
      for (const dx of [-1, 1]) if (O(x + dx, y) === 0 && g.get(x + dx, y) === T.GRASS && pp.add('cauldron', x + dx, y)) { made++; break; }
    }
    if (n) areas.push({ type: 'site', label: '⚒️ Ремісничий квартал', notes: 'Кузні, майстерні й склади ближче до брами та річки: дзвін молотів, дим і сморід чинбарень. Цехи беруть замовлення — і ревно бережуть таємниці.', x: 0, y: 0, w: 0, h: 0 });
  } else if (purpose === 'farm') {
    // 🌾 Тік: утоптаний майданчик зі скиртами й возами
    const fw = 7, fh = 5;
    const s = c.site;
    if (s) {
      take(s.x, s.y, fw, fh);
      for (let j = s.y; j < s.y + fh; j++) for (let i = s.x; i < s.x + fw; i++) g.set(i, j, T.PATH);
      for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [5, 0], [6, 1], [6, 4], [0, 4]]) put('kg_hay_bale', s.x + dx, s.y + dy, r.int(0, 3));
      pp.add('cart', s.x + 3, s.y + 1, { w: 1, h: 2 }); pp.add('sack', s.x + 2, s.y + 3); pp.add('sack', s.x + 4, s.y + 3);
      area('🌾 Тік', 'Тут молотять збіжжя й складають скирти. Під час жнив тут працює все село, а вночі — гуляє.', s.x, s.y, fw, fh);
    }
  } else if (purpose === 'fort') {
    // 🛡️ Плац для муштри зі стійками зброї й прапорами; стріломети біля веж
    const fw = 8, fh = 6;
    const s = c.site;
    if (s) {
      take(s.x, s.y, fw, fh);
      for (let j = s.y; j < s.y + fh; j++) for (let i = s.x; i < s.x + fw; i++) g.set(i, j, T.PATH);
      for (const i of [1, 3, 5]) pp.add('weapons', s.x + i, s.y);
      put('kk_banner_red', s.x, s.y); put('kk_banner_red', s.x + fw - 1, s.y);
      put('q_shield_wooden', s.x + 2, s.y + fh - 1); pp.add('barrel', s.x + fw - 1, s.y + fh - 1);
      area('🛡️ Плац', 'Тут муштрують варту й новобранців. Капітан охоче влаштує поєдинок із заїжджим героєм — для науки.', s.x, s.y, fw, fh);
    }
    if (hasWalls) for (const [x, y] of [[4, 4], [w - 6, 4], [4, h - 6], [w - 6, h - 6]]) if (O(x, y) === 0 && O(x + 1, y + 1) === 0) put(r.chance(0.5) ? 'kc_siege_ballista' : 'kc_siege_catapult', x, y, r.int(0, 3), 2, 2);
  } else if (purpose === 'pilgrim') {
    // ⚰️ Старий цвинтар біля храму: ряди могил, статуя, свічки
    const t = builds.find((b) => b.type === 'temple') || builds.find((b) => b.type === 'chapel');
    const fw = 8, fh = 6;
    const s = c.site;
    if (s) {
      take(s.x, s.y, fw, fh);
      fenceRect(pp, r, s.x, s.y, s.x + fw - 1, s.y + fh - 1, null, 'kn_fence_planks');
      for (let j = s.y + 1; j < s.y + fh - 1; j += 2) for (let i = s.x + 1; i < s.x + fw - 1; i++) if (i !== s.x + (fw >> 1)) pp.add('grave', i, j);
      pp.add('statue', s.x + (fw >> 1), s.y + 2); pp.add('candles', s.x + (fw >> 1), s.y + 3, { on: true });
      area('⚰️ Старий цвинтар', 'Могили прочан і святих людей. Кажуть, у новолуння тут чути спів — а одна з могил порожня.', s.x, s.y, fw, fh);
    }
  } else if (purpose === 'trade') {
    // 🐫 Табір караванників на околиці: намети, вози, вогнище; більше ятей біля головних вулиць
    const fw = 8, fh = 6;
    const s = c.site;
    if (s) {
      take(s.x, s.y, fw, fh);
      put('ks_tent_canvas', s.x, s.y, 0, 2, 2); put('ks_tent', s.x + 5, s.y, 0, 2, 2);
      pp.add('campfire', s.x + 3, s.y + 3, { on: true });
      pp.add('cart', s.x + 1, s.y + 3, { w: 1, h: 2 }); pp.add('cart', s.x + 6, s.y + 3, { w: 1, h: 2 });
      for (const [dx, dy] of [[3, 0], [4, 5], [2, 5], [5, 3]]) pp.add(r.pick(['crate', 'barrel', 'sack']), s.x + dx, s.y + dy);
      area('🐫 Табір караванників', 'Заїжджі купці з далеких країв: прянощі, шовк, дивні звірі в клітках. Каравану завжди потрібна охорона.', s.x, s.y, fw, fh);
    }
    let st = 0;
    for (const s2 of streets.slice(0, 2)) for (let k = 0; k < 60 && st < (big ? 6 : 3); k++) {
      const along = s2.dir === 'h' ? s2.x + r.int(2, s2.w - 3) : s2.y + r.int(2, s2.h - 3);
      for (const side of [-1, 1]) {
        const x = s2.dir === 'h' ? along : side < 0 ? s2.x - 1 : s2.x + s2.w, y = s2.dir === 'h' ? (side < 0 ? s2.y - 1 : s2.y + s2.h) : along;
        if (O(x, y) === 0 && g.get(x, y) === T.GRASS && Math.hypot(x - cx, y - cy) < Math.min(w, h) * 0.4) { put(r.pick(['kt_stall', 'kt_stall_green', 'kt_stall_red']), x, y, s2.dir === 'h' ? (side < 0 ? 0 : 2) : (side < 0 ? 1 : 3)); setO(x, y, 10); st++; break; }
      }
    }
  }
}


/* ---------------- Один будинок у виділеній ділянці (редактор карти) ----------------
   Будівля займає ділянку з кільцем подвір'я в 1 клітинку (якщо місця вистачає); вхід — з боку front (n/s/w/e). */
export const HOUSE_TYPES = ['house', 'tavern', 'inn', 'shop', 'smithy', 'alchemist', 'chapel', 'temple', 'library', 'guard', 'warehouse', 'manor', 'tower', 'watch'];
export const buildingLabel = (type) => (B[type] ? `${B[type].icon} ${B[type].label}` : '🏠 Будинок');
export function genHouse(w, h, r, opts = {}) {
  const g = new Grid(w, h, T.GRASS);
  const pp = propPlacer(g);
  const heights = new Array(w * h).fill(0), tone = new Array(w * h).fill(0), win = new Array(w * h).fill(0);
  const yard = w >= 7 && h >= 7 ? 1 : 0;
  const b = { x: yard, y: yard, w: w - 2 * yard, h: h - 2 * yard, type: B[opts.type] ? opts.type : 'house' };
  b.front = ['n', 's', 'w', 'e'].includes(opts.front) ? opts.front : 's';
  b.door = b.front === 'n' ? { x: b.x + (b.w >> 1), y: b.y } : b.front === 's' ? { x: b.x + (b.w >> 1), y: b.y + b.h - 1 }
    : b.front === 'w' ? { x: b.x, y: b.y + (b.h >> 1) } : { x: b.x + b.w - 1, y: b.y + (b.h >> 1) };
  const O = (x, y) => (!g.in(x, y) ? 255 : x >= b.x && y >= b.y && x < b.x + b.w && y < b.y + b.h ? 5 : 0);
  const areas = [], round = [];
  buildOne(b, { g, pp, heights, tone, win, w, h, r, O, setO: () => {}, elev: new Array(w * h).fill(0), usedNames: new Set(), areas, round });
  if (b.type === 'house') areas.push({ type: 'house', label: '🏠 Будинок', notes: 'Звичайна оселя: ліжка, скрині, стіл, камін.', x: b.x, y: b.y, w: b.w, h: b.h });
  return { grid: g, props: pp.props, heights, tone, win, areas, round, building: b };
}

/* ---------------- Одна будівля: стіни, вікна, перегородка, меблі, подвір'я ----------------
   b = { x, y, w, h, front: 'n'|'s'|'w'|'e', door: {x, y}, type }. O(x, y) — зайнятість клітинки (0 — вільно під подвір'я). */
function buildOne(b, ctx) {
  const { g, pp, heights, tone, win, w, r, O, elev, usedNames, areas } = ctx;
  b.type ||= 'house';
  if (B[b.type]?.round) return buildRound(b, ctx);
  // Стіни, підлога, двері
  flatten(elev, w, b.x, b.y, b.w, b.h);
  // Висота стін: хати — низькі, у місті — дво- й триповерхові кам'яниці; храм і маєток — найвищі
  const kind = ctx.kind || 'town';
  // Висота стін: один поверх — 1.2…1.8, два — 2.7…3.1 (другий поверх повний, з вікнами як унизу), три — 4.1
  const HH = {
    house: { village: [1.2, 1.3, 1.4, 1.5], town: [1.3, 1.4, 1.6, 2.7, 2.9], city: [1.4, 1.6, 2.7, 2.9, 3.1], capital: [1.6, 2.7, 2.9, 3.1, 4.1] }[kind] || [1.2, 1.4, 1.6],
    temple: [2.7, 3.0, 3.3], manor: [2.7, 2.9, 3.1], tavern: [1.6, 2.7, 2.9], inn: [2.7, 2.9, 3.1], library: [2.7, 3.0],
    warehouse: [1.7, 2.7], guard: [1.8, 2.7], smithy: [1.3, 1.5], shop: [1.4, 1.8, 2.7], alchemist: [1.5, 2.7], chapel: [1.8, 2.7],
  };
  const hh = r.pick(HH[b.type] || [1.4]);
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
  // Г-подібний будинок: задній кут вирізаємо — там затишне подвір'ячко
  if (['house', 'shop', 'inn', 'tavern', 'alchemist', 'manor', 'guard', 'library'].includes(b.type) && b.w >= 7 && b.h >= 7 && r.chance(0.55)) cutCorner(b, ctx, hh, col);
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
  // Круглі башточки на кутах маєтків, храмів, бібліотек і варти (а в містах — інколи й у звичайних домів)
  const turrets = { manor: 2, temple: 2, library: 1, guard: 2, inn: 1 }[b.type] ?? (b.w * b.h >= 56 && r.chance(0.25) ? 1 : 0);
  const corners = [[b.x + 0.5, b.y + 0.5], [b.x + b.w - 0.5, b.y + 0.5], [b.x + 0.5, b.y + b.h - 0.5], [b.x + b.w - 0.5, b.y + b.h - 0.5]].sort(() => r.next() - 0.5);
  let made = 0;
  // Башточка — порожниста кругла кімната, що виходить із кута будинку: всередині кута стіни розібрано, вхід — із дому,
  // нагору веде гвинтова драбина (малює board), вікна — лише назовні
  // Радіус такий, щоб усередині лишалася кімнатка (3×3), а будинок — досить великий, щоб башточка не з'їла його кут
  const TR = 2.05;
  for (const [cx, cy] of corners) {
    if (made >= turrets || b.w < 8 || b.h < 8) break;
    if (g.get(Math.floor(cx), Math.floor(cy)) !== T.WALL) continue; // кут вирізано (Г-подібний будинок)
    const cs = roundCells(cx, cy, TR, w, ctx.h ?? 999);
    const inB = (c) => c.x >= b.x && c.y >= b.y && c.x < b.x + b.w && c.y < b.y + b.h;
    const inner = (c) => c.x > b.x && c.y > b.y && c.x < b.x + b.w - 1 && c.y < b.y + b.h - 1;
    // Підлога башточки має сполучатися з кімнатою дому
    const fl = cs.filter((c) => !(c.edge && !inner(c))), has = (x, y) => fl.some((c) => c.x === x && c.y === y);
    const linked = fl.some((c) => !inner(c) && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => has(c.x + dx, c.y + dy) && inner({ x: c.x + dx, y: c.y + dy })));
    if (!linked || fl.filter((c) => !inner(c)).length < 3) continue;
    if (cs.length < 8 || cs.some((c) => (!inB(c) && O(c.x, c.y) !== 0) || g.get(c.x, c.y) === T.DOOR || (inB(c) && g.get(c.x, c.y) === T.FLOOR && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => g.get(c.x + dx, c.y + dy) === T.DOOR)))) continue;
    pp.clear(Math.floor(cx - 3), Math.floor(cy - 3), Math.ceil(cx + 3), Math.ceil(cy + 3), (p) => {
      for (let j = p.y; j < p.y + (p.h || 1); j++) for (let i = p.x; i < p.x + (p.w || 1); i++) if (cs.some((c) => c.x === i && c.y === j)) return false;
      return true;
    });
    const th = heights[b.y * w + b.x] + 1.1, t0 = tone[b.y * w + b.x];
    for (const c of cs) {
      const i = c.y * w + c.x;
      win[i] = 0;
      // Кільце надворі (і на лінії стіни дому) — стіна башти; усе інше — підлога, спільна з домом
      if (c.edge && !inner(c)) { g.set(c.x, c.y, T.WALL); heights[i] = th; tone[i] = t0; }
      else { g.set(c.x, c.y, T.FLOOR); heights[i] = 0; tone[i] = 0; }
      if (!inB(c)) ctx.setO?.(c.x, c.y, 5);
    }
    const hc = [b.x + b.w / 2, b.y + b.h / 2];
    ctx.round.push({ x: cx, y: cy, r: TR, h: th, solid: false, top: 'cone', tone: t0, attach: [b.x, b.y, b.x + b.w, b.y + b.h], stair: Math.atan2(hc[1] - cy, hc[0] - cx) });
    made++;
  }
}

// Вирізати задній кут будинку b (стає подвір'ям), нові стіни — по краю вирізу. Якщо після цього якась кімната
// стає недосяжною від входу, повертаємо все як було
function cutCorner(b, ctx, hh, col) {
  const { g, pp, heights, tone, win, w, r } = ctx;
  // Форма в «своїх» координатах: u — уздовж фасаду (0…A-1), v — углиб від фасаду (0 — фасад, D-1 — задня стіна)
  const horiz = b.front === 'n' || b.front === 's', A = horiz ? b.w : b.h, D = horiz ? b.h : b.w;
  const toGrid = (u0, v0, cu, cv) => {
    const us = [u0, u0 + cu - 1], vs = [v0, v0 + cv - 1];
    const X = (u, v) => (b.front === 'n' ? b.x + u : b.front === 's' ? b.x + u : b.front === 'w' ? b.x + v : b.x + b.w - 1 - v);
    const Y = (u, v) => (b.front === 'n' ? b.y + v : b.front === 's' ? b.y + b.h - 1 - v : b.y + u);
    const xs = [X(us[0], vs[0]), X(us[1], vs[1])], ys = [Y(us[0], vs[0]), Y(us[1], vs[1])];
    return { x: Math.min(...xs), y: Math.min(...ys), w: Math.abs(xs[1] - xs[0]) + 1, h: Math.abs(ys[1] - ys[0]) + 1 };
  };
  // Г (один задній кут), Т (обидва задні кути), П (виїмка-дворик посередині ззаду), сходинка (задній кут + передній з іншого боку)
  const shapes = { L: 4.5, T: A >= 9 ? 2 : 0, U: A >= 10 && D >= 8 ? 1.5 : 0, Z: A >= 8 && D >= 8 ? 2 : 0 };
  let roll = r.next() * Object.values(shapes).reduce((a, c) => a + c, 0), shape = 'L';
  for (const [k, v] of Object.entries(shapes)) { if (roll < v) { shape = k; break; } roll -= v; }
  const left = r.chance(0.5), rects = [];
  if (shape === 'L') { const cu = r.int(3, Math.floor(A / 2)), cv = r.int(3, Math.floor(D / 2)); rects.push(toGrid(left ? 0 : A - cu, D - cv, cu, cv)); }
  else if (shape === 'T') { const cu = r.int(3, Math.floor((A - 3) / 2)), cv = r.int(3, Math.floor(D / 2)); rects.push(toGrid(0, D - cv, cu, cv), toGrid(A - cu, D - cv, cu, cv)); }
  else if (shape === 'U') { const cu = r.int(3, A - 7), cv = r.int(3, D - 5), u0 = r.int(3, A - 3 - cu); rects.push(toGrid(u0, D - cv, cu, cv)); }
  else { const cu = r.int(3, Math.floor(A / 2) - 1), cv = r.int(3, Math.floor(D / 2)), fu = r.int(2, Math.max(2, Math.floor(A / 2) - 2)), fv = r.int(2, Math.max(2, Math.floor(D / 2) - 2));
    rects.push(toGrid(left ? 0 : A - cu, D - cv, cu, cv), toGrid(left ? A - fu : 0, 0, fu, fv)); }
  const inCut = (x, y) => rects.some((q) => x >= q.x && x < q.x + q.w && y >= q.y && y < q.y + q.h);
  const inB = (x, y) => x >= b.x && y >= b.y && x < b.x + b.w && y < b.y + b.h;
  // Двері не можуть опинитися у вирізі чи біля нього
  for (const d of [b.door, b.inner].filter(Boolean)) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (inCut(d.x + i, d.y + j)) return false;
  const { x: x0, y: y0, w: cw, h: ch } = rects[0];
  // Знімок, щоб відкотити
  const snap = [];
  for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) { const i = y * w + x; snap.push([x, y, g.get(x, y), heights[i], tone[i], win[i]]); }
  const newWall = [];
  for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) {
    if (inCut(x, y)) { g.set(x, y, T.GRASS); heights[y * w + x] = 0; tone[y * w + x] = 0; win[y * w + x] = 0; continue; }
    let touch = false;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (inCut(x + i, y + j)) touch = true;
    if (touch && g.get(x, y) !== T.WALL) newWall.push([x, y]);
  }
  for (const [x, y] of newWall) { g.set(x, y, T.WALL); heights[y * w + x] = hh; tone[y * w + x] = col; win[y * w + x] = 0; }
  // Чи всі кімнати досяжні від вхідних дверей?
  const seen = new Set([b.door.y * w + b.door.x]), st = [[b.door.x, b.door.y]];
  while (st.length) {
    const [x, y] = st.pop();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy, k = ny * w + nx, c = g.get(nx, ny);
      if (!inB(nx, ny) || seen.has(k) || (c !== T.FLOOR && c !== T.DOOR)) continue;
      seen.add(k); st.push([nx, ny]);
    }
  }
  let ok = true, floor = 0;
  for (let y = b.y; y < b.y + b.h && ok; y++) for (let x = b.x; x < b.x + b.w; x++) if (g.get(x, y) === T.FLOOR) { floor++; if (!seen.has(y * w + x)) { ok = false; break; } }
  if (!ok || floor < 8) {
    for (const [x, y, c, hgt, t, wn] of snap) { const i = y * w + x; g.set(x, y, c); heights[i] = hgt; tone[i] = t; win[i] = wn; }
    return false;
  }
  // Меблі, що опинилися надворі чи в новій стіні, прибираємо (усю річ, навіть якщо в стіну заходить лише її край)
  const hit = (p) => { for (let j = p.y; j < p.y + (p.h || 1); j++) for (let i = p.x; i < p.x + (p.w || 1); i++) if (inCut(i, j) || newWall.some(([x, y]) => x === i && y === j)) return true; return false; };
  pp.clear(b.x, b.y, b.x + b.w - 1, b.y + b.h - 1, (p) => !hit(p));
  // Вікна в нових стінах, а в подвір'ячку — квіти, діжка чи лавка
  newWall.forEach(([x, y], k) => {
    if (k % 3 !== 1) return;
    const out = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => inCut(x + dx, y + dy));
    const inner = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => g.get(x + dx, y + dy) === T.FLOOR);
    const corner = [[1, 0], [-1, 0]].some(([dx]) => g.get(x + dx, y) === T.WALL) && [[0, 1], [0, -1]].some(([, dy]) => g.get(x, y + dy) === T.WALL);
    if (out && inner && !corner) { heights[y * w + x] = 0.45; win[y * w + x] = 1; }
  });
  for (const q of rects) for (const t of ['flowers', 'bush', 'barrel', 'log']) if (r.chance(0.45)) pp.add(t, r.int(q.x, q.x + q.w - 1), r.int(q.y, q.y + q.h - 1));
  b.cut = { x: x0, y: y0, w: cw, h: ch };
  b.shape = shape;
  return true;
}

// ⭕ Кругла вежа на ділянці b: стіна по колу, підлога всередині, двері до вулиці, своя обстава
function buildRound(b, ctx) {
  const { g, pp, heights, tone, w, r, elev, usedNames, areas } = ctx;
  flatten(elev, w, b.x, b.y, b.w, b.h);
  const rad = Math.min(b.w, b.h) / 2 - 0.15, cx = b.x + b.w / 2, cy = b.y + b.h / 2;
  const hh = b.type === 'tower' ? r.pick([3.4, 3.8, 4.2]) : r.pick([2.8, 3.2]);
  const col = r.pick(TONES[b.type] || TONES.house);
  const cs = roundCells(cx, cy, rad, w, ctx.h ?? 999);
  for (const c of cs) {
    if (c.edge) { g.set(c.x, c.y, T.WALL); heights[c.y * w + c.x] = hh; tone[c.y * w + c.x] = col; } else g.set(c.x, c.y, T.FLOOR);
  }
  // Двері — клітинка стіни найближча до наміченого входу; від неї стежка до вулиці
  const edges = cs.filter((c) => c.edge && cs.some((o) => !o.edge && Math.abs(o.x - c.x) + Math.abs(o.y - c.y) === 1));
  const d = edges.sort((a, c) => Math.hypot(a.x - b.door.x, a.y - b.door.y) - Math.hypot(c.x - b.door.x, c.y - b.door.y))[0];
  g.set(d.x, d.y, T.DOOR); heights[d.y * w + d.x] = 0;
  const out = { n: [0, -1], s: [0, 1], w: [-1, 0], e: [1, 0] }[b.front];
  for (let k = 1, x = d.x + out[0], y = d.y + out[1]; k < 6 && x >= b.x && y >= b.y && x < b.x + b.w && y < b.y + b.h; k++, x += out[0], y += out[1]) if (g.get(x, y) === T.GRASS) g.set(x, y, T.PATH);
  // Гвинтові сходи вздовж стіни: починаються праворуч від дверей і йдуть угору проти годинникової стрілки
  const doorA = Math.atan2(d.y + 0.5 - cy, d.x + 0.5 - cx), stair = doorA + 0.7;
  ctx.round.push({ x: cx, y: cy, r: rad, h: hh, solid: false, top: 'cone', tone: col, door: [d.x, d.y], t: b.type, stair });
  // Обстава: під стінами — шафи й скрині, посередині — стіл
  const floor = cs.filter((c) => !c.edge && !(Math.abs(c.x - d.x) + Math.abs(c.y - d.y) <= 1));
  // Під низькими сходинками (перші ~200° підйому) меблів не ставимо
  const low = (c) => { const a = Math.atan2(c.y + 0.5 - cy, c.x + 0.5 - cx); const t = ((a - stair) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2); return t < 3.5; };
  const byWall = floor.filter((c) => !low(c) && cs.some((o) => o.edge && Math.abs(o.x - c.x) + Math.abs(o.y - c.y) === 1)).sort(() => r.next() - 0.5);
  const mid = floor.sort((a, c) => Math.hypot(a.x + 0.5 - cx, a.y + 0.5 - cy) - Math.hypot(c.x + 0.5 - cx, c.y + 0.5 - cy))[0];
  const kit = b.type === 'tower' ? ['shelf', 'shelf', 'chest', 'cauldron', 'crystal', 'candles', 'bed'] : ['weapons', 'barrel', 'crate', 'torch', 'bed', 'chest'];
  for (const t of kit) { const c = byWall.pop(); if (c) pp.add(t, c.x, c.y); }
  if (mid) pp.add('table', mid.x, mid.y);
  if (b.type === 'tower' && mid) pp.add('candles', mid.x, mid.y, { on: true });
  const dd = B[b.type];
  const names = dd.names.filter((n) => !usedNames.has(n));
  const nm = names.length ? r.pick(names) : '';
  if (nm) usedNames.add(nm);
  areas.push({ type: b.type, label: `${dd.icon} ${dd.label}${nm ? ` «${nm}»` : ''}`, notes: dd.notes.length ? r.pick(dd.notes) : '', x: b.x, y: b.y, w: b.w, h: b.h });
}

/* ---------------- Обстава будинків ----------------
   Будинок ділиться на кімнати (перегородка → передня й задня), і кожна кімната має роль: світлиця з кухнею, спальня,
   зала таверни, кухня, казарма… Меблі стоять «як у житті»: ліжко 1×2 головою до стіни, біля нього тумба зі свічкою
   й скриня в ногах; стіл посередині, стільці обличчям до нього, а на стільниці — миски, кухлі, свічки (on: true);
   шафи, полиці й камін — під глухими стінами, не перед вікнами; прохід від дверей лишається вільним. */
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
  const { put, obj, onTop, area, slots, atWall, bed, tableSet, rug, clutter, stuff } = roomKit(g, pp, r, { isWin, door: b.door, res });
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
