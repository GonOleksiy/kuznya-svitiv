// 🛋️ Набір для обстави кімнат «як у житті» — спільний для будинків міста, таверни й підземелля.
// Кімната R = { x0, y0, x1, y1 } (включно). Предмети стають під стіни обличчям до кімнати,
// ліжка головою до стіни, стільці обличчям до столу, дрібниці — на стільницю (on: true).
// res — клітинки, які мають лишитися вільними (прохід від дверей).
import { T } from './mapgen.js';

export const DV = { n: [0, -1], s: [0, 1], w: [-1, 0], e: [1, 0] };
export const OPP = { n: 's', s: 'n', w: 'e', e: 'w' };
export const SIDES = ['n', 's', 'w', 'e'];
export const FOOD = ['kk_plate_food_a', 'kk_plate_food_b', 'kk_plate', 'q_mug', 'q_mug', 'kk_bottle_a_brown', 'q_pot_1'];
export const STUDY = ['q_book_stack_1', 'q_scroll_1', 'kk_candle_lit', 'q_book_stack_1', 'q_potion_2'];
export const BOTTLES = ['kk_bottle_a_brown', 'kk_bottle_b_green', 'kk_bottle_a_labeled_green', 'kk_bottle_c_brown', 'q_potion_1', 'q_potion_2'];

export const K = (x, y) => `${x},${y}`;

export function roomKit(g, pp, r, { isWin = () => false, door = null, res = new Set() } = {}) {
  const finish = (R) => { R.w = R.x1 - R.x0 + 1; R.h = R.y1 - R.y0 + 1; R.cx = (R.x0 + R.x1) / 2; R.cy = (R.y0 + R.y1) / 2; return R; };
  const inR = (R, x, y) => x >= R.x0 && x <= R.x1 && y >= R.y0 && y <= R.y1;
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
  const wallAt = (x, y) => { const t = g.get(x, y); return t === T.WALL || t === T.VOID; };
  const area = (R) => R.w * R.h;

  // Місця під стіною в кімнаті: { x, y, d — бік зі стіною, win — там вікно, corner — кут, far — відстань від входу }
  const slots = (R) => {
    const out = [];
    const d0 = R.door || door;
    for (let y = R.y0; y <= R.y1; y++) for (let x = R.x0; x <= R.x1; x++) for (const d of SIDES) {
      const [dx, dy] = DV[d];
      if (!wallAt(x + dx, y + dy)) continue;
      const walls = SIDES.filter((s) => wallAt(x + DV[s][0], y + DV[s][1])).length;
      out.push({ x, y, d, win: isWin(x + dx, y + dy), corner: walls >= 2, far: d0 ? Math.hypot(x - d0.x, y - d0.y) : 0 });
    }
    return shuffle(out);
  };
  // Предмет під стіною обличчям до кімнати; tall — не ставити перед вікном
  const atWall = (R, type, { tall = false, corner = null, n = 1, m = null, far = false, side = null, extra = {} } = {}) => {
    const list = slots(R).filter((s) => !(tall && s.win) && (corner == null || s.corner === corner) && (!side || s.d === side));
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
    return len > 1 ? tableSet(R, { size: len - 1, items, chairs }) : null; // не влазить — стіл коротший
  };
  const rug = (R, at) => { // килим під столом або посеред кімнати (лише малюнок на підлозі)
    const x = at ? at.x - 1 : Math.round(R.cx) - 1, y = at ? at.y - 1 : Math.round(R.cy) - 1;
    const w = at ? at.w + 2 : 3, h = at ? at.h + 2 : 2;
    if (x >= R.x0 && y >= R.y0 && x + w - 1 <= R.x1 && y + h - 1 <= R.y1) pp.props.push({ type: 'rug', x, y, w, h });
  };
  const clutter = (R, list, n) => atWall(R, 'obj', { n, m: () => r.pick(list) }); // дрібне під стінами
  const stuff = (R, types, n) => { let k = 0; for (let i = 0; i < n * 3 && k < n; i++) k += atWall(R, r.pick(types), { corner: r.chance(0.6) ? true : null }); return k; };
  // Щось посеред кімнати (найближче до центру вільне місце)
  const center = (R, type, extra = {}) => {
    const c = [];
    for (let y = R.y0 + 1; y <= R.y1 - 1; y++) for (let x = R.x0 + 1; x <= R.x1 - 1; x++) c.push({ x, y, k: Math.hypot(x - R.cx, y - R.cy) + r.next() * 0.3 });
    c.sort((a, b) => a.k - b.k);
    for (const p of c) if (put(type, p.x, p.y, extra)) return p;
    return null;
  };

  return { finish, inR, fits, put, obj, onTop, shuffle, wallAt, area, slots, atWall, bed, tableSet, rug, clutter, stuff, center };
}
