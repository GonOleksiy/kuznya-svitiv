// Генерація локацій через ШІ. Три способи:
//  free   — безкоштовні ШІ по черзі (Groq → Gemini → OpenRouter → Mistral → Cerebras → Pollinations):
//           якщо одна вичерпала ліміт, програма сама бере наступну;
//  chat   — безкоштовно вручну: копіюєш запит у будь-який чат і вставляєш відповідь;
//  claude — платний ключ Anthropic API.
// Усі три повертають однаковий план, який mapgen.layoutToMap() малює.
import { PROP_TYPES } from './mapgen.js';
import { aiLangWord } from './i18n.js';
import { ICONS, SIZES } from './tokens.js';

export const PROVIDERS = {
  free: { label: '🆓 Автоматично: безкоштовні ШІ по черзі', mode: 'free' },
  chat: { label: '🆓 Будь-який чат (ChatGPT, Gemini…) — вручну', mode: 'chat' },
  claude: { label: '💳 Claude API — платний ключ', mode: 'paid' },
};

const keyName = (provider) => `kuznya-svitiv.key.${provider}`;
export function getApiKey(provider) {
  try { return localStorage.getItem(keyName(provider)) || ''; } catch { return ''; }
}
export function setApiKey(provider, key) {
  try {
    if (key) localStorage.setItem(keyName(provider), key);
    else localStorage.removeItem(keyName(provider));
  } catch { /* приватне вікно — ключ просто не запам'ятається */ }
}

const STYLES = ['dungeon', 'cave', 'tavern', 'forest'];
const AREA_TYPES = ['room', 'corridor', 'building', 'wall', 'water', 'path', 'grass', 'void'];

/* ---------------- Схема плану ---------------- */
const int = { type: 'integer' };
const rect = { x: int, y: int, w: int, h: int };
const LAYOUT_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['name', 'intro', 'style', 'outside', 'areas', 'doors', 'props', 'creatures'],
  properties: {
    name: { type: 'string' },
    intro: { type: 'string' },
    style: { type: 'string', enum: STYLES },
    outside: { type: 'string', enum: ['void', 'grass'] },
    areas: {
      type: 'array',
      items: {
        type: 'object', additionalProperties: false,
        required: ['type', 'x', 'y', 'w', 'h', 'label', 'notes'],
        properties: { type: { type: 'string', enum: AREA_TYPES }, ...rect, label: { type: 'string' }, notes: { type: 'string' } },
      },
    },
    doors: {
      type: 'array',
      items: { type: 'object', additionalProperties: false, required: ['x', 'y', 'lock'], properties: { x: int, y: int, lock: { type: 'string', enum: ['', 'copper', 'silver', 'gold', 'iron'] } } },
    },
    props: {
      type: 'array',
      items: {
        type: 'object', additionalProperties: false,
        required: ['type', 'x', 'y', 'w', 'h', 'c'],
        properties: { type: { type: 'string', enum: PROP_TYPES }, ...rect, c: { type: 'string', enum: ['', 'copper', 'silver', 'gold', 'iron'] } },
      },
    },
    creatures: {
      type: 'array',
      items: {
        type: 'object', additionalProperties: false,
        required: ['name', 'kind', 'icon', 'size', 'hp', 'x', 'y'],
        properties: {
          name: { type: 'string' },
          kind: { type: 'string', enum: ['monster', 'npc'] },
          icon: { type: 'string', enum: ICONS.map((i) => i.id) },
          size: { type: 'string', enum: Object.keys(SIZES) },
          hp: int, x: int, y: int,
        },
      },
    },
  },
};

/* ---------------- Інструкції для ШІ ---------------- */
const RULES = `Ти — досвідчений Майстер D&D 5e і картограф. Ти проєктуєш бойові карти на квадратній сітці (1 клітинка = 5 футів) для віртуального столу.

Система координат: x — стовпчик зліва направо (0..ширина-1), y — рядок згори вниз (0..висота-1). Прямокутник {x,y,w,h} займає клітинки від (x,y) до (x+w-1, y+h-1). Усе має вміщатися в межі карти.

Як програма малює план:
- "outside": "void" — усе поза зонами є суцільною скелею (для підземель і печер); "grass" — трава (для будівель і природи).
- Зони малюються по черзі, наступна перекриває попередню:
  - room / corridor — підлога. Навколо підлоги, що межує з "void", стіни з'являються АВТОМАТИЧНО, не малюй їх окремо.
  - building — прямокутник зі стінами по периметру й підлогою всередині (для будинків на траві). Мінімум 3×3.
  - wall — стіна (наприклад, внутрішні перегородки товщиною 1 клітинку всередині building).
  - water, path, grass, void — вода, стежка, трава, скеля.
- doors — двері ставляться на клітинку стіни між двома приміщеннями або між будівлею й вулицею. Двері в стіні будівлі обов'язкові, інакше туди не зайти.
- Коридори мають бути шириною 1–2 клітинки й з'єднувати кімнати. Усі приміщення мають бути досяжні.
- props — предмети стоять на підлозі/траві, не на стінах і не в дверях. w і h зазвичай 1; для довгих (counter, table, rug) можна більше; tent — 2×2, cart — 1×2. tree — лише на траві.
- torch, banner, shelf став на підлогу впритул до стіни — вони самі «повиснуть» на ній. Смолоскипи — по одному на кілька клітинок уздовж стін підземель.
- Замкнені двері: "lock" — колір замка ("copper", "silver", "gold" або "iron"), для звичайних дверей "". Для кожного замка поклади десь у доступному місці (не за цими ж дверима) предмет "key" з тим самим "c". Для інших предметів "c" — "".
- creatures — лише ті істоти, які випливають з опису (або логічні мешканці, якщо майстер про це просить). Став їх на прохідні клітинки, не на стіни. hp — за правилами 5e.
- Залиш вільне місце біля входу, де з'являться герої.

Пиши назву, вступ і нотатки ${aiLangWord()}. "intro" — 2–4 речення атмосферного опису, який майстер прочитає гравцям уголос. У "notes" кожної кімнати коротко: що тут є, пастки, таємниці, скарби. Для коридорів label і notes можуть бути порожніми.

Заповнюй простір щільно й цікаво: не залишай великих порожніх зон без сенсу, але й не захаращуй проходи.`;

// Опис формату текстом — для чатів і моделей без суворої схеми
const FORMAT = `Відповідай ЛИШЕ одним JSON-об'єктом, без пояснень і без тексту до чи після. Формат:
{
  "name": "назва локації",
  "intro": "текст для гравців",
  "style": один з ${STYLES.map((s) => `"${s}"`).join(', ')},
  "outside": "void" або "grass",
  "areas": [ { "type": один з ${AREA_TYPES.map((s) => `"${s}"`).join(', ')}, "x": 0, "y": 0, "w": 5, "h": 4, "label": "назва", "notes": "нотатки" } ],
  "doors": [ { "x": 0, "y": 0, "lock": "" } ],
  "props": [ { "type": один з ${PROP_TYPES.map((s) => `"${s}"`).join(', ')}, "x": 0, "y": 0, "w": 1, "h": 1, "c": "" } ],
  "creatures": [ { "name": "ім'я", "kind": "monster" або "npc", "icon": один з ${ICONS.map((i) => `"${i.id}"`).join(', ')}, "size": один з ${Object.keys(SIZES).map((s) => `"${s}"`).join(', ')}, "hp": 7, "x": 0, "y": 0 } ]
}
Усі числа — цілі. Усі поля обов'язкові.`;

function taskText({ description, width, height, withCreatures }) {
  return `Розмір карти: ${width}×${height} клітинок.
Опис від майстра: ${description || 'на твій смак'}
${withCreatures ? 'Розстав істот, які тут мешкають.' : 'Не додавай істот (масив creatures порожній).'}`;
}

// Повний текст запиту для режиму «будь-який чат»
export function buildChatPrompt(opts) {
  return `${RULES}\n\n${FORMAT}\n\n${taskText(opts)}`;
}

/* ---------------- Розбір і "лагодження" відповіді ---------------- */
// Чати при копіюванні часто додають сміття форматування:
// HTML-коди (&#x20; &nbsp; &quot;), "\" у кінці рядків (переноси Markdown), нерозривні пробіли.
function cleanPasted(text) {
  const named = { nbsp: ' ', quot: '"', amp: '&', lt: '<', gt: '>', apos: "'" };
  return text
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d))
    .replace(/&(nbsp|quot|amp|lt|gt|apos);/g, (_, n) => named[n])
    .replace(/\\\r?\n/g, '\n')
    .replace(/\\\s*$/, '')
    .replace(new RegExp('[\u00a0\u200b\u2028\u2029\ufeff]', 'g'), (c) => (c === '\u00a0' ? ' ' : ''));
}

export function parseLayoutText(text) {
  if (!text || !text.trim()) throw new Error('Відповідь порожня — встав сюди те, що написав ШІ');
  let t = cleanPasted(text).trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
  const a = t.indexOf('{'), b = t.lastIndexOf('}');
  if (a < 0 || b <= a) throw new Error('У відповіді не знайдено JSON. Попроси ШІ відповісти лише JSON-кодом');
  t = t.slice(a, b + 1);
  let raw;
  try {
    raw = JSON.parse(t);
  } catch {
    // Часті огріхи чатів: коми перед дужками, «розумні» лапки
    try {
      raw = JSON.parse(t.replace(/,\s*([}\]])/g, '$1').replace(/[“”]/g, '"'));
    } catch {
      throw new Error('JSON зіпсований (можливо, відповідь обрізалась). Попроси ШІ «продовж» або згенерувати меншу карту');
    }
  }
  return normalizeLayout(raw);
}

const num = (v, d = 0) => (Number.isFinite(+v) ? Math.round(+v) : d);
const str = (v) => (v == null ? '' : String(v));
const arr = (v) => (Array.isArray(v) ? v : []);
const ICON_IDS = new Set(ICONS.map((i) => i.id));

export function normalizeLayout(raw) {
  const l = raw && typeof raw === 'object' ? raw : {};
  const areas = arr(l.areas)
    .filter((a) => AREA_TYPES.includes(a?.type))
    .map((a) => ({ type: a.type, x: num(a.x), y: num(a.y), w: Math.max(1, num(a.w, 1)), h: Math.max(1, num(a.h, 1)), label: str(a.label), notes: str(a.notes) }));
  if (!areas.length) throw new Error('У плані немає жодної кімнати чи зони — спробуй ще раз');
  return {
    name: str(l.name) || 'Локація',
    intro: str(l.intro),
    style: STYLES.includes(l.style) ? l.style : 'dungeon',
    outside: l.outside === 'grass' ? 'grass' : 'void',
    areas,
    doors: arr(l.doors).map((d) => ({ x: num(d?.x, -1), y: num(d?.y, -1), lock: ['copper', 'silver', 'gold', 'iron'].includes(d?.lock) ? d.lock : '' })),
    props: arr(l.props).filter((p) => PROP_TYPES.includes(p?.type))
      .map((p) => ({ type: p.type, x: num(p.x, -1), y: num(p.y, -1), w: Math.max(1, num(p.w, 1)), h: Math.max(1, num(p.h, 1)), c: ['copper', 'silver', 'gold', 'iron'].includes(p.c) ? p.c : '' })),
    creatures: arr(l.creatures).filter((c) => c && typeof c === 'object').map((c) => ({
      name: str(c.name) || 'Істота',
      kind: c.kind === 'npc' ? 'npc' : 'monster',
      icon: ICON_IDS.has(c.icon) ? c.icon : 'goblin',
      size: SIZES[c.size] ? c.size : 'medium',
      hp: Math.max(0, num(c.hp, 7)),
      x: num(c.x, -1),
      y: num(c.y, -1),
    })),
  };
}

/* ---------------- Безкоштовні ШІ: автоматичний ланцюжок ---------------- */
// Порядок — від найкращої до запасної. Якщо одна вичерпала ліміт чи зламалась,
// програма сама переходить до наступної.
class AiError extends Error {
  constructor(message, kind = 'other') { super(message); this.kind = kind; } // kind: key | limit | other
}

export const FREE_AIS = [
  {
    id: 'groq', name: 'Groq', needsKey: true, keyPh: 'gsk_...', keyHelp: 'console.groq.com → API Keys → Create',
    base: 'https://api.groq.com/openai/v1',
    prefer: [/gpt-oss-120b/, /kimi/, /llama-4-maverick/, /qwen/, /llama-3\.3-70b/, /deepseek/, /gpt-oss/],
  },
  { id: 'gemini', name: 'Google Gemini', needsKey: true, keyPh: 'AIza...', keyHelp: 'aistudio.google.com → «Get API key» → «Create API key»' },
  {
    id: 'openrouter', name: 'OpenRouter (безкоштовні моделі)', needsKey: true, keyPh: 'sk-or-...', keyHelp: 'openrouter.ai → Keys → Create Key (без картки)',
    base: 'https://openrouter.ai/api/v1',
    prefer: [/ultra|super/, /deepseek/, /qwen/, /gemma-\d+-(2[6-9]|3\d)b/, /llama/, /gpt-oss/],
  },
  {
    id: 'mistral', name: 'Mistral', needsKey: true, keyPh: '', keyHelp: 'console.mistral.ai → API Keys. Працює лише після активації плану (безкоштовний «Experiment» потребує підтвердження телефоном)',
    base: 'https://api.mistral.ai/v1',
    prefer: [/^mistral-large-latest$/, /^mistral-medium-latest$/, /^magistral-medium-latest$/, /^mistral-small-latest$/],
  },
  {
    id: 'cerebras', name: 'Cerebras', needsKey: true, keyPh: 'csk-...', keyHelp: 'cloud.cerebras.ai → API Keys. Зараз вимагає додати картку (дають $5 кредитів)',
    base: 'https://api.cerebras.ai/v1',
    prefer: [/gpt-oss-120b/, /qwen.*(235|480|max)/, /glm|zai/, /llama-4|llama-?3\.3/, /qwen/],
  },
  {
    id: 'pollinations', name: 'Pollinations', needsKey: true, keyPh: 'sk_... або pk_...', keyHelp: 'enter.pollinations.ai → Keys. Потрібен баланс: поповнення або безкоштовні «Quests»',
    base: 'https://gen.pollinations.ai/v1',
    fixedModels: ['openai'],
  },
];

const ENABLED_KEY = 'kuznya-svitiv.free-ais';
export function getEnabled() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(ENABLED_KEY) || '{}'); } catch { /* нема сховища */ }
  return Object.fromEntries(FREE_AIS.map((a) => [a.id, saved[a.id] !== false]));
}
export function setEnabled(id, on) {
  const cur = getEnabled();
  cur[id] = on;
  try { localStorage.setItem(ENABLED_KEY, JSON.stringify(cur)); } catch { /* нема сховища */ }
}

// Хто вичерпав ліміт — відпочиває 10 хвилин, щоб не витрачати час на марні спроби
const cooldown = new Map();
const COOLDOWN_MS = 10 * 60 * 1000;

function httpError(status, msg, who) {
  if (status === 401 || status === 403) return new AiError(`ключ не підходить (${status})`, 'key');
  if (status === 402) return new AiError('сервіс просить оплату чи підписку для цього ключа', 'key');
  if (status === 429) return new AiError('ліміт вичерпано', 'limit');
  if (status >= 500) return new AiError(`сервер ${who} тимчасово не працює (${status})`);
  return new AiError(`помилка ${status}: ${String(msg).slice(0, 120)}`);
}

async function timedFetch(url, init, ms = 150000) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), ms);
  try {
    return await fetch(url, { ...init, signal: ctl.signal });
  } catch (e) {
    throw new AiError(e.name === 'AbortError' ? 'занадто довго не відповідає' : 'немає зв\'язку');
  } finally {
    clearTimeout(timer);
  }
}

/* ----- Google Gemini ----- */
const GEMINI = 'https://generativelanguage.googleapis.com/v1beta';
let geminiModel = null;

async function geminiFetch(path, key, body) {
  const res = await timedFetch(`${GEMINI}/${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { 'x-goog-api-key': key, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  }, body ? 90000 : 30000);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = data?.error?.message || res.statusText;
    if (res.status === 400 && /api key/i.test(msg)) throw new AiError('ключ не підходить', 'key');
    throw httpError(res.status, msg, 'Google');
  }
  return data;
}

// Найновіші "flash"-моделі бувають перевантажені, тому беремо кілька кандидатів:
// дві найновіші повні й одну "lite" як запасну.
async function pickGeminiModels(key) {
  if (geminiModel) return geminiModel;
  const data = await geminiFetch('models?pageSize=200', key);
  const ok = (data.models || []).filter((m) => (m.supportedGenerationMethods || []).includes('generateContent'))
    .map((m) => m.name)
    .filter((n) => /gemini-\d/.test(n) && /flash/.test(n) && !/(tts|live|image|audio|embedding|vision|omni|preview|exp)/.test(n));
  const ver = (n) => parseFloat((n.match(/gemini-(\d+(?:\.\d+)?)/) || [])[1] || 0);
  ok.sort((a, b) => ver(b) - ver(a));
  const full = ok.filter((n) => !/lite/.test(n)).slice(0, 3);
  const lite = ok.filter((n) => /lite/.test(n)).slice(0, 1);
  geminiModel = [...full, ...lite];
  if (!geminiModel.length) geminiModel = ['models/gemini-flash-latest'];
  return geminiModel;
}

async function runGemini(ai, opts, key, onStatus) {
  const models = await pickGeminiModels(key);
  let last = null;
  for (const model of models) {
    const short = model.replace('models/', '');
    onStatus?.(`${ai.name} (${short}) продумує локацію…`);
    try {
      const data = await geminiFetch(`${model}:generateContent`, key, {
        systemInstruction: { parts: [{ text: `${RULES}\n\n${FORMAT}` }] },
        contents: [{ role: 'user', parts: [{ text: taskText(opts) }] }],
        generationConfig: { responseMimeType: 'application/json', maxOutputTokens: 32000 },
      });
      const cand = data.candidates?.[0];
      if (!cand) throw new AiError('не дав відповіді (фільтр?)');
      if (cand.finishReason === 'MAX_TOKENS') throw new AiError('відповідь обрізалась');
      return { text: (cand.content?.parts || []).map((p) => p.text || '').join(''), model: short };
    } catch (e) {
      if (e.kind === 'key') throw e;
      last = e; // перевантаження, ліміт конкретної моделі чи таймаут — пробуємо наступну модель
      // збійну модель відсуваємо в кінець, щоб наступного разу не чекати на неї
      geminiModel = [...geminiModel.filter((m) => m !== model), model];
    }
  }
  throw last || new AiError('не вдалося');
}

/* ----- Сумісні з OpenAI: Groq, Cerebras, OpenRouter, Mistral, Pollinations ----- */
const modelCache = new Map();
const BAD_MODEL = /(whisper|tts|guard|embed|vision|-vl\b|image|audio|omni|ocr|moderation|lyria|transcri|speech|realtime|codestral|devstral)/i;

async function pickModels(ai, key) {
  if (ai.fixedModels) return ai.fixedModels;
  if (modelCache.has(ai.id)) return modelCache.get(ai.id);
  const res = await timedFetch(`${ai.base}/models`, { headers: key ? { Authorization: `Bearer ${key}` } : {} }, 30000);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw httpError(res.status, data?.error?.message || res.statusText, ai.name);
  let list = (data.data || []).filter((m) => !BAD_MODEL.test(m.id));
  if (ai.id === 'openrouter') {
    list = list.filter((m) => m.pricing && +m.pricing.prompt === 0 && +m.pricing.completion === 0 && (m.context_length || 0) >= 32000);
  }
  const ids = list.map((m) => m.id);
  const rank = (id) => { const i = ai.prefer.findIndex((re) => re.test(id)); return i < 0 ? 99 : i; };
  ids.sort((a, b) => rank(a) - rank(b));
  const chosen = ids.filter((id) => rank(id) < 99).slice(0, 2);
  if (!chosen.length && ids.length) chosen.push(ids[0]);
  if (ai.id === 'openrouter') chosen.push('openrouter/free'); // авто-вибір будь-якої безкоштовної
  if (!chosen.length) throw new AiError('немає доступних моделей');
  modelCache.set(ai.id, chosen);
  return chosen;
}

async function chatCompletion(ai, key, model, opts) {
  const body = {
    model,
    messages: [
      { role: 'system', content: `${RULES}\n\n${FORMAT}` },
      { role: 'user', content: taskText(opts) },
    ],
    response_format: { type: 'json_object' },
    max_tokens: 12000,
  };
  const post = () => timedFetch(`${ai.base}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(key ? { Authorization: `Bearer ${key}` } : {}) },
    body: JSON.stringify(body),
  });
  let res = await post();
  if (res.status === 400 || res.status === 422) {
    // Деякі моделі не вміють JSON-режим або мають менший ліміт відповіді — пробуємо простіше
    delete body.response_format;
    delete body.max_tokens;
    res = await post();
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw httpError(res.status, data?.error?.message || data?.message || data?.detail || res.statusText, ai.name);
  const content = data.choices?.[0]?.message?.content;
  const text = Array.isArray(content) ? content.map((c) => c.text || '').join('') : content || '';
  if (!text.trim()) throw new AiError('порожня відповідь');
  return text;
}

async function runOpenAICompatible(ai, opts, key, onStatus) {
  const models = await pickModels(ai, key);
  let last = null;
  for (const model of models) {
    onStatus?.(`${ai.name} (${model}) продумує локацію…`);
    try {
      return { text: await chatCompletion(ai, key, model, opts), model };
    } catch (e) {
      if (e.kind === 'key' || e.kind === 'limit') throw e;
      last = e;
    }
  }
  throw last || new AiError('не вдалося');
}

/* ----- Ланцюжок ----- */
async function generateFree(opts, onStatus) {
  const enabled = getEnabled();
  const problems = [];
  let attempted = 0;
  for (const ai of FREE_AIS) {
    if (!enabled[ai.id]) continue;
    const key = getApiKey(ai.id);
    if (ai.needsKey && !key) continue;
    if ((cooldown.get(ai.id) || 0) > Date.now()) { problems.push(`${ai.name}: ліміт (відпочиває)`); continue; }
    attempted++;
    try {
      const run = ai.id === 'gemini' ? runGemini : runOpenAICompatible;
      const { text, model } = await run(ai, opts, key, onStatus);
      const layout = parseLayoutText(text);
      return { layout, info: `${ai.name} · ${model}` };
    } catch (e) {
      if (e.kind === 'limit') cooldown.set(ai.id, Date.now() + COOLDOWN_MS);
      const why = e.message || String(e);
      problems.push(`${ai.name}: ${why}`);
      onStatus?.(`${ai.name}: ${why} → пробую наступну…`);
    }
  }
  if (!attempted && !problems.length) {
    throw new Error('Додай хоча б один безкоштовний ключ у «⚙️ Безкоштовні ШІ та ключі» нижче (найкраще почати з Google Gemini — 1 хвилина, без картки). Або обери режим «Будь-який чат» — він працює зовсім без ключів.');
  }
  throw new Error(`Жодна ШІ не спрацювала:\n${problems.join('\n')}\nДодай ще ключ або спробуй режим «Будь-який чат».`);
}

/* ---------------- Claude API (платний ключ) ---------------- */
async function generateWithClaude(opts, key, onStatus) {
  onStatus?.('Завантажую бібліотеку…');
  const { default: Anthropic } = await import('@anthropic-ai/sdk');
  const client = new Anthropic({ apiKey: key, dangerouslyAllowBrowser: true });
  onStatus?.('Claude продумує локацію… (зазвичай 20–90 секунд)');
  let response;
  try {
    response = await client.beta.messages.create({
      model: 'claude-opus-5-5',
      max_tokens: 16000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'medium', format: { type: 'json_schema', schema: LAYOUT_SCHEMA } },
      system: RULES,
      messages: [{ role: 'user', content: taskText(opts) }],
    });
  } catch (err) {
    if (err instanceof Anthropic.AuthenticationError) throw new Error('Ключ API не підходить — перевір його в налаштуваннях');
    if (err instanceof Anthropic.PermissionDeniedError) throw new Error('Цей ключ не має доступу до моделі');
    if (err instanceof Anthropic.RateLimitError) throw new Error('Забагато запитів або закінчився баланс — спробуй трохи пізніше');
    if (err instanceof Anthropic.APIConnectionError) throw new Error('Немає зв\'язку з Anthropic — перевір інтернет');
    if (err instanceof Anthropic.APIError) throw new Error(`Помилка API (${err.status}): ${err.message}`);
    throw err;
  }
  if (response.stop_reason === 'refusal') throw new Error('Claude відмовився генерувати цю локацію — спробуй змінити опис');
  if (response.stop_reason === 'max_tokens') throw new Error('Відповідь вийшла задовгою — спробуй меншу карту або простіший опис');
  const text = response.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
  const u = response.usage;
  return { layout: parseLayoutText(text), info: `токенів: ${u.input_tokens} вхід / ${u.output_tokens} вихід` };
}

export async function generateLayout(provider, opts, onStatus) {
  let res;
  if (provider === 'claude') {
    const key = getApiKey('claude');
    if (!key) throw new Error('Спершу встав ключ у «⚙️ Ключ»');
    res = await generateWithClaude(opts, key, onStatus);
  } else {
    res = await generateFree(opts, onStatus);
  }
  if (!opts.withCreatures) res.layout.creatures = [];
  return res;
}

/* ---------------- Короткий текстовий запит (напр. переклад опису для художника) ---------------- */
// Пробує безкоштовні ШІ по черзі; повертає текст або null, якщо жодна не доступна.
export async function askFreeText(system, user) {
  const enabled = getEnabled();
  for (const ai of FREE_AIS) {
    if (!enabled[ai.id]) continue;
    const key = getApiKey(ai.id);
    if (ai.needsKey && !key) continue;
    if ((cooldown.get(ai.id) || 0) > Date.now()) continue;
    try {
      if (ai.id === 'gemini') {
        const models = await pickGeminiModels(key);
        const data = await geminiFetch(`${models[models.length - 1]}:generateContent`, key, {
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ role: 'user', parts: [{ text: user }] }],
        });
        const text = (data.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('').trim();
        if (text) return text;
        continue;
      }
      const [model] = await pickModels(ai, key);
      const res = await timedFetch(`${ai.base}/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
        body: JSON.stringify({ model, messages: [{ role: 'system', content: system }, { role: 'user', content: user }], max_tokens: 1500 }),
      }, 40000);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 429) cooldown.set(ai.id, Date.now() + COOLDOWN_MS);
        continue;
      }
      const content = data.choices?.[0]?.message?.content;
      const text = (Array.isArray(content) ? content.map((c) => c.text || '').join('') : content || '').trim();
      if (text) return text;
    } catch { /* пробуємо наступну */ }
  }
  return null;
}
