import { useEffect, useMemo, useRef, useState } from "react";
import { Copy, Download, Trash2, Upload } from "lucide-react";
import { processCutoutToCanvas } from "../utils/cutout";

export default function AssetsPage({
  builtinAssets,
  customAssets,
  onSaveAsset,
  onDeleteAsset,
  showToast
}) {
  const fileInputRef = useRef(null);
  const canvasRef = useRef(null);
  const [sourceImg, setSourceImg] = useState(null);
  const [assetName, setAssetName] = useState("");
  const [tolerance, setTolerance] = useState(30);
  const [removeInterior, setRemoveInterior] = useState(false);
  const [useSticker, setUseSticker] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [resultBlob, setResultBlob] = useState(null);
  const [dims, setDims] = useState({ w: 0, h: 0 });

  const customAssetUrls = useMemo(() => {
    return customAssets.map((a) => ({
      name: a.name,
      url: URL.createObjectURL(a.blob)
    }));
  }, [customAssets]);

  useEffect(() => {
    return () => {
      customAssetUrls.forEach((entry) => URL.revokeObjectURL(entry.url));
    };
  }, [customAssetUrls]);

  useEffect(() => {
    if (!sourceImg || !canvasRef.current) return;
    let cancelled = false;
    processCutoutToCanvas(sourceImg, canvasRef.current, {
      tolerance,
      removeInterior,
      useSticker
    }).then((res) => {
      if (cancelled) return;
      setResultBlob(res.blob);
      setDims({ w: res.width, h: res.height });
    });
    return () => {
      cancelled = true;
    };
  }, [sourceImg, tolerance, removeInterior, useSticker]);

  function loadFile(file) {
    if (!file || !file.type.startsWith("image/")) {
      showToast("Please choose an image file");
      return;
    }
    const baseName = file.name.replace(/\.[^.]+$/, "").replace(/[^a-zA-Z0-9_-]+/g, "_");
    setAssetName(baseName || "cutout");

    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => setSourceImg(img);
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  }

  function cleanFilename() {
    let raw = (assetName || "cutout").trim().replace(/[^a-zA-Z0-9_.-]+/g, "_");
    if (!raw.toLowerCase().endsWith(".png")) raw += ".png";
    return raw;
  }

  async function handleSave() {
    if (!resultBlob) return;
    const filename = cleanFilename();
    await onSaveAsset({
      name: filename,
      blob: resultBlob,
      width: dims.w,
      height: dims.h,
      createdAt: Date.now()
    });
    showToast(`Saved ../assets/${filename}`);
  }

  function handleDownloadPng() {
    if (!resultBlob) return;
    const url = URL.createObjectURL(resultBlob);
    const a = document.createElement("a");
    a.href = url;
    a.download = cleanFilename();
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function copyPath(name) {
    const path = `../assets/${name}`;
    try {
      await navigator.clipboard.writeText(path);
      showToast(`Copied ${path}`);
    } catch {
      showToast(path);
    }
  }

  const totalCount = customAssets.length + builtinAssets.length;

  return (
    <section id="view-assets" className="studio-view page-scroll">
      <div className="page-container">
        <div className="page-head">
          <div>
            <h1>Cutout PNG Studio</h1>
            <p className="muted">
              Convert white-background images into transparent PNGs directly in your browser — on desktop or mobile.
            </p>
          </div>
        </div>

        <div className="cutout-workbench">
          <div className="card cutout-drop-card">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              hidden
              onChange={(e) => {
                if (e.target.files?.[0]) loadFile(e.target.files[0]);
                e.target.value = "";
              }}
            />
            <div
              className={`dropzone ${dragOver ? "dragover" : ""}`}
              tabIndex={0}
              onClick={() => fileInputRef.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                if (e.dataTransfer.files?.[0]) loadFile(e.dataTransfer.files[0]);
              }}
            >
              {!sourceImg ? (
                <div className="dropzone-empty">
                  <div className="dz-icon">
                    <Upload size={28} />
                  </div>
                  <div className="dz-title">Select or Drop an Image</div>
                  <div className="dz-sub">White-background JPG / PNG / WebP</div>
                </div>
              ) : (
                <div className="checkerboard preview-box">
                  <canvas ref={canvasRef} id="cutout-preview-canvas" />
                </div>
              )}
            </div>
          </div>

          <div className="card cutout-controls-card">
            <label className="field-label" htmlFor="cutout-name-input">
              Asset Filename (.png)
            </label>
            <input
              id="cutout-name-input"
              className="ui-input"
              type="text"
              placeholder="e.g. heart"
              value={assetName}
              onChange={(e) => setAssetName(e.target.value)}
            />

            <div className="range-row">
              <label className="field-label" htmlFor="cutout-tol-input">
                White Tolerance: <span>{tolerance}</span>
              </label>
              <input
                id="cutout-tol-input"
                type="range"
                min="5"
                max="85"
                value={tolerance}
                onChange={(e) => setTolerance(Number(e.target.value))}
              />
            </div>

            <label className="toggle-row">
              <input
                type="checkbox"
                checked={removeInterior}
                onChange={(e) => setRemoveInterior(e.target.checked)}
              />
              <span>
                Clear Inside White <em>(lens / ring shapes)</em>
              </span>
            </label>

            <label className="toggle-row">
              <input
                type="checkbox"
                checked={useSticker}
                onChange={(e) => setUseSticker(e.target.checked)}
              />
              <span>
                Paper Sticker Border <em>(8px outline)</em>
              </span>
            </label>

            <div className="btn-row">
              <button
                type="button"
                className="primary-pill"
                disabled={!resultBlob}
                onClick={handleSave}
              >
                Save to Assets
              </button>
              <button
                type="button"
                className="ghost-btn"
                disabled={!resultBlob}
                onClick={handleDownloadPng}
              >
                <Download size={13} />
                Download PNG
              </button>
            </div>

            {dims.w > 0 && (
              <p className="muted small-note">
                Output: {dims.w} × {dims.h} px transparent PNG
              </p>
            )}
          </div>
        </div>

        <div className="section-subhead">
          <h2>Saved Assets ({totalCount})</h2>
          <span className="muted small-note">
            Path in HTML: <code>../assets/name.png</code>
          </span>
        </div>

        <div className="assets-grid">
          {customAssetUrls.map((item) => (
            <div key={`custom-${item.name}`} className="asset-card">
              <div className="asset-thumb checkerboard">
                <img src={item.url} alt={item.name} loading="lazy" />
              </div>
              <div className="asset-meta">
                <div className="asset-title-row">
                  <span className="asset-name" title={item.name}>
                    {item.name}
                  </span>
                  <span className="asset-tag saved">Saved</span>
                </div>
                <div className="asset-actions">
                  <button
                    type="button"
                    className="ghost-btn"
                    onClick={() => copyPath(item.name)}
                  >
                    <Copy size={11} />
                    Path
                  </button>
                  <button
                    type="button"
                    className="danger-btn"
                    onClick={() => onDeleteAsset(item.name)}
                  >
                    <Trash2 size={11} />
                    Delete
                  </button>
                </div>
              </div>
            </div>
          ))}

          {builtinAssets.map((name) => (
            <div key={`builtin-${name}`} className="asset-card">
              <div className="asset-thumb checkerboard">
                <img src={`/assets/${name}`} alt={name} loading="lazy" />
              </div>
              <div className="asset-meta">
                <div className="asset-title-row">
                  <span className="asset-name" title={name}>
                    {name}
                  </span>
                  <span className="asset-tag">Built-in</span>
                </div>
                <div className="asset-actions">
                  <button
                    type="button"
                    className="ghost-btn"
                    onClick={() => copyPath(name)}
                  >
                    <Copy size={11} />
                    Copy Path
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
