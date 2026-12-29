@echo off & title ReelCraft Studio - Local MP4 Exporter & (python -c "import sys; assert sys.version_info >= (3, 9)" >nul 2>&1 && (python -x "%~f0" %* & pause & exit /b)) & (py -3 -c "import sys; assert sys.version_info >= (3, 9)" >nul 2>&1 && (py -3 -x "%~f0" %* & pause & exit /b)) & echo. & echo [ReelCraft Exporter] Python 3.9+ is required. & echo Download from python.org and check "Add Python to PATH". & start "" "https://www.python.org/downloads/" & pause & exit /b
# -*- coding: utf-8 -*-
"""
ReelCraft Studio — Standalone Local 1080p MP4 Exporter
No source code needed. Double-click this file, keep this window open,
and click "Render MP4" on https://reelcraftstudio.web.app.
"""

from __future__ import annotations

import base64
import http.server
import json
import os
import re
import shutil
import socketserver
import subprocess
import sys
import tempfile
import threading
import urllib.request
import uuid
from pathlib import Path
from urllib.parse import parse_qs, urlparse

PORT = int(os.environ.get("REELCRAFT_PORT", "4173"))
WORK_DIR = Path(os.environ.get("LOCALAPPDATA", tempfile.gettempdir())) / "ReelCraftExporter"
EXPORTS_DIR = Path.home() / "Downloads" / "ReelCraft-Exports"
TEMP_HTML_DIR = WORK_DIR / "pages"


def ensure_dirs() -> None:
    global EXPORTS_DIR, TEMP_HTML_DIR
    try:
        TEMP_HTML_DIR.mkdir(parents=True, exist_ok=True)
    except OSError:
        TEMP_HTML_DIR = Path(tempfile.gettempdir()) / "ReelCraftExporter" / "pages"
        TEMP_HTML_DIR.mkdir(parents=True, exist_ok=True)
    try:
        EXPORTS_DIR.mkdir(parents=True, exist_ok=True)
    except OSError:
        EXPORTS_DIR = Path(tempfile.gettempdir()) / "ReelCraft-Exports"
        EXPORTS_DIR.mkdir(parents=True, exist_ok=True)

ALLOWED_ORIGINS = {
    "https://reelcraftstudio.web.app",
    "https://reelcraft-studio-app.web.app",
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:4173",
    "http://127.0.0.1:4173",
}

LOCK = threading.Lock()
CANCEL_EVENT = threading.Event()
STATE: dict = {
    "status": "idle",  # idle | running | done | cancelled | error
    "frame": 0,
    "total": 0,
    "percent": 0,
    "downloadUrl": "",
    "fileName": "",
    "error": "",
}


class RenderCancelled(Exception):
    pass


DETECT_TIMELINE_JS = """() => {
  if (window.STUDIO_TIMELINE && typeof window.STUDIO_TIMELINE.duration === 'function') {
    window.__STUDIO_TL = window.STUDIO_TIMELINE;
    return window.__STUDIO_TL.duration() || 0;
  }
  if (window.gsap && window.gsap.globalTimeline) {
    const gt = window.gsap.globalTimeline;
    const children = gt.getChildren(false, true, true);
    let bestTl = null;
    let maxDur = 0;
    children.forEach((child) => {
      const rep = typeof child.repeat === 'function' ? child.repeat() : 0;
      const dur = typeof child.totalDuration === 'function' ? child.totalDuration() : 0;
      if (rep !== -1 && dur > 0.1 && dur < 3600) {
        if (typeof child.getChildren === 'function' && dur >= maxDur) {
          bestTl = child;
          maxDur = dur;
        } else if (!bestTl && child.startTime() + dur > maxDur) {
          maxDur = child.startTime() + dur;
        }
      }
    });
    window.__STUDIO_TL = bestTl || gt;
    return bestTl ? bestTl.duration() : maxDur;
  }
  return 0;
}"""

STEP_FRAME_JS = """(t) => {
  if (window.gsap && window.gsap.globalTimeline) {
    window.gsap.globalTimeline.paused(true);
    window.gsap.globalTimeline.time(t, false);
  }
  if (window.__STUDIO_TL && typeof window.__STUDIO_TL.time === 'function') {
    window.__STUDIO_TL.paused(true);
    window.__STUDIO_TL.time(t, false);
  }
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}"""


def find_browser() -> Path | None:
    candidates = [
        Path(r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"),
        Path(r"C:\Program Files\Microsoft\Edge\Application\msedge.exe"),
        Path(r"C:\Program Files\Google\Chrome\Application\chrome.exe"),
        Path(r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe"),
        Path(os.environ.get("LOCALAPPDATA", "")) / r"Google\Chrome\Application\chrome.exe",
    ]
    for p in candidates:
        if p.exists():
            return p
    return None


def find_ffmpeg() -> str | None:
    on_path = shutil.which("ffmpeg")
    if on_path:
        return on_path
    try:
        import imageio_ffmpeg  # type: ignore

        return imageio_ffmpeg.get_ffmpeg_exe()
    except ImportError:
        return None


def has_playwright() -> bool:
    try:
        import playwright  # type: ignore  # noqa: F401

        return True
    except ImportError:
        return False


def ensure_dependencies() -> None:
    missing: list[str] = []
    if not has_playwright():
        missing.append("playwright")
    if find_ffmpeg() is None:
        missing.append("imageio-ffmpeg")

    if missing:
        print(f"[Setup] Installing missing packages: {', '.join(missing)} (one-time)...")
        proc = subprocess.run([sys.executable, "-m", "pip", "install", *missing])
        if proc.returncode != 0:
            print("[Error] pip install failed. Check your internet connection and re-run.")
            sys.exit(1)

    if find_browser() is None:
        print("[Setup] Edge/Chrome not found — downloading Chromium (one-time)...")
        subprocess.run([sys.executable, "-m", "playwright", "install", "chromium"])


def _write_audio_temp(audio_data_url: str | None, audio_ext: str | None) -> Path | None:
    if not audio_data_url:
        return None
    raw = audio_data_url.split(",", 1)[1] if "," in audio_data_url else audio_data_url
    ext = (audio_ext or ".mp3").strip().lower()
    if not ext.startswith("."):
        ext = "." + ext
    if ext not in (".mp3", ".wav", ".m4a", ".aac", ".ogg", ".opus", ".webm"):
        ext = ".mp3"
    fd, path_str = tempfile.mkstemp(prefix="rc_audio_", suffix=ext)
    p = Path(path_str)
    with open(fd, "wb") as f:
        f.write(base64.b64decode(raw))
    return p


class _TempPageHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(TEMP_HTML_DIR), **kwargs)

    def log_message(self, format: str, *args) -> None:
        pass


class _ThreadedServer(socketserver.ThreadingMixIn, socketserver.TCPServer):
    allow_reuse_address = True
    daemon_threads = True


def render_html_to_mp4(
    name: str,
    fps: int,
    html_string: str,
    audio_data_url: str | None = None,
    audio_ext: str | None = None,
    audio_offset_sec: float = 0.0,
) -> None:
    from playwright.sync_api import sync_playwright  # type: ignore

    ensure_dirs()
    ffmpeg_exe = find_ffmpeg()
    if not ffmpeg_exe:
        raise RuntimeError("FFmpeg not found. Re-run this file to install imageio-ffmpeg.")

    safe_stem = re.sub(r"[^a-zA-Z0-9_-]+", "-", name.replace(".html", "")).strip("-") or "reel"
    job_id = uuid.uuid4().hex[:8]
    out_mp4 = EXPORTS_DIR / f"{safe_stem}-{job_id}.mp4"
    html_name = f"target-{job_id}.html"
    html_file = TEMP_HTML_DIR / html_name
    html_file.write_text(html_string, encoding="utf-8")
    audio_path = _write_audio_temp(audio_data_url, audio_ext)

    page_srv = _ThreadedServer(("127.0.0.1", 0), _TempPageHandler)
    page_port = page_srv.server_address[1]
    threading.Thread(target=page_srv.serve_forever, daemon=True).start()

    cancelled = False
    try:
        with sync_playwright() as pw:
            launch_opts: dict = {"headless": True}
            browser_bin = find_browser()
            if browser_bin is not None:
                launch_opts["executable_path"] = str(browser_bin)
            browser = pw.chromium.launch(**launch_opts)
            page = browser.new_page(viewport={"width": 1080, "height": 1920}, device_scale_factor=1)
            page.goto(f"http://127.0.0.1:{page_port}/{html_name}", wait_until="networkidle")
            page.add_style_tag(content=(
                "#controls, #controls-bar, #timer-badge, .controls { display: none !important; }"
                "#stage-wrapper { height: 100vh !important; width: 100vw !important; border-radius: 0 !important; box-shadow: none !important; }"
            ))
            page.evaluate("() => document.fonts ? document.fonts.ready : Promise.resolve()")
            page.wait_for_timeout(180)

            detected_dur = float(page.evaluate(DETECT_TIMELINE_JS) or 0.0)
            duration = detected_dur if detected_dur > 0 else 15.0
            total_frames = max(1, int(round(duration * fps)))
            print(f"[Render] {safe_stem} | {duration:.1f}s @ {fps}fps ({total_frames} frames)")

            ff_cmd = [
                ffmpeg_exe,
                "-y",
                "-f", "image2pipe",
                "-vcodec", "png",
                "-r", str(fps),
                "-i", "-",
            ]
            if audio_path is not None:
                if audio_offset_sec > 0.01:
                    ff_cmd += ["-itsoffset", f"{audio_offset_sec:.3f}"]
                elif audio_offset_sec < -0.01:
                    ff_cmd += ["-ss", f"{abs(audio_offset_sec):.3f}"]
                ff_cmd += ["-i", str(audio_path)]

            ff_cmd += [
                "-c:v", "libx264",
                "-pix_fmt", "yuv420p",
                "-profile:v", "high",
                "-level", "4.2",
                "-crf", "14",
                "-preset", "medium",
            ]
            if audio_path is not None:
                ff_cmd += [
                    "-map", "0:v:0",
                    "-map", "1:a:0",
                    "-c:a", "aac",
                    "-b:a", "192k",
                    "-af", "apad",
                    "-t", f"{duration:.3f}",
                ]
            ff_cmd += ["-movflags", "+faststart", str(out_mp4)]

            proc = subprocess.Popen(
                ff_cmd,
                stdin=subprocess.PIPE,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.PIPE,
            )
            assert proc.stdin is not None
            try:
                for i in range(total_frames):
                    if CANCEL_EVENT.is_set():
                        cancelled = True
                        raise RenderCancelled("Render cancelled")
                    page.evaluate(STEP_FRAME_JS, i / fps)
                    proc.stdin.write(page.screenshot(type="png"))
                    STATE["frame"] = i + 1
                    STATE["total"] = total_frames
                    STATE["percent"] = int(((i + 1) / total_frames) * 100)
            finally:
                try:
                    proc.stdin.close()
                except Exception:
                    pass
                if cancelled:
                    proc.kill()
                stderr_out = proc.stderr.read().decode("utf-8", errors="ignore") if proc.stderr else ""
                ret = proc.wait()
                browser.close()

            if not cancelled and ret != 0:
                raise RuntimeError(f"FFmpeg error ({ret}): {stderr_out[-350:]}")

        if CANCEL_EVENT.is_set():
            STATE["status"] = "cancelled"
            STATE["error"] = ""
            print("[Render] Cancelled.")
            return

        STATE["status"] = "done"
        STATE["percent"] = 100
        STATE["fileName"] = out_mp4.name
        STATE["downloadUrl"] = f"/exports/{out_mp4.name}?download=1"
        print(f"[Done] Saved to {out_mp4}")
    except RenderCancelled:
        STATE["status"] = "cancelled"
        STATE["error"] = ""
        print("[Render] Cancelled.")
    except Exception as exc:
        STATE["status"] = "error"
        STATE["error"] = str(exc)
        print(f"[Error] {exc}")
    finally:
        page_srv.shutdown()
        if html_file.exists():
            html_file.unlink(missing_ok=True)
        if audio_path and audio_path.exists():
            audio_path.unlink(missing_ok=True)
        if cancelled and out_mp4.exists():
            out_mp4.unlink(missing_ok=True)


class ExporterHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(EXPORTS_DIR), **kwargs)

    def translate_path(self, path: str) -> str:
        clean = path.split("?", 1)[0].split("#", 1)[0]
        if clean.startswith("/exports/"):
            rel = Path(clean[len("/exports/"):].lstrip("/")).name
            return str(EXPORTS_DIR / rel)
        return str(EXPORTS_DIR / Path(clean).name)

    def end_headers(self) -> None:
        origin = self.headers.get("Origin", "")
        if origin in ALLOWED_ORIGINS:
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Access-Control-Allow-Private-Network", "true")
        self.send_header("Cache-Control", "no-store")
        parsed = urlparse(self.path)
        if parse_qs(parsed.query).get("download") == ["1"]:
            self.send_header("Content-Disposition", f'attachment; filename="{Path(parsed.path).name}"')
        super().end_headers()

    def do_OPTIONS(self) -> None:
        self.send_response(204)
        self.end_headers()

    def do_GET(self) -> None:
        route = self.path.split("?", 1)[0]
        if route == "/__export_status":
            self._send_json(200, {
                "local": True,
                "standalone": True,
                "playwright": has_playwright(),
                "ffmpeg": find_ffmpeg() is not None,
                "edge": find_browser() is not None,
                "busy": STATE["status"] == "running",
            })
            return
        if route == "/__export_progress":
            self._send_json(200, STATE)
            return
        if route.startswith("/exports/"):
            super().do_GET()
            return
        self._send_json(200, {"ok": True, "service": "ReelCraft Standalone Exporter"})

    def do_POST(self) -> None:
        route = self.path.split("?", 1)[0]
        length = int(self.headers.get("Content-Length", "0") or 0)
        raw = self.rfile.read(length) if length > 0 else b"{}"
        try:
            body = json.loads(raw.decode("utf-8"))
        except Exception:
            body = {}

        if route == "/__install_playwright":
            proc = subprocess.run([sys.executable, "-m", "pip", "install", "playwright", "imageio-ffmpeg"], capture_output=True, text=True)
            ok = proc.returncode == 0
            self._send_json(200 if ok else 500, {"ok": ok, "output": ((proc.stdout or "") + "\n" + (proc.stderr or ""))[-500:]})
            return

        if route == "/__cancel_export":
            CANCEL_EVENT.set()
            with LOCK:
                if STATE["status"] == "running":
                    STATE["status"] = "cancelled"
            self._send_json(200, {"ok": True})
            return

        if route == "/__export_mp4":
            html_string = body.get("html") or ""
            if not html_string.strip():
                self._send_json(400, {"ok": False, "error": "HTML content is required"})
                return
            with LOCK:
                if STATE["status"] == "running":
                    self._send_json(409, {"ok": False, "error": "Another render is already running"})
                    return
                CANCEL_EVENT.clear()
                STATE.update({
                    "status": "running",
                    "frame": 0,
                    "total": 0,
                    "percent": 0,
                    "downloadUrl": "",
                    "fileName": "",
                    "error": "",
                })
                name = str(body.get("name") or "reel")
                fps = max(24, min(60, int(body.get("fps") or 60)))
                audio_data_url = body.get("audioDataUrl")
                audio_ext = body.get("audioExt")
                audio_offset_sec = float(body.get("audioOffsetSec") or 0.0)
                threading.Thread(
                    target=render_html_to_mp4,
                    args=(name, fps, html_string, audio_data_url, audio_ext, audio_offset_sec),
                    daemon=True,
                ).start()
            self._send_json(200, {"ok": True})
            return

        self._send_json(404, {"ok": False, "error": "Not found"})

    def _send_json(self, code: int, obj: dict) -> None:
        raw = json.dumps(obj).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def log_message(self, format: str, *args) -> None:
        pass


def already_running() -> bool:
    try:
        with urllib.request.urlopen(f"http://127.0.0.1:{PORT}/__export_status", timeout=1.0) as resp:
            return resp.status == 200
    except Exception:
        return False


def main() -> None:
    if already_running():
        print(f"ReelCraft Exporter is already running on http://127.0.0.1:{PORT}")
        print("Go back to ReelCraft Studio and click Render MP4!")
        return

    ensure_dirs()
    ensure_dependencies()
    print("=" * 56)
    print("  ReelCraft Studio - Local 1080p MP4 Exporter Ready")
    print("=" * 56)
    print(f"  Listening : http://127.0.0.1:{PORT}")
    print(f"  Exports   : {EXPORTS_DIR}")
    print("  Keep this window open while exporting from the website.")
    print("  Press Ctrl+C to stop.")
    print("=" * 56)

    with _ThreadedServer(("127.0.0.1", PORT), ExporterHandler) as srv:
        try:
            srv.serve_forever()
        except KeyboardInterrupt:
            print("\nStopped.")


if __name__ == "__main__":
    main()
