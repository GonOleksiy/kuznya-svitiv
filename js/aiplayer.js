// 🤖 ШІ-гравець: хід персонажа в бою без людини.
// Геометрію (куди йти, хто в досяжності, чи видно ціль) рахує цей модуль; ШІ лише обирає намір —
// кого атакувати, чим, чи відступати — і додає репліку. Без ШІ (нема ключів, ліміт) ходить простий тактичний бот.

export const TACTICS = ['melee', 'ranged', 'spell', 'retreat', 'hold'];
const RANGED_CELLS = 16; // 80 фт — типова дальність лука/арбалета без перешкоди
const DIRS8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

// Сторона в бою: монстри проти героїв і NPC (якщо майстер не вказав інакше)
export const sideOf = (t) => t.aiSide || (t.kind === 'monster' ? 'foe' : 'party');

// Відстань між фігурками в клітинках (за правилами 5e: діагональ = 1 клітинка, 5 фт)
export function gap(a, sa, b, sb) {
  const gx = Math.max(0, b.x - (a.x + sa - 1), a.x - (b.x + sb - 1));
  const gy = Math.max(0, b.y - (a.y + sa - 1), a.y - (b.y + sb - 1));
  return Math.max(gx, gy);
}

// Середня шкода формули (1d8+3 → 7.5)
export function avgDmg(f) {
  let s = 0;
  for (const m of String(f).replace(/\s/g, '').matchAll(/([+-]?)(\d*)d(\d+)|([+-]?)(\d+)/g)) {
    if (m[3]) s += (m[1] === '-' ? -1 : 1) * (+m[2] || 1) * (+m[3] + 1) / 2;
    else if (m[5]) s += (m[4] === '-' ? -1 : 1) * +m[5];
  }
  return s;
}
// Подвоєні кубики для критичного влучання: 1d8+3 → 2d8+3
export const critFormula = (f) => String(f).replace(/(\d*)d(\d+)/g, (_, n, d) => `${(+n || 1) * 2}d${d}`);

export function bestAttack(P, ranged) {
  const list = P.attacks.filter((a) => !!a.ranged === ranged);
  return list.sort((a, b) => (b.hit * 0.5 + avgDmg(b.dmg)) - (a.hit * 0.5 + avgDmg(a.dmg)))[0] || null;
}

// Лінія видимості між клітинками (стіни й зачинені двері її перекривають)
export function lineClear(world, ax, ay, bx, by) {
  let x = ax, y = ay;
  const dx = Math.abs(bx - ax), dy = -Math.abs(by - ay), sx = ax < bx ? 1 : -1, sy = ay < by ? 1 : -1;
  let err = dx + dy;
  while (x !== bx || y !== by) {
    if ((x !== ax || y !== ay) && world.blocksSight(x, y)) return false;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x += sx; }
    if (e2 <= dx) { err += dx; y += sy; }
  }
  return true;
}
const centre = (t, s) => [t.x + (s >> 1), t.y + (s >> 1)];
export function canSee(world, a, sa, b, sb) {
  const [ax, ay] = centre(a, sa), [bx, by] = centre(b, sb);
  return lineClear(world, ax, ay, bx, by);
}

// Пошук шляху: хвиля від фігурки на 8 напрямків (без зрізання кутів крізь стіни)
function flood(world, me, s, limit) {
  const { w, h } = world;
  const dist = new Int16Array(w * h).fill(-1), prev = new Int32Array(w * h).fill(-1);
  const fits = (x, y) => {
    if (x < 0 || y < 0 || x + s > w || y + s > h) return false;
    for (let j = 0; j < s; j++) for (let i = 0; i < s; i++) if (!world.passable(x + i, y + j)) return false;
    return !world.occupied(x, y, s, me.id);
  };
  const start = me.y * w + me.x;
  dist[start] = 0;
  const q = [start];
  for (let qi = 0; qi < q.length; qi++) {
    const k = q[qi], x = k % w, y = (k / w) | 0;
    if (dist[k] >= limit) continue;
    for (const [dx, dy] of DIRS8) {
      const nx = x + dx, ny = y + dy, nk = ny * w + nx;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h || dist[nk] >= 0) continue;
      if (dx && dy && (!fits(x + dx, y) || !fits(x, y + dy))) continue;
      if (!fits(nx, ny)) continue;
      dist[nk] = dist[k] + 1; prev[nk] = k;
      q.push(nk);
    }
  }
  return { dist, prev };
}
function pathTo(world, prev, k) {
  const out = [];
  for (; prev[k] >= 0; k = prev[k]) out.push({ x: k % world.w, y: (k / world.w) | 0 });
  return out.reverse();
}

// Куди йти й чи лишиться дія на атаку. plan: { target, tactic }
export function planMove(world, me, s, P, plan, foes) {
  const speed = Math.max(1, Math.floor((P.speed || 30) / 5));
  const { dist, prev } = flood(world, me, s, speed * 4);
  const W = world.w;
  const target = plan.target;
  const ts = target ? world.size(target) : 1;
  let goal = null;
  const consider = (score) => {
    let best = null;
    for (let k = 0; k < dist.length; k++) {
      if (dist[k] < 0) continue;
      const c = { x: k % W, y: (k / W) | 0 };
      const v = score(c, dist[k]);
      if (v != null && (!best || v < best.v)) best = { k, v, d: dist[k] };
    }
    return best;
  };
  if (plan.tactic === 'hold' || !target && plan.tactic !== 'retreat') return { path: [], act: true };
  if (plan.tactic === 'retreat') {
    // Найдальша від ворогів клітинка в межах швидкості
    goal = consider((c, d) => (d > speed ? null : -Math.min(...foes.map((f) => gap(c, s, f, world.size(f)))) * 10 + d * 0.1));
    if (!goal) return { path: [], act: true };
    return { path: pathTo(world, prev, goal.k), act: false, dash: false };
  }
  const reach = plan.tactic === 'ranged' || plan.tactic === 'spell' ? RANGED_CELLS : 1;
  const ok = (c) => {
    const g = gap(c, s, target, ts);
    if (g > reach) return false;
    if (reach > 1 && !canSee(world, c, s, target, ts)) return false;
    return true;
  };
  const adjFoe = (c) => foes.some((f) => gap(c, s, f, world.size(f)) <= 1);
  // Уже на позиції: ближній бій — поруч із ціллю; стрілець — бачить ціль і не стоїть упритул до ворога
  if (ok(me) && (reach === 1 || !adjFoe(me))) return { path: [], act: true };
  // Стрільцю краще не стояти поруч із ворогом (штраф), але й далеко бігти не варто
  goal = consider((c, d) => (ok(c) ? d + (reach > 1 && adjFoe(c) ? 3 : 0) : null));
  if (goal && goal.d > speed && ok(me)) return { path: [], act: true };
  if (!goal) {
    // Ціль недосяжна: просто підійти якомога ближче
    goal = consider((c, d) => (d > speed * 2 ? null : gap(c, s, target, ts) * 3 + d * 0.1));
    if (!goal) return { path: [], act: true };
    const p = pathTo(world, prev, goal.k);
    return { path: p.slice(0, speed * 2), act: false, dash: p.length > speed };
  }
  const p = pathTo(world, prev, goal.k);
  if (p.length <= speed) return { path: p, act: true };
  return { path: p.slice(0, speed * 2), act: false, dash: true };
}

// Простий бот: найслабший досяжний ворог, відступ при малих хітах
export function botPlan(world, me, s, P, foes) {
  if (!foes.length) return { tactic: 'hold', target: null, say: '' };
  const hasRanged = !!bestAttack(P, true), hasMelee = !!bestAttack(P, false);
  const scored = foes.map((f) => {
    const d = gap(me, s, f, world.size(f));
    return { f, d, v: d * 2 + (f.hp / Math.max(1, f.maxHp)) * 6 + (canSee(world, me, s, f, world.size(f)) ? 0 : 4) };
  }).sort((a, b) => a.v - b.v);
  const { f, d } = scored[0];
  if (me.hp <= me.maxHp * 0.2 && me.kind !== 'monster' && Math.random() < 0.6) return { tactic: 'retreat', target: f, say: '' };
  const tactic = hasRanged && (!hasMelee || d > 1) ? 'ranged' : 'melee';
  return { tactic, target: f, say: '' };
}

// Опис ситуації для ШІ
export function aiPrompt(world, me, s, P, others, opts) {
  const ft = (n) => `${n * 5} фт`;
  const kindLbl = { hero: 'герой', monster: 'монстр', npc: 'NPC' };
  const lines = others.map((o, i) => {
    const os = world.size(o);
    const d = gap(me, s, o, os);
    const rel = sideOf(o) === sideOf(me) ? 'союзник' : 'ворог';
    return `${i + 1}. ${o.name} (${kindLbl[o.kind] || o.kind}, ${rel}) — HP ${o.hp}/${o.maxHp}, відстань ${ft(d)}${d <= 1 ? ' (упритул)' : ''}${canSee(world, me, s, o, os) ? '' : ', не видно'}`;
  });
  const atk = P.attacks.map((a) => `${a.name} (+${a.hit}, шкода ${a.dmg}, ${a.ranged ? 'дальня' : 'ближня'})`).join('; ');
  const system = 'Ти граєш за персонажа в бою D&D 5e. Обери дію на цей хід згідно з характером персонажа й тактикою. '
    + 'Відповідай ЛИШЕ одним JSON-об\'єктом без пояснень.';
  const user = `Ти — ${me.name} (${kindLbl[me.kind] || me.kind}).${me.desc ? ` Опис: ${me.desc.slice(0, 300)}` : ''}
HP ${me.hp}/${me.maxHp}, КЗ ${P.ac}, швидкість ${P.speed} фт. Раунд ${opts.round}.${opts.rev ? `\nПравила «Реверс»: замість дій — очки дії (ОД). У тебе ${opts.rev.od} ОД (атака чи заклинання — 8 ОД, швидка дія — 4), мана ${opts.rev.mana} (заклинання 1 рівня — 15 мани, кожен рівень +10; замовляння безкоштовні). Якщо ОД вистачає, програма сама атакує кілька разів.${opts.rev.skills?.length ? `\nТвої вміння й прийоми (можна застосувати одне перед атакою, поле "skill"): ${opts.rev.skills.join('; ')}.` : ''}` : ''}
Атаки: ${atk || 'немає'}.${P.spells?.length ? `\nЗаклинання: ${P.spells.slice(0, 20).join(', ')}.` : ''}
Інші на полі бою (1 клітинка = 5 фт):
${lines.join('\n') || '— нікого'}

Поверни JSON:
{"target": <номер цілі зі списку або 0>, "tactic": "melee" | "ranged" | "spell" | "retreat" | "hold", "attack": "<назва атаки зі списку>", "spell": "<назва заклинання, якщо tactic = spell>", "skill": "<назва вміння зі списку або порожньо>", "say": "<коротка репліка або дія від першої особи, до 15 слів, ${opts.lang}>"}
Ходити програма буде сама: обери лише намір. Не атакуй союзників.`;
  return { system, user };
}

export function parsePlan(text, me, P, others) {
  const m = String(text || '').match(/\{[\s\S]*\}/);
  if (!m) return null;
  let j;
  try { j = JSON.parse(m[0]); } catch { return null; }
  const tactic = TACTICS.includes(j.tactic) ? j.tactic : null;
  if (!tactic) return null;
  const target = others[(parseInt(j.target, 10) || 0) - 1] || null;
  if (target && sideOf(target) === sideOf(me) && tactic !== 'spell') return null; // не б'ємо своїх
  const name = String(j.attack || '').toLowerCase();
  const attack = P.attacks.find((a) => a.name.toLowerCase() === name) || null;
  const spell = tactic === 'spell' ? String(j.spell || '').slice(0, 60) : '';
  const say = String(j.say || '').replace(/[<>]/g, '').slice(0, 160);
  const skill = String(j.skill || '').slice(0, 60);
  return { tactic, target, attack, spell, say, skill };
}
