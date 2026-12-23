// Вітрина для нового відвідувача: великий заголовок і одна головна кнопка поверх живої сцени.
// Показується одразу, до завантаження столу (тексти тут власні, без словника). Стіл під нею готує main.js:
// коли сцена готова, він викликає kzWelcome.ready(fn); натиснуте раніше спрацює, щойно все завантажиться.
import { lang, LANGS, setLang } from './langpick.js';

const PENDING = 'kuznya-svitiv.welcome'; // '1' — вітрину показали, але людина ще нічого не вибрала
const T = {
  en: {
    title: 'World Forge', lead: 'A 3D table for tabletop role-playing games, right in your browser.',
    go: 'Try it now', wait: 'Setting up the table…', sub: 'A ready-made battle. No sign-up, no install, free.',
    hero: 'Create a hero', empty: 'Open an empty table', code: 'I have a room code', mine: 'Back to my table',
    f: [['Maps in one click', 'Dungeons, forests, taverns, whole cities with roofs and cellars.'], ['Heroes by 5E rules', 'The builder does the maths: levels, spells, equipment.'], ['Play with friends', 'Send a link and everyone sees the same table.']],
    legal: 'Unofficial. Compatible with fifth edition rules; includes material from SRD 5.2 (CC BY 4.0).', fail: 'The table did not load. Check your connection and reload the page.', reload: 'Reload',
  },
  ru: {
    title: 'Кузница Миров', lead: '3D-стол для настольных ролевых игр прямо в браузере.',
    go: 'Попробовать сразу', wait: 'Накрываем на стол…', sub: 'Готовая сцена с боем. Без регистрации и установки, бесплатно.',
    hero: 'Создать героя', empty: 'Открыть пустой стол', code: 'У меня есть код комнаты', mine: 'К моему столу',
    f: [['Карты в один клик', 'Подземелья, леса, таверны, целые города с крышами и подвалами.'], ['Герои по правилам 5E', 'Конструктор сам считает уровни, заклинания и снаряжение.'], ['Игра с друзьями', 'Отправь ссылку, и все видят один стол.']],
    legal: 'Неофициальный проект. Совместим с правилами пятой редакции; содержит материалы SRD 5.2 (CC BY 4.0).', fail: 'Стол не загрузился. Проверь интернет и обнови страницу.', reload: 'Обновить',
  },
  uk: {
    title: 'Кузня Світів', lead: '3D-стіл для настільних рольових ігор просто в браузері.',
    go: 'Спробувати одразу', wait: 'Накриваємо на стіл…', sub: 'Готова сцена з боєм. Без реєстрації та встановлення, безкоштовно.',
    hero: 'Створити героя', empty: 'Відкрити порожній стіл', code: 'У мене є код кімнати', mine: 'До мого столу',
    f: [['Карти в один клік', 'Підземелля, ліси, таверни, цілі міста з дахами й підвалами.'], ['Герої за правилами 5E', 'Конструктор сам рахує рівні, заклинання та спорядження.'], ['Гра з друзями', 'Надішли посилання, і всі бачать один стіл.']],
    legal: 'Неофіційний проєкт. Сумісний із правилами п’ятої редакції; містить матеріали SRD 5.2 (CC BY 4.0).', fail: 'Стіл не завантажився. Перевір інтернет і онови сторінку.', reload: 'Оновити',
  },
}[lang];

const root = document.documentElement;
const kz = window.kzWelcome = { active: root.classList.contains('kz-show'), ready() {}, close() {} };

if (kz.active) {
  root.lang = lang;
  try { localStorage.setItem(PENDING, '1'); } catch { /* нема сховища */ }
  const el = document.createElement('section');
  el.id = 'welcome';
  el.dataset.noTr = '';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-modal', 'true');
  el.setAttribute('aria-labelledby', 'wl-title');
  el.innerHTML = `
    <select class="wl-lang" aria-label="Language">${Object.entries(LANGS).map(([k, v]) => `<option value="${k}"${k === lang ? ' selected' : ''}>${v}</option>`).join('')}</select>
    <div class="wl-main">
      <h1 id="wl-title">${T.title}</h1>
      <p class="wl-lead">${T.lead}</p>
      <button class="wl-go" data-go="demo">${T.go}</button>
      <p class="wl-sub">${T.sub}</p>
      <div class="wl-more"><button data-go="hero">${T.hero}</button><button data-go="empty">${T.empty}</button><button data-go="code">${T.code}</button></div>
    </div>
    <ul class="wl-facts">${T.f.map(([a, b]) => `<li><b>${a}</b><span>${b}</span></li>`).join('')}</ul>
    <p class="wl-legal">${T.legal}</p>`;
  document.body.append(el);
  const go = el.querySelector('.wl-go'), sub = el.querySelector('.wl-sub');
  go.focus({ preventScroll: true });

  // Гарячі клавіші столу під вітриною не діють
  const mute = (e) => { if (kz.active) e.stopImmediatePropagation(); };
  addEventListener('keydown', mute, true);

  let start = null, want = null, failT = 0;
  const run = (kind) => {
    kz.close();
    try { localStorage.setItem(PENDING, '0'); } catch { /* нема сховища */ }
    start(kind);
  };
  kz.close = () => { removeEventListener('keydown', mute, true); clearTimeout(failT); kz.active = false; root.classList.remove('kz-show'); el.remove(); };
  // fn(kind) — почати; hasScene — у людини вже є свій стіл
  kz.ready = (fn, hasScene) => {
    start = fn;
    clearTimeout(failT);
    if (hasScene) el.querySelector('[data-go="empty"]').textContent = T.mine;
    el.classList.add('on');
    if (want) run(want);
  };
  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-go]');
    if (!b) return;
    if (b.dataset.go === 'reload') return location.reload();
    if (start) return run(b.dataset.go);
    want = b.dataset.go;
    go.textContent = T.wait;
    el.classList.add('wait');
  });
  el.querySelector('.wl-lang').addEventListener('change', (e) => setLang(e.target.value));
  failT = setTimeout(() => { sub.textContent = T.fail; go.textContent = T.reload; go.dataset.go = 'reload'; el.classList.remove('wait'); }, 90000);
}
