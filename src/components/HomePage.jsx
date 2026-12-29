import { useEffect, useRef, useState } from "react";
import { ArrowRight, Layers, Pause, Play, RotateCcw, Sparkles } from "lucide-react";

function getTimelineCtrl(win) {
  if (!win) return null;
  if (win.STUDIO_TIMELINE) {
    return { tl: win.STUDIO_TIMELINE, gsap: win.gsap || null };
  }
  if (win.gsap?.globalTimeline) {
    return { tl: win.gsap.globalTimeline, gsap: win.gsap };
  }
  return null;
}

export default function HomePage({
  onQuickCreateAi,
  onOpenStudio,
  onOpenTemplates
}) {
  const [quickTopic, setQuickTopic] = useState("");
  const [isPaused, setIsPaused] = useState(false);
  const frameBoxRef = useRef(null);
  const iframeRef = useRef(null);

  const resizeStage = () => {
    const box = frameBoxRef.current;
    const ifr = iframeRef.current;
    if (!box || !ifr) return;
    const w = box.clientWidth;
    if (w > 0) ifr.style.transform = `scale(${w / 1080})`;
  };

  useEffect(() => {
    resizeStage();
    const box = frameBoxRef.current;
    if (!box || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(resizeStage);
    ro.observe(box);
    window.addEventListener("resize", resizeStage);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", resizeStage);
    };
  }, []);

  function handleTogglePlay() {
    try {
      const win = iframeRef.current?.contentWindow;
      const ctrl = getTimelineCtrl(win);
      if (!ctrl) return;
      const next = !isPaused;
      if (ctrl.gsap?.globalTimeline) ctrl.gsap.globalTimeline.paused(next);
      if (typeof ctrl.tl.paused === "function") ctrl.tl.paused(next);
      try {
        win.document.getAnimations().forEach((a) => (next ? a.pause() : a.play()));
      } catch {
        // Ignore
      }
      setIsPaused(next);
    } catch {
      // Ignore
    }
  }

  function handleReplay() {
    const ifr = iframeRef.current;
    if (!ifr) return;
    setIsPaused(false);
    ifr.src = `/videos/Welcome.html?v=${Date.now()}`;
  }

  return (
    <section id="view-home" className="studio-view home-view">
      <div className="home-container">
        <div className="studio-hero">
          <div className="hero-badge">● AI + MOTION REELS • FREE</div>
          <h1 className="hero-title">
            Make Claude-Style Motion Videos <span>Free.</span>
          </h1>
          <p className="hero-sub">
            Turn any topic, script, or prompt into studio-grade 9:16 Reels with tactile cutouts, crisp typography, and instant export — right in your browser.
          </p>

          <form
            className="hero-quick-form"
            onSubmit={(e) => {
              e.preventDefault();
              onQuickCreateAi(quickTopic);
            }}
          >
            <input
              type="text"
              className="hero-input"
              value={quickTopic}
              onChange={(e) => setQuickTopic(e.target.value)}
              placeholder="Enter a topic (e.g. Why dreams vanish)..."
            />
            <button type="submit" className="primary-pill hero-cta-btn">
              <Sparkles size={14} />
              Create Reel
            </button>
          </form>

          <div className="hero-chips">
            {[
              "Why time slows in danger",
              "Inside a black hole"
            ].map((sample) => (
              <button
                key={sample}
                type="button"
                className="hero-chip"
                onClick={() => setQuickTopic(sample)}
              >
                {sample}
              </button>
            ))}
          </div>

          <div className="hero-actions-row">
            <button
              type="button"
              className="ghost-btn"
              onClick={onOpenTemplates}
            >
              <Layers size={14} />
              Browse Templates
            </button>
            <button
              type="button"
              className="hero-link-btn"
              onClick={onOpenStudio}
            >
              Open Studio Workspace <ArrowRight size={13} style={{ verticalAlign: "-2px" }} />
            </button>
          </div>

          <div className="hero-meta">
            <span>1080 × 1920 9:16</span>
            <span>•</span>
            <span>No Watermark</span>
            <span>•</span>
            <span>Runs in Browser</span>
          </div>
        </div>

        <div className="home-showcase-col">
          <div className="home-viewport">
            <div className="home-frame" ref={frameBoxRef}>
              <iframe
                ref={iframeRef}
                className="home-iframe"
                src="/videos/Welcome.html"
                title="ReelCraft Showcase Reel"
                onLoad={resizeStage}
              />
            </div>
          </div>

          <div className="home-showcase-bar">
            <button
              type="button"
              className="studio-btn studio-icon-btn"
              title="Play / Pause"
              onClick={handleTogglePlay}
            >
              {isPaused ? <Play size={13} /> : <Pause size={13} />}
            </button>
            <button
              type="button"
              className="studio-btn studio-icon-btn"
              title="Replay"
              onClick={handleReplay}
            >
              <RotateCcw size={13} />
            </button>
            <span className="studio-sep" />
            <button
              type="button"
              className="studio-btn"
              onClick={onOpenStudio}
            >
              Open in Studio →
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
