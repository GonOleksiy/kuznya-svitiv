// 🔄 Окремий конструктор героя для правил «Реверс»: без класів, рівнів і SRD-навичок —
// анкета (хто він, магія, минуле, мотивація, бій і страхи), чотири характеристики Реверсу,
// стартові прийоми й уміння (з прогресом тренувань) і окремий блок питань кампанії.
import { revMax, STATS, STAT_SHORT, CATS, smod } from './reverse.js';
import { printSheetEl } from './charbuild.js';
import { tr, lang } from './i18n.js';
import { SPECIES } from './srd.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Math.random().toString(36).slice(2, 10);
const sgn = (v) => (v >= 0 ? `+${v}` : `${v}`);
const br = (t) => esc(t).replace(/\n/g, '<br>');

export const ELEMENTS = {
  water: ['💧', 'Вода', 'Контролює потоки мани та впливає на її рух.'],
  earth: ['🪨', 'Земля', 'Перебудовує навколишній світ, змінює його структуру та форму.'],
  air: ['🌪️', 'Повітря', 'Прискорює рух усього живого, впливає на швидкість і динаміку.'],
  fire: ['🔥', 'Вогонь', 'Стихія, здатна спалити навіть саму темряву.'],
};
const STYLES = { melee: '⚔️ Ближній бій', ranged: '🏹 Дистанційні атаки', magic: '✨ Магія', support: '🛡️ Підтримка союзників', control: '🧠 Тактичний контроль противника' };
const DANGER = { fight: 'Бореться', flee: 'Тікає', freeze: 'Завмирає', other: 'Шукає інше рішення' };
const UNITS = ['годин тренувань', 'разів успішного застосування', 'годин медитацій', 'днів', 'разів побачити це в бою', 'перемог над ворогом'];

// Питання анкети: [ключ, питання, крок, підказка, рядків]
const Q = [
  ['name', 'Як звати вашого персонажа?', 'base', 'Напр. Себастьян', 0],
  ['race', 'Якої він раси?', 'base', 'Напр. людина, ельф, кіцуне…', 0],
  ['age', 'Скільки йому років?', 'base', 'Напр. 27', 0],
  ['desc', 'Як він виглядає? Чи має якісь особливі зовнішні ознаки?', 'base', 'Зріст, статура, обличчя, шрами, одяг…', 4],
  ['character', 'Які особливості його характеру?', 'base', 'Спокійний, недовірливий, жартує в небезпеці…', 3],
  ['abilities', 'Які особливі здібності має ваш персонаж?', 'magic', '', 3],
  ['weak', 'Чи має він якісь слабкості або обмеження?', 'magic', '', 3],
  ['lifeSkills', 'Які навички він здобув протягом свого життя?', 'magic', 'Ремесла, мови, вміння виживати…', 3],
  ['born', 'Де він народився та виріс?', 'past', '', 2],
  ['lived', 'Де проживав більшу частину свого життя?', 'past', '', 2],
  ['events', 'Через які важливі події або випробування йому довелося пройти?', 'past', '', 4],
  ['before', 'Чим займався до того, як вирішив стати дослідником?', 'past', '', 2],
  ['goal', 'Яка його головна мета?', 'motive', '', 2],
  ['sacrifice', 'Чим він готовий пожертвувати заради досягнення своєї мети?', 'motive', '', 2],
  ['weapons', 'Які види зброї або бойові техніки він використовує?', 'fight', '', 2],
  ['fear', 'Чого він боїться найбільше?', 'fight', '', 2],
];
// Готові набори питань кампанії (у кожної кампанії свої — майстер може дати власні)
const CAMP_SETS = {
  hunger: ['🌑 Голод і стіни', ['Чи втрачав він когось через Голод або ВОКС-психоз?', 'Чому він хоче покинути захищену територію?', 'Що він сподівається знайти за стінами?', 'Чи має він особисту причину шукати джерело Голоду?']],
  bonds: ['🤝 Зв\'язки з групою', ['Звідки він знає когось із інших героїв?', 'Кому з групи він довіряє найбільше — і чому?', 'Яку таємницю він приховує від інших?']],
  world: ['🗺️ Світ кампанії', ['Яку фракцію чи організацію він підтримує або ненавидить?', 'Яка чутка про цей світ його найбільше тривожить?', 'Кого він вважає своїм ворогом?']],
};
const STEPS = [
  ['base', '👤 Основне'], ['magic', '✨ Магія й здібності'], ['stats', '💪 Характеристики'], ['train', '🏋️ Прийоми й тренування'],
  ['past', '📜 Минуле'], ['motive', '🎯 Мотивація'], ['fight', '⚔️ Бій і страхи'], ['camp', '❓ Питання кампанії'], ['notes', '📝 Нотатки'],
];

export function newRevSheet() {
  return {
    ...Object.fromEntries(Q.map(([k]) => [k, ''])),
    id: uid(), mode: 'reverse', color: '#8e4fd6', portrait: null, notes: '',
    magic: { el: [], own: false, ownName: '', ownDesc: '', approved: false },
    style: [], danger: '', dangerNote: '',
    stats: { body: 10, dex: 10, int: 10, wis: 10 }, hp: 20,
    skills: [], campQ: [],
  };
}

// Що ще не заповнено (обов'язкові поля)
export function revWarnings(s) {
  const w = [];
  for (const [k, q, step] of Q) if (!String(s[k] ?? '').trim()) w.push({ step, f: k, t: q });
  const m = s.magic || {};
  if (!(m.el || []).length && !m.own) w.push({ step: 'magic', f: 'magic', t: 'Якою магією він володіє? Обери стихію або свій тип' });
  if (m.own && !String(m.ownName || '').trim()) w.push({ step: 'magic', f: 'magic.ownName', t: 'Назви свій тип магії' });
  if (m.own && !m.approved) w.push({ step: 'magic', f: 'magic.approved', t: 'Свій тип магії ще не погоджено з ДМ' });
  if (!(s.style || []).length) w.push({ step: 'fight', f: 'style', t: 'Як він поводиться в бою? Обери стиль' });
  if (!s.danger) w.push({ step: 'fight', f: 'danger', t: 'Як він поводиться перед обличчям небезпеки?' });
  (s.campQ || []).forEach((x, i) => { if (x.q?.trim() && !x.a?.trim()) w.push({ step: 'camp', f: `campQ.${i}.a`, t: x.q }); });
  return w;
}
const revT = (s) => ({ rv: { stats: s.stats } });
export function revDerived(s) {
  const st = s.stats || {}, m = Object.fromEntries(Object.keys(STATS).map((k) => [k, smod(st[k] ?? 10)]));
  const r = revMax(revT(s));
  return { m, ...r, ac: 8 + Math.floor(1.5 * m.body + 0.5 * m.dex), init: m.dex, train: Math.max(1, 5 + 2 * m.body), load: Math.max(0, 40 + 10 * m.body) };
}
export const magicText = (s) => {
  const m = s.magic || {};
  const els = (m.el || []).filter((e) => ELEMENTS[e]).map((e) => `${ELEMENTS[e][0]} ${ELEMENTS[e][1]}`);
  if (m.own && m.ownName) els.push(`🌀 ${m.ownName}${m.approved ? ' (погоджено з ДМ)' : ' (не погоджено з ДМ)'}`);
  return els.join(' + ');
};
export const revSummaryLine = (s) => [s.race, s.age && (lang === 'en' ? `age ${s.age}` : `${s.age} р.`), magicText(s)].filter(Boolean).join(' · ') || 'Реверс';

/* ---------------- Аркуш (праворуч, для інших гравців і PDF) ---------------- */
export function revSheetHtml(s, warn = true) {
  const d = revDerived(s), w = warn ? revWarnings(s) : [];
  const sec = (title, keys) => {
    const rows = keys.map((k) => { const q = Q.find((x) => x[0] === k); return s[k]?.trim?.() ? `<div class="rb-qa"><small>${esc(q[1])}</small><p>${br(s[k])}</p></div>` : ''; }).join('');
    return rows ? `<h4>${title}</h4>${rows}` : '';
  };
  const skills = s.skills || [];
  return `
    <div class="sh-head">${s.portrait ? `<img src="${s.portrait}" alt="">` : '<div class="sh-noimg">🔄</div>'}
      <div><div class="sh-name">${esc(s.name || 'Безіменний герой')}</div><div class="sh-sub">${esc(revSummaryLine(s))}</div></div></div>
    ${w.length ? `<div class="sh-warn">${w.map((x) => `<button class="sh-warn-i" data-goto="${x.step}" data-f="${esc(x.f)}" title="Показати, що заповнити">⚠️ ${esc(x.t)} <i>→</i></button>`).join('')}</div>` : ''}
    <div class="sh-stats">
      <div><b>${d.ac}</b><small>КЗ</small></div><div><b>${+s.hp || 0}</b><small>Хіти</small></div><div><b>${sgn(d.init)}</b><small>Ініціатива</small></div>
      <div><b>${d.od}</b><small>ОД</small></div><div><b>${d.or}</b><small>ОР</small></div><div><b>${d.mana}</b><small>Мана (+${d.regen})</small></div>
    </div>
    <div class="sh-abil rb-abil">${Object.keys(STATS).map((k) => `<div><small>${STAT_SHORT[k]}</small><b>${sgn(d.m[k])}</b><span>${s.stats?.[k] ?? 10}</span></div>`).join('')}</div>
    <h4>Магія</h4><p class="sh-p">${esc(magicText(s) || '—')}${s.magic?.own && s.magic.ownDesc ? `<br>${br(s.magic.ownDesc)}` : ''}</p>
    ${skills.length ? `<h4>Прийоми й уміння</h4><div class="sh-feats">${skills.map((k) => `<details><summary><small>${k.cat === 'sp' ? '✨' : k.cat === 'mv' ? '⚔️' : k.cat === 'ps' ? '◎' : '★'}</small> ${esc(k.name || 'Без назви')} <i>${CATS[k.cat] || ''}${k.cat === 'mv' || k.cat === 'sp' ? ` · ${+k.cost || 0} ${k.type === 'or' ? 'ОР' : 'ОД'}${+k.mana ? `, ${+k.mana} мани` : ''}` : ''}${k.training ? ` · тренується ${+k.cur || 0}/${+k.target || 1} ${esc(k.unit)}` : ''}</i></summary>${br(k.desc)}</details>`).join('')}</div>` : ''}
    ${sec('Основне', ['character', 'desc'])}
    ${sec('Здібності', ['abilities', 'weak', 'lifeSkills'])}
    ${sec('Минуле та життєвий досвід', ['born', 'lived', 'events', 'before'])}
    ${sec('Мотивація', ['goal', 'sacrifice'])}
    ${(s.style || []).length || s.danger || s.weapons || s.fear ? `<h4>Бойовий стиль та страхи</h4>
      ${(s.style || []).length ? `<div class="rb-qa"><small>У бою</small><p>${(s.style || []).map((x) => esc(STYLES[x] || '')).join(', ')}</p></div>` : ''}
      ${sec('', ['weapons', 'fear']).replace('<h4></h4>', '')}
      ${s.danger ? `<div class="rb-qa"><small>Перед обличчям небезпеки</small><p>${esc(DANGER[s.danger] || '')}${s.dangerNote ? ` — ${br(s.dangerNote)}` : ''}</p></div>` : ''}` : ''}
    ${(() => { const x = (s.campQ || []).filter((q) => q.q?.trim() && q.a?.trim()).map((q) => `<div class="rb-qa"><small>${esc(q.q)}</small><p>${br(q.a)}</p></div>`).join(''); return x ? `<div class="rb-camp"><h4>❓ Питання кампанії</h4>${x}</div>` : ''; })()}
    ${s.notes?.trim() ? `<h4>Нотатки</h4><p class="sh-p">${br(s.notes)}</p>` : ''}`;
}

/* ---------------- Вікно конструктора ---------------- */
let ui = null;
const field = (k, label, rows, ph = '') => {
  const v = esc(getPath(ui.sheet, k) ?? '');
  return rows ? `<label>${esc(label)}<textarea rows="${rows}" data-k="${k}" placeholder="${esc(ph)}">${v}</textarea></label>`
    : `<label>${esc(label)}<input data-k="${k}" value="${v}" placeholder="${esc(ph)}"></label>`;
};
const qf = (k) => { const q = Q.find((x) => x[0] === k); return field(k, q[1], q[4], q[3]); };
// Підказки рас для анкети: усі раси конструктора (можна вписати й свою)
const raceList = () => `<datalist id="rb-races">${Object.values(SPECIES).map((x) => `<option value="${esc(tr(x.name))}">`).join('')}</datalist>`;
function getPath(o, k) { return k.split('.').reduce((a, p) => a?.[p], o); }
function setPath(o, k, v) { const p = k.split('.'); let x = o; for (const q of p.slice(0, -1)) x = x[q] ??= {}; x[p.at(-1)] = v; }

function stepHtml() {
  const s = ui.sheet, st = ui.step;
  if (st === 'base') {
    return `<div class="row">${qf('name')}<label class="shrink">Колір<input type="color" data-k="color" value="${esc(s.color)}"></label></div>
      <div class="row">${qf('race').replace('<input ', '<input list="rb-races" autocomplete="off" ')}${qf('age')}</div>${raceList()}${qf('desc')}${qf('character')}
      <div class="cb-paint-row"><button class="primary" data-act="paint">✨ Згенерувати за описом</button>
        <label class="file btn">🖼️ Своя картинка<input type="file" accept="image/*" data-act="portrait-file"></label>
        ${s.portrait ? '<button data-act="unportrait">🗑️ Прибрати</button>' : ''}</div>
      <p class="note" id="rb-paint-status"></p>${s.portrait ? `<img class="cb-portrait" src="${s.portrait}" alt="" style="max-width:180px;border-radius:8px">` : ''}`;
  }
  if (st === 'magic') {
    const m = s.magic;
    return `<p class="note">Магія поділяється на чотири основні стихії. Більшість істот володіють лише однією, рідкісні — двома. Можна запропонувати власний, специфічний тип магії (наприклад, клановий) — його треба узгодити з майстром.</p>
      <h4>Якою магією він володіє?</h4>
      <div class="cb-checks rb-els" data-f="magic">${Object.entries(ELEMENTS).map(([id, [ic, nm, ds]]) => `<label class="check"><input type="checkbox" data-el="${id}" ${m.el.includes(id) ? 'checked' : ''} ${!m.el.includes(id) && m.el.length >= 2 ? 'disabled' : ''}> ${ic} <b>${nm}</b> — <small>${ds}</small></label>`).join('')}
        <label class="check"><input type="checkbox" data-k="magic.own" ${m.own ? 'checked' : ''}> 🌀 <b>Свій тип магії</b></label></div>
      <p class="note">Можна обрати до двох стихій.</p>
      ${m.own ? `<div class="cb-ownbox">${field('magic.ownName', 'Назва типу магії', 0, 'Напр. Магія крові клану Ворона')}${field('magic.ownDesc', 'Що вона вміє і звідки', 3)}
        <label class="check rb-ok"><input type="checkbox" data-k="magic.approved" ${m.approved ? 'checked' : ''}> ✅ Погоджено з ДМ</label></div>` : ''}
      ${qf('abilities')}${qf('weak')}${qf('lifeSkills')}`;
  }
  if (st === 'stats') {
    const d = revDerived(s);
    return `<p class="note">У «Реверсі» чотири характеристики (Харизми немає). Модифікатор = ⌊(значення − 10) / 2⌋. Значення узгодь з майстром.</p>
      <div class="row">${Object.entries(STATS).map(([k, nm]) => `<label>${nm} (${STAT_SHORT[k]})<input type="number" min="1" max="30" data-k="stats.${k}" data-num="1" value="${s.stats[k]}"></label>`).join('')}</div>
      <div class="row"><label>Стартові хіти<input type="number" min="1" max="999" data-k="hp" data-num="1" value="${s.hp}"></label></div>
      <p class="note">КЗ = 8 + 1.5×СТА + 0.5×СПР = <b>${d.ac}</b> · ОД = 12 + 2×СПР + ІНТ = <b>${d.od}</b> · ОР = <b>${d.or}</b> · Мана = 120 + 10×ІНТ = <b>${d.mana}</b> (+${d.regen} за раунд)<br>
      Вантаж ≈ ${d.load} кг.</p>`;
  }
  if (st === 'train') {
    return `<p class="note">У «Реверсі» немає рівнів: герой росте тренуваннями й боями. Запиши прийоми, заклинання й уміння, які він уже знає. Те, що він ще <b>старанно тренує</b>, познач «тренується» з умовою — у грі прогрес росте, і вміння відкривається, коли умову виконано.</p>
      ${(s.skills || []).map((k, i) => `<div class="cb-ownbox">
        <div class="row"><label>Назва<input data-k="skills.${i}.name" value="${esc(k.name)}" placeholder="Напр. Подвійний удар"></label>
          <label class="shrink">Вид<select data-k="skills.${i}.cat">${Object.entries(CATS).map(([c, nm]) => `<option value="${c}" ${k.cat === c ? 'selected' : ''}>${nm}</option>`).join('')}</select></label>
          <button class="shrink" data-act="sk-del" data-i="${i}" title="Видалити">🗑️</button></div>
        ${k.cat === 'mv' || k.cat === 'sp' ? `<div class="row"><label>Ціна<input type="number" min="0" max="99" data-k="skills.${i}.cost" data-num="1" value="${+k.cost || 0}"></label>
          <label>Чим платить<select data-k="skills.${i}.type"><option value="od" ${k.type !== 'or' ? 'selected' : ''}>ОД (свій хід)</option><option value="or" ${k.type === 'or' ? 'selected' : ''}>ОР (чужий хід)</option></select></label>
          <label>Мана<input type="number" min="0" max="9999" data-k="skills.${i}.mana" data-num="1" value="${+k.mana || 0}"></label></div>` : ''}
        <label>Опис<textarea rows="2" data-k="skills.${i}.desc">${esc(k.desc)}</textarea></label>
        <label class="check"><input type="checkbox" data-k="skills.${i}.training" ${k.training ? 'checked' : ''}> 🏋️ Ще тренується (старанно вивчає)</label>
        ${k.training ? `<div class="row"><label>Вже зроблено<input type="number" min="0" data-k="skills.${i}.cur" data-num="1" value="${+k.cur || 0}"></label>
          <label>Потрібно<input type="number" min="1" data-k="skills.${i}.target" data-num="1" value="${+k.target || 10}"></label>
          <label>Чого саме<select data-k="skills.${i}.unit">${UNITS.map((u) => `<option ${k.unit === u ? 'selected' : ''}>${u}</option>`).join('')}</select></label></div>` : ''}
      </div>`).join('')}
      <button data-act="sk-add">➕ Додати прийом або вміння</button>`;
  }
  if (st === 'past') return `${qf('born')}${qf('lived')}${qf('events')}${qf('before')}`;
  if (st === 'motive') return `${qf('goal')}${qf('sacrifice')}`;
  if (st === 'fight') {
    return `<h4>Як ваш персонаж поводиться під час бою?</h4>
      <div class="cb-checks" data-f="style">${Object.entries(STYLES).map(([id, nm]) => `<label class="check"><input type="checkbox" data-style="${id}" ${s.style.includes(id) ? 'checked' : ''}> ${nm}</label>`).join('')}</div>
      ${qf('weapons')}${qf('fear')}
      <label>Як він поводиться перед обличчям небезпеки?<select data-k="danger"><option value="">— обери —</option>${Object.entries(DANGER).map(([id, nm]) => `<option value="${id}" ${s.danger === id ? 'selected' : ''}>${nm}</option>`).join('')}</select></label>
      ${field('dangerNote', 'Як саме (за бажанням)', 2)}`;
  }
  if (st === 'camp') {
    return `<p class="note">У кожної кампанії свої питання. Якщо майстер дав вам питання — додай їх сюди й дай відповіді (додані питання стають обов'язковими). Якщо ні — вкладку можна пропустити.</p>
      ${(s.campQ || []).map((x, i) => `<div class="cb-ownbox"><div class="row"><label>Питання<input data-k="campQ.${i}.q" value="${esc(x.q)}" placeholder="Напр. Чому він приєднався до загону?"></label>
        <button class="shrink" data-act="cq-del" data-i="${i}" title="Видалити">🗑️</button></div>
        <label>Відповідь<textarea rows="3" data-k="campQ.${i}.a">${esc(x.a)}</textarea></label></div>`).join('')}
      <button data-act="cq-add">➕ Додати своє питання</button>
      <h4>Готові набори</h4><div class="rb-sets">${Object.entries(CAMP_SETS).map(([k, [nm, qs]]) => `<button data-act="cq-set" data-set="${k}" title="${esc(qs.join(' · '))}">${nm}</button>`).join('')}</div>`;
  }
  return `${field('notes', 'Нотатки (усе, що не влізло в анкету)', 14)}`;
}

function render(full = true) {
  const s = ui.sheet, w = revWarnings(s);
  if (full) {
    ui.body.innerHTML = stepHtml();
    ui.nav.innerHTML = STEPS.map(([id, nm]) => { const c = w.filter((x) => x.step === id).length; return `<button data-step="${id}" class="${id === ui.step ? 'on' : ''}">${nm}${c ? ` <small class="rb-cnt">${c}</small>` : ' ✔'}</button>`; }).join('');
  } else {
    ui.nav.querySelectorAll('button').forEach((b) => { const c = w.filter((x) => x.step === b.dataset.step).length; const nm = STEPS.find((x) => x[0] === b.dataset.step)[1]; b.innerHTML = `${nm}${c ? ` <small class="rb-cnt">${c}</small>` : ' ✔'}`; });
  }
  ui.sheetEl.innerHTML = revSheetHtml(s);
  const pl = ui.root.querySelector('.rb-place');
  pl.textContent = ui.opts.placeLabel || '🗺️ На карту';
}
function changed(full) { ui.dirty = true; render(full); }

function onInput(e) {
  const el = e.target, s = ui.sheet;
  if (el.dataset.el) {
    const id = el.dataset.el, a = s.magic.el;
    if (el.checked && !a.includes(id) && a.length < 2) a.push(id);
    if (!el.checked) s.magic.el = a.filter((x) => x !== id);
    return changed(true);
  }
  if (el.dataset.style) {
    s.style = el.checked ? [...new Set([...s.style, el.dataset.style])] : s.style.filter((x) => x !== el.dataset.style);
    return changed(false);
  }
  const k = el.dataset.k;
  if (!k) return;
  let v = el.type === 'checkbox' ? el.checked : el.value;
  if (el.dataset.num) v = Math.max(0, parseInt(v, 10) || 0);
  setPath(s, k, v);
  changed(!!(el.type === 'checkbox' || el.tagName === 'SELECT' || (el.dataset.num && e.type === 'change')));
}

async function onClick(e) {
  const go = e.target.closest('[data-goto]');
  if (go) {
    ui.step = go.dataset.goto;
    render(true);
    const f = ui.body.querySelector(`[data-k="${go.dataset.f}"], [data-f="${go.dataset.f}"]`);
    f?.scrollIntoView({ block: 'center' });
    f?.focus?.();
    f?.classList.add('cb-flash');
    return;
  }
  const stp = e.target.closest('[data-step]');
  if (stp) { ui.step = stp.dataset.step; return render(true); }
  const a = e.target.closest('[data-act]');
  if (!a) return;
  const act = a.dataset.act, s = ui.sheet;
  if (act === 'close') return finish(false);
  if (act === 'save') return finish(true);
  if (act === 'pdf') return printSheetEl(ui.sheetEl, s.name);
  if (act === 'tolib') return ui.opts.toLib?.(s);
  if (act === 'place') {
    const w = revWarnings(s);
    if (w.length) { ui.step = w[0].step; render(true); return alert(`Спершу дай відповіді на всі питання анкети (лишилось: ${w.length}). Вони підсвічені праворуч.`); }
    await finish(true);
    return ui.opts.place?.(s);
  }
  if (act === 'sk-add') { s.skills.push({ id: uid(), name: '', cat: 'mv', desc: '', cost: 4, type: 'od', mana: 0, training: false, cur: 0, target: 10, unit: UNITS[0] }); return changed(true); }
  if (act === 'cq-add') { s.campQ.push({ q: '', a: '' }); return changed(true); }
  if (act === 'cq-del') { s.campQ.splice(+a.dataset.i, 1); return changed(true); }
  if (act === 'cq-set') { for (const q0 of CAMP_SETS[a.dataset.set][1]) { const q = tr(q0); if (!s.campQ.some((x) => x.q === q)) s.campQ.push({ q, a: '' }); } return changed(true); }
  if (act === 'sk-del') { s.skills.splice(+a.dataset.i, 1); return changed(true); }
  if (act === 'unportrait') { s.portrait = null; return changed(true); }
  if (act === 'paint') {
    if (!ui.opts.paint) return;
    const desc = [s.desc, s.race && `раса: ${s.race}`, s.age && `вік: ${s.age}`, magicText(s) && `магія: ${magicText(s)}`, s.character && `характер: ${s.character}`, s.weapons && `зброя: ${s.weapons}`, s.before && `колись: ${s.before}`]
      .filter(Boolean).join('; ').replace(/\s+/g, ' ').slice(0, 900);
    ui.opts.paint(s.id, { name: `${s.name} ${s.race}`, desc: desc || s.name || 'дослідник', kind: 'hero', label: s.name || 'Герой' });
    const el = document.getElementById('rb-paint-status');
    if (el) el.textContent = '🎨 Малюю… Можна зберегти й закрити — портрет додасться сам.';
  }
}

async function onFile(e) {
  if (e.target.dataset.act !== 'portrait-file') return;
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  try { ui.sheet.portrait = await ui.opts.imageFile(f); changed(true); } catch { /* показує main */ }
}

async function finish(doSave) {
  if (!doSave && ui.dirty && !confirm('Закрити без збереження змін?')) return;
  if (doSave) {
    await ui.opts.save?.(ui.sheet);
    const w = revWarnings(ui.sheet).length;
    if (w) setTimeout(() => alert(`Збережено як чернетку. Ще не заповнено питань: ${w} — без них героя не можна поставити на карту.`), 50);
  }
  ui.root.classList.add('hidden');
  document.body.classList.remove('cb-open');
}

export function revBuilderPortrait(id, url, status = '') {
  if (!ui || ui.root.classList.contains('hidden') || ui.sheet?.id !== id) return false;
  if (url) { ui.sheet.portrait = url; changed(ui.step === 'base'); }
  const el = document.getElementById('rb-paint-status');
  if (el) el.textContent = status || (url ? 'Готово ✨' : '');
  return true;
}

export function openRevBuilder(sheet, opts = {}) {
  if (!ui) {
    const root = document.createElement('div');
    root.id = 'rb-modal';
    root.className = 'cb-modal-rev hidden';
    root.innerHTML = `<div class="cb-win">
      <div class="cb-top"><b>🔄 Герой для «Реверсу»</b><span class="cb-sp"></span>
        <button data-act="pdf" title="Зберегти аркуш героя в PDF або надрукувати">📄 PDF</button><button data-act="place" class="rb-place"></button><button data-act="tolib" title="Зберегти героя в бібліотеку персонажів">📚 В бібліотеку</button><button data-act="save" class="primary">💾 Зберегти</button><button data-act="close" title="Закрити">✖</button></div>
      <div class="cb-main"><nav class="cb-nav"></nav><div class="cb-body"></div><div class="cb-sheet"></div></div></div>`;
    document.body.appendChild(root);
    ui = { root, nav: root.querySelector('.cb-nav'), body: root.querySelector('.cb-body'), sheetEl: root.querySelector('.cb-sheet') };
    root.addEventListener('click', onClick);
    root.addEventListener('change', (e) => { if (e.target.type === 'file') onFile(e); else onInput(e); });
    root.addEventListener('input', (e) => { if (e.target.matches('input:not([type=checkbox]):not([type=file]):not([type=color]), textarea')) onInput(e); });
    root.addEventListener('keydown', (e) => { if (e.key === 'Escape') finish(false); e.stopPropagation(); });
  }
  const base = newRevSheet();
  ui.sheet = { ...base, ...structuredClone(sheet || {}), mode: 'reverse' };
  ui.sheet.magic = { ...base.magic, ...(ui.sheet.magic || {}) };
  ui.sheet.stats = { ...base.stats, ...(ui.sheet.stats || {}) };
  ui.sheet.style ||= [];
  ui.sheet.skills ||= [];
  ui.sheet.campQ ||= [];
  CAMP_SETS.hunger[1].forEach((q, i) => {
    const k = ['loss', 'leave', 'hope', 'hunger'][i], v = ui.sheet[k];
    if (v?.trim() && !ui.sheet.campQ.some((x) => x.q === q)) ui.sheet.campQ.push({ q, a: v });
    delete ui.sheet[k];
  });
  ui.opts = opts;
  ui.dirty = !sheet?.id;
  ui.step = 'base';
  ui.root.classList.remove('hidden');
  document.body.classList.add('cb-open');
  render(true);
}

// Фігурка для карти: книга Реверсу (характеристики, прийоми з прогресом тренувань)
export function revSheetToToken(s, snapshot) {
  const d = revDerived(s);
  return {
    name: s.name || 'Герой', kind: 'hero', icon: (s.style || []).includes('magic') ? 'wizard' : (s.style || []).includes('ranged') ? 'elf' : 'warrior',
    color: s.color || '#8e4fd6', size: 'medium', maxHp: Math.max(1, +s.hp || 1), initBonus: d.init, desc: s.desc || '', img: s.portrait || null,
    sheetId: s.id, cls: null, sheet: snapshot, dexMod: d.m.dex, intMod: d.m.int, charLevel: 1, spells: null, slotsMax: null, pact: null, spellSrc: null,
    rv: {
      stats: { ...s.stats, cha: 10 }, armor: 0, load: { bonus: 0, mult: 1 }, trains: 0, states: [], items: [],
      skills: (s.skills || []).filter((k) => k.name?.trim()).map((k) => ({
        id: k.id || uid(), name: k.name, desc: k.desc || '', cat: CATS[k.cat] ? k.cat : 'ab', cost: +k.cost || 0, type: k.type === 'or' ? 'or' : 'od', mana: +k.mana || 0, circle: 0, used: 0,
        prog: k.training ? { cur: +k.cur || 0, target: Math.max(1, +k.target || 1), unit: k.unit || UNITS[0] } : null, learned: !k.training, ups: [], upId: null,
      })),
    },
  };
}
