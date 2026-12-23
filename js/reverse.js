// 🔄 «Реверс» — альтернативні правила бою (система друга автора): замість основної/додаткової дії —
// очки дії (ОД), замість реакції — очки реакції (ОР), замість комірок заклинань — мана, що відновлюється щораунду.
// Рівнів, класів і бонусу майстерності немає: персонаж росте тренуваннями й боями.
//   Характеристики: Статура (сила + витривалість), Спритність, Інтелект, Мудрість, Харизма (модифікатор = ⌊(x−10)/2⌋)
//   ОД   = 12 + 2×СПР + ІНТ            (8 ОД ≈ основна дія, 4 ОД ≈ додаткова)
//   ОР   = 2 + ⌈(СПР + 2×ІНТ) / 3⌉      (кожна дія в чужий хід — 1 ОР)
//   Мана = 120 + 10×ІНТ, відновлення 6 + ІНТ за раунд
//   КЗ   = 8 + 1.5×СТА + 0.5×СПР (вниз) + броня;  тренування: +5 + 2×СТА хітів;  вантаж = (40 + 10×СТА ± бонус) × множник, кг
//   Сила прийомів — модифікатор Статури. Ціна заклинань у мані: 5 + 10 × круг.
//
// Книга персонажа t.rv:
//   stats  — характеристики й налаштування (броня, бонус і множник вантажу, тренування)
//   skills — прийоми, заклинання (у бою: ціна в ОД або ОР + мана), уміння й пасивки (поза боєм, без ціни).
//            Повтор прийому в той самий хід дорожчий на +1 — лічильник спільний для всіх версій (покращень).
//            Прогрес вивчення — довільна умова («10 разів побачити заклинання», «5 годин тренувань»).
//   states — тимчасові стани на N раундів: щоходу змінюють ОД/ОР, хіти й ману; можуть дати тимчасові хіти.
//   items  — предмети з класом, вагою й кількістю; їжа псується з днями; активні дають бонуси.

import { lang } from './i18n.js';

export const RULES = { srd: 'Класика 5e', reverse: 'Реверс: ОД · ОР · мана' };
export const COST = { action: 8, bonus: 4, reaction: 1 };
export const MANA = { base: 5, perLevel: 10 };
export const CATS = { mv: 'Прийоми', sp: 'Заклинання', ab: 'Уміння', ps: 'Пасивні' };
// У «Реверсі» Харизми немає (за правилами автора)
// Англійською Статура «Реверсу» (сила + витривалість) — Body, щоб не плутати з Constitution класики
export const STATS = { body: lang === 'en' ? 'Body' : 'Статура', dex: 'Спритність', int: 'Інтелект', wis: 'Мудрість' };
export const STAT_SHORT = { body: lang === 'en' ? 'BOD' : 'СТА', dex: 'СПР', int: 'ІНТ', wis: 'МДР' };
export const ITEM_CLS = { misc: '📦 Різне', food: '🍞 Їжа', potion: '🧪 Зілля', weapon: '⚔️ Зброя', armor: '🛡️ Броня', tool: '🔧 Знаряддя', magic: '✨ Магічне' };
const inFight = (cat) => cat === 'mv' || cat === 'sp';

const n = (v) => (Number.isFinite(+v) ? +v : 0);
const r1 = (v) => Math.round(v * 10) / 10;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const rid = () => Math.random().toString(36).slice(2, 9);
export const smod = (v) => Math.floor((n(v) - 10) / 2);
const sgn = (v) => (n(v) >= 0 ? `+${n(v)}` : `${n(v)}`);

// Книга персонажа (створюється за потреби)
export function rvOf(t) {
  t.rv ||= {};
  t.rv.skills ||= [];
  t.rv.states ||= [];
  t.rv.items ||= [];
  return t.rv;
}
const activeItems = (t) => (t.rv?.items || []).filter((i) => i.active);

// Характеристики: із книги, а якщо їх ще немає — зі старих модифікаторів СПР/ІНТ (аркуш героя)
export function revStats(t) {
  const s = t.rv?.stats;
  if (s) return s;
  return { body: 10, dex: 10 + 2 * n(t.dexMod), int: 10 + 2 * n(t.intMod), wis: 10, cha: 10 };
}
export function revMods(t) {
  const s = revStats(t);
  return Object.fromEntries(Object.keys(STATS).map((k) => [k, smod(s[k])]));
}
// Створити характеристики в книзі (з аркуша героя — Статура = більша з Сили й Статури)
export function revInitStats(t, sheetScores = null) {
  const rv = rvOf(t);
  if (rv.stats) return rv.stats;
  const a = sheetScores;
  rv.stats = a
    ? { body: Math.max(n(a.str) || 10, n(a.con) || 10), dex: n(a.dex) || 10, int: n(a.int) || 10, wis: n(a.wis) || 10, cha: n(a.cha) || 10 }
    : { ...revStats(t) };
  rv.armor ??= 0;
  rv.load ??= { bonus: 0, mult: 1 };
  rv.trains ??= 0;
  return rv.stats;
}

// Найбільші значення для фігурки (з бонусами спорядження й активних предметів)
export function revMax(t) {
  const { dex, int } = revMods(t), b = { ...(t.rb || {}) };
  for (const it of activeItems(t)) for (const k of ['od', 'or', 'mana', 'regen']) b[k] = n(b[k]) + n(it[`b_${k}`]);
  return {
    od: Math.max(0, 12 + 2 * dex + int + n(b.od)),
    or: Math.max(0, 2 + Math.ceil((dex + 2 * int) / 3) + n(b.or)),
    mana: Math.max(0, 120 + 10 * int + n(b.mana)),
    regen: Math.max(0, 6 + int + n(b.regen)),
  };
}
export function revAC(t) {
  const { body, dex } = revMods(t);
  return 8 + Math.floor(1.5 * body + 0.5 * dex) + n(t.rv?.armor) + activeItems(t).reduce((a, i) => a + n(i.b_ac), 0);
}
export function revLoad(t) {
  const { body } = revMods(t), L = t.rv?.load || {};
  const cap = Math.max(0, Math.round((40 + 10 * body + n(L.bonus)) * (n(L.mult) || 1)));
  const used = r1((t.rv?.items || []).reduce((a, i) => a + n(i.kg) * Math.max(1, n(i.qty) || 1), 0));
  return { cap, used, over: used > cap };
}
// 🏋️ Тренування: +5 + 2×СТА до найбільших хітів (щонайменше +1)
export function revTrain(t) {
  const gain = Math.max(1, 5 + 2 * revMods(t).body);
  t.maxHp = n(t.maxHp) + gain;
  t.hp = n(t.hp) + gain;
  rvOf(t).trains = n(t.rv.trains) + 1;
  return gain;
}
// Час минає (подорож, відпочинок): їжа псується. Повертає назви зіпсованого
export function revPassDays(t, days) {
  const out = [];
  for (const i of t.rv?.items || []) {
    if (i.cls !== 'food' || i.spoil == null || i.spoiled) continue;
    i.spoil = r1(Math.max(0, n(i.spoil) - days));
    if (i.spoil <= 0) { i.spoiled = true; out.push(i.name); }
  }
  return out;
}
// Витрата/вироблення мани активними предметами за раунд (додатне — витрата)
export const itemDrain = (t) => r1(activeItems(t).reduce((a, i) => a + n(i.drain), 0));

export function revEnsure(t) {
  const m = revMax(t);
  if (!Number.isFinite(t.od)) t.od = m.od;
  if (!Number.isFinite(t.or)) t.or = m.or;
  if (!Number.isFinite(t.mana)) t.mana = m.mana;
  return m;
}
// Тимчасові хіти не складаються: лишається більше
export function grantTemp(t, v) {
  if (n(v) > n(t.thp)) t.thp = n(v);
}

// Початок ходу: ОД і ОР відновлюються (± штрафи й стани), ціни прийомів скидаються, стани тікають.
// Повертає рядки для журналу.
export function revStartTurn(t) {
  const m = revMax(t), out = [];
  let od = m.od - n(t.odPen), or = m.or - n(t.orPen), hp = 0, mana = 0;
  delete t.odPen;
  delete t.orPen;
  const rv = t.rv;
  if (rv) {
    for (const s of rv.skills) s.used = 0;
    for (const st of rv.states) {
      if (!st.active) continue;
      od += n(st.od); or += n(st.or); hp += n(st.hp); mana += n(st.mana);
      const fx = [st.od && `${sgn(st.od)} ОД`, st.or && `${sgn(st.or)} ОР`, st.hp && `${sgn(st.hp)} HP`, st.mana && `${sgn(st.mana)} мани`].filter(Boolean);
      if (fx.length) out.push(`«${esc(st.name)}»: ${fx.join(', ')}`);
      if (st.rounds != null) {
        st.rounds -= 1;
        if (st.rounds <= 0) { st.active = false; st.rounds = 0; out.push(`«${esc(st.name)}» минає`); }
      }
    }
  }
  t.od = Math.max(0, od);
  t.or = Math.max(0, or);
  if (!Number.isFinite(t.mana)) t.mana = m.mana;
  if (mana) t.mana = r1(Math.min(m.mana, Math.max(0, t.mana + mana)));
  if (hp && Number.isFinite(t.hp)) t.hp = Math.max(0, Math.min(t.maxHp ?? t.hp + hp, t.hp + hp));
  return out;
}
// Кінець раунду: мана відновлюється, активні предмети тратять (або дають) свою частку
export function revRegen(t) {
  const m = revMax(t);
  const before = Number.isFinite(t.mana) ? t.mana : m.mana;
  t.mana = r1(Math.min(m.mana, Math.max(0, before + m.regen - itemDrain(t))));
  return r1(t.mana - before);
}
export function revRest(t) {
  const m = revMax(t);
  Object.assign(t, { od: m.od, or: m.or, mana: m.mana });
  delete t.odPen;
  delete t.orPen;
  for (const s of t.rv?.skills || []) s.used = 0;
}
// Ціна заклинання SRD: мана за рівень, ОД за час творіння, ОР — для реакцій
export function spellCost(sp, slot) {
  const lv = Math.max(sp.level, slot || sp.level);
  const react = /реакц/i.test(sp.time || ''), bonus = /бонус/i.test(sp.time || '');
  return { mana: lv ? MANA.base + MANA.perLevel * lv : 0, od: react ? 0 : bonus ? COST.bonus : COST.action, or: react ? COST.reaction : 0, level: lv };
}

/* ---------- 🌦️ Погода й час доби змінюють ціну стихійної магії (мана) ---------- */
// REV_ENV оновлює main.js з state.weather: { type, power, hour }
export const REV_ENV = { type: 'clear', power: 0, hour: 12 };
const ELEMENTS = [['💧', 'water'], ['🔥', 'fire'], ['🪨', 'earth'], ['🌪', 'air'], ['☀', 'light'], ['🌑', 'shadow'], ['🌿', 'nature'], ['🎶', 'sound']];
export function envMult(name) {
  const el = ELEMENTS.find(([e]) => String(name || '').startsWith(e))?.[1];
  if (!el) return { k: 1, why: '' };
  const { type, power, hour } = REV_ENV, strong = power >= 30;
  const x = (hour - 5 + 24) % 24, e = x < 15 ? Math.sin((x / 15) * Math.PI) : -Math.sin(((x - 15) / 9) * Math.PI); // як sunElev у weather.js
  let k = 1;
  const why = [];
  const f = (m, w) => { k *= m; why.push(w); };
  if ((type === 'rain' || type === 'storm') && strong) { if (el === 'water') f(0.75, 'дощ живить воду'); if (el === 'fire') f(1.25, 'дощ гасить вогонь'); }
  if (type === 'storm' && strong && el === 'air') f(0.75, 'буря підсилює вітер');
  if (type === 'snow' && strong) { if (el === 'water') f(0.85, 'холод — легко кликати кригу'); if (el === 'fire') f(1.15, 'мороз студить вогонь'); }
  if (type === 'mist' && strong && el === 'shadow') f(0.85, 'туман ховає тіні');
  if (e > 0.2 && el === 'light' && !(['rain', 'storm'].includes(type) && strong)) f(0.8, 'сонце в небі');
  if (e < -0.05) { if (el === 'shadow') f(0.8, 'темна ніч'); if (el === 'light') f(1.2, 'ніч — світла мало'); }
  return { k: Math.round(k * 100) / 100, why: why.join(', ') };
}

/* ---------- Прийоми, заклинання, уміння ---------- */
export const activeUp = (s) => (s.ups || []).find((u) => u.id === s.upId && u.learned) || null;
// Поточна ціна. Повтор у цей хід дорожчий на +1 — лічильник спільний для основної версії й покращень
export function skillCost(s) {
  const u = activeUp(s), src = u || s;
  const fight = inFight(s.cat);
  const extra = fight ? n(s.used) : 0;
  const env = envMult(src.name);
  const mana = Math.round(n(src.mana) * env.k); // мана виставляється вручну; погода й час доби міняють ціну стихій
  return { type: src.type === 'or' ? 'or' : 'od', pts: fight ? n(src.cost) + extra : 0, mana: fight ? mana : 0, name: src.name, desc: src.desc, roll: src.roll || s.roll || '', extra, fight, env: n(src.mana) && env.k !== 1 ? env : null };
}
const isUses = (p) => p && /раз|исп|вжив|застос|use/i.test(p.unit || '');
// Що зараз вивчається: саме вміння або перше невивчене покращення
export const learning = (s) => (s.prog && !s.learned ? s : (s.ups || []).find((u) => u.prog && !u.learned) || null);
// Застосувати: перевірка, списання, подорожчання, прогрес вивчення за успішні застосування
export function useSkill(t, s) {
  revEnsure(t);
  if (!inFight(s.cat)) return { ok: false, msg: 'Уміння й пасивки в бою не застосовуються' };
  if (s.prog && !s.learned && !isUses(s.prog)) return { ok: false, msg: `«${s.name}» ще вивчається (${s.prog.cur}/${s.prog.target} ${s.prog.unit})` };
  const c = skillCost(s);
  const have = c.type === 'or' ? t.or : t.od;
  if (have < c.pts) return { ok: false, msg: `Не вистачає ${c.type === 'or' ? 'ОР' : 'ОД'} для «${c.name}»: треба ${c.pts}, є ${have}` };
  if (t.mana < c.mana) return { ok: false, msg: `Не вистачає мани для «${c.name}»: треба ${c.mana}, є ${t.mana}` };
  if (c.type === 'or') t.or -= c.pts; else t.od -= c.pts;
  t.mana = r1(t.mana - c.mana);
  s.used = n(s.used) + 1;
  let learned = '';
  // Прогрес «за застосування»: кожне успішне вживання наближає до вивчення
  const x = learning(s);
  if (x?.prog && isUses(x.prog)) {
    x.prog.cur = Math.min(x.prog.target, n(x.prog.cur) + 1);
    if (x.prog.cur >= x.prog.target) { x.learned = true; learned = x.name; }
  }
  return { ok: true, cost: c, learned, msg: `${c.pts ? `−${c.pts} ${c.type === 'or' ? 'ОР' : 'ОД'}` : ''}${c.mana ? `${c.pts ? ', ' : '−'}${c.mana} мани` : ''}` };
}

/* ---------- Готові стани (можна змінити) ---------- */
export const STATE_PRESETS = [
  { name: 'Отруєння', desc: 'Отрута пече зсередини.', rounds: 5, od: -3, hp: -5 },
  { name: 'Прискорення', desc: 'Тіло рухається швидше за думку.', rounds: 3, od: 2 },
  { name: 'Оглушення', desc: 'Дзвенить у вухах, світ пливе.', rounds: 1, od: -8, or: -2 },
  { name: 'Кровотеча', desc: 'Рана не закривається.', rounds: 3, hp: -3 },
  { name: 'Регенерація', desc: 'Рани затягуються самі.', rounds: 5, hp: 4 },
  { name: 'Магічне виснаження', desc: 'Сили мани покидають тіло.', rounds: 3, mana: -10 },
  { name: 'Натхнення', desc: 'Пісня барда додає сил.', rounds: 3, od: 1, or: 1 },
  { name: 'Кам\'яна шкіра', desc: 'Тимчасові хіти, що першими беруть на себе удари.', rounds: 10, thp: 15 },
  { name: 'Благословення', desc: 'Світло береже від зла.', rounds: null },
  { name: 'Горіння', desc: 'Полум’я лиже одяг і шкіру.', rounds: 3, hp: -4 },
  { name: 'Замороження', desc: 'Кригою скуті руки й ноги.', rounds: 2, od: -4, or: -1 },
  { name: 'Сліпота', desc: 'Нічого не видно: атаки навмання.', rounds: 2, od: -2 },
  { name: 'Мовчанка', desc: 'Слова заклять застрягають у горлі.', rounds: 3, mana: -15 },
  { name: 'Лють', desc: 'Кров кипить, біль не відчувається.', rounds: 3, od: 3, or: -1 },
  { name: 'Захист стихії', desc: 'Стихійний щит поглинає удари.', rounds: 5, thp: 10 },
  { name: 'Медитативний спокій', desc: 'Мана тече рівно й швидко.', rounds: 3, mana: 15 },
  { name: 'Виснаження', desc: 'Тіло ледве слухається.', rounds: null, od: -2, or: -1 },
  { name: "Невидимість", desc: "Тебе не видно, доки не атакуєш.", rounds: 3 },
  { name: "Сповільнення", desc: "Рухи важкі, як у воді.", rounds: 3, od: -3, or: -1 },
  { name: "Страх", desc: "Ноги самі несуть геть від ворога.", rounds: 2, od: -2 },
  { name: "Збитий з ніг", desc: "Лежиш: щоб підвестися, треба 4 ОД.", rounds: 1, od: -4 },
  { name: "Схоплений", desc: "Тебе тримають — не зрушиш з місця.", rounds: null },
  { name: "Святе світло", desc: "Світло гріє й лікує.", rounds: 3, hp: 3, thp: 5 },
  { name: "Тіньовий покрив", desc: "Тіні ховають тебе: ухилятися легше.", rounds: 3, or: 1 },
  { name: "Промоклий", desc: "Вода в одязі й чоботях: вогонь не бере, холод пече.", rounds: 5, od: -1 },
  { name: "Політ", desc: "Ти в повітрі.", rounds: 3 },
  { name: "Зачарування", desc: "Ворог здається другом.", rounds: 2, or: -2 },
  { name: "Слабкість", desc: "Руки не тримають зброю як слід.", rounds: 3, od: -2 },
  { name: "Сильна отрута", desc: "Отрута змії чи павука.", rounds: 5, od: -4, hp: -8 },
  { name: "Кора на шкірі", desc: "Шкіра тверда, як кора.", rounds: 5, thp: 8 },
  { name: "Сон", desc: "Спить, доки його не розбудять.", rounds: null, od: -20, or: -5 },
];

/* ---------- 🎲 Кидки прийомів: «1к20+СТА», «2к6+СПР» — скорочення характеристик стають модифікаторами ---------- */
const ROLL_KEYS = { 'СТА': 'body', 'ТЕЛ': 'body', 'СПР': 'dex', 'ЛОВ': 'dex', 'ІНТ': 'int', 'ИНТ': 'int', 'МДР': 'wis', BOD: 'body', DEX: 'dex', INT: 'int', WIS: 'wis' };
export function revRollFormula(t, f) {
  const md = revMods(t);
  return String(f || '')
    .replace(/СТА|ТЕЛ|СПР|ЛОВ|ІНТ|ИНТ|МДР|\b(?:BOD|DEX|INT|WIS)\b/gi, (k) => String(md[ROLL_KEYS[k.toUpperCase()]] ?? 0))
    .replace(/\+\s*-/g, '-').replace(/-\s*-/g, '+').replace(/\+\s*\+/g, '+');
}

/* ---------- 📚 Шаблони прийомів і предметів (усе можна змінити після додавання) ---------- */
export const SKILL_TPL = [
  { cat: 'mv', name: 'Удар зброєю', cost: 8, roll: '1к20+СТА', desc: 'Звичайна атака зброєю ближнього бою; при влучанні — шкода зброї + СТА.' },
  { cat: 'mv', name: 'Швидкий удар', cost: 4, roll: '1к20+СПР', desc: 'Легкий удар: слабший, зате дешевий.' },
  { cat: 'mv', name: 'Постріл', cost: 8, roll: '1к20+СПР', desc: 'Атака луком, арбалетом чи метальною зброєю.' },
  { cat: 'mv', name: 'Силовий удар', cost: 12, roll: '1к20+СТА', desc: 'Важкий замах: при влучанні +1к8 шкоди.' },
  { cat: 'mv', name: 'Ривок', cost: 4, desc: 'Ще стільки ж руху цього ходу.' },
  { cat: 'mv', name: 'Захисна стійка', cost: 4, desc: 'До початку свого наступного ходу +2 до КЗ.' },
  { cat: 'mv', name: 'Парирування', cost: 2, type: 'or', roll: '1к20+СПР', desc: 'Реакцією відбиваєш удар: якщо твій кидок вищий за атаку — промах.' },
  { cat: 'mv', name: 'Ухилення', cost: 1, type: 'or', roll: '1к20+СПР', desc: 'Відскок від атаки чи вибуху.' },
  { cat: 'mv', name: 'Контратака', cost: 3, type: 'or', roll: '1к20+СТА', desc: 'Після промаху ворога поруч б’єш у відповідь.' },
  { cat: 'sp', name: 'Магічна стріла', cost: 8, mana: 15, roll: '2к4+ІНТ', desc: 'Згусток сили завжди влучає в ціль у межах 120 фт.' },
  { cat: 'sp', name: 'Вогняна куля', cost: 8, mana: 45, roll: '8к6', desc: 'Вибух радіусом 20 фт; рятівний кидок СПР — половина шкоди.' },
  { cat: 'sp', name: 'Блискавка', cost: 8, mana: 35, roll: '8к6', desc: 'Лінія 100 фт; рятівний кидок СПР — половина шкоди.' },
  { cat: 'sp', name: 'Морозний дотик', cost: 4, mana: 5, roll: '1к20+ІНТ', desc: 'Холод 1к8 і −10 фт швидкості цілі до кінця її ходу.' },
  { cat: 'sp', name: 'Лікування ран', cost: 8, mana: 15, roll: '1к8+МДР', desc: 'Дотиком лікуєш союзника.' },
  { cat: 'sp', name: 'Щит мани', cost: 1, type: 'or', mana: 10, desc: 'Реакцією +5 до КЗ проти однієї атаки.' },
  { cat: 'sp', name: 'Телепорт', cost: 8, mana: 25, desc: 'Миттєво переносишся на 30 фт у видиме місце.' },
  { cat: 'sp', name: '💧 Водяний батіг', cost: 8, mana: 15, roll: '1к20+ІНТ', desc: 'Струмінь води б’є на 15 фт: 2к6 дробильної шкоди і відштовхує на 5 фт.' },
  { cat: 'sp', name: '💧 Крижаний спис', cost: 8, mana: 25, roll: '1к20+ІНТ', desc: 'Спис криги на 60 фт: 3к8 шкоди холодом, ціль втрачає 2 ОД наступного ходу.' },
  { cat: 'sp', name: '💧 Цілюща хвиля', cost: 8, mana: 30, roll: '2к8+МДР', desc: 'Хвиля лікує всіх союзників у радіусі 10 фт.' },
  { cat: 'sp', name: '🪨 Кам’яна броня', cost: 4, mana: 20, desc: 'Шкіра вкривається каменем: 15 тимчасових хітів на 5 раундів.' },
  { cat: 'sp', name: '🪨 Кам’яний кулак', cost: 8, mana: 15, roll: '1к20+СТА', desc: 'Удар каменем: 2к10 дробильної шкоди, ціль збита з ніг при провалі СТА.' },
  { cat: 'sp', name: '🪨 Землетрус', cost: 12, mana: 50, roll: '6к6', desc: 'Земля тремтить у радіусі 20 фт: рятівний кидок СПР або падіння й шкода.' },
  { cat: 'sp', name: '🌪️ Поштовх вітру', cost: 4, mana: 10, roll: '1к20+СПР', desc: 'Порив відкидає ціль на 15 фт.' },
  { cat: 'sp', name: '🌪️ Вихор', cost: 8, mana: 35, roll: '4к8', desc: 'Смерч у радіусі 10 фт підкидає й кружляє ворогів.' },
  { cat: 'sp', name: '🌪️ Крок вітру', cost: 2, type: 'or', mana: 10, desc: 'Реакцією зсуваєшся на 10 фт від атаки.' },
  { cat: 'sp', name: '🔥 Вогняний спалах', cost: 4, mana: 10, roll: '2к6', desc: 'Спалах у конусі 15 фт.' },
  { cat: 'sp', name: '🔥 Стіна вогню', cost: 12, mana: 50, roll: '5к8', desc: 'Стіна полум’я завдовжки 30 фт на 3 раунди; хто проходить — горить.' },
  { cat: 'sp', name: '🔥 Вогняний щит', cost: 1, type: 'or', mana: 15, roll: '2к8', desc: 'Реакцією: того, хто вдарив тебе зблизька, обпікає.' },
  { cat: 'ab', name: 'Злам замків', roll: '1к20+СПР', desc: 'Відкрити замок відмичкою.' },
  { cat: 'ab', name: 'Слідопитство', roll: '1к20+МДР', desc: 'Знайти й прочитати сліди.' },
  { cat: 'ab', name: 'Знахарство', roll: '1к20+ІНТ', desc: 'Перев’язати рани, розпізнати отруту.' },
  { cat: 'ab', name: 'Переконання', roll: '1к20+МДР', desc: 'Умовити співрозмовника.' },
  { cat: 'ab', name: 'Медитація', desc: 'Година медитації відновлює ману повністю.' },
  { cat: 'ps', name: 'Залізна шкіра', desc: '+1 до КЗ без важкої броні.' },
  { cat: 'ps', name: 'Чуйний сон', desc: 'Прокидаєшся від будь-якого шуму.' },
  { cat: 'ps', name: 'Потік мани', desc: '+2 до відновлення мани за раунд.' },
  { cat: 'ps', name: 'Бойовий досвід', desc: 'Повтор прийому дорожчає лише кожен другий раз.' },
  { cat: "mv", name: "Подвійний удар", cost: 10, roll: "1к20+СПР", desc: "Два швидкі удари поспіль: кидок атаки за кожен." },
  { cat: "mv", name: "Підсічка", cost: 6, roll: "1к20+СТА", desc: "Збиває ворога з ніг при провалі його рятівного кидка СПР." },
  { cat: "mv", name: "Обеззброєння", cost: 6, roll: "1к20+СПР", desc: "Вибиває зброю з рук: при успіху вона падає за 5 фт." },
  { cat: "mv", name: "Прицільний постріл", cost: 12, roll: "1к20+СПР", desc: "Довге прицілювання: +2 до влучання і +1к6 шкоди." },
  { cat: "mv", name: "Залп", cost: 12, roll: "1к20+СПР", desc: "Три стріли в різні цілі в межах 10 фт одна від одної." },
  { cat: "mv", name: "Удар щитом", cost: 4, roll: "1к20+СТА", desc: "Відштовхує ціль на 5 фт; шкода 1к4 + СТА." },
  { cat: "mv", name: "Кидок ножа", cost: 4, roll: "1к20+СПР", desc: "Метальний ніж на 20/60 фт: шкода 1к4 + СПР." },
  { cat: "mv", name: "Захоплення", cost: 6, roll: "1к20+СТА", desc: "Хапаєш ціль: вона не рухається, поки не вирветься (СТА чи СПР проти твого кидка)." },
  { cat: "mv", name: "Шквал ударів", cost: 8, roll: "1к20+СПР", desc: "Три удари кулаками й ногами, кожен 1к6 + СПР." },
  { cat: "mv", name: "Бойовий клич", cost: 4, desc: "Союзники в радіусі 30 фт отримують +1 ОД на наступний хід." },
  { cat: "mv", name: "Друге дихання", cost: 4, roll: "1к10+СТА", desc: "Раз на бій перевести подих: лікуєш себе." },
  { cat: "mv", name: "Лють берсерка", cost: 4, desc: "Впадаєш у лють: додай собі стан «Лють»." },
  { cat: "mv", name: "Блок", cost: 1, type: "or", roll: "1к6+СТА", desc: "Реакцією підставляєш щит чи зброю: шкода менша на кидок." },
  { cat: "mv", name: "Укус", cost: 8, roll: "1к20+СТА", desc: "Ікла рвуть: шкода 1к8 + СТА." },
  { cat: "mv", name: "Пазурі", cost: 4, roll: "1к20+СПР", desc: "Два швидкі удари пазурами по 1к4." },
  { cat: "mv", name: "Виття", cost: 4, desc: "Вороги в 30 фт: рятівний кидок МДР або −2 ОД наступного ходу." },
  { cat: "sp", name: "☀️ Промінь світла", cost: 8, mana: 15, roll: "1к20+МДР", desc: "Промінь на 60 фт: 2к8 шкоди світлом; нежить отримує вдвічі більше." },
  { cat: "sp", name: "☀️ Сліпучий спалах", cost: 8, mana: 25, desc: "Спалах у радіусі 15 фт: рятівний кидок СТА або «Сліпота» на 2 раунди." },
  { cat: "sp", name: "☀️ Священний щит", cost: 1, type: "or", mana: 15, desc: "Реакцією: союзник поруч отримує 10 тимчасових хітів." },
  { cat: "sp", name: "☀️ Відновлення", cost: 8, mana: 35, roll: "4к8+МДР", desc: "Сильне лікування й зняття отрути з одного союзника." },
  { cat: "sp", name: "🌑 Тіньовий крок", cost: 4, mana: 15, desc: "З тіні в тінь: переносишся на 30 фт." },
  { cat: "sp", name: "🌑 Хватка тіні", cost: 8, mana: 20, roll: "1к20+ІНТ", desc: "Тінь цілі тримає її: −4 ОД наступного ходу." },
  { cat: "sp", name: "🌑 Морок", cost: 8, mana: 30, desc: "Хмара темряви радіусом 15 фт на 3 раунди: усередині нічого не видно." },
  { cat: "sp", name: "🌑 Висмоктування життя", cost: 8, mana: 30, roll: "3к6", desc: "Забираєш життя цілі й лікуєшся на половину шкоди." },
  { cat: "sp", name: "🌿 Лози", cost: 8, mana: 20, roll: "1к20+МДР", desc: "Лози обплітають ціль у 60 фт: вона не рухається до кінця свого ходу." },
  { cat: "sp", name: "🌿 Колючий вал", cost: 12, mana: 40, roll: "3к8", desc: "Стіна терну завдовжки 30 фт; хто крізь неї йде — дереться." },
  { cat: "sp", name: "🌿 Цілющі трави", cost: 8, mana: 15, roll: "1к8+МДР", desc: "Трави затягують рани; ще 2 раунди по 2 хіти." },
  { cat: "sp", name: "🌿 Шкіра кори", cost: 4, mana: 20, desc: "Шкіра твердне як кора: стан «Кора на шкірі»." },
  { cat: "sp", name: "🎶 Звукова хвиля", cost: 8, mana: 20, roll: "2к8", desc: "Гуркіт у кубі 15 фт відкидає всіх на 10 фт." },
  { cat: "sp", name: "🎶 Пісня відваги", cost: 4, mana: 15, desc: "Союзники, що чують, отримують стан «Натхнення»." },
  { cat: "sp", name: "🎶 Колискова", cost: 8, mana: 25, desc: "Ціль у 30 фт: рятівний кидок МДР або стан «Сон»." },
  { cat: "sp", name: "🎶 Дисонанс", cost: 1, type: "or", mana: 10, roll: "1к6", desc: "Реакцією: різкий звук збиває атаку ворога, −2 до його кидка." },
  { cat: "sp", name: "💧 Туман", cost: 4, mana: 15, desc: "Густий туман радіусом 20 фт на 3 раунди." },
  { cat: "sp", name: "🪨 Кам’яні шипи", cost: 8, mana: 25, roll: "3к6", desc: "Шипи з землі в квадраті 15 фт; хто стоїть — поранений і сповільнений." },
  { cat: "sp", name: "🌪️ Політ", cost: 8, mana: 30, desc: "Вітер тримає тебе: стан «Політ» на 3 раунди." },
  { cat: "sp", name: "🔥 Вогняний кулак", cost: 4, mana: 10, roll: "1к20+СТА", desc: "Удар палаючим кулаком: 1к8 + 1к6 вогнем." },
  { cat: "ab", name: "Скрадливість", roll: "1к20+СПР", desc: "Пройти непомітно." },
  { cat: "ab", name: "Атлетика", roll: "1к20+СТА", desc: "Лізти, плисти, стрибати, штовхати." },
  { cat: "ab", name: "Уважність", roll: "1к20+МДР", desc: "Помітити пастку, засідку чи схованку." },
  { cat: "ab", name: "Знання магії", roll: "1к20+ІНТ", desc: "Розпізнати закляття, руну чи магічну річ." },
  { cat: "ab", name: "Ковальство", roll: "1к20+СТА", desc: "Полагодити зброю й броню, викувати просте." },
  { cat: "ab", name: "Алхімія", roll: "1к20+ІНТ", desc: "Зварити зілля з трав і реагентів." },
  { cat: "ab", name: "Куховарство", roll: "1к20+МДР", desc: "Приготувати їжу, що довше не псується." },
  { cat: "ab", name: "Торгівля", roll: "1к20+МДР", desc: "Збити ціну або продати дорожче." },
  { cat: "ab", name: "Верхова їзда", roll: "1к20+СПР", desc: "Втриматися в сідлі й керувати конем у бою." },
  { cat: "ab", name: "Залякування", roll: "1к20+СТА", desc: "Змусити ворога відступити словом і поглядом." },
  { cat: "ps", name: "Нічний зір", desc: "Бачиш у темряві на 60 фт." },
  { cat: "ps", name: "Міцне здоров’я", desc: "+2 хіти за кожне тренування." },
  { cat: "ps", name: "Швидкі ноги", desc: "+10 фт швидкості." },
  { cat: "ps", name: "Пильність", desc: "Тебе не застати зненацька; +2 до ініціативи." },
  { cat: "ps", name: "Стихійна стійкість", desc: "Шкода від своєї стихії вдвічі менша." },
  { cat: "ps", name: "Звірина подоба", desc: "Можеш обернутися на звіра, якого бачив (за погодженням із ДМ)." },
];
// 🧰 Готові набори прийомів (додаються ті, яких ще немає в книзі)
export const SKILL_KITS = [
  { name: '⚔️ Воїн', skills: ['Удар зброєю', 'Силовий удар', 'Захисна стійка', 'Парирування', 'Контратака', 'Ривок'] },
  { name: '🏹 Стрілець', skills: ['Постріл', 'Швидкий удар', 'Ухилення', 'Ривок', 'Слідопитство'] },
  { name: '🗡️ Розбійник', skills: ['Швидкий удар', 'Ухилення', 'Ривок', 'Злам замків', 'Переконання'] },
  { name: '💧 Маг води', skills: ['💧 Водяний батіг', '💧 Крижаний спис', '💧 Цілюща хвиля', 'Щит мани', 'Медитація'] },
  { name: '🪨 Маг землі', skills: ['🪨 Кам’яна броня', '🪨 Кам’яний кулак', '🪨 Землетрус', 'Залізна шкіра', 'Медитація'] },
  { name: '🌪️ Маг повітря', skills: ['🌪️ Поштовх вітру', '🌪️ Вихор', '🌪️ Крок вітру', 'Ухилення', 'Медитація'] },
  { name: '🔥 Маг вогню', skills: ['🔥 Вогняний спалах', 'Вогняна куля', '🔥 Стіна вогню', '🔥 Вогняний щит', 'Медитація'] },
  { name: '✨ Цілитель', skills: ['Лікування ран', 'Щит мани', 'Знахарство', 'Медитація', 'Потік мани'] },
  { name: "🛡️ Паладин", skills: ["Удар зброєю", "Удар щитом", "Блок", "☀️ Промінь світла", "☀️ Священний щит", "Лікування ран"] },
  { name: "👊 Монах", skills: ["Шквал ударів", "Підсічка", "Ухилення", "Ривок", "Медитація", "Швидкі ноги"] },
  { name: "🎶 Бард", skills: ["🎶 Звукова хвиля", "🎶 Пісня відваги", "🎶 Колискова", "🎶 Дисонанс", "Переконання", "Торгівля"] },
  { name: "☀️ Жрець світла", skills: ["☀️ Промінь світла", "☀️ Сліпучий спалах", "☀️ Відновлення", "Лікування ран", "☀️ Священний щит"] },
  { name: "🌑 Тіньовик", skills: ["🌑 Тіньовий крок", "🌑 Хватка тіні", "🌑 Морок", "🌑 Висмоктування життя", "Скрадливість", "Нічний зір"] },
  { name: "🌿 Друїд", skills: ["🌿 Лози", "🌿 Колючий вал", "🌿 Цілющі трави", "🌿 Шкіра кори", "Слідопитство", "Звірина подоба"] },
  { name: "🪓 Берсерк", skills: ["Силовий удар", "Лють берсерка", "Бойовий клич", "Друге дихання", "Залякування", "Міцне здоров’я"] },
  { name: "🐺 Звір", skills: ["Укус", "Пазурі", "Виття", "Ривок", "Нічний зір", "Уважність"] },
];
export const ITEM_TPL = [
  { cls: 'food', name: 'Хліб', kg: 0.5, qty: 3, spoil: 3, desc: 'Свіжий хліб на дорогу.' },
  { cls: 'food', name: 'В’ялене м’ясо', kg: 0.3, qty: 5, spoil: 14, desc: 'Довго не псується.' },
  { cls: 'potion', name: 'Зілля лікування', kg: 0.3, heal: '2к4+2', desc: 'Червоне зілля: відновлює хіти.' },
  { cls: 'potion', name: 'Зілля мани', kg: 0.3, restore: 60, desc: 'Синє зілля: повертає ману.' },
  { cls: 'tool', name: 'Факел', kg: 0.5, qty: 3, desc: 'Світло 20 фт на годину.' },
  { cls: 'tool', name: 'Мотузка, 15 м', kg: 4.5, desc: 'Конопляна мотузка.' },
  { cls: 'weapon', name: 'Меч', kg: 1.5, desc: 'Шкода 1к8 рубальна.' },
  { cls: 'weapon', name: 'Лук', kg: 1, desc: 'Шкода 1к8 колюча, дальність 150 фт.' },
  { cls: 'armor', name: 'Щит', kg: 3, b_ac: 2, desc: '+2 до КЗ, поки в руці (активуй ⚡).' },
  { cls: 'armor', name: 'Шкіряна броня', kg: 5, b_ac: 1, desc: 'Легка броня (активуй ⚡).' },
  { cls: 'magic', name: 'Кристал мани', kg: 0.2, drain: -1, desc: 'Поки активний — +1 мани щораунду.' },
  { cls: 'magic', name: 'Амулет поспіху', kg: 0.1, b_od: 2, drain: 2, desc: '+2 ОД, але тягне 2 мани щораунду.' },
  { cls: 'magic', name: 'Кільце захисту', kg: 0, b_ac: 1, desc: '+1 до КЗ, поки надіте.' },
  { cls: "potion", name: "Велике зілля лікування", kg: 0.4, heal: "4к4+4", desc: "Відновлює більше хітів." },
  { cls: "potion", name: "Еліксир поспіху", kg: 0.3, state: "Прискорення", desc: "Випий — і світ сповільнюється (стан «Прискорення»)." },
  { cls: "potion", name: "Протиотрута", kg: 0.2, cure: "Отруєння, Сильна отрута", qty: 2, desc: "Знімає отруєння." },
  { cls: "potion", name: "Зілля кам’яної шкіри", kg: 0.3, state: "Кам'яна шкіра", desc: "Шкіра на час твердне, як камінь." },
  { cls: "tool", name: "Бинти", kg: 0.1, heal: "1к4", cure: "Кровотеча", max: 5, desc: "Перев’язка: трохи хітів, зупиняє кровотечу." },
  { cls: "food", name: "Цілющі трави", kg: 0.1, heal: "1к6", qty: 3, spoil: 5, desc: "Свіжі трави: жуй, щоб полегшало." },
  { cls: "food", name: "Фляга води", kg: 1, desc: "Вода на день дороги." },
  { cls: "food", name: "Сир", kg: 0.5, qty: 2, spoil: 10, desc: "Твердий сир, тримається довго." },
  { cls: "food", name: "Яблука", kg: 0.2, qty: 5, spoil: 7, desc: "Хрусткі яблука." },
  { cls: "armor", name: "Кольчуга", kg: 20, b_ac: 3, desc: "Середня броня (активуй ⚡)." },
  { cls: "armor", name: "Латна броня", kg: 30, b_ac: 5, desc: "Важка броня (активуй ⚡)." },
  { cls: "weapon", name: "Кинджал", kg: 0.5, qty: 2, desc: "Шкода 1к4 колюча, можна метнути." },
  { cls: "weapon", name: "Бойова сокира", kg: 2, desc: "Шкода 1к8 рубальна." },
  { cls: "weapon", name: "Спис", kg: 1.5, desc: "Шкода 1к6 колюча, можна метнути на 20 фт." },
  { cls: "weapon", name: "Арбалет", kg: 2.5, desc: "Шкода 1к10 колюча, дальність 100 фт." },
  { cls: "magic", name: "Сувій вогняної кулі", kg: 0.1, max: 1, desc: "Прочитай — і вогняна куля вилітає без мани (кинь 8к6)." },
  { cls: "magic", name: "Рунний камінь", kg: 0.3, b_regen: 2, desc: "Поки активний — +2 до відновлення мани." },
  { cls: "magic", name: "Чоботи швидкості", kg: 1, b_od: 2, drain: 1, desc: "+2 ОД, тягнуть 1 мани щораунду." },
  { cls: "magic", name: "Плащ тіней", kg: 1, b_or: 1, desc: "+1 ОР: легше ухилятися." },
  { cls: "magic", name: "Намисто мани", kg: 0.1, b_mana: 40, desc: "+40 до найбільшої мани." },
  { cls: "tool", name: "Намет", kg: 9, desc: "Намет на двох." },
  { cls: "tool", name: "Набір злодія", kg: 0.5, desc: "Відмички й щупи для замків." },
  { cls: "tool", name: "Ліхтар", kg: 1, desc: "Світло 30 фт, олії на 6 годин." },
];

/* ---------- ⚡ Швидкі прийоми в картці фігурки ---------- */
// Прийоми для швидких кнопок і клавіш 1–9
export const revQuickList = (t) => (t.rv?.skills || []).filter((s) => inFight(s.cat) && !(s.prog && !s.learned && !isUses(s.prog))).slice(0, 9);
export function revQuickHtml(t) {
  const list = revQuickList(t);
  if (!list.length) return '';
  return `<div class="rq-row">${list.map((s, qi) => {
    const c = skillCost(s), have = c.type === 'or' ? n(t.or) : n(t.od), poor = have < c.pts || n(t.mana) < c.mana;
    return `<button class="rq ${poor ? 'poor' : ''} ${c.type}" data-rq="${s.id}" title="${esc(c.desc || c.name)}${c.roll ? ` · 🎲 ${esc(c.roll)}` : ''}${c.env ? ` · мана ×${c.env.k}: ${esc(c.env.why)}` : ''} · клавіша ${qi + 1}"><i class="rq-k">${qi + 1}</i>${esc(c.name)}<small>${c.pts}${c.type === 'or' ? 'ОР' : 'ОД'}${c.mana ? ` · ${c.mana}${c.env ? (c.env.k < 1 ? '↓' : '↑') : ''}` : ''}${c.roll ? ' 🎲' : ''}</small></button>`;
  }).join('')}</div>`;
}

/* ---------- Перевірка даних від гравця (мережа) ---------- */
const str = (v, m) => String(v ?? '').replace(/[<>]/g, '').slice(0, m);
const num = (v, lo, hi) => Math.max(lo, Math.min(hi, n(v)));
const prog = (p) => (p && typeof p === 'object' ? { cur: num(p.cur, 0, 100000), target: num(p.target, 1, 100000), unit: str(p.unit, 80) || 'раз' } : null);
const skillClean = (s, up = false) => ({
  id: str(s.id, 12) || rid(), name: str(s.name, 60) || 'Уміння', desc: str(s.desc, 600),
  ...(up ? {} : { cat: CATS[s.cat] ? s.cat : 'ab' }),
  cost: num(s.cost, 0, 99), type: s.type === 'or' ? 'or' : 'od', mana: num(s.mana, 0, 9999), roll: str(s.roll, 40), circle: num(s.circle, 0, 9), used: num(s.used, 0, 99),
  prog: prog(s.prog), learned: s.prog ? !!s.learned : true,
  ...(up ? {} : { ups: (Array.isArray(s.ups) ? s.ups : []).slice(0, 8).map((u) => skillClean(u, true)), upId: str(s.upId, 12) || null }),
});
export function sanitizeRv(v) {
  if (!v || typeof v !== 'object') return { skills: [], states: [], items: [] };
  const st = v.stats && typeof v.stats === 'object' ? Object.fromEntries(Object.keys(STATS).map((k) => [k, num(v.stats[k], 1, 40) || 10])) : undefined;
  return {
    ...(st ? { stats: st } : {}),
    armor: num(v.armor, -10, 30), trains: num(v.trains, 0, 9999),
    load: { bonus: num(v.load?.bonus, -500, 2000), mult: num(v.load?.mult, 0, 10) || 1 },
    skills: (Array.isArray(v.skills) ? v.skills : []).slice(0, 80).map((s) => skillClean(s)),
    states: (Array.isArray(v.states) ? v.states : []).slice(0, 30).map((s) => ({
      id: str(s.id, 12) || rid(), name: str(s.name, 60) || 'Стан', desc: str(s.desc, 300), active: !!s.active,
      rounds: s.rounds == null ? null : num(s.rounds, 0, 999), od: num(s.od, -50, 50), or: num(s.or, -20, 20), hp: num(s.hp, -500, 500), mana: num(s.mana, -500, 500), thp: num(s.thp, 0, 999),
    })),
    items: (Array.isArray(v.items) ? v.items : []).slice(0, 80).map((i) => ({
      id: str(i.id, 12) || rid(), name: str(i.name, 60) || 'Предмет', desc: str(i.desc, 300), active: !!i.active,
      cls: ITEM_CLS[i.cls] ? i.cls : 'misc', kg: num(i.kg, 0, 9999), qty: num(i.qty, 0, 9999) || 1,
      spoil: i.spoil == null ? null : num(i.spoil, 0, 9999), spoiled: !!i.spoiled,
      drain: r1(num(i.drain, -100, 100)), restore: num(i.restore, 0, 9999), heal: str(i.heal, 24), charges: i.max ? num(i.charges, 0, 999) : null, state: str(i.state, 60), cure: str(i.cure, 120), max: i.max ? num(i.max, 1, 999) : null,
      b_od: num(i.b_od, -20, 20), b_or: num(i.b_or, -10, 10), b_mana: num(i.b_mana, -500, 500), b_regen: num(i.b_regen, -50, 50), b_ac: num(i.b_ac, -10, 20),
    })),
  };
}

/* ---------- Відображення ---------- */
export const revFromSheet = (d) => ({ dexMod: d.m.dex, intMod: d.m.int });
export const revSummary = (dexMod, intMod) => revMax({ dexMod, intMod });

export function revBadge(t) {
  const m = revEnsure(t);
  const pct = m.mana ? Math.round((t.mana / m.mana) * 100) : 0;
  const st = (t.rv?.states || []).filter((s) => s.active);
  return `<span class="rv" title="ОД ${t.od}/${m.od} · ОР ${t.or}/${m.or} · мана ${t.mana}/${m.mana} (+${m.regen}/раунд)">`
    + `<span class="rv-od">ОД <b>${t.od}</b>/${m.od}</span><span class="rv-or">ОР <b>${t.or}</b>/${m.or}</span>`
    + `<span class="rv-mana"><i style="width:${pct}%"></i><em>${t.mana}</em></span>`
    + `${n(t.thp) ? `<span class="rv-st good" title="Тимчасові хіти">🛡 ${n(t.thp)}</span>` : ''}`
    + `${st.map((s) => `<span class="rv-st ${n(s.od) + n(s.hp) + n(s.or) + n(s.mana) < 0 ? 'bad' : 'good'}" title="${esc(s.desc)}">${esc(s.name)}${s.rounds != null ? ` ${s.rounds}` : ''}</span>`).join('')}</span>`;
}

const pm = sgn;
const pbar = (p) => `<span class="rk-pb" title="${n(p.cur)}/${n(p.target)} ${esc(p.unit)}"><i style="width:${Math.round((n(p.cur) / Math.max(1, n(p.target))) * 100)}%"></i></span>`;
// Підказка при наведенні: опис, ціни версій, прогрес
function skillTip(s) {
  const lines = [];
  const v = (x, label) => {
    const fight = inFight(s.cat);
    const mana = n(x.mana);
    const cost = fight ? ` · ${n(x.cost)} ${x.type === 'or' ? 'ОР' : 'ОД'}${mana ? `, ${mana} мани` : ''}` : '';
    lines.push(`<b>${esc(label)}${esc(x.name)}</b>${cost}${x.roll ? ` · 🎲 ${esc(x.roll)}` : ''}${x.prog && !x.learned ? ` · вивчається ${n(x.prog.cur)}/${n(x.prog.target)} ${esc(x.prog.unit)}` : ''}${x.desc ? `<br>${esc(x.desc)}` : ''}`);
  };
  v(s, '');
  (s.ups || []).forEach((u, i) => v(u, `${'Ⅱ Ⅲ Ⅳ Ⅴ Ⅵ Ⅶ Ⅷ Ⅸ'.split(' ')[i] || '+'} · `));
  if (n(s.used)) lines.push(`<small>Повторів цього ходу: ${n(s.used)} (+${n(s.used)} до ціни)</small>`);
  return lines.join('<hr>');
}
const ROMAN = ['Ⅰ', 'Ⅱ', 'Ⅲ', 'Ⅳ', 'Ⅴ', 'Ⅵ', 'Ⅶ', 'Ⅷ', 'Ⅸ'];

function skillRow(s, owner, cat) {
  const c = skillCost(s), u = activeUp(s), L = learning(s);
  const blocked = s.prog && !s.learned && !isUses(s.prog);
  const vers = (s.ups || []).length ? `<span class="rk-vers">${[{ id: '', learned: true }, ...s.ups].map((x, i) => `<button data-rk="ver" data-up="${x.id}" class="${(s.upId || '') === x.id || (!x.id && !u) ? 'on' : ''} ${x.learned ? '' : 'lock'}" title="${x.id ? esc(x.name) : esc(s.name)}${x.learned ? '' : ' — ще вивчається'}">${ROMAN[i]}</button>`).join('')}</span>` : '';
  return `<div class="rk-row ${blocked ? 'locked' : ''}" data-id="${s.id}" ${owner ? 'draggable="true"' : ''}>
    <span class="rk-name" data-tip="${esc(skillTip(s))}">${esc(c.name)}</span>${vers}
    ${c.fight ? `<span class="rk-cost ${c.type}">${c.pts}${c.type === 'or' ? 'ОР' : 'ОД'}${c.extra ? '↑' : ''}</span>${c.mana ? `<span class="rk-cost mana" ${c.env ? `title="мана ×${c.env.k}: ${esc(c.env.why)}"` : ''}>${c.mana}${c.env ? (c.env.k < 1 ? '↓' : '↑') : ''}</span>` : ''}` : ''}${c.roll ? `<button class="rk-cost roll" data-rk="roll" title="Кинути ${esc(c.roll)}">🎲 ${esc(c.roll)}</button>` : ''}
    ${L ? pbar(L.prog) : ''}
    ${owner ? `<span class="rk-tools"><button data-rk="mvup" title="Вище">▲</button><button data-rk="mvdn" title="Нижче">▼</button>${L ? `<button data-rk="prog1" title="Прогрес +1 (${esc(L.name)})">+1</button>` : ''}<button data-rk="edit" title="Змінити">✏️</button><button data-rk="up" title="Додати покращену версію">⬆</button><button data-rk="dup" title="Копія">⧉</button><button data-rk="del" title="Видалити">✖</button></span>
      ${c.fight ? `<button class="primary rk-use" data-rk="use" title="Застосувати">▶</button>` : ''}` : ''}
  </div>`;
}

// Вміст панелі «Книга» для фігурки. view: 'skills' | 'stats' | 'states' | 'items'; edit: {kind, id, parent} — відкрита форма
export function rvPanelHtml(t, view, edit, owner, q = '') {
  const rv = rvOf(t), m = revEnsure(t);
  const tabs = [['skills', '📖 Книга'], ['stats', '🧍 Характеристики'], ['states', '⏳ Стани'], ['items', '🎒 Предмети']];
  let body = '';
  if (view === 'skills') {
    const ql = String(q || '').trim().toLowerCase();
    const hit = (s) => !ql || [s.name, ...(s.ups || []).map((u) => u.name)].some((x) => String(x).toLowerCase().includes(ql));
    body = `${rv.skills.length > 6 ? `<input class="rk-q" type="search" placeholder="🔎 Пошук у книзі" value="${esc(q)}">` : ''}<div class="rk-quad">${Object.entries(CATS).map(([cat, title]) => {
      const list = rv.skills.filter((s) => s.cat === cat && hit(s));
      return `<div class="rk-cat" data-cat="${cat}"><div class="rk-cat-h">${title}${owner ? `<button data-rk="new" data-cat="${cat}" title="Додати">＋</button>` : ''}</div>
        ${list.map((s) => skillRow(s, owner, cat)).join('') || '<p class="note">Порожньо</p>'}</div>`;
    }).join('')}</div>
      ${owner ? `<div class="rk-presets"><small>🧰 Готовий набір:</small>${SKILL_KITS.map((k, i) => `<button data-rk="kit" data-i="${i}" title="${esc(k.skills.join(', '))}">${esc(k.name)}</button>`).join('')}</div>` : ''}
      <p class="note rk-hint">Наведи на назву — опис. Ⅰ Ⅱ Ⅲ — версії прийому (покращення): повтор у той самий хід дорожчий на +1 для всіх версій разом.${owner ? ' Рядки можна перетягувати або ▲▼.' : ''}</p>`;
  } else if (view === 'stats') {
    const s = revStats(t), md = revMods(t), ld = revLoad(t), L = rv.load || { bonus: 0, mult: 1 };
    const ro = owner ? '' : 'disabled';
    body = `<div class="rk-stats">${Object.entries(STATS).map(([k, name]) => `<div class="rk-stat"><span>${name}</span>
        <input type="number" data-st="${k}" value="${n(s[k])}" min="1" max="40" ${ro}><b>${pm(md[k])}</b>
        <button data-rk="check" data-s="${k}" title="Перевірка: к20 ${pm(md[k])}">🎲</button></div>`).join('')}</div>
      <div class="rk-derived">
        <div><span>🛡 КЗ</span><b>${revAC(t)}</b><small>8 + 1.5×СТА ${pm(md.body)} + ½×СПР ${pm(md.dex)} + броня</small>
          <label>броня <input type="number" data-sx="armor" value="${n(rv.armor)}" ${ro}></label></div>
        <div><span>❤️ Хіти</span><span class="rk-vx"><input type="number" data-vx="hp" value="${n(t.hp)}" title="Зараз" ${ro}> / <input type="number" data-vx="maxHp" min="0" value="${n(t.maxHp)}" title="Найбільше" ${ro}></span>${n(t.thp) ? `<small>+${n(t.thp)} тимчасових</small>` : ''}</div>
        <div><span>💧 Мана</span><span class="rk-vx"><input type="number" data-vx="mana" min="0" value="${n(t.mana)}" title="Зараз" ${ro}> / <input type="number" data-vx="manaMax" min="0" value="${m.mana}" title="Найбільше" ${ro}></span><small>+${m.regen} за раунд</small></div>
        <div><span>⚡ ОД · ОР</span><b>${m.od} · ${m.or}</b><small>ОД 12+2×СПР+ІНТ · ОР 2+⌈(СПР+2×ІНТ)/3⌉</small></div>
        <div class="${ld.over ? 'over' : ''}"><span>🎒 Вантаж</span><b>${ld.used}/${ld.cap} кг</b><small>(40 + 10×СТА ± бонус) × множник</small>
          <label>бонус <input type="number" data-sx="lbonus" value="${n(L.bonus)}" ${ro}></label><label>× <input type="number" step="0.25" min="0" data-sx="lmult" value="${n(L.mult) || 1}" ${ro}></label></div>
      </div>
      <p class="note">Рівнів і класів немає: персонаж росте тренуваннями й боями. Перевірки — к20 + модифікатор (🎲).</p>
      <div class="rk-io"><button data-rk="export" title="Зберегти книгу (прийоми, стани, предмети, характеристики) у файл">📤 Книгу у файл</button>${owner ? `<button data-rk="import" title="Завантажити книгу з файлу — замінить поточну">📥 Книгу з файлу</button>` : ''}</div>`;
  } else if (view === 'states') {
    body = `${rv.states.map((s) => `<div class="rk-card ${s.active ? '' : 'off'}" data-id="${s.id}"><div class="rk-top"><b>${esc(s.name)}</b>
        <span class="rk-cost">${s.rounds == null ? '∞' : `${s.rounds} р.`}</span>${['od', 'or', 'hp', 'mana'].filter((k) => n(s[k])).map((k) => `<span class="rk-cost ${n(s[k]) < 0 ? 'neg' : 'pos'}">${pm(s[k])} ${{ od: 'ОД', or: 'ОР', hp: 'HP', mana: 'мани' }[k]}</span>`).join('')}${n(s.thp) ? `<span class="rk-cost pos">🛡 ${n(s.thp)} тимч. HP</span>` : ''}
        ${owner ? `<span class="rk-tools"><button data-rk="stog" title="${s.active ? 'Вимкнути' : 'Увімкнути знову'}">${s.active ? '⏸' : '▶'}</button><button data-rk="edit" title="Змінити">✏️</button><button data-rk="dup" title="Копія">⧉</button><button data-rk="del" title="Видалити">✖</button></span>` : ''}</div>
        ${s.desc ? `<div class="rk-desc">${esc(s.desc)}</div>` : ''}</div>`).join('') || '<p class="note">Станів немає.</p>'}
      ${owner && rv.states.length ? `<div class="rk-presets"><button data-rk="sclean" title="Видалити стани, що вже минули чи вимкнені">🧹 Прибрати неактивні</button><button data-rk="soff" title="Вимкнути всі стани">⏹ Зняти всі</button></div>` : ''}
      ${owner ? `<div class="rk-presets"><small>Швидко додати:</small>${STATE_PRESETS.map((p, i) => `<button data-rk="preset" data-i="${i}" title="${esc(p.desc)}">${esc(p.name)}</button>`).join('')}</div>` : ''}
      <p class="note">Стан діє на початку ходу персонажа: змінює ОД, ОР, хіти й ману, потім лічильник раундів зменшується. Тимчасові хіти даються одразу й першими беруть шкоду.</p>`;
  } else {
    const drain = itemDrain(t), ld = revLoad(t);
    body = `<div class="rk-load ${ld.over ? 'over' : ''}">🎒 ${ld.used}/${ld.cap} кг${ld.over ? ' — перевантаження!' : ''}<span><i style="width:${Math.min(100, Math.round((ld.used / Math.max(1, ld.cap)) * 100))}%"></i></span></div>
      ${drain ? `<div class="rk-drain">Активні предмети: ${drain > 0 ? `−${drain}` : `+${-drain}`} мани за раунд</div>` : ''}
      ${rv.items.map((i) => `<div class="rk-card ${i.active ? 'act' : ''} ${i.spoiled ? 'spoiled' : ''}" data-id="${i.id}"><div class="rk-top"><b title="${esc(i.desc)}">${(ITEM_CLS[i.cls] || '📦').split(' ')[0]} ${esc(i.name)}${n(i.qty) > 1 ? ` ×${n(i.qty)}` : ''}</b>
        ${n(i.kg) ? `<span class="rk-cost">${r1(n(i.kg) * Math.max(1, n(i.qty)))} кг</span>` : ''}
        ${i.cls === 'food' && i.spoil != null ? `<span class="rk-cost ${i.spoiled ? 'neg' : n(i.spoil) <= 1 ? 'neg' : ''}">${i.spoiled ? 'зіпсоване' : `свіже ще ${n(i.spoil)} дн.`}</span>` : ''}
        ${i.drain ? `<span class="rk-cost mana">${i.drain > 0 ? `−${i.drain}` : `+${-i.drain}`}/р.</span>` : ''}${i.restore ? `<span class="rk-cost pos">+${i.restore} мани</span>` : ''}${i.heal ? `<span class="rk-cost pos">❤️ ${esc(i.heal)}</span>` : ''}
        ${i.max ? `<span class="rk-cost">${i.charges}/${i.max} зар.</span>` : ''}${i.state ? `<span class="rk-cost pos">⏳ ${esc(i.state)}</span>` : ''}${i.cure ? `<span class="rk-cost pos">➕ ${esc(i.cure)}</span>` : ''}${['od', 'or', 'mana', 'regen', 'ac'].filter((k) => n(i[`b_${k}`])).map((k) => `<span class="rk-cost pos">${pm(i[`b_${k}`])} ${{ od: 'ОД', or: 'ОР', mana: 'мана', regen: 'відн.', ac: 'КЗ' }[k]}</span>`).join('')}
        ${owner ? `<span class="rk-tools">${i.drain || ['od', 'or', 'mana', 'regen', 'ac'].some((k) => n(i[`b_${k}`])) ? `<button data-rk="itog" title="${i.active ? 'Вимкнути / зняти' : 'Активувати / надіти'}">${i.active ? '⏸' : '⚡'}</button>` : ''}<button data-rk="qm" title="Кількість −1">−</button><button data-rk="qp" title="Кількість +1">＋</button>${i.restore || i.heal || i.max || i.state || i.cure || i.cls === 'food' || i.cls === 'potion' ? `<button class="primary" data-rk="iuse" title="Використати (заряд / з'їсти / випити)">▶</button>` : ''}<button data-rk="edit" title="Змінити">✏️</button><button data-rk="dup" title="Копія">⧉</button><button data-rk="del" title="Видалити">✖</button></span>` : ''}</div>
        ${i.desc ? `<div class="rk-desc">${esc(i.desc)}</div>` : ''}</div>`).join('') || '<p class="note">Предметів немає.</p>'}`;
  }
  const addBtn = view === 'stats' || view === 'skills' ? '' : `<button data-rk="new" class="rk-add">➕ ${{ states: 'Новий стан', items: 'Новий предмет' }[view]}</button>`;
  return `<div class="sp-head"><b>🔄 ${esc(t.name)}</b><button class="rk-close" title="Закрити (Esc)">✖</button></div>
    <div class="rk-bar">${revBadge(t)}<small>КЗ ${revAC(t)} · +${m.regen}/раунд${itemDrain(t) ? `, предмети ${itemDrain(t) > 0 ? '−' : '+'}${Math.abs(itemDrain(t))}` : ''}</small></div>
    <div class="rk-tabs">${tabs.map(([k, l]) => `<button data-rk="tab" data-v="${k}" class="${view === k ? 'on' : ''}">${l}</button>`).join('')}</div>
    <div class="rk-body">${body}</div>
    ${owner && (edit || addBtn) ? `<div class="rk-form">${edit ? formHtml(t, view, edit) : addBtn}</div>` : ''}
    <div class="rk-tip hidden"></div>`;
}

const UNITS = ['разів успішного застосування', 'годин тренувань', 'годин медитацій', 'днів', 'разів побачити це в бою', 'перемог над ворогом'];
function formHtml(t, view, edit) {
  const rv = rvOf(t);
  const f = (k, label, v, type = 'number', extra = '') => `<label>${label}<input data-f="${k}" type="${type}" value="${esc(v ?? '')}" ${extra}></label>`;
  const area = (k, label, v) => `<label class="wide">${label}<textarea data-f="${k}" rows="2">${esc(v ?? '')}</textarea></label>`;
  let x, html;
  if (view === 'skills') {
    const parent = edit.parent && rv.skills.find((s) => s.id === edit.parent);
    x = edit.id ? (parent ? parent.ups.find((u) => u.id === edit.id) : rv.skills.find((s) => s.id === edit.id)) : null;
    x ||= { name: '', desc: '', cat: edit.cat || 'mv', cost: 4, type: 'od', mana: 0 };
    const cat = parent ? parent.cat : x.cat || 'mv';
    const tpl = !parent && !x.id ? `<label class="wide">📚 Шаблон<select data-f="tpl"><option value="">— свій —</option>${Object.entries(CATS).map(([k, v]) => `<optgroup label="${v}">${SKILL_TPL.map((p, i) => (p.cat === k ? `<option value="${i}">${esc(p.name)}</option>` : '')).join('')}</optgroup>`).join('')}</select></label>` : '';
    html = `<div class="rk-fh">${parent ? `Покращена версія «${esc(parent.name)}»` : x.id ? 'Змінити' : `Нове: ${CATS[cat]}`}</div>
      ${tpl}${f('name', 'Назва', x.name, 'text', 'maxlength="60"')}
      ${parent ? '' : `<label>Розділ<select data-f="cat">${Object.entries(CATS).map(([k, v]) => `<option value="${k}" ${cat === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>`}
      <div class="rk-fight wide ${inFight(cat) ? '' : 'hidden'}">
        ${f('cost', 'Ціна', x.cost, 'number', 'min="0" max="99"')}
        <label>Чим платити<select data-f="type"><option value="od">ОД (свій хід)</option><option value="or" ${x.type === 'or' ? 'selected' : ''}>ОР (реакція)</option></select></label>
        ${f('mana', 'Мана', x.mana || '', 'number', 'min="0" placeholder="0"')}
      </div>
      ${f('roll', '🎲 Кидок (1к20+СТА, 2к6+СПР…)', x.roll || '', 'text', 'maxlength="40" placeholder="без кидка"')}
      ${area('desc', 'Опис / ефект', x.desc)}
      ${!parent && x.id && (x.ups || []).length ? `<div class="wide rk-vlist"><small>Покращені версії:</small>${x.ups.map((u, i) => `<span>${ROMAN[i + 1]} ${esc(u.name)}${u.learned ? '' : ' ⏳'}<button data-rk="vedit" data-up="${u.id}" title="Змінити">✏️</button><button data-rk="vdel" data-up="${u.id}" title="Видалити">✖</button></span>`).join('')}</div>` : ''}
      <label class="check wide"><input type="checkbox" data-f="hasProg" ${x.prog ? 'checked' : ''}> Ще вивчається</label>
      ${f('pcur', 'Зроблено', x.prog?.cur ?? 0, 'number', 'min="0"')}${f('ptarget', 'Треба', x.prog?.target ?? 10, 'number', 'min="1"')}
      <label class="wide">Умова (що рахуємо)<input data-f="punit" type="text" maxlength="80" list="rk-units" value="${esc(x.prog?.unit || UNITS[0])}"></label>
      <datalist id="rk-units">${UNITS.map((u) => `<option value="${u}">`).join('')}</datalist>`;
  } else if (view === 'states') {
    x = (edit.id && rv.states.find((s) => s.id === edit.id)) || { name: '', desc: '', rounds: 3 };
    html = `<div class="rk-fh">${x.id ? 'Змінити стан' : 'Новий стан'}</div>
      ${f('name', 'Назва', x.name, 'text', 'maxlength="60"')}${f('rounds', 'Раундів (порожньо — безстроково)', x.rounds ?? '', 'number', 'min="1"')}
      ${f('od', 'ОД щоходу ±', x.od || 0)}${f('or', 'ОР щоходу ±', x.or || 0)}${f('hp', 'Хіти щоходу ±', x.hp || 0)}${f('mana', 'Мана щоходу ±', x.mana || 0)}
      ${f('thp', 'Тимчасові хіти (одразу)', x.thp || 0, 'number', 'min="0"')}
      ${area('desc', 'Опис', x.desc)}`;
  } else {
    x = (edit.id && rv.items.find((i) => i.id === edit.id)) || { name: '', desc: '', cls: 'misc', qty: 1 };
    html = `<div class="rk-fh">${x.id ? 'Змінити предмет' : 'Новий предмет'}</div>
      ${x.id ? '' : `<label class="wide">📚 Шаблон<select data-f="tpl"><option value="">— свій —</option>${ITEM_TPL.map((p, i) => `<option value="${i}">${(ITEM_CLS[p.cls] || '📦').split(' ')[0]} ${esc(p.name)}</option>`).join('')}</select></label>`}
      ${f('name', 'Назва', x.name, 'text', 'maxlength="60"')}
      <label>Клас<select data-f="cls">${Object.entries(ITEM_CLS).map(([k, v]) => `<option value="${k}" ${x.cls === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
      ${f('kg', 'Вага однієї, кг', x.kg || 0, 'number', 'min="0" step="0.1"')}${f('qty', 'Кількість', x.qty || 1, 'number', 'min="1"')}
      ${f('spoil', 'Зіпсується через, днів (їжа)', x.spoil ?? '', 'number', 'min="0" step="0.5" placeholder="не псується"')}
      ${f('b_ac', 'КЗ ± (броня, щит)', x.b_ac || 0)}
      ${f('drain', 'Мана за раунд, коли активний (− дає)', x.drain || 0, 'number', 'step="0.5"')}${f('restore', 'Відновлює мани (зілля)', x.restore || 0, 'number', 'min="0"')}${f('heal', 'Лікує хіти (напр. 2к4+2)', x.heal || '', 'text', 'maxlength="24" placeholder="—"')}
      ${f('max', 'Зарядів (0 — без)', x.max || 0, 'number', 'min="0"')}
      ${f('state', 'Дає стан при використанні', x.state || '', 'text', 'maxlength="60" list="rk-states" placeholder="—"')}${f('cure', 'Знімає стани (через кому)', x.cure || '', 'text', 'maxlength="120" placeholder="—"')}
      <datalist id="rk-states">${STATE_PRESETS.map((p) => `<option value="${esc(p.name)}">`).join('')}</datalist>
      ${f('b_od', 'ОД ±', x.b_od || 0)}${f('b_or', 'ОР ±', x.b_or || 0)}${f('b_mana', 'Макс. мана ±', x.b_mana || 0)}${f('b_regen', 'Відновлення ±', x.b_regen || 0)}
      ${area('desc', 'Опис', x.desc)}`;
  }
  return `<div class="rk-grid">${html}</div><div class="rk-fbtn"><button class="primary" data-rk="save">💾 Зберегти</button><button data-rk="cancel">Скасувати</button></div>`;
}

// Зібрати дані з форми й записати в книгу
export function rvSaveForm(t, view, edit, root) {
  const rv = rvOf(t);
  const v = (k) => root.querySelector(`[data-f="${k}"]`);
  const val = (k) => v(k)?.value ?? '';
  const numv = (k) => n(val(k));
  const name = val('name').trim();
  if (!name) return 'Вкажи назву';
  if (view === 'skills') {
    const parent = edit.parent && rv.skills.find((s) => s.id === edit.parent);
    const prog = v('hasProg')?.checked ? { cur: Math.max(0, numv('pcur')), target: Math.max(1, numv('ptarget')), unit: val('punit').trim().slice(0, 80) || UNITS[0] } : null;
    const data = { name, desc: val('desc').trim(), roll: val('roll').trim().replace(/[<>]/g, '').slice(0, 40), cost: Math.max(0, numv('cost')), type: val('type') === 'or' ? 'or' : 'od', mana: Math.max(0, numv('mana')), prog, learned: !prog || (prog.cur >= prog.target) };
    if (parent) {
      parent.ups ||= [];
      const old = edit.id && parent.ups.find((u) => u.id === edit.id);
      if (old) Object.assign(old, data); else parent.ups.push({ id: rid(), ...data });
    } else {
      const old = edit.id && rv.skills.find((s) => s.id === edit.id);
      const cat = CATS[val('cat')] ? val('cat') : 'mv';
      if (old) Object.assign(old, data, { cat }); else rv.skills.push({ id: rid(), used: 0, ups: [], upId: null, cat, ...data });
    }
  } else if (view === 'states') {
    const rounds = val('rounds') === '' ? null : Math.max(1, numv('rounds'));
    const data = { name, desc: val('desc').trim(), rounds, od: numv('od'), or: numv('or'), hp: numv('hp'), mana: numv('mana'), thp: Math.max(0, numv('thp')) };
    const old = edit.id && rv.states.find((s) => s.id === edit.id);
    if (old) Object.assign(old, data); else { rv.states.push({ id: rid(), active: true, ...data }); grantTemp(t, data.thp); }
  } else {
    const max = Math.max(0, numv('max'));
    const cls = ITEM_CLS[val('cls')] ? val('cls') : 'misc';
    const spoil = val('spoil') === '' ? null : Math.max(0, numv('spoil'));
    const data = {
      name, desc: val('desc').trim(), cls, kg: Math.max(0, numv('kg')), qty: Math.max(1, numv('qty') || 1), spoil, drain: r1(numv('drain')), restore: Math.max(0, numv('restore')), heal: val('heal').trim().replace(/[<>]/g, '').slice(0, 24), max: max || null,
      state: val('state').trim().replace(/[<>]/g, '').slice(0, 60), cure: val('cure').trim().replace(/[<>]/g, '').slice(0, 120),
      b_od: numv('b_od'), b_or: numv('b_or'), b_mana: numv('b_mana'), b_regen: numv('b_regen'), b_ac: numv('b_ac'),
    };
    const old = edit.id && rv.items.find((i) => i.id === edit.id);
    if (old) Object.assign(old, data, { charges: max ? Math.min(old.charges ?? max, max) : null, spoiled: spoil == null ? false : old.spoiled && spoil <= 0 });
    else rv.items.push({ id: rid(), active: false, charges: max || null, spoiled: false, ...data });
  }
  return '';
}
