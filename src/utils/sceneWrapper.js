import { blobToDataUrl } from "../db/storage";

const GSAP_CDN = "https://cdnjs.cloudflare.com/ajax/libs/gsap/3.12.5/gsap.min.js";

const EARLY_ERROR_TRAP_SCRIPT = `<script>
window.__RC_ERRORS = [];
window.addEventListener("error", function (e) {
  if (e && e.message) window.__RC_ERRORS.push(e.message);
});
<\/script>`;

function stripMarkdownFences(raw) {
  const txt = (raw || "").trim();
  const fenceMatch = txt.match(/```(?:html|htm|javascript|js|json)?\s*([\s\S]*?)```/i);
  if (fenceMatch && fenceMatch[1]) {
    return fenceMatch[1].trim();
  }
  return txt.replace(/^```(?:html|htm|javascript|js|json)?\s*/i, "").replace(/\s*```$/i, "").trim();
}

export function extractHtmlOrCode(rawCode) {
  const cleaned = stripMarkdownFences(rawCode);
  const fullHtmlMatch = cleaned.match(/(<!doctype\s+html[\s\S]*?<\/html>|<html[\s>][\s\S]*?<\/html>)/i);
  if (fullHtmlMatch && fullHtmlMatch[1]) {
    return fullHtmlMatch[1].trim();
  }
  const openHtmlIdx = cleaned.search(/<!doctype\s+html|<html[\s>]/i);
  if (openHtmlIdx !== -1) {
    return cleaned.slice(openHtmlIdx).trim();
  }
  return cleaned;
}

function wrapHtmlFragmentIfNeeded(fragment, title) {
  const needsGsap = !/gsap(\.min)?\.js/i.test(fragment);
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${title || "ReelCraft Video"}</title>
  ${needsGsap ? `<script src="${GSAP_CDN}"><\/script>` : ""}
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    html, body { width: 1080px; height: 1920px; overflow: hidden; background: #090b10; }
  </style>
</head>
<body>
${fragment}
</body>
</html>`;
}

export function wrapSceneConfigIfNeeded(rawCode, title) {
  const extracted = extractHtmlOrCode(rawCode);
  const startsAsDoc = /^<!doctype\s+html/i.test(extracted) || /^<html[\s>]/i.test(extracted);
  if (startsAsDoc) {
    return extracted;
  }

  const looksLikeHtmlFragment =
    /<(style|div|section|main|header|svg|canvas|body|article|img)\b/i.test(extracted) &&
    !/^\s*(?:window\.)?SCENE_CONFIG\s*=/i.test(extracted) &&
    !extracted.startsWith("{");

  if (looksLikeHtmlFragment) {
    return wrapHtmlFragmentIfNeeded(extracted, title);
  }

  let scriptBody = extracted;
  if (extracted.startsWith("{")) {
    scriptBody = `window.SCENE_CONFIG = ${extracted};`;
  } else if (!/window\.SCENE_CONFIG/.test(extracted) && /^SCENE_CONFIG\s*=/.test(extracted)) {
    scriptBody = `window.${extracted}`;
  }

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${title || "Field Journal Scene"}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Oswald:wght@500;700&family=Space+Mono:wght@400;700&display=swap" rel="stylesheet" />
  <link rel="stylesheet" href="../style.css" />
  <script src="${GSAP_CDN}"><\/script>
</head>
<body class="fj-video">
  <div id="stage">
    <div id="camera-rig">
      <div id="paper-canvas">
        <div id="paper-grid"></div>
        <svg id="paper-grain-svg" viewBox="0 0 1080 1920" aria-hidden="true">
          <filter id="paperGrain">
            <feTurbulence type="fractalNoise" baseFrequency="0.78" numOctaves="3" stitchTiles="stitch" />
            <feColorMatrix type="saturate" values="0" />
          </filter>
          <rect width="1080" height="1920" filter="url(#paperGrain)" opacity="0.55" />
        </svg>
        <div class="margin-rule"></div>
        <div class="punch-hole top"></div>
        <div class="punch-hole mid"></div>
        <div class="punch-hole bot"></div>
      </div>
      <div id="xray-layer">
        <div id="xray-grid"></div>
        <svg id="xray-svg" viewBox="0 0 1080 1920" xmlns="http://www.w3.org/2000/svg"></svg>
      </div>
      <div id="journal-header">
        <span id="hdr-archive">ARCHIVE // DOC-001</span>
        <span class="fig-pill" id="hdr-fig">FIG. 1</span>
        <span id="hdr-scale">SCALE 1:1</span>
      </div>
      <div class="cut-guide"><span>CUT</span><span class="dashed"></span><span>+</span></div>
      <div id="cutout-stage"></div>
      <svg id="callout-svg" viewBox="0 0 1080 1920" xmlns="http://www.w3.org/2000/svg"></svg>
      <div id="overlays-layer">
        <div id="headlines-root"></div>
        <div id="terminal-card">
          <div class="terminal-top"><span id="terminal-prompt">&gt; ANALYZING...</span><span id="terminal-pct">0%</span></div>
          <div class="terminal-track"><div id="terminal-fill"></div></div>
        </div>
        <div id="checklist-card">
          <div class="tape-strip"></div>
          <div class="checklist-header" id="checklist-title">PROTOCOL</div>
          <div id="checklist-rows"></div>
        </div>
        <div id="stamp-badge">CLASSIFIED</div>
        <div id="flip-counter">
          <span class="flip-label" id="flip-label">COUNT</span>
          <span class="flip-tile" id="flip-unit">DAY</span>
          <span class="flip-tile" id="flip-value">01</span>
        </div>
        <div id="caption-wrap"><div id="caption-pill"></div></div>
      </div>
      <svg id="torn-wipe" viewBox="0 0 1200 2000" preserveAspectRatio="none" aria-hidden="true">
        <path d="M 45,0 L 1140,0 L 1165,120 L 1130,250 L 1175,390 L 1125,520 L 1168,660 L 1135,810 L 1172,960 L 1128,1110 L 1170,1260 L 1132,1410 L 1166,1560 L 1135,1710 L 1162,1860 L 1140,2000 L 45,2000 L 20,1850 L 58,1700 L 18,1540 L 60,1390 L 22,1230 L 56,1080 L 15,920 L 58,760 L 20,600 L 55,450 L 18,300 L 55,150 Z" fill="#e6d6b4" stroke="#c9b48a" stroke-width="4" />
      </svg>
      <div id="journal-footer">
        <span id="ftr-label">FIELD JOURNAL // ARCHIVE</span>
        <span id="ftr-timecode">TC 00:00:00</span>
      </div>
      <div id="stage-vignette"></div>
    </div>
  </div>
  <script>
${scriptBody}
  <\/script>
  <script src="../engine.js"><\/script>
</body>
</html>`;
}

function normalizeAssetKey(name) {
  let decoded = (name || "").trim();
  try {
    decoded = decodeURIComponent(decoded);
  } catch {
    // Ignore invalid percent encoding
  }
  return decoded.split(/[?#]/)[0].split("/").pop().trim().toLowerCase();
}

function registerAssetVariants(map, filename, url) {
  const lower = filename.toLowerCase();
  const stem = lower.replace(/\.[^.]+$/, "");
  const under = lower.replace(/[\s-]+/g, "_");
  const dash = lower.replace(/[\s_]+/g, "-");
  const stemUnder = stem.replace(/[\s-]+/g, "_");

  [lower, under, dash, stem, stemUnder].forEach((k) => {
    if (k && !map.has(k)) map.set(k, url);
  });
}

function lookupAssetUrl(map, rawFile) {
  const clean = normalizeAssetKey(rawFile);
  if (!clean) return null;
  const stem = clean.replace(/\.[^.]+$/, "");
  const under = clean.replace(/[\s-]+/g, "_");
  const stemUnder = stem.replace(/[\s-]+/g, "_");

  return (
    map.get(clean) ||
    map.get(under) ||
    map.get(stem) ||
    map.get(stemUnder) ||
    null
  );
}

function injectCustomAssetUrls(html, assetMap, originFallbackPrefix) {
  let out = html;
  const resolveTarget = (file) => {
    const resolved = assetMap.size > 0 ? lookupAssetUrl(assetMap, file) : null;
    return resolved || (originFallbackPrefix ? `${originFallbackPrefix}/assets/${file}` : null);
  };

  out = out.replace(
    /(["'`])(?:\.\.\/|\.\/|\/videos\/|\/)?assets\/([^"'`\r\n]+?)\1/gi,
    (match, quote, file) => {
      const target = resolveTarget(file);
      return target ? `${quote}${target}${quote}` : match;
    }
  );

  out = out.replace(
    /url\(\s*(?:\.\.\/|\.\/|\/videos\/|\/)?assets\/([^)"'\s]+)\s*\)/gi,
    (match, file) => {
      const target = resolveTarget(file);
      return target ? `url(${target})` : match;
    }
  );

  if (assetMap.size > 0) {
    out = out.replace(
      /(src\s*=\s*|href\s*=\s*|url\(\s*)(["'`])(?:\.\/)?([^"'`\r\n/)]+\.(?:png|jpg|jpeg|webp|svg))(?:\?[^"'`\r\n)]*)?\2/gi,
      (match, attr, quote, file) => {
        const resolved = lookupAssetUrl(assetMap, file);
        if (!resolved) return match;
        return `${attr}${quote}${resolved}${quote}`;
      }
    );
  }
  return out;
}

export function prepareHtmlForSrcdoc(html, customAssets, oldBlobUrls) {
  const urlsToRevoke = [...oldBlobUrls];
  if (urlsToRevoke.length > 0) {
    setTimeout(() => {
      urlsToRevoke.forEach((u) => URL.revokeObjectURL(u));
    }, 5000);
  }
  const nextUrls = [];
  const assetMap = new Map();

  customAssets.forEach((a) => {
    const url = URL.createObjectURL(a.blob);
    nextUrls.push(url);
    registerAssetVariants(assetMap, a.name, url);
  });

  const origin = window.location.origin;
  let out = extractHtmlOrCode(html);

  // Resolve ../style.css, ../engine.js, and assets directly with origin/blob URLs
  // so we never need a <base> tag (which breaks inline SVG url(#id) gradients/clips on Safari & Chrome)
  out = out.replace(
    /(["'])(?:\.\.\/|\.\/|\/)?(style\.css|engine\.js)(\?[^"']*)?\1/gi,
    (_m, q, file, qs) => `${q}${origin}/${file}${qs || ""}${q}`
  );
  out = injectCustomAssetUrls(out, assetMap, origin);

  const needsGsap =
    /\bgsap\b/.test(out) && !/<script[^>]+gsap/i.test(out);
  const headInject = `${EARLY_ERROR_TRAP_SCRIPT}${
    needsGsap ? `\n  <script src="${GSAP_CDN}"><\/script>` : ""
  }`;

  if (/<head\b[^>]*>/i.test(out)) {
    out = out.replace(/<head\b[^>]*>/i, (m) => `${m}\n  ${headInject}`);
  } else {
    out = `<head>${headInject}</head>\n${out}`;
  }

  return { html: out, blobUrls: nextUrls };
}

export async function buildExportHtmlWithDataUrls(rawHtml, customAssets) {
  let out = extractHtmlOrCode(rawHtml);
  if (customAssets.length > 0) {
    const dataMap = new Map();
    for (const a of customAssets) {
      registerAssetVariants(dataMap, a.name, await blobToDataUrl(a.blob));
    }
    out = injectCustomAssetUrls(out, dataMap, null);
  }
  return out;
}

export function buildNewVideoPlaceholderHtml(name) {
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8" />
<style>
  *{margin:0;padding:0;box-sizing:border-box}
  body{width:1080px;height:1920px;background:#0a0d14;color:#e2e8f0;font-family:system-ui,-apple-system,sans-serif;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:34px;text-align:center;padding:96px}
  .badge{padding:12px 26px;border-radius:999px;border:2px solid rgba(246,201,69,.45);color:#f6c945;font-size:26px;font-weight:700;letter-spacing:2px;text-transform:uppercase}
  h1{font-size:66px;line-height:1.12;color:#f8fafc}
  .steps{width:100%;max-width:780px;display:flex;flex-direction:column;gap:20px;text-align:left;margin-top:12px}
  .step{background:rgba(255,255,255,.04);border:1.5px solid rgba(255,255,255,.1);border-radius:22px;padding:26px 30px;display:flex;align-items:center;gap:22px}
  .num{width:54px;height:54px;border-radius:14px;background:rgba(246,201,69,.14);color:#f6c945;font-size:26px;font-weight:800;display:flex;align-items:center;justify-content:center;flex-shrink:0}
  .step strong{display:block;font-size:30px;color:#f8fafc;margin-bottom:4px}
  .step span{font-size:24px;color:#94a3b8;line-height:1.35}
</style></head>
<body>
  <div class="badge">NEW REEL // ${name}</div>
  <h1>3 Steps to Your Video</h1>
  <div class="steps">
    <div class="step"><div class="num">1</div><div><strong>Copy Master Prompt in Templates</strong><span>Open Templates and click Copy Master Prompt.</span></div></div>
    <div class="step"><div class="num">2</div><div><strong>Ask Your AI With Your Topic</strong><span>Paste into Gemini, Claude, or ChatGPT with your script.</span></div></div>
    <div class="step"><div class="num">3</div><div><strong>Paste HTML &amp; Save &amp; Play</strong><span>Paste the AI HTML code on the right and click Save &amp; Play.</span></div></div>
  </div>
</body></html>`;
}
