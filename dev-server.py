"""Local dev server for ReelCraft Studio with auto-reload, /__videos, /__assets, and MP4 export."""

from __future__ import annotations

import http.server
import json
import os
import re
import socketserver
import threading
from pathlib import Path
from urllib.parse import parse_qs, urlparse

import export_mp4

ROOT = Path(__file__).resolve().parent
PUBLIC_DIR = ROOT / "public"
DIST_DIR = ROOT / "dist"
PORT = 4173

EXPORT_LOCK = threading.Lock()
CANCEL_EVENT = threading.Event()
EXPORT_STATE: dict = {
    "status": "idle",  # idle | running | done | cancelled | error
    "frame": 0,
    "total": 0,
    "percent": 0,
    "downloadUrl": "",
    "fileName": "",
    "error": "",
}


HIDDEN_VIDEOS = {"video2.html", "video3.html"}
HIDDEN_ASSETS = {"bacteria.png", "clean_blade.png", "rusty_nail.png"}


def get_workspace_mtime() -> float:
    latest = 0.0
    for p in (DIST_DIR / "index.html", PUBLIC_DIR / "style.css", PUBLIC_DIR / "engine.js", PUBLIC_DIR / "studio-manifest.json"):
        if p.exists():
            latest = max(latest, p.stat().st_mtime)
    for folder in ("videos", "assets"):
        d = PUBLIC_DIR / folder
        if d.exists():
            for f in d.iterdir():
                if f.is_file():
                    latest = max(latest, f.stat().st_mtime)
    return latest


def list_videos() -> list[str]:
    vdir = PUBLIC_DIR / "videos"
    if not vdir.exists():
        return []
    return sorted(
        (
            f.name for f in vdir.iterdir()
            if f.is_file() and f.suffix.lower() == ".html" and f.name not in HIDDEN_VIDEOS
        ),
        key=lambda name: (
            0 if name == "Welcome.html" else (2 if name == "template-paste-here.html" else 1),
            name.lower(),
        ),
    )


def list_assets() -> list[str]:
    adir = PUBLIC_DIR / "assets"
    if not adir.exists():
        return []
    exts = {".png", ".jpg", ".jpeg", ".webp", ".svg"}
    return sorted(
        f.name for f in adir.iterdir()
        if f.is_file() and f.suffix.lower() in exts and f.name not in HIDDEN_ASSETS
    )


def run_export_job(
    name: str,
    fps: int,
    builtin_rel: str | None,
    html_string: str | None,
    audio_data_url: str | None = None,
    audio_ext: str | None = None,
    audio_offset_sec: float = 0.0,
) -> None:
    safe_stem = re.sub(r"[^a-zA-Z0-9_-]+", "-", name.replace(".html", "")).strip("-") or "short"
    out_file = ROOT / "exports" / f"{safe_stem}.mp4"

    def on_progress(frame: int, total: int) -> None:
        if CANCEL_EVENT.is_set():
            return
        EXPORT_STATE["frame"] = frame
        EXPORT_STATE["total"] = total
        EXPORT_STATE["percent"] = int((frame / max(1, total)) * 100)

    try:
        export_mp4.render_mp4(
            output_mp4=out_file,
            fps=fps,
            builtin_rel=builtin_rel,
            html_string=html_string,
            audio_data_url=audio_data_url,
            audio_ext=audio_ext,
            audio_offset_sec=audio_offset_sec,
            cancel_event=CANCEL_EVENT,
            on_progress=on_progress,
        )
        if CANCEL_EVENT.is_set():
            EXPORT_STATE["status"] = "cancelled"
            EXPORT_STATE["error"] = ""
            return
        EXPORT_STATE["status"] = "done"
        EXPORT_STATE["percent"] = 100
        EXPORT_STATE["fileName"] = out_file.name
        EXPORT_STATE["downloadUrl"] = f"/exports/{out_file.name}?download=1"
    except export_mp4.RenderCancelled:
        EXPORT_STATE["status"] = "cancelled"
        EXPORT_STATE["error"] = ""
    except Exception as exc:  # noqa: BLE001
        EXPORT_STATE["status"] = "error"
        EXPORT_STATE["error"] = str(exc)


class StudioHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        serve_dir = DIST_DIR if (DIST_DIR / "index.html").exists() else PUBLIC_DIR
        super().__init__(*args, directory=str(serve_dir), **kwargs)

    def translate_path(self, path: str) -> str:
        clean = path.split("?", 1)[0].split("#", 1)[0]
        if clean.startswith("/exports/"):
            rel = clean[len("/exports/"):].lstrip("/")
            return str(ROOT / "exports" / rel)
        if clean.startswith("/videos/assets/"):
            clean = "/assets/" + clean[len("/videos/assets/"):]
        primary = super().translate_path(clean)
        if Path(primary).exists():
            return primary
        fallback = PUBLIC_DIR / clean.lstrip("/")
        if fallback.exists():
            return str(fallback)
        return primary

    def end_headers(self) -> None:
        origin = self.headers.get("Origin", "")
        if origin in (
            "http://localhost:5173",
            "http://127.0.0.1:5173",
            "http://127.0.0.1:4173",
            "http://localhost:4173",
            "https://reelcraftstudio.web.app",
            "https://reelcraft-studio-app.web.app",
        ):
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Access-Control-Allow-Private-Network", "true")
        self.send_header("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0")
        self.send_header("Pragma", "no-cache")
        self.send_header("Expires", "0")
        parsed = urlparse(self.path)
        qs = parse_qs(parsed.query)
        if qs.get("download") == ["1"]:
            fname = Path(parsed.path).name
            self.send_header("Content-Disposition", f'attachment; filename="{fname}"')
        super().end_headers()

    def do_OPTIONS(self) -> None:
        self.send_response(204)
        self.end_headers()

    def do_GET(self) -> None:
        route = self.path.split("?", 1)[0]
        if route == "/__version":
            self._send_json(200, {"mtime": get_workspace_mtime()})
            return
        if route == "/__list_builtin":
            self._send_json(200, {"videos": list_videos(), "assets": list_assets()})
            return
        if route == "/__videos":
            self._send_json(200, {"videos": list_videos()})
            return
        if route == "/__assets":
            self._send_json(200, {"assets": list_assets()})
            return
        if route == "/__export_status":
            deps = export_mp4.check_dependencies()
            self._send_json(200, {
                "local": True,
                **deps,
                "busy": EXPORT_STATE["status"] == "running",
            })
            return
        if route == "/__export_progress":
            self._send_json(200, EXPORT_STATE)
            return
        if route in ("/home", "/studio", "/cutouts", "/templates", "/prompts", "/backup", "/about"):
            self.path = "/index.html"
        super().do_GET()

    def do_POST(self) -> None:
        route = self.path.split("?", 1)[0]
        length = int(self.headers.get("Content-Length", "0") or 0)
        raw = self.rfile.read(length) if length > 0 else b"{}"
        try:
            body = json.loads(raw.decode("utf-8"))
        except Exception:
            body = {}

        if route == "/__install_playwright":
            ok, out = export_mp4.install_playwright()
            self._send_json(200 if ok else 500, {"ok": ok, "output": out[-500:]})
            return

        if route == "/__cancel_export":
            CANCEL_EVENT.set()
            with EXPORT_LOCK:
                if EXPORT_STATE["status"] == "running":
                    EXPORT_STATE["status"] = "cancelled"
            self._send_json(200, {"ok": True})
            return

        if route == "/__export_mp4":
            with EXPORT_LOCK:
                if EXPORT_STATE["status"] == "running":
                    self._send_json(409, {"ok": False, "error": "An export is already running"})
                    return
                CANCEL_EVENT.clear()
                EXPORT_STATE.update({
                    "status": "running",
                    "frame": 0,
                    "total": 0,
                    "percent": 0,
                    "downloadUrl": "",
                    "fileName": "",
                    "error": "",
                })
                name = str(body.get("name") or "short")
                fps = int(body.get("fps") or 60)
                builtin_rel = body.get("builtinRel")
                html_string = body.get("html")
                audio_data_url = body.get("audioDataUrl")
                audio_ext = body.get("audioExt")
                audio_offset_sec = float(body.get("audioOffsetSec") or 0.0)
                threading.Thread(
                    target=run_export_job,
                    args=(name, fps, builtin_rel, html_string, audio_data_url, audio_ext, audio_offset_sec),
                    daemon=True,
                ).start()
            self._send_json(200, {"ok": True})
            return

        self._send_json(404, {"error": "Not found"})

    def _send_json(self, code: int, obj: dict) -> None:
        payload = json.dumps(obj).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def log_message(self, format: str, *args) -> None:
        pass


class ReusableTCPServer(socketserver.ThreadingMixIn, socketserver.TCPServer):
    allow_reuse_address = True
    daemon_threads = True


def main() -> None:
    os.chdir(ROOT)
    with ReusableTCPServer(("127.0.0.1", PORT), StudioHandler) as httpd:
        print(f"ReelCraft Studio running at http://127.0.0.1:{PORT}")
        print("Auto-reload & 1-Click MP4 Export enabled. Press Ctrl+C to stop.")
        httpd.serve_forever()


if __name__ == "__main__":
    main()
