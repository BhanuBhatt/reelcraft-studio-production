from __future__ import annotations

import base64
import http.server
import json
import os
import re
import shutil
import socketserver
import subprocess
import tempfile
import threading
import uuid
from pathlib import Path
from urllib.parse import parse_qs, urlparse

PORT = int(os.environ.get("PORT", "8080"))
ALLOWED_ORIGINS = [
    o.strip()
    for o in os.environ.get(
        "ALLOWED_ORIGINS",
        "https://reelcraftstudio.web.app,http://localhost:5173,http://127.0.0.1:5173,http://127.0.0.1:4173",
    ).split(",")
    if o.strip()
]

WORK_DIR = Path(os.environ.get("WORK_DIR", "/tmp/reelcraft_render"))
EXPORTS_DIR = WORK_DIR / "exports"
EXPORTS_DIR.mkdir(parents=True, exist_ok=True)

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


def find_ffmpeg() -> str | None:
    on_path = shutil.which("ffmpeg")
    if on_path:
        return on_path
    try:
        import imageio_ffmpeg  # type: ignore

        return imageio_ffmpeg.get_ffmpeg_exe()
    except ImportError:
        return None


def render_html_to_mp4(
    name: str,
    fps: int,
    html_string: str,
    audio_data_url: str | None = None,
    audio_ext: str | None = None,
    audio_offset_sec: float = 0.0,
) -> None:
    from playwright.sync_api import sync_playwright  # type: ignore

    ffmpeg_exe = find_ffmpeg()
    if not ffmpeg_exe:
        raise RuntimeError("FFmpeg not installed on render server")

    safe_stem = re.sub(r"[^a-zA-Z0-9_-]+", "-", name.replace(".html", "")).strip("-") or "reel"
    job_id = uuid.uuid4().hex[:8]
    out_mp4 = EXPORTS_DIR / f"{safe_stem}-{job_id}.mp4"
    html_file = WORK_DIR / f"target-{job_id}.html"
    html_file.write_text(html_string, encoding="utf-8")
    audio_path = _write_audio_temp(audio_data_url, audio_ext)

    cancelled = False
    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(headless=True)
            page = browser.new_page(viewport={"width": 1080, "height": 1920}, device_scale_factor=1)
            page.goto(html_file.as_uri(), wait_until="networkidle")
            page.evaluate("() => document.fonts ? document.fonts.ready : Promise.resolve()")
            page.wait_for_timeout(180)

            detected_dur = float(page.evaluate(DETECT_TIMELINE_JS) or 0.0)
            duration = detected_dur if detected_dur > 0 else 15.0
            total_frames = max(1, int(round(duration * fps)))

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
                ff_cmd += ["-map", "0:v:0", "-map", "1:a:0", "-c:a", "aac", "-b:a", "192k", "-af", "apad", "-t", f"{duration:.3f}"]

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
                except Exception:  # noqa: BLE001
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
            return
        STATE["status"] = "done"
        STATE["percent"] = 100
        STATE["fileName"] = out_mp4.name
        STATE["downloadUrl"] = f"/exports/{out_mp4.name}?download=1"
    except RenderCancelled:
        STATE["status"] = "cancelled"
        STATE["error"] = ""
    except Exception as exc:  # noqa: BLE001
        STATE["status"] = "error"
        STATE["error"] = str(exc)
    finally:
        if html_file.exists():
            html_file.unlink(missing_ok=True)
        if audio_path and audio_path.exists():
            audio_path.unlink(missing_ok=True)
        if cancelled and out_mp4.exists():
            out_mp4.unlink(missing_ok=True)


class RenderHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(WORK_DIR), **kwargs)

    def end_headers(self) -> None:
        origin = self.headers.get("Origin", "")
        if "*" in ALLOWED_ORIGINS or origin in ALLOWED_ORIGINS:
            self.send_header("Access-Control-Allow-Origin", origin if origin else "*")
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
            has_pw = True
            try:
                import playwright  # type: ignore  # noqa: F401
            except ImportError:
                has_pw = False
            self._send_json(200, {
                "local": False,
                "cloud": True,
                "playwright": has_pw,
                "ffmpeg": find_ffmpeg() is not None,
                "busy": STATE["status"] == "running",
            })
            return
        if route == "/__export_progress":
            self._send_json(200, STATE)
            return
        super().do_GET()

    def do_POST(self) -> None:
        route = self.path.split("?", 1)[0]
        if route == "/__cancel_export":
            CANCEL_EVENT.set()
            with LOCK:
                if STATE["status"] == "running":
                    STATE["status"] = "cancelled"
            self._send_json(200, {"ok": True})
            return

        if route != "/__export_mp4":
            self._send_json(404, {"ok": False, "error": "Not found"})
            return

        length = int(self.headers.get("Content-Length", "0") or 0)
        body = json.loads(self.rfile.read(length).decode("utf-8")) if length > 0 else {}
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
            fps = max(24, min(60, int(body.get("fps") or 30)))
            audio_data_url = body.get("audioDataUrl")
            audio_ext = body.get("audioExt")
            audio_offset_sec = float(body.get("audioOffsetSec") or 0.0)
            threading.Thread(
                target=render_html_to_mp4,
                args=(name, fps, html_string, audio_data_url, audio_ext, audio_offset_sec),
                daemon=True,
            ).start()

        self._send_json(200, {"ok": True})

    def _send_json(self, code: int, obj: dict) -> None:
        raw = json.dumps(obj).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def log_message(self, format: str, *args) -> None:
        pass


class ThreadedServer(socketserver.ThreadingMixIn, socketserver.TCPServer):
    allow_reuse_address = True
    daemon_threads = True


if __name__ == "__main__":
    with ThreadedServer(("0.0.0.0", PORT), RenderHandler) as srv:
        print(f"ReelCraft Render Server listening on 0.0.0.0:{PORT}")
        srv.serve_forever()
