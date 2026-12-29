import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { Code2, PanelLeftOpen, Pause, Play, RotateCcw, Trash2, Upload, Volume2, VolumeX } from "lucide-react";

const PLAYBACK_SPEEDS = [0.5, 1, 1.1, 1.2, 1.5, 2];

function getController(win) {
  if (!win) return null;
  if (win.STUDIO_TIMELINE) {
    return {
      tl: win.STUDIO_TIMELINE,
      gsap: win.gsap || null,
      duration: win.STUDIO_TIMELINE.duration() || 0
    };
  }
  if (win.gsap && win.gsap.globalTimeline) {
    const gt = win.gsap.globalTimeline;
    const children = gt.getChildren(false, true, true);
    let bestTl = null;
    let maxDur = 0;

    children.forEach((child) => {
      const rep = typeof child.repeat === "function" ? child.repeat() : 0;
      const dur = typeof child.totalDuration === "function" ? child.totalDuration() : 0;
      if (rep !== -1 && dur > 0.1 && dur < 3600) {
        if (typeof child.getChildren === "function" && dur >= maxDur) {
          bestTl = child;
          maxDur = dur;
        } else if (!bestTl && child.startTime() + dur > maxDur) {
          maxDur = child.startTime() + dur;
        }
      }
    });

    return {
      tl: bestTl || gt,
      gsap: win.gsap,
      duration: bestTl ? bestTl.duration() : maxDur
    };
  }
  return null;
}

function setCssAnimationsPaused(win, paused) {
  try {
    win.document.getAnimations().forEach((a) => (paused ? a.pause() : a.play()));
  } catch {
    // Ignore cross-origin
  }
}

const StagePlayer = forwardRef(function StagePlayer(
  {
    source,
    activeVideoLabel,
    activeAudio,
    cleanMode,
    countdownActive,
    sidebarCollapsed,
    onToggleSidebar,
    onToggleCleanMode,
    onOpenEdit,
    onUploadAudio,
    onUpdateAudioOffset,
    onRemoveAudio,
    onStageError,
    isActive = true
  },
  ref
) {
  const iframeRef = useRef(null);
  const audioElRef = useRef(null);
  const audioInputRef = useRef(null);
  const audioUrlRef = useRef("");
  const viewportRef = useRef(null);
  const frameBoxRef = useRef(null);
  const speedWrapRef = useRef(null);
  const isScrubbingRef = useRef(false);
  const pendingHoldZeroRef = useRef(false);
  const manualPausedRef = useRef(false);
  const loadingRef = useRef(false);
  const loadTokenRef = useRef(0);
  const syncTimersRef = useRef([]);
  const suppressHintUntilRef = useRef(0);
  const hintTimerRef = useRef(null);
  const lastUiTimeRef = useRef({ currentTenth: -1, durTenth: -1, ratio: -1 });

  const [isPaused, setIsPaused] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [audioMuted, setAudioMuted] = useState(false);
  const [audioPopoverOpen, setAudioPopoverOpen] = useState(false);
  const [speedPopoverOpen, setSpeedPopoverOpen] = useState(false);
  const [timeState, setTimeState] = useState({ current: 0, duration: 0, ratio: 0 });
  const [showExitHint, setShowExitHint] = useState(false);

  const isPausedRef = useRef(false);
  const speedRef = useRef(1);
  const audioMutedRef = useRef(false);
  const activeAudioRef = useRef(activeAudio);
  const isActiveRef = useRef(isActive);
  isPausedRef.current = isPaused;
  speedRef.current = speed;
  audioMutedRef.current = audioMuted;
  activeAudioRef.current = activeAudio;
  isActiveRef.current = isActive;

  const pauseAudioOnly = () => {
    const a = audioElRef.current;
    if (a && !a.paused) {
      try {
        a.pause();
      } catch {
        // Ignore
      }
    }
  };

  const pauseStagePlayback = (resetToZero = false) => {
    manualPausedRef.current = true;
    pauseAudioOnly();
    setAudioPopoverOpen(false);
    setSpeedPopoverOpen(false);
    const win = getWin();
    const ctrl = getController(win);
    if (ctrl) {
      if (ctrl.gsap?.globalTimeline) ctrl.gsap.globalTimeline.paused(true);
      if (typeof ctrl.tl.paused === "function") {
        ctrl.tl.paused(true);
        if (resetToZero && typeof ctrl.tl.time === "function") ctrl.tl.time(0);
      }
      setCssAnimationsPaused(win, true);
    }
    setIsPaused(true);
  };

  const syncAudioAt = (videoSec, shouldPlay, forceSeek = false) => {
    if (!isActiveRef.current) {
      pauseAudioOnly();
      return;
    }
    const a = audioElRef.current;
    const rec = activeAudioRef.current;
    if (!a || !rec?.blob || !a.src) return;
    a.muted = audioMutedRef.current;
    a.playbackRate = speedRef.current;

    const offset = Number(rec.offsetSec || 0);
    const target = videoSec - offset;
    const dur = Number.isFinite(a.duration) && a.duration > 0 ? a.duration : 0;

    if (target < 0) {
      if (forceSeek && a.currentTime > 0.02) {
        try { a.currentTime = 0; } catch { /* Ignore */ }
      }
      if (!a.paused) a.pause();
      return;
    }

    if (dur > 0 && target >= dur) {
      if (!a.paused) a.pause();
      return;
    }

    if (forceSeek || Math.abs((a.currentTime || 0) - target) > 0.25) {
      try {
        a.currentTime = Math.max(0, target);
      } catch {
        // Audio metadata may still be loading
      }
    }

    if (shouldPlay && a.paused) {
      a.play().catch(() => {});
    } else if (!shouldPlay && !a.paused) {
      a.pause();
    }
  };

  useEffect(() => {
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = "";
    }
    const a = audioElRef.current;
    if (activeAudio?.blob) {
      const nextUrl = URL.createObjectURL(activeAudio.blob);
      audioUrlRef.current = nextUrl;
      if (a) {
        a.src = nextUrl;
        a.muted = audioMutedRef.current;
        a.playbackRate = speedRef.current;
        a.load();
      }
    } else if (a) {
      a.pause();
      a.removeAttribute("src");
      a.load();
      setAudioPopoverOpen(false);
    }
    return () => {
      if (audioUrlRef.current) {
        URL.revokeObjectURL(audioUrlRef.current);
        audioUrlRef.current = "";
      }
    };
  }, [activeAudio?.blob, activeAudio?.key]);

  useEffect(() => {
    if (audioElRef.current) {
      audioElRef.current.muted = audioMuted;
    }
  }, [audioMuted]);

  const clearSyncTimers = () => {
    syncTimersRef.current.forEach((id) => clearTimeout(id));
    syncTimersRef.current = [];
  };

  const resizeStage = () => {
    const vp = viewportRef.current;
    const box = frameBoxRef.current;
    const ifr = iframeRef.current;
    if (!box || !ifr) return;
    if (vp && vp.clientWidth > 0 && vp.clientHeight > 0) {
      const availW = vp.clientWidth;
      const availH = vp.clientHeight;
      const w = Math.max(120, Math.floor(Math.min(availW, (availH * 9) / 16)));
      const h = Math.floor((w * 16) / 9);
      box.style.width = `${w}px`;
      box.style.height = `${h}px`;
      ifr.style.transform = `scale(${w / 1080})`;
      return;
    }
    const w = box.clientWidth;
    if (w > 0) ifr.style.transform = `scale(${w / 1080})`;
  };

  const flashCleanHint = () => {
    if (Date.now() < suppressHintUntilRef.current) return;
    if (!cleanMode) return;
    setShowExitHint(true);
    clearTimeout(hintTimerRef.current);
    hintTimerRef.current = setTimeout(() => setShowExitHint(false), 1800);
  };

  const getWin = () => {
    try {
      return iframeRef.current?.contentWindow || null;
    } catch {
      return null;
    }
  };

  const togglePlay = () => {
    const win = getWin();
    const ctrl = getController(win);
    if (!ctrl) return;

    const atEnd = ctrl.duration > 0 && ctrl.tl.time() >= ctrl.duration - 0.02;
    if (atEnd && isPausedRef.current) {
      manualPausedRef.current = false;
      if (ctrl.gsap?.globalTimeline) ctrl.gsap.globalTimeline.paused(false);
      if (typeof ctrl.tl.restart === "function") ctrl.tl.restart();
      setCssAnimationsPaused(win, false);
      syncAudioAt(0, true, true);
      setIsPaused(false);
      return;
    }

    const next = !isPausedRef.current;
    manualPausedRef.current = next;
    if (ctrl.gsap?.globalTimeline) ctrl.gsap.globalTimeline.paused(next);
    if (typeof ctrl.tl.paused === "function") ctrl.tl.paused(next);
    setCssAnimationsPaused(win, next);
    syncAudioAt(typeof ctrl.tl.time === "function" ? ctrl.tl.time() : 0, !next, !next);
    setIsPaused(next);
  };

  const runLoad = (shouldHoldZero = false) => {
    const ifr = iframeRef.current;
    if (!ifr) return;
    const effectiveHold = shouldHoldZero || !isActiveRef.current;
    loadTokenRef.current += 1;
    clearSyncTimers();
    loadingRef.current = true;
    pendingHoldZeroRef.current = effectiveHold;
    manualPausedRef.current = effectiveHold;
    setIsPaused(effectiveHold);
    setTimeState({ current: 0, duration: 0, ratio: 0 });
    pauseAudioOnly();
    if (audioElRef.current) {
      try { audioElRef.current.currentTime = 0; } catch { /* Ignore */ }
    }
    resizeStage();
    if (source.type === "html") {
      ifr.removeAttribute("src");
      ifr.srcdoc = `${source.value}\n<!-- _r:${Date.now()} -->`;
    } else {
      ifr.removeAttribute("srcdoc");
      const clean = (source.value || "").split("?")[0];
      ifr.src = `${clean}?v=${Date.now()}`;
    }
  };

  const replay = () => runLoad(false);

  const applySpeed = (next) => {
    setSpeed(next);
    const ctrl = getController(getWin());
    if (ctrl?.gsap?.globalTimeline) ctrl.gsap.globalTimeline.timeScale(next);
    if (audioElRef.current) audioElRef.current.playbackRate = next;
    setSpeedPopoverOpen(false);
  };

  useEffect(() => {
    if (!speedPopoverOpen) return;
    const handleOutside = (e) => {
      if (speedWrapRef.current && !speedWrapRef.current.contains(e.target)) {
        setSpeedPopoverOpen(false);
      }
    };
    document.addEventListener("pointerdown", handleOutside);
    return () => document.removeEventListener("pointerdown", handleOutside);
  }, [speedPopoverOpen]);

  useImperativeHandle(ref, () => ({
    getStageElement() {
      return frameBoxRef.current;
    },
    getAudioElement() {
      return activeAudioRef.current?.blob ? audioElRef.current : null;
    },
    getTimelineProgress() {
      const ctrl = getController(getWin());
      if (!ctrl) return { current: 0, duration: 0 };
      return {
        current: typeof ctrl.tl.time === "function" ? ctrl.tl.time() : 0,
        duration: ctrl.duration || 0
      };
    },
    resize: resizeStage,
    replay,
    holdAtZero() {
      runLoad(true);
    },
    playFromZero() {
      pendingHoldZeroRef.current = false;
      manualPausedRef.current = false;
      loadingRef.current = false;
      suppressHintUntilRef.current = Date.now() + 2000;
      setShowExitHint(false);
      const win = getWin();
      const ctrl = getController(win);
      if (ctrl) {
        if (ctrl.gsap?.globalTimeline) {
          ctrl.gsap.globalTimeline.paused(false);
          ctrl.gsap.globalTimeline.timeScale(speedRef.current);
        }
        if (typeof ctrl.tl.restart === "function") {
          ctrl.tl.paused(false);
          ctrl.tl.restart();
        }
        setCssAnimationsPaused(win, false);
      }
      syncAudioAt(0, true, true);
      setIsPaused(false);
    }
  }));

  useEffect(() => {
    replay();
  }, [source]);

  useEffect(() => {
    if (!isActive) {
      pauseStagePlayback(false);
      return;
    }
    requestAnimationFrame(resizeStage);
  }, [isActive]);

  useEffect(() => {
    resizeStage();
    if (cleanMode) {
      setSpeedPopoverOpen(false);
      setAudioPopoverOpen(false);
    }
    if (cleanMode && !countdownActive) flashCleanHint();
    if (!cleanMode) setShowExitHint(false);
  }, [cleanMode, countdownActive]);

  useEffect(() => {
    const vp = viewportRef.current;
    const box = frameBoxRef.current;
    if ((!vp && !box) || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(resizeStage);
    if (vp) ro.observe(vp);
    if (box) ro.observe(box);
    window.addEventListener("resize", resizeStage);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", resizeStage);
      clearSyncTimers();
    };
  }, []);

  const commitTimeState = (current, duration, force = false) => {
    const ratio = duration > 0 ? Math.round((current / duration) * 1000) : 0;
    const currentTenth = Math.round(current * 10);
    const durTenth = Math.round(duration * 10);
    const prev = lastUiTimeRef.current;
    if (
      force ||
      currentTenth !== prev.currentTenth ||
      durTenth !== prev.durTenth ||
      (duration === 0 && prev.durTenth !== 0)
    ) {
      lastUiTimeRef.current = { currentTenth, durTenth, ratio };
      setTimeState({ current, duration, ratio });
    }
  };

  useEffect(() => {
    if (!isActive) {
      pauseAudioOnly();
      return;
    }
    if (isPaused) return;
    let rafId;
    const tick = () => {
      if (!isActiveRef.current) {
        pauseAudioOnly();
        return;
      }
      if (!loadingRef.current) {
        const ctrl = getController(getWin());
        if (ctrl && ctrl.duration > 0) {
          const dur = ctrl.duration;
          const t = Math.min(dur, Math.max(0, ctrl.tl.time()));
          const atEnd = !isScrubbingRef.current && t >= dur - 0.01;
          commitTimeState(t, dur, atEnd);
          if (atEnd && !isPausedRef.current) {
            pauseAudioOnly();
            setIsPaused(true);
            return;
          }
          if (!isScrubbingRef.current && !isPausedRef.current && !manualPausedRef.current && !pendingHoldZeroRef.current) {
            syncAudioAt(t, true, false);
          }
        } else {
          commitTimeState(0, 0);
        }
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isActive, isPaused]);

  const handleHotkey = (e) => {
    if (!isActiveRef.current) return;
    const tag = e.target?.tagName || "";
    if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;
    const k = e.key.toLowerCase();
    if (k === "r") replay();
    if (k === "h" || (e.key === "Escape" && cleanMode && !countdownActive)) {
      onToggleCleanMode(k === "h" ? undefined : false);
    }
    if (e.code === "Space") {
      e.preventDefault();
      togglePlay();
    }
  };

  useEffect(() => {
    window.addEventListener("keydown", handleHotkey);
    window.addEventListener("mousemove", flashCleanHint);
    return () => {
      window.removeEventListener("keydown", handleHotkey);
      window.removeEventListener("mousemove", flashCleanHint);
    };
  });

  const handleIframeLoad = () => {
    const win = getWin();
    if (!win) return;
    const token = loadTokenRef.current;
    loadingRef.current = false;
    setIsPaused(manualPausedRef.current);
    resizeStage();
    try {
      win.addEventListener("keydown", handleHotkey);
      win.addEventListener("pointerdown", flashCleanHint);

      if (Array.isArray(win.__RC_ERRORS) && win.__RC_ERRORS.length > 0 && onStageError) {
        onStageError(`Code error: ${win.__RC_ERRORS[0]}`);
      }
      win.addEventListener("error", (ev) => {
        if (token === loadTokenRef.current && ev?.message && onStageError) {
          onStageError(`Code error: ${ev.message}`);
        }
      });

      const syncTimeline = () => {
        if (token !== loadTokenRef.current) return;
        const curWin = getWin();
        const ctrl = getController(curWin);
        if (!ctrl) return;
        if (pendingHoldZeroRef.current || !isActiveRef.current) {
          pauseAudioOnly();
          if (ctrl.gsap?.globalTimeline) ctrl.gsap.globalTimeline.paused(true);
          if (typeof ctrl.tl.paused === "function") {
            ctrl.tl.paused(true);
            if (pendingHoldZeroRef.current) ctrl.tl.time(0);
          }
          setCssAnimationsPaused(curWin, true);
          manualPausedRef.current = true;
          commitTimeState(typeof ctrl.tl.time === "function" ? ctrl.tl.time() : 0, ctrl.duration || 0, true);
          setIsPaused(true);
          return;
        }
        if (ctrl.gsap?.globalTimeline) {
          ctrl.gsap.globalTimeline.paused(manualPausedRef.current);
          ctrl.gsap.globalTimeline.timeScale(speedRef.current);
        }
        if (!manualPausedRef.current) {
          if (typeof ctrl.tl.paused === "function" && ctrl.tl.paused()) {
            ctrl.tl.paused(false);
            if (typeof ctrl.tl.play === "function") ctrl.tl.play();
          }
          setCssAnimationsPaused(curWin, false);
          syncAudioAt(typeof ctrl.tl.time === "function" ? ctrl.tl.time() : 0, true, true);
          setIsPaused(false);
        }
      };

      clearSyncTimers();
      [40, 140, 350, 750, 1400, 2400, 3600].forEach((ms) => {
        syncTimersRef.current.push(setTimeout(syncTimeline, ms));
      });

      const doc = win.document;
      if (doc && !doc.getElementById("studio-hide-dups")) {
        const st = doc.createElement("style");
        st.id = "studio-hide-dups";
        st.textContent =
          "#controls, #controls-bar, #timer-badge, .controls { display: none !important; }" +
          "#stage-wrapper { height: 100vh !important; width: 100vw !important; border-radius: 0 !important; box-shadow: none !important; }";
        doc.head && doc.head.appendChild(st);
      }
    } catch {
      // Ignore cross-origin
    }
  };

  const handleScrub = (e) => {
    const win = getWin();
    const ctrl = getController(win);
    if (!ctrl || !ctrl.duration) return;
    isScrubbingRef.current = true;
    setIsPaused(true);
    if (ctrl.gsap?.globalTimeline) ctrl.gsap.globalTimeline.paused(true);
    const nextTime = (Number(e.target.value) / 1000) * ctrl.duration;
    if (typeof ctrl.tl.paused === "function") {
      ctrl.tl.paused(true);
      ctrl.tl.time(nextTime);
    }
    setCssAnimationsPaused(win, true);
    manualPausedRef.current = true;
    commitTimeState(nextTime, ctrl.duration, true);
    syncAudioAt(nextTime, false, true);
  };

  function handleAudioFilePick(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("audio/") && !/\.(mp3|wav|m4a|aac|ogg|opus)$/i.test(file.name)) {
      onStageError?.("Choose an audio file (.mp3, .wav, .m4a)");
      return;
    }
    onUploadAudio?.(file);
  }

  return (
    <div id="studio-stage-pane">
      {sidebarCollapsed && (
        <button
          type="button"
          className="studio-sidebar-opener"
          title="Show Sidebar (B)"
          onClick={onToggleSidebar}
        >
          <PanelLeftOpen size={15} />
        </button>
      )}

      <div className="studio-mobile-bar">
        <button
          type="button"
          className="studio-mob-btn"
          onClick={onToggleSidebar}
        >
          <PanelLeftOpen size={14} />
          <span>Library</span>
        </button>
        <span className="studio-mob-title">{activeVideoLabel || "Studio"}</span>
        <button
          type="button"
          className="studio-mob-btn"
          onClick={onOpenEdit}
        >
          <Code2 size={14} />
          <span>Code</span>
        </button>
      </div>

      <div id="studio-viewport" ref={viewportRef}>
        <div id="studio-frame" ref={frameBoxRef}>
          <iframe
            ref={iframeRef}
            id="studio-video-iframe"
            title="9:16 Video Stage"
            onLoad={handleIframeLoad}
          />
        </div>
      </div>

      <div id="studio-controls">
        <button
          type="button"
          className="studio-btn studio-icon-btn"
          title="Play / Pause (Space)"
          onClick={togglePlay}
        >
          {isPaused ? <Play size={13} /> : <Pause size={13} />}
        </button>

        <input
          id="studio-scrubber"
          type="range"
          min="0"
          max="1000"
          value={timeState.ratio}
          onChange={handleScrub}
          onMouseUp={() => { isScrubbingRef.current = false; }}
          onTouchEnd={() => { isScrubbingRef.current = false; }}
          aria-label="Timeline Scrubber"
        />

        <span id="studio-time">
          {timeState.duration > 0
            ? `${timeState.current.toFixed(1)} / ${timeState.duration.toFixed(1)}s`
            : "LIVE"}
        </span>

        <span className="studio-sep" />

        <button
          type="button"
          className="studio-btn studio-icon-btn"
          title="Replay (R)"
          onClick={replay}
        >
          <RotateCcw size={13} />
        </button>

        <div className="studio-speed-wrap" ref={speedWrapRef}>
          <button
            type="button"
            className={`studio-btn studio-speed-btn ${speed !== 1 ? "is-custom" : ""}`}
            title="Playback Speed"
            aria-expanded={speedPopoverOpen}
            aria-haspopup="menu"
            onClick={() => {
              setAudioPopoverOpen(false);
              setSpeedPopoverOpen((v) => !v);
            }}
          >
            {speed}x
          </button>

          {speedPopoverOpen && !cleanMode && (
            <div className="speed-popover" role="menu" aria-label="Playback Speed">
              {PLAYBACK_SPEEDS.map((val) => (
                <button
                  key={val}
                  type="button"
                  role="menuitemradio"
                  aria-checked={speed === val}
                  className={`speed-option ${speed === val ? "active" : ""}`}
                  onClick={() => applySpeed(val)}
                >
                  {val}x
                </button>
              ))}
            </div>
          )}
        </div>

        <button
          type="button"
          className={`studio-btn studio-icon-btn studio-audio-btn ${activeAudio?.blob ? "has-audio" : ""}`}
          title={activeAudio?.blob ? `Audio: ${activeAudio.fileName}` : "Add Voiceover Audio"}
          onClick={() => {
            setSpeedPopoverOpen(false);
            setAudioPopoverOpen((v) => !v);
          }}
        >
          {audioMuted && activeAudio?.blob ? <VolumeX size={13} /> : <Volume2 size={13} />}
        </button>

        <button
          type="button"
          className="studio-btn"
          title="Hide UI (H)"
          onClick={() => onToggleCleanMode(true)}
        >
          H
        </button>
      </div>

      <audio ref={audioElRef} preload="auto" style={{ display: "none" }} />
      <input
        ref={audioInputRef}
        type="file"
        accept="audio/*,.mp3,.wav,.m4a,.aac,.ogg,.opus"
        hidden
        onChange={handleAudioFilePick}
      />

      {audioPopoverOpen && !cleanMode && (
        <div className="audio-popover" role="dialog" aria-label="Audio Track">
          {!activeAudio?.blob ? (
            <div className="audio-pop-empty">
              <div className="audio-pop-title">Voiceover Track</div>
              <p className="muted small-note">
                Upload .mp3, .wav, or .m4a to preview in sync &amp; export together.
              </p>
              <button
                type="button"
                className="primary-pill compact-btn"
                onClick={() => audioInputRef.current?.click()}
              >
                <Upload size={13} />
                Upload Audio
              </button>
            </div>
          ) : (
            <div className="audio-pop-body">
              <div className="audio-pop-head">
                <span className="audio-pop-name" title={activeAudio.fileName}>
                  {activeAudio.fileName}
                </span>
                <span className="audio-pop-dur">
                  {activeAudio.duration ? `${activeAudio.duration.toFixed(1)}s` : ""}
                </span>
              </div>

              <label className="audio-offset-row">
                <span>Start Offset</span>
                <span className="audio-offset-val">
                  {Number(activeAudio.offsetSec || 0) >= 0 ? "+" : ""}
                  {Number(activeAudio.offsetSec || 0).toFixed(2)}s
                </span>
              </label>
              <input
                type="range"
                min="-2"
                max="2"
                step="0.05"
                value={Number(activeAudio.offsetSec || 0)}
                onChange={(e) => onUpdateAudioOffset?.(Number(e.target.value))}
                className="audio-offset-slider"
              />

              <div className="audio-pop-actions">
                <button
                  type="button"
                  className="ghost-btn compact-btn"
                  onClick={() => setAudioMuted((m) => !m)}
                >
                  {audioMuted ? <Volume2 size={12} /> : <VolumeX size={12} />}
                  {audioMuted ? "Unmute" : "Mute"}
                </button>
                <button
                  type="button"
                  className="ghost-btn compact-btn"
                  onClick={() => audioInputRef.current?.click()}
                >
                  <Upload size={12} />
                  Replace
                </button>
                <button
                  type="button"
                  className="danger-btn compact-btn"
                  onClick={() => {
                    onRemoveAudio?.();
                    setAudioPopoverOpen(false);
                  }}
                >
                  <Trash2 size={12} />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {cleanMode && (
        <button
          id="clean-exit-btn"
          type="button"
          className={showExitHint ? "visible" : ""}
          onClick={() => onToggleCleanMode(false)}
        >
          Exit Clean (H)
        </button>
      )}
    </div>
  );
});

export default StagePlayer;
