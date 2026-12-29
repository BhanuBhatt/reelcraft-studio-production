import { useEffect, useState } from "react";
import { ArrowRight, ClipboardPaste, Code2, Sparkles, X } from "lucide-react";
import { generateVideoCode } from "../utils/geminiApi";

export default function NewVideoModal({
  open,
  defaultName,
  apiKey,
  aiModel,
  availableAssets,
  onClose,
  onSaveApiKey,
  onBrowseTemplates,
  onApplyPastedCode,
  onOpenManualEditor,
  showToast
}) {
  const [reelName, setReelName] = useState(defaultName || "short-1");
  const [showManualPaste, setShowManualPaste] = useState(false);
  const [manualCode, setManualCode] = useState("");
  const [showAiPanel, setShowAiPanel] = useState(false);
  const [keyDraft, setKeyDraft] = useState("");
  const [aiMode, setAiMode] = useState("modeA");
  const [aiTopic, setAiTopic] = useState("");
  const [aiLoading, setAiLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    setReelName(defaultName || "short-1");
    setShowManualPaste(false);
    setManualCode("");
    setShowAiPanel(false);
    setAiTopic("");
    setKeyDraft("");
  }, [open, defaultName]);

  if (!open) return null;

  const targetName = reelName.trim() || defaultName || "short-1";

  async function handleOneTapPaste() {
    try {
      const txt = await navigator.clipboard.readText();
      if (txt && txt.trim()) {
        onApplyPastedCode({
          name: targetName,
          code: txt.trim(),
          autoSave: true
        });
        return;
      }
      setShowManualPaste(true);
      showToast("Clipboard is empty — paste your code below");
    } catch {
      setShowManualPaste(true);
      showToast("Paste your AI code in the box below");
    }
  }

  function handleSaveManualCode() {
    const trimmed = manualCode.trim();
    if (!trimmed) {
      showToast("Paste your video code first");
      return;
    }
    onApplyPastedCode({
      name: targetName,
      code: trimmed,
      autoSave: true
    });
  }

  function handleSaveInlineKey() {
    const trimmed = keyDraft.trim();
    if (!trimmed) {
      showToast("Paste your Gemini API key first");
      return;
    }
    const ok = onSaveApiKey(trimmed);
    if (ok !== false) {
      setKeyDraft("");
    }
  }

  async function handleGenerateAi() {
    const topic = aiTopic.trim();
    const activeKey = (apiKey || "").trim();
    if (!activeKey) {
      showToast("Add your Gemini API Key first");
      return;
    }
    if (!topic) {
      showToast("Enter a topic or short script first");
      return;
    }
    setAiLoading(true);
    try {
      const code = await generateVideoCode({
        apiKey: activeKey,
        model: aiModel,
        mode: aiMode,
        topic,
        availableAssets
      });
      onApplyPastedCode({
        name: targetName,
        code,
        autoSave: true
      });
      showToast("Video generated & playing!");
    } catch (err) {
      showToast(err?.message || "Generation failed");
    } finally {
      setAiLoading(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="export-modal new-video-modal"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="new-reel-title"
      >
        <div className="modal-head">
          <h2 id="new-reel-title">Create a New Video</h2>
          <button
            type="button"
            className="icon-close"
            onClick={onClose}
            aria-label="Close"
          >
            <X size={14} />
          </button>
        </div>

        <div className="modal-body">
          {/* Step 1: Primary Guided Flow */}
          <div className="export-option-card creator-step-card">
            <span className="creator-badge">Free · No API Key Needed</span>
            <div>
              <h3 style={{ fontSize: "15px", fontWeight: 700, marginBottom: "6px" }}>
                Make a Video in 3 Easy Steps
              </h3>
              <div className="creator-steps-mini">
                <div className="creator-mini-item">
                  <span className="creator-mini-num">1</span>
                  <span>Pick a style &amp; copy the prompt in <strong>Templates</strong></span>
                </div>
                <div className="creator-mini-item">
                  <span className="creator-mini-num">2</span>
                  <span>Send it with your topic to <strong>Gemini, Claude, or ChatGPT</strong></span>
                </div>
                <div className="creator-mini-item">
                  <span className="creator-mini-num">3</span>
                  <span>Copy the AI reply &amp; paste it back here</span>
                </div>
              </div>
            </div>
            <button
              type="button"
              className="primary-pill creator-cta-full"
              onClick={onBrowseTemplates}
            >
              Open Templates &amp; Copy Prompt
              <ArrowRight size={14} />
            </button>
          </div>

          {/* Step 2: Already Have AI Code */}
          <div className="export-option-card">
            <div className="export-opt-top">
              <div>
                <h3>Already Copied AI Code?</h3>
                <p className="muted-sm">
                  Paste it directly from your clipboard to preview &amp; play.
                </p>
              </div>
              <button
                type="button"
                className="ghost-btn"
                onClick={handleOneTapPaste}
              >
                <ClipboardPaste size={13} />
                Paste &amp; Play
              </button>
            </div>

            {showManualPaste && (
              <div className="creator-sub-box">
                <textarea
                  className="code-textarea creator-paste-box"
                  value={manualCode}
                  onChange={(e) => setManualCode(e.target.value)}
                  placeholder="Press Ctrl+V here to paste your AI video code..."
                  spellCheck={false}
                />
                <button
                  type="button"
                  className="primary-pill"
                  style={{ alignSelf: "flex-end" }}
                  onClick={handleSaveManualCode}
                >
                  Save &amp; Play Video
                </button>
              </div>
            )}
          </div>

          {/* Optional Direct AI Generator (Collapsed until clicked) */}
          {showAiPanel && (
            <div className="export-option-card">
              <div className="export-opt-top">
                <div>
                  <h3>Generate Inside Studio</h3>
                  <p className="muted-sm">Uses your own free Google Gemini API key.</p>
                </div>
              </div>

              {!apiKey?.trim() ? (
                <div className="ai-prompt-row">
                  <input
                    className="ai-input"
                    type="password"
                    value={keyDraft}
                    onChange={(e) => setKeyDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleSaveInlineKey();
                      }
                    }}
                    placeholder="Paste Gemini API Key (AIza...)..."
                  />
                  <button
                    type="button"
                    className="primary-pill compact-btn"
                    onClick={handleSaveInlineKey}
                  >
                    Save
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
              ) : (
                <div className="creator-sub-box">
                  <div className="ai-prompt-row">
                    <select
                      className="mini-select"
                      value={aiMode}
                      onChange={(e) => setAiMode(e.target.value)}
                    >
                      <option value="modeA">Field-Journal Style</option>
                      <option value="modeB">Custom Motion Reel</option>
                    </select>
                    <input
                      className="ai-input"
                      type="text"
                      value={aiTopic}
                      onChange={(e) => setAiTopic(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleGenerateAi();
                        }
                      }}
                      placeholder="Enter video topic or script..."
                    />
                    <button
                      type="button"
                      className="primary-pill compact-btn"
                      disabled={aiLoading}
                      onClick={handleGenerateAi}
                    >
                      {aiLoading ? "..." : "Create"}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Highlighted Secondary Actions Row */}
          <div className="creator-footer-links">
            <button
              type="button"
              className="creator-code-link"
              onClick={() => setShowAiPanel((v) => !v)}
            >
              <Sparkles size={13} />
              {showAiPanel ? "Hide Gemini AI" : "Use Gemini API Key"}
            </button>
            <button
              type="button"
              className="creator-code-link"
              onClick={() => onOpenManualEditor(targetName)}
            >
              <Code2 size={13} />
              Open Code Editor
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
