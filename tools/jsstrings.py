"""Справжній розбір рядків JS: '...', "...", `...${...}...` з довільною вкладеністю.
Повертає список рядків; у шаблонах місця ${...} замінено на \x00, а рядки з виразів — окремими елементами."""


def scan(s):
    out = []
    i, n = 0, len(s)

    def read_quoted(i, q):
        j = i + 1
        buf = []
        while j < n and s[j] != q:
            if s[j] == '\\' and j + 1 < n:
                buf.append(s[j:j + 2]); j += 2; continue
            if s[j] == '\n':
                break
            buf.append(s[j]); j += 1
        return ''.join(buf), j + 1

    def read_template(i):
        # i — на `; повертає (текст із \x00, кінець)
        j = i + 1
        buf = []
        while j < n and s[j] != '`':
            if s[j] == '\\' and j + 1 < n:
                buf.append(s[j:j + 2]); j += 2; continue
            if s.startswith('${', j):
                j = read_expr(j + 2)
                buf.append('\x00'); continue
            buf.append(s[j]); j += 1
        return ''.join(buf), j + 1

    def read_expr(j):
        # до відповідної } ; рядки всередині — в out
        depth = 0
        while j < n:
            c = s[j]
            if c in '\'"':
                t, j = read_quoted(j, c); out.append(t); continue
            if c == '`':
                t, j = read_template(j); out.append(t); continue
            if s.startswith('//', j):
                k = s.find('\n', j); j = n if k < 0 else k; continue
            if s.startswith('/*', j):
                k = s.find('*/', j); j = n if k < 0 else k + 2; continue
            if c == '{':
                depth += 1
            elif c == '}':
                if depth == 0:
                    return j + 1
                depth -= 1
            j += 1
        return j

    while i < n:
        c = s[i]
        if c in '\'"':
            t, i = read_quoted(i, c); out.append(t); continue
        if c == '`':
            t, i = read_template(i); out.append(t); continue
        if s.startswith('//', i):
            k = s.find('\n', i); i = n if k < 0 else k; continue
        if s.startswith('/*', i):
            k = s.find('*/', i); i = n if k < 0 else k + 2; continue
        i += 1
    return out
