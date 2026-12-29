import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Code2, Copy, Pause, Play, RotateCcw, Sparkles } from "lucide-react";
import { MASTER_PROMPT, TEMPLATES_CATALOG } from "../data/templates";
import { generateFromTemplate } from "../utils/geminiApi";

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

function setIframePaused(ifr, paused, seekSeconds) {
  try {
    const win = ifr?.contentWindow;
    if (!win) return;
    const ctrl = getTimelineCtrl(win);
    if (ctrl) {
      if (ctrl.gsap?.globalTimeline) ctrl.gsap.globalTimeline.paused(paused);
      if (typeof ctrl.tl.paused === "function") {
        ctrl.tl.paused(paused);
        if (typeof seekSeconds === "number" && typeof ctrl.tl.time === "function") {
          const dur = typeof ctrl.tl.duration === "function" ? ctrl.tl.duration() : 0;
          ctrl.tl.time(dur > 0 ? Math.min(dur - 0.05, seekSeconds) : seekSeconds);
        }
      }
    }
    win.document.getAnimations().forEach((a) => (paused ? a.pause() : a.play()));
  } catch {
    // Ignore
  }
}

function restartIframeTimeline(ifr) {
  try {
    const win = ifr?.contentWindow;
    if (!win) return;
    const ctrl = getTimelineCtrl(win);
    if (ctrl) {
      if (ctrl.gsap?.globalTimeline) ctrl.gsap.globalTimeline.paused(false);
      if (typeof ctrl.tl.restart === "function") {
        ctrl.tl.paused(false);
        ctrl.tl.restart();
      }
    }
    win.document.getAnimations().forEach((a) => {
      try {
        a.currentTime = 0;
        a.play();
      } catch {
        // Ignore
      }
    });
  } catch {
    // Ignore
  }
}

function TemplateShowcaseRow({
  template,
  scrollRootRef,
  isPlaying,
  onSetPlaying,
  apiKey,
  aiModel,
  availableAssets,
  copiedId,
  onCopyText,
  onNeedApiKey,
  onOpenTemplateInStudio,
  showToast
}) {
  const [topic, setTopic] = useState("");
  const [rawHtml, setRawHtml] = useState("");
  const [generating, setGenerating] = useState(false);
  const [shouldLoad, setShouldLoad] = useState(false);

  const rowRef = useRef(null);
  const frameBoxRef = useRef(null);
  const iframeRef = useRef(null);
  const isPlayingRef = useRef(false);
  isPlayingRef.current = isPlaying;

  const resizePreview = () => {
    const box = frameBoxRef.current;
    const ifr = iframeRef.current;
    if (!box || !ifr) return;
    const w = box.clientWidth;
    if (w > 0) ifr.style.transform = `scale(${w / 1080})`;
  };

  useEffect(() => {
    const box = frameBoxRef.current;
    if (!box || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(resizePreview);
    ro.observe(box);
    window.addEventListener("resize", resizePreview);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", resizePreview);
    };
  }, []);

  // Load frame cleanly when near viewport, always paused by default to prevent lag
  useEffect(() => {
    const el = rowRef.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setShouldLoad(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        if (entry.isIntersecting) {
          setShouldLoad(true);
        } else if (isPlayingRef.current) {
          onSetPlaying(null);
          setIframePaused(iframeRef.current, true);
        }
      },
      {
        root: scrollRootRef.current || null,
        rootMargin: "280px 0px",
        threshold: 0.05
      }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [scrollRootRef, onSetPlaying]);

  // Sync playback exclusively to whichever template row is currently active
  useEffect(() => {
    if (!iframeRef.current) return;
    if (isPlaying) {
      setIframePaused(iframeRef.current, false);
    } else {
      setIframePaused(iframeRef.current, true);
    }
  }, [isPlaying]);

  async function ensureTemplateHtml() {
    if (rawHtml) return rawHtml;
    const res = await fetch(`${template.url}?v=${Date.now()}`, { cache: "no-store" });
    if (!res.ok) throw new Error("Failed to load template");
    const txt = await res.text();
    setRawHtml(txt);
    return txt;
  }

  const previewPromptText = useMemo(() => {
    return template.buildPrompt({
      topic,
      templateCode: "",
      availableAssets
    });
  }, [template, topic, availableAssets]);

  async function handleCopyFullPrompt() {
    let code = "";
    if (template.mode !== "modeA") {
      try {
        code = await ensureTemplateHtml();
      } catch {
        code = "";
      }
    }
    const fullText = template.buildPrompt({
      topic,
      templateCode: code,
      availableAssets
    });
    onCopyText(`prompt-${template.id}`, fullText);
  }

  function handleTogglePlay() {
    if (isPlaying) {
      onSetPlaying(null);
      return;
    }
    const ctrl = getTimelineCtrl(iframeRef.current?.contentWindow);
    if (ctrl && typeof ctrl.tl.time === "function") {
      const dur = typeof ctrl.tl.duration === "function" ? ctrl.tl.duration() : 0;
      const cur = ctrl.tl.time();
      // Start cleanly from 0 if resting at posterTime or finished
      if (Math.abs(cur - (template.posterTime || 0)) < 0.15 || (dur > 0 && cur >= dur - 0.05)) {
        restartIframeTimeline(iframeRef.current);
      }
    }
    onSetPlaying(template.id);
  }

  function handleReplay() {
    setShouldLoad(true);
    restartIframeTimeline(iframeRef.current);
    onSetPlaying(template.id);
  }

  async function handleGenerate() {
    const trimmed = topic.trim();
    if (!trimmed) {
      showToast("Enter a topic first");
      return;
    }
    if (!apiKey || !apiKey.trim()) {
      onNeedApiKey();
      showToast("Paste your Gemini key at top or use Copy Master Prompt");
      return;
    }
    setGenerating(true);
    try {
      const baseHtml = template.mode !== "modeA" ? await ensureTemplateHtml() : "";
      const nextCode = await generateFromTemplate({
        apiKey,
        model: aiModel,
        template,
        templateHtml: baseHtml,
        topic: trimmed,
        availableAssets
      });
      const slug = trimmed
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "")
        .slice(0, 26);
      onOpenTemplateInStudio({
        title: slug || `${template.id}-remix`,
        code: nextCode
      });
      showToast("Generated! Opening in Studio");
    } catch (err) {
      showToast(err?.message || "Generation failed");
    } finally {
      setGenerating(false);
    }
  }

  async function handleEditBase() {
    try {
      const code = await ensureTemplateHtml();
      onOpenTemplateInStudio({
        title: `${template.id}-copy`,
        code
      });
    } catch {
      showToast("Could not load template");
    }
  }

  const isCopied = copiedId === `prompt-${template.id}`;

  return (
    <article ref={rowRef} className="tpl-workbench tpl-feed-item">
      <div className="card tpl-preview-card">
        <div
          className="tpl-frame-box"
          ref={frameBoxRef}
          onClick={handleTogglePlay}
          title={isPlaying ? "Click to Pause" : "Click to Play Preview"}
        >
          {shouldLoad && (
            <iframe
              ref={iframeRef}
              src={template.url}
              className="tpl-preview-iframe"
              title={`${template.name} Preview`}
              onLoad={() => {
                resizePreview();
                setTimeout(() => {
                  if (!isPlayingRef.current) {
                    setIframePaused(iframeRef.current, true, template.posterTime ?? 1.5);
                  }
                }, 80);
              }}
            />
          )}

          {!isPlaying && (
            <button
              type="button"
              className="tpl-play-overlay"
              aria-label={`Play ${template.name}`}
              onClick={(e) => {
                e.stopPropagation();
                handleTogglePlay();
              }}
            >
              <Play size={22} fill="currentColor" />
            </button>
          )}
        </div>

        <div className="tpl-preview-controls">
          <button
            type="button"
            className="ghost-btn compact-btn"
            onClick={handleTogglePlay}
          >
            {isPlaying ? <Pause size={13} /> : <Play size={13} />}
            {isPlaying ? "Pause" : "Play"}
          </button>
          <button
            type="button"
            className="ghost-btn compact-btn"
            onClick={handleReplay}
          >
            <RotateCcw size={13} />
            Replay
          </button>
        </div>
      </div>

      <div className="card tpl-config-card">
        <div className="tpl-config-head">
          <div className="tpl-picker-title-wrap">
            <span
              className="tpl-color-dot"
              style={{ background: template.accent || "#f6c945" }}
            />
            <h2>{template.name}</h2>
          </div>
          <div className="tpl-meta-pills">
            <span className="tpl-badge-muted">{template.badge}</span>
            <span className="tpl-dur-pill">{template.duration}</span>
          </div>
        </div>

        <div className="tpl-field-block">
          <label className="field-label" htmlFor={`topic-${template.id}`}>
            Topic
          </label>
          <input
            id={`topic-${template.id}`}
            type="text"
            className="ui-input tpl-topic-input"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="Enter topic for this template..."
          />
          <div className="hero-chips">
            {template.sampleTopics.map((sample) => (
              <button
                key={sample}
                type="button"
                className="hero-chip"
                onClick={() => setTopic(sample)}
              >
                {sample}
              </button>
            ))}
          </div>
        </div>

        <div className="tpl-action-bar">
          <button
            type="button"
            className="primary-pill"
            disabled={generating}
            onClick={handleGenerate}
          >
            <Sparkles size={14} />
            {generating ? "Generating..." : "Generate"}
          </button>
          <button
            type="button"
            className="ghost-btn"
            onClick={handleEditBase}
          >
            <Code2 size={14} />
            Edit Code
          </button>
        </div>

        <div className="tpl-prompt-section">
          <div className="prompt-card-head" style={{ marginBottom: "2px" }}>
            <span className="field-label">Template Prompt</span>
            <button
              type="button"
              className={isCopied ? "primary-pill compact-btn" : "ghost-btn compact-btn"}
              onClick={handleCopyFullPrompt}
            >
              {isCopied ? <Check size={13} /> : <Copy size={13} />}
              {isCopied ? "Copied" : "Copy Prompt"}
            </button>
          </div>
          <pre className="code-snippet tpl-prompt-box">{previewPromptText}</pre>
        </div>
      </div>
    </article>
  );
}

export default function TemplatesPage({
  apiKey,
  aiModel,
  availableAssets,
  onSaveApiKey,
  onOpenTemplateInStudio,
  showToast
}) {
  const [activePlayingId, setActivePlayingId] = useState(null);
  const [showKeyBox, setShowKeyBox] = useState(false);
  const [keyDraft, setKeyDraft] = useState("");
  const [copiedId, setCopiedId] = useState("");
  const [showMasterPreview, setShowMasterPreview] = useState(false);

  const scrollRef = useRef(null);

  async function handleCopyText(id, text) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      showToast("Copied to clipboard!");
      setTimeout(() => setCopiedId((cur) => (cur === id ? "" : cur)), 1800);
    } catch {
      showToast("Copy failed");
    }
  }

  function handleSaveKey() {
    const next = keyDraft.trim();
    if (!next) {
      showToast("Paste your API key first");
      return;
    }
    onSaveApiKey(next);
    setKeyDraft("");
    setShowKeyBox(false);
    showToast("API Key saved — click Generate now");
  }

  const masterCopied = copiedId === "master-prompt";

  return (
    <section id="view-templates" ref={scrollRef} className="studio-view page-scroll">
      <div className="page-container">
        {/* Top Master Prompt Workflow Banner */}
        <div className="card tpl-master-card">
          <div className="tpl-master-top">
            <div>
              <div className="tpl-master-kicker">MASTER WORKFLOW</div>
              <h2>Paste This Prompt to Your AI (Gemini, Claude, ChatGPT)</h2>
              <p className="muted small-note">
                1. Copy this prompt → 2. Give AI your script or topic (any language, even Hinglish) → 3. Paste HTML in Studio
              </p>
            </div>
            <div className="tpl-master-actions">
              <button
                type="button"
                className="ghost-btn compact-btn"
                onClick={() => setShowMasterPreview((v) => !v)}
              >
                <ChevronDown
                  size={14}
                  style={{
                    transform: showMasterPreview ? "rotate(180deg)" : "rotate(0deg)",
                    transition: "transform 0.18s ease"
                  }}
                />
                {showMasterPreview ? "Hide" : "View"}
              </button>
              <button
                type="button"
                className="primary-pill"
                onClick={() => handleCopyText("master-prompt", MASTER_PROMPT)}
              >
                {masterCopied ? <Check size={14} /> : <Copy size={14} />}
                {masterCopied ? "Copied!" : "Copy Master Prompt"}
              </button>
            </div>
          </div>

          {showMasterPreview && (
            <pre className="code-snippet tpl-master-preview">{MASTER_PROMPT}</pre>
          )}
        </div>

        <div className="tpl-top-bar">
          <h1>Ready Templates ({TEMPLATES_CATALOG.length})</h1>
        </div>

        {showKeyBox && (
          <div className="card tpl-top-key-card">
            <div className="ai-key-drawer">
              <input
                className="ai-input"
                type="password"
                value={keyDraft}
                onChange={(e) => setKeyDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleSaveKey();
                  }
                }}
                placeholder="Paste Gemini API Key (AIza...) to generate..."
              />
              <button
                type="button"
                className="primary-pill compact-btn"
                onClick={handleSaveKey}
              >
                Save Key
              </button>
              <a
                className="ghost-btn compact-btn"
                href="https://aistudio.google.com/apikey"
                target="_blank"
                rel="noreferrer"
                style={{ textDecoration: "none" }}
              >
                Get Key
              </a>
            </div>
          </div>
        )}

        <div className="tpl-feed">
          {TEMPLATES_CATALOG.map((tpl) => (
            <TemplateShowcaseRow
              key={tpl.id}
              template={tpl}
              scrollRootRef={scrollRef}
              isPlaying={activePlayingId === tpl.id}
              onSetPlaying={setActivePlayingId}
              apiKey={apiKey}
              aiModel={aiModel}
              availableAssets={availableAssets}
              copiedId={copiedId}
              onCopyText={handleCopyText}
              onNeedApiKey={() => {
                setShowKeyBox(true);
                scrollRef.current?.scrollTo({ top: 0, behavior: "smooth" });
              }}
              onOpenTemplateInStudio={onOpenTemplateInStudio}
              showToast={showToast}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
