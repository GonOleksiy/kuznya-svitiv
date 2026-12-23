// Малює дані карти (клітинки + предмети) у 2D-картинку вигляду "зверху".
import { T, makeRng } from './mapgen.js';

export const PALETTES = {
  dungeon: { void: '#141119', floor: '#6c675f', wall: '#4a4450', grass: '#4b7a36', path: '#977852', water: '#2c5f85' },
  cave:    { void: '#17120e', floor: '#6c5844', wall: '#4e4034', grass: '#4b7a36', path: '#977852', water: '#2a5a78' },
  tavern:  { void: '#141119', floor: '#8a5b33', wall: '#5e4330', grass: '#557f3b', path: '#a3845a', water: '#2c6a90' },
  forest:  { void: '#141119', floor: '#7a6a50', wall: '#4f463d', grass: '#4c7b37', path: '#a2835b', water: '#2f6f9a' },
};

// Стилі оформлення: перефарбовують підлогу, стіни, траву, воду; освітлення сцени задає STYLE_LIGHT
export const MAP_STYLES = {
  classic: 'Класичний',
  gothic: 'Готика',
  cartoon: 'Мультяшний',
  infernal: 'Пекло',
  frozen: 'Крига',
  swamp: 'Болото',
  desert: 'Пустеля',
  elven: 'Ельфійський',
};
const STYLE_PAL = {
  gothic: { void: '#0c0a10', floor: '#4a4652', wall: '#2e2a36', grass: '#3a4a34', path: '#5a5048', water: '#1c2a3a' },
  infernal: { void: '#1a0806', floor: '#4a2a22', wall: '#3a1a16', grass: '#4a3a20', path: '#6a3a22', water: '#d4520f' },
  frozen: { void: '#0e1822', floor: '#a9c4d6', wall: '#6f8fa8', grass: '#d8e6ef', path: '#b9ccd8', water: '#7fb6d9' },
  swamp: { void: '#0f140c', floor: '#5a5a3a', wall: '#3a4030', grass: '#3f5a2a', path: '#5f5038', water: '#3f5a36' },
  desert: { void: '#2a1e12', floor: '#c9a66b', wall: '#a0703f', grass: '#c7b077', path: '#d9b884', water: '#3f8fa8' },
  elven: { void: '#14201a', floor: '#b8b29a', wall: '#8a9a7a', grass: '#5f9a4a', path: '#c9b98a', water: '#4fa0b8' },
};
export const STYLE_LIGHT = {
  classic: { bg: 0x120f1c, sky: 0xf3ecff, ground: 0x4a3648, hemi: 1.1, sun: 0xffe6bd, sunInt: 1.75 },
  gothic: { bg: 0x08060c, sky: 0x8a86a8, ground: 0x1a1424, hemi: 0.8, sun: 0xb8b0d8, sunInt: 0.9 },
  cartoon: { bg: 0x1d2440, sky: 0xffffff, ground: 0x6a6a9a, hemi: 1.5, sun: 0xfff2d0, sunInt: 1.6 },
  infernal: { bg: 0x140504, sky: 0xff9a6a, ground: 0x401008, hemi: 0.9, sun: 0xff7a4a, sunInt: 1.2 },
  frozen: { bg: 0x0c1620, sky: 0xdff2ff, ground: 0x4a6a8a, hemi: 1.3, sun: 0xe8f4ff, sunInt: 1.4 },
  swamp: { bg: 0x0a0f08, sky: 0xb8c8a0, ground: 0x2a3420, hemi: 0.9, sun: 0xd8e0b0, sunInt: 1.0 },
  desert: { bg: 0x241a10, sky: 0xfff0d0, ground: 0x806040, hemi: 1.3, sun: 0xfff0c8, sunInt: 1.7 },
  elven: { bg: 0x0e1a14, sky: 0xe8ffe8, ground: 0x3a5a40, hemi: 1.2, sun: 0xfffbe0, sunInt: 1.4 },
};

// Яскравіша версія кольору (для мультяшного стилю)
function brighten(hex, amt) {
  const [r, g, b] = hexToRgb(hex);
  const avg = (r + g + b) / 3;
  const f = (v) => Math.max(0, Math.min(255, Math.round(v + (v - avg) * 0.5 + (255 - v) * amt)));
  return `#${[f(r), f(g), f(b)].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

export function getPalette(theme, style) {
  const base = PALETTES[theme] || PALETTES.dungeon;
  let pal = { ...base };
  if (style === 'cartoon') pal = Object.fromEntries(Object.entries(base).map(([k, v]) => [k, brighten(v, 0.18)]));
  else if (STYLE_PAL[style]) pal = { ...base, ...STYLE_PAL[style] };
  pal.isCave = theme === 'cave';
  pal.style = style || 'classic';
  return pal;
}

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
// amt > 0 — світліше, amt < 0 — темніше
export function shade(hex, amt) {
  const f = (v) => Math.max(0, Math.min(255, Math.round(amt >= 0 ? v + (255 - v) * amt : v * (1 + amt))));
  const [r, g, b] = hexToRgb(hex);
  return `rgb(${f(r)},${f(g)},${f(b)})`;
}

export function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

// Контур навколо непрозорих пікселів — ефект "вирізаної паперової фігурки"
export function outlineCanvas(src, thick, color) {
  const out = makeCanvas(src.width, src.height);
  const o = out.getContext('2d');
  for (let a = 0; a < 360; a += 20) {
    const rad = (a * Math.PI) / 180;
    o.drawImage(src, Math.cos(rad) * thick, Math.sin(rad) * thick);
  }
  o.globalCompositeOperation = 'source-in';
  o.fillStyle = color instanceof HTMLCanvasElement ? o.createPattern(color, 'repeat') : color; // колір або текстура (дерево)
  o.fillRect(0, 0, out.width, out.height);
  o.globalCompositeOperation = 'source-over';
  o.drawImage(src, 0, 0);
  return out;
}

// Текстура дерева для обводки мальованих фігурок: теплі волокна з легкими хвилями
const woodRims = new Map();
// tint — колір сторони: деревину фарбуємо (як підставку) — червона, синя тощо, волокна лишаються видно
function woodTexture(tint = null) {
  const key = tint || '';
  if (woodRims.has(key)) return woodRims.get(key);
  const c = makeCanvas(96, 96), g = c.getContext('2d');
  g.fillStyle = tint ? '#e6ddd2' : '#a0703f'; g.fillRect(0, 0, 96, 96);
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 26; i++) {
    const x0 = rnd() * 96, amp = 1 + rnd() * 3, ph = rnd() * 6.28, l = rnd();
    g.strokeStyle = l < 0.55 ? `rgba(92,58,28,${0.25 + rnd() * 0.35})` : `rgba(214,166,110,${0.2 + rnd() * 0.3})`;
    g.lineWidth = 0.6 + rnd() * 1.6;
    for (const dx of [-96, 0, 96]) {
      g.beginPath();
      for (let y = -4; y <= 100; y += 4) { const x = x0 + dx + Math.sin((y / 96) * 6.283 * 2 + ph) * amp; y === -4 ? g.moveTo(x, y) : g.lineTo(x, y); }
      g.stroke();
    }
  }
  if (tint) { // множимо на колір сторони, змішаний з коричневим і притемнений
    const h = tint.replace('#', ''), f = h.length === 3 ? h.split('').map((d) => parseInt(d + d, 16)) : [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
    const mix = f.map((v, i) => Math.round((v * 0.65 + [138, 90, 50][i] * 0.35) * 0.72));
    g.globalCompositeOperation = 'multiply';
    g.fillStyle = `rgb(${mix.join(',')})`; g.fillRect(0, 0, 96, 96);
    g.globalCompositeOperation = 'source-over';
  }
  woodRims.set(key, c);
  return c;
}
// Фігурка «випиляна з дошки»: дерев'яний край і тонкий темний зріз
export const woodOutline = (src, thick = 6, tint = null) => outlineCanvas(outlineCanvas(src, thick, woodTexture(tint)), 1.5, tint ? '#1e120a' : '#3b2412');

const circle = (ctx, x, y, r) => { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); };
const rrect = (ctx, x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); };

export function renderMapCanvas(map, { skip3d = null, doors3d = false } = {}) {
  const { width: w, height: h, cells, theme } = map;
  const px = Math.max(16, Math.min(64, Math.floor(4096 / Math.max(w, h))));
  const cv = makeCanvas(w * px, h * px);
  const ctx = cv.getContext('2d');
  const pal = getPalette(theme, map.style);
  const r = makeRng(`tex|${theme}|${map.seed}`);
  const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? T.VOID : cells[y * w + x]);

  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) drawCell(ctx, at, x, y, px, pal, theme, r);
  paintNature(ctx, map, px, pal);

  // Бруд: колії вздовж доріг, багнисті плями й витоптана трава біля доріг (окреме зерно — решта текстури та сама)
  if (map.style !== 'frozen' && map.style !== 'desert') {
    const rm = makeRng(`mud|${theme}|${map.seed}`), P = T.PATH;
    const mud = (a) => `rgba(${70 + rm.int(0, 20)},${48 + rm.int(0, 12)},${28 + rm.int(0, 10)},${a})`;
    const blot = (cx, cy, rr, a) => {
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, rr);
      g.addColorStop(0, mud(a)); g.addColorStop(0.7, mud(a * 0.6)); g.addColorStop(1, mud(0));
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.ellipse(cx, cy, rr, rr * rm.range(0.5, 1), rm.range(0, Math.PI), 0, Math.PI * 2); ctx.fill();
    };
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const t = at(x, y), X = x * px, Y = y * px;
      if (t === P) {
        const hz = at(x - 1, y) === P && at(x + 1, y) === P, vt = at(x, y - 1) === P && at(x, y + 1) === P;
        // Колії від возів — тільки на «вулицях» (дорога тягнеться в один бік)
        if (hz !== vt) {
          ctx.strokeStyle = 'rgba(40,26,14,0.28)';
          ctx.lineWidth = px * 0.07;
          for (const o of [0.32, 0.68]) {
            ctx.beginPath();
            if (hz) { ctx.moveTo(X, Y + px * o + Math.sin(x * 0.7) * px * 0.03); ctx.lineTo(X + px, Y + px * o + Math.sin((x + 1) * 0.7) * px * 0.03); }
            else { ctx.moveTo(X + px * o + Math.sin(y * 0.7) * px * 0.03, Y); ctx.lineTo(X + px * o + Math.sin((y + 1) * 0.7) * px * 0.03, Y + px); }
            ctx.stroke();
          }
        }
        if (rm.chance(0.22)) blot(X + rm.next() * px, Y + rm.next() * px, px * rm.range(0.25, 0.55), rm.range(0.25, 0.45));
      } else if (t === T.GRASS) {
        // Трава, витоптана до землі з боку дороги
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          if (at(x + dx, y + dy) !== P || !rm.chance(0.45)) continue;
          blot(X + px * (0.5 + dx * 0.42) + (dy ? rm.range(-0.3, 0.3) * px : 0), Y + px * (0.5 + dy * 0.42) + (dx ? rm.range(-0.3, 0.3) * px : 0), px * rm.range(0.2, 0.4), rm.range(0.3, 0.5));
        }
      }
    }
  }

  // М'які тіні біля стін (додають глибини)
  const solid = (t) => t === T.WALL || t === T.VOID;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const t = at(x, y);
    if (solid(t)) continue;
    const X = x * px, Y = y * px, d = px * 0.38;
    const edges = [
      [at(x - 1, y), X, Y, X + d, Y, X, Y, d, px],
      [at(x + 1, y), X + px, Y, X + px - d, Y, X + px - d, Y, d, px],
      [at(x, y - 1), X, Y, X, Y + d, X, Y, px, d],
      [at(x, y + 1), X, Y + px, X, Y + px - d, X, Y + px - d, px, d],
    ];
    for (const [nt, x0, y0, x1, y1, rx, ry, rw, rh] of edges) {
      if (!solid(nt)) continue;
      const gr = ctx.createLinearGradient(x0, y0, x1, y1);
      gr.addColorStop(0, 'rgba(0,0,0,0.42)');
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = gr;
      ctx.fillRect(rx, ry, rw, rh);
    }
  }

  // Двері — лише на пласкій карті (у 3D стоять справжні двері, значок на підлозі під ними зайвий)
  if (!doors3d) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (at(x, y) !== T.DOOR) continue;
    const horiz = solid(at(x - 1, y)) && solid(at(x + 1, y));
    const X = x * px, Y = y * px, t = px * 0.26;
    ctx.fillStyle = '#6b4220';
    ctx.strokeStyle = '#2e1b0c';
    ctx.lineWidth = Math.max(1, px * 0.05);
    if (horiz) { ctx.fillRect(X, Y + px / 2 - t / 2, px, t); ctx.strokeRect(X, Y + px / 2 - t / 2, px, t); }
    else { ctx.fillRect(X + px / 2 - t / 2, Y, t, px); ctx.strokeRect(X + px / 2 - t / 2, Y, t, px); }
    ctx.fillStyle = '#d4a63a';
    circle(ctx, horiz ? X + px * 0.75 : X + px / 2, horiz ? Y + px / 2 : Y + px * 0.75, px * 0.05);
    ctx.fill();
  }

  for (const p of map.props) {
    // Предмети, що стоять у 3D, лишають на підлозі лише м'яку тінь-пляму
    if (skip3d?.has(p.type)) {
      // Дрібнички на полицях і столах та вивіски на стінах тіні на підлогу не кидають (інакше — чорні плями)
      if (!p.sh && !p.on && p.type !== 'sign') drawContactShadow(ctx, p, px);
    }
    else drawProp(ctx, p, px, r, pal);
  }
  return { canvas: cv, px };
}

// Природні переходи поверх клітинок: плавні береги з піском і глибиною, м'які краї доріг, плями на траві й підлозі.
// Правила гри не змінюються: клітинки ті самі, округлюється лише малюнок.
function paintNature(ctx, map, px, pal) {
  const { width: w, height: h, cells, theme } = map;
  const R = Math.max(4, Math.min(px, 20, Math.floor(Math.sqrt(6e5 / (w * h))))), W = w * R, H = h * R;
  const rgb = (hex) => hexToRgb(hex), mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
  const G = rgb(pal.grass), P = rgb(pal.path), A = rgb(pal.water), hot = pal.style === 'infernal';
  const deepC = mix(A, hot ? [90, 14, 4] : [8, 22, 52], 0.45), shoreC = mix(A, hot ? [255, 190, 60] : [150, 215, 205], 0.42);
  const bank = mix(P, hot ? [30, 10, 6] : [226, 204, 150], 0.35), foam = hot ? [255, 226, 120] : [235, 248, 246];
  // Будівлі й мости «тягнуть» воду та дорогу до себе — біля них край лишається рівним
  const cave = theme === 'cave', soil = (t) => cave && t === T.FLOOR; // у печері берег м'який і до кам'яної підлоги
  const nat = (t) => t === T.GRASS || t === T.PATH || t === T.WATER || soil(t);
  if (cave) { const F = rgb(pal.floor); for (let k = 0; k < 3; k++) G[k] = F[k]; }
  const mw = new Float32Array(w * h), mp = new Float32Array(w * h), dp = new Float32Array(w * h).fill(9);
  let anyW = false;
  for (let i = 0; i < w * h; i++) {
    const t = cells[i];
    mw[i] = t === T.WATER || !nat(t) ? 1 : 0;
    mp[i] = t === T.GRASS || (cave && t !== T.PATH) ? 0 : 1;
    if (t === T.WATER) anyW = true;
    if (t === T.GRASS || t === T.PATH || soil(t)) dp[i] = 0;
  }
  // Відстань до берега (двома проходами) — вода темнішає вглиб
  if (anyW) for (const dir of [1, -1]) for (let n = 0; n < w * h; n++) {
    const i = dir > 0 ? n : w * h - 1 - n, x = i % w, y = (i / w) | 0;
    if (x - dir >= 0 && x - dir < w) dp[i] = Math.min(dp[i], dp[i - dir] + 1);
    if (y - dir >= 0 && y - dir < h) dp[i] = Math.min(dp[i], dp[i - dir * w] + 1);
  }
  let seed = 0;
  for (const ch of String(map.seed)) seed = (seed * 31 + ch.charCodeAt(0)) | 0;
  const N = 64, grid = new Float32Array(N * N), rn = makeRng(`nature|${seed}`);
  for (let i = 0; i < N * N; i++) grid[i] = rn.next();
  const noise = (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
    const g = (a, b) => grid[(b & 63) * N + (a & 63)];
    return (g(xi, yi) * (1 - u) + g(xi + 1, yi) * u) * (1 - v) + (g(xi, yi + 1) * (1 - u) + g(xi + 1, yi + 1) * u) * v;
  };
  const c = makeCanvas(W, H), cx = c.getContext('2d'), img = cx.createImageData(W, H), d = img.data;
  for (let y = 0; y < H; y++) {
    const gy = (y + 0.5) / R - 0.5, y0 = Math.max(0, Math.floor(gy)), y1 = Math.min(h - 1, Math.floor(gy) + 1), fy = Math.max(0, gy - Math.floor(gy)), cy = (y / R) | 0;
    for (let x = 0; x < W; x++) {
      const t = cells[cy * w + ((x / R) | 0)];
      if (t === T.VOID || t === T.WALL) continue;
      const X = (x + 0.5) / R, Y = (y + 0.5) / R, o = (y * W + x) * 4;
      const big = noise(X * 0.28 + 9, Y * 0.28), mid = noise(X * 0.9, Y * 0.9 + 5), fine = noise(X * 3.1, Y * 3.1);
      let col, a;
      if (!nat(t)) { // підлога: теплі й холодні плями замість рівного тону
        const k = big * 0.65 + mid * 0.35 - 0.5;
        col = k > 0 ? (theme === 'tavern' ? [255, 176, 90] : [255, 214, 160]) : [14, 12, 34];
        a = Math.min(0.24, Math.abs(k) * (k > 0 ? 0.4 : 0.75));
      } else {
        const gx = X - 0.5, xf = Math.floor(gx), x0 = Math.max(0, xf), x1 = Math.min(w - 1, xf + 1), fx = gx - xf;
        const lerp = (m) => (m[y0 * w + x0] * (1 - fx) + m[y0 * w + x1] * fx) * (1 - fy) + (m[y1 * w + x0] * (1 - fx) + m[y1 * w + x1] * fx) * fy;
        const wob = (mid - 0.5) * 0.22 + (fine - 0.5) * 0.1;
        const vw = anyW ? lerp(mw) + wob : 0, vp = lerp(mp) + wob;
        if (vw > 0.5) {
          const deep = Math.min(1, Math.max(0, (lerp(dp) - 0.45) / 1.9));
          col = mix(shoreC, deepC, Math.min(1, deep * 0.85 + (big - 0.5) * 0.35 + 0.1));
          if (vw < 0.55 && fine > 0.32) col = mix(col, foam, 0.55);
          a = 0.93;
        } else if (vw > 0.3) {
          const k = (vw - 0.3) / 0.2;
          col = mix(bank, [40, 28, 18], k > 0.75 ? 0.3 : 0.05); // мокрий пісок біля самої води темніший
          a = t === T.WATER ? 1 : Math.min(1, k * 1.8);
        } else if (vp > 0.5) {
          col = mix(P, [54, 36, 20], vp < 0.6 ? 0.3 : (1 - big) * 0.35);
          a = t === T.PATH ? (vp < 0.6 ? 0.45 : 0.28) : 1;
        } else { // трава: від вологої темної до сонячної жовтуватої
          const k = big * 0.6 + mid * 0.4;
          const lit = mix(G, cave ? [230, 190, 140] : [206, 196, 88], cave ? 0.2 : 0.42), wet = mix(G, cave ? [16, 14, 34] : [10, 52, 50], 0.55);
          col = k > 0.5 ? mix(G, lit, Math.min(1, (k - 0.5) * 3.2)) : mix(G, wet, Math.min(1, (0.5 - k) * 3.2));
          if (vp > 0.4) col = mix(col, [30, 40, 16], 0.25);
          a = t === T.GRASS ? 0.62 : soil(t) ? 0.45 : 1;
        }
      }
      d[o] = col[0]; d[o + 1] = col[1]; d[o + 2] = col[2]; d[o + 3] = a * 255;
    }
  }
  cx.putImageData(img, 0, 0);
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(c, 0, 0, w * px, h * px);
  ctx.restore();
}

function drawCell(ctx, at, x, y, s, pal, theme, r) {
  const X = x * s, Y = y * s, t = at(x, y);
  const lw = Math.max(1, s / 32);
  switch (t) {
    case T.VOID: {
      ctx.fillStyle = shade(pal.void, r.range(-0.1, 0.1));
      ctx.fillRect(X, Y, s, s);
      break;
    }
    case T.WALL: {
      ctx.fillStyle = shade(pal.wall, -0.35);
      ctx.fillRect(X, Y, s, s);
      const bh = s / 4;
      for (let row = 0; row < 4; row++) {
        const off = row % 2 ? s / 4 : 0;
        for (let col = -1; col < 2; col++) {
          ctx.fillStyle = shade(pal.wall, r.range(-0.12, 0.12));
          const bx = X + col * (s / 2) + off;
          const x0 = Math.max(X, bx + lw), x1 = Math.min(X + s, bx + s / 2 - lw);
          if (x1 > x0) ctx.fillRect(x0, Y + row * bh + lw, x1 - x0, bh - lw * 2);
        }
      }
      break;
    }
    case T.WATER: {
      ctx.fillStyle = shade(pal.water, r.range(-0.05, 0.05));
      ctx.fillRect(X, Y, s, s);
      ctx.strokeStyle = 'rgba(255,255,255,0.16)';
      ctx.lineWidth = lw * 1.5;
      for (let i = 0; i < 2; i++) {
        const cx = X + r.range(0.2, 0.8) * s, cy = Y + r.range(0.2, 0.8) * s;
        ctx.beginPath(); ctx.arc(cx, cy, s * 0.18, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
      }
      break;
    }
    case T.GRASS: {
      ctx.fillStyle = shade(pal.grass, r.range(-0.04, 0.04));
      ctx.fillRect(X, Y, s, s);
      ctx.lineWidth = lw * 1.4;
      for (let i = 0; i < 7; i++) {
        ctx.strokeStyle = r.chance(0.5) ? shade(pal.grass, -0.25) : shade(pal.grass, 0.18);
        const gx = X + r.next() * s, gy = Y + r.next() * s;
        ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx + r.range(-2, 2) * lw, gy - s * 0.12); ctx.stroke();
      }
      break;
    }
    case T.PATH: {
      ctx.fillStyle = shade(pal.path, r.range(-0.05, 0.05));
      ctx.fillRect(X, Y, s, s);
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = shade(pal.path, r.range(-0.3, 0.2));
        circle(ctx, X + r.next() * s, Y + r.next() * s, s * r.range(0.03, 0.07));
        ctx.fill();
      }
      break;
    }
    default: { // FLOOR і DOOR
      if (theme === 'tavern') {
        const ph = s / 4;
        for (let i = 0; i < 4; i++) {
          ctx.fillStyle = shade(pal.floor, r.range(-0.1, 0.08));
          ctx.fillRect(X, Y + i * ph, s, ph);
          ctx.fillStyle = 'rgba(0,0,0,0.35)';
          ctx.fillRect(X, Y + i * ph, s, lw);
          if (r.chance(0.3)) ctx.fillRect(X + r.next() * s, Y + i * ph, lw, ph);
        }
      } else if (theme === 'cave') {
        ctx.fillStyle = shade(pal.floor, r.range(-0.06, 0.06));
        ctx.fillRect(X, Y, s, s);
        for (let i = 0; i < 4; i++) {
          ctx.fillStyle = r.chance(0.5) ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.06)';
          circle(ctx, X + r.next() * s, Y + r.next() * s, s * r.range(0.1, 0.3));
          ctx.fill();
        }
      } else {
        ctx.fillStyle = shade(pal.floor, r.range(-0.09, 0.09));
        ctx.fillRect(X, Y, s, s);
        ctx.strokeStyle = 'rgba(0,0,0,0.4)';
        ctx.lineWidth = lw;
        ctx.strokeRect(X + lw / 2, Y + lw / 2, s - lw, s - lw);
        if (r.chance(0.45)) {
          ctx.fillStyle = shade(pal.floor, r.range(-0.12, 0.05));
          if (r.chance(0.5)) ctx.fillRect(X + lw, Y + s / 2, s - lw * 2, s / 2 - lw);
          else ctx.fillRect(X + s / 2, Y + lw, s / 2 - lw, s - lw * 2);
        }
        if (r.chance(0.1)) {
          ctx.strokeStyle = 'rgba(0,0,0,0.45)';
          ctx.beginPath();
          let cx = X + r.next() * s, cy = Y + r.next() * s;
          ctx.moveTo(cx, cy);
          for (let i = 0; i < 3; i++) { cx += r.range(-0.2, 0.2) * s; cy += r.range(-0.2, 0.2) * s; ctx.lineTo(cx, cy); }
          ctx.stroke();
        }
      }
    }
  }
}

function drawContactShadow(ctx, p, s) {
  const W = (p.w || 1) * (p.k || 1) * s, H = (p.h || 1) * (p.k || 1) * s;
  const cx = p.x * s + W / 2, cy = p.y * s + H / 2;
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(W, H) * 0.55);
  g.addColorStop(0, 'rgba(0,0,0,0.35)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(cx - W * 0.6, cy - H * 0.6, W * 1.2, H * 1.2);
}

function drawProp(ctx, p, s, r, pal) {
  const X = p.x * s, Y = p.y * s, W = (p.w || 1) * (p.k || 1) * s, H = (p.h || 1) * (p.k || 1) * s;
  const cx = X + W / 2, cy = Y + H / 2;
  const lw = Math.max(1, s * 0.05);
  const shadowOn = () => { ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = s * 0.12; ctx.shadowOffsetX = s * 0.05; ctx.shadowOffsetY = s * 0.07; };
  const shadowOff = () => { ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetX = 0; ctx.shadowOffsetY = 0; };
  ctx.save();
  ctx.lineWidth = lw;
  switch (p.type) {
    case 'obj': { // предмет із набору моделей, коли 3D вимкнено — проста плашка
      shadowOn(); ctx.fillStyle = '#8a6a44'; ctx.fillRect(X + W * 0.12, Y + H * 0.12, W * 0.76, H * 0.76); shadowOff();
      ctx.strokeStyle = '#3e2814'; ctx.strokeRect(X + W * 0.12, Y + H * 0.12, W * 0.76, H * 0.76);
      break;
    }
    case 'barrel':
      shadowOn(); ctx.fillStyle = '#7a4f2a'; circle(ctx, cx, cy, s * 0.33); ctx.fill(); shadowOff();
      ctx.strokeStyle = '#3e2814'; ctx.stroke();
      ctx.strokeStyle = '#5a3a1e'; circle(ctx, cx, cy, s * 0.22); ctx.stroke();
      ctx.fillStyle = '#9a6a3c'; circle(ctx, cx - s * 0.08, cy - s * 0.08, s * 0.06); ctx.fill();
      break;
    case 'crate': {
      const a = s * 0.36;
      ctx.translate(cx, cy); ctx.rotate(r.range(-0.25, 0.25));
      shadowOn(); ctx.fillStyle = '#9b7444'; ctx.fillRect(-a, -a, a * 2, a * 2); shadowOff();
      ctx.strokeStyle = '#5a4022'; ctx.strokeRect(-a, -a, a * 2, a * 2);
      ctx.beginPath(); ctx.moveTo(-a, -a); ctx.lineTo(a, a); ctx.moveTo(a, -a); ctx.lineTo(-a, a); ctx.stroke();
      break;
    }
    case 'chest':
      shadowOn(); ctx.fillStyle = '#6b3f1f'; ctx.fillRect(cx - s * 0.36, cy - s * 0.25, s * 0.72, s * 0.5); shadowOff();
      ctx.strokeStyle = '#2e1a0b'; ctx.strokeRect(cx - s * 0.36, cy - s * 0.25, s * 0.72, s * 0.5);
      ctx.fillStyle = '#d4a63a'; ctx.fillRect(cx - s * 0.05, cy - s * 0.25, s * 0.1, s * 0.5);
      ctx.fillRect(cx - s * 0.36, cy - s * 0.04, s * 0.72, s * 0.08);
      break;
    case 'bones':
      ctx.strokeStyle = '#e8e2d0'; ctx.lineWidth = s * 0.07; ctx.lineCap = 'round';
      for (let i = 0; i < 3; i++) {
        const a = r.next() * Math.PI, l = s * r.range(0.15, 0.3);
        const bx = cx + r.range(-0.2, 0.2) * s, by = cy + r.range(-0.2, 0.2) * s;
        ctx.beginPath(); ctx.moveTo(bx - Math.cos(a) * l, by - Math.sin(a) * l); ctx.lineTo(bx + Math.cos(a) * l, by + Math.sin(a) * l); ctx.stroke();
      }
      ctx.fillStyle = '#efe9da'; circle(ctx, cx + s * 0.18, cy - s * 0.15, s * 0.11); ctx.fill();
      break;
    case 'rubble':
    case 'rock': {
      const n = p.type === 'rock' ? 1 : 4;
      for (let i = 0; i < n; i++) {
        const rx = n === 1 ? cx : cx + r.range(-0.28, 0.28) * s, ry = n === 1 ? cy : cy + r.range(-0.28, 0.28) * s;
        const rad = n === 1 ? s * 0.36 : s * r.range(0.08, 0.15);
        ctx.beginPath();
        for (let k = 0; k < 7; k++) {
          const a = (k / 7) * Math.PI * 2, rr = rad * r.range(0.75, 1.1);
          k ? ctx.lineTo(rx + Math.cos(a) * rr, ry + Math.sin(a) * rr) : ctx.moveTo(rx + Math.cos(a) * rr, ry + Math.sin(a) * rr);
        }
        ctx.closePath();
        shadowOn(); ctx.fillStyle = shade('#7d7a76', r.range(-0.15, 0.1)); ctx.fill(); shadowOff();
        ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.stroke();
      }
      break;
    }
    case 'pillar':
      shadowOn(); ctx.fillStyle = '#9a958d'; circle(ctx, cx, cy, s * 0.4); ctx.fill(); shadowOff();
      ctx.strokeStyle = '#5b5752'; ctx.stroke();
      ctx.fillStyle = '#b3aea5'; circle(ctx, cx, cy, s * 0.27); ctx.fill();
      break;
    case 'table':
      shadowOn(); ctx.fillStyle = '#8b5a2b';
      if (W > s || H > s) rrect(ctx, X + s * 0.1, Y + s * 0.15, W - s * 0.2, H - s * 0.3, s * 0.08);
      else circle(ctx, cx, cy, s * 0.4);
      ctx.fill(); shadowOff();
      ctx.strokeStyle = '#4a2e14'; ctx.stroke();
      ctx.fillStyle = '#e8e2d0';
      for (let i = 0; i < 2; i++) { circle(ctx, cx + r.range(-0.2, 0.2) * s, cy + r.range(-0.15, 0.15) * s, s * 0.06); ctx.fill(); }
      break;
    case 'chair':
      shadowOn(); ctx.fillStyle = '#6b4423'; ctx.fillRect(cx - s * 0.16, cy - s * 0.16, s * 0.32, s * 0.32); shadowOff();
      ctx.strokeStyle = '#3a2412'; ctx.strokeRect(cx - s * 0.16, cy - s * 0.16, s * 0.32, s * 0.32);
      break;
    case 'counter':
      shadowOn(); ctx.fillStyle = '#5e3a1d'; rrect(ctx, X + s * 0.05, Y + s * 0.12, W - s * 0.1, H - s * 0.24, s * 0.06); ctx.fill(); shadowOff();
      ctx.strokeStyle = '#2e1a0b'; ctx.stroke();
      ctx.fillStyle = '#7d5028'; ctx.fillRect(X + s * 0.1, Y + s * 0.2, W - s * 0.2, s * 0.14);
      ctx.fillStyle = '#d9c9a0';
      for (let i = 0; i < (p.w || 1); i++) { circle(ctx, X + (i + 0.5) * s, cy + s * 0.12, s * 0.06); ctx.fill(); }
      break;
    case 'fireplace':
    case 'stove': {
      shadowOn(); ctx.fillStyle = '#6f6a66'; ctx.fillRect(X + s * 0.05, Y + s * 0.05, s * 0.9, s * 0.9); shadowOff();
      ctx.strokeStyle = '#38332f'; ctx.strokeRect(X + s * 0.05, Y + s * 0.05, s * 0.9, s * 0.9);
      ctx.fillStyle = '#211510'; ctx.fillRect(X + s * 0.2, Y + s * 0.2, s * 0.6, s * 0.6);
      const gr = ctx.createRadialGradient(cx, cy, 0, cx, cy, s * 0.3);
      gr.addColorStop(0, '#fff2a8'); gr.addColorStop(0.4, '#ff9a2e'); gr.addColorStop(1, 'rgba(200,40,10,0)');
      ctx.fillStyle = gr; circle(ctx, cx, cy, s * 0.3); ctx.fill();
      if (p.type === 'stove') { ctx.fillStyle = '#2b2b2b'; circle(ctx, cx, cy, s * 0.18); ctx.fill(); }
      break;
    }
    case 'rug':
      ctx.fillStyle = '#7a2430'; rrect(ctx, X + s * 0.1, Y + s * 0.1, W - s * 0.2, H - s * 0.2, s * 0.1); ctx.fill();
      ctx.strokeStyle = '#d4a63a'; ctx.lineWidth = lw * 1.4;
      rrect(ctx, X + s * 0.25, Y + s * 0.25, W - s * 0.5, H - s * 0.5, s * 0.08); ctx.stroke();
      break;
    case 'sack':
      shadowOn(); ctx.fillStyle = '#c9b38a'; ctx.beginPath(); ctx.ellipse(cx, cy, s * 0.3, s * 0.25, r.next(), 0, Math.PI * 2); ctx.fill(); shadowOff();
      ctx.strokeStyle = '#7a6640'; ctx.stroke();
      break;
    case 'mushroom':
      for (let i = 0; i < 3; i++) {
        const mx = cx + r.range(-0.25, 0.25) * s, my = cy + r.range(-0.25, 0.25) * s;
        const glow = pal.isCave;
        ctx.fillStyle = glow ? '#5fd0e0' : '#c8433a';
        if (glow) { ctx.shadowColor = '#5fd0e0'; ctx.shadowBlur = s * 0.3; }
        circle(ctx, mx, my, s * r.range(0.07, 0.12)); ctx.fill(); shadowOff();
        ctx.fillStyle = '#ffffff'; circle(ctx, mx - s * 0.02, my - s * 0.02, s * 0.025); ctx.fill();
      }
      break;
    case 'crystal':
      ctx.shadowColor = '#b48cff'; ctx.shadowBlur = s * 0.4;
      ctx.fillStyle = '#9c74f0';
      ctx.beginPath(); ctx.moveTo(cx, cy - s * 0.35); ctx.lineTo(cx + s * 0.2, cy); ctx.lineTo(cx, cy + s * 0.35); ctx.lineTo(cx - s * 0.2, cy); ctx.closePath(); ctx.fill();
      shadowOff();
      ctx.fillStyle = '#d6c4ff';
      ctx.beginPath(); ctx.moveTo(cx, cy - s * 0.35); ctx.lineTo(cx + s * 0.2, cy); ctx.lineTo(cx, cy); ctx.closePath(); ctx.fill();
      break;
    case 'campfire': {
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        ctx.fillStyle = shade('#8a857e', r.range(-0.2, 0.1));
        circle(ctx, cx + Math.cos(a) * s * 0.34, cy + Math.sin(a) * s * 0.34, s * 0.09); ctx.fill();
      }
      ctx.shadowColor = '#ff9a2e'; ctx.shadowBlur = s * 0.6;
      const gr = ctx.createRadialGradient(cx, cy, 0, cx, cy, s * 0.26);
      gr.addColorStop(0, '#fff2a8'); gr.addColorStop(0.5, '#ff9a2e'); gr.addColorStop(1, '#c0300f');
      ctx.fillStyle = gr; circle(ctx, cx, cy, s * 0.24); ctx.fill();
      break;
    }
    case 'log':
      ctx.translate(cx, cy); ctx.rotate(p.rot || 0);
      shadowOn(); ctx.fillStyle = '#6b4423'; rrect(ctx, -s * 0.45, -s * 0.15, s * 0.9, s * 0.3, s * 0.15); ctx.fill(); shadowOff();
      ctx.strokeStyle = '#3a2412'; ctx.stroke();
      ctx.fillStyle = '#b08350'; circle(ctx, s * 0.38, 0, s * 0.1); ctx.fill();
      break;
    case 'bush':
      shadowOn();
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = r.chance(0.5) ? '#3f6e2c' : '#4f8a36';
        circle(ctx, cx + r.range(-0.18, 0.18) * s, cy + r.range(-0.18, 0.18) * s, s * r.range(0.16, 0.26)); ctx.fill();
      }
      shadowOff();
      break;
    case 'flowers':
      for (let i = 0; i < 7; i++) {
        ctx.fillStyle = r.pick(['#f2d45c', '#e86a8a', '#ffffff', '#a98cf0']);
        circle(ctx, cx + r.range(-0.35, 0.35) * s, cy + r.range(-0.35, 0.35) * s, s * 0.05); ctx.fill();
      }
      break;
    case 'bridge':
      shadowOn(); ctx.fillStyle = '#8a6238'; ctx.fillRect(X, Y, s, s); shadowOff();
      ctx.strokeStyle = '#4a3018';
      for (let i = 0; i <= 4; i++) { ctx.beginPath(); ctx.moveTo(X + (i * s) / 4, Y); ctx.lineTo(X + (i * s) / 4, Y + s); ctx.stroke(); }
      break;
    case 'bed':
      shadowOn(); ctx.fillStyle = '#6b4423'; rrect(ctx, X + s * 0.12, Y + s * 0.06, W - s * 0.24, H - s * 0.12, s * 0.06); ctx.fill(); shadowOff();
      ctx.fillStyle = '#3d5a99'; ctx.fillRect(X + s * 0.18, Y + s * 0.4, W - s * 0.36, H - s * 0.5);
      ctx.fillStyle = '#f1ece0'; rrect(ctx, X + s * 0.22, Y + s * 0.12, W - s * 0.44, s * 0.22, s * 0.06); ctx.fill();
      break;
    case 'well':
      shadowOn(); ctx.fillStyle = '#8a857e'; circle(ctx, cx, cy, s * 0.42); ctx.fill(); shadowOff();
      ctx.strokeStyle = '#4e4a45'; ctx.stroke();
      ctx.fillStyle = '#1d3d55'; circle(ctx, cx, cy, s * 0.26); ctx.fill();
      break;
    case 'altar':
      shadowOn(); ctx.fillStyle = '#5b5560'; ctx.fillRect(X + s * 0.08, Y + s * 0.2, W - s * 0.16, H - s * 0.4); shadowOff();
      ctx.strokeStyle = '#2b282e'; ctx.strokeRect(X + s * 0.08, Y + s * 0.2, W - s * 0.16, H - s * 0.4);
      ctx.fillStyle = '#8b1e2b'; ctx.fillRect(X + s * 0.15, cy - s * 0.06, W - s * 0.3, s * 0.12);
      ctx.shadowColor = '#ffb347'; ctx.shadowBlur = s * 0.3; ctx.fillStyle = '#ffd27a';
      circle(ctx, X + s * 0.2, Y + s * 0.3, s * 0.05); ctx.fill();
      circle(ctx, X + W - s * 0.2, Y + s * 0.3, s * 0.05); ctx.fill();
      break;
    case 'statue':
      shadowOn(); ctx.fillStyle = '#7c7a80'; ctx.fillRect(X + s * 0.12, Y + s * 0.12, s * 0.76, s * 0.76); shadowOff();
      ctx.fillStyle = '#a9a7ad'; circle(ctx, cx, cy, s * 0.26); ctx.fill();
      ctx.fillStyle = '#c8c6cc'; circle(ctx, cx - s * 0.06, cy - s * 0.06, s * 0.1); ctx.fill();
      break;
    case 'stairs': {
      // Запасне 2D-зображення сходів (коли 3D вимкнено)
      const up = p.dir !== 'down';
      ctx.fillStyle = up ? '#8b8781' : '#1a1612';
      ctx.fillRect(X + s * 0.06, Y + s * 0.06, s * 0.88, s * 0.88);
      for (let i = 0; i < 5; i++) {
        ctx.fillStyle = up ? shade('#a39e96', -i * 0.08) : shade('#5e5a55', -i * 0.12);
        ctx.fillRect(X + s * 0.1, Y + s * (0.1 + i * 0.16), s * 0.8, s * 0.12);
      }
      ctx.fillStyle = '#ffd54a';
      ctx.font = `bold ${Math.round(s * 0.4)}px sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(up ? '▲' : '▼', cx, cy);
      break;
    }
    case 'key': { // ключ, що світиться кольором свого замка
      const col = { copper: '#d9783a', silver: '#d8e2ea', gold: '#ffd23f', iron: '#8c96a0' }[p.c] || '#d9783a';
      ctx.shadowColor = col; ctx.shadowBlur = s * 0.3;
      ctx.strokeStyle = col; ctx.lineWidth = s * 0.07;
      circle(ctx, cx - s * 0.14, cy, s * 0.1); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx - s * 0.04, cy); ctx.lineTo(cx + s * 0.24, cy); ctx.lineTo(cx + s * 0.24, cy + s * 0.1);
      ctx.moveTo(cx + s * 0.14, cy); ctx.lineTo(cx + s * 0.14, cy + s * 0.08); ctx.stroke();
      ctx.shadowBlur = 0;
      break;
    }
    case 'torch': case 'candles': case 'lantern':
      ctx.shadowColor = '#ffb347'; ctx.shadowBlur = s * 0.4;
      ctx.fillStyle = '#ffcf6a'; circle(ctx, cx, cy, s * 0.12); ctx.fill();
      ctx.shadowBlur = 0;
      break;
    case 'banner': case 'shelf': case 'weapons': case 'cage': case 'coffin': case 'grave': case 'tent': case 'cart':
    case 'anvil': case 'cauldron': case 'stump': {
      const col = { banner: '#8b1e2b', shelf: '#5c3a1c', weapons: '#8a8f99', cage: '#4a4a4f', coffin: '#4a2e1a', grave: '#8b8781',
        tent: '#9a7a4a', cart: '#8a5a2e', anvil: '#3b3d42', cauldron: '#2b2b2e', stump: '#6b4423' }[p.type];
      shadowOn(); ctx.fillStyle = col;
      if (p.type === 'cauldron' || p.type === 'stump') { circle(ctx, cx, cy, s * 0.3); ctx.fill(); }
      else ctx.fillRect(X + W * 0.15, Y + H * 0.15, W * 0.7, H * 0.7);
      shadowOff();
      break;
    }
    case 'tree':
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.beginPath(); ctx.ellipse(cx + s * 0.1, cy + s * 0.05, s * 0.55, s * 0.42, 0, 0, Math.PI * 2); ctx.fill();
      break;
    default:
      break;
  }
  ctx.restore();
}

/* ---------- Дерева як паперові фігурки ---------- */
let treeCache = null;
export function treeCanvases() {
  if (treeCache) return treeCache;
  treeCache = [0, 1, 2, 3].map((v) => {
    const c = makeCanvas(256, 384), x = c.getContext('2d');
    const r = makeRng('tree' + v);
    x.fillStyle = '#5b3a22';
    x.beginPath(); x.moveTo(114, 384); x.lineTo(120, 220); x.lineTo(136, 220); x.lineTo(142, 384); x.closePath(); x.fill();
    if (v === 3) {
      const greens = ['#2c5a33', '#346b3b', '#3d7a43'];
      for (let i = 0; i < 3; i++) {
        const top = 30 + i * 80, base = 170 + i * 80, half = 70 + i * 22;
        x.fillStyle = greens[i];
        x.beginPath(); x.moveTo(128, top); x.lineTo(128 + half, base); x.lineTo(128 - half, base); x.closePath(); x.fill();
      }
    } else {
      const base = ['#3f7a34', '#4f8f3c', '#5d8a2e'][v];
      for (let i = 0; i < 7; i++) {
        x.fillStyle = shade(base, r.range(-0.2, 0.1));
        circle(x, 128 + r.range(-55, 55), 150 + r.range(-60, 50), r.range(48, 72)); x.fill();
      }
      for (let i = 0; i < 4; i++) {
        x.fillStyle = shade(base, 0.22);
        circle(x, 100 + r.range(-30, 30), 110 + r.range(-30, 30), r.range(14, 24)); x.fill();
      }
    }
    return outlineCanvas(c, 4, '#1b2618');
  });
  return treeCache;
}
