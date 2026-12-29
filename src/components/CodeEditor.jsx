import { useEffect, useRef, useState } from "react";
import { ClipboardPaste, Download, Save, Sparkles, Trash2, X } from "lucide-react";
import { generateVideoCode } from "../utils/geminiApi";

export default function CodeEditor({
  open,
  title,
  code,
  isCustomVideo,
  availableAssets,
  apiKey,
  aiModel,
  aiRequest,
  onChangeTitle,
  onChangeCode,
  onPreview,
  onSave,
  onDownloadHtml,
  onDelete,
  onClose,
  onSaveApiKey,
  showToast
}) {
  const [showAiBar, setShowAiBar] = useState(false);
  const [aiMode, setAiMode] = useState("modeA");
  const [aiTopic, setAiTopic] = useState("");
  const [aiLoading, setAiLoading] = useState(false);
  const [keyDraft, setKeyDraft] = useState("");
  const textareaRef = useRef(null);

  async function handlePaste() {
    try {
      const txt = await navigator.clipboard.readText();
      if (txt) {
        onChangeCode(txt);
        onPreview(txt);
        showToast("Code pasted & previewing");
      } else {
        showToast("Clipboard is empty");
      }
    } catch {
      textareaRef.current?.focus();
      showToast("Press Ctrl+V in the editor");
    }
  }

  async function runAiGeneration(topicInput, keyOverride) {
    const trimmedTopic = (topicInput !== undefined ? topicInput : aiTopic).trim();
    const activeKey = (keyOverride !== undefined ? keyOverride : apiKey || "").trim();
    if (!trimmedTopic) {
      showToast("Enter a topic or script first");
      return;
    }
    if (!activeKey) {
      showToast("Save your Gemini API Key first");
      return;
    }
    setAiLoading(true);
    try {
      const generated = await generateVideoCode({
        apiKey: activeKey,
        model: aiModel,
        mode: aiMode,
        topic: trimmedTopic,
        availableAssets
      });
      onChangeCode(generated);
      onPreview(generated);
      showToast("Generated! Click Save & Play to keep");
    } catch (err) {
      showToast(err?.message || "Generation failed");
    } finally {
      setAiLoading(false);
    }
  }

  useEffect(() => {
    if (!aiRequest || !aiRequest.seq) return;
    setShowAiBar(true);
    if (aiRequest.topic !== undefined) {
      setAiTopic(aiRequest.topic);
    }
    if (apiKey && apiKey.trim() && aiRequest.autoRun && aiRequest.topic?.trim()) {
      runAiGeneration(aiRequest.topic.trim());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aiRequest]);

  function handleSaveKeyAndMaybeRun() {
    const next = keyDraft.trim();
    if (!next) {
      showToast("Paste your Gemini API key first");
      return;
    }
    onSaveApiKey(next);
    setKeyDraft("");
    showToast("API Key saved");
    if (aiTopic.trim()) {
      runAiGeneration(aiTopic.trim(), next);
    }
  }

  function handleTextareaKeyDown(e) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
      e.preventDefault();
      onPreview(code);
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      e.preventDefault();
      onPreview(code);
    }
  }

  const hasKey = Boolean(apiKey && apiKey.trim());

  return (
    <aside
      id="code-drawer"
      className={open ? "open" : ""}
      aria-label="Video Code Editor"
      aria-hidden={!open}
    >
      <div className="code-drawer-inner">
        <div className="editor-toolbar">
          <input
            className="editor-name-input"
            type="text"
            value={title}
            onChange={(e) => onChangeTitle(e.target.value)}
            placeholder="Video name..."
          />
          <div className="editor-actions">
            <button
              type="button"
              className={`ghost-btn compact-btn ai-toggle-btn ${showAiBar ? "active" : ""}`}
              title="Generate with AI"
              onClick={() => setShowAiBar((v) => !v)}
            >
              <Sparkles size={13} />
              AI
            </button>
            <button
              type="button"
              className="ghost-btn compact-btn"
              title="Paste code"
              onClick={handlePaste}
            >
              <ClipboardPaste size={13} />
              Paste
            </button>
            <button
              type="button"
              className="ghost-btn compact-btn"
              title="Download .html"
              onClick={onDownloadHtml}
            >
              <Download size={13} />
            </button>
            {isCustomVideo && (
              <button
                type="button"
                className="danger-btn compact-btn"
                title="Delete video"
                onClick={onDelete}
              >
                <Trash2 size={13} />
              </button>
            )}
            <button
              type="button"
              className="primary-pill compact-btn"
              onClick={onSave}
            >
              <Save size={13} />
              Save &amp; Play
            </button>
            <button
              type="button"
              className="icon-close"
              title="Close Editor"
              onClick={onClose}
            >
              <X size={14} />
            </button>
          </div>
        </div>

        {showAiBar && (
          <div className="ai-panel">
            {!hasKey ? (
              <div className="ai-prompt-row">
                <input
                  className="ai-input"
                  type="password"
                  value={keyDraft}
                  onChange={(e) => setKeyDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleSaveKeyAndMaybeRun();
                    }
                  }}
                  placeholder="Paste Gemini API Key (AIza...)..."
                />
                <button
                  type="button"
                  className="primary-pill compact-btn"
                  onClick={handleSaveKeyAndMaybeRun}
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
            ) : (
              <div className="ai-prompt-row">
                <select
                  className="mini-select"
                  value={aiMode}
                  onChange={(e) => setAiMode(e.target.value)}
                  title="Style"
                >
                  <option value="modeA">Field-Journal</option>
                  <option value="modeB">Custom HTML</option>
                </select>
                <input
                  className="ai-input"
                  type="text"
                  value={aiTopic}
                  onChange={(e) => setAiTopic(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      runAiGeneration(aiTopic);
                    }
                  }}
                  placeholder="Enter Reel topic or script..."
                />
                <button
                  type="button"
                  className="primary-pill compact-btn"
                  disabled={aiLoading}
                  onClick={() => runAiGeneration(aiTopic)}
                >
                  <Sparkles size={13} />
                  {aiLoading ? "..." : "Generate"}
                </button>
              </div>
            )}
          </div>
        )}

        <textarea
          ref={textareaRef}
          className="editor-textarea"
          spellCheck={false}
          value={code}
          onChange={(e) => onChangeCode(e.target.value)}
          onKeyDown={handleTextareaKeyDown}
          placeholder="Please copy your prompt from Templates and send it to your AI, then paste the code here..."
        />
      </div>
    </aside>
  );
}
