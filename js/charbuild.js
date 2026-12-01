// 🧙 Конструктор персонажа: правила (розрахунки аркуша) і вікно з кроками та живим аркушем.
import {
  SRD_CREDIT, ABILITIES, AB, SKILLS, SPECIES, BACKGROUNDS, FEATS, FIGHTING_STYLES, ARMOR, WEAPONS,
  CLASSES, FULL_SLOTS, PACT_SLOTS, ASI_LEVELS,
} from './srd.js';
import { SPELL, SCHOOLS, DMG_TYPES, spellsForClass } from './spells.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const mod = (v) => Math.floor((v - 10) / 2);
const sign = (n) => (n >= 0 ? `+${n}` : `${n}`);
const uid = () => Math.random().toString(36).slice(2, 10);
const STANDARD = [15, 14, 13, 12, 10, 8];
const POINT_COST = { 8: 0, 9: 1, 10: 2, 11: 3, 12: 4, 13: 5, 14: 7, 15: 9 };
const ALIGN = ['', 'Законний добрий', 'Нейтральний добрий', 'Хаотичний добрий', 'Законний нейтральний', 'Нейтральний', 'Хаотичний нейтральний', 'Законний злий', 'Нейтральний злий', 'Хаотичний злий'];

export function newSheet() {
  return {
    id: uid(), name: '', color: '#3d7bd9', portrait: null, desc: '', notes: '', alignment: '',
    classId: 'fighter', level: 1, speciesId: 'human', lineage: '', bgId: 'soldier',
    bgMode: '21', bgPlus2: '', bgPlus1: '', bgSkills: [], customAbilities: ['str', 'dex', 'con'],
    method: 'standard', base: { str: 15, dex: 14, con: 13, int: 8, wis: 12, cha: 10 },
    classSkills: [], speciesSkills: [], expertise: [], humanFeat: 'Вправний',
    style: '', style2: '', asi: {}, armor: 'none', shield: false, weapons: [], hp: null, cantripIds: [], spellIds: [],
  };
}

/* ================= Розрахунки ================= */
export function asiLevels(classId, level) {
  const list = ASI_LEVELS[classId] || ASI_LEVELS.default;
  return [...list, 19].filter((l) => l <= level);
}
export const profBonus = (l) => 2 + Math.floor((l - 1) / 4);

function bgBonus(s) {
  const bg = BACKGROUNDS[s.bgId] || BACKGROUNDS.custom;
  const allowed = bg.abilities || s.customAbilities || [];
  const out = {};
  if (s.bgMode === '111') for (const a of allowed) out[a] = (out[a] || 0) + 1;
  else {
    if (allowed.includes(s.bgPlus2)) out[s.bgPlus2] = (out[s.bgPlus2] || 0) + 2;
    if (allowed.includes(s.bgPlus1) && s.bgPlus1 !== s.bgPlus2) out[s.bgPlus1] = (out[s.bgPlus1] || 0) + 1;
  }
  return out;
}

export function computeSheet(s) {
  const C = CLASSES[s.classId] || CLASSES.fighter;
  const S = SPECIES[s.speciesId] || SPECIES.human;
  const B = BACKGROUNDS[s.bgId] || BACKGROUNDS.custom;
  const L = Math.max(1, Math.min(20, s.level | 0 || 1));
  const pb = profBonus(L);
  const lin = S.lineages?.[s.lineage];
  const warn = [];
  const sub = L >= 3;

  // Характеристики
  const ab = {};
  const bonus = bgBonus(s);
  for (const a of ABILITIES) ab[a.id] = (s.base?.[a.id] ?? 10) + (bonus[a.id] || 0);
  const feats = [];
  for (const lvl of asiLevels(s.classId, L)) {
    const c = s.asi?.[lvl] || {};
    const cap = lvl === 19 ? 30 : 20;
    if (c.mode === 'feat') {
      if (c.feat) feats.push({ name: c.feat, level: lvl });
      if (lvl === 19 && c.a) ab[c.a] = Math.min(cap, ab[c.a] + 1); // епічний дар дає +1
      if (!c.feat) warn.push(`Рівень ${lvl}: обери рису`);
    } else if (c.mode === '11') {
      if (c.a) ab[c.a] = Math.min(cap, ab[c.a] + 1);
      if (c.b && c.b !== c.a) ab[c.b] = Math.min(cap, ab[c.b] + 1);
      if (!c.a || !c.b || c.a === c.b) warn.push(`Рівень ${lvl}: обери дві різні характеристики`);
    } else {
      if (c.a) ab[c.a] = Math.min(cap, ab[c.a] + 2);
      else warn.push(`Рівень ${lvl}: обери, яку характеристику підвищити`);
    }
  }
  if (L >= 20 && s.classId === 'barbarian') { ab.str = Math.min(25, ab.str + 4); ab.con = Math.min(25, ab.con + 4); }
  if (L >= 20 && s.classId === 'monk') { ab.dex = Math.min(25, ab.dex + 4); ab.wis = Math.min(25, ab.wis + 4); }
  const m = Object.fromEntries(ABILITIES.map((a) => [a.id, mod(ab[a.id])]));

  // Риси походження
  feats.unshift({ name: B.feat[0], desc: B.feat[1], level: 1, origin: true });
  if (s.speciesId === 'human' && s.humanFeat) feats.unshift({ name: s.humanFeat, level: 1, origin: true });
  const hasFeat = (n) => feats.some((f) => f.name.startsWith(n));

  // Навички
  const prof = new Set();
  const bgSkills = B.skills || (s.bgSkills || []).slice(0, 2);
  bgSkills.forEach((k) => prof.add(k));
  if (!B.skills && (s.bgSkills || []).length < 2) warn.push('Обери 2 навички передісторії');
  const clsSkills = (s.classSkills || []).filter((k) => C.skills.from.includes(k)).slice(0, C.skills.n);
  clsSkills.forEach((k) => prof.add(k));
  if (clsSkills.length < C.skills.n) warn.push(`Обери ще ${C.skills.n - clsSkills.length} навич. класу`);
  const spNeed = S.skillAny || S.skillFrom?.n || 0;
  (s.speciesSkills || []).slice(0, spNeed).forEach((k) => prof.add(k));
  if ((s.speciesSkills || []).length < spNeed) warn.push('Обери навичку від виду');
  let expN = 0;
  for (const [at, n] of Object.entries(C.expertise || {})) if (L >= +at) expN += n;
  if (s.classId === 'wizard' && L >= 2) expN += 1;
  const expertise = new Set((s.expertise || []).filter((k) => prof.has(k)).slice(0, expN));
  if (expertise.size < expN) warn.push(`Обери ще ${expN - expertise.size} навич. з експертністю`);
  const jack = s.classId === 'bard' && L >= 2;
  const skills = Object.entries(SKILLS).map(([id, sk]) => {
    const p = prof.has(id), e = expertise.has(id);
    const v = m[sk.ab] + (e ? pb * 2 : p ? pb : jack ? Math.floor(pb / 2) : 0);
    return { id, name: sk.name, ab: sk.ab, prof: p, exp: e, value: v };
  });

  // Рятівні кидки
  const saveProf = new Set(C.saves);
  if (s.classId === 'monk' && L >= 14) ABILITIES.forEach((a) => saveProf.add(a.id));
  if (s.classId === 'rogue' && L >= 15) { saveProf.add('wis'); saveProf.add('cha'); }
  const saves = ABILITIES.map((a) => ({ id: a.id, prof: saveProf.has(a.id), value: m[a.id] + (saveProf.has(a.id) ? pb : 0) }));

  // Хіти
  const avg = C.hd / 2 + 1;
  let hp = C.hd + m.con + (L - 1) * (avg + m.con);
  if (S.hpPerLevel) hp += S.hpPerLevel * L;
  if (s.classId === 'sorcerer' && sub) hp += L; // драконяча стійкість
  hp = Math.max(L, hp);

  // Клас захисту
  const armor = ARMOR[s.armor] || ARMOR.none;
  const armorOk = armor.type === 'none' || (C.armorTypes || []).includes(armor.type);
  if (!armorOk) warn.push(`Клас не володіє: ${armor.name}`);
  if (s.shield && !C.shield) warn.push('Клас не володіє щитом');
  if (armor.str && ab.str < armor.str) warn.push(`${armor.name}: потрібна Сила ${armor.str} (−10 фт швидкості)`);
  let ac;
  if (armor.type === 'none') {
    ac = 10 + m.dex;
    if (C.unarmored === 'con') ac = Math.max(ac, 10 + m.dex + m.con);
    if (C.unarmored === 'wis' && !s.shield) ac = Math.max(ac, 10 + m.dex + m.wis);
    if (s.classId === 'sorcerer' && sub) ac = Math.max(ac, 10 + m.dex + m.cha);
  } else {
    ac = armor.base + (armor.type === 'light' ? m.dex : armor.type === 'medium' ? Math.min(2, m.dex) : 0);
  }
  if (s.shield) ac += 2;
  const styles = [s.style, s.classId === 'fighter' && L >= 7 ? s.style2 : ''].filter(Boolean);
  const hasStyle = C.style && L >= C.style;
  if (hasStyle && !s.style) warn.push('Обери бойовий стиль');
  if (hasStyle && styles.includes('defense') && armor.type !== 'none') ac += 1;

  // Швидкість та ініціатива
  let speed = lin?.speed || S.speed;
  if (s.classId === 'barbarian' && L >= 5 && armor.type !== 'heavy') speed += 10;
  if (s.classId === 'monk' && L >= 2 && armor.type === 'none' && !s.shield) speed += [10, 15, 20, 25, 30][[2, 6, 10, 14, 18].filter((x) => L >= x).length - 1];
  if (s.classId === 'ranger' && L >= 6) speed += 10;
  if (armor.str && ab.str < armor.str) speed -= 10;
  const init = m.dex + (hasFeat('Пильність') ? pb : 0);
  const darkvision = lin?.darkvision || S.darkvision;

  // Атаки
  const weaponProf = (w) => w.cat === 'simple' || C.martial
    || (s.classId === 'rogue' && /фехтувальна|легка/.test(w.props))
    || (s.classId === 'monk' && /легка/.test(w.props));
  const attacks = (s.weapons || []).map((id) => WEAPONS[id]).filter(Boolean).map((w) => {
    const fin = /фехтувальна/.test(w.props) || (s.classId === 'monk' && w.range === 'melee');
    const a = w.range === 'ranged' ? 'dex' : fin ? (m.dex > m.str ? 'dex' : 'str') : 'str';
    const p = weaponProf(w);
    let hit = m[a] + (p ? pb : 0);
    if (w.range === 'ranged' && hasStyle && styles.includes('archery')) hit += 2;
    return { name: w.name, hit, dmg: `${w.dmg}${m[a] ? sign(m[a]) : ''}`, dmgFormula: `${w.dmg.replace('к', 'd')}${m[a] ? sign(m[a]) : ''}`, type: w.type, props: [w.props, w.vers ? `універсальна ${w.vers}` : ''].filter(Boolean).join(', '), prof: p };
  });
  // Удар без зброї
  const unarmedDie = s.classId === 'monk' ? `1к${[6, 8, 10, 12][[1, 5, 11, 17].filter((x) => L >= x).length - 1]}` : '1';
  const ua = s.classId === 'monk' ? Math.max(m.str, m.dex) : m.str;
  attacks.push({ name: 'Удар без зброї', hit: ua + pb, dmg: unarmedDie === '1' ? `${Math.max(1, 1 + ua)}` : `${unarmedDie}${ua ? sign(ua) : ''}`, dmgFormula: unarmedDie === '1' ? `${Math.max(1, 1 + ua)}` : `${unarmedDie.replace('к', 'd')}${ua ? sign(ua) : ''}`, type: 'дробильна', props: '', prof: true });

  // Чаклування
  let spells = null;
  if (C.caster) {
    const cm = m[C.castAb];
    let slots = [];
    let pact = null;
    if (C.caster === 'full') slots = FULL_SLOTS[L - 1];
    else if (C.caster === 'half') slots = FULL_SLOTS[Math.ceil(L / 2) - 1];
    else pact = PACT_SLOTS(L);
    spells = { ab: C.castAb, mod: cm, dc: 8 + pb + cm, attack: pb + cm, cantrips: C.cantrips ? C.cantrips(L) : 0, prepared: C.prepared(L), slots, pact };
    let maxLevel = pact ? pact.level : slots.length;
    if (s.classId === 'warlock') maxLevel = Math.max(maxLevel, [[11, 6], [13, 7], [15, 8], [17, 9]].filter(([at]) => L >= at).map(([, v]) => v).pop() || 0);
    spells.maxLevel = maxLevel;
    const avail = new Set(spellsForClass(s.classId).filter((x) => x.level <= maxLevel).map((x) => x.id));
    spells.cantripList = (s.cantripIds || []).filter((id) => avail.has(id) && SPELL[id].level === 0).slice(0, spells.cantrips);
    spells.preparedList = (s.spellIds || []).filter((id) => avail.has(id) && SPELL[id].level > 0).slice(0, spells.prepared);
    if (spells.cantripList.length < spells.cantrips) warn.push(`Обери ще ${spells.cantrips - spells.cantripList.length} замовлянь`);
    if (spells.preparedList.length < spells.prepared) warn.push(`Можна підготувати ще ${spells.prepared - spells.preparedList.length} заклинань`);
  }

  // Особливості класу та підкласу до поточного рівня
  const features = [];
  for (let l = 1; l <= L; l++) {
    for (const [n, d] of C.features[l] || []) {
      if (n === 'Особливість підкласу') continue;
      features.push({ level: l, name: n, desc: d, src: C.name });
    }
    for (const [n, d] of C.subclass.features[l] || []) features.push({ level: l, name: n, desc: d, src: C.subclass.name });
  }
  if (hasStyle && s.style) features.push({ level: C.style, name: `Бойовий стиль: ${FIGHTING_STYLES[s.style][0]}`, desc: FIGHTING_STYLES[s.style][1], src: C.name });
  if (styles[1]) features.push({ level: 7, name: `Бойовий стиль: ${FIGHTING_STYLES[styles[1]][0]}`, desc: FIGHTING_STYLES[styles[1]][1], src: C.subclass.name });

  return {
    C, S, B, L, pb, ab, m, saves, skills, hp, ac, speed, init, darkvision, attacks, spells, features, feats, warn,
    lineage: lin, size: S.size, passive: 10 + skills.find((k) => k.id === 'perception').value,
    table: C.table(L), expN, spNeed,
  };
}

export function sheetSummary(s) {
  const C = CLASSES[s.classId], S = SPECIES[s.speciesId];
  return `${C?.name || ''} ${s.level} · ${S?.lineages?.[s.lineage]?.name || S?.name || ''}`;
}

// Фігурка для карти з аркуша
const CLASS_ICON = { barbarian: 'warrior', bard: 'bard', cleric: 'cleric', druid: 'elf', fighter: 'warrior', monk: 'rogue', paladin: 'noble', ranger: 'elf', rogue: 'rogue', sorcerer: 'wizard', warlock: 'wizard', wizard: 'wizard' };
export function sheetToToken(s) {
  const d = computeSheet(s);
  return {
    name: s.name || `${d.C.name}`, kind: 'hero', icon: CLASS_ICON[s.classId] || 'warrior', color: s.color || '#3d7bd9',
    size: d.size === 'Малий' ? 'small' : 'medium', maxHp: d.hp, initBonus: d.init, desc: s.desc || '', img: s.portrait || null, sheetId: s.id,
    ...(d.spells ? {
      spells: [...d.spells.cantripList, ...d.spells.preparedList], spellDC: d.spells.dc, spellAtk: d.spells.attack, castMod: d.spells.mod,
      charLevel: d.L, slotsMax: d.spells.pact ? null : d.spells.slots, pact: d.spells.pact,
    } : { charLevel: d.L }),
  };
}

/* ================= Вікно конструктора ================= */
const STEPS = [
  ['class', '⚔️ Клас'], ['species', '🧝 Вид'], ['bg', '📜 Передісторія'], ['abilities', '💪 Характеристики'],
  ['skills', '🎯 Навички'], ['gear', '🛡️ Спорядження'], ['spells', '✨ Заклинання'], ['levels', '⬆️ Рівні'], ['about', '🖼️ Опис і портрет'],
];

let ui = null;

function cards(obj, selected, key) {
  return `<div class="cb-cards">${Object.entries(obj).map(([id, o]) => `
    <button class="cb-card ${id === selected ? 'on' : ''}" data-set="${key}" data-val="${id}">
      <span class="cb-ic">${o.icon || '📜'}</span><b>${esc(o.name)}</b>
      ${o.hd ? `<small>к${o.hd} · ${AB[o.primary].short}</small>` : o.speed ? `<small>${o.size} · ${o.speed} фт</small>` : ''}
    </button>`).join('')}</div>`;
}
const abSelect = (key, val, allowed = ABILITIES.map((a) => a.id), empty = '—') => `<select data-k="${key}"><option value="">${empty}</option>${allowed.map((a) => `<option value="${a}" ${a === val ? 'selected' : ''}>${AB[a].name}</option>`).join('')}</select>`;
function checkList(key, ids, chosen, limit, granted = new Set()) {
  const n = chosen.filter((k) => ids.includes(k)).length;
  return `<div class="cb-checks">${ids.map((id) => {
    const g = granted.has(id), on = chosen.includes(id);
    return `<label class="check ${g ? 'granted' : ''}"><input type="checkbox" data-list="${key}" value="${id}" ${on || g ? 'checked' : ''} ${g || (!on && n >= limit) ? 'disabled' : ''}> ${esc(SKILLS[id]?.name || id)} ${SKILLS[id] ? `<small>${AB[SKILLS[id].ab].short}</small>` : ''}${g ? ' <small>✓ вже є</small>' : ''}</label>`;
  }).join('')}</div>`;
}

function renderStep() {
  const s = ui.sheet, d = computeSheet(s);
  const C = d.C, S = d.S, B = d.B;
  let h = '';
  switch (ui.step) {
    case 'class':
      h = cards(CLASSES, s.classId, 'classId') + `
        <div class="row"><label>Рівень<select data-k="level" data-num="1">${Array.from({ length: 20 }, (_, i) => `<option ${i + 1 === d.L ? 'selected' : ''}>${i + 1}</option>`).join('')}</select></label>
        <label>Підклас (з 3 рівня)<input value="${esc(C.subclass.name)}" disabled></label></div>
        <div class="cb-info"><b>${C.icon} ${C.name}</b> — кубик хітів к${C.hd}, головна характеристика: ${AB[C.primary].name}.<br>
        Рятівні кидки: ${C.saves.map((a) => AB[a].name).join(', ')}.<br>Обладунки: ${C.armor}. Зброя: ${C.weapons}.<br>
        Навички: ${C.skills.n} на вибір${C.caster ? `<br>Чаклування: ${AB[C.castAb].name}${C.caster === 'pact' ? ' (магія договору)' : C.caster === 'half' ? ' (напівзаклинатель)' : ''}` : ''}</div>
        ${C.style && d.L >= C.style ? `<label>Бойовий стиль<select data-k="style"><option value="">— обери —</option>${Object.entries(FIGHTING_STYLES).map(([k, v]) => `<option value="${k}" ${k === s.style ? 'selected' : ''}>${v[0]} — ${v[1]}</option>`).join('')}</select></label>` : ''}
        ${s.classId === 'fighter' && d.L >= 7 ? `<label>Додатковий бойовий стиль (Чемпіон)<select data-k="style2"><option value="">— обери —</option>${Object.entries(FIGHTING_STYLES).filter(([k]) => k !== s.style).map(([k, v]) => `<option value="${k}" ${k === s.style2 ? 'selected' : ''}>${v[0]}</option>`).join('')}</select></label>` : ''}`;
      break;
    case 'species':
      h = cards(SPECIES, s.speciesId, 'speciesId') + `
        ${S.lineages ? `<label>${s.speciesId === 'dragonborn' ? 'Драконячий предок' : s.speciesId === 'goliath' ? 'Велетенський родовід' : 'Родовід'}<select data-k="lineage"><option value="">— обери —</option>${Object.entries(S.lineages).map(([k, v]) => `<option value="${k}" ${k === s.lineage ? 'selected' : ''}>${v.name}</option>`).join('')}</select></label>` : ''}
        ${d.lineage?.note ? `<p class="note">${esc(d.lineage.note)}</p>` : ''}
        ${S.skillFrom ? `<p class="cb-sub">Гострі чуття — 1 навичка:</p>${checkList('speciesSkills', S.skillFrom.from, s.speciesSkills, 1)}` : ''}
        ${S.skillAny ? `<p class="cb-sub">Вправність — 1 будь-яка навичка:</p>${checkList('speciesSkills', Object.keys(SKILLS), s.speciesSkills, 1)}` : ''}
        ${s.speciesId === 'human' ? `<label>Риса походження (Різнобічність)<select data-k="humanFeat">${FEATS.origin.map((f) => `<option ${f === s.humanFeat ? 'selected' : ''}>${f}</option>`).join('')}</select></label>` : ''}
        <div class="cb-info"><b>${S.icon} ${S.name}</b> — ${S.size}, швидкість ${d.lineage?.speed || S.speed} фт${d.darkvision ? `, темнозір ${d.darkvision} фт` : ''}.
        <ul>${S.traits.map(([n, t]) => `<li><b>${n}.</b> ${t}</li>`).join('')}</ul></div>`;
      break;
    case 'bg': {
      const allowed = B.abilities || s.customAbilities;
      h = cards(BACKGROUNDS, s.bgId, 'bgId') + `
        ${!B.abilities ? `<p class="cb-sub">Три характеристики передісторії:</p><div class="row">${[0, 1, 2].map((i) => abSelect(`customAbilities.${i}`, s.customAbilities[i])).join('')}</div>` : ''}
        <p class="cb-sub">Підвищення характеристик (${allowed.map((a) => AB[a].name).join(', ')}):</p>
        <div class="row"><label class="check"><input type="radio" name="bgm" data-k="bgMode" value="21" ${s.bgMode !== '111' ? 'checked' : ''}> +2 і +1</label>
        <label class="check"><input type="radio" name="bgm" data-k="bgMode" value="111" ${s.bgMode === '111' ? 'checked' : ''}> +1 до всіх трьох</label></div>
        ${s.bgMode !== '111' ? `<div class="row"><label>+2 до${abSelect('bgPlus2', s.bgPlus2, allowed)}</label><label>+1 до${abSelect('bgPlus1', s.bgPlus1, allowed.filter((a) => a !== s.bgPlus2))}</label></div>` : ''}
        ${!B.skills ? `<p class="cb-sub">Дві навички передісторії:</p>${checkList('bgSkills', Object.keys(SKILLS), s.bgSkills, 2)}` : ''}
        <div class="cb-info"><b>${B.name}</b>${B.skills ? `<br>Навички: ${B.skills.map((k) => SKILLS[k].name).join(', ')}` : ''}<br>Інструмент: ${B.tool}<br>Риса: <b>${B.feat[0]}</b> — ${B.feat[1]}</div>`;
      break;
    }
    case 'abilities': {
      const bonus = bgBonus(s);
      const spent = ABILITIES.reduce((t, a) => t + (POINT_COST[s.base[a.id]] ?? 99), 0);
      const used = ABILITIES.map((a) => s.base[a.id]);
      h = `<div class="row"><label>Спосіб<select data-k="method">
          <option value="standard" ${s.method === 'standard' ? 'selected' : ''}>Стандартний набір (15,14,13,12,10,8)</option>
          <option value="pointbuy" ${s.method === 'pointbuy' ? 'selected' : ''}>Купівля очками (27)</option>
          <option value="manual" ${s.method === 'manual' ? 'selected' : ''}>Вручну / кидки кубиків</option></select></label>
          ${s.method === 'manual' ? '<button class="shrink" data-act="roll-abilities">🎲 Кинути 4к6 ×6</button>' : ''}</div>
        ${s.method === 'pointbuy' ? `<p class="cb-sub">Витрачено очок: <b class="${spent > 27 ? 'bad' : ''}">${spent} / 27</b></p>` : ''}
        ${s.method === 'standard' && new Set(used).size < 6 ? '<p class="cb-sub bad">Кожне число з набору можна взяти лише раз</p>' : ''}
        <div class="cb-abil">${ABILITIES.map((a) => {
          const v = s.base[a.id];
          const input = s.method === 'standard'
            ? `<select data-k="base.${a.id}" data-num="1">${STANDARD.map((n) => `<option ${n === v ? 'selected' : ''}>${n}</option>`).join('')}</select>`
            : s.method === 'pointbuy'
              ? `<div class="cb-pb"><button data-act="pb" data-a="${a.id}" data-d="-1" ${v <= 8 ? 'disabled' : ''}>−</button><b>${v}</b><button data-act="pb" data-a="${a.id}" data-d="1" ${v >= 15 ? 'disabled' : ''}>+</button></div>`
              : `<input type="number" min="3" max="20" data-k="base.${a.id}" data-num="1" value="${v}">`;
          return `<div class="cb-ab ${a.id === d.C.primary ? 'primary' : ''}"><span>${a.name}</span>${input}
            <small>${bonus[a.id] ? `+${bonus[a.id]} передісторія → ` : ''}<b>${d.ab[a.id]}</b> (${sign(d.m[a.id])})</small></div>`;
        }).join('')}</div>
        <p class="note">Головна характеристика класу підсвічена. Підвищення з рівнів (4, 8, 12…) задаються на кроці «Рівні».</p>`;
      break;
    }
    case 'skills': {
      const granted = new Set([...(B.skills || s.bgSkills || []), ...(s.speciesSkills || [])]);
      h = `<p class="cb-sub">Навички класу — обери ${C.skills.n}:</p>${checkList('classSkills', C.skills.from, s.classSkills.filter((k) => !granted.has(k)), C.skills.n, granted)}
        ${d.expN ? `<p class="cb-sub">Експертність — обери ${d.expN} (подвоєний бонус майстерності):</p>${checkList('expertise', d.skills.filter((k) => k.prof).map((k) => k.id), s.expertise, d.expN)}` : ''}`;
      break;
    }
    case 'gear': {
      const allowedArmor = Object.entries(ARMOR).filter(([, a]) => a.type === 'none' || (C.armorTypes || []).includes(a.type));
      const wl = (cat) => Object.entries(WEAPONS).filter(([, w]) => w.cat === cat).map(([id, w]) => `<label class="check"><input type="checkbox" data-list="weapons" value="${id}" ${s.weapons.includes(id) ? 'checked' : ''}> ${w.name} <small>${w.dmg}</small></label>`).join('');
      h = `<div class="row"><label>Обладунок<select data-k="armor">${allowedArmor.map(([k, a]) => `<option value="${k}" ${k === s.armor ? 'selected' : ''}>${a.name}${a.base ? ` — КЗ ${a.base}` : ''}</option>`).join('')}</select></label>
        ${C.shield ? `<label class="check shrink"><input type="checkbox" data-k="shield" ${s.shield ? 'checked' : ''}> Щит (+2)</label>` : ''}</div>
        <p class="cb-sub">Зброя (атаки з'являться на аркуші):</p>
        <details open><summary>Проста</summary><div class="cb-checks">${wl('simple')}</div></details>
        <details ${C.martial ? 'open' : ''}><summary>Бойова</summary><div class="cb-checks">${wl('martial')}</div></details>`;
      break;
    }
    case 'spells': {
      if (!d.spells) { h = `<p class="cb-sub">${C.name} не творить заклинань (власних). Заклинання від виду чи рис можна записати в нотатки.</p>`; break; }
      const sp = d.spells;
      const q = (ui.spellQ || '').toLowerCase();
      const list = spellsForClass(s.classId).filter((x) => x.level <= sp.maxLevel && (!q || x.name.toLowerCase().includes(q)));
      const byLv = {};
      for (const x of list) (byLv[x.level] ||= []).push(x);
      const row = (x) => {
        const isC = x.level === 0;
        const chosen = isC ? sp.cantripList.includes(x.id) : sp.preparedList.includes(x.id);
        const full = isC ? sp.cantripList.length >= sp.cantrips : sp.preparedList.length >= sp.prepared;
        const fx = x.fx || {};
        return `<label class="cb-spell ${chosen ? 'on' : ''}"><input type="checkbox" data-list="${isC ? 'cantripIds' : 'spellIds'}" value="${x.id}" ${chosen ? 'checked' : ''} ${!chosen && full ? 'disabled' : ''}>
          <div><b>${esc(x.name)}</b> <small>${SCHOOLS[x.school]}${x.conc ? ' · 🔁 концентрація' : ''}${x.ritual ? ' · 📿 ритуал' : ''} · ${esc(x.time)} · ${esc(x.range)}</small>
          <span>${esc(x.desc)}</span>${fx.dmg ? `<em style="color:#${(DMG_TYPES[fx.type]?.color ?? 0xffffff).toString(16).padStart(6, '0')}">${fx.dmg.replace(/d/g, 'к')} ${DMG_TYPES[fx.type]?.name || ''}</em>` : fx.heal ? `<em style="color:#5dff8a">+${fx.heal.replace(/d/g, 'к').replace('mod', 'мод.')} хітів</em>` : ''}</div></label>`;
      };
      h = `<div class="row"><label>Пошук<input data-k="__spellQ" data-text="1" value="${esc(ui.spellQ || '')}" placeholder="Напр. вогн"></label></div>
        <p class="cb-sub">Замовляння: <b class="${sp.cantripList.length < sp.cantrips ? 'bad' : ''}">${sp.cantripList.length} / ${sp.cantrips}</b> · Підготовлені заклинання: <b class="${sp.preparedList.length < sp.prepared ? 'bad' : ''}">${sp.preparedList.length} / ${sp.prepared}</b> · Найвищий рівень: ${sp.maxLevel}</p>
        ${Object.keys(byLv).sort((a, b) => a - b).map((lvl) => `<details ${lvl <= 1 || q ? 'open' : ''}><summary>${+lvl === 0 ? 'Замовляння' : `${lvl} рівень`} (${byLv[lvl].length})</summary>${byLv[lvl].map(row).join('')}</details>`).join('')}
        <p class="note">${s.classId === 'wizard' ? 'Маг готує заклинання зі своєї книги; тут обери підготовлені. ' : ''}Підготовлені заклинання можна міняти після довгого відпочинку.</p>`;
      break;
    }
    case 'levels': {
      const asis = new Set(asiLevels(s.classId, 20));
      h = `<div class="row"><button class="primary" data-act="levelup" ${d.L >= 20 ? 'disabled' : ''}>⬆️ Підвищити до ${Math.min(20, d.L + 1)} рівня</button>
          ${d.L > 1 ? '<button class="shrink" data-act="leveldown" title="Знизити рівень">⬇️</button>' : ''}</div>
        ${ui.levelNews ? `<div class="cb-news">${ui.levelNews}</div>` : ''}
        <div class="cb-levels">${Array.from({ length: 20 }, (_, i) => i + 1).map((l) => {
          const fs = [...(C.features[l] || []).filter(([n]) => n !== 'Особливість підкласу' && n !== 'Підвищення характеристик' && n !== 'Епічний дар'), ...(C.subclass.features[l] || [])];
          const isAsi = asis.has(l);
          const c = s.asi[l] || {};
          const asiUi = isAsi && l <= d.L ? `<div class="cb-asi">
              <select data-k="asi.${l}.mode"><option value="2" ${!c.mode || c.mode === '2' ? 'selected' : ''}>+2 до однієї</option><option value="11" ${c.mode === '11' ? 'selected' : ''}>+1 до двох</option><option value="feat" ${c.mode === 'feat' ? 'selected' : ''}>${l === 19 ? 'Епічний дар (+1)' : 'Риса'}</option></select>
              ${c.mode === 'feat' ? `<select data-k="asi.${l}.feat"><option value="">— риса —</option>${(l === 19 ? FEATS.epic : FEATS.general).map((f) => `<option ${f === c.feat ? 'selected' : ''}>${f}</option>`).join('')}</select>${l === 19 ? abSelect(`asi.${l}.a`, c.a) : ''}`
                : `${abSelect(`asi.${l}.a`, c.a)}${c.mode === '11' ? abSelect(`asi.${l}.b`, c.b) : ''}`}</div>` : '';
          return `<div class="cb-lv ${l <= d.L ? 'have' : ''} ${l === d.L ? 'cur' : ''}"><b>${l}</b><div>
            ${fs.map(([n, t]) => `<span title="${esc(t)}">${esc(n)}</span>`).join(' · ')}${isAsi ? ` <span class="asi">${l === 19 ? 'Епічний дар' : 'Підвищення характеристик'}</span>` : ''}${asiUi}</div></div>`;
        }).join('')}</div>`;
      break;
    }
    case 'about':
      h = `<div class="row"><label>Ім'я<input data-k="name" data-text="1" value="${esc(s.name)}" placeholder="Напр. Арвен"></label><label class="shrink">Колір<input type="color" data-k="color" value="${esc(s.color)}"></label></div>
        <label>Світогляд<select data-k="alignment">${ALIGN.map((a) => `<option ${a === s.alignment ? 'selected' : ''}>${a}</option>`).join('')}</select></label>
        <label>Як виглядає (для ШІ-художника)<textarea rows="3" data-k="desc" data-text="1" placeholder="Напр.: молода ельфійка-лучниця в зеленому плащі">${esc(s.desc)}</textarea></label>
        <div class="row"><button data-act="paint">🎨 Намалювати портрет</button><label class="file btn">🖼️ Своя картинка<input type="file" accept="image/*" data-act="portrait-file"></label></div>
        <div id="cb-paint-status" class="note"></div>
        ${s.portrait ? `<div class="cb-portrait"><img src="${s.portrait}" alt=""><button data-act="portrait-clear">✖ Прибрати</button></div>` : ''}
        <label>Нотатки (історія, риси характеру, спорядження)<textarea rows="5" data-k="notes" data-text="1">${esc(s.notes)}</textarea></label>`;
      break;
  }
  ui.body.innerHTML = h;
  ui.nav.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.step === ui.step));
}

function renderSheet() {
  const s = ui.sheet, d = computeSheet(s);
  const roll = (f, label) => `data-roll="${esc(f)}" data-label="${esc(label)}"`;
  const slots = d.spells ? (d.spells.pact ? `${d.spells.pact.count} × ${d.spells.pact.level} рів. (договір)` : d.spells.slots.map((n, i) => `<span class="slot"><small>${i + 1}</small>${n}</span>`).join('')) : '';
  ui.sheetEl.innerHTML = `
    <div class="sh-head">${s.portrait ? `<img src="${s.portrait}" alt="">` : `<div class="sh-noimg">${d.C.icon}</div>`}
      <div><div class="sh-name">${esc(s.name || 'Безіменний герой')}</div>
      <div class="sh-sub">${d.C.name} ${d.L} (${d.L >= 3 ? d.C.subclass.name : 'підклас з 3 рів.'}) · ${esc(d.lineage?.name || d.S.name)} · ${d.B.name}${s.alignment ? ` · ${esc(s.alignment)}` : ''}</div></div></div>
    ${d.warn.length ? `<div class="sh-warn">⚠️ ${d.warn.map(esc).join('<br>⚠️ ')}</div>` : ''}
    <div class="sh-stats">
      <div><b>${d.ac}</b><small>КЗ</small></div><div><b>${d.hp}</b><small>Хіти</small></div>
      <div class="rollable" ${roll(`1d20${sign(d.init)}`, 'Ініціатива')}><b>${sign(d.init)}</b><small>Ініціатива</small></div>
      <div><b>${d.speed}</b><small>Швидкість</small></div><div><b>+${d.pb}</b><small>Майстерність</small></div><div><b>${d.passive}</b><small>Пас. уважн.</small></div>
    </div>
    <div class="sh-abil">${ABILITIES.map((a) => `<div class="rollable" ${roll(`1d20${sign(d.m[a.id])}`, `Перевірка: ${a.name}`)}><small>${a.short}</small><b>${sign(d.m[a.id])}</b><span>${d.ab[a.id]}</span></div>`).join('')}</div>
    <div class="sh-cols">
      <div><h4>Рятівні кидки</h4>${d.saves.map((v) => `<div class="sh-line rollable ${v.prof ? 'p' : ''}" ${roll(`1d20${sign(v.value)}`, `Рятівний кидок: ${AB[v.id].name}`)}><i>${v.prof ? '●' : '○'}</i>${AB[v.id].name}<b>${sign(v.value)}</b></div>`).join('')}
        <h4>Навички</h4>${d.skills.map((k) => `<div class="sh-line rollable ${k.prof ? 'p' : ''}" ${roll(`1d20${sign(k.value)}`, k.name)}><i>${k.exp ? '◆' : k.prof ? '●' : '○'}</i>${k.name} <small>${AB[k.ab].short}</small><b>${sign(k.value)}</b></div>`).join('')}</div>
      <div><h4>Атаки</h4>${d.attacks.map((a) => `<div class="sh-atk"><span class="rollable" ${roll(`1d20${sign(a.hit)}`, `Атака: ${a.name}`)}><b>${esc(a.name)}</b> ${sign(a.hit)}</span>
          <span class="rollable dmg" ${roll(a.dmgFormula, `Шкода: ${a.name}`)}>${a.dmg} ${a.type}</span>${a.props ? `<small>${a.props}${a.prof ? '' : ' · без володіння'}</small>` : ''}</div>`).join('')}
        <h4>Особливе</h4><div class="sh-table">${d.table.map(([k, v]) => `<div><small>${k}</small><b>${v}</b></div>`).join('')}${d.darkvision ? `<div><small>Темнозір</small><b>${d.darkvision} фт</b></div>` : ''}</div>
        ${d.spells ? `<h4>Чаклування (${AB[d.spells.ab].name})</h4><div class="sh-table"><div><small>Складність</small><b>${d.spells.dc}</b></div>
          <div class="rollable" ${roll(`1d20${sign(d.spells.attack)}`, 'Атака заклинанням')}><small>Атака</small><b>${sign(d.spells.attack)}</b></div>
          ${d.spells.cantrips ? `<div><small>Замовляння</small><b>${d.spells.cantrips}</b></div>` : ''}<div><small>Підготовлено</small><b>${d.spells.prepared}</b></div></div>
          <div class="sh-slots"><small>Комірки:</small> ${slots}</div>
          ${[...d.spells.cantripList, ...d.spells.preparedList].map((id) => SPELL[id]).map((x) => {
            const f = x.fx || {};
            const formula = spellFormula(x, d);
            return `<div class="sh-spell ${formula ? 'rollable' : ''}" ${formula ? roll(formula, x.name) : ''} title="${esc(x.desc)}"><small>${x.level || 'з'}</small> ${esc(x.name)}${x.conc ? ' 🔁' : ''}${formula ? ` <i>${formula.replace(/d/g, 'к')}</i>` : ''}${f.save ? ` <i>РК ${AB[f.save].short}</i>` : ''}</div>`;
          }).join('')}` : ''}
        <h4>Володіння</h4><p class="sh-p">Обладунки: ${d.C.armor}. Зброя: ${d.C.weapons}. Інструмент: ${d.B.tool}.</p>
      </div>
    </div>
    <h4>Особливості й риси</h4>
    <div class="sh-feats">${[...d.feats.map((f) => ({ level: f.level, name: f.name, desc: f.desc || '', src: f.origin ? 'Походження' : 'Риса' })),
      ...d.S.traits.map(([n, t]) => ({ level: 1, name: n, desc: t, src: d.S.name })), ...d.features]
      .map((f) => `<details><summary><small>${f.level}</small> ${esc(f.name)} <i>${esc(f.src)}</i></summary>${esc(f.desc)}</details>`).join('')}</div>
    ${s.notes ? `<h4>Нотатки</h4><p class="sh-p">${esc(s.notes).replace(/\n/g, '<br>')}</p>` : ''}
    <p class="sh-credit">${SRD_CREDIT}</p>`;
}

// Формула кидка заклинання найнижчого рівня (замовляння ростуть з рівнем персонажа)
export function spellFormula(x, d) {
  const f = x.fx || {};
  const base = f.dmg || f.heal;
  if (!base || /^\d+$/.test(base) && +base >= 999) return '';
  const mul = x.level === 0 && f.dmg && !f.beams ? 1 + [5, 11, 17].filter((l) => d.L >= l).length : 1;
  let out = base.replace(/(\d+)d(\d+)/, (m0, n, sd) => `${n * mul}d${sd}`);
  out = out.replace('mod', String(d.spells?.mod ?? 0)).replace('+-', '-');
  return out;
}

function setPath(obj, path, val) {
  const ks = path.split('.');
  let o = obj;
  for (let i = 0; i < ks.length - 1; i++) { o[ks[i]] ??= {}; o = o[ks[i]]; }
  o[ks.at(-1)] = val;
}

function changed(full = true) {
  if (full) renderStep();
  renderSheet();
  ui.dirty = true;
}

function onInput(e) {
  const el = e.target;
  const s = ui.sheet;
  if (el.dataset.list) {
    const arr = s[el.dataset.list] ||= [];
    const i = arr.indexOf(el.value);
    if (el.checked && i < 0) arr.push(el.value);
    if (!el.checked && i >= 0) arr.splice(i, 1);
    return changed();
  }
  const k = el.dataset.k;
  if (!k) return;
  if (k === '__spellQ') {
    ui.spellQ = el.value;
    const pos = el.selectionStart;
    renderStep();
    const ne = ui.body.querySelector('[data-k="__spellQ"]');
    ne?.focus();
    ne?.setSelectionRange(pos, pos);
    return;
  }
  let v = el.type === 'checkbox' ? el.checked : el.value;
  if (el.dataset.num) v = parseInt(v, 10) || 0;
  if (k.startsWith('customAbilities.')) { s.customAbilities = [...s.customAbilities]; }
  setPath(s, k, v);
  if (k === 'speciesId') { s.lineage = ''; s.speciesSkills = []; }
  if (k === 'bgId') { s.bgPlus2 = ''; s.bgPlus1 = ''; }
  if (k === 'method') s.base = v === 'standard' ? { str: 15, dex: 14, con: 13, int: 8, wis: 12, cha: 10 } : v === 'pointbuy' ? { str: 8, dex: 8, con: 8, int: 8, wis: 8, cha: 8 } : s.base;
  changed(!el.dataset.text && e.type !== 'input');
}

function levelNews(s, l) {
  const C = CLASSES[s.classId];
  const fs = [...(C.features[l] || []).filter(([n]) => n !== 'Особливість підкласу'), ...(C.subclass.features[l] || [])];
  const before = computeSheet({ ...s, level: l - 1 }), after = computeSheet(s);
  return `<b>🎉 ${C.name} ${l} рівня!</b> Хіти: ${before.hp} → ${after.hp}${after.pb !== before.pb ? `, бонус майстерності +${after.pb}` : ''}.<br>
    ${fs.map(([n, t]) => `• <b>${esc(n)}</b>${t ? ` — ${esc(t)}` : ''}`).join('<br>')}
    ${after.spells && JSON.stringify(after.spells.slots) !== JSON.stringify(before.spells?.slots) ? '<br>• Нові комірки заклинань' : ''}`;
}

async function onClick(e) {
  const s = ui.sheet;
  const set = e.target.closest('[data-set]');
  if (set) {
    s[set.dataset.set] = set.dataset.val;
    if (set.dataset.set === 'speciesId') { s.lineage = ''; s.speciesSkills = []; }
    if (set.dataset.set === 'classId') { s.classSkills = []; s.expertise = []; s.style = ''; s.style2 = ''; }
    if (set.dataset.set === 'bgId') { s.bgPlus2 = ''; s.bgPlus1 = ''; s.bgSkills = []; }
    return changed();
  }
  const r = e.target.closest('[data-roll]');
  if (r) return ui.opts.roll?.(r.dataset.roll, r.dataset.label, s.name);
  const st = e.target.closest('[data-step]');
  if (st) { ui.step = st.dataset.step; ui.levelNews = ''; return renderStep(); }
  const a = e.target.closest('[data-act]');
  if (!a) return;
  const act = a.dataset.act;
  if (act === 'pb') {
    const k = a.dataset.a, nv = Math.max(8, Math.min(15, s.base[k] + +a.dataset.d));
    s.base = { ...s.base, [k]: nv };
    return changed();
  }
  if (act === 'roll-abilities') {
    const r4 = () => { const d = Array.from({ length: 4 }, () => 1 + Math.floor(Math.random() * 6)).sort((x, y) => y - x); return d[0] + d[1] + d[2]; };
    s.base = Object.fromEntries(ABILITIES.map((ab) => [ab.id, r4()]));
    return changed();
  }
  if (act === 'levelup' && s.level < 20) { s.level++; ui.levelNews = levelNews(s, s.level); s.hp = null; return changed(); }
  if (act === 'leveldown' && s.level > 1) { s.level--; ui.levelNews = ''; s.hp = null; return changed(); }
  if (act === 'portrait-clear') { s.portrait = null; return changed(); }
  if (act === 'paint') {
    const status = (t) => { const el = document.getElementById('cb-paint-status'); if (el) el.textContent = t; };
    a.disabled = true;
    try {
      s.portrait = await ui.opts.paint({ name: `${s.name} ${computeSheet(s).S.name} ${CLASSES[s.classId].name}`, desc: s.desc || `${SPECIES[s.speciesId].name} ${CLASSES[s.classId].name}`, kind: 'hero' }, status);
      status('Готово ✨');
      changed();
    } catch (err) {
      status(`Не вдалося: ${err.message}`);
    } finally { a.disabled = false; }
    return;
  }
  if (act === 'save') return finish(true);
  if (act === 'close') return finish(false);
  if (act === 'place') { await finish(true); return ui?.opts.place?.(s); }
}

async function onFile(e) {
  if (e.target.dataset.act !== 'portrait-file') return;
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  try { ui.sheet.portrait = await ui.opts.imageFile(f); changed(); } catch { /* показує main */ }
}

async function finish(doSave) {
  if (!doSave && ui.dirty && !confirm('Закрити без збереження змін?')) return;
  if (doSave) await ui.opts.save?.(ui.sheet);
  ui.root.classList.add('hidden');
  document.body.classList.remove('cb-open');
  ui.opts.close?.();
}

// Відкрити конструктор. opts: { save(sheet), place(sheet), paint(info, status) → dataURL, imageFile(file) → dataURL, roll(formula, label), canPlace, placeLabel }
export function openBuilder(sheet, opts = {}) {
  if (!ui) {
    const root = document.createElement('div');
    root.id = 'cb-modal';
    root.className = 'hidden';
    root.innerHTML = `<div class="cb-win">
      <div class="cb-top"><b>🧙 Конструктор персонажа</b><span class="cb-sp"></span>
        <button data-act="place" class="cb-place"></button><button data-act="save" class="primary cb-save">💾 Зберегти</button><button data-act="close" title="Закрити">✖</button></div>
      <div class="cb-main"><nav class="cb-nav">${STEPS.map(([id, n]) => `<button data-step="${id}">${n}</button>`).join('')}</nav>
        <div class="cb-body"></div><div class="cb-sheet"></div></div></div>`;
    document.body.appendChild(root);
    ui = { root, nav: root.querySelector('.cb-nav'), body: root.querySelector('.cb-body'), sheetEl: root.querySelector('.cb-sheet') };
    root.addEventListener('click', onClick);
    root.addEventListener('change', (e) => { if (e.target.type === 'file') onFile(e); else if (!e.target.dataset.text) onInput(e); });
    root.addEventListener('input', (e) => { if (e.target.dataset.text || e.target.type === 'number') onInput(e); });
    root.addEventListener('keydown', (e) => { if (e.key === 'Escape') finish(false); e.stopPropagation(); });
  }
  ui.sheet = { ...newSheet(), ...structuredClone(sheet || {}) };
  ui.opts = opts;
  ui.dirty = !sheet;
  ui.levelNews = '';
  ui.step = sheet ? 'levels' : 'class';
  const pl = ui.root.querySelector('.cb-place');
  pl.textContent = opts.placeLabel || '🗺️ На карту';
  pl.classList.toggle('hidden', !opts.place);
  ui.root.classList.remove('hidden');
  document.body.classList.add('cb-open');
  renderStep();
  renderSheet();
}
