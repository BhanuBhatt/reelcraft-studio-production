---
name: shorts-video
description: >-
  Use this skill when the user asks to create, edit, or animate a new 9:16
  YouTube Short or Reel inside the ReelCraft Studio project, update a Field-Journal
  SCENE_CONFIG video, build a custom single-file HTML/GSAP video in videos/, or
  generate transparent PNG cutout illustrations in assets/.
---

# ReelCraft Studio Video Workflow

Create 9:16 (`1080x1920`) animated Shorts inside `videos/` that plug cleanly into the Studio Core (`index.html`, `style.css`, `engine.js`, `dev-server.py`).

## Core Rules (Always Follow)

1. **Never generate UI controls inside video files:** `index.html` + `engine.js` automatically wrap every file in `videos/*.html` with Play/Pause (`Space`), Replay (`R`), Speed (`1x`/`0.5x`), Scrubber, Hide UI (`H`), and live auto-reload. Do not add `#controls`, Replay, or Clean Mode buttons inside `videos/*.html`.
2. **All videos live in `videos/`:** Save every new video as `videos/<nn>-<slug>.html` (e.g. `videos/02-sleep-hack.html`).
3. **All cutouts live in `assets/`:** Reference images from `videos/*.html` using `../assets/<name>.png`.
4. **Safe vertical layout (`1080x1920`):** Keep header/top chrome clear (`y >= 165`) and bottom captions clear (`y <= 1560` for main subjects when captions sit around `y = 1650-1780`).

---

## Mode A: Field-Journal Style (`../style.css` + `../engine.js`)

Use when the user asks for the vintage archival / Johnny Harris / Field-Journal collage look:

1. Start from [videos/01-wasp-journal.html](../../../videos/01-wasp-journal.html) (copying the `#stage` markup and `../style.css` + `../engine.js` links) and update only `window.SCENE_CONFIG`:
   - `meta`: `{ duration, archiveLabel, figBadge, scaleLabel, footerLabel }`
   - `cutouts[]`: `{ id, src: "../assets/...", blend: "cutout"|"multiply", xraySwitch, x, y, width, rotation, scale, zIndex, idleFloat: { y, rotation, duration }, enter: { at, from: "bottom"|"top"|"left"|"right"|"pop", duration, ease }, moves: [{ at, x, y, scale, rotation, opacity, duration, ease }], exit: { at, to: "left"|"right"|"bottom"|"top"|"fade", duration } }`
   - `headlines[]`: `{ id, kicker, html, x, y, at, until }` (supports `[[yellow]]` and `{{red}}` highlight tokens)
   - `callouts[]`: `{ id, targetX, targetY, elbowX, elbowY, labelX, labelY, label, sub, at, until }`
   - `terminal`: `{ at, until, x, y, prompt, targetPercent, fillDuration }`
   - `checklist`: `{ at, until, x, y, rotation, title, items: [{ text, mark: "cross"|"check", at }] }`
   - `xray`: `{ at, until, targetX, targetY, gateLabel, targetLabel }`
   - `stamps[]`: `{ text, x, y, rotation, at, until }`
   - `flipCounter`: `{ at, until, x, y, label, unit, values: [...], stepDuration }`
   - `wipes[]`: `{ at, duration }`
   - `captions[]`: `{ at, until, text }`

---

## Mode B: Custom Single-File HTML/GSAP Style

Use when the user asks for a brand-new visual aesthetic (dark tech, charts, maps, UI mockups, kinetic typography):

1. Build a self-contained `.html` file inside `videos/` with a fixed `1080x1920` stage (`overflow: hidden`) and inline `<style>`.
2. Load GSAP `3.12.5` from CDN (`https://cdnjs.cloudflare.com/ajax/libs/gsap/3.12.5/gsap.min.js`).
3. Put the main storytelling animation inside a single finite `gsap.timeline()` (keep ambient loops as separate `repeat: -1` tweens so `StudioCore` detects the finite timeline duration accurately for the scrubber).
4. Optional: assign `window.STUDIO_TIMELINE = masterTL;` for guaranteed scrubber & Play/Pause binding.

---

## Cutout PNG Illustration Pipeline

Whenever a new video needs custom illustrations:

1. Invoke `image-generator` with a vintage/editorial prompt ending with:
   `isolated on a completely flat, solid, pure #FFFFFF white background, no cast shadow, no border, no paper texture, and no text.`
2. Convert the generated `.jpg` into a transparent PNG inside `assets/`:
   ```powershell
   python cutout.py "<generated_image_path>" -o "assets/<name>.png"
   ```
   - Add `--interior` for enclosed pure-white holes (e.g. magnifying glass lens).
   - Add `--sticker 8` if a paper-cut sticker outline is desired.
3. Inspect the cutout image dimensions and verify edge transparency (`alpha == 0` at corners) before placing callouts or coordinates on top of it.

---

## Verification Before Finishing

1. Run a syntax check on all inline `<script>` blocks inside the new `videos/*.html` file (`node --check`).
2. Confirm every `../assets/*.png` referenced in the new HTML exists inside `assets/`.
3. Tell the user to open `start-studio.bat` (`http://127.0.0.1:4173`) and select the new file from the dropdown.
