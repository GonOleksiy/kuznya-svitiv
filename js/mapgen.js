import { genCity, makeRelief, roundElev } from './citygen.js';
import { roomKit, K, FOOD, STUDY, BOTTLES } from './roomkit.js';
import { dress } from './dress.js';
// Генератор локацій. Видає чисті дані: сітку клітинок + список предметів.
// Той самий формат зможе видавати ШІ, а рендер намалює його однаково.

export const T = { VOID: 0, FLOOR: 1, WALL: 2, DOOR: 3, WATER: 4, GRASS: 5, PATH: 6 };
export const WALKABLE = new Set([T.FLOOR, T.DOOR, T.GRASS, T.PATH]);

export const THEMES = {
  dungeon: 'Підземелля',
  cave: 'Печера',
  tavern: 'Таверна',
  forest: 'Ліс',
  city: 'Місто / село',
};

const DIRS4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// Детермінований генератор випадкових чисел (однакове зерно → однакова карта)
export function makeRng(seedStr) {
  let h = 1779033703 ^ seedStr.length;
  for (let i = 0; i < seedStr.length; i++) {
    h = Math.imul(h ^ seedStr.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    int: (min, max) => min + Math.floor(next() * (max - min + 1)),
    range: (min, max) => min + next() * (max - min),
    pick: (arr) => arr[Math.floor(next() * arr.length)],
    chance: (p) => next() < p,
  };
}

export class Grid {
  constructor(w, h, fill) { this.w = w; this.h = h; this.c = new Uint8Array(w * h).fill(fill); }
  in(x, y) { return x >= 0 && y >= 0 && x < this.w && y < this.h; }
  get(x, y) { return this.in(x, y) ? this.c[y * this.w + x] : T.VOID; }
  set(x, y, v) { if (this.in(x, y)) this.c[y * this.w + x] = v; }
  fillRect(x, y, w, h, v) { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.set(i, j, v); }
}

export function propPlacer(grid) {
  const used = new Set();
  const props = [];
  const key = (x, y) => y * grid.w + x;
  return {
    props,
    free(x, y, w = 1, h = 1) {
      for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) {
        if (!grid.in(i, j) || used.has(key(i, j))) return false;
      }
      return true;
    },
    // Прибрати предмети, що стоять у прямокутнику (крім keep(p))
    clear(x0, y0, x1, y1, keep = () => false) {
      for (let k = props.length - 1; k >= 0; k--) {
        const p = props[k];
        if (p.x < x0 || p.y < y0 || p.x > x1 || p.y > y1 || keep(p)) continue;
        for (let j = p.y; j < p.y + (p.h || 1); j++) for (let i = p.x; i < p.x + (p.w || 1); i++) used.delete(key(i, j));
        props.splice(k, 1);
      }
    },
    add(type, x, y, extra = {}) {
      const w = extra.w || 1, h = extra.h || 1;
      if (!this.free(x, y, w, h)) return false;
      for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) used.add(key(i, j));
      props.push({ type, x, y, ...extra });
      return true;
    },
  };
}

// 🌳 Гай: густа купка дерев довкола (cx, cy) з кущами під ними. ok(x, y) — чи можна садити в клітинку
export function grove(pp, r, cx, cy, rad, ok, trees = []) {
  const n = Math.round(rad * rad * 1.3);
  for (let k = 0; k < n * 4 && n > 0; k++) {
    const a = r.next() * Math.PI * 2, d = Math.sqrt(r.next()) * rad;
    const x = Math.round(cx + Math.cos(a) * d), y = Math.round(cy + Math.sin(a) * d * 0.85);
    if (!ok(x, y) || trees.some((t) => (t.x - x) ** 2 + (t.y - y) ** 2 < 2)) continue;
    const edge = d > rad * 0.65;
    if (pp.add('tree', x, y, { v: r.int(0, 3), s: edge ? r.range(1.6, 2.3) : r.range(2.3, 3.2) })) trees.push({ x, y });
  }
  for (let k = 0; k < rad * 3; k++) {
    const a = r.next() * Math.PI * 2, d = r.range(0.5, rad + 1);
    const x = Math.round(cx + Math.cos(a) * d), y = Math.round(cy + Math.sin(a) * d);
    if (ok(x, y)) pp.add(r.pick(['bush', 'bush', 'flowers', 'mushroom', 'stump']), x, y);
  }
  return trees;
}

function near(g, x, y, type, rad) {
  for (let j = -rad; j <= rad; j++) for (let i = -rad; i <= rad; i++) {
    if ((i || j) && g.get(x + i, y + j) === type) return true;
  }
  return false;
}

// Порожнеча поруч із підлогою стає стіною
function addWalls(g) {
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) {
    if (g.get(x, y) !== T.VOID) continue;
    let touch = false;
    for (let j = -1; j <= 1 && !touch; j++) for (let i = -1; i <= 1; i++) {
      const t = g.get(x + i, y + j);
      if (t === T.FLOOR || t === T.DOOR || t === T.WATER) { touch = true; break; }
    }
    if (touch) g.set(x, y, T.WALL);
  }
}

export function generateMap({ width, height, theme, seed, city }) {
  const lim = theme === 'city' ? 128 : 80;
  const w = clamp(Math.round(width) || 20, theme === 'city' ? 32 : 8, lim);
  const h = clamp(Math.round(height) || 20, theme === 'city' ? 24 : 8, lim);
  const rng = makeRng(`${theme}|${seed}|${w}x${h}`);
  if (theme === 'city') {
    const c = genCity(w, h, makeRng(`city|${seed}|${w}x${h}|${city?.kind}|${city?.walls}|${city?.river}|${city?.relief}|${city?.purpose || ''}|${city?.wallType || ''}`), city || {});
    // Малюється як «таверна» (дерев'яні підлоги, трава, міські моделі)
    return { width: w, height: h, theme: 'tavern', seed: String(seed), cells: Array.from(c.grid.c), props: c.props, spawn: c.spawn,
      locks: {}, heights: c.heights, tone: c.tone, win: c.win, elev: c.elev, areas: c.areas, round: c.round, crenel: c.crenel, gates: c.gates, wtowers: c.towers, cityName: c.name, cityIntro: c.intro, cityPurpose: c.purpose };
  }
  const fn = { dungeon: genDungeon, cave: genCave, tavern: genTavern, forest: genForest }[theme] || genDungeon;
  const { grid, props, spawn } = fn(w, h, rng);
  const locks = decorate(theme, grid, props, makeRng(`${theme}|${seed}|${w}x${h}|decor`)) || {};
  if (theme !== 'forest') dress(props, grid, makeRng(`${theme}|${seed}|${w}x${h}|dress`), () => theme);
  const out = { width: w, height: h, theme, seed: String(seed), cells: Array.from(grid.c), props, spawn, locks };
  // Лісові пагорби (окреме зерно — сама карта лишається тією ж)
  if (theme === 'forest') {
    const e = makeRelief(w, h, makeRng(`${theme}|${seed}|${w}x${h}|relief`), 1.1);
    for (let i = 0; i < w * h; i++) if (out.cells[i] === T.WATER) e[i] = Math.max(0, e[i] - 0.4);
    out.elev = roundElev(e);
  }
  return out;
}

/* ---------------- Оздоблення: смолоскипи, стяги, полиці, намети… ----------------
   Окремий генератор випадковостей (зерно + '|decor'), тож старі збережені карти лишаються тими самими —
   лише отримують декор. Предмети ставляться тільки на вільні клітинки. */
// Предмети, що висять на стіні або стоять упритул до неї (3D розвертає їх від стіни)
export const WALL_PROPS = new Set(['torch', 'banner', 'shelf']);
// Кольори ключів і замків
export const KEY_COLORS = { copper: 'Мідний', silver: 'Срібний', gold: 'Золотий', iron: 'Залізний' };

function decorate(theme, g, props, r) {
  const used = new Set();
  const key = (x, y) => y * g.w + x;
  for (const p of props) for (let j = 0; j < (p.h || 1); j++) for (let i = 0; i < (p.w || 1); i++) used.add(key(p.x + i, p.y + j));
  const free = (x, y, w = 1, h = 1, t = T.FLOOR) => {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      if (!g.in(x + i, y + j) || used.has(key(x + i, y + j)) || g.get(x + i, y + j) !== t) return false;
    }
    return true;
  };
  const add = (type, x, y, extra = {}) => {
    const w = extra.w || 1, h = extra.h || 1;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) used.add(key(x + i, y + j));
    props.push({ type, x, y, ...extra });
  };
  const nearDoor = (x, y) => near(g, x, y, T.DOOR, 1);
  const wallSide = (x, y) => DIRS4.some(([dx, dy]) => g.get(x + dx, y + dy) === T.WALL);
  const spaced = (list, x, y, d) => !list.some((p) => Math.abs(p.x - x) + Math.abs(p.y - y) < d);
  const torches = [], walls = [];

  if (theme === 'dungeon' || theme === 'tavern') {
    for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) {
      if (!free(x, y) || !wallSide(x, y) || nearDoor(x, y)) continue;
      const roll = r.next();
      if (roll < (theme === 'tavern' ? 0.05 : 0.09) && spaced(torches, x, y, 5)) { add('torch', x, y); torches.push({ x, y }); continue; }
      if (!spaced(walls, x, y, 3)) continue;
      if (theme === 'tavern' && roll < 0.13) { add('shelf', x, y); walls.push({ x, y }); } else if (roll < (theme === 'tavern' ? 0.16 : 0.09)) { add('banner', x, y); walls.push({ x, y }); }
    }
    if (theme === 'dungeon') {
      // Замкнені двері: ключ лежить в іншому місці підземелля (майстер завжди може відчинити сам)
      const doors = [];
      for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) if (g.get(x, y) === T.DOOR) doors.push({ x, y });
      const floors = [];
      for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) if (free(x, y) && !nearDoor(x, y)) floors.push({ x, y });
      const colors = Object.keys(KEY_COLORS);
      const locks = {};
      let n = 0;
      for (const d of doors) {
        if (n >= 3 || !floors.length || !r.chance(0.22)) continue;
        const c = colors[n % colors.length];
        locks[key(d.x, d.y)] = c;
        const f = floors.splice(r.int(0, floors.length - 1), 1)[0];
        if (free(f.x, f.y)) { add('key', f.x, f.y, { c }); n++; } else delete locks[key(d.x, d.y)];
      }
      return locks;
    }
    // Біля входу в таверну — ліхтарі й віз
    for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) {
      if (g.get(x, y) !== T.DOOR || g.get(x, y + 1) !== T.PATH) continue;
      for (const dx of [-1, 2]) if (free(x + dx, y + 1, 1, 1, T.GRASS)) add('lantern', x + dx, y + 1);
    }
    for (let k = 0; k < 40; k++) {
      const x = r.int(0, g.w - 1), y = r.int(0, g.h - 2);
      if (free(x, y, 1, 2, T.GRASS) && near(g, x, y, T.PATH, 1) && !near(g, x, y, T.WALL, 1)) { add('cart', x, y, { w: 1, h: 2 }); break; }
    }
  } else if (theme === 'forest') {
    const fire = props.find((p) => p.type === 'campfire');
    if (fire) {
      let tents = 0;
      for (let k = 0; k < 60 && tents < 2; k++) {
        const x = fire.x + r.int(-4, 3), y = fire.y + r.int(-4, 3);
        if (Math.abs(x - fire.x) + Math.abs(y - fire.y) < 3 || !free(x, y, 2, 2, T.GRASS)) continue;
        add('tent', x, y, { w: 2, h: 2 }); tents++;
      }
    }
    const n = Math.floor((g.w * g.h) / 110);
    for (let k = 0; k < n * 4; k++) {
      const x = r.int(0, g.w - 1), y = r.int(0, g.h - 1);
      if (free(x, y, 1, 1, T.GRASS) && !near(g, x, y, T.PATH, 1)) { add('stump', x, y); if (k > n) break; }
    }
  } else if (theme === 'cave') {
    for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) {
      if (free(x, y) && wallSide(x, y) && r.chance(0.008)) add(r.pick(['candles', 'cage', 'coffin']), x, y);
    }
  }
  return null;
}


/* ---------------- План від ШІ → карта ---------------- */
export const PROP_TYPES = [
  'barrel', 'crate', 'chest', 'sack', 'bones', 'rubble', 'rock', 'pillar', 'table', 'chair', 'counter',
  'fireplace', 'stove', 'rug', 'bed', 'mushroom', 'crystal', 'campfire', 'log', 'bush', 'flowers',
  'bridge', 'well', 'altar', 'statue', 'tree',
  'torch', 'banner', 'shelf', 'candles', 'weapons', 'cage', 'coffin', 'grave', 'tent', 'cart', 'anvil', 'cauldron', 'stump', 'lantern', 'key',
];
const PROP_SET = new Set(PROP_TYPES);

/* ---------------- 🏰 Замок для ділянки (без ШІ) ----------------
   Мури по краю з вежами в кутах, брама знизу, донжон у глибині двору, казарма й кузня біля мурів.
   wallH — висоти стін окремих частин (у клітинках), щоб мури й вежі були вищими за будинки. */
export function castleLayout(w, h, seed = 'castle') {
  const r = makeRng(String(seed));
  const T5 = Math.max(3, Math.min(5, Math.floor(Math.min(w, h) / 4)));
  const areas = [{ type: 'grass', x: 0, y: 0, w, h }];
  const ox = 1, oy = 1, ow = w - 2, oh = h - 2;
  areas.push({ type: 'building', x: ox, y: oy, w: ow, h: oh, label: 'Двір замку', wallH: 2 });
  areas.push({ type: 'path', x: ox + 1, y: oy + 1, w: ow - 2, h: oh - 2 });
  const towers = [[ox, oy], [ox + ow - T5, oy], [ox, oy + oh - T5], [ox + ow - T5, oy + oh - T5]];
  for (const [x, y] of towers) areas.push({ type: 'building', x, y, w: T5, h: T5, label: 'Вежа', wallH: 2.8 });
  const kw = Math.max(5, Math.round(ow * 0.4)), kh = Math.max(4, Math.round(oh * 0.35));
  const kx = ox + ((ow - kw) >> 1), ky = oy + T5 + 1;
  areas.push({ type: 'building', x: kx, y: ky, w: kw, h: kh, label: 'Донжон', wallH: 2.4 });
  const gx = ox + (ow >> 1);
  const doors = [{ x: gx, y: oy + oh - 1 }, { x: kx + (kw >> 1), y: ky + kh - 1 }];
  areas.push({ type: 'path', x: gx, y: ky + kh, w: 1, h: Math.max(1, oy + oh - 1 - (ky + kh)) });
  const props = [];
  const rooms = [{ role: 'throne', x: kx, y: ky, w: kw, h: kh }];
  // Казарма й кузня вздовж бічних мурів, якщо є місце
  const side = Math.min(6, kx - ox - 2);
  if (oh - T5 * 2 >= 5 && side >= 4) {
    const by = oy + T5 + 1, bh = Math.max(4, Math.min(oh - T5 * 2 - 1, 6));
    areas.push({ type: 'building', x: ox + 1, y: by, w: side, h: bh, label: 'Казарма', wallH: 1.4 });
    doors.push({ x: ox + side, y: by + (bh >> 1) });
    rooms.push({ role: 'barracks', x: ox + 1, y: by, w: side, h: bh });
    areas.push({ type: 'building', x: ox + ow - 1 - side, y: by, w: side, h: bh, label: 'Кузня', wallH: 1.4 });
    doors.push({ x: ox + ow - 1 - side, y: by + (bh >> 1) });
    rooms.push({ role: 'forge', x: ox + ow - 1 - side, y: by, w: side, h: bh });
  }
  for (const [x, y] of towers) { doors.push({ x: x === ox ? x + T5 - 1 : x, y: y + (T5 >> 1) }); rooms.push({ role: 'tower', x, y, w: T5, h: T5 }); }
  // Меблі ставить furnishCastle (у layoutToMap): тронна зала, вежі, казарма, кузня й двір
  const yard = { x0: ox + 1, y0: oy + 1, x1: ox + ow - 2, y1: oy + oh - 2 };
  return { name: 'Замок', style: 'dungeon', outside: 'grass', areas, doors, props, rooms, yard, seed: `${seed}|${r.int(0, 1e9)}` };
}

export function layoutToMap(layout, width, height) {
  const w = clamp(Math.round(width) || 20, 8, 80);
  const h = clamp(Math.round(height) || 20, 8, 80);
  const g = new Grid(w, h, layout.outside === 'grass' ? T.GRASS : T.VOID);
  const clipRect = (a) => {
    const x0 = clamp(a.x | 0, 0, w - 1), y0 = clamp(a.y | 0, 0, h - 1);
    const x1 = clamp((a.x | 0) + Math.max(1, a.w | 0) - 1, 0, w - 1);
    const y1 = clamp((a.y | 0) + Math.max(1, a.h | 0) - 1, 0, h - 1);
    return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
  };
  const PAINT = { room: T.FLOOR, corridor: T.FLOOR, wall: T.WALL, water: T.WATER, path: T.PATH, grass: T.GRASS, void: T.VOID };
  for (const a of layout.areas || []) {
    const r = clipRect(a);
    if (a.type === 'building') {
      g.fillRect(r.x, r.y, r.w, r.h, T.WALL);
      if (r.w >= 3 && r.h >= 3) g.fillRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2, T.FLOOR);
    } else if (a.type in PAINT) {
      g.fillRect(r.x, r.y, r.w, r.h, PAINT[a.type]);
    }
  }
  addWalls(g);
  const locks = {};
  for (const d of layout.doors || []) {
    if (!g.in(d.x, d.y)) continue;
    g.set(d.x, d.y, T.DOOR);
    if (d.lock && KEY_COLORS[d.lock]) locks[d.y * w + d.x] = d.lock;
  }

  const pp = propPlacer(g);
  for (const p of layout.props || []) {
    if (!PROP_SET.has(p.type) || !g.in(p.x, p.y)) continue;
    const r = clipRect(p);
    const t = g.get(r.x, r.y);
    if (t === T.WALL || t === T.VOID || t === T.DOOR) continue;
    const extra = { w: r.w, h: r.h };
    if (p.type === 'tree') Object.assign(extra, { v: (r.x * 7 + r.y * 13) % 4, s: 1.9 + ((r.x * 31 + r.y * 17) % 10) / 10 });
    if (p.type === 'key') extra.c = KEY_COLORS[p.c] ? p.c : 'copper';
    pp.add(p.type, r.x, r.y, extra);
  }
  if (layout.rooms) furnishCastle(g, pp, makeRng(`castle-furnish|${layout.seed || layout.name}|${w}x${h}`), layout);

  // Де з'являться герої: біля дверей, що ведуть назовні, або в першій кімнаті
  let spawn = null;
  const walk = (x, y) => WALKABLE.has(g.get(x, y));
  for (const d of layout.doors || []) {
    for (const [dx, dy] of DIRS4) {
      if (!spawn && walk(d.x + dx, d.y + dy) && (g.get(d.x - dx, d.y - dy) === T.GRASS || g.get(d.x - dx, d.y - dy) === T.PATH)) spawn = { x: d.x + dx, y: d.y + dy };
    }
  }
  if (!spawn) {
    const first = (layout.areas || []).find((a) => a.type === 'room' || a.type === 'building') || layout.areas?.[0];
    spawn = first ? { x: clamp((first.x | 0) + ((first.w | 0) >> 1), 0, w - 1), y: clamp((first.y | 0) + ((first.h | 0) >> 1), 0, h - 1) } : { x: w >> 1, y: h >> 1 };
  }
  return {
    width: w,
    height: h,
    theme: ['dungeon', 'cave', 'tavern', 'forest'].includes(layout.style) ? layout.style : 'dungeon',
    seed: layout.name || 'ai',
    cells: Array.from(g.c),
    props: pp.props,
    spawn,
    locks,
  };
}

/* ---------------- Обстава замку ----------------
   Донжон — тронна зала (трон-вівтар біля дальньої стіни, килим до дверей, стяги, бенкетні столи або колони),
   вежі — вартові (стійки зі зброєю, бочки, ящики), казарма й кузня — як у підземеллі, а двір живе:
   колодязь, тренувальні опудала, ятки, сіно й віз біля мурів, прапори біля брами. Стежки від брами до всіх дверей вільні. */
function furnishCastle(g, pp, r, layout) {
  const res = new Set();
  const kit = roomKit(g, pp, r, { res });
  const { finish, put, atWall, bed, tableSet, stuff, clutter, center } = kit;
  const doors = layout.doors || [];
  // Клітинки біля дверей зсередини будівель — вільні
  for (const d of doors) for (const [dx, dy] of DIRS4) {
    if (g.get(d.x + dx, d.y + dy) === T.FLOOR) { res.add(K(d.x + dx, d.y + dy)); if (g.get(d.x + 2 * dx, d.y + 2 * dy) === T.FLOOR) res.add(K(d.x + 2 * dx, d.y + 2 * dy)); }
  }
  // Двір: найкоротші стежки від брами до всіх дверей лишаються вільними
  const W = g.w, yard = (x, y) => g.get(x, y) === T.PATH;
  const gate = doors[0];
  const start = gate && DIRS4.map(([dx, dy]) => ({ x: gate.x + dx, y: gate.y + dy })).find((c) => yard(c.x, c.y));
  if (start) {
    const prev = new Int32Array(W * g.h).fill(-2);
    const q = [start.y * W + start.x];
    prev[q[0]] = -1;
    for (let i = 0; i < q.length; i++) {
      const c = q[i], x = c % W, y = (c / W) | 0;
      for (const [dx, dy] of DIRS4) {
        const n = (y + dy) * W + x + dx;
        if (g.in(x + dx, y + dy) && prev[n] === -2 && yard(x + dx, y + dy)) { prev[n] = c; q.push(n); }
      }
    }
    for (const d of doors.slice(1)) {
      const out = DIRS4.map(([dx, dy]) => (d.y + dy) * W + d.x + dx).find((n) => prev[n] !== undefined && prev[n] !== -2);
      for (let c = out; c != null && c >= 0; c = prev[c]) res.add(K(c % W, (c / W) | 0));
    }
    res.add(K(start.x, start.y));
  }
  const yardFree = (x, y, w = 1, h = 1) => {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (!yard(i, j) || res.has(K(i, j))) return false;
    return pp.free(x, y, w, h);
  };
  const yardPut = (type, x, y, extra = {}) => yardFree(x, y, extra.w || 1, extra.h || 1) && pp.add(type, x, y, extra);

  for (const R0 of layout.rooms || []) {
    const R = finish({ x0: R0.x + 1, y0: R0.y + 1, x1: R0.x + R0.w - 2, y1: R0.y + R0.h - 2, door: R0.door });
    if (R.w < 1 || R.h < 1) continue;
    switch (R0.role) {
      case 'throne': {
        const cx = Math.round(R.cx);
        // Прохід від дверей до трону — килим
        for (let y = R.y0 + 1; y <= R.y1; y++) res.add(K(cx, y));
        put('altar', cx, R.y0, { face: 's' });
        put('statue', cx - 1, R.y0); put('statue', cx + 1, R.y0);
        if (R.h >= 3) pp.props.unshift({ type: 'rug', x: cx, y: R.y0 + 1, w: 1, h: R.h - 1 });
        for (const dx of [-2, 2]) put('chest', cx + dx, R.y0, { face: 's' });
        // Бенкетні столи по боках від проходу або ряди колон
        const L = finish({ x0: R.x0, y0: R.y0 + 1, x1: cx - 2, y1: R.y1 }), Rt = finish({ x0: cx + 2, y0: R.y0 + 1, x1: R.x1, y1: R.y1 });
        if (L.w >= 4 && L.h >= 3) {
          for (const S of [L, Rt]) tableSet(S, { size: Math.min(4, S.w - 2), items: FOOD, chairs: 0.9 });
        } else {
          for (let y = R.y0 + 2; y <= R.y1 - 1; y += 2) { put('pillar', cx - 2, y); put('pillar', cx + 2, y); }
        }
        atWall(R, 'banner', { n: 4, corner: false });
        atWall(R, 'candles', { n: 2, corner: true });
        atWall(R, 'torch', { n: 2 });
        break;
      }
      case 'tower': {
        atWall(R, 'weapons', { n: 1, corner: true });
        stuff(R, ['barrel', 'crate', 'sack'], r.int(1, 2));
        atWall(R, 'torch', { n: 1 });
        break;
      }
      case 'barracks': {
        const n = Math.max(2, Math.min(6, Math.floor((R.w * R.h) / 5)));
        for (let k = 0; k < n; k++) bed(R, { stand: false, chest: 0.6 });
        atWall(R, 'weapons', { n: 2 });
        tableSet(R, { size: 1, items: ['q_mug', 'q_mug', 'kk_candle_lit'], chairs: 0.6 });
        break;
      }
      case 'forge':
        atWall(R, 'stove', { far: true });
        center(R, 'anvil');
        atWall(R, 'obj', { m: () => r.pick(['ks_workbench', 'ks_workbench_anvil', 'ks_workbench_grind']), n: 2 });
        atWall(R, 'weapons', { n: 1 });
        stuff(R, ['barrel', 'crate'], 2);
        clutter(R, ['q_bucket_metal', 'q_bucket_wooden_1'], 1);
        break;
    }
  }

  // ── Двір ──
  const Y = layout.yard;
  if (!Y) return;
  const cells = [];
  for (let y = Y.y0; y <= Y.y1; y++) for (let x = Y.x0; x <= Y.x1; x++) if (yardFree(x, y)) cells.push({ x, y });
  const byWall = (x, y) => DIRS4.some(([dx, dy]) => g.get(x + dx, y + dy) === T.WALL);
  const near = (list, x, y, d) => list.filter((c) => Math.abs(c.x - x) + Math.abs(c.y - y) <= d);
  const gx = gate ? gate.x : Math.round((Y.x0 + Y.x1) / 2), gy = gate ? gate.y : Y.y1;
  // Прапори обабіч брами
  for (const dx of [-2, 2]) yardPut('obj', gx + dx, gy - 1, { m: 'kc_flag' });
  // Колодязь — ближче до середини двору
  const mid = cells.filter((c) => !byWall(c.x, c.y) && yardFree(c.x - 1, c.y - 1, 3, 3)).sort((a, b) => Math.hypot(a.x - gx, a.y - (gy - 4)) - Math.hypot(b.x - gx, b.y - (gy - 4)) + r.range(-1, 1));
  for (const c of mid) if (Math.abs(c.x - gx) >= 3 && yardPut('well', c.x, c.y)) break;
  // Вільна ділянка w×h (і вільні ряди над і під нею, щоб навколо можна було пройти), найближча до цілі (tx, ty)
  const spot = (w, h, tx, ty, side) => {
    let best = null;
    for (const c of cells) {
      if (side && Math.sign(c.x + w / 2 - gx) !== side) continue;
      if (!yardFree(c.x, c.y, w, h) || !yardFree(c.x, c.y - 1, w, 1) || !yardFree(c.x, c.y + h, w, 1)) continue;
      const d = Math.hypot(c.x + w / 2 - tx, c.y + h / 2 - ty) + r.next() * 0.8;
      if (!best || d < best.d) best = { ...c, d };
    }
    return best;
  };
  const left = r.chance(0.5) ? -1 : 1;
  const midY = (Y.y0 + Y.y1) / 2 + (Y.y1 - Y.y0) / 4;
  // Тренувальний майданчик: ряд опудал обличчям до брами, поруч стійка зі зброєю
  const tr = spot(3, 1, gx + left * (Y.x1 - Y.x0) / 4, midY, left);
  if (tr) {
    for (let i = 0; i < 3; i++) yardPut('obj', tr.x + i, tr.y, { m: 'q_dummy', face: 's' });
    yardPut('weapons', tr.x + (left < 0 ? 3 : -1), tr.y);
  }
  // Ятки з крамом з іншого боку від брами
  for (let k = 0; k < 2; k++) {
    const st = spot(1, 1, gx - left * (Y.x1 - Y.x0) / 4 + k * 2, midY, -left);
    if (!st) break;
    yardPut('obj', st.x, st.y, { m: r.pick(['kt_stall', 'kt_stall_red', 'kt_stall_green']), face: 's' });
    yardPut(r.pick(['crate', 'barrel', 'sack']), st.x + 1, st.y);
  }
  // Під мурами: сіно, віз, бочки, ящики
  const wallCells = kit.shuffle(cells.filter((c) => byWall(c.x, c.y) && yardFree(c.x, c.y)));
  let hay = 0, misc = 0;
  for (const c of wallCells) {
    if (hay < 3 && yardPut('obj', c.x, c.y, { m: 'kg_hay_bale' })) { hay++; continue; }
    if (misc < Math.max(4, Math.floor(cells.length / 25)) && yardPut(r.pick(['barrel', 'crate', 'crate', 'sack']), c.x, c.y)) misc++;
  }
  for (const c of kit.shuffle(cells.slice())) if (yardPut('cart', c.x, c.y, { w: 1, h: 2 })) break;
  // Смолоскипи на мурах
  let t = 0;
  for (const c of wallCells) { if (t >= 6) break; if (near(pp.props.filter((p) => p.type === 'torch'), c.x, c.y, 5).length) continue; if (yardPut('torch', c.x, c.y)) t++; }
}

/* ---------------- Підземелля: кімнати + коридори ---------------- */
function genDungeon(w, h, r) {
  const g = new Grid(w, h, T.VOID);
  const rooms = [];
  const target = clamp(Math.round((w * h) / 70), 2, 30);
  for (let i = 0; i < target * 30 && rooms.length < target; i++) {
    const rw = r.int(3, Math.min(9, w - 4));
    const rh = r.int(3, Math.min(8, h - 4));
    const x = r.int(1, w - rw - 1);
    const y = r.int(1, h - rh - 1);
    if (rooms.some((o) => x - 2 < o.x + o.w && x + rw + 2 > o.x && y - 2 < o.y + o.h && y + rh + 2 > o.y)) continue;
    rooms.push({ x, y, w: rw, h: rh, cx: x + (rw >> 1), cy: y + (rh >> 1) });
  }
  if (!rooms.length) rooms.push({ x: 1, y: 1, w: w - 2, h: h - 2, cx: w >> 1, cy: h >> 1 });
  rooms.forEach((o) => g.fillRect(o.x, o.y, o.w, o.h, T.FLOOR));

  const corridor = (a, b) => {
    let x = a.cx, y = a.cy;
    const sx = () => { while (x !== b.cx) { x += Math.sign(b.cx - x); g.set(x, y, T.FLOOR); } };
    const sy = () => { while (y !== b.cy) { y += Math.sign(b.cy - y); g.set(x, y, T.FLOOR); } };
    if (r.chance(0.5)) { sx(); sy(); } else { sy(); sx(); }
  };
  // З'єднуємо найближчі кімнати (дерево), щоб усе було досяжним
  const linked = [rooms[0]];
  const rest = rooms.slice(1);
  while (rest.length) {
    let bi = 0, best = linked[0], bd = Infinity;
    rest.forEach((o, i) => linked.forEach((c) => {
      const d = Math.abs(o.cx - c.cx) + Math.abs(o.cy - c.cy);
      if (d < bd) { bd = d; bi = i; best = c; }
    }));
    const room = rest.splice(bi, 1)[0];
    corridor(best, room);
    linked.push(room);
  }
  // Кілька петель, щоб не було лише тупиків
  for (let i = 0; i < Math.floor(rooms.length / 4); i++) {
    const a = r.pick(rooms), b = r.pick(rooms);
    if (a !== b) corridor(a, b);
  }
  addWalls(g);

  // Двері там, де коридор входить у кімнату
  const solid = (t) => t === T.WALL || t === T.VOID;
  for (const o of rooms) {
    for (let x = o.x - 1; x <= o.x + o.w; x++) for (let y = o.y - 1; y <= o.y + o.h; y++) {
      const ring = x === o.x - 1 || x === o.x + o.w || y === o.y - 1 || y === o.y + o.h;
      if (!ring || g.get(x, y) !== T.FLOOR) continue;
      const l = solid(g.get(x - 1, y)), rr = solid(g.get(x + 1, y));
      const u = solid(g.get(x, y - 1)), d = solid(g.get(x, y + 1));
      if (((l && rr && !u && !d) || (u && d && !l && !rr)) && r.chance(0.7)) g.set(x, y, T.DOOR);
    }
  }

  const pp = propPlacer(g);
  furnishDungeon(g, pp, r, rooms);
  return { grid: g, props: pp.props, spawn: { x: rooms[0].cx, y: rooms[0].cy } };
}

/* ---------------- Обстава підземелля ----------------
   Кожна кімната отримує призначення: вхід, казарма, комора, святилище, тюрма, скарбниця, склеп, бібліотека,
   їдальня, кузня, лабораторія, а найдальша велика — лігво ватажка. Меблі стоять за призначенням (набір roomkit.js),
   а прохід від кожного входу до середини кімнати лишається вільним, тож усі двері досяжні. */
const DUNGEON_ROLES = {
  barracks: { min: 12 }, storage: { min: 6 }, shrine: { min: 16 }, prison: { min: 9 }, treasury: { min: 6, max: 30 },
  crypt: { min: 12 }, library: { min: 9 }, mess: { min: 16 }, forge: { min: 9 }, lab: { min: 9 },
};
function furnishDungeon(g, pp, r, rooms) {
  const res = new Set();
  const kit = roomKit(g, pp, r, { res });
  const { finish, put, atWall, bed, tableSet, clutter, stuff, center, slots } = kit;
  const Rs = rooms.map((o) => finish({ x0: o.x, y0: o.y, x1: o.x + o.w - 1, y1: o.y + o.h - 1 }));
  // Входи кімнат і вільні стежки від них до середини
  for (const R of Rs) {
    const ops = [];
    for (let y = R.y0; y <= R.y1; y++) for (let x = R.x0; x <= R.x1; x++) {
      if (x !== R.x0 && x !== R.x1 && y !== R.y0 && y !== R.y1) continue;
      for (const [dx, dy] of DIRS4) {
        const nx = x + dx, ny = y + dy;
        if (nx >= R.x0 && nx <= R.x1 && ny >= R.y0 && ny <= R.y1) continue;
        const t = g.get(nx, ny);
        if (t === T.FLOOR || t === T.DOOR) { ops.push({ x, y }); break; }
      }
    }
    R.door = ops[0] || { x: Math.round(R.cx), y: R.y1 };
    const cx = Math.round(R.cx), cy = Math.round(R.cy);
    res.add(K(cx, cy));
    for (const o of ops) {
      for (let x = Math.min(o.x, cx); x <= Math.max(o.x, cx); x++) res.add(K(x, o.y));
      for (let y = Math.min(o.y, cy); y <= Math.max(o.y, cy); y++) res.add(K(cx, y));
    }
  }
  const area = (R) => R.w * R.h;
  // Ролі: вхід — перша кімната, лігво — найдальша з великих, решта — з колоди без повторів (поки вистачає)
  const roles = Rs.map(() => null);
  roles[0] = 'entrance';
  const far = Rs.map((R, i) => ({ i, d: Math.hypot(R.cx - Rs[0].cx, R.cy - Rs[0].cy), a: area(R) }))
    .filter((o) => o.i > 0 && o.a >= 20).sort((a, b) => b.d - a.d)[0];
  if (far) roles[far.i] = 'lair';
  let deck = [];
  for (let i = 1; i < Rs.length; i++) {
    if (roles[i]) continue;
    const a = area(Rs[i]);
    const ok = (k) => a >= DUNGEON_ROLES[k].min && a <= (DUNGEON_ROLES[k].max || 1e9);
    if (!deck.some(ok)) deck = kit.shuffle(Object.keys(DUNGEON_ROLES));
    const k = deck.find(ok) || 'storage';
    if (deck.includes(k)) deck.splice(deck.indexOf(k), 1);
    roles[i] = k;
  }
  const pillars = (R) => {
    if (R.w < 6 || R.h < 5) return;
    for (const [x, y] of [[R.x0 + 1, R.y0 + 1], [R.x1 - 1, R.y0 + 1], [R.x0 + 1, R.y1 - 1], [R.x1 - 1, R.y1 - 1]]) put('pillar', x, y);
  };
  const debris = (R, n) => { // кістки й уламки
    for (let i = 0; i < n; i++) put(r.pick(['bones', 'rubble', 'bones']), r.int(R.x0, R.x1), r.int(R.y0, R.y1));
  };
  // Предмет під дальньою від входу стіною, обличчям до кімнати
  const farWall = (R, type, extra = {}) => {
    const s = slots(R).filter((q) => !q.corner).sort((a, b) => b.far - a.far);
    for (const q of s) if (put(type, q.x, q.y, { face: { n: 's', s: 'n', w: 'e', e: 'w' }[q.d], ...extra })) return q;
    return null;
  };
  Rs.forEach((R, i) => {
    switch (roles[i]) {
      case 'entrance':
        stuff(R, ['crate', 'barrel', 'sack'], r.int(1, 3));
        if (r.chance(0.5)) atWall(R, 'banner', { n: 1 });
        break;
      case 'barracks': {
        const n = Math.min(6, Math.max(2, Math.floor(area(R) / 8)));
        for (let k = 0; k < n; k++) bed(R, { stand: false, chest: 0.7 });
        atWall(R, 'weapons', { tall: true, n: r.int(1, 2) });
        tableSet(R, { size: 1, items: ['q_mug', 'q_mug', 'kk_candle_lit', 'kk_plate'], chairs: 0.7 });
        break;
      }
      case 'storage':
        stuff(R, ['crate', 'crate', 'barrel', 'sack', 'barrel'], Math.max(3, Math.floor(area(R) / 4)));
        clutter(R, ['kk_keg', 'q_bucket_wooden_1', 'q_crate_wooden'], 1);
        break;
      case 'shrine':
        pillars(R);
        farWall(R, 'altar');
        atWall(R, 'candles', { n: 2, corner: false });
        atWall(R, 'statue', { corner: true, n: 2 });
        if (r.chance(0.6)) atWall(R, 'banner', { n: 2 });
        break;
      case 'prison':
        atWall(R, 'cage', { n: Math.min(4, Math.max(2, Math.floor(area(R) / 6))) });
        clutter(R, ['q_chain_coil', 'q_bucket_wooden_1', 'q_chain_coil'], r.int(1, 2));
        debris(R, r.int(2, 3));
        if (r.chance(0.5)) tableSet(R, { size: 1, items: ['q_key_gold', 'kk_candle_lit', 'q_mug'], chairs: 0.5 });
        break;
      case 'treasury': {
        const n = r.int(2, 3);
        for (let k = 0; k < n; k++) atWall(R, 'chest', { corner: k === 0 ? true : null, far: k === 0 });
        clutter(R, ['q_coin_pile', 'q_coin_pile_2', 'kk_coin_stack_large'], r.int(2, 3));
        atWall(R, 'statue', { corner: true });
        break;
      }
      case 'crypt':
        // Труни рядами посередині, свічники під стінами
        for (let y = R.y0 + 1; y <= R.y1 - 1; y += 2) for (let x = R.x0 + 1; x <= R.x1 - 1; x += 2) if (r.chance(0.75)) put('coffin', x, y);
        atWall(R, 'candles', { n: 2 });
        debris(R, r.int(1, 3));
        break;
      case 'library':
        atWall(R, 'obj', { tall: true, n: Math.max(3, Math.floor((R.w + R.h) * 0.6)), m: () => r.pick(['q_bookcase_2', 'q_bookcase_2', 'kk_shelves']) });
        tableSet(R, { size: area(R) >= 20 ? 2 : 1, items: STUDY, chairs: 0.6 });
        atWall(R, 'obj', { m: 'q_bookstand' });
        break;
      case 'mess':
        pillars(R);
        tableSet(R, { size: Math.min(4, Math.max(2, Math.max(R.w, R.h) - 3)), items: FOOD, chairs: 0.85 });
        atWall(R, r.chance(0.5) ? 'fireplace' : 'stove', { far: true });
        stuff(R, ['barrel', 'sack', 'crate'], r.int(2, 3));
        clutter(R, ['kk_keg', 'q_pot_1', 'q_bucket_wooden_1'], 1);
        break;
      case 'forge':
        atWall(R, 'stove', { far: true });
        center(R, 'anvil');
        atWall(R, 'obj', { m: () => r.pick(['ks_workbench', 'ks_workbench_anvil', 'ks_workbench_grind']), n: 2 });
        atWall(R, 'weapons', { n: 2 });
        stuff(R, ['barrel', 'crate'], 2);
        break;
      case 'lab':
        center(R, 'cauldron');
        atWall(R, 'obj', { tall: true, n: 2, m: 'q_shelf_small_bottles' });
        tableSet(R, { size: 2, items: BOTTLES, chairs: 0.3 });
        atWall(R, 'obj', { m: 'q_bookstand' });
        break;
      case 'lair': {
        pillars(R);
        const q = farWall(R, 'chest');
        if (q) { // по боках скрині — статуї
          for (const [ax, ay] of q.d === 'n' || q.d === 's' ? [[-1, 0], [1, 0]] : [[0, -1], [0, 1]]) put('statue', q.x + ax, q.y + ay);
        }
        atWall(R, 'banner', { n: 2 });
        atWall(R, 'candles', { n: 2, corner: true });
        clutter(R, ['q_coin_pile', 'q_coin_pile_2'], 2);
        debris(R, r.int(2, 4));
        break;
      }
    }
  });
}

/* ---------------- Печера: клітинний автомат ---------------- */
function largestRegion(solid, w, h) {
  const seen = new Uint8Array(w * h);
  let best = [];
  for (let i = 0; i < w * h; i++) {
    if (solid[i] || seen[i]) continue;
    const region = [], stack = [i];
    seen[i] = 1;
    while (stack.length) {
      const c = stack.pop();
      region.push(c);
      const x = c % w, y = (c / w) | 0;
      for (const [dx, dy] of DIRS4) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const n = ny * w + nx;
        if (!solid[n] && !seen[n]) { seen[n] = 1; stack.push(n); }
      }
    }
    if (region.length > best.length) best = region;
  }
  return best;
}

function genCave(w, h, r) {
  let best = [];
  for (let attempt = 0; attempt < 6; attempt++) {
    const fill = 0.45 - attempt * 0.03;
    const border = (x, y) => x === 0 || y === 0 || x === w - 1 || y === h - 1;
    let solid = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) solid[y * w + x] = border(x, y) || r.chance(fill) ? 1 : 0;
    for (let it = 0; it < 5; it++) {
      const nx = new Uint8Array(w * h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        let n = 0;
        for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
          if (!i && !j) continue;
          const xx = x + i, yy = y + j;
          if (xx < 0 || yy < 0 || xx >= w || yy >= h || solid[yy * w + xx]) n++;
        }
        const idx = y * w + x;
        nx[idx] = border(x, y) ? 1 : n >= 5 ? 1 : n <= 3 ? 0 : solid[idx];
      }
      solid = nx;
    }
    best = largestRegion(solid, w, h);
    if (best.length >= w * h * 0.25) break;
  }

  const g = new Grid(w, h, T.VOID);
  for (const i of best) g.c[i] = T.FLOOR;
  addWalls(g);

  // Підземні озерця
  const pools = r.int(0, 2) + (w * h > 600 ? 1 : 0);
  for (let p = 0; p < pools; p++) {
    const start = r.pick(best);
    const size = r.int(4, Math.max(5, Math.floor((w * h) / 60)));
    const queue = [start];
    let done = 0;
    while (queue.length && done < size) {
      const c = queue.splice(r.int(0, queue.length - 1), 1)[0];
      if (g.c[c] !== T.FLOOR) continue;
      g.c[c] = T.WATER;
      done++;
      const x = c % w, y = (c / w) | 0;
      for (const [dx, dy] of DIRS4) if (g.get(x + dx, y + dy) === T.FLOOR) queue.push((y + dy) * w + x + dx);
    }
  }

  const floors = best.filter((i) => g.c[i] === T.FLOOR);
  const pp = propPlacer(g);
  const count = Math.floor(floors.length / 14);
  for (let k = 0; k < count; k++) {
    const c = r.pick(floors);
    const x = c % w, y = (c / w) | 0;
    const byWall = near(g, x, y, T.WALL, 1);
    const type = byWall ? r.pick(['rock', 'rock', 'mushroom', 'crystal', 'rubble']) : r.pick(['rock', 'bones', 'mushroom']);
    pp.add(type, x, y);
  }

  let spawn = { x: w >> 1, y: h >> 1 }, bd = Infinity;
  for (const c of floors) {
    const x = c % w, y = (c / w) | 0;
    const d = (x - w / 2) ** 2 + (y - h / 2) ** 2;
    if (d < bd) { bd = d; spawn = { x, y }; }
  }
  return { grid: g, props: pp.props, spawn };
}

/* ---------------- Таверна: будівля з залом, кухнею, коморою ---------------- */
function genTavern(w, h, r) {
  const g = new Grid(w, h, T.GRASS);
  const pp = propPlacer(g);
  const onTop = (m, fx, fz) => pp.props.push({ type: 'obj', m, x: Math.floor(fx), y: Math.floor(fz), fx: +fx.toFixed(2), fz: +fz.toFixed(2), on: true });
  const m = w >= 18 && h >= 14 ? 2 : 1;
  const bx = m, by = m;
  const bw = w - 2 * m;
  const bh = h - 2 * m - (h >= 12 ? 2 : 0);
  g.fillRect(bx, by, bw, bh, T.WALL);
  g.fillRect(bx + 1, by + 1, bw - 2, bh - 2, T.FLOOR);
  const ix0 = bx + 1, iy0 = by + 1, ix1 = bx + bw - 2, iy1 = by + bh - 2;
  let hx1 = ix1;

  if (bw >= 16 && bh >= 8) {
    const k = clamp(Math.round((bw - 2) * 0.3), 4, 8);
    const wx = ix1 - k;
    for (let y = iy0; y <= iy1; y++) g.set(wx, y, T.WALL);
    hx1 = wx - 1;
    const two = bh >= 11;
    const midY = Math.floor((iy0 + iy1) / 2);
    if (two) for (let x = wx + 1; x <= ix1; x++) g.set(x, midY, T.WALL);
    const kTop = iy0, kBot = two ? midY - 1 : iy1;
    const kDoor = { x: wx, y: r.int(kTop + 1, kBot) };
    g.set(kDoor.x, kDoor.y, T.DOOR);
    let sDoor = null;
    if (two) { sDoor = { x: wx, y: r.int(midY + 1, iy1) }; g.set(sDoor.x, sDoor.y, T.DOOR); }
    // Прохід від дверей углиб кімнати лишається вільним
    const res = new Set();
    for (const d of [kDoor, sDoor].filter(Boolean)) { res.add(K(d.x + 1, d.y)); res.add(K(d.x + 2, d.y)); }
    const kit = roomKit(g, pp, r, { res });
    // Кухня
    const KR = kit.finish({ x0: wx + 1, y0: kTop, x1: ix1, y1: kBot, door: kDoor });
    kit.atWall(KR, 'stove', { far: true });
    kit.atWall(KR, 'obj', { tall: true, n: 2, m: () => r.pick(['q_cabinet', 'q_shelf_arch', 'q_shelf_small_bottles']) });
    kit.tableSet(KR, { size: 2, items: ['kk_plate_food_a', 'kk_plate_food_b', 'kk_plate_stack', 'q_pot_1', 'q_bucket_metal'], chairs: 0.2 });
    kit.stuff(KR, ['barrel', 'sack', 'crate'], r.int(2, 3));
    kit.clutter(KR, ['q_barrel_apples', 'q_bucket_wooden_1', 'q_farmcrate_apple'], 1);
    // Комора: запаси під усіма стінами
    if (two) {
      const SR = kit.finish({ x0: wx + 1, y0: midY + 1, x1: ix1, y1: iy1, door: sDoor });
      kit.stuff(SR, ['crate', 'barrel', 'sack', 'barrel', 'crate'], Math.max(3, Math.floor((SR.w * SR.h) / 2.5)));
      kit.clutter(SR, ['kk_keg', 'q_barrel_apples', 'q_farmcrate_apple'], r.int(1, 2));
    }
  }

  const hallW = hx1 - ix0 + 1;
  const doorX = ix0 + Math.floor(hallW / 2);
  g.set(doorX, by + bh - 1, T.DOOR);
  for (let y = by + bh; y < h; y++) { g.set(doorX, y, T.PATH); g.set(doorX + 1, y, T.PATH); }

  if (iy1 - iy0 >= 5 && hallW >= 5) {
    const len = clamp(Math.floor(hallW * 0.5), 2, 8);
    pp.add('counter', ix0 + 1, iy0 + 2, { w: len, h: 1 });
    for (let x = ix0 + 1; x < ix0 + 1 + len; x += 2) pp.add('barrel', x, iy0);
    for (let x = ix0 + 2; x < ix0 + 1 + len; x += 2) pp.add('obj', x, iy0, { m: r.pick(['q_shelf_small_bottles', 'q_cabinet', 'q_shelf_arch']), face: 's', hug: true });
    for (let i = 0; i < len; i++) if (r.chance(0.6)) onTop(r.pick(['q_mug', 'q_mug', 'kk_bottle_a_brown', 'kk_plate']), ix0 + 1 + i + 0.5, iy0 + 2.5);
  }
  const fy = Math.floor((iy0 + iy1) / 2) + 1;
  pp.add('fireplace', ix0, fy);
  pp.props.unshift({ type: 'rug', x: ix0 + 1, y: fy - 1, w: 2, h: 3 });

  for (let ty = iy0 + 4; ty <= iy1 - 1; ty += 3) {
    for (let tx = ix0 + 3; tx <= hx1 - 1; tx += 3) {
      if (Math.abs(tx - doorX) <= 1 && ty >= iy1 - 2) continue;
      if (!r.chance(0.85) || !pp.add('table', tx, ty)) continue;
      for (const [dx, dy, f] of [[1, 0, 'w'], [-1, 0, 'e'], [0, 1, 'n'], [0, -1, 's']]) {
        if (r.chance(0.7) && g.get(tx + dx, ty + dy) === T.FLOOR) pp.add('chair', tx + dx, ty + dy, { face: f });
      }
      for (let k = r.int(1, 3); k > 0; k--) onTop(r.pick(['q_mug', 'q_mug', 'kk_plate_food_a', 'kk_bottle_a_brown', 'kk_plate_food_b']), tx + r.range(0.25, 0.75), ty + r.range(0.25, 0.75));
      if (r.chance(0.4)) onTop('kk_candle_lit', tx + 0.5, ty + 0.5);
    }
  }

  // Навколо таверни: кілька гаїв і поодинокі дерева
  const okT = (x, y) => g.get(x, y) === T.GRASS && !near(g, x, y, T.WALL, 1) && !near(g, x, y, T.PATH, 1);
  for (let k = 0, n = Math.max(1, Math.round((w * h) / 260)); k < n; k++) {
    const x = r.chance(0.5) ? r.int(1, Math.max(2, bx - 4)) : r.int(Math.min(w - 3, bx + bw + 3), w - 2);
    grove(pp, r, x, r.int(2, h - 3), r.range(2, 3.4), okT);
  }
  const want = Math.floor((w * h) / 30);
  let placed = 0;
  for (let i = 0; i < want * 6 && placed < want; i++) {
    const x = r.int(0, w - 1), y = r.int(0, h - 1);
    if (g.get(x, y) !== T.GRASS || near(g, x, y, T.WALL, 1) || near(g, x, y, T.PATH, 1)) continue;
    const isTree = r.chance(0.45);
    const ok = isTree
      ? pp.add('tree', x, y, { v: r.int(0, 3), s: r.range(1.8, 2.8) })
      : pp.add(r.pick(['bush', 'bush', 'flowers', 'rock']), x, y);
    if (ok) placed++;
  }
  return { grid: g, props: pp.props, spawn: { x: doorX, y: iy1 } };
}

/* ---------------- Ліс: стежка, струмок, галявина ---------------- */
function genForest(w, h, r) {
  const g = new Grid(w, h, T.GRASS);
  const pp = propPlacer(g);

  if (w >= 12 && r.chance(0.6)) {
    let x = r.int(Math.floor(w * 0.3), Math.floor(w * 0.65));
    for (let y = 0; y < h; y++) {
      if (r.chance(0.4)) x = clamp(x + r.int(-1, 1), 2, w - 4);
      g.set(x, y, T.WATER);
      g.set(x + 1, y, T.WATER);
    }
  }

  let py = r.int(Math.floor(h * 0.3), Math.floor(h * 0.65));
  for (let x = 0; x < w; x++) {
    if (x % 2 === 0 && r.chance(0.5)) py = clamp(py + r.int(-1, 1), 1, h - 3);
    for (const yy of [py, py + 1]) {
      if (g.get(x, yy) === T.WATER) pp.add('bridge', x, yy);
      else g.set(x, yy, T.PATH);
    }
  }

  const rad = Math.max(2, Math.floor(Math.min(w, h) / 6));
  const cx = r.int(Math.floor(w * 0.25), Math.floor(w * 0.75));
  const cy = r.int(Math.floor(h * 0.25), Math.floor(h * 0.75));
  if (g.get(cx, cy) !== T.WATER) {
    pp.add('campfire', cx, cy);
    for (const [dx, dy, rot] of [[2, 0, 1.57], [-2, 0, 1.57], [0, 2, 0]]) {
      if (g.get(cx + dx, cy + dy) !== T.WATER) pp.add('log', cx + dx, cy + dy, { rot });
    }
  }

  const trees = [];
  const okTree = (x, y) => g.get(x, y) === T.GRASS && (x - cx) ** 2 + (y - cy) ** 2 > (rad + 1) ** 2 && !near(g, x, y, T.PATH, 1);
  const groves = Math.max(2, Math.round((w * h) / 160));
  for (let k = 0; k < groves; k++) grove(pp, r, r.int(1, w - 2), r.int(1, h - 2), r.range(2.2, 4.2), okTree, trees);
  const maxTrees = Math.floor(w * h * 0.16);
  for (let i = 0; i < w * h * 2 && trees.length < maxTrees; i++) {
    const x = r.int(0, w - 1), y = r.int(0, h - 1);
    if (g.get(x, y) !== T.GRASS) continue;
    if ((x - cx) ** 2 + (y - cy) ** 2 <= (rad + 1) ** 2) continue;
    if (near(g, x, y, T.PATH, 1)) continue;
    if (trees.some((t) => (t.x - x) ** 2 + (t.y - y) ** 2 < 3.2)) continue;
    if (pp.add('tree', x, y, { v: r.int(0, 3), s: r.range(1.9, 3.0) })) trees.push({ x, y });
  }
  const extras = Math.floor((w * h) / 12);
  for (let i = 0; i < extras; i++) {
    const x = r.int(0, w - 1), y = r.int(0, h - 1);
    if (g.get(x, y) !== T.GRASS) continue;
    pp.add(r.pick(['bush', 'bush', 'flowers', 'flowers', 'rock', 'mushroom']), x, y);
  }

  const spawnOk = g.get(cx, cy + 1) !== T.WATER;
  return { grid: g, props: pp.props, spawn: spawnOk ? { x: cx, y: cy + 1 } : { x: 0, y: py } };
}
