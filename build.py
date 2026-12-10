"""Build the Chrome extension into dist/.

Configured via environment variables (and optional .env file in repo root):
    UI_URL           UI SPA origin       (default: http://localhost:5173)
    RESYNC_URL       Resync SPA origin   (default: http://localhost:5174)
    OUT_DIR          Output directory    (default: dist)
    KEEP_UPDATE_URL  Keep update_url     (default: false)
    BUILD_ZIP        Create zip archive  (default: false; true or custom path)

Usage:
    python build.py
"""
import json
import os
from pathlib import Path
import shutil
from urllib.parse import urlparse
import zipfile

ROOT = Path(__file__).resolve().parent

DEFAULT_UI_URL = "http://localhost:5173"
DEFAULT_RESYNC_URL = "http://localhost:5174"

EXTENSION_FILES = (
    "manifest.json",
    "b.js",
    "c.js",
    "r.js",
    "s.js",
    "rl.html",
    "style.css",
    "icon-256.png",
)


def load_dotenv(path: Path) -> None:
    if not path.is_file():
        return
    for raw_line in path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        if line.startswith("export "):
            line = line[7:].strip()
        key, value = line.split("=", 1)
        key = key.strip()
        value = value.strip()
        if len(value) >= 2 and value[0] == value[-1] and value[0] in ("'", '"'):
            value = value[1:-1]
        elif " #" in value:
            value = value.split(" #", 1)[0].strip()
        if key and key not in os.environ:
            os.environ[key] = value


def env_bool(name: str, default: bool = False) -> bool:
    raw = os.environ.get(name)
    if raw is None or not raw.strip():
        return default
    return raw.strip().lower() in ("1", "true", "yes", "on")


def normalize_origin(raw: str, name: str) -> str:
    url = raw.strip().rstrip("/")
    parsed = urlparse(url)
    if parsed.scheme not in ("http", "https") or not parsed.netloc:
        raise SystemExit(f"Invalid {name}: {raw!r} (expected http(s)://host[:port])")
    if parsed.path or parsed.query or parsed.fragment:
        raise SystemExit(
            f"Invalid {name}: {raw!r} (must be an origin without path/query, "
            "because r.js matches MessageEvent.origin)"
        )
    return url


def replace_exact_once(text: str, old: str, new: str, filename: str) -> str:
    count = text.count(old)
    if count != 1:
        raise SystemExit(
            f"Expected 1 occurrence of {old!r} in {filename}, found {count}"
        )
    return text.replace(old, new, 1)


def build(out_dir: Path, ui_url: str, resync_url: str, keep_update_url: bool) -> str:
    if out_dir.exists():
        shutil.rmtree(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)

    version = ""
    for name in EXTENSION_FILES:
        src = ROOT / name
        dst = out_dir / name

        if name == "manifest.json":
            manifest = json.loads(src.read_text(encoding="utf-8"))
            if not keep_update_url:
                manifest.pop("update_url", None)
            version = str(manifest.get("version", "0.0.0"))
            dst.write_bytes((json.dumps(manifest, indent=2) + "\n").encode("utf-8"))
        elif name == "b.js":
            content = src.read_text(encoding="utf-8")
            content = replace_exact_once(content, DEFAULT_UI_URL, ui_url, name)
            dst.write_bytes(content.encode("utf-8"))
        elif name == "r.js":
            content = src.read_text(encoding="utf-8")
            content = replace_exact_once(content, DEFAULT_UI_URL, ui_url, name)
            content = replace_exact_once(content, DEFAULT_RESYNC_URL, resync_url, name)
            dst.write_bytes(content.encode("utf-8"))
        else:
            shutil.copy2(src, dst)

    return version


def create_zip(out_dir: Path, zip_path: Path) -> None:
    zip_path.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for name in EXTENSION_FILES:
            zf.write(out_dir / name, arcname=name)


def main() -> None:
    load_dotenv(ROOT / ".env")

    out_dir = Path(os.environ.get("OUT_DIR", "dist"))
    if not out_dir.is_absolute():
        out_dir = (ROOT / out_dir).resolve()

    ui_url = normalize_origin(os.environ.get("UI_URL", DEFAULT_UI_URL), "UI_URL")
    resync_url = normalize_origin(
        os.environ.get("RESYNC_URL", DEFAULT_RESYNC_URL), "RESYNC_URL"
    )
    keep_update_url = env_bool("KEEP_UPDATE_URL", False)

    version = build(out_dir, ui_url, resync_url, keep_update_url)
    print(f"Built extension v{version} -> {out_dir}")
    print(f"  UI:     {ui_url}")
    print(f"  Resync: {resync_url}")

    build_zip = os.environ.get("BUILD_ZIP", "").strip()
    if build_zip and build_zip.lower() not in ("0", "false", "no", "off"):
        if build_zip.lower() in ("1", "true", "yes", "on"):
            zip_path = ROOT / f"myfaveTT-{version}.zip"
        else:
            zip_path = Path(build_zip)
            if not zip_path.is_absolute():
                zip_path = (ROOT / zip_path).resolve()
        create_zip(out_dir, zip_path)
        print(f"  Zip:    {zip_path}")


if __name__ == "__main__":
    main()
