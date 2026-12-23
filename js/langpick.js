// Вибір мови без залежностей: потрібен і вітрині (ще до завантаження словників), і перекладачу (i18n.js)
export const LANG_KEY = 'kuznya-svitiv.lang';
export const LANGS = { en: 'English', ru: 'Русский', uk: 'Українська' };

// Обрана в перемикачі мова зберігається. Без вибору: браузер мовою нашого регіону — російська, решта світу — англійська
const RU_FIRST = /^(ru|uk|be|kk|ky|uz|tg|hy|az|ka|mo)\b/i;
function detect() {
  try {
    const v = localStorage.getItem(LANG_KEY);
    if (v && LANGS[v]) return v;
  } catch { /* нема сховища */ }
  const l = navigator.languages?.length ? navigator.languages : [navigator.language || ''];
  return l.some((x) => RU_FIRST.test(x)) ? 'ru' : 'en';
}
export const lang = detect();

export function setLang(l) {
  try { localStorage.setItem(LANG_KEY, l); } catch { /* нема сховища */ }
  location.reload();
}
