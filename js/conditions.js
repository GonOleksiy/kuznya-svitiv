// 🩸 Стани D&D 5e (SRD 5.2): позначки на фігурках, тривалість у раундах, значки на табличці над фігуркою.
// t.conds = [{ id, r? (раундів лишилось), lvl? (рівень виснаження) }]
import { GI } from './icons-data.js';

export const CONDITIONS = [
  { id: 'blinded', name: 'Засліплений', gi: 'blindfold', color: '#d9d2c3', text: 'Нічого не бачить і провалює перевірки, що потребують зору. Атаки по ньому — з перевагою, його атаки — з перешкодою.' },
  { id: 'charmed', name: 'Зачарований', gi: 'heart-inside', color: '#ff8fc8', text: 'Не може атакувати того, хто зачарував, чи ціляти в нього шкідливою магією; той має перевагу на перевірки спілкування з ним.' },
  { id: 'deafened', name: 'Оглушений', gi: 'hearing-disabled', color: '#b9c4d9', text: 'Нічого не чує й провалює перевірки, що потребують слуху.' },
  { id: 'exhaustion', name: 'Виснаження', gi: 'tired-eye', color: '#c9a36a', lvl: true, text: 'Кожен рівень: −2 до кидків к20 і −5 фт швидкості. На 6 рівні — смерть. Довгий відпочинок знімає 1 рівень.' },
  { id: 'frightened', name: 'Наляканий', gi: 'terror', color: '#b78cff', text: 'Перешкода на перевірки й атаки, поки бачить джерело страху; не може добровільно наближатися до нього.' },
  { id: 'grappled', name: 'Схоплений', gi: 'grab', color: '#e0b080', text: 'Швидкість 0. Перешкода на атаки по всіх, крім того, хто тримає. Той, хто тримає, може тягти його за собою.' },
  { id: 'incapacitated', name: 'Недієздатний', gi: 'swirl-ring', color: '#a7b0c0', text: 'Не може діяти, робити бонусні дії й реакції; втрачає концентрацію; не може говорити. Перешкода на ініціативу.' },
  { id: 'paralyzed', name: 'Паралізований', gi: 'electric', color: '#ffe36a', text: 'Недієздатний, швидкість 0. Провалює рятівні кидки Сили й Спритності. Атаки по ньому з перевагою; удар зблизька — критичний.' },
  { id: 'petrified', name: 'Скам’янілий', gi: 'stone-bust', color: '#b8b2a6', text: 'Перетворений на камінь: недієздатний, швидкість 0, опір усій шкоді, імунітет до отрути.' },
  { id: 'poisoned', name: 'Отруєний', gi: 'poison-bottle', color: '#7fdc4f', text: 'Перешкода на кидки атаки й перевірки характеристик.' },
  { id: 'prone', name: 'Збитий з ніг', gi: 'falling', color: '#e8c07a', text: 'Лише повзе (кожен фут — удвічі дорожче), щоб устати — половина швидкості. Перешкода на свої атаки; атаки зблизька по ньому — з перевагою, здалеку — з перешкодою.' },
  { id: 'restrained', name: 'Обплутаний', gi: 'manacles', color: '#d0d0d0', text: 'Швидкість 0. Атаки по ньому з перевагою, його атаки — з перешкодою. Перешкода на рятівні кидки Спритності.' },
  { id: 'stunned', name: 'Приголомшений', gi: 'knockout', color: '#ffd04a', text: 'Недієздатний, швидкість 0. Провалює рятівні кидки Сили й Спритності. Атаки по ньому з перевагою.' },
  { id: 'unconscious', name: 'Непритомний', gi: 'night-sleep', color: '#8fb6ff', text: 'Недієздатний, падає, випускає все з рук. Провалює рятівні кидки Сили й Спритності; атаки з перевагою; удар зблизька — критичний.' },
];
export const COND = Object.fromEntries(CONDITIONS.map((c) => [c.id, c]));

// Значок стану як <svg> (для списків)
export const condSvg = (id) => {
  const c = COND[id];
  return c && GI[c.gi] ? `<svg class="gi gi-${c.gi}" viewBox="0 0 512 512" aria-hidden="true" style="color:${c.color}">${GI[c.gi].replace(/fill="currentColor"/g, `fill="${c.color}"`)}</svg>` : '';
};

// Шляхи значка для малювання на canvas
const pathCache = new Map();
export function condPaths(id) {
  if (pathCache.has(id)) return pathCache.get(id);
  const c = COND[id];
  const body = c && GI[c.gi];
  const list = body ? [...body.matchAll(/\sd="([^"]+)"/g)].map((m) => new Path2D(m[1])) : [];
  pathCache.set(id, list);
  return list;
}

// Перевірка даних (від гравця, з файлу)
export function cleanConds(v) {
  if (!Array.isArray(v)) return [];
  const out = [];
  for (const c of v.slice(0, 20)) {
    if (!c || !COND[c.id] || out.some((o) => o.id === c.id)) continue;
    const o = { id: c.id };
    if (c.r > 0) o.r = Math.min(100, c.r | 0);
    if (COND[c.id].lvl) o.lvl = Math.max(1, Math.min(6, c.lvl | 0 || 1));
    out.push(o);
  }
  return out;
}
