// ШІ-художник: малює персонажів і монстрів у стилі D&D, вирізає фон і готує паперову фігурку.
//  1. AI Horde — волонтерська мережа, безкоштовно й без реєстрації (ключ необов'язковий, дає швидшу чергу).
//  2. Hugging Face (FLUX) — безкоштовний ключ з невеликим щомісячним лімітом.
import { askFreeText, getApiKey } from './ai.js';
import { dictTranslate } from './translate.js';

export const ART_AIS = [
  { id: 'horde', name: 'AI Horde', needsKey: false, keyPh: 'необов\'язково', keyHelp: 'Працює без ключа. Безкоштовний ключ з aihorde.net/register дає пріоритет у черзі' },
  { id: 'hf', name: 'Hugging Face (FLUX) — платно', needsKey: true, keyPh: 'hf_...', keyHelp: 'huggingface.co → Settings → Access Tokens → пресет «Inference». Зараз працює лише з купленими кредитами Hugging Face (~0,3 цента за картинку) або підпискою PRO — без них програма просто пропускає цей варіант' },
];

const CLIENT_AGENT = 'kuznya-svitiv:0.2:anon';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ---------------- Промпт ---------------- */
// Вага (…:1.4) підсилює слова для моделей Stable Diffusion у AI Horde
const BG = '(isolated on plain pure white background:1.4), (empty white backdrop:1.2)';
// Стилі малювання (обираються в панелі «Персонажі»)
export const ART_STYLES = {
  painterly: { label: 'Класика D&D (мальований)', words: 'painterly digital illustration, highly detailed, vivid colors' },
  dark: { label: 'Темне фентезі', words: 'dark fantasy art, gritty, grim, moody, detailed oil painting, muted colors' },
  anime: { label: 'Аніме', words: 'anime style, cel shading, clean lineart, vibrant colors' },
  cartoon: { label: 'Мультяшний', words: 'cartoon style, bold outlines, flat bright colors, cute proportions' },
  watercolor: { label: 'Акварель', words: 'watercolor illustration, soft washes, ink outlines' },
  comic: { label: 'Комікс', words: 'comic book art, bold inked lines, cel shaded' },
  pixel: { label: 'Піксель-арт', words: 'pixel art, 16-bit retro game sprite, crisp pixels' },
};
const ART_STYLE_KEY = 'kuznya-svitiv.art-style';
export function getArtStyle() {
  try { return ART_STYLES[localStorage.getItem(ART_STYLE_KEY)] ? localStorage.getItem(ART_STYLE_KEY) : 'painterly'; } catch { return 'painterly'; }
}
export function setArtStyle(id) {
  try { localStorage.setItem(ART_STYLE_KEY, id); } catch { /* нема сховища */ }
}
const styleChar = (w) => `full body, standing pose, single character, whole figure visible from head to feet, dungeons and dragons fantasy character art, ${w}, soft studio lighting, centered, ${BG}`;
const styleBeast = (w) => `full body, single creature, whole creature visible, dungeons and dragons monster manual illustration, ${w}, soft studio lighting, centered, ${BG}`;
const NEGATIVE = 'text, watermark, signature, logo, frame, border, cropped, cut off, multiple characters, blurry, deformed, extra limbs, (dark background:1.3), background scenery, landscape, room, interior, floor, cast shadow';

// Опис будь-якою мовою (українська, російська, суржик, мікс) → короткий англійський опис для моделі малювання.
// Спершу через безкоштовну текстову ШІ; якщо вона недоступна — через вбудований словник D&D-слів.
async function toEnglish(desc) {
  if (/^[\x00-\x7F]*$/.test(desc)) return desc;
  const res = await askFreeText(
    'You convert fantasy character or monster descriptions into short English prompts for an image generator. '
    + 'The input may be in Ukrainian, Russian, surzhyk (a mix of Ukrainian and Russian), or mixed with English, and may contain slang, typos or transliteration (e.g. "gnom", "pavuk") — understand the meaning anyway. '
    + 'In Ukrainian/Russian D&D slang "гном" usually means a dwarf. '
    + 'Reply with ONE line only, in English, comma-separated. Start with WHAT it is as a noun (e.g. "dwarf cleric", "giant spider with eight hairy legs", "zombie dwarf", "hooded human cultist"). '
    + 'If it is an animal or monster, never describe it as a human. Then visual details: gender, age, clothing, armor, weapon, colors, notable features. No quotes, no explanations, max 40 words.',
    desc,
  ).catch(() => null);
  const line = res?.split('\n').find((l) => l.trim())?.replace(/^["'«]|["'»]$/g, '').trim();
  // ШІ інколи відповідає не англійською — тоді теж беремо словник
  if (line && /^[\x00-\x7F]*$/.test(line)) return line;
  return dictTranslate(desc) || desc;
}

const BEAST_ICONS = new Set(['wolf', 'spider', 'dragon', 'ghost', 'troll', 'slime']);
const BEAST_WORDS = /(spider|wolf|dragon|beast|creature|monster|ooze|slime|bat|rat|bear|snake|serpent|worm|insect|hound|drake|wyrm|golem|elemental|ghost|wraith|shark|octopus|squid|crab)/i;

export async function buildArtPrompt({ desc, name, kind, size, icon }) {
  const base = desc?.trim() || name || 'adventurer';
  const eng = await toEnglish(base);
  const beast = BEAST_ICONS.has(icon) || BEAST_WORDS.test(eng);
  const extra = beast ? '' : kind === 'monster' ? ', menacing villain' : kind === 'npc' ? ', townsfolk' : ', heroic adventurer';
  const big = ['large', 'huge', 'gargantuan'].includes(size) ? ', huge massive' : '';
  const words = ART_STYLES[getArtStyle()].words;
  return { positive: `${eng}${extra}${big}, ${beast ? styleBeast(words) : styleChar(words)}`, negative: NEGATIVE, english: eng };
}

/* ---------------- AI Horde ---------------- */
// Фентезійні моделі від кращих до простіших. Беремо ті, що зараз мають найкоротшу чергу.
const HORDE_MODELS = [
  'Dreamshaper', 'RPG', 'Dungeons and Diffusion', 'Rev Animated', 'Lyriel', 'NeverEnding Dream',
  'Deliberate', 'Deliberate 3.0', 'Epic Diffusion', 'MoonMix Fantasy', 'GhostMix', 'AbsoluteReality', 'stable_diffusion',
];
let hordeModelsCache = { at: 0, list: null };
async function pickHordeModels(signal) {
  if (hordeModelsCache.list && Date.now() - hordeModelsCache.at < 60000) return hordeModelsCache.list;
  try {
    const all = await (await fetch('https://aihorde.net/api/v2/status/models?type=image', { signal })).json();
    const byName = new Map(all.map((m) => [m.name, m]));
    // Моделі з одним художником часто "зависають" у черзі — беремо ті, де художників хоча б двоє
    const solid = HORDE_MODELS.filter((n) => n !== 'stable_diffusion' && byName.get(n)?.count >= 2);
    const avail = solid.length ? solid : HORDE_MODELS.filter((n) => byName.get(n)?.count > 0);
    const list = avail.slice(0, 4);
    hordeModelsCache = { at: Date.now(), list: list.length ? list : ['Dreamshaper', 'Deliberate'] };
  } catch {
    hordeModelsCache = { at: Date.now(), list: ['Dreamshaper', 'Deliberate', 'stable_diffusion'] };
  }
  return hordeModelsCache.list;
}

// AI Horde приймає не більше ~2 замовлень за секунду: кілька одночасних малювань надсилаємо по черзі
let hordeGate = Promise.resolve();
function hordePost(signal, doFetch) {
  const run = hordeGate.then(async () => {
    for (let i = 0; ; i++) {
      const res = await doFetch();
      if (res.status !== 429 || i >= 4 || signal?.aborted) return res;
      await sleep(1500 * (i + 1));
    }
  });
  hordeGate = run.catch(() => {}).then(() => sleep(1100));
  return run;
}

async function hordeGenerate(prompt, key, onStatus, signal) {
  const headers = { 'Content-Type': 'application/json', apikey: key || '0000000000', 'Client-Agent': CLIENT_AGENT };
  const cancel = (jobId) => fetch(`https://aihorde.net/api/v2/generate/status/${jobId}`, { method: 'DELETE', headers: { 'Client-Agent': CLIENT_AGENT } }).catch(() => {});

  // Надсилає замовлення; якщо для розміру бракує "кудосів" — пробує менший
  async function submit(models) {
    const sizes = [[512, 768], [448, 576], [384, 512]];
    let lastMsg = '';
    for (const [width, height] of sizes) {
      const res = await hordePost(signal, () => fetch('https://aihorde.net/api/v2/generate/async', {
        method: 'POST', headers, signal,
        body: JSON.stringify({
          prompt: `${prompt.positive} ### ${prompt.negative}`,
          params: { width, height, steps: 20, n: 1, sampler_name: 'k_euler_a', cfg_scale: 7 },
          nsfw: false, censor_nsfw: true, r2: true, shared: false,
          models,
        }),
      }));
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.id) return data.id;
      lastMsg = data.message || `помилка ${res.status}`;
      if (data.rc !== 'KudosUpfront') break;
    }
    throw new Error(`AI Horde: ${lastMsg}`);
  }

  // Спершу фентезійні моделі; якщо в них довга черга — швидка базова модель
  const fantasy = await pickHordeModels(signal);
  let id = await submit(fantasy);
  let usedFallback = false;
  const t0 = Date.now();
  try {
    while (true) {
      await sleep(3000);
      if (signal?.aborted) throw new Error('скасовано');
      const c = await (await fetch(`https://aihorde.net/api/v2/generate/check/${id}`, { signal })).json();
      if (c.faulted || c.is_possible === false) throw new Error('AI Horde: зараз немає вільних художників, спробуй пізніше');
      if (c.done) break;
      if (!usedFallback && !c.processing && c.wait_time > 90) {
        usedFallback = true;
        cancel(id);
        id = null;
        onStatus?.('Фентезійні художники зайняті — беру швидшого…');
        id = await submit([...new Set(['Deliberate', ...fantasy, 'stable_diffusion'])]);
        continue;
      }
      const secs = Math.round((Date.now() - t0) / 1000);
      onStatus?.(c.processing ? `Малює… (${secs} с)` : `У черзі: місце ${c.queue_position}, ~${c.wait_time} с (минуло ${secs} с)`);
      if (Date.now() - t0 > 5 * 60 * 1000) throw new Error('AI Horde: черга задовга, спробуй пізніше');
    }
    const s = await (await fetch(`https://aihorde.net/api/v2/generate/status/${id}`, { signal })).json();
    const g = s.generations?.[0];
    if (!g?.img) throw new Error('AI Horde не повернув картинку');
    if (g.censored) throw new Error('AI Horde відхилив картинку фільтром — зміни опис');
    id = null; // готово, скасовувати не треба
    return await loadImg(g.img);
  } finally {
    if (id) cancel(id);
  }
}

/* ---------------- Hugging Face ---------------- */
async function hfGenerate(prompt, key, onStatus, signal) {
  onStatus?.('Hugging Face (FLUX) малює…');
  // FLUX.1-schnell через партнера fal-ai (власний сервер HF цю модель більше не обслуговує)
  const res = await fetch('https://router.huggingface.co/fal-ai/fal-ai/flux/schnell', {
    method: 'POST', signal,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
    body: JSON.stringify({ prompt: prompt.positive.replace(/[()]|:\d(\.\d)?/g, ''), image_size: { width: 640, height: 896 }, num_inference_steps: 4, sync_mode: true }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 || res.status === 403) throw new Error('Hugging Face: ключ не підходить');
    if (res.status === 402) throw new Error('Hugging Face: потрібні куплені кредити (безкоштовного ліміту на картинки немає)');
    if (res.status === 429) throw new Error('Hugging Face: забагато запитів, спробуй пізніше');
    throw new Error(`Hugging Face: помилка ${res.status} ${String(data.error?.message || data.error || '').slice(0, 120)}`);
  }
  const url = data.images?.[0]?.url;
  if (!url) throw new Error('Hugging Face не повернув картинку');
  return loadImg(url);
}

function loadImg(src) {
  return new Promise((resolve, reject) => {
    const i = new Image();
    i.crossOrigin = 'anonymous';
    i.onload = () => resolve(i);
    i.onerror = () => reject(new Error('не вдалося завантажити картинку'));
    i.src = src;
  });
}

/* ---------------- Вирізання фону ---------------- */
// Заливка від країв: усе, що схоже на колір фону й з'єднане з краєм, стає прозорим.
export function removeBackground(img, maxH = 512) {
  const k = Math.min(1, maxH / (img.naturalHeight || img.height));
  const w = Math.round((img.naturalWidth || img.width) * k), h = Math.round((img.naturalHeight || img.height) * k);
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, w, h);
  const im = ctx.getImageData(0, 0, w, h), d = im.data;

  // Колір фону — середнє по кутах
  const corners = [[0, 0], [w - 1, 0], [0, h - 1], [w - 1, h - 1], [w >> 1, 0]];
  const bg = [0, 0, 0];
  for (const [x, y] of corners) { const i = (y * w + x) * 4; bg[0] += d[i]; bg[1] += d[i + 1]; bg[2] += d[i + 2]; }
  bg.forEach((v, i) => { bg[i] = v / corners.length; });
  const dist = (i) => Math.hypot(d[i] - bg[0], d[i + 1] - bg[1], d[i + 2] - bg[2]);

  const HARD = 42, SOFT = 80;
  const mark = new Uint8Array(w * h); // 1 = фон
  const stack = [];
  const push = (x, y) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    const p = y * w + x;
    if (mark[p] || dist(p * 4) > HARD) return;
    mark[p] = 1; stack.push(p);
  };
  for (let x = 0; x < w; x++) { push(x, 0); push(x, h - 1); }
  for (let y = 0; y < h; y++) { push(0, y); push(w - 1, y); }
  while (stack.length) {
    const p = stack.pop(), x = p % w, y = (p / w) | 0;
    push(x + 1, y); push(x - 1, y); push(x, y + 1); push(x, y - 1);
  }
  // М'які краї: пікселі біля фону напівпрозорі залежно від схожості з фоном
  let found = 0;
  for (let p = 0; p < w * h; p++) {
    if (mark[p]) { d[p * 4 + 3] = 0; found++; continue; }
    const x = p % w, y = (p / w) | 0;
    const nearBg = (x > 0 && mark[p - 1]) || (x < w - 1 && mark[p + 1]) || (y > 0 && mark[p - w]) || (y < h - 1 && mark[p + w]);
    if (nearBg) {
      const t = Math.min(1, Math.max(0, (dist(p * 4) - HARD) / (SOFT - HARD)));
      d[p * 4 + 3] = Math.round(255 * (0.35 + 0.65 * t));
    }
  }
  ctx.putImageData(im, 0, 0);

  // Чи справді очищено краї? Якщо вздовж рамки лишилось багато непрозорого (підлога, градієнт) —
  // заливка не впоралась, і далі картинкою займеться нейромережа.
  let edgeOpaque = 0, edgeTotal = 0;
  const edge = (x, y) => { edgeTotal++; if (!mark[y * w + x]) edgeOpaque++; };
  for (let x = 0; x < w; x++) { edge(x, 0); edge(x, h - 1); }
  for (let y = 1; y < h - 1; y++) { edge(0, y); edge(w - 1, y); }
  if (found < w * h * 0.08 || edgeOpaque / edgeTotal > 0.12) {
    ctx.drawImage(img, 0, 0, w, h);
    return { canvas: cv, transparent: false };
  }
  return { canvas: cropTransparent(cv), transparent: true };
}

// Обрізає порожні прозорі поля навколо фігурки
function cropTransparent(cv) {
  const w = cv.width, h = cv.height;
  const d = cv.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data;
  let x0 = w, y0 = h, x1 = 0, y1 = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (d[(y * w + x) * 4 + 3] > 20) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  if (x1 < x0) return cv; // усе прозоре — нічого обрізати
  const pad = 4;
  x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(w - 1, x1 + pad); y1 = Math.min(h - 1, y1 + pad);
  const out = document.createElement('canvas');
  out.width = x1 - x0 + 1; out.height = y1 - y0 + 1;
  out.getContext('2d').drawImage(cv, x0, y0, out.width, out.height, 0, 0, out.width, out.height);
  return out;
}

/* ---------------- Нейромережа для складного тла ---------------- */
// Модель (~40–80 МБ) завантажується лише перший раз, далі браузер бере її з кешу.
// Бібліотека @imgly/background-removal (ліцензія AGPL — вільна для некомерційних проєктів).
let imglyPromise = null;
async function mlCutout(img, onStatus, maxH) {
  if (!imglyPromise) imglyPromise = import('https://cdn.jsdelivr.net/npm/@imgly/background-removal@1.7.0/+esm');
  let mod;
  try { mod = await imglyPromise; } catch (e) { imglyPromise = null; throw e; }
  const k = Math.min(1, 768 / (img.naturalHeight || img.height));
  const src = document.createElement('canvas');
  src.width = Math.round((img.naturalWidth || img.width) * k);
  src.height = Math.round((img.naturalHeight || img.height) * k);
  src.getContext('2d').drawImage(img, 0, 0, src.width, src.height);
  const blob = await new Promise((r) => src.toBlob(r, 'image/png'));
  onStatus?.('Нейромережа вирізає фон…');
  await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 50)));
  const out = await mod.removeBackground(blob, {
    progress: (key, cur, total) => {
      if (key.startsWith('fetch')) onStatus?.(`Завантажую нейромережу для фону (лише перший раз): ${total ? Math.round((cur / total) * 100) : 0}%`);
      else onStatus?.('Нейромережа вирізає фон…');
    },
  });
  const url = URL.createObjectURL(out);
  try {
    const cutImg = await loadImg(url);
    const s = Math.min(1, maxH / cutImg.naturalHeight);
    const cv = document.createElement('canvas');
    cv.width = Math.round(cutImg.naturalWidth * s);
    cv.height = Math.round(cutImg.naturalHeight * s);
    cv.getContext('2d').drawImage(cutImg, 0, 0, cv.width, cv.height);
    return cropTransparent(cv);
  } finally {
    URL.revokeObjectURL(url);
  }
}

// Найкраще вирізання: спершу швидка заливка, якщо тло складне — нейромережа.
// force=true — одразу нейромережа (кнопка ✂️ для «довирізання»).
export async function smartCutout(img, onStatus, { force = false, maxH = 512 } = {}) {
  if (!force) {
    const quick = removeBackground(img, maxH);
    if (quick.transparent) return quick.canvas;
  }
  try {
    return await mlCutout(img, onStatus, maxH);
  } catch (e) {
    console.warn('Нейромережа для фону недоступна:', e);
    onStatus?.('Нейромережа недоступна — лишаю картинку як є');
    return removeBackground(img, maxH).canvas;
  }
}

// Для вже збережених картинок (dataURL) — повертає новий dataURL з вирізаним фоном
export async function recutDataURL(dataURL, onStatus) {
  const img = await loadImg(dataURL);
  const cv = await smartCutout(img, onStatus, { force: true });
  return cv.toDataURL('image/webp', 0.88);
}

/* ---------------- Головна функція ---------------- */
// Повертає dataURL готової картинки (WebP з прозорістю) для фігурки.
export async function paintCharacter(info, onStatus, signal) {
  onStatus?.('Готую опис для художника…');
  const prompt = await buildArtPrompt(info);
  const errors = [];
  for (const ai of ART_AIS) {
    const key = getApiKey(ai.id);
    if (ai.needsKey && !key) continue;
    try {
      onStatus?.(`${ai.name}: надсилаю замовлення…`);
      const img = ai.id === 'horde' ? await hordeGenerate(prompt, key, onStatus, signal) : await hfGenerate(prompt, key, onStatus, signal);
      onStatus?.('Вирізаю фон…');
      const canvas = await smartCutout(img, onStatus);
      return { dataURL: canvas.toDataURL('image/webp', 0.88), by: ai.name, prompt: prompt.english };
    } catch (e) {
      if (signal?.aborted) throw e;
      errors.push(e.message);
    }
  }
  throw new Error(errors.join('\n') || 'Немає доступного художника');
}

// Промпт для ручного режиму: користувач малює в будь-якому чаті й вставляє картинку
export async function chatArtPrompt(info) {
  const p = await buildArtPrompt(info);
  return `Намалюй картинку: ${p.positive}. Без тексту і рамок, вертикальний формат.`;
}
