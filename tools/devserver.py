"""Локальний сервер для розробки: як `python -m http.server`, але з довгою чергою з'єднань.
Стандартний сервер на Windows тримає чергу лише з 5 — коли сторінка разом тягне ~30 модулів, частина запитів
отримує ERR_CONNECTION_REFUSED і сайт не стартує. Запуск: python tools/devserver.py 5173
"""
import http.server
import socketserver
import sys
from functools import partial
from pathlib import Path

PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 5173
ROOT = Path(__file__).resolve().parent.parent


class Server(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True
    allow_reuse_address = True
    request_queue_size = 256


Handler = partial(http.server.SimpleHTTPRequestHandler, directory=str(ROOT))
with Server(('', PORT), Handler) as httpd:
    print(f'Serving {ROOT} on http://localhost:{PORT}', flush=True)
    httpd.serve_forever()
