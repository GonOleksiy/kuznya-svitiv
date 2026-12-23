// 🧙 Конструктор персонажа: правила (розрахунки аркуша) і вікно з кроками та живим аркушем.
import {
  SRD_CREDIT, ABILITIES, AB, SKILLS, SPECIES, BACKGROUNDS, FEATS, FEAT_INFO, FIGHTING_STYLES, ARMOR, WEAPONS,
  CLASSES, FULL_SLOTS, PACT_SLOTS, ASI_LEVELS,
} from './srd.js';
import { revFromSheet } from './reverse.js';
import { openRevBuilder, revSheetToToken, revSummaryLine, revSheetHtml, revBuilderPortrait } from './revbuild.js';
import { GEAR, GEAR_CATS, RARITY } from './gear.js';
import { tr, lang } from './i18n.js';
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
    style: '', style2: '', asi: {}, armor: 'none', shield: false, weapons: [], items: [], hp: null, cantripIds: [], spellIds: [], multi: [],
  };
}

/* ================= Свій варіант ================= */
// Своя зброя й свій обладунок (крок «Спорядження»)
export const WEAPON_PROPS = ['легка', 'фехтувальна', 'метальна', 'універсальна', 'важка', 'дворучна', 'досяжна', 'перезаряджання'];
export const DMG_DICE = ['1', '1к4', '1к6', '1к8', '1к10', '1к12', '2к4', '2к6', '2к8', '3к6'];
export const WEAPON_DMG_TYPES = ['рубальна', 'колюча', 'дробильна', 'вогнем', 'холодом', 'блискавкою', 'громом', 'кислотою', 'отрутою', 'некротична', 'промениста', 'психічна', 'силова'];
const clampN = (v, lo, hi, def) => (v !== '' && v != null && Number.isFinite(+v) ? Math.max(lo, Math.min(hi, Math.round(+v))) : def);
export function customArmorOf(s) {
  const o = s.customArmor || {};
  const type = ['light', 'medium', 'heavy'].includes(o.type) ? o.type : 'light';
  const base = clampN(o.base, 10, 20, { light: 11, medium: 13, heavy: 16 }[type]);
  const typeName = { light: 'легкий', medium: 'середній', heavy: 'важкий' }[type];
  return { name: `${o.name?.trim() || 'Свій обладунок'} (${typeName})`, type, base, str: clampN(o.str, 0, 20, 0) || undefined, stealthDis: !!o.stealthDis, mine: true, bonus: clampN(o.bonus, 0, 3, 0) };
}
// Опис для ШІ-художника з усього аркуша; текст гравця (стиль, деталі) — першим, щоб мав найбільшу вагу
export function heroArtDesc(s, d) {
  const cls = d.cls.map((c) => {
    const C = c.primary ? d.C : CLASSES[c.id];
    return c.level >= 3 && C.subclass ? `${C.name} (${C.subclass.name})` : C.name;
  }).join(' і ');
  const age = d.L >= 11 ? 'легендарний ветеран' : d.L >= 5 ? 'досвідчений шукач пригод' : 'молодий шукач пригод';
  const armor = s.armor === 'custom' ? customArmorOf(s).name : s.armor && s.armor !== 'none' ? ARMOR[s.armor]?.name : '';
  const weapons = [...(s.weapons || []).map((id) => WEAPONS[id]?.name), ...customWeaponsOf(s).map((w) => w.name)].filter(Boolean).slice(0, 3);
  const magic = d.items.filter((g) => g.cat === 'magic' || g.cat === 'forge').map((g) => g.name).slice(0, 3);
  return [
    s.desc?.trim(),
    `${s.name ? `${s.name}, ` : ''}${d.lineage?.name || d.S.name}, ${cls}, ${age}`,
    `передісторія: ${d.B.name}`,
    s.alignment ? `світогляд: ${s.alignment}` : '',
    armor ? `обладунок: ${armor.replace(/ \(.*\)$/, '')}${s.shield ? ', щит' : ''}` : s.shield ? 'щит' : '',
    weapons.length ? `зброя: ${weapons.join(', ')}` : '',
    magic.length ? `чарівні речі: ${magic.join(', ')}` : '',
    // Нотатки (історія, характер) — коротко, щоб ШІ взяв звідти образ, а не переказував усю історію
    s.notes?.trim() ? `історія й характер: ${notesPlain(s.notes).trim().replace(/\s+/g, ' ').slice(0, 600)}` : '',
  ].filter(Boolean).join('. ');
}
export function customWeaponsOf(s) {
  return (s.customWeapons || []).map((o, i) => ({
    id: `cw${i}`, name: o.name?.trim() || 'Своя зброя', dmg: DMG_DICE.includes(o.dmg) ? o.dmg : '1к6', type: WEAPON_DMG_TYPES.includes(o.type) ? o.type : 'рубальна',
    cat: o.cat === 'martial' ? 'martial' : 'simple', range: o.range === 'ranged' ? 'ranged' : 'melee',
    props: (o.props || []).filter((p) => WEAPON_PROPS.includes(p)).join(', '), bonus: clampN(o.bonus, 0, 3, 0), mine: true,
  }));
}
// Рядки «Назва: опис» → риси; рядок без двокрапки — риса без назви
const parseTraits = (txt, dflt) => String(txt || '').split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
  const i = l.indexOf(':');
  return i > 0 && i < 40 ? [l.slice(0, i).trim(), l.slice(i + 1).trim()] : [dflt, l];
});
export function speciesOf(s) {
  if (s.speciesId !== 'custom') return SPECIES[s.speciesId] || SPECIES.human;
  const o = s.custom?.sp || {};
  return {
    name: o.name?.trim() || 'Власний вид', icon: '✏️', size: o.size || 'Середній', speed: +o.speed || 30, darkvision: +o.darkvision || 0,
    skillAny: o.skill ? 1 : 0, traits: parseTraits(o.traits, 'Риса виду'),
  };
}
function classOf(s, id) {
  const C = CLASSES[id];
  const o = s.custom?.cls;
  if (id !== s.classId || !o?.on) return C;
  return { ...C, name: o.name?.trim() || `Свій клас (${C.name})`, icon: '✏️', mine: true };
}
function bgOf(s) {
  const B = BACKGROUNDS[s.bgId] || BACKGROUNDS.custom;
  if (B !== BACKGROUNDS.custom) return B;
  const o = s.custom?.bg || {};
  return { ...B, name: o.name?.trim() || B.name, tool: o.tool?.trim() || B.tool, feat: o.feat ? [o.feat, 'Риса походження на вибір.'] : B.feat };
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

/* ----- Мультиклас (SRD 5.2) ----- */
// Передумова: 13 у головній характеристиці кожного класу (групи — «і», всередині групи — «або»)
export const MC_PREREQ = {
  barbarian: [['str']], bard: [['cha']], cleric: [['wis']], druid: [['wis']], fighter: [['str', 'dex']], monk: [['dex'], ['wis']],
  paladin: [['str'], ['cha']], ranger: [['dex'], ['wis']], rogue: [['dex']], sorcerer: [['cha']], warlock: [['cha']], wizard: [['int']],
  runecarver: [['str', 'dex'], ['int']], alchemist: [['int']], stargazer: [['wis']],
  shadowweaver: [['dex'], ['int']], beastheart: [['str'], ['con']], bellwarden: [['cha']], fatecard: [['dex'], ['cha']], bannerlord: [['str'], ['cha']],
  myrmidon: [['str'], ['con']], pythia: [['wis']], filid: [['cha']], runosinger: [['cha']], haruspex: [['int'], ['str', 'dex']], harakternyk: [['dex'], ['wis']], bogatyr: [['str'], ['con']], volkhv: [['wis']], tengri: [['wis']], steparcher: [['dex'], ['wis']], ifareader: [['wis']], ironsmith: [['str'], ['int']], mana: [['wis']], wayfinder: [['dex'], ['wis']], pahlavan: [['str'], ['con']], firekeeper: [['wis']], ashipu: [['int']], chaski: [['dex'], ['wis']], mudang: [['cha']], djinnbinder: [['cha']],
  xia: [['dex'], ['wis']], mantrik: [['wis']], griot: [['cha']], redwalker: [['dex'], ['wis', 'con']], frostwarden: [['con'], ['wis']], duatkeeper: [['int']], jaguar: [['str'], ['dex']], seidr: [['wis']],
  onmyoji: [['int']], kazeblade: [['dex'], ['wis']], tidecaller: [['wis'], ['str', 'con']], puppeteer: [['int'], ['dex']], bloodmage: [['con'], ['cha']], dreamwalker: [['wis']], chronomancer: [['int']], onislayer: [['str'], ['wis']],
};
// Що дає клас, узятий не першим
export const MC_GAINS = {
  barbarian: { shield: true, martial: true, text: 'щити, бойова зброя' },
  bard: { armor: ['light'], skill: 'any', text: 'легкі обладунки, 1 будь-яка навичка, 1 музичний інструмент' },
  cleric: { armor: ['light', 'medium'], shield: true, text: 'легкі й середні обладунки, щити' },
  druid: { armor: ['light'], shield: true, text: 'легкі обладунки, щити' },
  fighter: { armor: ['light', 'medium'], shield: true, martial: true, text: 'легкі й середні обладунки, щити, бойова зброя' },
  monk: { text: 'нічого додаткового' },
  paladin: { armor: ['light', 'medium'], shield: true, martial: true, text: 'легкі й середні обладунки, щити, бойова зброя' },
  ranger: { armor: ['light', 'medium'], shield: true, martial: true, skill: 'class', text: 'легкі й середні обладунки, щити, бойова зброя, 1 навичка слідопита' },
  rogue: { armor: ['light'], skill: 'class', text: 'легкі обладунки, 1 навичка пройдисвіта, злодійські інструменти' },
  sorcerer: { text: 'нічого додаткового' },
  warlock: { armor: ['light'], text: 'легкі обладунки' },
  wizard: { text: 'нічого додаткового' },
  runecarver: { armor: ['light', 'medium'], shield: true, martial: true, text: 'легкі й середні обладунки, щити, бойова зброя' },
  alchemist: { armor: ['light'], skill: 'class', text: 'легкі обладунки, 1 навичка алхіміка, інструменти алхіміка' },
  stargazer: { armor: ['light'], text: 'легкі обладунки' },
  shadowweaver: { armor: ['light'], skill: 'class', text: 'легкі обладунки, 1 навичка тіньоплета' },
  beastheart: { armor: ['light', 'medium'], shield: true, martial: true, text: 'легкі й середні обладунки, щити, бойова зброя' },
  bellwarden: { armor: ['light'], shield: true, text: 'легкі обладунки, щити' },
  fatecard: { armor: ['light'], skill: 'class', text: 'легкі обладунки, 1 навичка картяра' },
  bannerlord: { armor: ['light', 'medium'], shield: true, martial: true, text: 'легкі й середні обладунки, щити, бойова зброя' },
  myrmidon: { armor: ['light', 'medium'], shield: true, martial: true, text: 'легкі й середні обладунки, щити, бойова зброя' },
  pythia: { armor: ['light'], text: 'легкі обладунки' },
  filid: { armor: ['light'], text: 'легкі обладунки' },
  runosinger: { armor: ['light'], text: 'легкі обладунки' },
  haruspex: { armor: ['light'], martial: true, text: 'легкі обладунки, бойова зброя' },
  harakternyk: { armor: ['light'], martial: true, text: 'легкі обладунки, бойова зброя' },
  bogatyr: { armor: ['light', 'medium'], shield: true, martial: true, text: 'легкі й середні обладунки, щити, бойова зброя' },
  volkhv: { armor: ['light'], text: 'легкі обладунки' },
  tengri: { armor: ['light'], text: 'легкі обладунки' },
  steparcher: { armor: ['light', 'medium'], martial: true, text: 'легкі обладунки, бойова зброя' },
  ifareader: { armor: ['light'], text: 'легкі обладунки' },
  ironsmith: { armor: ['light', 'medium'], shield: true, martial: true, text: 'легкі й середні обладунки, щити, бойова зброя' },
  mana: { armor: ['light', 'medium'], shield: true, text: 'легкі й середні обладунки, щити' },
  wayfinder: { martial: true, text: 'легкі обладунки, бойова зброя' },
  pahlavan: { armor: ['light', 'medium'], martial: true, text: 'легкі обладунки, бойова зброя' },
  firekeeper: { armor: ['light', 'medium'], shield: true, text: 'легкі й середні обладунки, щити' },
  ashipu: { armor: ['light'], text: 'легкі обладунки' },
  chaski: { armor: ['light'], martial: true, text: 'легкі обладунки, бойова зброя' },
  mudang: { armor: ['light'], text: 'легкі обладунки' },
  djinnbinder: { text: 'нічого додаткового' },
  xia: { martial: true, text: 'легкі обладунки, бойова зброя' },
  mantrik: { armor: ['light'], text: 'легкі обладунки' },
  griot: { armor: ['light'], text: 'легкі обладунки' },
  redwalker: { armor: ['light', 'medium'], martial: true, text: 'легкі обладунки, бойова зброя' },
  frostwarden: { armor: ['light', 'medium'], shield: true, martial: true, text: 'легкі й середні обладунки, щити, бойова зброя' },
  duatkeeper: { armor: ['light'], text: 'легкі обладунки' },
  jaguar: { shield: true, martial: true, text: 'легкі обладунки, бойова зброя' },
  seidr: { armor: ['light'], text: 'легкі обладунки' },
  onmyoji: { text: 'нічого додаткового' },
  kazeblade: { armor: ['light'], martial: true, text: 'легкі обладунки, бойова зброя' },
  tidecaller: { armor: ['light', 'medium'], shield: true, text: 'легкі й середні обладунки, щити' },
  puppeteer: { armor: ['light'], text: 'легкі обладунки, інструменти лялькаря' },
  bloodmage: { armor: ['light'], text: 'легкі обладунки' },
  dreamwalker: { armor: ['light'], text: 'легкі обладунки' },
  chronomancer: { text: 'нічого додаткового' },
  onislayer: { armor: ['light', 'medium'], shield: true, martial: true, text: 'легкі й середні обладунки, щити, бойова зброя' },
};
export const prereqText = (id) => `${(MC_PREREQ[id] || []).map((g) => g.map((a) => AB[a].name).join(' або ')).join(' і ')} 13`;
export const meetsPrereq = (id, ab) => (MC_PREREQ[id] || []).every((g) => g.some((a) => (ab[a] || 0) >= 13));

// Класи персонажа: перший (s.classId) + додаткові (s.multi). s.level — загальний рівень персонажа.
export function classLevels(s) {
  const multi = (s.multi || []).map((m, mi) => ({ m, mi })).filter(({ m }) => CLASSES[m.id] && m.id !== s.classId && m.level > 0);
  const extra = multi.reduce((t, { m }) => t + m.level, 0);
  const pl = Math.max(1, Math.min(20, (s.level | 0 || 1)) - extra);
  return [
    { id: s.classId in CLASSES ? s.classId : 'fighter', level: pl, primary: true, ref: s, mi: -1 },
    ...multi.map(({ m, mi }) => ({ id: m.id, level: m.level, ref: m, mi })),
  ];
}
const asiOf = (s, c, lvl) => (c.primary ? s.asi?.[lvl] : s.asi?.[c.id]?.[lvl]) || {};
export const asiKey = (c, lvl) => (c.primary ? `asi.${lvl}` : `asi.${c.id}.${lvl}`);

// Рівень заклинань, доступний класу як «одному» (для вибору заклинань)
function classSpellMax(Cc, id, cl) {
  if (Cc.caster === 'full') return FULL_SLOTS[cl - 1].length;
  if (Cc.caster === 'half') return FULL_SLOTS[Math.ceil(cl / 2) - 1].length;
  let mx = PACT_SLOTS(cl).level;
  if (id === 'warlock') mx = Math.max(mx, [[11, 6], [13, 7], [15, 8], [17, 9]].filter(([at]) => cl >= at).map(([, v]) => v).pop() || 0);
  return mx;
}

export function computeSheet(s) {
  const cls = classLevels(s);
  const C = classOf(s, cls[0].id);
  const S = speciesOf(s);
  const B = bgOf(s);
  const L = Math.min(20, cls.reduce((t, c) => t + c.level, 0));
  const lvOf = (id) => cls.find((c) => c.id === id)?.level || 0;
  const multi = cls.length > 1;
  const pb = profBonus(L);
  const lin = S.lineages?.[s.lineage];
  const warn = [];
  // t — текст, step — крок конструктора, f — CSS-селектор поля, яке треба змінити
  const W = (t, step, f = '', extra = {}) => warn.push({ t, step, f, ...extra });
  const sorcSub = lvOf('sorcerer') >= 3;

  // Характеристики
  const ab = {};
  const bonus = bgBonus(s);
  for (const a of ABILITIES) ab[a.id] = (s.base?.[a.id] ?? 10) + (bonus[a.id] || 0);
  const feats = [];
  for (const c of cls) {
    for (const lvl of asiLevels(c.id, c.level)) {
      const o = asiOf(s, c, lvl);
      const cap = lvl === 19 ? 30 : 20;
      const where = multi ? `${CLASSES[c.id].name} ${lvl}` : `Рівень ${lvl}`;
      const ak = asiKey(c, lvl);
      if (o.mode === 'feat') {
        if (o.feat) feats.push({ name: o.feat, desc: FEAT_INFO[o.feat], level: lvl });
        if (lvl === 19 && o.a) ab[o.a] = Math.min(cap, ab[o.a] + 1);
        if (!o.feat) W(`${where}: обери рису`, 'levels', `[data-k="${ak}.feat"]`);
      } else if (o.mode === '11') {
        if (o.a) ab[o.a] = Math.min(cap, ab[o.a] + 1);
        if (o.b && o.b !== o.a) ab[o.b] = Math.min(cap, ab[o.b] + 1);
        if (!o.a || !o.b || o.a === o.b) W(`${where}: обери дві різні характеристики`, 'levels', `[data-k="${ak}.${o.a ? 'b' : 'a'}"]`);
      } else {
        if (o.a) ab[o.a] = Math.min(cap, ab[o.a] + 2);
        else W(`${where}: обери, яку характеристику підвищити`, 'levels', `[data-k="${ak}.a"]`);
      }
    }
  }
  if (lvOf('barbarian') >= 20) { ab.str = Math.min(25, ab.str + 4); ab.con = Math.min(25, ab.con + 4); }
  if (lvOf('monk') >= 20) { ab.dex = Math.min(25, ab.dex + 4); ab.wis = Math.min(25, ab.wis + 4); }
  // Речі з рюкзака: чарівні предмети можуть піднімати характеристики, КЗ, рятівні кидки, швидкість
  const items = (s.items || []).map((id) => GEAR[id]).filter(Boolean);
  const fx = (k) => items.reduce((t, it) => t + (it.fx?.[k] || 0), 0);
  for (const it of items) for (const [a, v] of Object.entries(it.fx?.set || {})) ab[a] = Math.max(ab[a], v);
  const m = Object.fromEntries(ABILITIES.map((a) => [a.id, mod(ab[a.id])]));
  if (multi) for (const c of cls) if (!meetsPrereq(c.id, ab)) W(`Мультиклас: для класу «${CLASSES[c.id].name}» потрібно ${prereqText(c.id)}`, 'abilities', '.cb-abil');

  // Риси походження
  feats.unshift({ name: B.feat[0], desc: B.feat[1], level: 1, origin: true });
  if (s.speciesId === 'human' && s.humanFeat) feats.unshift({ name: s.humanFeat, desc: FEAT_INFO[s.humanFeat], level: 1, origin: true });
  const hasFeat = (n) => feats.some((f) => f.name.startsWith(n));

  // Володіння: перший клас повністю, додаткові — за таблицею мультикласу
  const armorTypes = new Set(C.armorTypes || []);
  let shieldOk = !!C.shield, martial = !!C.martial;
  const gainTexts = [];
  for (const c of cls.slice(1)) {
    const g = MC_GAINS[c.id] || {};
    (g.armor || []).forEach((a) => armorTypes.add(a));
    if (g.shield) shieldOk = true;
    if (g.martial) martial = true;
    gainTexts.push(`${CLASSES[c.id].name}: ${g.text}`);
  }

  // Навички
  const prof = new Set();
  const bgSkills = B.skills || (s.bgSkills || []).slice(0, 2);
  bgSkills.forEach((k) => prof.add(k));
  if (!B.skills && (s.bgSkills || []).length < 2) W('Обери 2 навички передісторії', 'bg', '[data-list="bgSkills"]');
  const clsSkills = (s.classSkills || []).filter((k) => C.skills.from.includes(k)).slice(0, C.skills.n);
  clsSkills.forEach((k) => prof.add(k));
  if (clsSkills.length < C.skills.n) W(`Обери ще ${C.skills.n - clsSkills.length} навич. класу`, 'skills', '[data-list="classSkills"]');
  if (S.lineages && !lin) W(S === SPECIES.dragonborn ? 'Обери драконячого предка' : 'Обери родовід', 'species', '[data-k="lineage"]');
  if (s.bgMode !== '111' && (!s.bgPlus2 || !s.bgPlus1)) W('Обери, які характеристики підвищує передісторія', 'bg', `[data-k="${s.bgPlus2 ? 'bgPlus1' : 'bgPlus2'}"]`);
  const spNeed = S.skillAny || S.skillFrom?.n || 0;
  (s.speciesSkills || []).slice(0, spNeed).forEach((k) => prof.add(k));
  if ((s.speciesSkills || []).length < spNeed) W('Обери навичку від виду', 'species', '[data-list="speciesSkills"]');
  const mcSkills = [];
  for (const c of cls.slice(1)) {
    const g = MC_GAINS[c.id] || {};
    if (!g.skill) continue;
    const from = g.skill === 'any' ? Object.keys(SKILLS) : CLASSES[c.id].skills.from;
    const pickd = (c.ref.skills || []).filter((k) => from.includes(k)).slice(0, 1);
    pickd.forEach((k) => prof.add(k));
    mcSkills.push({ c, from, picked: pickd });
    if (!pickd.length) W(`Мультиклас (${CLASSES[c.id].name}): обери 1 навичку`, 'skills', `[data-list="multi.${c.mi}.skills"]`);
  }
  let expN = 0;
  for (const c of cls) for (const [at, n] of Object.entries(CLASSES[c.id].expertise || {})) if (c.level >= +at) expN += n;
  if (lvOf('wizard') >= 2) expN += 1;
  const expertise = new Set((s.expertise || []).filter((k) => prof.has(k)).slice(0, expN));
  if (expertise.size < expN) W(`Обери ще ${expN - expertise.size} навич. з експертністю`, 'skills', '[data-list="expertise"]');
  const jack = lvOf('bard') >= 2;
  const skills = Object.entries(SKILLS).map(([id, sk]) => {
    const p = prof.has(id), e = expertise.has(id);
    const v = m[sk.ab] + (e ? pb * 2 : p ? pb : jack ? Math.floor(pb / 2) : 0);
    return { id, name: sk.name, ab: sk.ab, prof: p, exp: e, value: v };
  });

  // Рятівні кидки — лише від першого класу
  const saveProf = new Set(C.saves);
  if (lvOf('monk') >= 14) ABILITIES.forEach((a) => saveProf.add(a.id));
  if (lvOf('rogue') >= 15) { saveProf.add('wis'); saveProf.add('cha'); }
  const saves = ABILITIES.map((a) => ({ id: a.id, prof: saveProf.has(a.id), value: m[a.id] + (saveProf.has(a.id) ? pb : 0) + fx('save') }));

  // Хіти: максимум кубика лише на 1 рівні першого класу, далі — середнє кожного класу
  let hp = C.hd + m.con + (cls[0].level - 1) * (C.hd / 2 + 1 + m.con);
  for (const c of cls.slice(1)) hp += c.level * (CLASSES[c.id].hd / 2 + 1 + m.con);
  if (S.hpPerLevel) hp += S.hpPerLevel * L;
  if (hasFeat('Залізне здоров')) hp += 2 * L;
  if (sorcSub) hp += lvOf('sorcerer'); // драконяча стійкість
  hp = Math.max(L, hp);
  const hitDice = cls.map((c) => `${c.level}к${CLASSES[c.id].hd}`).join(' + ');

  // Клас захисту
  const armor = s.armor === 'custom' ? customArmorOf(s) : ARMOR[s.armor] || ARMOR.none;
  const armorOk = armor.type === 'none' || armorTypes.has(armor.type);
  if (!armorOk) W(`Немає володіння: ${armor.name}`, 'gear', '[data-k="armor"]');
  if (s.shield && !shieldOk) W('Немає володіння щитом', 'gear', '[data-k="shield"]');
  if (armor.str && ab.str < armor.str) W(`${armor.name}: потрібна Сила ${armor.str} (−10 фт швидкості)`, 'gear', '[data-k="armor"]');
  let ac;
  if (armor.type === 'none') {
    ac = 10 + m.dex;
    if (lvOf('barbarian')) ac = Math.max(ac, 10 + m.dex + m.con);
    if (lvOf('monk') && !s.shield) ac = Math.max(ac, 10 + m.dex + m.wis);
    if (sorcSub) ac = Math.max(ac, 10 + m.dex + m.cha);
    if (S.natAc) ac = Math.max(ac, S.natAc + m.dex);
    if (lvOf('beastheart')) ac = Math.max(ac, 10 + m.dex + m.con); // дика шкіра звіродуха (щит дозволено)
  } else {
    ac = armor.base + (armor.type === 'light' ? m.dex : armor.type === 'medium' ? Math.min(2, m.dex) : 0);
  }
  if (s.shield) ac += 2;
  ac += armor.bonus || 0;
  ac += fx('ac') + (armor.type === 'none' && !s.shield ? fx('noArmorAc') : 0);
  const styleCls = cls.find((c) => CLASSES[c.id].style && c.level >= CLASSES[c.id].style);
  const hasStyle = !!styleCls;
  const styles = [s.style, lvOf('fighter') >= 7 ? s.style2 : ''].filter(Boolean);
  if (hasStyle && !s.style) W('Обери бойовий стиль', 'class', '[data-k="style"]');
  if (hasStyle && styles.includes('defense') && armor.type !== 'none') ac += 1;

  // Швидкість та ініціатива
  let speed = lin?.speed || S.speed;
  if (lvOf('barbarian') >= 5 && armor.type !== 'heavy') speed += 10;
  const ml = lvOf('monk');
  if (ml >= 2 && armor.type === 'none' && !s.shield) speed += [10, 15, 20, 25, 30][[2, 6, 10, 14, 18].filter((x) => ml >= x).length - 1];
  if (lvOf('ranger') >= 6) speed += 10;
  if (hasFeat('Швидконогий')) speed += 10;
  speed += fx('speed');
  if (armor.str && ab.str < armor.str && s.speciesId !== 'stonekin') speed -= 10; // гранітнику важкий обладунок не заважає
  const init = m.dex + (hasFeat('Пильність') ? pb : 0) + fx('init');
  let darkvision = lin?.darkvision || S.darkvision;
  if (hasFeat('Нічне око')) darkvision = darkvision ? darkvision + 30 : 60;

  // Атаки
  const weaponProf = (w) => w.cat === 'simple' || martial
    || (lvOf('rogue') && /фехтувальна|легка/.test(w.props))
    || (ml && /легка/.test(w.props))
    || (lvOf('shadowweaver') && /^(whip|shortsword|handCrossbow)$/.test(w.id))
    || (lvOf('fatecard') && /^(rapier|shortsword|handCrossbow)$/.test(w.id));
  const attacks = [...(s.weapons || []).map((id) => WEAPONS[id] && { ...WEAPONS[id], id }).filter(Boolean), ...customWeaponsOf(s)].map((w) => {
    const fin = /фехтувальна/.test(w.props) || (ml && w.range === 'melee');
    const a = w.range === 'ranged' ? 'dex' : fin ? (m.dex > m.str ? 'dex' : 'str') : 'str';
    const p = weaponProf(w);
    const dm = m[a] + (w.bonus || 0);
    let hit = m[a] + (p ? pb : 0) + (w.bonus || 0);
    if (w.range === 'ranged' && hasStyle && styles.includes('archery')) hit += 2;
    return { name: w.bonus ? `${w.name} +${w.bonus}` : w.name, hit, dmg: `${w.dmg}${dm ? sign(dm) : ''}`, dmgFormula: `${w.dmg.replace('к', 'd')}${dm ? sign(dm) : ''}`, type: w.type, props: [w.props, w.vers ? `універсальна ${w.vers}` : ''].filter(Boolean).join(', '), prof: p, ranged: w.range === 'ranged' };
  });
  const unarmedDie = ml ? `1к${[6, 8, 10, 12][[1, 5, 11, 17].filter((x) => ml >= x).length - 1]}` : '1';
  const ua = ml ? Math.max(m.str, m.dex) : m.str;
  attacks.push({ name: 'Удар без зброї', hit: ua + pb, dmg: unarmedDie === '1' ? `${Math.max(1, 1 + ua)}` : `${unarmedDie}${ua ? sign(ua) : ''}`, dmgFormula: unarmedDie === '1' ? `${Math.max(1, 1 + ua)}` : `${unarmedDie.replace('к', 'd')}${ua ? sign(ua) : ''}`, type: 'дробильна', props: '', prof: true });

  // Чаклування: кожен клас — свої заклинання й характеристика; комірки — спільні (рівень заклинателя)
  let spells = null;
  const casters = cls.filter((c) => CLASSES[c.id].caster);
  if (casters.length) {
    let casterLevel = 0;
    let pact = null;
    const sc = casters.map((c, ci) => {
      const Cc = CLASSES[c.id], cm = m[Cc.castAb], cl = c.level;
      if (Cc.caster === 'full') casterLevel += cl;
      else if (Cc.caster === 'half') casterLevel += Math.ceil(cl / 2);
      else pact = PACT_SLOTS(cl);
      const maxLevel = classSpellMax(Cc, c.id, cl);
      const avail = new Set(spellsForClass(c.id).filter((x) => x.level <= maxLevel).map((x) => x.id));
      const cantrips = Cc.cantrips ? Cc.cantrips(cl) : 0;
      const prepared = Cc.prepared(cl);
      const cantripList = (c.ref.cantripIds || []).filter((id) => avail.has(id) && SPELL[id].level === 0).slice(0, cantrips);
      const preparedList = (c.ref.spellIds || []).filter((id) => avail.has(id) && SPELL[id].level > 0).slice(0, prepared);
      const who = multi ? ` (${Cc.name})` : '';
      if (cantripList.length < cantrips) W(`Обери ще ${cantrips - cantripList.length} замовлянь${who}`, 'spells', '[data-list$="cantripIds"]', { sc: ci });
      if (preparedList.length < prepared) W(`Можна підготувати ще ${prepared - preparedList.length} заклинань${who}`, 'spells', '[data-list$="spellIds"]', { sc: ci });
      return { id: c.id, mi: c.mi, name: Cc.name, icon: Cc.icon, level: cl, ab: Cc.castAb, mod: cm, dc: 8 + pb + cm, attack: pb + cm, cantrips, prepared, maxLevel, cantripList, preparedList, pact: Cc.caster === 'pact' };
    });
    const slots = casterLevel ? FULL_SLOTS[Math.min(20, casterLevel) - 1] : [];
    const first = sc[0];
    const uniq = (a) => [...new Set(a)];
    spells = {
      classes: sc, ab: first.ab, mod: first.mod, dc: first.dc, attack: first.attack,
      cantrips: sc.reduce((t, x) => t + x.cantrips, 0), prepared: sc.reduce((t, x) => t + x.prepared, 0),
      slots, pact, casterLevel, maxLevel: Math.max(...sc.map((x) => x.maxLevel)),
      cantripList: uniq(sc.flatMap((x) => x.cantripList)), preparedList: uniq(sc.flatMap((x) => x.preparedList)),
    };
  }

  // Особливості кожного класу до його рівня
  const features = [];
  for (const c of cls) {
    const Cc = CLASSES[c.id];
    for (let l = 1; l <= c.level; l++) {
      for (const [n, d] of Cc.features[l] || []) {
        if (n === 'Особливість підкласу') continue;
        features.push({ level: l, name: n, desc: d, src: (c.primary ? C : Cc).name });
      }
      for (const [n, d] of Cc.subclass.features[l] || []) features.push({ level: l, name: n, desc: d, src: Cc.subclass.name });
    }
  }
  if (C.mine) for (const [n, t] of parseTraits(s.custom.cls.notes, 'Особливість')) features.push({ level: 1, name: n, desc: t, src: C.name });
  if (hasStyle && s.style) features.push({ level: CLASSES[styleCls.id].style, name: `Бойовий стиль: ${FIGHTING_STYLES[s.style][0]}`, desc: FIGHTING_STYLES[s.style][1], src: CLASSES[styleCls.id].name });
  if (styles[1]) features.push({ level: 7, name: `Бойовий стиль: ${FIGHTING_STYLES[styles[1]][0]}`, desc: FIGHTING_STYLES[styles[1]][1], src: CLASSES.fighter.subclass.name });

  const table = cls.flatMap((c) => CLASSES[c.id].table(c.level).map(([k, v]) => [multi ? `${CLASSES[c.id].icon} ${k}` : k, v]));
  return {
    C, S, B, L, pb, ab, m, saves, skills, hp, ac, speed, init, darkvision, attacks, spells, features, feats, warn, items,
    lineage: lin, size: S.size, passive: 10 + skills.find((k) => k.id === 'perception').value,
    table, expN, spNeed, cls, multi, lvOf, mcSkills, gainTexts, hitDice, hasStyle, styleCls,
  };
}

export function sheetSummary(s) {
  if (s.mode === 'reverse') return revSummaryLine(s);
  const S = speciesOf(s);
  return `${classLevels(s).map((c) => `${(c.primary ? classOf(s, c.id) : CLASSES[c.id])?.name || ''} ${c.level}`).join(' / ')} · ${S?.lineages?.[s.lineage]?.name || S?.name || ''}`;
}

// Фігурка для карти з аркуша
const CLASS_ICON = { myrmidon: 'warrior', pythia: 'cleric', filid: 'bard', runosinger: 'bard', haruspex: 'noble', harakternyk: 'warrior', bogatyr: 'warrior', volkhv: 'cleric', tengri: 'wizard', steparcher: 'elf', ifareader: 'cleric', ironsmith: 'warrior', mana: 'cleric', wayfinder: 'elf', pahlavan: 'warrior', firekeeper: 'cleric', ashipu: 'wizard', chaski: 'rogue', mudang: 'bard', djinnbinder: 'noble', xia: 'rogue', mantrik: 'cleric', griot: 'bard', redwalker: 'elf', frostwarden: 'warrior', duatkeeper: 'cleric', jaguar: 'warrior', seidr: 'wizard', onmyoji: 'wizard', kazeblade: 'rogue', tidecaller: 'elf', puppeteer: 'bard', bloodmage: 'wizard', dreamwalker: 'wizard', chronomancer: 'wizard', onislayer: 'warrior', shadowweaver: 'rogue', beastheart: 'warrior', bellwarden: 'cleric', fatecard: 'rogue', bannerlord: 'noble', runecarver: 'warrior', alchemist: 'rogue', stargazer: 'wizard', barbarian: 'warrior', bard: 'bard', cleric: 'cleric', druid: 'elf', fighter: 'warrior', monk: 'rogue', paladin: 'noble', ranger: 'elf', rogue: 'rogue', sorcerer: 'wizard', warlock: 'wizard', wizard: 'wizard' };
export function sheetToToken(s) {
  if (s.mode === 'reverse') return revSheetToToken(s, sheetSnapshot(s));
  const d = computeSheet(s);
  let spellSrc = null;
  if (d.spells && d.spells.classes.length > 1) {
    spellSrc = {};
    for (const c of d.spells.classes) for (const id of [...c.cantripList, ...c.preparedList]) spellSrc[id] ??= [c.dc, c.attack, c.mod];
  }
  return {
    name: s.name || `${d.C.name}`, kind: 'hero', icon: CLASS_ICON[s.classId] || 'warrior', color: s.color || '#3d7bd9',
    size: d.size === 'Малий' ? 'small' : 'medium', maxHp: d.hp, initBonus: d.init, desc: s.desc || '', img: s.portrait || null, sheetId: s.id, cls: s.classId, sheet: sheetSnapshot(s),
    // Для столу: темнозір (туман війни), кубики хітів і Статура (короткий відпочинок), рятівний кидок Статури (концентрація)
    speed: d.speed, dv: d.darkvision || 0, hd: d.cls.map((c) => [c.level, CLASSES[c.id].hd]), conMod: d.m.con, conSave: d.saves.find((x) => x.id === 'con')?.value ?? d.m.con,
    ...revFromSheet(d),
    ...(s.rev ? { rv: structuredClone(s.rev) } : {}),
    ...(d.spells ? {
      spells: [...d.spells.cantripList, ...d.spells.preparedList], spellDC: d.spells.dc, spellAtk: d.spells.attack, castMod: d.spells.mod,
      charLevel: d.L, slotsMax: d.spells.slots.length ? d.spells.slots : null, pact: d.spells.pact, spellSrc,
    } : { charLevel: d.L, spells: null, slotsMax: null, pact: null, spellSrc: null }),
  };
}

/* ================= Аркуш для інших гравців (лише читання) ================= */
// Копія аркуша без портрета (портрет і так їде з фігуркою) — її бачать інші гравці в кімнаті
export function sheetSnapshot(s) {
  const { portrait, ...rest } = s;
  const snap = structuredClone(rest);
  return JSON.stringify(snap).length < 120000 ? snap : null;
}
// Аркуш, що прийшов від іншого гравця: лише прості дані, без розмітки в рядках, обмежений розмір
export function cleanSheet(v) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  let n = 0;
  const walk = (x, depth) => {
    if (++n > 6000 || depth > 8) return null;
    if (typeof x === 'string') return x.slice(0, 4000).replace(/[<>"\x60&]/g, (c) => ({ '<': '‹', '>': '›', '"': '”', '\x60': 'ˋ', '&': '＆' }[c]));
    if (typeof x === 'number') return Number.isFinite(x) ? x : 0;
    if (typeof x === 'boolean' || x == null) return x ?? null;
    if (Array.isArray(x)) return x.slice(0, 200).map((y) => walk(y, depth + 1));
    if (typeof x === 'object') {
      const o = {};
      for (const [k, y] of Object.entries(x).slice(0, 200)) if (/^[\w.-]{1,40}$/.test(k) && k !== '__proto__' && k !== 'constructor' && k !== 'prototype') o[k] = walk(y, depth + 1);
      return o;
    }
    return null;
  };
  const out = walk(v, 0);
  if (!out || n > 6000) return null;
  out.portrait = null;
  // Аркуш «Реверсу» має свою будову — перевіряємо, що він малюється, а не рахується за правилами D&D
  try { if (out.mode === 'reverse') revSheetHtml(out, false); else computeSheet({ ...newSheet(), ...out }); } catch { return null; }
  return out;
}
// Вікно з чужим аркушем: усе видно, нічого не змінюється
export function openSheetView(sheet, { img = null, owner = '' } = {}) {
  document.querySelector('.shv-wrap')?.remove();
  const s = { ...newSheet(), ...sheet, portrait: null };
  let html;
  try { html = sheet.mode === 'reverse' ? revSheetHtml(sheet, false) : sheetHtml(s); } catch { html = '<p class="note">Аркуш не вдалося прочитати</p>'; }
  const w = document.createElement('div');
  w.className = 'shv-wrap';
  w.innerHTML = `<div class="shv"><div class="shv-top"><b>📜 Аркуш героя${owner ? ` · 🎮 ${esc(owner)}` : ''}</b><button class="shv-x" title="Закрити">✖</button></div>
    <div class="cb-sheet shv-body">${html}</div></div>`;
  // Лише перегляд: кидки й переходи до кроків конструктора тут не працюють
  w.querySelectorAll('.sh-warn').forEach((x) => x.remove());
  w.querySelectorAll('[data-roll]').forEach((x) => { x.removeAttribute('data-roll'); x.classList.remove('rollable'); });
  if (img && /^data:image\/|^https?:|^assets\//.test(img)) {
    const ph = w.querySelector('.sh-noimg');
    if (ph) { const im = document.createElement('img'); im.src = img; im.alt = ''; ph.replaceWith(im); }
  }
  const close = () => { w.remove(); document.removeEventListener('keydown', onKey); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  w.addEventListener('click', (e) => { if (e.target === w || e.target.closest('.shv-x')) close(); });
  document.addEventListener('keydown', onKey);
  document.body.append(w);
}

// Аркуш у PDF: окреме вікно з тим самим виглядом, усі вміння розгорнуті, далі «Зберегти як PDF» у вікні друку
function printSheet() { return printSheetEl(ui.sheetEl, ui.sheet.name); }
export function printSheetEl(sheetEl, name) {
  const w = window.open('', '_blank');
  if (!w) return alert('Дозволь спливні вікна для сайту, щоб зберегти аркуш');
  const sh = sheetEl.cloneNode(true);
  sh.querySelectorAll('details').forEach((x) => { x.open = true; });
  sh.querySelectorAll('.sh-warn').forEach((x) => x.remove());
  const css = [...document.querySelectorAll('link[rel="stylesheet"], style')].map((l) => l.outerHTML.replace(/href="(?!https?:)/, `href="${new URL('.', location.href).href}`)).join('');
  const de = document.documentElement;
  w.document.write(`<!doctype html><html lang="${de.lang}" class="${de.className}"><head><meta charset="utf-8"><title>${esc(name || 'Герой')}</title><base href="${new URL('.', location.href).href}">${css}
    <style>*{-webkit-print-color-adjust:exact;print-color-adjust:exact}html,body{height:auto!important;overflow:visible!important}body{margin:0;background:#1c130c}
    .cb-sheet{position:static!important;display:block!important;overflow:visible!important;max-height:none!important;height:auto!important;width:auto!important;border:0!important;padding:18px 22px!important}
    details>summary{list-style:none}details>summary::-webkit-details-marker{display:none}@page{margin:8mm}</style></head>
    <body class="${document.body.className}">${sh.outerHTML}</body></html>`);
  w.document.close();
  const go = () => setTimeout(() => { w.focus(); w.print(); }, 400);
  if (w.document.readyState === 'complete') go(); else w.addEventListener('load', go);
}

/* ================= Вікно конструктора ================= */
const STEPS = [
  ['class', '⚔️ Клас'], ['species', '🧝 Вид'], ['bg', '📜 Передісторія'], ['abilities', '💪 Характеристики'],
  ['skills', '🎯 Навички'], ['gear', '🛡️ Спорядження'], ['spells', '✨ Заклинання'], ['levels', '⬆️ Рівні'], ['about', '🖼️ Опис і портрет'],
];

let ui = null;

function cards(obj, selected, key, own) {
  const ownCard = own ? `<button class="cb-card cb-own ${own.on ? 'on' : ''}" ${own.attrs}>
      <span class="cb-ic">✏️</span><b>Свій варіант</b><small>${own.hint}</small></button>` : '';
  return `<div class="cb-cards">${ownCard}${Object.entries(obj).filter(([id]) => id !== 'custom').map(([id, o]) => `
    <button class="cb-card ${id === selected ? 'on' : ''}" data-set="${key}" data-val="${id}" ${o.meaning ? `title="${esc(tr(o.meaning))}"` : ''}>
      ${o.own ? '<i class="cb-tag" title="Власний варіант «Кузні Світів»">нове</i>' : ''}<span class="cb-ic">${o.icon || '📜'}</span><b>${esc(o.name)}</b>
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
      h = cards(CLASSES, s.custom?.cls?.on ? '' : s.classId, 'classId', { on: s.custom?.cls?.on, attrs: 'data-act="own-cls"', hint: 'назва й особливості твої' }) + `
        ${C.mine ? `<div class="cb-ownbox"><div class="row"><label>Назва класу<input data-k="custom.cls.name" data-text="1" value="${esc(s.custom.cls.name || '')}" placeholder="Напр. Мисливець на відьом"></label>
          <label>Механіка як у<select data-k="classId">${Object.entries(CLASSES).map(([k, v]) => `<option value="${k}" ${k === s.classId ? 'selected' : ''}>${v.name}</option>`).join('')}</select></label></div>
          <label>Свої особливості (кожна з нового рядка, «Назва: опис»)<textarea rows="3" data-k="custom.cls.notes" data-text="1" placeholder="Мітка жертви: бонусною дією позначаєш ворога…">${esc(s.custom.cls.notes || '')}</textarea></label>
          <p class="note">Кубик хітів, навички, рятівні кидки й рівні беруться від обраної механіки — домовся з майстром про відмінності.</p></div>` : ''}
        <div class="row"><label>${d.multi ? `Рівень класу «${esc(C.name)}»` : 'Рівень'}<select data-k="__plevel" data-num="1">${Array.from({ length: 20 - (d.L - d.cls[0].level) }, (_, i) => `<option ${i + 1 === d.cls[0].level ? 'selected' : ''}>${i + 1}</option>`).join('')}</select></label>
        <label>Підклас (з 3 рівня)<input value="${esc(tr(C.subclass.name))}" disabled></label></div>
        ${d.multi ? `<p class="note">🔀 Мультиклас: ${d.cls.map((c) => `${CLASSES[c.id].icon} ${CLASSES[c.id].name} ${c.level}`).join(' / ')} (разом ${d.L}). Додати чи підвищити інший клас — на кроці «⬆️ Рівні».</p>` : '<p class="note">🔀 Хочеш мультиклас? Додай другий клас на кроці «⬆️ Рівні» при підвищенні рівня.</p>'}
        <div class="cb-info"><b>${C.icon} ${C.name}</b> — кубик хітів к${C.hd}, головна характеристика: ${AB[C.primary].name}.<br>
        Рятівні кидки: ${C.saves.map((a) => AB[a].name).join(', ')}.<br>Обладунки: ${C.armor}. Зброя: ${C.weapons}.<br>
        Навички: ${C.skills.n} на вибір${C.caster ? `<br>Чаклування: ${AB[C.castAb].name}${C.caster === 'pact' ? ' (магія договору)' : C.caster === 'half' ? ' (напівзаклинатель)' : ''}` : ''}</div>
        ${d.hasStyle ? `<label>Бойовий стиль<select data-k="style"><option value="">— обери —</option>${Object.entries(FIGHTING_STYLES).map(([k, v]) => `<option value="${k}" ${k === s.style ? 'selected' : ''}>${v[0]} — ${v[1]}</option>`).join('')}</select></label>` : ''}
        ${d.lvOf('fighter') >= 7 ? `<label>Додатковий бойовий стиль (Чемпіон)<select data-k="style2"><option value="">— обери —</option>${Object.entries(FIGHTING_STYLES).filter(([k]) => k !== s.style).map(([k, v]) => `<option value="${k}" ${k === s.style2 ? 'selected' : ''}>${v[0]}</option>`).join('')}</select></label>` : ''}`;
      break;
    case 'species':
      h = cards(SPECIES, s.speciesId, 'speciesId', { on: s.speciesId === 'custom', attrs: 'data-set="speciesId" data-val="custom"', hint: 'розмір, швидкість, риси' }) + `
        ${s.speciesId === 'custom' ? `<div class="cb-ownbox"><div class="row"><label>Назва виду<input data-k="custom.sp.name" data-text="1" value="${esc(s.custom?.sp?.name || '')}" placeholder="Напр. Лісовий кентавр"></label>
          <label>Розмір<select data-k="custom.sp.size">${['Малий', 'Середній'].map((z) => `<option ${z === S.size ? 'selected' : ''}>${z}</option>`).join('')}</select></label>
          <label>Швидкість, фт<select data-k="custom.sp.speed" data-num="1">${[25, 30, 35, 40].map((v) => `<option ${v === S.speed ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
          <label>Темнозір, фт<select data-k="custom.sp.darkvision" data-num="1">${[0, 60, 120].map((v) => `<option ${v === S.darkvision ? 'selected' : ''}>${v}</option>`).join('')}</select></label></div>
          <label class="check"><input type="checkbox" data-k="custom.sp.skill" ${s.custom?.sp?.skill ? 'checked' : ''}> Володіння однією навичкою на вибір</label>
          <label>Риси виду (кожна з нового рядка, «Назва: опис»)<textarea rows="3" data-k="custom.sp.traits" data-text="1" placeholder="Копита: удар без зброї завдає 1к6 дробильної шкоди">${esc(s.custom?.sp?.traits || '')}</textarea></label></div>` : ''}
        ${S.lineages ? `<label>${s.speciesId === 'dragonborn' ? 'Драконячий предок' : s.speciesId === 'goliath' ? 'Велетенський родовід' : 'Родовід'}<select data-k="lineage"><option value="">— обери —</option>${Object.entries(S.lineages).map(([k, v]) => `<option value="${k}" ${k === s.lineage ? 'selected' : ''}>${v.name}</option>`).join('')}</select></label>` : ''}
        ${d.lineage?.note ? `<p class="note">${esc(d.lineage.note)}</p>` : ''}
        ${S.meaning ? `<p class="note cb-mean">📜 ${esc(tr(S.name))} — ${esc(tr(S.meaning))}</p>` : ''}
        ${S.skillFrom ? `<p class="cb-sub">Гострі чуття — 1 навичка:</p>${checkList('speciesSkills', S.skillFrom.from, s.speciesSkills, 1)}` : ''}
        ${S.skillAny ? `<p class="cb-sub">Вправність — 1 будь-яка навичка:</p>${checkList('speciesSkills', Object.keys(SKILLS), s.speciesSkills, 1)}` : ''}
        ${s.speciesId === 'human' ? `<label>Риса походження (Різнобічність)<select data-k="humanFeat">${FEATS.origin.map((f) => `<option value="${f}" ${f === s.humanFeat ? 'selected' : ''}>${f}</option>`).join('')}</select></label>` : ''}
        <div class="cb-info"><b>${S.icon} ${S.name}</b> — ${S.size}, швидкість ${d.lineage?.speed || S.speed} фт${d.darkvision ? `, темнозір ${d.darkvision} фт` : ''}.
        <ul>${S.traits.map(([n, t]) => `<li><b>${n}.</b> ${t}</li>`).join('')}</ul></div>`;
      break;
    case 'bg': {
      const allowed = B.abilities || s.customAbilities;
      h = cards(BACKGROUNDS, s.bgId, 'bgId', { on: s.bgId === 'custom', attrs: 'data-set="bgId" data-val="custom"', hint: 'характеристики й навички на вибір' }) + `
        ${s.bgId === 'custom' ? `<div class="cb-ownbox"><div class="row"><label>Назва передісторії<input data-k="custom.bg.name" data-text="1" value="${esc(s.custom?.bg?.name || '')}" placeholder="Напр. Корабельний кок"></label>
          <label>Риса походження<select data-k="custom.bg.feat"><option value="">— обери —</option>${FEATS.origin.map((f) => `<option ${f === s.custom?.bg?.feat ? 'selected' : ''}>${f}</option>`).join('')}</select></label>
          <label>Інструмент<input data-k="custom.bg.tool" data-text="1" value="${esc(s.custom?.bg?.tool || '')}" placeholder="Напр. Кухарське начиння"></label></div></div>` : ''}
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
      const mcUi = d.mcSkills.map(({ c, from, picked }) => {
        const others = new Set(d.skills.filter((k) => k.prof).map((k) => k.id));
        picked.forEach((k) => others.delete(k));
        return `<p class="cb-sub">🔀 Мультиклас — ${CLASSES[c.id].name}: 1 навичка</p>${checkList(`multi.${c.mi}.skills`, from, (c.ref.skills || []).filter((k) => !others.has(k)), 1, others)}`;
      }).join('');
      h = `<p class="cb-sub">Навички класу — обери ${C.skills.n}:</p>${checkList('classSkills', C.skills.from, s.classSkills.filter((k) => !granted.has(k)), C.skills.n, granted)}${mcUi}
        ${d.expN ? `<p class="cb-sub">Експертність — обери ${d.expN} (подвоєний бонус майстерності):</p>${checkList('expertise', d.skills.filter((k) => k.prof).map((k) => k.id), s.expertise, d.expN)}` : ''}`;
      break;
    }
    case 'gear': {
      const types = new Set([...(C.armorTypes || []), ...d.cls.slice(1).flatMap((c) => MC_GAINS[c.id]?.armor || [])]);
      const allowedArmor = Object.entries(ARMOR).filter(([, a]) => a.type === 'none' || types.has(a.type));
      const own = (o) => (o.own ? ' <i class="cb-tag sm" title="Власний виріб «Кузні Світів»">нове</i>' : '');
      const wl = (cat) => Object.entries(WEAPONS).filter(([, w]) => w.cat === cat).map(([id, w]) => `<label class="check" title="${esc([w.props, w.note].filter(Boolean).join(' · '))}"><input type="checkbox" data-list="weapons" value="${id}" ${s.weapons.includes(id) ? 'checked' : ''}> ${w.name} <small>${w.dmg}</small>${own(w)}</label>`).join('');
      const items = s.items || [];
      const il = (cat) => Object.entries(GEAR).filter(([, g]) => g.cat === cat).map(([id, g]) => `<label class="check" title="${esc(g.desc)}"><input type="checkbox" data-list="items" value="${id}" ${items.includes(id) ? 'checked' : ''}> ${g.name}${g.rar ? ` <small>${RARITY[g.rar]}</small>` : g.cost ? ` <small>${g.cost}</small>` : ''}${own(g)}</label>`).join('');
      const nIn = (cat) => items.filter((id) => GEAR[id]?.cat === cat).length;
      const ca = s.customArmor || {}, cws = s.customWeapons || [];
      const opt = (v, cur, label) => `<option value="${v}" ${v === cur ? 'selected' : ''}>${label}</option>`;
      const armorBox = s.armor !== 'custom' ? '' : `<div class="cb-ownbox"><div class="row"><label>Назва обладунку<input data-k="customArmor.name" data-text="1" value="${esc(ca.name || '')}" placeholder="Напр. Луска василіска"></label>
          <button class="shrink" data-act="ca-off" title="Прибрати свій обладунок">🗑️</button>
          <label>Тип<select data-k="customArmor.type">${opt('light', ca.type || 'light', 'Легкий (+ Спритність)')}${opt('medium', ca.type, 'Середній (+ Спритність, макс. 2)')}${opt('heavy', ca.type, 'Важкий (без Спритності)')}</select></label></div>
        <div class="row"><label>Базовий КЗ<input type="number" min="10" max="20" data-k="customArmor.base" data-num="1" value="${customArmorOf(s).base}"></label>
          <label>Чари (+КЗ)<input type="number" min="0" max="3" data-k="customArmor.bonus" data-num="1" value="${ca.bonus || 0}"></label>
          <label>Потрібна Сила<input type="number" min="0" max="20" data-k="customArmor.str" data-num="1" value="${ca.str || 0}"></label></div>
        <label class="check"><input type="checkbox" data-k="customArmor.stealthDis" ${ca.stealthDis ? 'checked' : ''}> Перешкода на Скритність</label></div>`;
      const cwBox = cws.map((w, i) => `<div class="cb-ownbox"><div class="row"><label>Назва зброї<input data-k="customWeapons.${i}.name" data-text="1" value="${esc(w.name || '')}" placeholder="Напр. Ікло дракона"></label>
          <button class="shrink" data-act="cw-del" data-i="${i}" title="Прибрати цю зброю">🗑️</button></div>
        <div class="row"><label>Шкода<select data-k="customWeapons.${i}.dmg">${DMG_DICE.map((x) => opt(x, w.dmg || '1к6', x)).join('')}</select></label>
          <label>Тип шкоди<select data-k="customWeapons.${i}.type">${WEAPON_DMG_TYPES.map((x) => opt(x, w.type || 'рубальна', x)).join('')}</select></label>
          <label>Чари (+)<input type="number" min="0" max="3" data-k="customWeapons.${i}.bonus" data-num="1" value="${w.bonus || 0}"></label></div>
        <div class="row"><label>Категорія<select data-k="customWeapons.${i}.cat">${opt('simple', w.cat || 'simple', 'Проста')}${opt('martial', w.cat, 'Бойова')}</select></label>
          <label>Бій<select data-k="customWeapons.${i}.range">${opt('melee', w.range || 'melee', 'Ближній')}${opt('ranged', w.range, 'Дальній')}</select></label></div>
        <div class="cb-checks">${WEAPON_PROPS.map((p) => `<label class="check"><input type="checkbox" data-list="customWeapons.${i}.props" value="${p}" ${(w.props || []).includes(p) ? 'checked' : ''}> ${p}</label>`).join('')}</div></div>`).join('');
      const nW = (cat) => s.weapons.filter((id) => WEAPONS[id]?.cat === cat).length;
      h = `<p class="cb-sub">✏️ Своя зброя й свій обладунок — придумай назву, кубик шкоди й властивості:</p>
        <div class="row"><button class="shrink" data-act="cw-add">⚔️ Створити свою зброю</button>${s.armor === 'custom' ? '' : '<button class="shrink" data-act="ca-on">🛡️ Створити свій обладунок</button>'}</div>
        ${armorBox}${cwBox}
        <div class="row"><label>🛡️ Обладунок<select data-k="armor">${allowedArmor.map(([k, a]) => `<option value="${k}" ${k === s.armor ? 'selected' : ''}>${a.name}${a.base ? ` — КЗ ${a.base}` : ''}${a.own ? ' ✦' : ''}</option>`).join('')}${opt('custom', s.armor, '✏️ Свій обладунок…')}</select></label>
        ${C.shield || d.cls.slice(1).some((c) => MC_GAINS[c.id]?.shield) ? `<label class="check shrink"><input type="checkbox" data-k="shield" ${s.shield ? 'checked' : ''}> Щит (+2)</label>` : ''}</div>
        <p class="cb-sub">Зброя (атаки з'являться на аркуші):</p>
        <details open><summary>🗡️ Проста${nW('simple') ? ` <small>(${nW('simple')})</small>` : ''}</summary><div class="cb-checks">${wl('simple')}</div></details>
        <details ${C.martial || d.cls.slice(1).some((c) => MC_GAINS[c.id]?.martial) || nW('martial') ? 'open' : ''}><summary>⚔️ Бойова${nW('martial') ? ` <small>(${nW('martial')})</small>` : ''}</summary><div class="cb-checks">${wl('martial')}</div></details>
        <p class="cb-sub">Рюкзак і чарівні речі (наведи на назву — опис; чарівні предмети одразу змінюють аркуш):</p>
        ${Object.entries(GEAR_CATS).map(([cat, [ic, nm]]) => `<details ${nIn(cat) ? 'open' : ''}><summary>${ic} ${nm}${nIn(cat) ? ` <small>(${nIn(cat)})</small>` : ''}</summary><div class="cb-checks">${il(cat)}</div></details>`).join('')}`;
      break;
    }
    case 'spells': {
      if (!d.spells) { h = `<p class="cb-sub">${d.multi ? 'Жоден із класів' : C.name} не творить заклинань (власних). Заклинання від виду чи рис можна записати в нотатки.</p>`; break; }
      const all = d.spells.classes;
      const ci = Math.min(ui.spellCls || 0, all.length - 1);
      const sp = all[ci];
      const key = (k) => (sp.mi < 0 ? k : `multi.${sp.mi}.${k}`);
      const q = (ui.spellQ || '').toLowerCase();
      const list = spellsForClass(sp.id).filter((x) => x.level <= sp.maxLevel && (!q || x.name.toLowerCase().includes(q) || tr(x.name).toLowerCase().includes(q)));
      const byLv = {};
      for (const x of list) (byLv[x.level] ||= []).push(x);
      const row = (x) => {
        const isC = x.level === 0;
        const chosen = isC ? sp.cantripList.includes(x.id) : sp.preparedList.includes(x.id);
        const full = isC ? sp.cantripList.length >= sp.cantrips : sp.preparedList.length >= sp.prepared;
        const fx = x.fx || {};
        return `<label class="cb-spell ${chosen ? 'on' : ''}"><input type="checkbox" data-list="${key(isC ? 'cantripIds' : 'spellIds')}" value="${x.id}" ${chosen ? 'checked' : ''} ${!chosen && full ? 'disabled' : ''}>
          <div><b>${esc(x.name)}</b> <small>${SCHOOLS[x.school]}${x.conc ? ' · 🔁 концентрація' : ''}${x.ritual ? ' · 📿 ритуал' : ''} · ${esc(x.time)} · ${esc(x.range)}</small>
          <span>${esc(x.desc)}</span>${fx.dmg ? `<em style="color:#${(DMG_TYPES[fx.type]?.color ?? 0xffffff).toString(16).padStart(6, '0')}">${fx.dmg.replace(/d/g, 'к')} ${DMG_TYPES[fx.type]?.name || ''}</em>` : fx.heal ? `<em style="color:#5dff8a">+${fx.heal.replace(/d/g, 'к').replace('mod', 'мод.')} хітів</em>` : ''}</div></label>`;
      };
      h = `${all.length > 1 ? `<div class="cb-tabs">${all.map((c, i) => `<button data-act="spcls" data-i="${i}" class="${i === ci ? 'on' : ''}">${c.icon} ${esc(c.name)} ${c.level}</button>`).join('')}</div>
          <p class="note">🔀 Кожен клас готує заклинання зі свого списку й чаклує своєю характеристикою. Комірки спільні: рівень заклинателя ${d.spells.casterLevel}${d.spells.pact ? ', плюс окремі комірки договору чорнокнижника' : ''}.</p>` : ''}
        <div class="row"><label>Пошук<input data-k="__spellQ" data-text="1" value="${esc(ui.spellQ || '')}" placeholder="Напр. вогн"></label></div>
        <p class="cb-sub">${all.length > 1 ? `<b>${esc(sp.name)}</b> (${AB[sp.ab].name}, СЛ ${sp.dc}, атака ${sign(sp.attack)}) · ` : ''}Замовляння: <b class="${sp.cantripList.length < sp.cantrips ? 'bad' : ''}">${sp.cantripList.length} / ${sp.cantrips}</b> · Підготовлені заклинання: <b class="${sp.preparedList.length < sp.prepared ? 'bad' : ''}">${sp.preparedList.length} / ${sp.prepared}</b> · Найвищий рівень: ${sp.maxLevel}</p>
        ${Object.keys(byLv).sort((a, b) => a - b).map((lvl) => `<details ${lvl <= 1 || q ? 'open' : ''}><summary>${+lvl === 0 ? 'Замовляння' : `${lvl} рівень`} (${byLv[lvl].length})</summary>${byLv[lvl].map(row).join('')}</details>`).join('')}
        <p class="note">${sp.id === 'wizard' ? 'Маг готує заклинання зі своєї книги; тут обери підготовлені. ' : ''}Підготовлені заклинання можна міняти після довгого відпочинку.</p>`;
      break;
    }
    case 'levels': {
      const target = d.cls.some((c) => c.id === ui.upTarget) || (CLASSES[ui.upTarget] && meetsPrereq(ui.upTarget, d.ab) && d.cls.every((c) => meetsPrereq(c.id, d.ab))) ? ui.upTarget : d.cls[0].id;
      const canMc = d.cls.every((c) => meetsPrereq(c.id, d.ab));
      const others = Object.entries(CLASSES).filter(([id]) => !d.cls.some((c) => c.id === id));
      const upSel = `<select data-k="__upTarget">
          <optgroup label="Твої класи">${d.cls.map((c) => `<option value="${c.id}" ${c.id === target ? 'selected' : ''}>${CLASSES[c.id].icon} ${CLASSES[c.id].name} ${c.level} → ${c.level + 1}</option>`).join('')}</optgroup>
          <optgroup label="🔀 Новий клас (мультиклас)">${others.map(([id, o]) => {
            const ok = canMc && meetsPrereq(id, d.ab);
            return `<option value="${id}" ${id === target ? 'selected' : ''} ${ok ? '' : 'disabled'}>${o.icon} ${o.name}${ok ? '' : ` — потрібно ${prereqText(id)}`}</option>`;
          }).join('')}</optgroup></select>`;
      const isNew = !d.cls.some((c) => c.id === target);
      const classBlock = (c) => {
        const Cc = CLASSES[c.id];
        const asis = new Set(asiLevels(c.id, 20));
        const upto = c.primary ? 20 : Math.min(20, c.level + 3);
        return `${d.multi ? `<h4 class="cb-clsh">${Cc.icon} ${Cc.name} — ${c.level} рів.${c.primary ? ' <small>(перший клас)</small>' : ''}</h4>` : ''}
          <div class="cb-levels">${Array.from({ length: upto }, (_, i) => i + 1).map((l) => {
            const fs = [...(Cc.features[l] || []).filter(([n]) => n !== 'Особливість підкласу' && n !== 'Підвищення характеристик' && n !== 'Епічний дар'), ...(Cc.subclass.features[l] || [])];
            const isAsi = asis.has(l);
            const o = (c.primary ? s.asi?.[l] : s.asi?.[c.id]?.[l]) || {};
            const k = asiKey(c, l);
            const asiUi = isAsi && l <= c.level ? `<div class="cb-asi">
                <select data-k="${k}.mode"><option value="2" ${!o.mode || o.mode === '2' ? 'selected' : ''}>+2 до однієї</option><option value="11" ${o.mode === '11' ? 'selected' : ''}>+1 до двох</option><option value="feat" ${o.mode === 'feat' ? 'selected' : ''}>${l === 19 ? 'Епічний дар (+1)' : 'Риса'}</option></select>
                ${o.mode === 'feat' ? `<select data-k="${k}.feat"><option value="">— риса —</option>${(l === 19 ? FEATS.epic : FEATS.general).map((f) => `<option value="${f}" ${f === o.feat ? 'selected' : ''}>${f}</option>`).join('')}</select>${l === 19 ? abSelect(`${k}.a`, o.a) : ''}`
                  : `${abSelect(`${k}.a`, o.a)}${o.mode === '11' ? abSelect(`${k}.b`, o.b) : ''}`}</div>` : '';
            return `<div class="cb-lv ${l <= c.level ? 'have' : ''} ${l === c.level ? 'cur' : ''}"><b>${l}</b><div>
              ${fs.map(([n, t]) => `<span title="${esc(t)}">${esc(n)}</span>`).join(' · ')}${isAsi ? ` <span class="asi">${l === 19 ? 'Епічний дар' : 'Підвищення характеристик'}</span>` : ''}${asiUi}</div></div>`;
          }).join('')}</div>`;
      };
      h = `<div class="row"><label>Кому дати рівень${upSel}</label></div>
        ${isNew ? `<p class="note">🔀 ${CLASSES[target].name} як другий клас дає: ${MC_GAINS[target].text}. Рятівні кидки лишаються від першого класу, хіти — середнє к${CLASSES[target].hd}.</p>` : ''}
        ${!canMc ? `<p class="note">Для мультикласу треба 13 у головній характеристиці кожного твого класу (${d.cls.map((c) => `${CLASSES[c.id].name}: ${prereqText(c.id)}`).join('; ')}).</p>` : ''}
        <div class="row"><button class="primary" data-act="levelup" ${d.L >= 20 ? 'disabled' : ''}>⬆️ Підвищити до ${Math.min(20, d.L + 1)} рівня</button>
          ${d.L > 1 ? `<button class="shrink" data-act="leveldown" title="Знизити рівень (${d.multi ? `останній: ${CLASSES[d.cls.at(-1).id].name}` : 'на 1'})">⬇️</button>` : ''}</div>
        ${ui.levelNews ? `<div class="cb-news">${ui.levelNews}</div>` : ''}
        ${d.multi ? `<p class="cb-sub">🔀 ${d.cls.map((c) => `${CLASSES[c.id].icon} ${CLASSES[c.id].name} ${c.level}`).join(' / ')} · рівень персонажа ${d.L} · кубики хітів ${d.hitDice}</p>` : ''}
        ${d.cls.map(classBlock).join('')}`;
      break;
    }
    case 'about':
      h = `<div class="row"><label>Ім'я<input data-k="name" data-text="1" value="${esc(s.name)}" placeholder="Напр. Арвен"></label><label class="shrink">Колір<input type="color" data-k="color" value="${esc(s.color)}"></label></div>
        <label>Світогляд<select data-k="alignment">${ALIGN.map((a) => `<option value="${a}" ${a === s.alignment ? 'selected' : ''}>${a || '— обери —'}</option>`).join('')}</select></label>
        <label>Як виглядає або що додати від себе (для ШІ-художника)<textarea class="cb-desc" rows="3" data-k="desc" data-text="1" placeholder="Напр.: аніме-стиль, дворецький у фраку, шрам через око, руде волосся">${esc(s.desc)}</textarea></label>
        <div class="cb-paint-row"><button class="primary" data-act="paint-auto" title="Збирає все з аркуша — ім'я, вид, клас, передісторію, світогляд, обладунок, зброю, чарівні речі, нотатки — і додає твій текст вище">✨ Згенерувати за описом</button>
          <button data-act="paint" title="Малює лише за текстом вище">🎨 Лише за текстом</button>
          <label class="file btn">🖼️ Своя картинка<input type="file" accept="image/*" data-act="portrait-file"></label></div>
        <div id="cb-paint-status" class="note"></div>
        ${s.portrait ? `<div class="cb-portrait"><img src="${s.portrait}" alt=""><button data-act="portrait-clear">✖ Прибрати</button></div>` : ''}
        <div class="cb-notes-l"><label>Нотатки (історія, риси характеру, спорядження)</label><span class="cb-fmt">${FMT.map(([f, ic, t]) => `<button type="button" data-act="fmt" data-f="${f}" title="${t}">${ic}</button>`).join('')}</span><div class="cb-notes sh-notes" contenteditable="true" spellcheck="true" data-notes="1">${notesHtml(s.notes, true) || '<p><br></p>'}</div></div>`;
      break;
  }
  ui.body.innerHTML = h;
  ui.nav.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.step === ui.step));
}

function renderSheet() {
  ui.sheetEl.innerHTML = sheetHtml(ui.sheet);
}
function sheetHtml(s) {
  const d = computeSheet(s);
  const roll = (f, label) => `data-roll="${esc(f)}" data-label="${esc(label)}"`;
  const slots = d.spells ? [d.spells.slots.map((n, i) => `<span class="slot"><small>${i + 1}</small>${n}</span>`).join(''), d.spells.pact ? `${d.spells.pact.count} × ${d.spells.pact.level} рів. (договір)` : ''].filter(Boolean).join(' · ') : '';
  return `
    <div class="sh-head">${s.portrait ? `<img src="${s.portrait}" alt="">` : `<div class="sh-noimg">${d.C.icon}</div>`}
      <div><div class="sh-name">${esc(s.name || 'Безіменний герой')}</div>
      <div class="sh-sub">${d.cls.map((c) => `${(c.primary ? d.C : CLASSES[c.id]).name} ${c.level}${c.level >= 3 ? ` (${CLASSES[c.id].subclass.name})` : ''}`).join(' / ')}${d.multi ? ` · рівень ${d.L}` : d.L < 3 ? ' (підклас з 3 рів.)' : ''} · ${esc(d.lineage?.name || d.S.name)} · ${d.B.name}${s.alignment ? ` · ${esc(s.alignment)}` : ''}</div></div></div>
    ${d.warn.length ? `<div class="sh-warn">${d.warn.map((w) => `<button class="sh-warn-i" data-goto="${w.step}" data-f="${esc(w.f)}" ${w.sc != null ? `data-sc="${w.sc}"` : ''} title="Показати, що змінити">⚠️ ${esc(w.t)} <i>→</i></button>`).join('')}</div>` : ''}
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
        ${d.spells ? `${d.spells.classes.map((c) => `<h4>Чаклування${d.spells.classes.length > 1 ? ` — ${esc(c.name)}` : ''} (${AB[c.ab].name})</h4><div class="sh-table"><div><small>Складність</small><b>${c.dc}</b></div>
          <div class="rollable" ${roll(`1d20${sign(c.attack)}`, `Атака заклинанням${d.spells.classes.length > 1 ? ` (${c.name})` : ''}`)}><small>Атака</small><b>${sign(c.attack)}</b></div>
          ${c.cantrips ? `<div><small>Замовляння</small><b>${c.cantrips}</b></div>` : ''}<div><small>Підготовлено</small><b>${c.prepared}</b></div></div>
          ${[...c.cantripList, ...c.preparedList].map((id) => SPELL[id]).map((x) => {
            const f = x.fx || {};
            const formula = spellFormula(x, d, c.mod);
            return `<div class="sh-spell ${formula ? 'rollable' : ''}" ${formula ? roll(formula, x.name) : ''} title="${esc(x.desc)}"><small>${x.level || 'з'}</small> ${esc(x.name)}${x.conc ? ' 🔁' : ''}${formula ? ` <i>${formula.replace(/d/g, 'к')}</i>` : ''}${f.save ? ` <i>РК ${AB[f.save].short}</i>` : ''}</div>`;
          }).join('')}`).join('')}
          <div class="sh-slots"><small>Комірки${d.spells.classes.length > 1 && d.spells.casterLevel ? ` (рівень заклинателя ${d.spells.casterLevel})` : ''}:</small> ${slots}</div>` : ''}
        <h4>Володіння</h4><p class="sh-p">Обладунки: ${d.C.armor}. Зброя: ${d.C.weapons}. Інструмент: ${d.B.tool}.${d.gainTexts.length ? `<br>🔀 Від мультикласу — ${d.gainTexts.map(esc).join('; ')}.` : ''}<br>Кубики хітів: ${d.hitDice}.</p>
      </div>
    </div>
    ${d.items.length ? `<h4>Спорядження</h4><div class="sh-feats">${d.items.map((g) => `<details><summary>${GEAR_CATS[g.cat][0]} ${esc(g.name)}${g.rar ? ` <i>${RARITY[g.rar]}</i>` : ''}</summary>${esc(g.desc)}${g.heal ? ` <span class="rollable" data-roll="${g.heal}" data-label="${esc(g.name)}">🎲 ${g.heal.replace(/d/g, 'к')}</span>` : ''}</details>`).join('')}</div>` : ''}
    <h4>Особливості й риси</h4>
    <div class="sh-feats">${[...d.feats.map((f) => ({ level: f.level, name: f.name, desc: f.desc || '', src: f.origin ? 'Походження' : 'Риса' })),
      ...d.S.traits.map(([n, t]) => ({ level: 1, name: n, desc: t, src: d.S.name })), ...d.features]
      .map((f) => `<details><summary><small>${f.level}</small> ${esc(f.name)} <i>${esc(f.src)}</i></summary>${esc(f.desc)}</details>`).join('')}</div>
    ${s.notes ? `<h4>Нотатки</h4><div class="sh-p sh-notes">${notesHtml(s.notes)}</div>` : ''}
    <p class="sh-credit">${SRD_CREDIT}</p>`;
}

// Формула кидка заклинання найнижчого рівня (замовляння ростуть з рівнем персонажа)
export function spellFormula(x, d, castMod = d.spells?.mod ?? 0) {
  const f = x.fx || {};
  const base = f.dmg || f.heal;
  if (!base || /^\d+$/.test(base) && +base >= 999) return '';
  const mul = x.level === 0 && f.dmg && !f.beams ? 1 + [5, 11, 17].filter((l) => d.L >= l).length : 1;
  let out = base.replace(/(\d+)d(\d+)/, (m0, n, sd) => `${n * mul}d${sd}`);
  out = out.replace('mod', String(castMod)).replace('+-', '-');
  return out;
}

function setPath(obj, path, val) {
  const ks = path.split('.');
  let o = obj;
  for (let i = 0; i < ks.length - 1; i++) { o[ks[i]] ??= {}; o = o[ks[i]]; }
  o[ks.at(-1)] = val;
}

// ─── Форматування нотаток: прості позначки в тексті (як у месенджерах), на аркуші — гарний вигляд ───
// **жирний**, _курсив_, ~~закреслений~~, «## » заголовок, «• » або «- » список, «1. » нумерований, «> » цитата, «---» лінія
const en = lang === 'en';
const FMT = [
  ['bold', `<b>${en ? 'B' : 'Ж'}</b>`, 'Жирний (**текст**)'], ['italic', `<i>${en ? 'I' : 'К'}</i>`, 'Курсив (_текст_)'], ['strike', `<s>${en ? 'S' : 'З'}</s>`, 'Закреслений (~~текст~~)'],
  ['h', 'H', 'Заголовок (## на початку рядка)'], ['bullet', '•', 'Список з крапками'], ['num', '1.', 'Нумерований список'],
  ['quote', '❝', 'Цитата (> на початку рядка)'], ['hr', '―', 'Розділова лінія'],
];
function notesInline(t) {
  return esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/~~(.+?)~~/g, '<s>$1</s>').replace(/(^|[\s(«"])_(.+?)_(?=$|[\s.,!?:;)»"])/g, '$1<i>$2</i>');
}
export function notesHtml(text, editor = false) {
  const out = [];
  let list = null;
  const close = () => { if (list) { out.push(`</${list}>`); list = null; } };
  for (const raw of String(text || '').split('\n')) {
    const l = raw.trimEnd();
    let m;
    if ((m = l.match(/^\s*(?:•|-|\*)\s+(.*)$/))) { if (list !== 'ul') { close(); out.push('<ul>'); list = 'ul'; } out.push(`<li>${notesInline(m[1])}</li>`); continue; }
    if ((m = l.match(/^\s*\d+[.)]\s+(.*)$/))) { if (list !== 'ol') { close(); out.push('<ol>'); list = 'ol'; } out.push(`<li>${notesInline(m[1])}</li>`); continue; }
    close();
    if (/^\s*(?:---+|―+)\s*$/.test(l)) out.push('<hr>');
    else if ((m = l.match(/^\s*#{1,3}\s+(.*)$/))) out.push(`<h5>${notesInline(m[1])}</h5>`);
    else if ((m = l.match(/^\s*>\s?(.*)$/))) out.push(`<blockquote>${notesInline(m[1])}</blockquote>`);
    else out.push(l ? `<p>${notesInline(l)}</p>` : editor ? '<p><br></p>' : '<p class="sp"></p>');
  }
  close();
  return out.join('');
}
export const notesPlain = (t) => String(t || '').replace(/^\s*(?:---+|―+)\s*$/gm, '').replace(/^\s*(?:#{1,3}|>|•|-|\d+[.)])\s+/gm, '').replace(/\*\*|~~/g, '').replace(/(^|\s)_(.+?)_(?=\s|$|[.,!?])/g, '$1$2');
// Редактор → текст із позначками (так нотатки зберігаються, їх бачать інші гравці й ШІ-художник)
export function notesFromDom(root) {
  const lines = [];
  const inline = (n) => {
    if (n.nodeType === 3) return n.nodeValue.replace(/ /g, ' ');
    if (n.nodeType !== 1) return '';
    const t = n.tagName, inner = [...n.childNodes].map(inline).join('');
    if (t === 'BR') return '\n';
    if (!inner.trim()) return inner;
    const w = (mk) => { const m = inner.match(/^(\s*)([\s\S]*?)(\s*)$/); return `${m[1]}${mk}${m[2]}${mk}${m[3]}`; };
    if (t === 'B' || t === 'STRONG' || (t === 'SPAN' && /bold|[6-9]00/.test(n.style.fontWeight))) return w('**');
    if (t === 'I' || t === 'EM' || (t === 'SPAN' && n.style.fontStyle === 'italic')) return w('_');
    if (t === 'S' || t === 'STRIKE' || t === 'DEL' || (t === 'SPAN' && /line-through/.test(n.style.textDecoration))) return w('~~');
    return inner;
  };
  const push = (text, pre = '') => { for (const l of text.split('\n')) lines.push(l.trim() ? pre + l.trim() : pre ? pre.trim() : ''); };
  const BLOCK = /^(P|DIV|H[1-6]|UL|OL|LI|BLOCKQUOTE|HR)$/;
  const block = (n, pre = '') => {
    const t = n.tagName;
    if (t === 'HR') return lines.push('---');
    if (t === 'UL' || t === 'OL') { let i = 0; for (const li of n.children) if (li.tagName === 'LI') push([...li.childNodes].map(inline).join('').replace(/\n+$/, ''), t === 'UL' ? '• ' : `${++i}. `); return; }
    if (/^H[1-6]$/.test(t)) return push(n.textContent.replace(/\n+$/, ''), '## ');
    if (t === 'BLOCKQUOTE' && ![...n.children].some((c) => BLOCK.test(c.tagName))) return push([...n.childNodes].map(inline).join('').replace(/\n+$/, ''), '> ');
    walk(n, t === 'BLOCKQUOTE' ? '> ' : pre);
  };
  const walk = (el, pre = '') => {
    let buf = '', open = false;
    const flush = () => { if (open) push(buf.replace(/\n$/, ''), pre); buf = ''; open = false; };
    for (const c of el.childNodes) {
      if (c.nodeType === 1 && BLOCK.test(c.tagName)) { flush(); block(c, pre); } else { buf += inline(c); open = true; }
    }
    flush();
  };
  walk(root);
  while (lines.length && !lines.at(-1)) lines.pop();
  return lines.join('\n');
}
function notesInputFrom(ed) {
  ui.sheet.notes = notesFromDom(ed);
  changed(false);
}
function applyFmt(f) {
  const ed = ui.body.querySelector('.cb-notes');
  if (!ed) return;
  const keep = [[ed, ed.scrollTop]];
  for (let el = ed.parentElement; el; el = el.parentElement) if (el.scrollTop) keep.push([el, el.scrollTop]);
  const sel = getSelection();
  if (!sel.rangeCount || !ed.contains(sel.anchorNode)) {
    ed.focus({ preventScroll: true });
    const r = document.createRange();
    r.selectNodeContents(ed);
    r.collapse(false);
    sel.removeAllRanges();
    sel.addRange(r);
  }
  document.execCommand('styleWithCSS', false, false);
  const inBlock = (tag) => { let n = sel.anchorNode; for (; n && n !== ed; n = n.parentNode) if (n.nodeType === 1 && tag.test(n.tagName)) return true; return false; };
  if (f === 'bold') document.execCommand('bold');
  else if (f === 'italic') document.execCommand('italic');
  else if (f === 'strike') document.execCommand('strikeThrough');
  else if (f === 'h') document.execCommand('formatBlock', false, inBlock(/^H[1-6]$/) ? 'p' : 'h5');
  else if (f === 'bullet') document.execCommand('insertUnorderedList');
  else if (f === 'num') document.execCommand('insertOrderedList');
  else if (f === 'quote') document.execCommand('formatBlock', false, inBlock(/^BLOCKQUOTE$/) ? 'p' : 'blockquote');
  else if (f === 'hr') document.execCommand('insertHorizontalRule');
  for (const [el, y] of keep) el.scrollTop = y;
  notesInputFrom(ed);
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
    const path = el.dataset.list.split('.');
    let o = s;
    for (const k of path.slice(0, -1)) o = o[k] ??= {};
    const arr = o[path.at(-1)] ||= [];
    const i = arr.indexOf(el.value);
    if (el.checked && i < 0) arr.push(el.value);
    if (!el.checked && i >= 0) arr.splice(i, 1);
    return changed();
  }
  const k = el.dataset.k;
  if (!k) return;
  if (k === '__upTarget') { ui.upTarget = el.value; return renderStep(); }
  if (k === '__plevel') {
    const extra = classLevels(s).slice(1).reduce((t, c) => t + c.level, 0);
    s.level = Math.min(20, (parseInt(el.value, 10) || 1) + extra);
    return changed();
  }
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
  if (k === 'classId') { setClass(s, v); return changed(); }
  setPath(s, k, v);
  if (k === 'speciesId') { s.lineage = ''; s.speciesSkills = []; }
  if (k === 'bgId') { s.bgPlus2 = ''; s.bgPlus1 = ''; }
  if (k === 'method') s.base = v === 'standard' ? { str: 15, dex: 14, con: 13, int: 8, wis: 12, cha: 10 } : v === 'pointbuy' ? { str: 8, dex: 8, con: 8, int: 8, wis: 8, cha: 8 } : s.base;
  changed(!el.dataset.text && e.type !== 'input');
}

function levelNews(prev, s, classId) {
  const C = CLASSES[classId];
  const after = computeSheet(s), before = computeSheet(prev);
  const l = after.lvOf(classId);
  const fs = [...(C.features[l] || []).filter(([n]) => n !== 'Особливість підкласу'), ...(C.subclass.features[l] || [])];
  return `<b>🎉 ${C.name} ${l} рівня!</b>${after.multi ? ` (рівень персонажа ${after.L})` : ''} Хіти: ${before.hp} → ${after.hp}${after.pb !== before.pb ? `, бонус майстерності +${after.pb}` : ''}.<br>
    ${l === 1 && after.multi ? `• 🔀 Новий клас! Володіння: ${esc(MC_GAINS[classId].text)}<br>` : ''}
    ${fs.map(([n, t]) => `• <b>${esc(n)}</b>${t ? ` — ${esc(t)}` : ''}`).join('<br>')}
    ${after.spells && JSON.stringify([after.spells.slots, after.spells.pact]) !== JSON.stringify([before.spells?.slots, before.spells?.pact]) ? '<br>• Нові комірки заклинань' : ''}`;
}

function setClass(s, id) {
  s.classId = id;
  s.classSkills = []; s.expertise = []; s.style = ''; s.style2 = '';
  const dup = (s.multi || []).find((m) => m.id === id);
  if (dup) { s.level = Math.max(1, s.level - dup.level); s.multi = s.multi.filter((m) => m !== dup); }
  ui.upTarget = '';
}

// Клік по зауваженню: відкрити потрібний крок і підсвітити поле
function gotoWarn({ goto, f, sc }) {
  ui.step = goto; ui.levelNews = '';
  if (sc) ui.spellCls = +sc;
  renderStep();
  const el = f ? ui.body.querySelector(f) : null;
  const box = el ? (el.closest('.cb-checks, .cb-asi, .cb-abil, label') || el) : ui.body;
  box.scrollIntoView({ block: 'center', behavior: 'smooth' });
  box.classList.remove('cb-flash');
  void box.offsetWidth;
  box.classList.add('cb-flash');
  setTimeout(() => box.classList.remove('cb-flash'), 2400);
  if (el && el.tagName === 'SELECT') el.focus({ preventScroll: true });
}

async function onClick(e) {
  const s = ui.sheet;
  const set = e.target.closest('[data-set]');
  if (set) {
    if (set.dataset.set === 'classId') { setClass(s, set.dataset.val); if (s.custom?.cls) s.custom.cls.on = false; } else s[set.dataset.set] = set.dataset.val;
    if (set.dataset.set === 'speciesId') { s.lineage = ''; s.speciesSkills = []; }
    if (set.dataset.set === 'bgId') { s.bgPlus2 = ''; s.bgPlus1 = ''; s.bgSkills = []; }
    return changed();
  }
  const go = e.target.closest('[data-goto]');
  if (go) return gotoWarn(go.dataset);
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
  if (act === 'levelup' && s.level < 20) {
    const prev = structuredClone(s);
    const d = computeSheet(s);
    const tgt = ui.upTarget && CLASSES[ui.upTarget] ? ui.upTarget : s.classId;
    s.multi = (s.multi || []).filter((m) => m.level > 0 && m.id !== s.classId);
    const have = s.multi.find((m) => m.id === tgt);
    if (tgt !== s.classId && !have) {
      if (!d.cls.every((c) => meetsPrereq(c.id, d.ab)) || !meetsPrereq(tgt, d.ab)) return;
      s.multi.push({ id: tgt, level: 1, skills: [], cantripIds: [], spellIds: [] });
    } else if (have) have.level++;
    s.level++;
    ui.levelNews = levelNews(prev, s, tgt);
    s.hp = null;
    return changed();
  }
  if (act === 'leveldown' && s.level > 1) {
    const last = (s.multi || []).filter((m) => m.level > 0).at(-1);
    if (last) { last.level--; if (!last.level) s.multi = s.multi.filter((m) => m !== last); }
    s.level--;
    ui.levelNews = '';
    s.hp = null;
    return changed();
  }
  if (act === 'own-cls') {
    s.custom = { ...s.custom, cls: { ...(s.custom?.cls || {}), on: true } };
    return changed();
  }
  if (act === 'ca-on') { s.armor = 'custom'; s.customArmor ||= { type: 'light' }; return changed(); }
  if (act === 'ca-off') { s.armor = 'none'; return changed(); }
  if (act === 'cw-add') { s.customWeapons = [...(s.customWeapons || []), { name: '', dmg: '1к8', type: 'рубальна', cat: 'martial', range: 'melee', props: [], bonus: 0 }]; return changed(); }
  if (act === 'cw-del') { s.customWeapons = (s.customWeapons || []).filter((_, i) => i !== +a.dataset.i); return changed(); }
  if (act === 'spcls') { ui.spellCls = +a.dataset.i; return renderStep(); }
  if (act === 'portrait-clear') { s.portrait = null; return changed(); }
  if (act === 'fmt') return applyFmt(a.dataset.f);
  if (act === 'paint-auto') {
    // Портрет з усього аркуша: вид, клас, передісторія, світогляд, обладунок, зброя, чарівні речі + те, що гравець дописав від себе
    const d = computeSheet(s);
    const desc = heroArtDesc(s, d);
    ui.opts.paint(s.id, { name: `${s.name} ${d.S.name} ${d.C.name}`, desc, kind: 'hero', label: s.name || d.C.name });
    const el = document.getElementById('cb-paint-status');
    if (el) el.textContent = `✨ Малюю за описом: ${desc}`;
    return;
  }
  if (act === 'paint') {
    // Малювання йде в загальній черзі: вікно можна закрити — портрет сам допишеться в збереженого героя
    const d = computeSheet(s);
    ui.opts.paint(s.id, { name: `${s.name} ${d.S.name} ${d.C.name}`, desc: s.desc || `${d.S.name} ${d.C.name}`, kind: 'hero', label: s.name || d.C.name });
    const el = document.getElementById('cb-paint-status');
    if (el) el.textContent = '🎨 Малюю… Можна зберегти й закрити — портрет додасться сам, щойно буде готовий.';
    return;
  }
  if (act === 'save') return finish(true);
  if (act === 'close') return finish(false);
  if (act === 'pdf') return printSheet();
  if (act === 'tolib') return ui.opts.toLib?.(s);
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
// Готовий портрет: якщо цей герой зараз відкритий у конструкторі — показати одразу
export function builderPortrait(id, url, status = '') {
  if (revBuilderPortrait(id, url, status)) return true;
  if (!ui || ui.root.classList.contains('hidden') || ui.sheet?.id !== id) return false;
  if (url) { ui.sheet.portrait = url; changed(); }
  const el = document.getElementById('cb-paint-status');
  if (el) el.textContent = status || (url ? 'Готово ✨' : '');
  return true;
}

export function openBuilder(sheet, opts = {}) {
  if (sheet?.mode === 'reverse' || (!sheet && opts.reverse)) return openRevBuilder(sheet, opts);
  if (!ui) {
    const root = document.createElement('div');
    root.id = 'cb-modal';
    root.className = 'hidden';
    root.innerHTML = `<div class="cb-win">
      <div class="cb-top"><b>🧙 Конструктор персонажа</b><span class="cb-sp"></span>
        <button data-act="pdf" title="Зберегти аркуш героя в PDF або надрукувати">📄 PDF</button><button data-act="place" class="cb-place"></button><button data-act="tolib" title="Зберегти героя в бібліотеку персонажів">📚 В бібліотеку</button><button data-act="save" class="primary cb-save">💾 Зберегти</button><button data-act="close" title="Закрити">✖</button></div>
      <div class="cb-main"><nav class="cb-nav">${STEPS.map(([id, n]) => `<button data-step="${id}">${n}</button>`).join('')}</nav>
        <div class="cb-body"></div><div class="cb-sheet"></div></div></div>`;
    document.body.appendChild(root);
    ui = { root, nav: root.querySelector('.cb-nav'), body: root.querySelector('.cb-body'), sheetEl: root.querySelector('.cb-sheet') };
    root.addEventListener('click', onClick);
    root.addEventListener('change', (e) => { if (e.target.type === 'file') onFile(e); else if (!e.target.dataset.text) onInput(e); });
    root.addEventListener('input', (e) => {
      if (e.target.dataset?.notes) return notesInputFrom(e.target);
      if (e.target.dataset.text || e.target.type === 'number') onInput(e);
    });
    // Кнопки форматування не забирають курсор із нотаток
    root.addEventListener('mousedown', (e) => { if (e.target.closest('.cb-fmt button')) e.preventDefault(); });
    // Вставка в нотатки — лише простий текст (без чужих стилів і розмітки)
    root.addEventListener('paste', (e) => {
      if (!e.target.closest?.('.cb-notes')) return;
      e.preventDefault();
      document.execCommand('insertText', false, e.clipboardData.getData('text/plain'));
    });
    root.addEventListener('keydown', (e) => {
      if (!e.target.closest?.('.cb-notes') || !(e.ctrlKey || e.metaKey)) return;
      const f = { b: 'bold', i: 'italic' }[e.key.toLowerCase()] || { 'и': 'bold', 'ш': 'italic' }[e.key.toLowerCase()];
      if (f) { e.preventDefault(); applyFmt(f); }
    });
    root.addEventListener('keydown', (e) => { if (e.key === 'Escape') finish(false); e.stopPropagation(); });
  }
  ui.sheet = { ...newSheet(), ...structuredClone(sheet || {}) };
  ui.opts = opts;
  ui.dirty = !sheet;
  ui.levelNews = '';
  ui.upTarget = '';
  ui.spellCls = 0;
  ui.step = sheet ? 'levels' : 'class';
  const pl = ui.root.querySelector('.cb-place');
  pl.textContent = opts.placeLabel || '🗺️ На карту';
  pl.classList.toggle('hidden', !opts.place);
  ui.root.classList.remove('hidden');
  document.body.classList.add('cb-open');
  renderStep();
  renderSheet();
}
