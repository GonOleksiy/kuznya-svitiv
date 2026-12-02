// 🔄 «Реверс» — альтернативні правила бою (система друга автора): замість основної/додаткової дії —
// очки дії (ОД), замість реакції — очки реакції (ОР), замість комірок заклинань — мана, що відновлюється щораунду.
//   ОД   = 12 + 2×СПР + ІНТ            (8 ОД ≈ основна дія, 4 ОД ≈ додаткова)
//   ОР   = 2 + ⌈(СПР + 2×ІНТ) / 3⌉      (кожна дія в чужий хід — 1 ОР)
//   Мана = 120 + 10×ІНТ, відновлення 6 + ІНТ за раунд
// СПР та ІНТ — модифікатори характеристик. Спорядження й ефекти дають бонуси (t.rb), а штрафи на наступний хід
// ворога — t.odPen / t.orPen. Ціна заклинань SRD у мані — наше припущення: 5 + 10 × рівень.
//
// Книга персонажа t.rv (як у таблиці кампанії друга, але з автоматикою):
//   skills — уміння, прийоми, заклинання й пасивки зі своєю ціною (ОД або ОР + мана). Повтор у той самий хід
//            дорожчий на +1 (скидається на початку ходу). Прогрес вивчення (раз / годин), покращення.
//   states — тимчасові стани на N раундів: щоходу змінюють ОД/ОР, хіти й ману, самі минають.
//   items  — предмети: активні тратять (або дають) ману щораунду й додають бонуси, заряди, відновлення мани.

export const RULES = { srd: 'Класика 5e', reverse: 'Реверс: ОД · ОР · мана' };
export const COST = { action: 8, bonus: 4, reaction: 1 };
export const MANA = { base: 5, perLevel: 10 };
export const CATS = { ab: 'Уміння', mv: 'Прийоми', sp: 'Заклинання', ps: 'Пасивні' };

const n = (v) => (Number.isFinite(+v) ? +v : 0);
const r1 = (v) => Math.round(v * 10) / 10;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const rid = () => Math.random().toString(36).slice(2, 9);

// Книга персонажа (створюється за потреби)
export function rvOf(t) {
  t.rv ||= {};
  t.rv.skills ||= [];
  t.rv.states ||= [];
  t.rv.items ||= [];
  return t.rv;
}
const activeItems = (t) => (t.rv?.items || []).filter((i) => i.active);

// Найбільші значення для фігурки (з бонусами спорядження й активних предметів)
export function revMax(t) {
  const dex = n(t.dexMod), int = n(t.intMod), b = { ...(t.rb || {}) };
  for (const it of activeItems(t)) for (const k of ['od', 'or', 'mana', 'regen']) b[k] = n(b[k]) + n(it[`b_${k}`]);
  return {
    od: Math.max(0, 12 + 2 * dex + int + n(b.od)),
    or: Math.max(0, 2 + Math.ceil((dex + 2 * int) / 3) + n(b.or)),
    mana: Math.max(0, 120 + 10 * int + n(b.mana)),
    regen: Math.max(0, 6 + int + n(b.regen)),
  };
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

// Початок ходу: ОД і ОР відновлюються (± штрафи й стани), ціни прийомів скидаються, стани тікають.
// Повертає рядки для журналу.
export function revStartTurn(t) {
  const m = revMax(t), out = [];
  let od = m.od - n(t.odPen), or = m.or - n(t.orPen), hp = 0, mana = 0;
  delete t.odPen;
  delete t.orPen;
  const rv = t.rv;
  if (rv) {
    for (const s of rv.skills) { s.used = 0; for (const u of s.ups || []) u.used = 0; }
    for (const st of rv.states) {
      if (!st.active) continue;
      od += n(st.od); or += n(st.or); hp += n(st.hp); mana += n(st.mana);
      const fx = [st.od && `${st.od > 0 ? '+' : ''}${st.od} ОД`, st.or && `${st.or > 0 ? '+' : ''}${st.or} ОР`, st.hp && `${st.hp > 0 ? '+' : ''}${st.hp} HP`, st.mana && `${st.mana > 0 ? '+' : ''}${st.mana} мани`].filter(Boolean);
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
  for (const s of t.rv?.skills || []) { s.used = 0; for (const u of s.ups || []) u.used = 0; }
}
// Ціна заклинання SRD: мана за рівень, ОД за час творіння, ОР — для реакцій
export function spellCost(sp, slot) {
  const lv = Math.max(sp.level, slot || sp.level);
  const react = /реакц/i.test(sp.time || ''), bonus = /бонус/i.test(sp.time || '');
  return { mana: lv ? MANA.base + MANA.perLevel * lv : 0, od: react ? 0 : bonus ? COST.bonus : COST.action, or: react ? COST.reaction : 0, level: lv };
}

/* ---------- Уміння й прийоми ---------- */
export const activeUp = (s) => (s.ups || []).find((u) => u.id === s.upId && u.learned) || null;
// Поточна ціна (з подорожчанням за повтори в цей хід)
export function skillCost(s) {
  const u = activeUp(s), src = u || s;
  const extra = n(src.used);
  const base = n(src.cost);
  return { type: src.type === 'or' ? 'or' : 'od', pts: s.cat === 'ps' ? 0 : base + extra, mana: n(src.mana), name: src.name, desc: src.desc, extra };
}
const isUses = (p) => p && /раз|исп|вжив|застос|use/i.test(p.unit || '');
// Застосувати: перевірка, списання, подорожчання, прогрес вивчення за успішні застосування
export function useSkill(t, s) {
  revEnsure(t);
  if (s.cat === 'ps') return { ok: false, msg: 'Пасивне вміння діє завжди' };
  if (s.prog && !s.learned && !isUses(s.prog)) return { ok: false, msg: `«${s.name}» ще вивчається (${s.prog.cur}/${s.prog.target} ${s.prog.unit})` };
  const c = skillCost(s);
  const have = c.type === 'or' ? t.or : t.od;
  if (have < c.pts) return { ok: false, msg: `Не вистачає ${c.type === 'or' ? 'ОР' : 'ОД'} для «${c.name}»: треба ${c.pts}, є ${have}` };
  if (t.mana < c.mana) return { ok: false, msg: `Не вистачає мани для «${c.name}»: треба ${c.mana}, є ${t.mana}` };
  if (c.type === 'or') t.or -= c.pts; else t.od -= c.pts;
  t.mana = r1(t.mana - c.mana);
  const u = activeUp(s);
  (u || s).used = n((u || s).used) + 1;
  let learned = '';
  // Прогрес «за застосування»: кожне успішне вживання наближає до вивчення
  // Вивчене вміння тренує перше невивчене покращення «за застосування»
  const x = (s.prog && !s.learned) ? s : (u && u.prog && !u.learned) ? u : (s.ups || []).find((v) => v.prog && !v.learned && isUses(v.prog));
  if (x?.prog && !x.learned && isUses(x.prog)) {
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
  { name: 'Благословення', desc: 'Світло береже від зла.', rounds: null },
];

/* ---------- Перевірка даних від гравця (мережа) ---------- */
const str = (v, m) => String(v ?? '').replace(/[<>]/g, '').slice(0, m);
const num = (v, lo, hi) => Math.max(lo, Math.min(hi, n(v)));
const prog = (p) => (p && typeof p === 'object' ? { cur: num(p.cur, 0, 100000), target: num(p.target, 1, 100000), unit: str(p.unit, 30) || 'раз' } : null);
const skillClean = (s, up = false) => ({
  id: str(s.id, 12) || rid(), name: str(s.name, 60) || 'Уміння', desc: str(s.desc, 400),
  ...(up ? {} : { cat: CATS[s.cat] ? s.cat : 'ab' }),
  cost: num(s.cost, 0, 99), type: s.type === 'or' ? 'or' : 'od', mana: num(s.mana, 0, 9999), used: num(s.used, 0, 99),
  prog: prog(s.prog), learned: s.prog ? !!s.learned : true,
  ...(up ? {} : { ups: (Array.isArray(s.ups) ? s.ups : []).slice(0, 8).map((u) => skillClean(u, true)), upId: str(s.upId, 12) || null }),
});
export function sanitizeRv(v) {
  if (!v || typeof v !== 'object') return { skills: [], states: [], items: [] };
  return {
    skills: (Array.isArray(v.skills) ? v.skills : []).slice(0, 60).map((s) => skillClean(s)),
    states: (Array.isArray(v.states) ? v.states : []).slice(0, 30).map((s) => ({
      id: str(s.id, 12) || rid(), name: str(s.name, 60) || 'Стан', desc: str(s.desc, 300), active: !!s.active,
      rounds: s.rounds == null ? null : num(s.rounds, 0, 999), od: num(s.od, -50, 50), or: num(s.or, -20, 20), hp: num(s.hp, -500, 500), mana: num(s.mana, -500, 500),
    })),
    items: (Array.isArray(v.items) ? v.items : []).slice(0, 60).map((i) => ({
      id: str(i.id, 12) || rid(), name: str(i.name, 60) || 'Предмет', desc: str(i.desc, 300), active: !!i.active,
      drain: r1(num(i.drain, -100, 100)), restore: num(i.restore, 0, 9999), charges: i.max ? num(i.charges, 0, 999) : null, max: i.max ? num(i.max, 1, 999) : null,
      b_od: num(i.b_od, -20, 20), b_or: num(i.b_or, -10, 10), b_mana: num(i.b_mana, -500, 500), b_regen: num(i.b_regen, -50, 50),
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
    + `${st.map((s) => `<span class="rv-st ${n(s.od) + n(s.hp) + n(s.or) + n(s.mana) < 0 ? 'bad' : 'good'}" title="${esc(s.desc)}">${esc(s.name)}${s.rounds != null ? ` ${s.rounds}` : ''}</span>`).join('')}</span>`;
}

const pm = (v) => (n(v) > 0 ? `+${n(v)}` : `${n(v)}`);
const progBar = (p, owner, uid) => (p ? `<div class="rk-prog"><span><i style="width:${Math.round((n(p.cur) / Math.max(1, n(p.target))) * 100)}%"></i></span><small>${n(p.cur)}/${n(p.target)} ${esc(p.unit)}</small>
  ${owner ? `<button data-rk="prog" data-u="${uid}" data-d="-1" title="−1">−</button><button data-rk="prog" data-u="${uid}" data-d="1" title="+1">+</button><button data-rk="prog" data-u="${uid}" data-d="10" title="+10">+10</button><button data-rk="learn" data-u="${uid}" title="Позначити вивченим">✔</button>` : ''}</div>` : '');

// Вміст панелі «Книга» для фігурки. view: 'skills' | 'states' | 'items'; edit: {kind, id, parent} — відкрита форма
export function rvPanelHtml(t, view, edit, owner) {
  const rv = rvOf(t), m = revEnsure(t);
  const tabs = [['skills', '📖 Уміння'], ['states', '⏳ Стани'], ['items', '🎒 Предмети']];
  let body = '';
  if (view === 'skills') {
    body = Object.entries(CATS).map(([cat, title]) => {
      const list = rv.skills.filter((s) => s.cat === cat);
      if (!list.length && !owner) return '';
      return `<div class="rk-cat"><div class="rk-cat-h">${title}</div>${list.map((s) => {
        const c = skillCost(s), u = activeUp(s);
        const blocked = s.prog && !s.learned && !isUses(s.prog);
        return `<div class="rk-card ${blocked ? 'locked' : ''}" data-id="${s.id}">
          <div class="rk-top"><b>${esc(c.name)}</b>${u ? ' <small class="rk-up">покращене</small>' : ''}
            ${cat !== 'ps' ? `<span class="rk-cost ${c.type}">${c.pts} ${c.type === 'or' ? 'ОР' : 'ОД'}${c.extra ? ` <small>(+${c.extra})</small>` : ''}</span>${c.mana ? `<span class="rk-cost mana">${c.mana} мани</span>` : ''}` : ''}
            ${owner ? `<span class="rk-tools">${cat !== 'ps' ? `<button class="primary rk-use" data-rk="use" title="Застосувати">▶</button>` : ''}<button data-rk="edit" title="Змінити">✏️</button><button data-rk="up" title="Додати покращення">⬆</button><button data-rk="del" title="Видалити">✖</button></span>` : ''}</div>
          ${c.desc ? `<div class="rk-desc">${esc(c.desc)}</div>` : ''}
          ${progBar(s.prog && !s.learned ? s.prog : null, owner, s.id)}
          ${(s.ups || []).length ? `<div class="rk-ups">${s.ups.map((x) => `<div class="rk-upc ${x.learned ? 'ok' : ''} ${s.upId === x.id ? 'on' : ''}" data-up="${x.id}">
            <div class="rk-top"><span>${x.learned ? '✔' : '⏳'} ${esc(x.name)}</span><span class="rk-cost ${x.type}">${x.cost} ${x.type === 'or' ? 'ОР' : 'ОД'}</span>${x.mana ? `<span class="rk-cost mana">${x.mana}</span>` : ''}
              ${owner ? `<span class="rk-tools">${x.learned ? `<button data-rk="upact" title="${s.upId === x.id ? 'Повернути основне' : 'Зробити активним (замінює основне)'}">${s.upId === x.id ? '↩' : '⭐'}</button>` : ''}<button data-rk="upedit" title="Змінити">✏️</button><button data-rk="updel" title="Видалити">✖</button></span>` : ''}</div>
            ${x.desc ? `<div class="rk-desc">${esc(x.desc)}</div>` : ''}${progBar(x.prog && !x.learned ? x.prog : null, owner, x.id)}</div>`).join('')}</div>` : ''}
        </div>`;
      }).join('') || '<p class="note">Порожньо</p>'}</div>`;
    }).join('') || '<p class="note">У персонажа ще немає вмінь.</p>';
  } else if (view === 'states') {
    body = `${rv.states.map((s) => `<div class="rk-card ${s.active ? '' : 'off'}" data-id="${s.id}"><div class="rk-top"><b>${esc(s.name)}</b>
        <span class="rk-cost">${s.rounds == null ? '∞' : `${s.rounds} р.`}</span>${['od', 'or', 'hp', 'mana'].filter((k) => n(s[k])).map((k) => `<span class="rk-cost ${n(s[k]) < 0 ? 'neg' : 'pos'}">${pm(s[k])} ${{ od: 'ОД', or: 'ОР', hp: 'HP', mana: 'мани' }[k]}</span>`).join('')}
        ${owner ? `<span class="rk-tools"><button data-rk="stog" title="${s.active ? 'Вимкнути' : 'Увімкнути знову'}">${s.active ? '⏸' : '▶'}</button><button data-rk="edit" title="Змінити">✏️</button><button data-rk="del" title="Видалити">✖</button></span>` : ''}</div>
        ${s.desc ? `<div class="rk-desc">${esc(s.desc)}</div>` : ''}</div>`).join('') || '<p class="note">Станів немає.</p>'}
      ${owner ? `<div class="rk-presets"><small>Швидко додати:</small>${STATE_PRESETS.map((p, i) => `<button data-rk="preset" data-i="${i}" title="${esc(p.desc)}">${esc(p.name)}</button>`).join('')}</div>` : ''}
      <p class="note">Стан діє на початку ходу персонажа: змінює ОД, ОР, хіти й ману, потім лічильник раундів зменшується.</p>`;
  } else {
    const drain = itemDrain(t);
    body = `${drain ? `<div class="rk-drain">Активні предмети: ${drain > 0 ? `−${drain}` : `+${-drain}`} мани за раунд</div>` : ''}
      ${rv.items.map((i) => `<div class="rk-card ${i.active ? 'act' : ''}" data-id="${i.id}"><div class="rk-top"><b>${esc(i.name)}</b>
        ${i.drain ? `<span class="rk-cost mana">${i.drain > 0 ? `−${i.drain}` : `+${-i.drain}`}/р.</span>` : ''}${i.restore ? `<span class="rk-cost pos">+${i.restore} мани</span>` : ''}
        ${i.max ? `<span class="rk-cost">${i.charges}/${i.max} зар.</span>` : ''}${['od', 'or', 'mana', 'regen'].filter((k) => n(i[`b_${k}`])).map((k) => `<span class="rk-cost pos">${pm(i[`b_${k}`])} ${{ od: 'ОД', or: 'ОР', mana: 'мана', regen: 'відн.' }[k]}</span>`).join('')}
        ${owner ? `<span class="rk-tools">${i.drain || ['od', 'or', 'mana', 'regen'].some((k) => n(i[`b_${k}`])) ? `<button data-rk="itog" title="${i.active ? 'Вимкнути / зняти' : 'Активувати / надіти'}">${i.active ? '⏸' : '⚡'}</button>` : ''}${i.restore || i.max ? `<button class="primary" data-rk="iuse" title="Використати (заряд / випити)">▶</button>` : ''}<button data-rk="edit" title="Змінити">✏️</button><button data-rk="del" title="Видалити">✖</button></span>` : ''}</div>
        ${i.desc ? `<div class="rk-desc">${esc(i.desc)}</div>` : ''}</div>`).join('') || '<p class="note">Предметів немає.</p>'}`;
  }
  return `<div class="sp-head"><b>🔄 ${esc(t.name)}</b><button class="rk-close" title="Закрити (Esc)">✖</button></div>
    <div class="rk-bar">${revBadge(t)}<small>+${m.regen}/раунд${itemDrain(t) ? `, предмети ${itemDrain(t) > 0 ? '−' : '+'}${Math.abs(itemDrain(t))}` : ''}</small></div>
    <div class="rk-tabs">${tabs.map(([k, l]) => `<button data-rk="tab" data-v="${k}" class="${view === k ? 'on' : ''}">${l}</button>`).join('')}</div>
    <div class="rk-body">${body}</div>
    ${owner ? `<div class="rk-form">${edit ? formHtml(t, view, edit) : `<button data-rk="new" class="rk-add">➕ ${{ skills: 'Нове вміння', states: 'Новий стан', items: 'Новий предмет' }[view]}</button>`}</div>` : ''}`;
}

function formHtml(t, view, edit) {
  const rv = rvOf(t);
  const f = (k, label, v, type = 'number', extra = '') => `<label>${label}<input data-f="${k}" type="${type}" value="${esc(v ?? '')}" ${extra}></label>`;
  const area = (k, label, v) => `<label class="wide">${label}<textarea data-f="${k}" rows="2">${esc(v ?? '')}</textarea></label>`;
  let x, html;
  if (view === 'skills') {
    const parent = edit.parent && rv.skills.find((s) => s.id === edit.parent);
    x = edit.id ? (parent ? parent.ups.find((u) => u.id === edit.id) : rv.skills.find((s) => s.id === edit.id)) : null;
    x ||= { name: '', desc: '', cat: 'ab', cost: 2, type: 'od', mana: 0 };
    html = `<div class="rk-fh">${parent ? `Покращення для «${esc(parent.name)}»` : x.id ? 'Змінити вміння' : 'Нове вміння'}</div>
      ${f('name', 'Назва', x.name, 'text', 'maxlength="60"')}
      ${parent ? '' : `<label>Розділ<select data-f="cat">${Object.entries(CATS).map(([k, v]) => `<option value="${k}" ${x.cat === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>`}
      ${f('cost', 'Ціна', x.cost, 'number', 'min="0" max="99"')}
      <label>Чим платити<select data-f="type"><option value="od">ОД (свій хід)</option><option value="or" ${x.type === 'or' ? 'selected' : ''}>ОР (реакція)</option></select></label>
      ${f('mana', 'Мана', x.mana, 'number', 'min="0"')}
      ${area('desc', 'Опис / ефект', x.desc)}
      <label class="check wide"><input type="checkbox" data-f="hasProg" ${x.prog ? 'checked' : ''}> Ще вивчається (прогрес)</label>
      ${f('pcur', 'Прогрес', x.prog?.cur ?? 0, 'number', 'min="0"')}${f('ptarget', 'Мета', x.prog?.target ?? 10, 'number', 'min="1"')}
      <label>Одиниця<select data-f="punit">${['раз успішного застосування', 'годин тренувань', 'годин медитацій', 'днів'].map((u) => `<option value="${u}" ${x.prog?.unit === u ? 'selected' : ''}>${u}</option>`).join('')}</select></label>`;
  } else if (view === 'states') {
    x = (edit.id && rv.states.find((s) => s.id === edit.id)) || { name: '', desc: '', rounds: 3 };
    html = `<div class="rk-fh">${x.id ? 'Змінити стан' : 'Новий стан'}</div>
      ${f('name', 'Назва', x.name, 'text', 'maxlength="60"')}${f('rounds', 'Раундів (порожньо — безстроково)', x.rounds ?? '', 'number', 'min="1"')}
      ${f('od', 'ОД щоходу ±', x.od || 0)}${f('or', 'ОР щоходу ±', x.or || 0)}${f('hp', 'Хіти щоходу ±', x.hp || 0)}${f('mana', 'Мана щоходу ±', x.mana || 0)}
      ${area('desc', 'Опис', x.desc)}`;
  } else {
    x = (edit.id && rv.items.find((i) => i.id === edit.id)) || { name: '', desc: '' };
    html = `<div class="rk-fh">${x.id ? 'Змінити предмет' : 'Новий предмет'}</div>
      ${f('name', 'Назва', x.name, 'text', 'maxlength="60"')}
      ${f('drain', 'Мана за раунд, коли активний (− дає)', x.drain || 0, 'number', 'step="0.5"')}${f('restore', 'Відновлює мани (зілля)', x.restore || 0, 'number', 'min="0"')}
      ${f('max', 'Зарядів (0 — без)', x.max || 0, 'number', 'min="0"')}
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
    const prog = v('hasProg')?.checked ? { cur: Math.max(0, numv('pcur')), target: Math.max(1, numv('ptarget')), unit: val('punit') } : null;
    const data = { name, desc: val('desc').trim(), cost: Math.max(0, numv('cost')), type: val('type') === 'or' ? 'or' : 'od', mana: Math.max(0, numv('mana')), prog, learned: !prog || (prog.cur >= prog.target) };
    if (parent) {
      parent.ups ||= [];
      const old = edit.id && parent.ups.find((u) => u.id === edit.id);
      if (old) Object.assign(old, data); else parent.ups.push({ id: rid(), used: 0, ...data });
    } else {
      const old = edit.id && rv.skills.find((s) => s.id === edit.id);
      if (old) Object.assign(old, data, { cat: val('cat') }); else rv.skills.push({ id: rid(), used: 0, ups: [], upId: null, cat: val('cat') || 'ab', ...data });
    }
  } else if (view === 'states') {
    const rounds = val('rounds') === '' ? null : Math.max(1, numv('rounds'));
    const data = { name, desc: val('desc').trim(), rounds, od: numv('od'), or: numv('or'), hp: numv('hp'), mana: numv('mana') };
    const old = edit.id && rv.states.find((s) => s.id === edit.id);
    if (old) Object.assign(old, data); else rv.states.push({ id: rid(), active: true, ...data });
  } else {
    const max = Math.max(0, numv('max'));
    const data = { name, desc: val('desc').trim(), drain: r1(numv('drain')), restore: Math.max(0, numv('restore')), max: max || null, b_od: numv('b_od'), b_or: numv('b_or'), b_mana: numv('b_mana'), b_regen: numv('b_regen') };
    const old = edit.id && rv.items.find((i) => i.id === edit.id);
    if (old) Object.assign(old, data, { charges: max ? Math.min(old.charges ?? max, max) : null });
    else rv.items.push({ id: rid(), active: false, charges: max || null, ...data });
  }
  return '';
}
