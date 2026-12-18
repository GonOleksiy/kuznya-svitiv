// 🏺 Дрібниці всюди: речі на полицях і столах, вивіски біля дверей, дрібний декор біля входів.
// Працює після генерації будь-якої карти: props доповнюються, нічого старого не зсувається.
import { T } from './mapgen.js';

const O = (m) => ['obj', m], N = (m) => ['knick', m];
// Що стоїть на полицях — за типом приміщення
const SHELF = {
  tavern: [O('q_mug'), O('q_mug'), O('q_mug'), O('q_chalice'), O('kk_bottle_a_brown'), O('kk_bottle_a_labeled_green'), O('kk_bottle_b_green'), N('trophy'), N('trophy'), N('horn'), N('goblet'), O('kk_plate_stack'), N('jar'), N('dice')],
  house: [O('q_vase_4'), O('q_pot_1'), N('jar'), N('jar'), N('pot'), O('q_mug'), O('q_book_stack_1'), N('figurine'), N('bread'), O('kk_plate')],
  magic: [O('q_potion_1'), O('q_potion_2'), O('q_smallbottles_1'), N('skull'), N('jar'), N('hourglass'), O('q_book_stack_1'), O('q_scroll_1'), N('globe')],
  study: [O('q_book_stack_1'), O('q_book_stack_1'), O('q_book_stack_1'), O('q_scroll_1'), O('q_scroll_2'), N('globe'), N('hourglass'), N('figurine')],
  shop: [O('q_coin_pile'), N('jar'), O('q_vase_4'), N('figurine'), O('kk_bottle_c_brown'), N('pot'), O('q_book_stack_1'), N('jar')],
  arms: [N('trophy'), N('goblet'), O('q_mug'), N('horn'), N('skull'), O('kk_keyring'), N('dice')],
  rich: [N('trophy'), N('globe'), N('figurine'), O('q_chalice'), O('q_vase_4'), O('q_book_stack_1'), N('hourglass'), N('goblet')],
  dungeon: [N('skull'), N('skull'), N('jar'), O('q_potion_1'), O('q_coin_pile'), O('q_scroll_1'), N('goblet')],
};
const ROOM = { tavern: 'tavern', inn: 'tavern', house: 'house', alchemist: 'magic', tower: 'magic', library: 'study', temple: 'study', chapel: 'study', shop: 'shop', warehouse: 'shop', smithy: 'arms', guard: 'arms', manor: 'rich', dungeon: 'dungeon', cave: 'dungeon' };
// Що лежить на столах і шинквасі
const TABLE = {
  tavern: [O('q_mug'), O('q_mug'), N('dice'), O('kk_bottle_a_brown'), N('bread'), O('q_chalice')],
  house: [N('bread'), O('q_mug'), N('jar'), N('pot'), O('kk_plate')],
  magic: [O('q_potion_2'), N('skull'), N('hourglass'), O('q_book_stack_1')],
  study: [O('q_book_stack_1'), O('q_scroll_1'), N('hourglass')],
  shop: [O('q_coin_pile'), N('jar'), N('figurine')],
  arms: [O('q_mug'), N('dice'), N('goblet')],
  rich: [O('q_chalice'), N('goblet'), N('figurine')],
  dungeon: [N('skull'), O('q_coin_pile'), N('goblet')],
};
// Скільки «поверхів» полиць у моделі (частка висоти, звідки пускаємо промінь униз)
const LEVELS = (p) => {
  const m = p.m || '';
  if (p.type === 'shelf') return [1, 0.66, 0.36];
  if (/bookcase/.test(m)) return [1, 0.68, 0.4];
  if (/shelf_arch/.test(m)) return [1, 0.58];
  return [1];
};
const SHELFY = (p) => p.type === 'shelf' || (p.type === 'obj' && /shelf|bookcase|cabinet|nightstand/.test(p.m || ''));
export const SIGN_KINDS = new Set(['tavern', 'inn', 'smithy', 'shop', 'alchemist', 'library', 'guard', 'temple', 'warehouse']);

/** kindAt(x, y) → тип будівлі / приміщення ('tavern', 'house', 'dungeon'…) або null */
export function dress(props, grid, r, kindAt) {
  const W = grid.w, H = grid.h;
  const add = [];
  const onCells = new Set(props.filter((p) => p.on).map((p) => `${Math.floor(p.fx ?? p.x)},${Math.floor(p.fz ?? p.y)}`));
  for (const p of props) {
    const kind = ROOM[kindAt(p.x, p.y)];
    if (!kind) continue;
    // Полиці: 2–4 речі на кожному рівні
    if (SHELFY(p) && !(p.m === 'q_shelf_small_bottles' && r.chance(0.5))) {
      const pool = SHELF[kind] || SHELF.house;
      for (const lv of LEVELS(p)) {
        const n = r.int(lv === 1 ? 1 : 2, 3);
        for (let i = 0; i < n; i++) {
          const [type, m] = r.pick(pool);
          const u = n === 1 ? r.range(-0.4, 0.4) : -0.62 + (1.24 * (i + 0.5)) / n + r.range(-0.08, 0.08);
          add.push({ type, m, x: p.x, y: p.y, sh: [+u.toFixed(2), lv] });
        }
      }
    }
    // Стіл без нічого / шинквас: кілька дрібниць зверху
    if (p.type === 'table' || p.type === 'counter') {
      const w = p.w || 1, h = p.h || 1, pool = TABLE[kind] || TABLE.house;
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
        const k = `${p.x + i},${p.y + j}`;
        if (onCells.has(k) || !r.chance(p.type === 'counter' ? 0.8 : 0.6)) continue;
        for (let q = 0, n = r.int(1, 2); q < n; q++) {
          const [type, m] = r.pick(pool), fx = p.x + i + r.range(0.25, 0.75), fz = p.y + j + r.range(0.25, 0.75);
          add.push({ type, m, x: Math.floor(fx), y: Math.floor(fz), fx: +fx.toFixed(2), fz: +fz.toFixed(2), on: true });
        }
      }
    }
  }
  // Вивіски біля вхідних дверей: двері між підлогою й вулицею, вивіска — на сусідній стіні, висить назовні
  const used = new Set(props.map((p) => `${p.x},${p.y}`));
  const out = (c) => c !== T.FLOOR && c !== T.WALL && c !== T.DOOR && c !== T.VOID && c !== T.WATER;
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    if (grid.get(x, y) !== T.DOOR) continue;
    const kind = kindAt(x, y);
    const dirs = [[0, -1, 'n'], [0, 1, 's'], [-1, 0, 'w'], [1, 0, 'e']];
    const o = dirs.find(([dx, dy]) => out(grid.get(x + dx, y + dy)) && grid.get(x - dx, y - dy) === T.FLOOR);
    if (!o) continue;
    const [dx, dy, face] = o;
    // Біля входу: квіти в горщику, відро, бочка чи ящик під стіною
    for (const s of [1, -1]) {
      const ax = x + dx + (dy ? s : 0), ay = y + dy + (dx ? s : 0);
      if (!out(grid.get(ax, ay)) || used.has(`${ax},${ay}`) || !r.chance(0.35)) continue;
      const t = r.pick(['flowers', 'barrel', 'crate', 'obj', 'obj', 'knick']);
      add.push(t === 'obj' ? { type: 'obj', m: r.pick(['q_bucket_wooden_1', 'q_vase_2', 'q_barrel_apples']), x: ax, y: ay } : t === 'knick' ? { type: 'knick', m: 'pot', x: ax, y: ay } : { type: t, x: ax, y: ay });
      used.add(`${ax},${ay}`);
    }
    if (!SIGN_KINDS.has(kind)) continue;
    for (const s of r.chance(0.5) ? [1, -1] : [-1, 1]) {
      const wx = x + (dy ? s : 0), wy = y + (dx ? s : 0);
      if (grid.get(wx, wy) !== T.WALL || used.has(`${wx},${wy}`)) continue;
      add.push({ type: 'sign', m: kind, x: wx, y: wy, face });
      used.add(`${wx},${wy}`);
      break;
    }
  }
  props.push(...add);
  return add.length;
}
