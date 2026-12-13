// Малювання фігурок персонажів (паперові мініатюри) і підписів над ними.
import { COND, condPaths } from './conditions.js';
import { woodOutline, shade, makeCanvas } from './maprender.js';
import { tr } from './i18n.js';

export const ICONS = [
  { id: 'warrior', emoji: '🧔', label: 'Воїн', badge: '⚔️' },
  { id: 'wizard', emoji: '🧙', label: 'Маг', badge: '✨' },
  { id: 'elf', emoji: '🧝', label: 'Ельф / лучник', badge: '🏹' },
  { id: 'rogue', emoji: '🥷', label: 'Розбійник', badge: '🗡️' },
  { id: 'cleric', emoji: '😇', label: 'Жрець', badge: '✝️' },
  { id: 'bard', emoji: '🧑‍🎤', label: 'Бард', badge: '🎵' },
  { id: 'noble', emoji: '🤴', label: 'Шляхтич', badge: '👑' },
  { id: 'peasant', emoji: '🧑‍🌾', label: 'Селянин', badge: '' },
  { id: 'elder', emoji: '👴', label: 'Старець', badge: '📜' },
  { id: 'vampire', emoji: '🧛', label: 'Вампір', badge: '🩸' },
  { id: 'zombie', emoji: '🧟', label: 'Зомбі', badge: '' },
  { id: 'skeleton', emoji: '💀', label: 'Скелет', badge: '🦴' },
  { id: 'goblin', emoji: '👺', label: 'Гоблін', badge: '🗡️' },
  { id: 'ogre', emoji: '👹', label: 'Огр', badge: '' },
  { id: 'troll', emoji: '🧌', label: 'Троль', body: false },
  { id: 'ghost', emoji: '👻', label: 'Привид', body: false },
  { id: 'wolf', emoji: '🐺', label: 'Вовк', body: false },
  { id: 'spider', emoji: '🕷️', label: 'Павук', body: false },
  { id: 'dragon', emoji: '🐉', label: 'Дракон', body: false },
  { id: 'bear', emoji: '🐻', label: 'Ведмідь / звір', body: false },
  { id: 'hand', emoji: '🖐️', label: 'Примарна рука', body: false },
  { id: 'wisp', emoji: '✨', label: 'Вогник / дух', body: false },
  { id: 'blade', emoji: '🗡️', label: 'Летюча зброя', body: false },
  { id: 'flame', emoji: '🔥', label: 'Вогонь', body: false },
  { id: 'guardian', emoji: '🛡️', label: 'Вартовий', body: false },
  { id: 'object', emoji: '📦', label: 'Предмет', body: false },
];
const ICON_BY_ID = Object.fromEntries(ICONS.map((i) => [i.id, i]));

export const SIZES = {
  tiny: { label: 'Крихітний', scale: 0.6, occ: 1 },
  small: { label: 'Малий', scale: 0.85, occ: 1 },
  medium: { label: 'Середній', scale: 1, occ: 1 },
  large: { label: 'Великий (2×2)', scale: 1.8, occ: 2 },
  huge: { label: 'Величезний (3×3)', scale: 2.6, occ: 3 },
  gargantuan: { label: 'Гігантський (4×4)', scale: 3.4, occ: 4 },
};

export const KINDS = {
  hero: { label: 'Герой', color: '#3d7bd9' },
  monster: { label: 'Монстр', color: '#c0392b' },
  npc: { label: 'NPC', color: '#d9a13d' },
};

const FW = 256, FH = 384;
const EMOJI_FONT = '"Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif';

function emoji(ctx, ch, x, y, size) {
  ctx.font = `${size}px ${EMOJI_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(ch, x, y);
}

export function drawFigure(t) {
  const off = makeCanvas(FW, FH), c = off.getContext('2d');
  const ic = ICON_BY_ID[t.icon] || ICONS[0];
  const color = t.color || '#3d7bd9';
  if (ic.body !== false) {
    const gr = c.createLinearGradient(0, 180, 0, 372);
    gr.addColorStop(0, shade(color, 0.25));
    gr.addColorStop(1, shade(color, -0.4));
    c.fillStyle = gr;
    c.beginPath();
    c.moveTo(128 - 54, 196);
    c.quadraticCurveTo(128, 164, 128 + 54, 196);
    c.lineTo(128 + 88, 360);
    c.quadraticCurveTo(128, 378, 128 - 88, 360);
    c.closePath();
    c.fill();
    c.lineWidth = 6;
    c.strokeStyle = 'rgba(0,0,0,0.55)';
    c.stroke();
    c.fillStyle = 'rgba(0,0,0,0.35)';
    c.fillRect(128 - 66, 292, 132, 14);
    if (ic.badge) emoji(c, ic.badge, 128, 246, 56);
    emoji(c, ic.emoji, 128, 112, 150);
  } else {
    emoji(c, ic.emoji, 128, 250, 230);
  }
  return woodOutline(off, 6, color);
}

export function drawFromImage(img, color = '#3d7bd9') {
  const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
  // Чи має картинка прозорий фон? Дивимось на кути.
  const probe = makeCanvas(32, 32), pc = probe.getContext('2d', { willReadFrequently: true });
  pc.drawImage(img, 0, 0, 32, 32);
  const corners = [[0, 0], [31, 0], [0, 31], [31, 31]];
  const transparent = corners.some(([x, y]) => pc.getImageData(x, y, 1, 1).data[3] < 16);

  const off = makeCanvas(FW, FH), c = off.getContext('2d');
  if (transparent) {
    const pad = 12;
    const sc = Math.min((FW - 2 * pad) / iw, (FH - 2 * pad) / ih);
    const dw = iw * sc, dh = ih * sc;
    c.drawImage(img, (FW - dw) / 2, FH - pad - dh, dw, dh);
    return woodOutline(off, 6, color);
  }
  // Звичайне фото/арт → картка-портрет на підставці
  const cw = 224, ch = 320, x = (FW - cw) / 2, y = FH - ch - 10;
  c.save();
  c.beginPath(); c.roundRect(x, y, cw, ch, 18); c.clip();
  const sc = Math.max(cw / iw, ch / ih);
  c.drawImage(img, x + (cw - iw * sc) / 2, y + (ch - ih * sc) / 2, iw * sc, ih * sc);
  c.restore();
  c.lineWidth = 10;
  c.strokeStyle = color;
  c.beginPath(); c.roundRect(x, y, cw, ch, 18); c.stroke();
  return woodOutline(off, 5, color);
}

// 🪵 Дерев'яна табличка над фігуркою — з того ж фарбованого дерева, що й підставка (червона, синя…):
// темна рамка, латунні цвяшки по кутах, ім'я шрифтом Alegreya, хіти в жолобку. Полотно вдвічі більше — щоб було чітко.
const LABEL_FONT = '"Alegreya", "Alegreya Sans", Georgia, serif';
const hexRgb = (c) => {
  const h = String(c || '#8a5a32').replace('#', '');
  const f = h.length === 3 ? h.split('').map((d) => d + d) : [h.slice(0, 2), h.slice(2, 4), h.slice(4, 6)];
  return f.map((v) => parseInt(v, 16) || 0);
};
const plankPats = new Map();
function plankPattern(x, tint) {
  const key = tint || '';
  if (plankPats.has(key)) return plankPats.get(key);
  const c = makeCanvas(256, 96), g = c.getContext('2d');
  // нейтральна світла деревина, яку потім множимо на колір сторони
  const grad = g.createLinearGradient(0, 0, 0, 96);
  grad.addColorStop(0, '#f2e8dc'); grad.addColorStop(0.55, '#ddd0c0'); grad.addColorStop(1, '#c4b4a2');
  g.fillStyle = grad; g.fillRect(0, 0, 256, 96);
  let seed = 11; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 34; i++) {
    const y0 = rnd() * 96, a = 1 + rnd() * 3, f = 0.012 + rnd() * 0.03, ph = rnd() * 6;
    g.strokeStyle = rnd() < 0.6 ? `rgba(60,35,15,${0.12 + rnd() * 0.22})` : `rgba(255,245,230,${0.15 + rnd() * 0.2})`;
    g.lineWidth = 0.6 + rnd() * 1.6;
    g.beginPath(); for (let px = 0; px <= 256; px += 4) g.lineTo(px, y0 + Math.sin(px * f + ph) * a); g.stroke();
  }
  const kx = 40 + rnd() * 170, ky = 20 + rnd() * 50; // сучок
  const kg = g.createRadialGradient(kx, ky, 0, kx, ky, 9);
  kg.addColorStop(0, 'rgba(60,32,12,0.55)'); kg.addColorStop(1, 'rgba(60,32,12,0)');
  g.fillStyle = kg; g.beginPath(); g.ellipse(kx, ky, 14, 6, 0, 0, Math.PI * 2); g.fill();
  // фарба: колір сторони, змішаний з коричневим (як підставка)
  const rgb = hexRgb(tint || '#8a5a32'), br = [138, 90, 50];
  const mix = rgb.map((v, i) => Math.round(tint ? (v * 0.75 + br[i] * 0.25) * 0.72 : br[i] * 1.05));
  g.globalCompositeOperation = 'multiply';
  g.fillStyle = `rgb(${mix.join(',')})`; g.fillRect(0, 0, 256, 96);
  g.globalCompositeOperation = 'source-over';
  const p = x.createPattern(c, 'repeat');
  plankPats.set(key, p);
  return p;
}
function nail(x, cx, cy) {
  const g = x.createRadialGradient(cx - 1, cy - 1, 0.3, cx, cy, 3.6);
  g.addColorStop(0, '#fff3c4'); g.addColorStop(0.45, '#c9a24a'); g.addColorStop(1, '#5a4214');
  x.fillStyle = 'rgba(0,0,0,0.45)'; x.beginPath(); x.arc(cx + 0.6, cy + 1, 3.4, 0, Math.PI * 2); x.fill();
  x.fillStyle = g; x.beginPath(); x.arc(cx, cy, 3.2, 0, Math.PI * 2); x.fill();
}
function plank(x, px, py, w, h, r, tint) {
  x.save(); // тінь і темна рамка
  x.shadowColor = 'rgba(0,0,0,0.6)'; x.shadowBlur = 7; x.shadowOffsetY = 3;
  x.fillStyle = '#1c1008';
  x.beginPath(); x.roundRect(px, py, w, h, r); x.fill();
  x.restore();
  x.save();
  x.beginPath(); x.roundRect(px + 3, py + 3, w - 6, h - 6, Math.max(2, r - 2)); x.clip();
  x.translate(px, py); x.fillStyle = plankPattern(x, tint); x.fillRect(0, 0, w, h); x.translate(-px, -py);
  const sh = x.createLinearGradient(0, py, 0, py + h); // об'єм: світліше зверху, темніше знизу
  sh.addColorStop(0, 'rgba(255,240,210,0.22)'); sh.addColorStop(0.18, 'rgba(255,240,210,0.04)'); sh.addColorStop(0.8, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(0,0,0,0.28)');
  x.fillStyle = sh; x.fillRect(px, py, w, h);
  x.restore();
  x.strokeStyle = 'rgba(255,225,170,0.28)'; x.lineWidth = 1; // фаска
  x.beginPath(); x.roundRect(px + 3.5, py + 3.5, w - 7, h - 7, Math.max(2, r - 3)); x.stroke();
  for (const [nx, ny] of [[px + 9, py + 9], [px + w - 9, py + 9], [px + 9, py + h - 9], [px + w - 9, py + h - 9]]) nail(x, nx, ny);
}
// Вирізаний у дошці жолобок (під смужку хітів чи кружечки)
function groove(x, px, py, w, h, r) {
  x.fillStyle = 'rgba(14,7,2,0.88)';
  x.beginPath(); x.roundRect(px, py, w, h, r); x.fill();
  const ig = x.createLinearGradient(0, py, 0, py + 6); // внутрішня тінь зверху
  ig.addColorStop(0, 'rgba(0,0,0,0.6)'); ig.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = ig; x.beginPath(); x.roundRect(px, py, w, h, r); x.fill();
  x.strokeStyle = 'rgba(255,225,170,0.35)'; x.lineWidth = 1;
  x.beginPath(); x.moveTo(px + r, py + h + 0.5); x.lineTo(px + w - r, py + h + 0.5); x.stroke();
}
// Світлий текст із темним контуром і тінню — читається на будь-якому дереві
const carved = (x, text, cx, cy, maxW, fill = '#fff0d0') => {
  x.lineJoin = 'round';
  x.fillStyle = 'rgba(0,0,0,0.55)'; x.fillText(text, cx + 1, cy + 2.2, maxW);
  x.strokeStyle = 'rgba(25,12,4,0.95)'; x.lineWidth = 4; x.strokeText(text, cx, cy, maxW);
  const g = x.createLinearGradient(0, cy - 14, 0, cy + 14);
  g.addColorStop(0, '#ffffff'); g.addColorStop(1, fill);
  x.fillStyle = g; x.fillText(text, cx, cy, maxW);
};
// Шрифт підвантажується з Google Fonts — коли буде готовий, main.js перемальовує підписи
export const labelFontReady = document.fonts?.load
  ? Promise.all([document.fonts.load(`700 32px ${LABEL_FONT}`, 'Орк Ork'), document.fonts.load(`700 17px ${LABEL_FONT}`, '15 / 15')]).catch(() => {})
  : Promise.resolve();

export function drawLabel(t) {
  const K = 2; // подвійна чіткість
  // Верхня смуга 32 px — значки станів; сама табличка нижче
  const cv = makeCanvas(320 * K, 128 * K), x = cv.getContext('2d');
  x.scale(K, K);
  x.translate(0, 32);
  x.font = `700 32px ${LABEL_FONT}`;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  const tint = t.color || null;
  const name = tr(t.shownName || t.name || '???');
  const tw = Math.min(310, x.measureText(name).width + 44);
  const dmg = Math.max(0, (+t.maxHp || 0) - (+t.hp || 0));
  const hasBar = t.dmgOnly ? dmg > 0 : t.ds || t.maxHp > 0;
  const pw = hasBar ? Math.max(tw, 236) : Math.max(tw, 96);
  plank(x, 160 - pw / 2, 3, pw, hasBar ? 88 : 50, 10, tint);
  carved(x, name, 160, 29, pw - 34);
  x.font = `700 17px ${LABEL_FONT}`;
  if (t.dmgOnly) {
    if (dmg > 0) {
      const s = `💥 ${dmg}`, w = x.measureText(s).width + 26;
      groove(x, 160 - w / 2, 57, w, 24, 8);
      carved(x, s, 160, 70);
    }
  } else if (t.ds) {
    // 💀 Кидки від смерті: три кружечки успіхів і три провалів (або «загинув» / «стабілізований»)
    groove(x, 54, 56, 212, 27, 10);
    if (t.ds.dead || t.ds.stable) {
      carved(x, tr(t.ds.dead ? '☠ Загинув' : '🩹 Стабілізований'), 160, 70, 200, t.ds.dead ? '#ffb2a6' : '#c8f2c9');
    } else {
      const dot = (cx, on, col) => {
        x.beginPath(); x.arc(cx, 69.5, 7.5, 0, Math.PI * 2);
        if (on) {
          const g = x.createRadialGradient(cx - 2, 67, 1, cx, 69.5, 8);
          g.addColorStop(0, '#ffffff'); g.addColorStop(0.35, col); g.addColorStop(1, col);
          x.fillStyle = g;
        } else x.fillStyle = 'rgba(255,230,190,0.06)';
        x.fill();
        x.lineWidth = 2; x.strokeStyle = col; x.stroke();
      };
      for (let i = 0; i < 3; i++) dot(80 + i * 21, i < t.ds.s, '#5fd068');
      x.font = '17px "Segoe UI Emoji", "Segoe UI", sans-serif'; x.fillStyle = '#fff'; x.fillText('💀', 160, 70);
      for (let i = 0; i < 3; i++) dot(198 + i * 21, i < t.ds.f, '#e5493a');
    }
  } else if (t.maxHp > 0) {
    const f = Math.max(0, Math.min(1, t.hp / t.maxHp));
    groove(x, 58, 57, 204, 25, 9);
    const col = f > 0.5 ? ['#8ef07f', '#3fa344', '#256b2a'] : f > 0.25 ? ['#ffe08a', '#d9a62c', '#8a6211'] : ['#ff9a85', '#e0483a', '#8e1d14'];
    if (f > 0) {
      x.save();
      x.beginPath(); x.roundRect(60, 59, 200, 21, 7); x.clip();
      const g = x.createLinearGradient(0, 59, 0, 80); g.addColorStop(0, col[0]); g.addColorStop(0.45, col[1]); g.addColorStop(1, col[2]);
      x.fillStyle = g; x.beginPath(); x.roundRect(60, 59, 200 * f, 21, 7); x.fill();
      x.fillStyle = 'rgba(255,255,255,0.25)'; x.fillRect(60, 60, 200 * f, 4); // блиск
      x.restore();
    }
    carved(x, `${t.hp} / ${t.maxHp}`, 160, 70.5);
  }
  // 🩸 Стани — ряд круглих значків над табличкою (до 7; більше — «+N» на останньому)
  const cs = Array.isArray(t.conds) ? t.conds.filter((c) => COND[c.id]) : [];
  const n = Math.min(cs.length, 7);
  cs.slice(0, n).forEach((c, i) => {
    const cx = 160 + (i - (n - 1) / 2) * 36, cy = -15, col = COND[c.id].color;
    x.beginPath(); x.arc(cx, cy, 15, 0, Math.PI * 2);
    x.fillStyle = 'rgba(24,16,10,0.94)'; x.fill();
    x.lineWidth = 2.5; x.strokeStyle = col; x.stroke();
    if (i === 6 && cs.length > 7) {
      x.font = `700 14px ${LABEL_FONT}`; x.fillStyle = col; x.fillText(`+${cs.length - 6}`, cx, cy + 1);
      return;
    }
    x.save();
    x.translate(cx - 10, cy - 10); x.scale(20 / 512, 20 / 512);
    x.fillStyle = col;
    for (const p of condPaths(c.id)) x.fill(p);
    x.restore();
    const tag = c.lvl > 1 ? String(c.lvl) : c.r > 0 ? String(c.r) : '';
    if (tag) {
      x.font = `700 11px ${LABEL_FONT}`;
      x.beginPath(); x.arc(cx + 11, cy + 10, 7, 0, Math.PI * 2); x.fillStyle = col; x.fill();
      x.fillStyle = '#1a120c'; x.fillText(tag, cx + 11, cy + 10.5);
    }
  });
  return cv;
}
