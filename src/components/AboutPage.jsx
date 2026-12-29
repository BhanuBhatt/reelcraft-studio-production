import { useEffect, useRef, useState } from "react";
import {
  ClipboardCopy,
  Cloud,
  Code2,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Play,
  Sparkles,
  Trash2,
  Upload,
  User
} from "lucide-react";
import { GEMINI_MODELS } from "../utils/geminiApi";

const STEPS = [
  {
    num: "01",
    icon: ClipboardCopy,
    title: "Pick a Template & Copy Prompt",
    desc: "Go to Templates, pick a style you like, type your topic, and click Copy Prompt."
  },
  {
    num: "02",
    icon: Sparkles,
    title: "Give Prompt & Script to Any AI",
    desc: "Paste the prompt into Gemini, Claude, or ChatGPT, give it your script, and copy the HTML code it outputs."
  },
  {
    num: "03",
    icon: Play,
    title: "Paste Into Studio & Save",
    desc: "Open Studio, click + New Video, hit Paste & Play to save and watch your 9:16 Reel."
  },
  {
    num: "04",
    icon: Download,
    title: "Export Your Reel",
    desc: "Click Export at the top right to download your finished video or record it cleanly in fullscreen."
  }
];

export default function AboutPage({
  apiKey,
  aiModel,
  user,
  syncState,
  scrollToBackupSeq,
  onSaveApiKey,
  onChangeAiModel,
  onOpenAccount,
  onExportBackup,
  onImportBackup,
  onClearLocal,
  showToast
}) {
  const fileInputRef = useRef(null);
  const backupSectionRef = useRef(null);
  const [keyDraft, setKeyDraft] = useState(apiKey || "");
  const [showKey, setShowKey] = useState(false);

  useEffect(() => {
    setKeyDraft(apiKey || "");
  }, [apiKey]);

  useEffect(() => {
    if (scrollToBackupSeq) {
      setTimeout(() => {
        backupSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 60);
    }
  }, [scrollToBackupSeq]);

  function handleSaveKey() {
    const clean = keyDraft.trim();
    onSaveApiKey(clean);
    if (!clean) showToast("API Key cleared");
    else showToast("Gemini API Key saved in browser");
  }

  return (
    <section id="view-about" className="studio-view page-scroll">
      <div className="page-container">
        <div className="page-head">
          <div>
            <h1>About ReelCraft Studio</h1>
            <p className="muted">
              A browser workspace that turns AI-generated HTML &amp; scripts into ready-to-post 9:16 Reels.
            </p>
          </div>
        </div>

        <div className="about-hero card">
          <div className="about-hero-badge">
            <Code2 size={14} />
            Simple Workflow
          </div>
          <h2>Copy Prompt → Generate in AI → Paste &amp; Export</h2>
          <p className="muted about-hero-text">
            No heavy video editors needed. Use any AI you already have, paste the generated code into Studio, and export.
          </p>
        </div>

        <div className="section-subhead about-subhead">
          <h2>How It Works (Step by Step)</h2>
        </div>

        <div className="about-steps-grid">
          {STEPS.map((step) => {
            const Icon = step.icon;
            return (
              <div key={step.num} className="card about-step-card">
                <div className="about-step-top">
                  <span className="about-step-num">STEP {step.num}</span>
                  <span className="about-step-icon">
                    <Icon size={15} />
                  </span>
                </div>
                <h3>{step.title}</h3>
                <p className="muted about-step-desc">{step.desc}</p>
              </div>
            );
          })}
        </div>

        <div className="card about-dev-card">
          <div className="about-dev-left">
            <div className="about-dev-avatar">
              <User size={20} />
            </div>
            <div>
              <div className="about-dev-kicker">CREATOR &amp; DEVELOPER</div>
              <h3>Mr B</h3>
              <p className="muted small-note">
                Designed and built for fast, focused vertical storytelling.
              </p>
            </div>
          </div>
          <span className="about-dev-pill">ReelCraft Studio</span>
        </div>

        {/* Integrated Backup & AI Settings Section */}
        <div id="backup-section" ref={backupSectionRef} className="about-backup-wrap">
          <div className="section-subhead">
            <h2>Account, Backup &amp; Settings</h2>
            <span className="muted small-note">Multi-device cloud sync &amp; AI key</span>
          </div>

          <div className="card account-about-card">
            <div className="export-opt-top">
              <div>
                <h3>{user ? `${user.displayName || user.email}` : "Account & Sync"}</h3>
                <p className="muted card-desc" style={{ marginBottom: 0 }}>
                  {user
                    ? `${user.email} · ${syncState === "synced" ? "Synced" : syncState === "syncing" ? "Syncing..." : "Setup Needed"}`
                    : "Sign in to sync your videos & cutouts across all devices."}
                </p>
              </div>
              <button type="button" className={user ? "ghost-btn" : "primary-pill"} onClick={onOpenAccount}>
                <Cloud size={14} />
                {user ? "Manage" : "Sign In"}
              </button>
            </div>
          </div>

          <div className="backup-grid">
            <div className="card">
              <h3>Local Backup (Phone ↔ Laptop)</h3>
              <p className="muted card-desc">
                Export or import all browser-saved custom videos and transparent PNG assets as a single <code>.json</code> file.
              </p>
              <div className="btn-row">
                <button type="button" className="primary-pill" onClick={onExportBackup}>
                  <Download size={14} />
                  Export (.json)
                </button>
                <button
                  type="button"
                  className="ghost-btn"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Upload size={14} />
                  Import
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json"
                  hidden
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) onImportBackup(file);
                    e.target.value = "";
                  }}
                />
              </div>
              <div className="danger-zone">
                <button type="button" className="danger-btn" onClick={onClearLocal}>
                  <Trash2 size={14} />
                  Clear Local Videos &amp; Assets
                </button>
              </div>
            </div>

            <div className="card">
              <h3>Gemini AI Settings (Optional)</h3>
              <p className="muted card-desc">
                Save your own free Google AI Studio key to generate directly inside Studio without copying prompts. Stored only in your browser.
              </p>
              <div className="settings-stack">
                <div className="input-with-toggle">
                  <input
                    className="ui-input"
                    type={showKey ? "text" : "password"}
                    placeholder="Paste AIza... key"
                    value={keyDraft}
                    onChange={(e) => setKeyDraft(e.target.value)}
                  />
                  <button
                    type="button"
                    className="ghost-btn"
                    title={showKey ? "Hide key" : "Show key"}
                    onClick={() => setShowKey((v) => !v)}
                  >
                    {showKey ? <EyeOff size={14} /> : <Eye size={14} />}
                  </button>
                </div>

                <select
                  className="mini-select full-select"
                  value={aiModel}
                  onChange={(e) => onChangeAiModel(e.target.value)}
                >
                  {GEMINI_MODELS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>

                <div className="btn-row">
                  <button type="button" className="primary-pill" onClick={handleSaveKey}>
                    <KeyRound size={14} />
                    Save Key
                  </button>
                  <a
                    className="ghost-btn"
                    href="https://aistudio.google.com/apikey"
                    target="_blank"
                    rel="noreferrer"
                    style={{ textDecoration: "none" }}
                  >
                    Get Free Key
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
