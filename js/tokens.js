// Малювання фігурок персонажів (паперові мініатюри) і підписів над ними.
import { outlineCanvas, shade, makeCanvas } from './maprender.js';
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
  return outlineCanvas(off, 7, '#ffffff');
}

export function drawFromImage(img, color = '#3d7bd9', rim = null) {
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
    if (rim) return outlineCanvas(outlineCanvas(off, 6, rim), 1.5, '#3b2412'); // вирізано з дошки: дерев'яний край і темний зріз
    return outlineCanvas(off, 7, '#ffffff');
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
  return outlineCanvas(off, 5, '#ffffff');
}

export function drawLabel(t) {
  const cv = makeCanvas(320, 96), x = cv.getContext('2d');
  x.font = 'bold 34px "Segoe UI", system-ui, sans-serif';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  const name = tr(t.shownName || t.name || '???');
  const tw = Math.min(310, x.measureText(name).width + 28);
  x.fillStyle = 'rgba(15,12,20,0.8)';
  x.beginPath(); x.roundRect(160 - tw / 2, 4, tw, 46, 14); x.fill();
  x.fillStyle = '#ffffff';
  x.fillText(name, 160, 28, 290);
  if (t.dmgOnly) {
    const d = Math.max(0, (+t.maxHp || 0) - (+t.hp || 0));
    if (d > 0) {
      x.font = 'bold 18px "Segoe UI", system-ui, sans-serif';
      const s = `💥 ${d}`, w = x.measureText(s).width + 24;
      x.fillStyle = 'rgba(110,20,14,0.85)';
      x.beginPath(); x.roundRect(160 - w / 2, 58, w, 24, 8); x.fill();
      x.fillStyle = '#ffffff';
      x.fillText(s, 160, 71);
    }
  } else if (t.maxHp > 0) {
    const f = Math.max(0, Math.min(1, t.hp / t.maxHp));
    x.fillStyle = 'rgba(0,0,0,0.75)';
    x.beginPath(); x.roundRect(60, 58, 200, 24, 8); x.fill();
    x.fillStyle = f > 0.5 ? '#4cc45a' : f > 0.25 ? '#e2b53a' : '#e0483a';
    if (f > 0) { x.beginPath(); x.roundRect(62, 60, 196 * f, 20, 6); x.fill(); }
    x.font = 'bold 18px "Segoe UI", system-ui, sans-serif';
    x.fillStyle = '#ffffff';
    x.fillText(`${t.hp}/${t.maxHp}`, 160, 71);
  }
  return cv;
}
