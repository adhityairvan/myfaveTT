"""Serve the mirrored SPAs.

UI:     http://localhost:5173  (UI_PORT)
Resync: http://localhost:5174  (RESYNC_PORT)
Bind:   127.0.0.1 by default   (HOST)
"""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
import signal
import threading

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


def create_server(directory: Path, host: str, port: int) -> ThreadingHTTPServer:
    handler = partial(Handler, directory=str(directory))
    return ThreadingHTTPServer((host, port), handler)


def main():
    host = os.environ.get("HOST", "127.0.0.1")
    ui_port = int(os.environ.get("UI_PORT", "5173"))
    resync_port = int(os.environ.get("RESYNC_PORT", "5174"))

    servers = []
    threads = []
    for name, port in (("ui", ui_port), ("resync", resync_port)):
        directory = ROOT / name
        httpd = create_server(directory, host, port)
        servers.append(httpd)
        display_host = "localhost" if host == "127.0.0.1" else host
        print(f"http://{display_host}:{port}  ({directory.name})", flush=True)
        thread = threading.Thread(target=httpd.serve_forever, daemon=True)
        thread.start()
        threads.append(thread)

    stop_event = threading.Event()

    def handle_signal(_signum, _frame):
        stop_event.set()

    signal.signal(signal.SIGINT, handle_signal)
    if hasattr(signal, "SIGTERM"):
        signal.signal(signal.SIGTERM, handle_signal)

    try:
        while not stop_event.is_set():
            stop_event.wait(0.5)
    except KeyboardInterrupt:
        pass
    finally:
        for httpd in servers:
            httpd.shutdown()
            httpd.server_close()
        for thread in threads:
            thread.join(timeout=5)


if __name__ == "__main__":
    main()
