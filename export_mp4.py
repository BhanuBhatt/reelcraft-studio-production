"""1080x1920 60fps MP4 rendering engine used by ReelCraft Studio dev-server (and optional CLI)."""

from __future__ import annotations

import base64
import http.server
import shutil
import socketserver
import subprocess
import sys
import tempfile
import threading
from pathlib import Path
from typing import Callable


class RenderCancelled(Exception):
    pass

ROOT = Path(__file__).resolve().parent
PUBLIC_DIR = ROOT / "public"
SERVE_DIR = PUBLIC_DIR if PUBLIC_DIR.exists() else ROOT
EDGE_PATH = Path(r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe")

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


def check_dependencies() -> dict[str, bool]:
    has_pw = False
    try:
        import playwright  # type: ignore  # noqa: F401

        has_pw = True
    except ImportError:
        has_pw = False

    return {
        "playwright": has_pw,
        "ffmpeg": find_ffmpeg() is not None,
        "edge": EDGE_PATH.exists(),
    }


def install_playwright() -> tuple[bool, str]:
    proc = subprocess.run(
        [sys.executable, "-m", "pip", "install", "playwright"],
        capture_output=True,
        text=True,
    )
    out = (proc.stdout or "") + "\n" + (proc.stderr or "")
    return proc.returncode == 0, out.strip()


class _RenderHandler(http.server.SimpleHTTPRequestHandler):
    custom_html_bytes: bytes | None = None

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(SERVE_DIR), **kwargs)

    def translate_path(self, path: str) -> str:
        clean = path.split("?", 1)[0].split("#", 1)[0]
        if clean.startswith("/videos/assets/"):
            clean = "/assets/" + clean[len("/videos/assets/"):]
        return super().translate_path(clean)

    def do_GET(self) -> None:
        if self.path.split("?", 1)[0] == "/videos/__render_target.html" and self.custom_html_bytes is not None:
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(self.custom_html_bytes)))
            self.end_headers()
            self.wfile.write(self.custom_html_bytes)
            return
        super().do_GET()

    def log_message(self, format: str, *args) -> None:
        pass


class _ThreadingServer(socketserver.ThreadingMixIn, socketserver.TCPServer):
    allow_reuse_address = True
    daemon_threads = True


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


def render_mp4(
    output_mp4: Path,
    fps: int = 60,
    builtin_rel: str | None = None,
    html_string: str | None = None,
    audio_data_url: str | None = None,
    audio_ext: str | None = None,
    audio_offset_sec: float = 0.0,
    cancel_event: threading.Event | None = None,
    on_progress: Callable[[int, int], None] | None = None,
) -> Path:
    from playwright.sync_api import sync_playwright  # type: ignore

    ffmpeg_exe = find_ffmpeg()
    if not ffmpeg_exe:
        raise RuntimeError("FFmpeg not found. Run: pip install imageio-ffmpeg")

    output_mp4.parent.mkdir(parents=True, exist_ok=True)
    if html_string is not None:
        _RenderHandler.custom_html_bytes = html_string.encode("utf-8")
        rel_url = "/videos/__render_target.html"
    elif builtin_rel:
        _RenderHandler.custom_html_bytes = None
        rel_url = "/" + builtin_rel.lstrip("/")
    else:
        raise ValueError("Either builtin_rel or html_string is required")

    audio_path = _write_audio_temp(audio_data_url, audio_ext)
    srv = _ThreadingServer(("127.0.0.1", 0), _RenderHandler)
    port = srv.server_address[1]
    threading.Thread(target=srv.serve_forever, daemon=True).start()

    cancelled = False
    try:
        with sync_playwright() as pw:
            launch_opts: dict = {"headless": True}
            if EDGE_PATH.exists():
                launch_opts["executable_path"] = str(EDGE_PATH)
            browser = pw.chromium.launch(**launch_opts)
            page = browser.new_page(viewport={"width": 1080, "height": 1920}, device_scale_factor=1)
            page.goto(f"http://127.0.0.1:{port}{rel_url}", wait_until="networkidle")
            page.add_style_tag(content=(
                "#controls, #controls-bar, #timer-badge, .controls { display: none !important; }"
                "#stage-wrapper { height: 100vh !important; width: 100vw !important; border-radius: 0 !important; box-shadow: none !important; }"
            ))
            page.evaluate("() => document.fonts ? document.fonts.ready : Promise.resolve()")
            page.wait_for_timeout(180)

            detected_dur = float(page.evaluate(DETECT_TIMELINE_JS) or 0.0)
            duration = detected_dur if detected_dur > 0 else 10.0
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

            ff_cmd += ["-movflags", "+faststart", str(output_mp4)]

            proc = subprocess.Popen(
                ff_cmd,
                stdin=subprocess.PIPE,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.PIPE,
            )
            assert proc.stdin is not None
            try:
                for i in range(total_frames):
                    if cancel_event and cancel_event.is_set():
                        cancelled = True
                        raise RenderCancelled("Render cancelled")
                    page.evaluate(STEP_FRAME_JS, i / fps)
                    proc.stdin.write(page.screenshot(type="png"))
                    if on_progress:
                        on_progress(i + 1, total_frames)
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
                raise RuntimeError(f"FFmpeg failed (code {ret}): {stderr_out[-400:]}")
    finally:
        srv.shutdown()
        if audio_path and audio_path.exists():
            audio_path.unlink(missing_ok=True)
        if cancelled and output_mp4.exists():
            output_mp4.unlink(missing_ok=True)

    return output_mp4


if __name__ == "__main__":
    if len(sys.argv) < 2:
        print("Usage: python export_mp4.py videos\\00-studio-showcase.html")
        raise SystemExit(0)
    src = Path(sys.argv[1]).resolve()
    out = ROOT / "exports" / f"{src.stem}.mp4"
    render_mp4(out, fps=60, html_string=src.read_text(encoding="utf-8"), on_progress=lambda c, t: print(f"{c}/{t}", end="\r"))
    print(f"\nSaved: {out}")

