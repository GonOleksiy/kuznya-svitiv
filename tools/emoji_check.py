# Які емодзі в коді ще не мають золотої іконки (EMOJI у js/icons-data.js). Запуск: python -I tools/emoji_check.py js/*.js index.html
import io, json, re, sys
emo = io.open('js/icons-data.js', encoding='utf-8').read()
keys = set(json.loads(re.search(r'EMOJI = (\{.*?\});', emo).group(1)))
out = {}
for f in sys.argv[1:]:
    src = io.open(f, encoding='utf-8').read()
    for ch in src:
        o = ord(ch)
        if (0x1F300 <= o <= 0x1FAFF or 0x2600 <= o <= 0x27BF or 0x2B00 <= o <= 0x2BFF) and ch not in keys:
            out.setdefault(ch, set()).add(f)
print(json.dumps({k: sorted(v) for k, v in out.items()}, ensure_ascii=True))
