// 🌐 Мова інтерфейсу: англійська, російська або українська (обирається в перемикачі).
// Тексти в коді лишаються українськими; для інших мов цей модуль на льоту підміняє
// знайомі фрагменти в тексті сторінки, підказках (title/placeholder) і діалогах.
// Словники — js/lang-en.js і js/lang-ru.js (вантажиться лише потрібний).

import './icons.js'; // іконки ставляться раніше за переклад

import { lang, LANGS, setLang } from './langpick.js';
export { lang, LANGS, setLang };
// Якою мовою ШІ пише назви, описи кімнат тощо
export const aiLangWord = () => ({ ru: 'російською (русский язык)', en: 'англійською (English)' }[lang] || 'українською');

let dict = null;
let re = null;
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Переклад довільного рядка: кожен знайомий фрагмент замінюється, решта (імена, описи гравців) лишається
export function tr(s) {
  if (!re || !s || typeof s !== 'string') return s;
  if (dict.has(s)) return dict.get(s);
  // Окремі сполучники «і» / «й» між словами (у словник не потрапляють — надто короткі)
  const out = s.replace(re, (m) => dict.get(m) ?? m);
  if (lang === 'en') return out.replace(/(\s)(?:і|й|та)(?=\s)/g, '$1and').replace(/(\d|^|[\s(+])к(?=\d)/g, '$1d');
  return out.replace(/(\s)[ій](?=\s)/g, '$1и');
}

// Імена латинкою (для англійської): українська національна транслітерація
const LAT = { а: 'a', б: 'b', в: 'v', г: 'h', ґ: 'g', д: 'd', е: 'e', є: 'ie', ж: 'zh', з: 'z', и: 'y', і: 'i', ї: 'i', й: 'i', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'kh', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'shch', ь: '', ю: 'iu', я: 'ia', '’': '', ы: 'y', э: 'e', ё: 'yo', ъ: '' };
const LAT0 = { є: 'ye', ї: 'yi', й: 'y', ю: 'yu', я: 'ya' };
export const latin = (s) => String(s).replace(/[\u0400-\u04ff’]/g, (c, i, all) => {
  const l = c.toLowerCase();
  const t = (!i || !/\p{L}/u.test(all[i - 1])) && LAT0[l] ? LAT0[l] : (LAT[l] ?? c);
  return c === l ? t : t.charAt(0).toUpperCase() + t.slice(1);
});

const SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'CODE', 'PRE', 'NOSCRIPT']);
const ATTRS = ['title', 'placeholder', 'aria-label'];
const done = new WeakMap(); // вузол → останній записаний текст (щоб не перекладати двічі)

function skipEl(el) {
  for (let e = el; e; e = e.parentElement) {
    if (SKIP.has(e.tagName) || e.isContentEditable || e.dataset?.noTr != null) return true;
  }
  return false;
}
function trText(node) {
  const v = node.nodeValue;
  if (!v || done.get(node) === v || !/[А-Яа-яІіЇїЄєҐґ]/.test(v)) return;
  if (skipEl(node.parentElement)) return;
  const nv = tr(v);
  done.set(node, nv);
  if (nv !== v) node.nodeValue = nv;
}
function trAttrs(el) {
  for (const a of ATTRS) {
    const v = el.getAttribute?.(a);
    if (v && /[А-Яа-яІіЇїЄєҐґ]/.test(v)) {
      const nv = tr(v);
      if (nv !== v) el.setAttribute(a, nv);
    }
  }
  if (el.tagName === 'INPUT' && (el.type === 'button' || el.type === 'submit') && el.value) {
    const nv = tr(el.value);
    if (nv !== el.value) el.value = nv;
  }
}
function trTree(root) {
  if (root.nodeType === 3) return trText(root);
  if (root.nodeType !== 1 && root.nodeType !== 9 && root.nodeType !== 11) return;
  if (root.nodeType === 1) {
    if (SKIP.has(root.tagName)) return;
    trAttrs(root);
  }
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    if (n.nodeType === 3) trText(n);
    else trAttrs(n);
  }
}

if (lang !== 'uk') {
  document.documentElement.lang = lang;
  try {
    const { default: D } = await (lang === 'en' ? import('./lang-en.js') : import('./lang-ru.js'));
    dict = new Map(Object.entries(D).filter(([k, v]) => k && v && k !== v));
    // Емодзі в тексті стають окремими іконками (icons.js), тож фрази ріжемо по емодзі на шматки
    const EMO = /[\p{Extended_Pictographic}←-⇿⬀-⯿️‍]+/u;
    for (const [k, v] of [...dict]) {
      if (!EMO.test(k)) continue;
      const ks = k.split(EMO), vs = v.split(EMO);
      if (ks.length !== vs.length) continue;
      ks.forEach((a, i) => {
        const ka = a.trim(), va = vs[i].trim();
        if (ka.length > 2 && va && ka !== va && !dict.has(ka)) dict.set(ka, va);
      });
    }
    const keys = [...dict.keys()].sort((a, b) => b.length - a.length).map(esc);
    // Фрагмент має стояти окремо: не всередині іншого слова
    re = new RegExp(`(?<![\\p{L}\\p{N}])(?:${keys.join('|')})(?![\\p{L}\\p{N}])`, 'gu');
  } catch (e) {
    console.warn('Словник перекладу не завантажився', e);
  }
  if (re) {
    document.title = tr(document.title);
    trTree(document.body);
    new MutationObserver((list) => {
      for (const m of list) {
        if (m.type === 'characterData') trText(m.target);
        else if (m.type === 'attributes') trAttrs(m.target);
        else for (const n of m.addedNodes) trTree(n);
      }
    }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
    // Діалоги браузера
    for (const f of ['alert', 'confirm', 'prompt']) {
      const orig = window[f].bind(window);
      window[f] = (msg, ...rest) => orig(tr(String(msg ?? '')), ...rest);
    }
  }
}

// Перемикачі мови: біля назви (комп'ютер) і у вкладці «Гра» (телефон)
for (const slot of [document.querySelector('.brand'), document.querySelector('#lang-slot')]) {
  if (!slot) continue;
  const sel = document.createElement('select');
  sel.className = 'lang-select';
  sel.dataset.noTr = '';
  sel.title = 'Language / Мова / Язык';
  sel.innerHTML = Object.entries(LANGS).map(([k, v]) => `<option value="${k}"${k === lang ? ' selected' : ''}>${v}</option>`).join('');
  sel.addEventListener('change', () => setLang(sel.value));
  slot.append(sel);
}
