"""Дописує в презентацію історії розробки (history/) коміти, яких там ще немає.

Дані лежать окремо від верстки: history/data.json (джерело) і history/data.js (те саме для сторінки,
щоб вона відкривалась і з диска). Сторінка history/index.html будує слайди з цих даних.

Запуск (з кореня репозиторію):
    python tools/history_update.py            # дописати нові коміти з git log
    python tools/history_update.py --shot     # + знімок «після» для найновішого коміту без знімка
    python tools/history_update.py --shot --url http://localhost:5173/
    python tools/history_update.py --dry-run  # лише показати, що додалося б

Повторний запуск нічого не дублює: коміт, чий хеш уже є в data.json, пропускається.
Знімок робить headless Chrome або Edge через DevTools-протокол — лише стандартна бібліотека Python.
"""
import argparse
import re, base64, json, os, random, shutil, socket, struct, subprocess, sys, tempfile, time, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
HIST = ROOT / 'history'
DATA = HIST / 'data.json'
DATA_JS = HIST / 'data.js'
SHOTS = HIST / 'shots'
LIVE = 'https://gonoleksiy.github.io/kuznya-svitiv/'


# ---------------- git ----------------
def git_commits():
    out = subprocess.run(['git', '-C', str(ROOT), 'log', '--reverse', '--date=short', '--abbrev=7',
                          '--pretty=%h%x1f%ad%x1f%s%x1f%b%x1e'], capture_output=True, check=True).stdout.decode('utf-8')
    res = []
    for rec in out.split('\x1e'):
        rec = rec.strip('\n')
        if not rec.strip():
            continue
        sha, date, subject, body = (rec.split('\x1f') + ['', '', '', ''])[:4]
        res.append({'sha': sha.strip(), 'date': date.strip(), 'subject': subject.strip(), 'body': body.strip()})
    return res


def split_changes(subject, body):
    """Заголовок і список змін з повідомлення коміту."""
    parts = [p.strip() for p in subject.split(';') if p.strip()]
    title = parts[0] if parts else subject
    if ':' in title and len(title.split(':', 1)[0]) <= 50:
        head, rest = title.split(':', 1)
        title = head.strip()
        first = [x.strip() for x in rest.split(',') if x.strip()] if len(parts) == 1 else [rest.strip()]
        parts = first + parts[1:]
    elif len(title) > 60:
        title = title.split(',')[0].strip()
        if len(title) > 60:
            title = title[:57].rsplit(' ', 1)[0] + '…'
    lines = [l.strip().lstrip('-•*').strip() for l in body.splitlines()]
    extra = [l for l in lines if l and not l.lower().startswith('co-authored-by')]
    changes = parts + extra
    return title, [c[:1].upper() + c[1:] for c in changes]


# ---------------- data ----------------
def load():
    return json.loads(DATA.read_text(encoding='utf-8'))


def save(data):
    txt = json.dumps(data, ensure_ascii=False, indent=2)
    DATA.write_text(txt + '\n', encoding='utf-8')
    DATA_JS.write_text('// Згенеровано tools/history_update.py з history/data.json — не правити вручну\n'
                       'window.KUZNYA_HISTORY = ' + txt + ';\n', encoding='utf-8')


def same(a, b):
    return a.startswith(b) or b.startswith(a)


def only_history(sha):
    """Коміт змінює лише саму презентацію — для нього слайд не потрібен."""
    out = subprocess.run(['git', '-C', str(ROOT), 'show', '--name-only', '--pretty=format:', sha],
                         capture_output=True).stdout.decode('utf-8').split()
    return bool(out) and all(f.startswith('history/') or f == 'tools/history_update.py' or (f == 'index.html' and only_bump(sha)) for f in out)


def only_bump(sha):
    """У index.html змінилися лише номери версій ?v= (так робить publish.ps1 при кожній публікації)."""
    diff = subprocess.run(['git', '-C', str(ROOT), 'show', '--unified=0', '--pretty=format:', sha, '--', 'index.html'],
                          capture_output=True).stdout.decode('utf-8', 'replace').splitlines()
    rm = [re.sub(r'\?v=\d+', '', l[1:]).rstrip() for l in diff if l.startswith('-') and not l.startswith('---')]
    add = [re.sub(r'\?v=\d+', '', l[1:]).rstrip() for l in diff if l.startswith('+') and not l.startswith('+++')]
    return rm == add


def update(data, commits):
    known = {c['sha'] for c in data.get('commits', [])}
    stages = data.get('stages', [])
    base = data.get('baseline')
    base_i = next((i for i, c in enumerate(commits) if base and same(c['sha'], base)), -1)
    added = []
    for i, c in enumerate(commits):
        if any(same(c['sha'], k) for k in known):
            continue
        rec = {'sha': c['sha'], 'date': c['date'], 'subject': c['subject']}
        if i <= base_i:
            # Коміт до базового — належить одному з описаних етапів (етап закінчується комітом stage.last)
            for s in stages:
                li = next((j for j, x in enumerate(commits) if same(x['sha'], s['last'])), -1)
                if i <= li:
                    rec['stage'] = s['id']
                    break
        elif only_history(c['sha']):
            continue
        else:
            title, changes = split_changes(c['subject'], c['body'])
            rec.update({'auto': True, 'title': title, 'changes': changes, 'shot': None})
        data.setdefault('commits', []).append(rec)
        added.append(rec)
    order = {c['sha']: i for i, c in enumerate(commits)}
    data['commits'].sort(key=lambda r: order.get(r['sha'], 10 ** 6))
    return added


# ---------------- знімок через headless Chrome ----------------
def find_browser():
    for p in [os.environ.get('CHROME', ''),
              r'C:\Program Files\Google\Chrome\Application\chrome.exe',
              r'C:\Program Files (x86)\Google\Chrome\Application\chrome.exe',
              r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe',
              r'C:\Program Files\Microsoft\Edge\Application\msedge.exe',
              shutil.which('google-chrome') or '', shutil.which('chromium') or '']:
        if p and Path(p).exists():
            return p
    return None


class WS:
    def __init__(self, url):
        hp, path = url[5:].split('/', 1)
        host, port = hp.split(':')
        self.s = socket.create_connection((host, int(port)), timeout=60)
        key = base64.b64encode(os.urandom(16)).decode()
        self.s.sendall((f'GET /{path} HTTP/1.1\r\nHost: {hp}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n'
                        f'Sec-WebSocket-Key: {key}\r\nSec-WebSocket-Version: 13\r\n\r\n').encode())
        buf = b''
        while b'\r\n\r\n' not in buf:
            buf += self.s.recv(4096)
        self.rest, self.id = buf.split(b'\r\n\r\n', 1)[1], 0

    def _n(self, n):
        while len(self.rest) < n:
            d = self.s.recv(1 << 20)
            if not d:
                raise EOFError
            self.rest += d
        out, self.rest = self.rest[:n], self.rest[n:]
        return out

    def call(self, method, **params):
        self.id += 1
        data = json.dumps({'id': self.id, 'method': method, 'params': params}).encode()
        n, hdr = len(data), bytearray([0x81])
        hdr += bytes([0x80 | n]) if n < 126 else (bytes([0x80 | 126]) + struct.pack('>H', n) if n < 65536 else bytes([0x80 | 127]) + struct.pack('>Q', n))
        mask = os.urandom(4)
        self.s.sendall(bytes(hdr) + mask + bytes(b ^ mask[i % 4] for i, b in enumerate(data)))
        while True:
            msg = b''
            while True:
                b1, b2 = self._n(2)
                ln = b2 & 0x7f
                ln = struct.unpack('>H', self._n(2))[0] if ln == 126 else (struct.unpack('>Q', self._n(8))[0] if ln == 127 else ln)
                msg += self._n(ln)
                if b1 & 0x80:
                    break
            m = json.loads(msg)
            if m.get('id') == self.id:
                if 'error' in m:
                    raise RuntimeError(m['error'])
                return m.get('result', {})


def url_ok(url):
    try:
        urllib.request.urlopen(url, timeout=3)
        return True
    except Exception:
        return False


def take_shot(url, out, wait=9):
    exe = find_browser()
    if not exe:
        print('  ! Chrome/Edge не знайдено — знімок пропущено')
        return False
    port = random.randint(9300, 9900)
    prof = tempfile.mkdtemp(prefix='kuznya-shot-')
    p = subprocess.Popen([exe, '--headless=new', f'--remote-debugging-port={port}', f'--user-data-dir={prof}',
                          '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-first-run', '--mute-audio',
                          '--window-size=1280,800', 'about:blank'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        page = None
        for _ in range(100):
            try:
                page = next(t for t in json.load(urllib.request.urlopen(f'http://127.0.0.1:{port}/json')) if t['type'] == 'page')
                break
            except Exception:
                time.sleep(0.2)
        ws = WS(page['webSocketDebuggerUrl'])
        ws.call('Page.enable')
        ws.call('Emulation.setDeviceMetricsOverride', width=1280, height=800, deviceScaleFactor=1, mobile=False)
        ws.call('Page.navigate', url=url)
        time.sleep(wait)
        r = ws.call('Page.captureScreenshot', format='jpeg', quality=78)
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_bytes(base64.b64decode(r['data']))
        try:
            ws.call('Browser.close')
        except Exception:
            pass
        return True
    except Exception as e:
        print('  ! знімок не вдався:', e)
        return False
    finally:
        try:
            p.wait(timeout=8)
        except Exception:
            p.kill()
        shutil.rmtree(prof, ignore_errors=True)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--shot', action='store_true', help='зробити знімок «після» для найновішого коміту без знімка')
    ap.add_argument('--url', help='адреса сайту для знімка (типово localhost:5173, якщо працює, інакше живий сайт)')
    ap.add_argument('--dry-run', action='store_true', help='нічого не записувати')
    a = ap.parse_args()
    if hasattr(sys.stdout, 'reconfigure'):
        sys.stdout.reconfigure(encoding='utf-8')

    data = load()
    added = update(data, git_commits())
    for r in added:
        print(('  + слайд ' if r.get('auto') else '  + запис ') + f"{r['sha']} {r['date']} {r['subject'][:80]}")
    if not added:
        print('Нових комітів немає.')

    if a.shot:
        todo = [c for c in data['commits'] if c.get('auto') and not c.get('shot')]
        if todo:
            c = todo[-1]
            url = a.url or ('http://localhost:5173/' if url_ok('http://localhost:5173/') else f"{LIVE}?r={c['sha']}")
            out = SHOTS / f"{c['sha']}.jpg"
            print(f'  знімок {c["sha"]} ← {url}')
            if not a.dry_run and take_shot(url, out):
                c['shot'] = f"shots/{out.name}"
                print('  збережено', out.relative_to(ROOT))
        else:
            print('Знімок не потрібен: у всіх нових комітів він уже є.')

    if not a.dry_run:
        save(data)
        print(f"Готово: {len(data['commits'])} комітів у history/data.json")


if __name__ == '__main__':
    main()
