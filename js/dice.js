// Кубики: формули на кшталт 2d6+3, 4d6kh3, d20-1, 1d% ; перевага/перешкода для d20.

function rand(n) {
  const a = new Uint32Array(1);
  const lim = Math.floor(0x100000000 / n) * n;
  let v;
  do { crypto.getRandomValues(a); v = a[0]; } while (v >= lim);
  return (v % n) + 1;
}

export function rollFormula(input, mode = 'normal') {
  // Підтримуємо і "к" (2к6), і "d"
  const src = String(input).replace(/\s+/g, '').toLowerCase().replace(/[кk](?=\d|%)/g, (m, i, s) => (s[i - 1] === 'h' || s[i - 1] === 'l' ? m : 'd'));
  if (!src) throw new Error('Порожня формула');
  const re = /([+-])?(?:(\d*)d(\d+|%)(?:(kh|kl)(\d+))?|(\d+))/y;
  let pos = 0, total = 0, first = true, advDone = false;
  const parts = [];
  while (pos < src.length) {
    re.lastIndex = pos;
    const m = re.exec(src);
    if (!m) throw new Error(`Не розумію: «${src.slice(pos)}»`);
    if (!first && !m[1]) throw new Error(`Між частинами потрібен + або −`);
    pos = re.lastIndex;
    first = false;
    const sign = m[1] === '-' ? -1 : 1;
    if (m[6] !== undefined) {
      total += sign * +m[6];
      parts.push({ flat: sign * +m[6] });
      continue;
    }
    let count = m[2] === '' ? 1 : +m[2];
    const sides = m[3] === '%' ? 100 : +m[3];
    if (count < 1 || count > 100 || sides < 2 || sides > 1000) throw new Error('Забагато або замало кубиків');
    let keep = m[4] ? { mode: m[4], n: +m[5] } : null;
    if (!keep && !advDone && mode !== 'normal' && sides === 20 && count === 1) {
      count = 2;
      keep = { mode: mode === 'adv' ? 'kh' : 'kl', n: 1 };
      advDone = true;
    }
    const rolls = Array.from({ length: count }, () => rand(sides));
    let kept = rolls.map((_, i) => i);
    if (keep) {
      kept = kept.slice().sort((a, b) => (keep.mode === 'kh' ? rolls[b] - rolls[a] : rolls[a] - rolls[b])).slice(0, Math.min(keep.n, count));
    }
    const sum = kept.reduce((s, i) => s + rolls[i], 0);
    total += sign * sum;
    parts.push({ sides, sign, rolls, kept });
  }
  const d20 = parts.find((p) => p.sides === 20 && p.kept.length === 1);
  const nat = d20 ? d20.rolls[d20.kept[0]] : null;
  const min = parts.reduce((s, p) => s + (p.flat ?? p.sign * (p.sign > 0 ? p.kept.length : p.kept.length * p.sides)), 0);
  const max = parts.reduce((s, p) => s + (p.flat ?? p.sign * (p.sign > 0 ? p.kept.length * p.sides : p.kept.length)), 0);
  return { formula: String(input).trim(), total, parts, nat, min, max };
}

// Текстове пояснення: [14, ~~7~~] +3
export function describeRoll(res) {
  return res.parts.map((p, i) => {
    if (p.flat !== undefined) return `${p.flat < 0 ? '−' : '+'}${Math.abs(p.flat)}`;
    const dice = p.rolls.map((v, j) => (p.kept.includes(j) ? `${v}` : `<s>${v}</s>`)).join(', ');
    const sign = p.sign < 0 ? '−' : i ? '+' : '';
    return `${sign}[${dice}]`;
  }).join(' ');
}
