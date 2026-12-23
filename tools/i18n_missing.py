"""Показує українські фрагменти з index.html і js/*.js, яких ще немає в російському словнику js/lang-ru.js.

    python -I tools/i18n_missing.py            # список у tools/i18n_missing.json
Переклади допиши в js/lang-ru.js (ключ — український фрагмент як у коді, без ${...}).
Фрагменти, що однакові обома мовами (Сила, Бард, 1к8), можна не додавати.
"""
import io, re, os, sys, json, glob, html
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from jsstrings import scan  # noqa: E402

ROOT = os.path.dirname(HERE)
CYR = re.compile(r'[А-Яа-яІіЇїЄєҐґ]')
UKR = re.compile(r'[ІіЇїЄєҐґ]')
BS = '\\'


def fragments(text):
    text = text.replace(BS + "'", "'").replace(BS + '"', '"').replace(BS + 'n', '\n')
    text = html.unescape(text)
    for part in re.split(r'<[^>]*>|\x00|\n', text):
        part = part.strip(' \t·—:,.;()«»').strip()
        if CYR.search(part):
            yield part
    for a in re.finditer(r'(?:title|placeholder|aria-label)=(?:"([^"\x00]*)|\'([^\'\x00]*))', text):
        t = a.group(1) or a.group(2) or ''
        if CYR.search(t):
            yield t.strip()


frags = {}
for p in [os.path.join(ROOT, 'index.html')] + sorted(glob.glob(os.path.join(ROOT, 'js', '*.js'))):
    name = os.path.basename(p)
    if name in ('translate.js', 'lang-ru.js', 'lang-en.js', 'i18n.js'):
        continue
    s = io.open(p, encoding='utf-8').read()
    if name.endswith('.html'):
        s = re.sub(r'<script.*?</script>|<!--.*?-->', '', s, flags=re.S)
        items = [s]
    else:
        items = scan(s)
    for it in items:
        for f in fragments(it):
            frags.setdefault(f, name)

src = io.open(os.path.join(ROOT, 'js', 'lang-ru.js'), encoding='utf-8').read()
have = json.loads(src[src.index('{'):src.rindex('}') + 1])
# Лише ті, де є суто українські літери (і, ї, є, ґ) — решта зазвичай однакова обома мовами
missing = {k: v for k, v in frags.items() if k not in have and len(re.sub(r'\W', '', k)) >= 3 and UKR.search(k)}
io.open(os.path.join(HERE, 'i18n_missing.json'), 'w', encoding='utf-8').write(json.dumps(missing, ensure_ascii=False, indent=1))
print(f'fragments: {len(frags)}, missing: {len(missing)} - tools/i18n_missing.json')
