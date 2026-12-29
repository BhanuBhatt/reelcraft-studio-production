function isNearWhite(r, g, b, tol) {
  return 255 - r <= tol && 255 - g <= tol && 255 - b <= tol;
}

export function processCutoutToCanvas(img, previewCanvas, options) {
  const { tolerance = 30, removeInterior = false, useSticker = false } = options;
  const maxSize = 1200;
  let w = img.naturalWidth || img.width;
  let h = img.naturalHeight || img.height;
  if (Math.max(w, h) > maxSize) {
    const ratio = maxSize / Math.max(w, h);
    w = Math.round(w * ratio);
    h = Math.round(h * ratio);
  }

  const work = document.createElement("canvas");
  work.width = w;
  work.height = h;
  const wctx = work.getContext("2d", { willReadFrequently: true });
  wctx.drawImage(img, 0, 0, w, h);

  const imgData = wctx.getImageData(0, 0, w, h);
  const px = imgData.data;
  const total = w * h;
  const bg = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  function tryPush(x, y) {
    if (x < 0 || x >= w || y < 0 || y >= h) return;
    const idx = y * w + x;
    if (bg[idx]) return;
    const p = idx * 4;
    if (px[p + 3] === 0 || isNearWhite(px[p], px[p + 1], px[p + 2], tolerance)) {
      bg[idx] = 1;
      queue[tail++] = idx;
    }
  }

  for (let x = 0; x < w; x++) {
    tryPush(x, 0);
    tryPush(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    tryPush(0, y);
    tryPush(w - 1, y);
  }

  while (head < tail) {
    const idx = queue[head++];
    const cx = idx % w;
    const cy = (idx - cx) / w;
    tryPush(cx + 1, cy);
    tryPush(cx - 1, cy);
    tryPush(cx, cy + 1);
    tryPush(cx, cy - 1);
  }

  const alphaRaw = new Uint8ClampedArray(total);
  const intTol = Math.max(8, Math.floor(tolerance / 2));
  for (let i = 0; i < total; i++) {
    const p = i * 4;
    if (px[p + 3] === 0 || bg[i]) {
      alphaRaw[i] = 0;
    } else if (removeInterior && isNearWhite(px[p], px[p + 1], px[p + 2], intTol)) {
      alphaRaw[i] = 0;
    } else {
      alphaRaw[i] = px[p + 3];
    }
  }

  let minX = w, minY = h, maxX = -1, maxY = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const a0 = alphaRaw[i];
      if (a0 === 0) {
        px[i * 4 + 3] = 0;
        continue;
      }
      let minN = 255;
      let sumN = 0;
      let cnt = 0;
      for (let dy = -1; dy <= 1; dy++) {
        const ny = y + dy;
        if (ny < 0 || ny >= h) { minN = 0; continue; }
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          if (nx < 0 || nx >= w) { minN = 0; continue; }
          const val = alphaRaw[ny * w + nx];
          if (val < minN) minN = val;
          sumN += val;
          cnt++;
        }
      }
      const finalA = minN === 255 ? a0 : Math.min(a0, Math.round(minN * 0.65 + (sumN / cnt) * 0.35));
      px[i * 4 + 3] = finalA;
      if (finalA > 8) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  wctx.putImageData(imgData, 0, 0);

  if (maxX < minX || maxY < minY) {
    minX = 0; minY = 0; maxX = w - 1; maxY = h - 1;
  }

  const cropW = maxX - minX + 1;
  const cropH = maxY - minY + 1;
  const pad = useSticker ? 12 : 0;

  const outCanvas = document.createElement("canvas");
  outCanvas.width = cropW + pad * 2;
  outCanvas.height = cropH + pad * 2;
  const octx = outCanvas.getContext("2d");

  if (useSticker) {
    const sil = document.createElement("canvas");
    sil.width = outCanvas.width;
    sil.height = outCanvas.height;
    const sctx = sil.getContext("2d");
    const border = 8;
    for (let ang = 0; ang < 16; ang++) {
      const rad = (ang * Math.PI * 2) / 16;
      sctx.drawImage(
        work,
        minX, minY, cropW, cropH,
        pad + Math.cos(rad) * border, pad + Math.sin(rad) * border, cropW, cropH
      );
    }
    sctx.globalCompositeOperation = "source-in";
    sctx.fillStyle = "#f8f3e8";
    sctx.fillRect(0, 0, sil.width, sil.height);
    octx.drawImage(sil, 0, 0);
  }

  octx.drawImage(work, minX, minY, cropW, cropH, pad, pad, cropW, cropH);

  previewCanvas.width = outCanvas.width;
  previewCanvas.height = outCanvas.height;
  previewCanvas.getContext("2d").drawImage(outCanvas, 0, 0);

  return new Promise((resolve) => {
    outCanvas.toBlob((blob) => {
      resolve({
        blob,
        width: outCanvas.width,
        height: outCanvas.height
      });
    }, "image/png");
  });
}
