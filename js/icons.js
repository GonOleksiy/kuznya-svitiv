// 🛡 Золоті іконки: емодзі в тексті інтерфейсу замінюються на SVG з game-icons.net (CC BY 3.0).
// Емодзі в коді лишаються як є — заміна йде на льоту, тож і нові написи (журнал, списки) теж отримують іконки.
// Підключається першим (з i18n.js), щоб іконки ставились до перекладу: перекладач бачить уже готові вузли.
import { GI, EMOJI } from './icons-data.js';

const NS = 'http://www.w3.org/2000/svg';
const keys = Object.keys(EMOJI).sort((a, b) => b.length - a.length);
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// Емодзі разом із необов'язковим селектором варіанту (U+FE0F) і пробілом після нього
const RE = new RegExp(`(${keys.map(esc).join('|')})\\uFE0F?`, 'gu');
const TEST = new RegExp(RE.source, 'u');

// Де не можна вставляти SVG: поля вводу, списки вибору, код, полотно
const SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'OPTION', 'SELECT', 'CODE', 'PRE', 'NOSCRIPT', 'CANVAS', 'svg', 'TITLE']);
function skipEl(el) {
  for (let e = el; e; e = e.parentElement) {
    if (SKIP.has(e.tagName) || e.isContentEditable || e.dataset?.noIcon != null) return true;
  }
  return false;
}

// Готова іконка: <svg class="gi" data-e="🎲"><path…/></svg>
export function icon(name, emoji = '') {
  const body = GI[name] ?? GI[EMOJI[name]];
  if (!body) return document.createTextNode(emoji || name);
  const s = document.createElementNS(NS, 'svg');
  s.setAttribute('viewBox', '0 0 512 512');
  s.setAttribute('class', `gi gi-${EMOJI[name] ?? name}`);
  s.setAttribute('aria-hidden', 'true');
  if (emoji) s.dataset.e = emoji;
  s.innerHTML = body;
  return s;
}

function swapText(node) {
  const v = node.nodeValue;
  if (!v || !TEST.test(v) || !node.parentNode || skipEl(node.parentElement)) return;
  const frag = document.createDocumentFragment();
  let last = 0;
  RE.lastIndex = 0;
  for (let m; (m = RE.exec(v));) {
    if (m.index > last) frag.append(v.slice(last, m.index));
    frag.append(icon(EMOJI[m[1]], m[1]));
    last = m.index + m[0].length;
  }
  if (last < v.length) frag.append(v.slice(last));
  // У підписах (label — гнучкий стовпчик) іконка й текст мають лишитись одним рядком
  if (node.parentElement?.tagName === 'LABEL') {
    const span = document.createElement('span');
    span.className = 'gi-t';
    span.append(frag);
    return node.replaceWith(span);
  }
  node.replaceWith(frag);
}

export function swapIcons(root) {
  if (!root) return;
  if (root.nodeType === 3) return swapText(root);
  if (root.nodeType !== 1 && root.nodeType !== 11) return;
  if (root.nodeType === 1 && SKIP.has(root.tagName)) return;
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const list = [];
  for (let n = w.nextNode(); n; n = w.nextNode()) if (TEST.test(n.nodeValue)) list.push(n);
  list.forEach(swapText);
}

// Спільні градієнти для всіх іконок: золото, кров, срібло, темне тиснення
const defs = document.createElementNS(NS, 'svg');
defs.setAttribute('width', '0');
defs.setAttribute('height', '0');
defs.setAttribute('aria-hidden', 'true');
defs.style.position = 'absolute';
defs.innerHTML = `<defs>
<linearGradient id="gi-gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff2c4"/><stop offset=".38" stop-color="#f0c766"/><stop offset=".62" stop-color="#c8892f"/><stop offset="1" stop-color="#7a4f1c"/></linearGradient>
<linearGradient id="gi-blood" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff9a7a"/><stop offset=".5" stop-color="#d9452c"/><stop offset="1" stop-color="#6e140c"/></linearGradient>
<linearGradient id="gi-silver" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".5" stop-color="#bfc6cf"/><stop offset="1" stop-color="#5d6570"/></linearGradient>
<linearGradient id="gi-ink" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5a3a1a"/><stop offset="1" stop-color="#2a170a"/></linearGradient>
<linearGradient id="gi-green" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d8f5a8"/><stop offset=".5" stop-color="#86c25e"/><stop offset="1" stop-color="#3b6a22"/></linearGradient>
</defs>`;
document.body.prepend(defs);

swapIcons(document.body);
new MutationObserver((recs) => {
  for (const m of recs) {
    if (m.type === 'characterData') swapText(m.target);
    else for (const n of m.addedNodes) if (n.isConnected) swapIcons(n);
  }
}).observe(document.body, { subtree: true, childList: true, characterData: true });
