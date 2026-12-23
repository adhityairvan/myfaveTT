"""Serve the mirrored SPAs.

UI:     http://localhost:5173  (UI_PORT)
Resync: http://localhost:5174  (RESYNC_PORT)
Bind:   127.0.0.1 by default   (HOST)
Bridge: local FS bridge for Brave/fallback (FS_BRIDGE=true/false)
"""
import base64
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import shutil
import signal
import subprocess
import sys
import tempfile
import threading
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parent
AUTHORIZED_ROOTS = set()
AUTHORIZED_ROOTS_LOCK = threading.Lock()


def _parse_bool(raw, default: bool) -> bool:
    if raw is None or not str(raw).strip():
        return default
    return str(raw).strip().lower() in ("1", "true", "yes", "on")


def _tkinter_available() -> bool:
    try:
        import tkinter  # noqa: F401
        import tkinter.filedialog  # noqa: F401
        return True
    except Exception:
        return False


def _pick_directory_dialog(initial_dir: str) -> str:
    script = (
        "import sys, tkinter as tk, tkinter.filedialog as fd\n"
        "root = tk.Tk()\n"
        "root.withdraw()\n"
        "try:\n"
        "    root.attributes('-topmost', True)\n"
        "except Exception:\n"
        "    pass\n"
        "root.update()\n"
        "path = fd.askdirectory(initialdir=sys.argv[1] or None, "
        "title='Select myfaveTT archive folder', parent=root)\n"
        "root.destroy()\n"
        "print(path or '')\n"
    )
    proc = subprocess.run(
        [sys.executable, "-c", script, initial_dir],
        capture_output=True,
        text=True,
        timeout=300,
    )
    if proc.returncode != 0:
        raise RuntimeError(proc.stderr.strip() or "folder picker failed")
    return proc.stdout.strip()


def _resolve_authorized_target(root_str: str, rel: str) -> Path:
    if not isinstance(root_str, str) or not root_str:
        raise PermissionError("missing root")
    if "\x00" in root_str or "\x00" in rel:
        raise PermissionError("invalid path")

    root_path = Path(root_str).resolve()
    with AUTHORIZED_ROOTS_LOCK:
        if root_path not in AUTHORIZED_ROOTS:
            raise PermissionError("unauthorized root")

    rel_clean = rel.replace("\\", "/").strip("/")
    if rel_clean:
        parts = [p for p in rel_clean.split("/") if p]
        if any(p in (".", "..") or ":" in p for p in parts):
            raise PermissionError("invalid relative path")
        target = (root_path.joinpath(*parts)).resolve()
    else:
        target = root_path

    if os.path.commonpath([str(root_path), str(target)]) != str(root_path):
        raise PermissionError("path escapes root")
    return target


class Handler(SimpleHTTPRequestHandler):
    fs_bridge_enabled = False
    ui_port = 5173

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

    def _send_json(self, status: int, data: dict):
        body = json.dumps(data).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _check_same_origin(self) -> bool:
        origin = self.headers.get("Origin")
        if origin:
            parsed = urlparse(origin)
            allowed_hosts = {f"localhost:{self.ui_port}", f"127.0.0.1:{self.ui_port}"}
            if parsed.scheme != "http" or parsed.netloc not in allowed_hosts:
                return False
        fetch_site = self.headers.get("Sec-Fetch-Site")
        if fetch_site and fetch_site not in ("same-origin", "none"):
            return False
        return True

    def _read_json_body(self) -> dict:
        length = int(self.headers.get("Content-Length", "0") or "0")
        raw = self.rfile.read(length) if length > 0 else b"{}"
        return json.loads(raw.decode("utf-8"))

    def _rewrite_spa_route(self):
        rel = self.path.split("?", 1)[0].split("#", 1)[0]
        local = self.translate_path(rel)
        name = rel.rstrip("/").rsplit("/", 1)[-1]
        if not os.path.exists(local) and "." not in name:
            self.path = "/index.html"

    def do_GET(self):
        path_only = self.path.split("?", 1)[0]
        if path_only == "/__fs/status":
            if not self._check_same_origin():
                return self._send_json(403, {"error": "forbidden"})
            available = self.fs_bridge_enabled and _tkinter_available()
            return self._send_json(200, {"available": available})
        self._rewrite_spa_route()
        return super().do_GET()

    def do_HEAD(self):
        self._rewrite_spa_route()
        return super().do_HEAD()

    def do_POST(self):
        path_only = self.path.split("?", 1)[0]
        if not path_only.startswith("/__fs/"):
            return self._send_json(404, {"error": "not_found"})
        if not self.fs_bridge_enabled:
            return self._send_json(404, {"error": "fs_bridge_disabled"})
        if not self._check_same_origin() or self.headers.get("X-MyfaveTT-FS") != "1":
            return self._send_json(403, {"error": "forbidden"})

        try:
            if path_only == "/__fs/pick":
                body = self._read_json_body()
                start_in = body.get("startIn") or "videos"
                if start_in == "videos":
                    videos_dir = Path.home() / "Videos"
                    initial_dir = str(videos_dir if videos_dir.is_dir() else Path.home())
                else:
                    candidate = Path(str(start_in))
                    initial_dir = str(candidate if candidate.is_dir() else Path.home())
                selected = _pick_directory_dialog(initial_dir)
                if not selected:
                    return self._send_json(200, {"cancelled": True})
                resolved = Path(selected).resolve()
                with AUTHORIZED_ROOTS_LOCK:
                    AUTHORIZED_ROOTS.add(resolved)
                return self._send_json(
                    200,
                    {"cancelled": False, "root": str(resolved), "name": resolved.name},
                )

            if path_only == "/__fs/write":
                meta_b64 = self.headers.get("X-FS-Meta", "")
                meta = json.loads(base64.b64decode(meta_b64).decode("utf-8"))
                target = _resolve_authorized_target(meta.get("root", ""), meta.get("rel", ""))
                target.parent.mkdir(parents=True, exist_ok=True)
                length = int(self.headers.get("Content-Length", "0") or "0")
                tmp_fd, tmp_name = tempfile.mkstemp(
                    prefix=".myfave_", suffix=".tmp", dir=str(target.parent)
                )
                try:
                    remaining = length
                    with os.fdopen(tmp_fd, "wb") as f:
                        while remaining > 0:
                            chunk = self.rfile.read(min(remaining, 1024 * 1024))
                            if not chunk:
                                break
                            f.write(chunk)
                            remaining -= len(chunk)
                    os.replace(tmp_name, target)
                except Exception:
                    if os.path.exists(tmp_name):
                        os.unlink(tmp_name)
                    raise
                return self._send_json(200, {"ok": True})

            body = self._read_json_body()
            target = _resolve_authorized_target(body.get("root", ""), body.get("rel", ""))

            if path_only == "/__fs/keys":
                if not target.is_dir():
                    return self._send_json(404, {"error": "NotFoundError"})
                keys = [entry.name for entry in os.scandir(target)]
                return self._send_json(200, {"keys": keys})

            if path_only == "/__fs/stat":
                kind = body.get("kind")
                if not target.exists():
                    return self._send_json(404, {"error": "NotFoundError"})
                if kind == "directory" and not target.is_dir():
                    return self._send_json(409, {"error": "TypeMismatchError"})
                if kind == "file" and not target.is_file():
                    return self._send_json(409, {"error": "TypeMismatchError"})
                info = {"name": target.name}
                if target.is_file():
                    st = target.stat()
                    info["size"] = st.st_size
                    info["lastModified"] = int(st.st_mtime * 1000)
                return self._send_json(200, info)

            if path_only == "/__fs/mkdir":
                if target.exists() and not target.is_dir():
                    return self._send_json(409, {"error": "TypeMismatchError"})
                target.mkdir(parents=True, exist_ok=True)
                return self._send_json(200, {"name": target.name})

            if path_only == "/__fs/touch":
                if target.exists() and target.is_dir():
                    return self._send_json(409, {"error": "TypeMismatchError"})
                target.parent.mkdir(parents=True, exist_ok=True)
                if not target.exists():
                    target.write_bytes(b"")
                return self._send_json(200, {"name": target.name})

            if path_only == "/__fs/read":
                if not target.is_file():
                    return self._send_json(404, {"error": "NotFoundError"})
                st = target.stat()
                self.send_response(200)
                self.send_header("Content-Type", "application/octet-stream")
                self.send_header("Content-Length", str(st.st_size))
                self.send_header("X-File-Last-Modified", str(int(st.st_mtime * 1000)))
                self.end_headers()
                with target.open("rb") as f:
                    shutil.copyfileobj(f, self.wfile, 1024 * 1024)
                return

            if path_only == "/__fs/remove":
                if not target.exists():
                    return self._send_json(404, {"error": "NotFoundError"})
                if target.is_dir():
                    if body.get("recursive"):
                        shutil.rmtree(target)
                    else:
                        target.rmdir()
                else:
                    target.unlink()
                return self._send_json(200, {"ok": True})

            return self._send_json(404, {"error": "not_found"})
        except PermissionError as exc:
            return self._send_json(403, {"error": "SecurityError", "message": str(exc)})
        except OSError as exc:
            return self._send_json(500, {"error": "OSError", "message": str(exc)})
        except Exception as exc:
            return self._send_json(500, {"error": type(exc).__name__, "message": str(exc)})


def create_server(
    directory: Path,
    host: str,
    port: int,
    fs_bridge_enabled: bool = False,
    ui_port: int = 5173,
) -> ThreadingHTTPServer:
    class BoundHandler(Handler):
        pass

    BoundHandler.fs_bridge_enabled = fs_bridge_enabled
    BoundHandler.ui_port = ui_port
    handler = partial(BoundHandler, directory=str(directory))
    return ThreadingHTTPServer((host, port), handler)


def main():
    host = os.environ.get("HOST", "127.0.0.1")
    ui_port = int(os.environ.get("UI_PORT", "5173"))
    resync_port = int(os.environ.get("RESYNC_PORT", "5174"))
    is_loopback = host in ("127.0.0.1", "localhost", "::1")
    fs_bridge_enabled = _parse_bool(os.environ.get("FS_BRIDGE"), is_loopback)

    servers = []
    threads = []
    for name, port in (("ui", ui_port), ("resync", resync_port)):
        directory = ROOT / name
        httpd = create_server(
            directory,
            host,
            port,
            fs_bridge_enabled=(name == "ui" and fs_bridge_enabled),
            ui_port=ui_port,
        )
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
