import { PanelLeftClose, Pencil, Plus, Trash2 } from "lucide-react";

export default function Sidebar({
  collapsed,
  customVideos,
  builtinVideos,
  activeKey,
  isDraftingNew,
  onSelectVideo,
  onEditVideo,
  onDeleteVideo,
  onNewVideo,
  onToggleSidebar
}) {
  const renderSection = (label, items, allowDelete = false) => {
    if (!items.length) return null;
    return (
      <div>
        <div className="sidebar-section-label">{label}</div>
        {items.map(({ key, title }) => {
          const isActive = !isDraftingNew && activeKey === key;
          return (
            <div
              key={key}
              className={`sidebar-item ${isActive ? "active" : ""}`}
              title={title}
              onClick={() => onSelectVideo(key)}
            >
              <span className="sidebar-item-name">{title}</span>
              <div className="sidebar-item-actions">
                <button
                  type="button"
                  className="sidebar-item-edit"
                  title="Edit code"
                  onClick={(e) => {
                    e.stopPropagation();
                    onEditVideo(key);
                  }}
                >
                  <Pencil size={12} />
                </button>
                {allowDelete && (
                  <button
                    type="button"
                    className="sidebar-item-edit sidebar-item-delete"
                    title="Delete video"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteVideo?.(key, title);
                    }}
                  >
                    <Trash2 size={12} />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <aside
      id="videos-sidebar"
      className={collapsed ? "collapsed" : ""}
      aria-label="Videos List"
      aria-hidden={collapsed}
    >
      <div className="sidebar-top">
        <button type="button" className="sidebar-new-btn" onClick={onNewVideo}>
          <Plus size={14} />
          New Video
        </button>
        <button
          type="button"
          className="sidebar-collapse-btn"
          title="Hide Sidebar (B)"
          onClick={onToggleSidebar}
        >
          <PanelLeftClose size={15} />
        </button>
      </div>
      <div className="sidebar-list">
        {renderSection(
          "Saved",
          customVideos.map((v) => ({ key: `custom:${v.id}`, title: v.name })),
          true
        )}
        {renderSection(
          "Library",
          builtinVideos.map((f) => ({
            key: `builtin:${f}`,
            title: f.replace(/\.html$/i, "")
          }))
        )}
      </div>
    </aside>
  );
}
