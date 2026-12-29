import { useEffect, useRef, useState } from "react";
import { Download, Server, Volume2, X } from "lucide-react";
import { blobToDataUrl } from "../db/storage";
import { buildExportHtmlWithDataUrls, wrapSceneConfigIfNeeded } from "../utils/sceneWrapper";

const LOCAL_EXPORTER_URL = "http://127.0.0.1:4173";

function isMobileDevice() {
  if (typeof navigator === "undefined") return false;
  return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || "");
}

function normalizeBase(url) {
  return (url || "").trim().replace(/\/+$/, "");
}

function makeAssetPathsAbsolute(rawHtml) {
  const origin = window.location.origin;
  return rawHtml
    .replace(
      /(["'])(?:\.\.\/|\.\/|\/)?(style\.css|engine\.js)(\?[^"']*)?\1/gi,
      (_m, q, file, qs) => `${q}${origin}/${file}${qs || ""}${q}`
    )
    .replace(
      /(["'`])(?:\.\.\/|\.\/|\/videos\/|\/)?assets\/([^"'`\r\n]+?)\1/gi,
      (_m, q, file) => `${q}${origin}/assets/${file}${q}`
    )
    .replace(
      /url\(\s*(?:\.\.\/|\.\/|\/videos\/|\/)?assets\/([^)"'\s]+)\s*\)/gi,
      (_m, file) => `url(${origin}/assets/${file})`
    );
}

export default function ExportModal({
  open,
  activeKey,
  activeAudio,
  customVideos,
  customAssets,
  onClose,
  onStartCountdownRecord,
  onStartBrowserRecord,
  showToast
}) {
  const [fps, setFps] = useState(60);
  const [includeAudio, setIncludeAudio] = useState(true);
  const [serverMode, setServerMode] = useState("checking"); // "checking" | "ready" | "needs_setup" | "unavailable"
  const [renderBaseUrl, setRenderBaseUrl] = useState("");
  const [isCloudServer, setIsCloudServer] = useState(false);
  const [isStandalone, setIsStandalone] = useState(false);
  const [waitingForBat, setWaitingForBat] = useState(false);
  const [customUrlDraft, setCustomUrlDraft] = useState(
    () => localStorage.getItem("rc_render_url") || import.meta.env.VITE_RENDER_URL || ""
  );
  const [showServerBox, setShowServerBox] = useState(false);
  const [rendering, setRendering] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [progress, setProgress] = useState({ show: false, percent: 0, text: "" });
  const pollRef = useRef(null);
  const waitBatRef = useRef(null);

  const hasAudio = Boolean(activeAudio?.blob);
  const isMobile = isMobileDevice();
  const supportsBrowserCapture =
    typeof navigator !== "undefined" && Boolean(navigator.mediaDevices?.getDisplayMedia);

  useEffect(() => {
    if (!open) {
      clearInterval(pollRef.current);
      clearInterval(waitBatRef.current);
      setWaitingForBat(false);
      return;
    }
    setIncludeAudio(Boolean(activeAudio?.blob));
    setProgress({ show: false, percent: 0, text: "" });
    setShowServerBox(false);
    setCancelling(false);
    setWaitingForBat(false);
    checkStatus();
    return () => {
      clearInterval(pollRef.current);
      clearInterval(waitBatRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, activeAudio?.key]);

  useEffect(() => {
    if (!open || !waitingForBat || serverMode === "ready") {
      clearInterval(waitBatRef.current);
      if (serverMode === "ready") setWaitingForBat(false);
      return;
    }
    waitBatRef.current = setInterval(() => {
      checkStatus(undefined, true);
    }, 2000);
    return () => clearInterval(waitBatRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, waitingForBat, serverMode]);

  if (!open) return null;

  async function probeBase(base) {
    const res = await fetch(`${base}/__export_status`, { cache: "no-store" });
    if (!res.ok) throw new Error("unreachable");
    const ct = res.headers.get("content-type") || "";
    if (!ct.includes("application/json")) throw new Error("not-json");
    return res.json();
  }

  async function checkStatus(overrideUrl, silent = false) {
    if (!silent) setServerMode("checking");
    const saved = normalizeBase(
      overrideUrl !== undefined
        ? overrideUrl
        : localStorage.getItem("rc_render_url") || import.meta.env.VITE_RENDER_URL || ""
    );

    const candidates = [
      saved || null,
      "",
      ...(!isMobile ? [LOCAL_EXPORTER_URL] : [])
    ].filter((v, idx, arr) => v !== null && arr.indexOf(v) === idx);

    for (const base of candidates) {
      try {
        const status = await probeBase(base);
        setRenderBaseUrl(base);
        setIsCloudServer(Boolean(status.cloud));
        setIsStandalone(Boolean(status.standalone));
        setWaitingForBat(false);
        if (!status.playwright || !status.ffmpeg) {
          setServerMode("needs_setup");
          return;
        }
        setServerMode("ready");
        if (silent) showToast("Exporter connected!");
        if (status.busy) {
          setRendering(true);
          setProgress({ show: true, percent: 0, text: "Rendering in progress..." });
          startPolling(base);
        } else {
          setRendering(false);
        }
        return;
      } catch {
        // Try next candidate
      }
    }

    if (!silent) {
      setRenderBaseUrl("");
      setIsCloudServer(false);
      setIsStandalone(false);
      setServerMode("unavailable");
    }
  }

  async function handleDownloadExporter() {
    try {
      const mod = await import("../../scripts/ReelCraft-Exporter.bat?raw");
      const crlf = String(mod.default || "").replace(/\r?\n/g, "\r\n");
      const blob = new Blob([crlf], { type: "application/octet-stream" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "ReelCraft-Exporter.bat";
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      setWaitingForBat(true);
      showToast("Downloaded! Open ReelCraft-Exporter.bat to connect.");
    } catch {
      showToast("Could not generate exporter file");
    }
  }

  function startPolling(base = renderBaseUrl) {
    clearInterval(pollRef.current);
    pollRef.current = setInterval(async () => {
      try {
        const res = await fetch(`${base}/__export_progress`, { cache: "no-store" });
        if (!res.ok) return;
        const p = await res.json();
        const pct = p.percent || 0;

        if (p.status === "running") {
          setProgress({
            show: true,
            percent: pct,
            text: p.total
              ? `Rendering ${p.frame} / ${p.total} frames (${pct}%)`
              : "Launching renderer..."
          });
        } else if (p.status === "cancelled") {
          clearInterval(pollRef.current);
          setRendering(false);
          setCancelling(false);
          setProgress({ show: true, percent: 0, text: "Render cancelled." });
          showToast("Render cancelled");
        } else if (p.status === "done") {
          clearInterval(pollRef.current);
          setRendering(false);
          setCancelling(false);
          setProgress({ show: true, percent: 100, text: `Done! ${p.fileName}` });
          const a = document.createElement("a");
          a.href = p.downloadUrl.startsWith("http")
            ? p.downloadUrl
            : `${base}${p.downloadUrl}`;
          a.download = p.fileName;
          a.click();
          showToast(`Exported: ${p.fileName}`);
        } else if (p.status === "error") {
          clearInterval(pollRef.current);
          setRendering(false);
          setCancelling(false);
          setProgress({ show: true, percent: pct, text: `Error: ${p.error}` });
        }
      } catch {
        // Ignore transient poll errors
      }
    }, 350);
  }

  async function handleCancelRender() {
    setCancelling(true);
    try {
      await fetch(`${renderBaseUrl}/__cancel_export`, { method: "POST" });
      clearInterval(pollRef.current);
      setRendering(false);
      setProgress({ show: true, percent: 0, text: "Render cancelled." });
      showToast("Render cancelled");
    } catch {
      showToast("Could not cancel render");
    } finally {
      setCancelling(false);
    }
  }

  async function handleInstallPlaywright() {
    setInstalling(true);
    try {
      const res = await fetch(`${renderBaseUrl}/__install_playwright`, { method: "POST" });
      const data = await res.json();
      if (data.ok) {
        showToast("Renderer installed!");
        await checkStatus();
      } else {
        showToast("Setup failed");
      }
    } catch {
      showToast("Setup request failed");
    } finally {
      setInstalling(false);
    }
  }

  async function handleSaveRenderUrl() {
    const clean = normalizeBase(customUrlDraft);
    if (clean) localStorage.setItem("rc_render_url", clean);
    else localStorage.removeItem("rc_render_url");
    setShowServerBox(false);
    await checkStatus(clean);
  }

  async function handleStartMp4() {
    setRendering(true);
    setCancelling(false);
    setProgress({ show: true, percent: 0, text: "Preparing video..." });

    try {
      const needsSelfContainedHtml = isCloudServer || isStandalone;
      let payload = null;
      if (activeKey.startsWith("custom:")) {
        const id = activeKey.slice("custom:".length);
        const vid = customVideos.find((v) => v.id === id);
        if (!vid) {
          setRendering(false);
          return;
        }
        const wrapped = wrapSceneConfigIfNeeded(vid.html, vid.name);
        let html = await buildExportHtmlWithDataUrls(wrapped, customAssets);
        if (needsSelfContainedHtml) html = makeAssetPathsAbsolute(html);
        payload = { name: vid.name, fps, html };
      } else {
        const file = activeKey.replace(/^builtin:/, "") || "Welcome.html";
        if (customAssets.length > 0 || needsSelfContainedHtml) {
          const res = await fetch(`/videos/${file}?v=${Date.now()}`, { cache: "no-store" });
          const raw = await res.text();
          let html = await buildExportHtmlWithDataUrls(raw, customAssets);
          if (needsSelfContainedHtml) html = makeAssetPathsAbsolute(html);
          payload = { name: file.replace(/\.html$/i, ""), fps, html };
        } else {
          payload = {
            name: file.replace(/\.html$/i, ""),
            fps,
            builtinRel: `videos/${file}`
          };
        }
      }

      if (hasAudio && includeAudio) {
        const extMatch = (activeAudio.fileName || "").match(/\.[a-z0-9]{2,5}$/i);
        payload.audioDataUrl = await blobToDataUrl(activeAudio.blob);
        payload.audioExt = extMatch ? extMatch[0].toLowerCase() : ".mp3";
        payload.audioOffsetSec = Number(activeAudio.offsetSec || 0);
      }

      const res = await fetch(`${renderBaseUrl}/__export_mp4`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setProgress({
          show: true,
          percent: 0,
          text: data.error || "Failed to start export"
        });
        setRendering(false);
        return;
      }
      startPolling(renderBaseUrl);
    } catch {
      setProgress({
        show: true,
        percent: 0,
        text: "Render server unreachable"
      });
      setRendering(false);
    }
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-labelledby="export-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="export-modal">
        <div className="modal-head">
          <h2 id="export-modal-title">Export Video</h2>
          <button
            type="button"
            className="icon-close"
            title="Close"
            onClick={onClose}
          >
            <X size={15} />
          </button>
        </div>

        <div className="modal-body">
          {hasAudio && (
            <label className="export-audio-toggle">
              <span className="export-audio-info">
                <Volume2 size={14} />
                <span>
                  Include Audio <em>({activeAudio.fileName})</em>
                </span>
              </span>
              <input
                type="checkbox"
                checked={includeAudio}
                disabled={rendering}
                onChange={(e) => setIncludeAudio(e.target.checked)}
              />
            </label>
          )}

          {serverMode === "ready" && (
            <div className="export-option-card creator-step-card">
              <div className="export-opt-top">
                <div>
                  <h3>1080p MP4 Render</h3>
                  <p className="muted small-note">
                    True frame-by-frame 1080×1920 MP4 (no screen recording).
                  </p>
                </div>
                <div className="mp4-controls-inline">
                  <select
                    className="mini-select"
                    title="Frame Rate"
                    value={fps}
                    onChange={(e) => setFps(Number(e.target.value))}
                    disabled={rendering}
                  >
                    <option value={60}>60 fps</option>
                    <option value={30}>30 fps</option>
                  </select>
                  {rendering ? (
                    <button
                      type="button"
                      className="danger-btn"
                      disabled={cancelling}
                      onClick={handleCancelRender}
                    >
                      {cancelling ? "..." : "Cancel"}
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="primary-pill"
                      onClick={handleStartMp4}
                    >
                      Render MP4
                    </button>
                  )}
                </div>
              </div>

              {progress.show && (
                <div className="mp4-progress-wrap">
                  <div className="mp4-progress-track">
                    <div
                      className="mp4-progress-fill"
                      style={{ width: `${progress.percent}%` }}
                    />
                  </div>
                  <div className="muted small-note">{progress.text}</div>
                </div>
              )}
            </div>
          )}

          {serverMode === "needs_setup" && (
            <div className="export-option-card">
              <div className="export-opt-top">
                <div>
                  <h3>1080p MP4 Render</h3>
                  <p className="muted small-note">
                    Finish one-time renderer setup to export crisp 1080p MP4.
                  </p>
                </div>
                <button
                  type="button"
                  className="primary-pill compact-btn"
                  disabled={installing}
                  onClick={handleInstallPlaywright}
                >
                  {installing ? "Installing..." : "Enable"}
                </button>
              </div>
            </div>
          )}

          {serverMode === "unavailable" && (
            <div className="export-option-card">
              <div className="export-opt-top">
                <div>
                  <h3>1080p MP4 Render</h3>
                  <p className="muted small-note">
                    {isMobile
                      ? "Windows helper runs on PC — use Screen Record Mode on phone, or connect a render URL."
                      : "No source code needed. Download & open the helper once for crisp 1080×1920 MP4."}
                  </p>
                </div>
                <div className="mp4-controls-inline">
                  {!isMobile && (
                    <button
                      type="button"
                      className="primary-pill compact-btn"
                      onClick={handleDownloadExporter}
                    >
                      <Download size={13} />
                      Get .bat
                    </button>
                  )}
                  <button
                    type="button"
                    className="ghost-btn compact-btn"
                    title="Connect custom render URL"
                    onClick={() => setShowServerBox((v) => !v)}
                  >
                    <Server size={13} />
                    Connect
                  </button>
                </div>
              </div>
              {waitingForBat && (
                <div className="exporter-wait-hint">
                  <span className="exporter-wait-dot" />
                  <span>Open ReelCraft-Exporter.bat — auto-connecting...</span>
                </div>
              )}
              {showServerBox && (
                <div className="ai-prompt-row" style={{ marginTop: "6px" }}>
                  <input
                    className="ai-input"
                    type="text"
                    placeholder="https://your-render-server.com"
                    value={customUrlDraft}
                    onChange={(e) => setCustomUrlDraft(e.target.value)}
                  />
                  <button
                    type="button"
                    className="primary-pill compact-btn"
                    onClick={handleSaveRenderUrl}
                  >
                    Save
                  </button>
                </div>
              )}
            </div>
          )}

          {supportsBrowserCapture && (
            <div className="export-option-card">
              <div className="export-opt-top">
                <div>
                  <h3>Quick Browser Capture</h3>
                  <p className="muted small-note">
                    Instant fullscreen tab capture when render server is offline.
                  </p>
                </div>
                <button
                  type="button"
                  className={serverMode === "ready" ? "ghost-btn" : "primary-pill"}
                  onClick={() => onStartBrowserRecord(hasAudio && includeAudio)}
                >
                  Capture
                </button>
              </div>
            </div>
          )}

          <div className="export-option-card">
            <div className="export-opt-top">
              <div>
                <h3>Screen Record Mode</h3>
                <p className="muted small-note">
                  5s timer with clean fullscreen playback from 0.0s.
                </p>
              </div>
              <button
                type="button"
                className="ghost-btn"
                onClick={onStartCountdownRecord}
              >
                Start
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
