"""Serve the mirrored SPAs.

UI:     http://localhost:5173
Resync: http://localhost:5174
"""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
import threading
from pathlib import Path

ROOT = Path(__file__).resolve().parent


class Handler(SimpleHTTPRequestHandler):
    extensions_map = {
        **getattr(SimpleHTTPRequestHandler, "extensions_map", {}),
        "": "application/octet-stream",
        ".js": "text/javascript",
        ".mjs": "text/javascript",
        ".css": "text/css",
        ".html": "text/html; charset=utf-8",
        ".webmanifest": "application/manifest+json",
        ".json": "application/json",
    }

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def _rewrite_spa_route(self):
        rel = self.path.split("?", 1)[0].split("#", 1)[0]
        local = self.translate_path(rel)
        name = rel.rstrip("/").rsplit("/", 1)[-1]
        if not os.path.exists(local) and "." not in name:
            self.path = "/index.html"

    def do_GET(self):
        self._rewrite_spa_route()
        return super().do_GET()

    def do_HEAD(self):
        self._rewrite_spa_route()
        return super().do_HEAD()


def serve(directory: Path, port: int):
    handler = partial(Handler, directory=str(directory))
    httpd = ThreadingHTTPServer(("127.0.0.1", port), handler)
    print(f"http://localhost:{port}  ({directory.name})", flush=True)
    httpd.serve_forever()


if __name__ == "__main__":
    for name, port in (("ui", 5173), ("resync", 5174)):
        threading.Thread(
            target=serve, args=(ROOT / name, port), daemon=True
        ).start()
    threading.Event().wait()
