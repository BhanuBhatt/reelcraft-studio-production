import { Cloud, Code2, Plus, Share, User } from "lucide-react";

const TABS = [
  { id: "home", label: "Home" },
  { id: "studio", label: "Studio" },
  { id: "assets", label: "Assets" },
  { id: "templates", label: "Templates" },
  { id: "about", label: "About" }
];

export default function Header({
  activeTab,
  hideNewVideo,
  hideExport,
  hideEditCode,
  user,
  syncState,
  onSelectTab,
  onEditActive,
  onNewVideo,
  onOpenExport,
  onOpenAccount
}) {
  return (
    <header id="studio-header">
      <button
        type="button"
        className="hdr-left hdr-brand-btn"
        onClick={() => onSelectTab("home")}
        title="Go to Home"
      >
        <span className="brand-mark" aria-hidden="true" />
        <span className="brand-name">ReelCraft Studio</span>
      </button>

      <nav className="hdr-tabs" aria-label="Studio Sections">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            className={`hdr-tab ${activeTab === t.id ? "active" : ""}`}
            onClick={() => onSelectTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </nav>

      <div className="hdr-right">
        {activeTab === "studio" && !hideEditCode && (
          <button
            type="button"
            className="ghost-btn export-hdr-btn hdr-edit-btn"
            onClick={onEditActive}
            title="Edit Video Code"
          >
            <Code2 size={13} />
            Code
          </button>
        )}
        {activeTab === "studio" && !hideExport && (
          <button
            type="button"
            className="ghost-btn export-hdr-btn"
            onClick={onOpenExport}
          >
            <Share size={13} />
            Export
          </button>
        )}
        {!hideNewVideo && (
          <button type="button" className="primary-pill" onClick={onNewVideo}>
            <Plus size={14} />
            New<span className="hdr-btn-word"> Video</span>
          </button>
        )}
        <button
          type="button"
          className={`icon-toggle-btn hdr-account-btn ${user ? "signed-in" : ""}`}
          onClick={onOpenAccount}
          title={user ? `Synced: ${user.email || "Account"}` : "Sign In & Cloud Sync"}
          aria-label="Account & Cloud Sync"
        >
          {user ? <Cloud size={15} /> : <User size={15} />}
          {user && <span className={`hdr-sync-dot ${syncState || "synced"}`} aria-hidden="true" />}
        </button>
      </div>
    </header>
  );
}
