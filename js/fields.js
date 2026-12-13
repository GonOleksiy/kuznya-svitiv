// 🔮 Ефекти поля: ділянки на клітинках, що діють на кожного, хто туди заходить (або починає там хід),
// і разові ефекти (вибух, спалах, хвиля зцілення), які майстер ставить власноруч.
// Поля пресета: shape — 'cyl' (коло, size = радіус, фт) або 'cube' (квадрат, size = сторона, фт);
// enter / turn — коли спрацьовує; save + dc — рятівний кидок; dmg + dtype (+half) — шкода; heal — лікування;
// cond — стан D&D, що ставиться при провалі (класичні правила); fail — що стається при провалі; text — опис; flat — без «завіси» (лише візерунок на підлозі); ring — магічне коло.
import { COND } from './conditions.js';

export const FIELD_PRESETS = [
  { id: 'slow', ic: '🐌', name: 'Уповільнення', color: '#6b8cff', type: 'arcane', shape: 'cyl', size: 10, enter: true, flat: true, ring: true, text: 'Важка місцевість: кожна клітинка коштує вдвічі більше руху.' },
  { id: 'ice', ic: '🧊', name: 'Льодова поверхня', color: '#a8e6ff', type: 'cold', shape: 'cube', size: 15, enter: true, flat: true, save: 'dex', dc: 10, cond: 'prone', fail: 'послизається й падає (збитий з ніг)', text: 'Слизька крига, важка місцевість.' },
  { id: 'fire', ic: '🔥', name: 'Вогняна земля', color: '#ff6a1a', type: 'fire', shape: 'cyl', size: 10, enter: true, turn: true, flat: true, dmg: '2d6', dtype: 'fire', text: 'Полум’я обпікає кожного, хто заходить або починає тут хід.' },
  { id: 'poison', ic: '☠️', name: 'Отруйний туман', color: '#6fcf3f', type: 'poison', shape: 'cyl', size: 15, enter: true, turn: true, save: 'con', dc: 13, cond: 'poisoned', dmg: '2d6', dtype: 'poison', half: true, fail: 'отруєний до кінця свого наступного ходу', text: 'Ядучий туман, ділянка сильно затінена.' },
  { id: 'heal', ic: '💚', name: 'Коло зцілення', color: '#5dff8a', type: 'heal', shape: 'cyl', size: 10, enter: true, turn: true, flat: true, ring: true, heal: '1d8', text: 'Теплі промені лікують кожного, хто тут.' },
  { id: 'ward', ic: '🔮', name: 'Захисне коло', color: '#c9a7ff', type: 'force', shape: 'cyl', size: 10, enter: true, flat: true, ring: true, text: 'Усередині — перевага на рятівні кидки проти магії; виклики й нежить не заходять без дозволу.' },
  { id: 'web', ic: '🕸️', name: 'Павутина', color: '#e8e8e8', type: 'debuff', shape: 'cube', size: 20, enter: true, turn: true, flat: true, save: 'dex', dc: 12, cond: 'restrained', fail: 'обплутаний — не може рухатися, поки не вирветься', text: 'Важка місцевість, слабо затінено.' },
  { id: 'storm', ic: '⚡', name: 'Грозове поле', color: '#9ab8ff', type: 'lightning', shape: 'cyl', size: 15, enter: true, turn: true, save: 'dex', dc: 13, dmg: '3d6', dtype: 'lightning', half: true, text: 'Блискавки б’ють у кожного, хто тут.' },
  { id: 'dark', ic: '🌑', name: 'Магічна темрява', color: '#140a24', type: 'dark', shape: 'cyl', size: 15, enter: true, text: 'Сильно затінено: ні звичайний зір, ні темнозір тут не бачать.' },
  { id: 'holy', ic: '✨', name: 'Освячена земля', color: '#ffe27a', type: 'radiant', shape: 'cyl', size: 15, enter: true, flat: true, ring: true, text: 'Нежить і виклики мають перешкоду на атаки; союзники додають 1к4 до рятівних кидків.' },
  { id: 'mire', ic: '🌊', name: 'Трясовина', color: '#4a8a7a', type: 'acid', shape: 'cube', size: 15, enter: true, flat: true, save: 'str', dc: 11, cond: 'restrained', fail: 'загруз — швидкість 0 до кінця ходу', text: 'В’язке болото, важка місцевість.' },
  { id: 'thorns', ic: '🌿', name: 'Терни', color: '#7fbf3f', type: 'piercing', shape: 'cyl', size: 15, enter: true, flat: true, dmg: '2d4', dtype: 'piercing', text: 'Колючі зарості, важка місцевість.' },
  { id: 'custom', ic: '✏️', name: 'Свій ефект', color: '#7fd6ff', type: 'arcane', shape: 'cyl', size: 10, enter: true, flat: true, text: '' },
];

export const FIELD_SAVES = [['', '—'], ['str', 'СИЛ'], ['dex', 'СПР'], ['con', 'СТА'], ['int', 'ІНТ'], ['wis', 'МДР'], ['cha', 'ХАР']];

// Перевірка й обрізання даних ефекту (від майстра або з мережі)
export function cleanField(f) {
  const str = (v, n) => String(v ?? '').replace(/[<>]/g, '').slice(0, n);
  const formula = (v) => (/^[\dd+\-\s]{0,20}$/i.test(String(v ?? '')) ? String(v ?? '').replace(/\s+/g, '') : '');
  const p = FIELD_PRESETS.find((x) => x.id === f.preset) || FIELD_PRESETS.at(-1);
  return {
    preset: p.id,
    ic: p.ic,
    name: str(f.name, 40) || p.name,
    color: /^#[0-9a-f]{6}$/i.test(f.color) ? f.color : p.color,
    type: p.type,
    shape: f.shape === 'cube' ? 'cube' : 'cyl',
    size: Math.max(5, Math.min(120, Math.round((+f.size || 10) / 5) * 5)),
    enter: !!f.enter,
    turn: !!f.turn,
    flat: !!p.flat,
    ring: !!p.ring,
    save: FIELD_SAVES.some(([k]) => k && k === f.save) ? f.save : '',
    dc: Math.max(1, Math.min(30, parseInt(f.dc, 10) || 10)),
    dmg: formula(f.dmg),
    dtype: str(f.dtype, 12),
    half: !!f.half,
    heal: formula(f.heal),
    fail: str(f.fail, 120),
    cond: COND[f.cond] ? f.cond : '',
    text: str(f.text, 300),
    rounds: Math.max(0, Math.min(100, parseInt(f.rounds, 10) || 0)), // 0 — поки майстер не прибере
  };
}
