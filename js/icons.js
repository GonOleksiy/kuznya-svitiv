// 🛡 Золоті іконки: емодзі в тексті інтерфейсу замінюються на SVG з game-icons.net (CC BY 3.0).
// Емодзі в коді лишаються як є — заміна йде на льоту, тож і нові написи (журнал, списки) теж отримують іконки.
// Підключається першим (з i18n.js), щоб іконки ставились до перекладу: перекладач бачить уже готові вузли.
import { GI, EMOJI } from './icons-data.js';

// Свої іконки (немає в game-icons): перетягування на чотири боки й розмір карти
GI['move-cross'] = '<path fill="currentColor" d="M256 16l84 94h-56v118h118v-56l94 84-94 84v-56H284v118h56l-84 94-84-94h56V284H110v56l-94-84 94-84v56h118V110h-56z"/>';
GI['diag-resize'] = '<path fill="currentColor" d="M40 40h150v44H115l86 86-31 31-86-86v75H40zM472 472H322v-44h75l-86-86 31-31 86 86v-75h44zM40 472V322h44v106h106v44zM472 40v150h-44V84H322V40z"/>';
GI['iso-cube'] = '<path fill="currentColor" d="M256 40l196 110-196 110L60 150zM44 176l196 110v190L44 366zM468 176v190L272 476V286z"/>';
GI['fit-frame'] = '<path fill="currentColor" d="M40 40h150v44H84v106H40zM472 40v150h-44V84H322V40zM40 472V322h44v106h106v44zM472 472H322v-44h106V322h44zM196 256a60 60 0 1 0 120 0a60 60 0 1 0-120 0z"/>';
Object.assign(EMOJI, { '✥': 'move-cross', '⤢': 'diag-resize', '⟳': 'clockwise-rotation', '⟲': 'anticlockwise-rotation', '◩': 'iso-cube', '⌖': 'fit-frame' });

const NS = 'http://www.w3.org/2000/svg';
const keys = Object.keys(EMOJI).sort((a, b) => b.length - a.length);
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// Емодзі разом із необов'язковим селектором варіанту (U+FE0F).
// Складені емодзі (людина + мікрофон через U+200D) дають одну іконку — за останньою знайомою частиною
const ALT = keys.map(esc).join('|');
const RE = new RegExp(`(?:${ALT})\\uFE0F?(?:\\u200D(?:${ALT})\\uFE0F?)*`, 'gu');
const lastPart = (s) => s.split('\u200D').map((p) => p.replace('\uFE0F', '')).reverse().find((p) => EMOJI[p]);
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
  if (!body) return document.createTextNode('\u2022'); // без малюнка — крапка, не емодзі (інакше заміна йшла б по колу)
  const s = document.createElementNS(NS, 'svg');
  s.setAttribute('viewBox', '0 0 512 512');
  s.setAttribute('class', `gi gi-${EMOJI[name] ?? name}`);
  s.setAttribute('aria-hidden', 'true');
  if (emoji) s.dataset.e = emoji;
  s.innerHTML = body;
  return s;
}

// ─── Списки вибору з емодзі: рідний <select> лишається (значення, події), а поверх нього — своє меню з іконками ───
const SEL = new WeakMap(); // select → { render }
let openMenu = null;
function closeMenu() {
  if (!openMenu) return;
  openMenu.remove();
  openMenu = null;
}
document.addEventListener('pointerdown', (e) => {
  if (openMenu && !openMenu.contains(e.target) && !e.target.closest?.('.isel-face')) closeMenu();
}, true);
document.addEventListener('scroll', (e) => { if (openMenu && !openMenu.contains(e.target)) closeMenu(); }, true);
window.addEventListener('resize', closeMenu);

// Текст пункту: емодзі → іконки
function richText(el, text) {
  el.textContent = '';
  const t = document.createTextNode(text);
  el.append(t);
  swapText(t);
}
const hasEmoji = (sel) => [...sel.options].some((o) => TEST.test(o.text));

function pick(sel, i) {
  if (i < 0 || i >= sel.options.length || sel.options[i].disabled) return;
  if (sel.selectedIndex !== i) {
    sel.selectedIndex = i;
    sel.dispatchEvent(new Event('input', { bubbles: true }));
    sel.dispatchEvent(new Event('change', { bubbles: true }));
  }
}

function showMenu(sel, face) {
  closeMenu();
  const m = document.createElement('div');
  m.className = 'isel-menu';
  m.setAttribute('role', 'listbox');
  [...sel.options].forEach((o, i) => {
    const it = document.createElement('div');
    it.className = 'isel-opt' + (i === sel.selectedIndex ? ' on' : '') + (o.disabled ? ' off' : '');
    it.setAttribute('role', 'option');
    richText(it, o.text);
    it.addEventListener('click', () => { pick(sel, i); closeMenu(); face.focus(); });
    m.append(it);
  });
  document.body.append(m);
  const r = face.getBoundingClientRect();
  const below = innerHeight - r.bottom - 8, above = r.top - 8;
  const h = Math.min(m.scrollHeight, 340, Math.max(below, above));
  m.style.left = `${Math.max(4, Math.min(r.left, innerWidth - Math.max(r.width, 180) - 4))}px`;
  m.style.minWidth = `${r.width}px`;
  m.style.maxHeight = `${h}px`;
  m.style.top = below >= h || below >= above ? `${r.bottom + 4}px` : `${r.top - h - 4}px`;
  openMenu = m;
  m.querySelector('.on')?.scrollIntoView({ block: 'nearest' });
}

function enhanceSelect(sel) {
  if (!sel || !sel.isConnected) return;
  let st = SEL.get(sel);
  if (!st) {
    if (!hasEmoji(sel)) return;
    const wrap = document.createElement('span');
    wrap.className = 'isel';
    sel.before(wrap);
    wrap.append(sel);
    sel.classList.add('isel-native');
    sel.tabIndex = -1;
    const face = document.createElement('button');
    face.type = 'button';
    face.className = 'isel-face';
    face.setAttribute('aria-haspopup', 'listbox');
    const lab = document.createElement('span');
    lab.className = 'isel-label';
    face.append(lab);
    wrap.append(face);
    face.addEventListener('click', () => (openMenu ? closeMenu() : showMenu(sel, face)));
    face.addEventListener('keydown', (e) => {
      const d = { ArrowDown: 1, ArrowUp: -1 }[e.key];
      if (d) { e.preventDefault(); pick(sel, sel.selectedIndex + d); }
      else if (e.key === 'Escape') closeMenu();
    });
    let queued = false;
    const render = () => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => {
        queued = false;
        const o = sel.options[sel.selectedIndex];
        richText(lab, o ? o.text : '');
        face.disabled = sel.disabled;
        face.title = sel.title || '';
        wrap.hidden = sel.hidden;
      });
    };
    // Значення, задане з коду (sel.value = …), теж оновлює вигляд
    for (const prop of ['value', 'selectedIndex']) {
      const desc = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, prop);
      Object.defineProperty(sel, prop, {
        configurable: true,
        get() { return desc.get.call(this); },
        set(v) { desc.set.call(this, v); render(); },
      });
    }
    sel.addEventListener('change', render);
    new MutationObserver(render).observe(sel, { subtree: true, childList: true, characterData: true, attributes: true });
    st = { render };
    SEL.set(sel, st);
  }
  st.render();
}

function swapText(node) {
  const v = node.nodeValue;
  if (!v || !TEST.test(v) || !node.parentNode) return;
  if (node.parentElement?.tagName === 'OPTION') return enhanceSelect(node.parentElement.closest('select'));
  if (skipEl(node.parentElement)) return;
  const frag = document.createDocumentFragment();
  let last = 0;
  RE.lastIndex = 0;
  for (let m; (m = RE.exec(v));) {
    if (m.index > last) frag.append(v.slice(last, m.index));
    const e = lastPart(m[0]);
    frag.append(icon(EMOJI[e], m[0]));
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
  if (root.nodeType === 1 && (root.tagName === 'SELECT' || root.tagName === 'OPTION')) return enhanceSelect(root.closest('select'));
  if (root.nodeType === 1 && SKIP.has(root.tagName)) return;
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const list = [];
  for (let n = w.nextNode(); n; n = w.nextNode()) if (TEST.test(n.nodeValue)) list.push(n);
  root.querySelectorAll?.('select').forEach(enhanceSelect);
  list.forEach(swapText);
}

// Спільні градієнти для всіх іконок: золото, кров, срібло, темне тиснення
const defs = document.createElementNS(NS, 'svg');
defs.setAttribute('width', '0');
defs.setAttribute('height', '0');
defs.setAttribute('aria-hidden', 'true');
defs.style.position = 'absolute';
defs.innerHTML = `<defs>
<linearGradient id="gi-gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--g0,#fff2c4)"/><stop offset=".38" style="stop-color:var(--g1,#f0c766)"/><stop offset=".62" style="stop-color:var(--g2,#c8892f)"/><stop offset="1" style="stop-color:var(--g3,#7a4f1c)"/></linearGradient>
<linearGradient id="gi-blood" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff9a7a"/><stop offset=".5" stop-color="#d9452c"/><stop offset="1" stop-color="#6e140c"/></linearGradient>
<linearGradient id="gi-silver" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".5" stop-color="#bfc6cf"/><stop offset="1" stop-color="#5d6570"/></linearGradient>
<linearGradient id="gi-ink" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5a3a1a"/><stop offset="1" stop-color="#2a170a"/></linearGradient>
<linearGradient id="gi-tab" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="t-hi"/><stop offset=".5" class="t-mid"/><stop offset="1" class="t-lo"/></linearGradient>
<linearGradient id="gi-green" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d8f5a8"/><stop offset=".5" stop-color="#86c25e"/><stop offset="1" stop-color="#3b6a22"/></linearGradient>
<linearGradient id="gi-rust" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffc39a"/><stop offset=".5" stop-color="#d0652e"/><stop offset="1" stop-color="#6b2410"/></linearGradient>
<linearGradient id="gi-rose" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffd0e4"/><stop offset=".5" stop-color="#d9609a"/><stop offset="1" stop-color="#6e1a48"/></linearGradient>
<linearGradient id="gi-holy" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".5" stop-color="#ffe9a8"/><stop offset="1" stop-color="#b98a2e"/></linearGradient>
<linearGradient id="gi-steel" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#eef6ff"/><stop offset=".5" stop-color="#8fb0d0"/><stop offset="1" stop-color="#34506e"/></linearGradient>
<linearGradient id="gi-teal" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c8fff0"/><stop offset=".5" stop-color="#3fbfa3"/><stop offset="1" stop-color="#11584a"/></linearGradient>
<linearGradient id="gi-sun" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fffbe0"/><stop offset=".5" stop-color="#ffd54a"/><stop offset="1" stop-color="#b0700c"/></linearGradient>
<linearGradient id="gi-forest" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e4ffb8"/><stop offset=".5" stop-color="#6fae3e"/><stop offset="1" stop-color="#2a5414"/></linearGradient>
<linearGradient id="gi-shadow" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e6dcff"/><stop offset=".5" stop-color="#8a78b8"/><stop offset="1" stop-color="#2e2448"/></linearGradient>
<linearGradient id="gi-ember" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff0a0"/><stop offset=".5" stop-color="#ff8a2a"/><stop offset="1" stop-color="#9a1e0a"/></linearGradient>
<linearGradient id="gi-fel" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f0c8ff"/><stop offset=".5" stop-color="#a24cd6"/><stop offset="1" stop-color="#3e0d5e"/></linearGradient>
<linearGradient id="gi-azure" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d8ecff"/><stop offset=".5" stop-color="#4f8fe8"/><stop offset="1" stop-color="#17346e"/></linearGradient>
<linearGradient id="gi-bronze" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe2b8"/><stop offset=".5" stop-color="#c08a4a"/><stop offset="1" stop-color="#5a3410"/></linearGradient>
<linearGradient id="gi-stone" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f2efe8"/><stop offset=".5" stop-color="#a8a49a"/><stop offset="1" stop-color="#4e4a44"/></linearGradient>
<linearGradient id="gi-jade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d8ffd8"/><stop offset=".5" stop-color="#58b46a"/><stop offset="1" stop-color="#1c5a2a"/></linearGradient>
<linearGradient id="gi-crimson" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffb0b8"/><stop offset=".5" stop-color="#d0304a"/><stop offset="1" stop-color="#5a0c1c"/></linearGradient>
</defs>`;
document.body.prepend(defs);

swapIcons(document.body);
new MutationObserver((recs) => {
  for (const m of recs) {
    if (m.type === 'characterData') swapText(m.target);
    else for (const n of m.addedNodes) if (n.isConnected) swapIcons(n);
  }
}).observe(document.body, { subtree: true, childList: true, characterData: true });
