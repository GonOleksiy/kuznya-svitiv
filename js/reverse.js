// 🔄 «Реверс» — альтернативні правила бою (система друга автора): замість основної/додаткової дії —
// очки дії (ОД), замість реакції — очки реакції (ОР), замість комірок заклинань — мана, що відновлюється щораунду.
//   ОД   = 12 + 2×СПР + ІНТ            (8 ОД ≈ основна дія, 4 ОД ≈ додаткова)
//   ОР   = 2 + ⌈(СПР + 2×ІНТ) / 3⌉      (кожна дія в чужий хід — 1 ОР)
//   Мана = 120 + 10×ІНТ, відновлення 6 + ІНТ за раунд
// СПР та ІНТ — модифікатори характеристик. Спорядження й ефекти дають бонуси (t.rb), а штрафи на наступний хід
// ворога — t.odPen / t.orPen. Ціна заклинань у мані — наше припущення (у системі друга її не названо): 5 + 10 × рівень.

export const RULES = { srd: 'Класика 5e', reverse: 'Реверс: ОД · ОР · мана' };
export const COST = { action: 8, bonus: 4, reaction: 1 };
export const MANA = { base: 5, perLevel: 10 };

const n = (v) => (Number.isFinite(+v) ? +v : 0);

// Найбільші значення для фігурки
export function revMax(t) {
  const dex = n(t.dexMod), int = n(t.intMod), b = t.rb || {};
  return {
    od: Math.max(0, 12 + 2 * dex + int + n(b.od)),
    or: Math.max(0, 2 + Math.ceil((dex + 2 * int) / 3) + n(b.or)),
    mana: Math.max(0, 120 + 10 * int + n(b.mana)),
    regen: Math.max(0, 6 + int + n(b.regen)),
  };
}
// Поточні значення є завжди (нова фігурка — повна)
export function revEnsure(t) {
  const m = revMax(t);
  if (!Number.isFinite(t.od)) t.od = m.od;
  if (!Number.isFinite(t.or)) t.or = m.or;
  if (!Number.isFinite(t.mana)) t.mana = m.mana;
  return m;
}
// Початок ходу фігурки: ОД і ОР відновлюються (мінус штрафи, накладені ворогами)
export function revStartTurn(t) {
  const m = revMax(t);
  t.od = Math.max(0, m.od - n(t.odPen));
  t.or = Math.max(0, m.or - n(t.orPen));
  delete t.odPen;
  delete t.orPen;
  if (!Number.isFinite(t.mana)) t.mana = m.mana;
}
// Кінець раунду: мана відновлюється всім
export function revRegen(t) {
  const m = revMax(t);
  const before = Number.isFinite(t.mana) ? t.mana : m.mana;
  t.mana = Math.min(m.mana, before + m.regen);
  return t.mana - before;
}
// Відпочинок — усе повне
export function revRest(t) {
  const m = revMax(t);
  Object.assign(t, { od: m.od, or: m.or, mana: m.mana });
  delete t.odPen;
  delete t.orPen;
}
// Ціна заклинання: мана за рівень (з підсиленням), ОД за час творіння, ОР — для реакцій
export function spellCost(sp, slot) {
  const lv = Math.max(sp.level, slot || sp.level);
  const react = /реакц/i.test(sp.time || ''), bonus = /бонус/i.test(sp.time || '');
  return { mana: lv ? MANA.base + MANA.perLevel * lv : 0, od: react ? 0 : bonus ? COST.bonus : COST.action, or: react ? COST.reaction : 0, level: lv };
}
// Модифікатори з аркуша героя
export const revFromSheet = (d) => ({ dexMod: d.m.dex, intMod: d.m.int });
export const revSummary = (dexMod, intMod) => revMax({ dexMod, intMod });

// Коротка смужка для списків: ОД ●●●○ · ОР ●○ · мана
export function revBadge(t) {
  const m = revEnsure(t);
  const pct = m.mana ? Math.round((t.mana / m.mana) * 100) : 0;
  return `<span class="rv" title="ОД ${t.od}/${m.od} · ОР ${t.or}/${m.or} · мана ${t.mana}/${m.mana} (+${m.regen}/раунд)">`
    + `<span class="rv-od">ОД <b>${t.od}</b>/${m.od}</span><span class="rv-or">ОР <b>${t.or}</b>/${m.or}</span>`
    + `<span class="rv-mana"><i style="width:${pct}%"></i><em>${t.mana}</em></span></span>`;
}
