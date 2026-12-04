"""Генерує css/rev.css — палітру режиму «Реверс» замість фільтра hue-rotate.

Бере всі кольорові оголошення з css/style.css і css/theme.css і перефарбовує
теплу «гримуарну» гаму (шкіра, бронза, золото, пергамент) у сутінкову:
  фон і панелі — глибокий індиго-графіт, лінії — сизо-фіолетові,
  акценти (золото) — лавандові, текст (пергамент) — холодний світлий.
Червоні, зелені, сині та інші «змістовні» кольори не чіпає. Значки (.gi) мають
свої SVG-градієнти й лишаються як були.

Запуск: python -I tools/make_rev_theme.py   (з кореня репозиторію)
"""
import colorsys
import io
import re

SRC = ['css/style.css', 'css/theme.css']
OUT = 'css/rev.css'

COLOR_PROPS = re.compile(r'^(--[\w-]+|color|background(-color|-image)?|border(-(top|right|bottom|left))?(-color)?|outline(-color)?|'
                         r'box-shadow|text-shadow|fill|stroke|stop-color|caret-color|accent-color|text-decoration(-color)?|'
                         r'column-rule(-color)?|filter|scrollbar-color)$')
HEX = re.compile(r'#([0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{4}|[0-9a-fA-F]{3})\b')
RGB = re.compile(r'rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.%]+)\s*)?\)')


def remap(r, g, b):
    """Тепла гама → сутінкова. r, g, b у 0..1. Повертає нові r, g, b."""
    h, l, s = colorsys.rgb_to_hls(r, g, b)
    hd = h * 360
    if s >= 0.06 and (hd < 14 or hd > 345) and l < 0.3:   # темно-руді фони попереджень → сливовий
        return colorsys.hls_to_rgb(335 / 360, l, min(0.45, s))
    if s < 0.06 or not (14 <= hd <= 62):
        return r, g, b                      # сірі, червоні, зелені, сині — як є
    if l < 0.22:                            # фон, панелі, картки
        nh, ns, nl = 246, min(0.32, s * 0.55 + 0.08), l * 1.04
    elif l < 0.5:                           # лінії, рамки, кнопки
        nh, ns, nl = 250, min(0.30, s * 0.45 + 0.06), l * 1.02
    elif s >= 0.42:                         # золоті акценти
        nh, ns, nl = 258, min(0.62, s * 0.75), min(0.9, l * 1.02)
    else:                                   # пергаментний текст
        nh, ns, nl = 248, min(0.22, s * 0.6), l
    return colorsys.hls_to_rgb(nh / 360, nl, ns)


def hex_sub(m):
    x = m.group(1)
    if len(x) in (3, 4):
        x = ''.join(c * 2 for c in x)
    r, g, b = (int(x[i:i + 2], 16) / 255 for i in (0, 2, 4))
    a = x[6:8]
    nr, ng, nb = remap(r, g, b)
    return '#' + ''.join(f'{round(v * 255):02x}' for v in (nr, ng, nb)) + a


def rgb_sub(m):
    r, g, b = (float(m.group(i)) / 255 for i in (1, 2, 3))
    nr, ng, nb = (round(v * 255) for v in remap(r, g, b))
    return f'rgba({nr}, {ng}, {nb}, {m.group(4)})' if m.group(4) else f'rgb({nr}, {ng}, {nb})'


def recolor(v):
    return RGB.sub(rgb_sub, HEX.sub(hex_sub, v))


def prefix(sel):
    sel = sel.strip()
    if 'rev-mode' in sel or not sel:
        return None
    if sel in (':root', 'html', 'body'):
        return 'body.rev-mode'
    if sel.startswith('html'):
        return None
    m = re.match(r'body(?![\w-])', sel)
    if m:
        return 'body.rev-mode' + sel[4:]
    return 'body.rev-mode ' + sel


def split_top(s, ch):
    out, depth, cur = [], 0, ''
    for c in s:
        if c in '([':
            depth += 1
        elif c in ')]':
            depth -= 1
        if c == ch and depth == 0:
            out.append(cur)
            cur = ''
        else:
            cur += c
    out.append(cur)
    return out


def blocks(css):
    """Розбирає CSS на (обгортка @media або '', селектор, тіло)."""
    css = re.sub(r'/\*.*?\*/', '', css, flags=re.S)
    i, n = 0, len(css)

    def read_block(j):
        depth = 0
        for k in range(j, n):
            if css[k] == '{':
                depth += 1
            elif css[k] == '}':
                depth -= 1
                if depth == 0:
                    return k
        return n

    def walk(start, end, wrap):
        j = start
        while j < end:
            k = css.find('{', j)
            if k < 0 or k >= end:
                return
            head = css[j:k].strip()
            close = read_block(k)
            if head.startswith('@media') or head.startswith('@supports'):
                yield from walk(k + 1, close, head)
            elif head.startswith('@'):
                pass                                   # @keyframes, @font-face — пропускаємо
            else:
                yield wrap, head, css[k + 1:close]
            j = close + 1

    yield from walk(0, n, '')


def main():
    out = ['/* Згенеровано tools/make_rev_theme.py — не редагуй руками. Палітра «Реверсу». */']
    for path in SRC:
        css = io.open(path, encoding='utf-8').read()
        for wrap, sel, body in blocks(css):
            sels = [p for p in (prefix(s) for s in split_top(sel, ',')) if p]
            if not sels:
                continue
            decls = []
            for d in split_top(body, ';'):
                if ':' not in d:
                    continue
                prop, val = d.split(':', 1)
                prop, val = prop.strip(), val.strip()
                # усі background-* переносимо разом: шорткат «background» інакше скидає clip/size/position
                if prop.startswith(('background', '-webkit-background', '-webkit-text-fill')):
                    decls.append(f'{prop}: {recolor(val)}')
                    continue
                if not COLOR_PROPS.match(prop) or prop in ('fill', 'stroke', 'stop-color'):  # значки — свої кольори
                    continue
                if not (HEX.search(val) or RGB.search(val) or 'var(' in val):
                    continue
                if prop == 'filter' and not ('drop-shadow' in val and (HEX.search(val) or RGB.search(val))):
                    continue
                decls.append(f'{prop}: {recolor(val)}')
            if not decls:
                continue
            rule = f"{', '.join(sels)} {{ {'; '.join(decls)}; }}"
            out.append(f'{wrap} {{ {rule} }}' if wrap else rule)
    io.open(OUT, 'w', encoding='utf-8', newline='\n').write('\n'.join(out) + '\n')
    print(OUT, len(out) - 1, 'rules')


main()
