(function () {
  "use strict";
  const SVG_NS = "http://www.w3.org/2000/svg";
  function el(id) { return document.getElementById(id); }
  function svgEl(tag, attrs) { const n = document.createElementNS(SVG_NS, tag); Object.entries(attrs || {}).forEach(([k, v]) => n.setAttribute(k, String(v))); return n; }

  /* =========================================================
     FIELD-JOURNAL SCENE ENGINE (when SCENE_CONFIG exists)
  ========================================================= */
  function initFieldJournalScene() {
    if (typeof window.gsap === "undefined" || !window.SCENE_CONFIG) return;

    const cfg = window.SCENE_CONFIG;
    const meta = cfg.meta || {};
    const totalDuration = meta.duration || 16;

    function formatTimecode(sec) {
      const clamped = Math.max(0, sec);
      const mins = String(Math.floor(clamped / 60)).padStart(2, "0");
      const secs = String(Math.floor(clamped % 60)).padStart(2, "0");
      const frames = String(Math.floor((clamped % 1) * 30)).padStart(2, "0");
      return `TC 00:${mins}:${secs}:${frames}`;
    }

    function renderHighlightMarkup(container, rawText) {
      container.textContent = "";
      const parts = rawText.split(/(\[\[.*?\]\]|\{\{.*?\}\})/g);
      parts.forEach((part) => {
        if (part.startsWith("[[") && part.endsWith("]]")) {
          const span = document.createElement("span");
          span.className = "hl-mark yellow";
          const bg = document.createElement("span");
          bg.className = "hl-mark-bg";
          span.appendChild(bg);
          span.appendChild(document.createTextNode(part.slice(2, -2)));
          container.appendChild(span);
        } else if (part.startsWith("{{") && part.endsWith("}}")) {
          const span = document.createElement("span");
          span.className = "hl-mark red";
          const bg = document.createElement("span");
          bg.className = "hl-mark-bg";
          span.appendChild(bg);
          span.appendChild(document.createTextNode(part.slice(2, -2)));
          container.appendChild(span);
        } else if (part) {
          container.appendChild(document.createTextNode(part));
        }
      });
    }

    function buildCutouts(tl) {
      const root = el("cutout-stage");
      root.innerHTML = "";
      const nodes = [];

      (cfg.cutouts || []).forEach((item) => {
        const wrap = document.createElement("div");
        wrap.className = `cutout-wrapper mode-${item.blend || "cutout"}`;
        wrap.style.width = `${item.width || 500}px`;
        wrap.style.zIndex = String(item.zIndex || 16);
        wrap.dataset.baseMode = `mode-${item.blend || "cutout"}`;
        wrap.dataset.xraySwitch = item.xraySwitch ? "1" : "0";

        const inner = document.createElement("div");
        const img = document.createElement("img");
        img.className = "cutout-media";
        img.alt = item.id;
        img.src = item.src;
        img.onerror = () => {
          inner.innerHTML = `<div style="border:4px dashed #8c7b65;padding:24px;text-align:center;color:#5a5144;font-weight:700">MISSING: ${item.src}</div>`;
        };
        inner.appendChild(img);
        wrap.appendChild(inner);
        root.appendChild(wrap);
        nodes.push(wrap);

        gsap.set(wrap, {
          left: item.x,
          top: item.y,
          xPercent: -50,
          yPercent: -50,
          rotation: item.rotation || 0,
          scale: item.scale || 1,
          opacity: 0
        });

        if (item.idleFloat) {
          gsap.to(inner, {
            y: item.idleFloat.y ?? 8,
            rotation: item.idleFloat.rotation ?? 1.2,
            duration: item.idleFloat.duration ?? 2.6,
            repeat: -1,
            yoyo: true,
            ease: "sine.inOut"
          });
        }

        const ent = item.enter || { at: 0, from: "pop", duration: 0.6 };
        const entStart = { opacity: 0 };
        const entEnd = { opacity: 1, duration: ent.duration || 0.6, ease: ent.ease || "power3.out" };
        if (ent.from === "bottom") { entStart.y = 260; entEnd.y = 0; }
        else if (ent.from === "top") { entStart.y = -260; entEnd.y = 0; }
        else if (ent.from === "left") { entStart.x = -340; entEnd.x = 0; }
        else if (ent.from === "right") { entStart.x = 340; entEnd.x = 0; }
        else if (ent.from === "pop") {
          entStart.scale = (item.scale || 1) * 0.72;
          entEnd.scale = item.scale || 1;
          entEnd.ease = "back.out(1.6)";
        }
        tl.fromTo(wrap, entStart, entEnd, ent.at ?? 0);

        (item.moves || []).forEach((mv) => {
          const props = { duration: mv.duration || 0.8, ease: mv.ease || "power2.inOut" };
          if (mv.x !== undefined) props.left = mv.x;
          if (mv.y !== undefined) props.top = mv.y;
          if (mv.scale !== undefined) props.scale = mv.scale;
          if (mv.rotation !== undefined) props.rotation = mv.rotation;
          if (mv.opacity !== undefined) props.opacity = mv.opacity;
          tl.to(wrap, props, mv.at);
        });

        if (item.exit) {
          const ex = item.exit;
          const exProps = { opacity: 0, duration: ex.duration || 0.45, ease: "power2.in" };
          if (ex.to === "left") exProps.x = -320;
          if (ex.to === "right") exProps.x = 320;
          if (ex.to === "bottom") exProps.y = 260;
          if (ex.to === "top") exProps.y = -260;
          tl.to(wrap, exProps, ex.at);
        }
      });

      return nodes;
    }

    function buildHeadlines(tl) {
      const root = el("headlines-root");
      root.innerHTML = "";
      (cfg.headlines || []).forEach((hl) => {
        const box = document.createElement("div");
        box.className = "headline-box";
        box.style.top = `${hl.y ?? 190}px`;
        if (hl.x !== undefined) box.style.left = `${hl.x}px`;
        if (hl.kicker) {
          const k = document.createElement("div");
          k.className = "headline-kicker";
          k.textContent = hl.kicker;
          box.appendChild(k);
        }
        const title = document.createElement("div");
        title.className = "headline-title";
        renderHighlightMarkup(title, hl.html || "");
        box.appendChild(title);
        root.appendChild(box);

        const marks = box.querySelectorAll(".hl-mark-bg");
        gsap.set(box, { opacity: 0, y: 26 });
        gsap.set(marks, { scaleX: 0 });
        tl.to(box, { opacity: 1, y: 0, duration: 0.45, ease: "power3.out" }, hl.at);
        if (marks.length) {
          tl.to(marks, { scaleX: 1, duration: 0.45, stagger: 0.16, ease: "power2.out" }, hl.at + 0.25);
        }
        if (hl.until !== undefined) {
          tl.to(box, { opacity: 0, y: -18, duration: 0.3, ease: "power2.in" }, hl.until);
        }
      });
    }

    function buildCallouts(tl) {
      const svg = el("callout-svg");
      svg.innerHTML = "";
      (cfg.callouts || []).forEach((c) => {
        const g = svgEl("g", { opacity: 0 });
        const ringOuter = svgEl("circle", { cx: c.targetX, cy: c.targetY, r: 24, fill: "none", stroke: "#c82323", "stroke-width": 4, "stroke-dasharray": "8 6" });
        const ringDot = svgEl("circle", { cx: c.targetX, cy: c.targetY, r: 7, fill: "#c82323" });
        const line = svgEl("polyline", {
          points: `${c.targetX},${c.targetY} ${c.elbowX},${c.elbowY} ${c.labelX},${c.labelY}`,
          fill: "none", stroke: "#191612", "stroke-width": 4, "stroke-linecap": "round", "stroke-linejoin": "round"
        });
        const tagW = Math.max(260, (c.label || "").length * 14 + 34);
        const rectX = Math.max(132, c.labelX < c.targetX ? c.labelX - tagW + 10 : c.labelX - 10);
        const labelBg = svgEl("rect", { x: rectX, y: c.labelY - 56, width: tagW, height: c.sub ? 78 : 48, rx: 4, fill: "#191612" });
        const textMain = svgEl("text", { x: rectX + 16, y: c.labelY - 24, fill: "#f4ecda", "font-family": "Space Mono, Consolas, monospace", "font-size": 21, "font-weight": 700, "letter-spacing": 1.5 });
        textMain.textContent = c.label || "TARGET";

        g.appendChild(line);
        g.appendChild(ringOuter);
        g.appendChild(ringDot);
        g.appendChild(labelBg);
        g.appendChild(textMain);

        if (c.sub) {
          const textSub = svgEl("text", { x: rectX + 16, y: c.labelY + 6, fill: "#f6c945", "font-family": "Space Mono, Consolas, monospace", "font-size": 17, "font-weight": 700, "letter-spacing": 1 });
          textSub.textContent = c.sub;
          g.appendChild(textSub);
        }
        svg.appendChild(g);

        const len = line.getTotalLength();
        gsap.set(line, { strokeDasharray: len, strokeDashoffset: len });
        gsap.set([ringOuter, ringDot], { scale: 0, svgOrigin: `${c.targetX} ${c.targetY}` });
        gsap.set(g.querySelectorAll("rect, text"), { opacity: 0 });

        tl.set(g, { opacity: 1 }, c.at);
        tl.to([ringOuter, ringDot], { scale: 1, duration: 0.35, ease: "back.out(2)" }, c.at);
        tl.to(line, { strokeDashoffset: 0, duration: 0.45, ease: "power2.out" }, c.at + 0.15);
        tl.to(g.querySelectorAll("rect, text"), { opacity: 1, duration: 0.25 }, c.at + 0.42);
        if (c.until !== undefined) tl.to(g, { opacity: 0, duration: 0.28 }, c.until);
      });
    }

    function buildTerminal(tl) {
      const card = el("terminal-card");
      const term = cfg.terminal;
      if (!term) { gsap.set(card, { opacity: 0 }); return; }
      card.style.left = `${term.x ?? 146}px`;
      card.style.top = `${term.y ?? 1290}px`;
      const promptEl = el("terminal-prompt");
      const pctEl = el("terminal-pct");
      const fillEl = el("terminal-fill");
      const fullPrompt = term.prompt || "> ANALYZING...";
      gsap.set(card, { opacity: 0, y: 24 });
      tl.to(card, { opacity: 1, y: 0, duration: 0.35, ease: "power3.out" }, term.at);

      const proxy = { p: 0, chars: 0 };
      tl.to(proxy, {
        chars: fullPrompt.length, duration: 0.65, ease: "none",
        onUpdate: () => { promptEl.textContent = fullPrompt.slice(0, Math.round(proxy.chars)); }
      }, term.at + 0.1);
      tl.to(proxy, {
        p: term.targetPercent ?? 100, duration: term.fillDuration ?? 2.2, ease: "power1.inOut",
        onUpdate: () => { const v = Math.round(proxy.p); pctEl.textContent = `${v}%`; fillEl.style.width = `${v}%`; }
      }, term.at + 0.35);
      if (term.until !== undefined) tl.to(card, { opacity: 0, y: 18, duration: 0.3 }, term.until);
    }

    function buildChecklist(tl) {
      const card = el("checklist-card");
      const rowsRoot = el("checklist-rows");
      rowsRoot.innerHTML = "";
      const chk = cfg.checklist;
      if (!chk) { gsap.set(card, { opacity: 0 }); return; }

      card.style.left = `${chk.x ?? 380}px`;
      card.style.top = `${chk.y ?? 360}px`;
      el("checklist-title").textContent = chk.title || "CHECKLIST";
      gsap.set(card, { opacity: 0, y: -26, rotation: chk.rotation ?? 2 });
      tl.to(card, { opacity: 1, y: 0, duration: 0.4, ease: "power3.out" }, chk.at);

      (chk.items || []).forEach((item, idx) => {
        const row = document.createElement("div");
        row.className = "checklist-row";
        const txt = document.createElement("span");
        txt.textContent = item.text;
        const box = document.createElement("div");
        box.className = "mark-box";
        const svg = svgEl("svg", { viewBox: "0 0 54 54", width: 54, height: 54 });
        if (item.mark === "cross") {
          svg.appendChild(svgEl("path", { d: "M 11 11 L 43 43", stroke: "#c82323", "stroke-width": 7, "stroke-linecap": "round", fill: "none" }));
          svg.appendChild(svgEl("path", { d: "M 43 11 L 11 43", stroke: "#c82323", "stroke-width": 7, "stroke-linecap": "round", fill: "none" }));
        } else {
          svg.appendChild(svgEl("path", { d: "M 10 28 L 22 40 L 44 14", stroke: "#15803d", "stroke-width": 7, "stroke-linecap": "round", "stroke-linejoin": "round", fill: "none" }));
        }
        box.appendChild(svg);
        row.appendChild(txt);
        row.appendChild(box);
        rowsRoot.appendChild(row);

        const paths = svg.querySelectorAll("path");
        paths.forEach((p) => { const len = p.getTotalLength(); gsap.set(p, { strokeDasharray: len, strokeDashoffset: len }); });
        tl.to(paths, { strokeDashoffset: 0, duration: 0.25, stagger: 0.1, ease: "power2.out" }, item.at ?? chk.at + 0.4 + idx * 0.55);
      });
      if (chk.until !== undefined) tl.to(card, { opacity: 0, y: -20, duration: 0.3 }, chk.until);
    }

    function buildXray(tl) {
      const layer = el("xray-layer");
      const svg = el("xray-svg");
      svg.innerHTML = "";
      const xr = cfg.xray;
      if (!xr) { gsap.set(layer, { opacity: 0 }); return; }

      const tx = xr.targetX ?? 450;
      const ty = xr.targetY ?? 820;
      const gateX = tx + 175;
      const gateY = ty + 180;

      const outerReticle = svgEl("circle", { cx: tx, cy: ty, r: 95, fill: "none", stroke: "#38bdf8", "stroke-width": 3, "stroke-dasharray": "14 10" });
      const innerReticle = svgEl("circle", { cx: tx, cy: ty, r: 42, fill: "rgba(56, 189, 248, 0.14)", stroke: "#fb3748", "stroke-width": 4 });
      const nervePath = svgEl("path", { d: `M ${tx} ${ty} C ${tx + 120} ${ty + 90}, ${tx + 220} ${ty + 210}, ${tx + 280} ${ty + 360}`, fill: "none", stroke: "#38bdf8", "stroke-width": 5, "stroke-dasharray": "12 10" });
      const gateBar = svgEl("rect", { x: gateX - 10, y: gateY - 62, width: 20, height: 124, rx: 6, fill: "#fb3748" });
      const gatePill = svgEl("rect", { x: gateX - 180, y: gateY + 84, width: 360, height: 48, rx: 6, fill: "#fb3748" });
      const gateTxt = svgEl("text", { x: gateX, y: gateY + 115, "text-anchor": "middle", fill: "#ffffff", "font-family": "Space Mono, Consolas, monospace", "font-size": 21, "font-weight": 700, "letter-spacing": 1.5 });
      gateTxt.textContent = xr.gateLabel || "SIGNAL // BLOCKED";
      const tgtTxt = svgEl("text", { x: tx, y: ty - 115, "text-anchor": "middle", fill: "#38bdf8", "font-family": "Space Mono, Consolas, monospace", "font-size": 23, "font-weight": 700, "letter-spacing": 2 });
      tgtTxt.textContent = xr.targetLabel || "TARGET LOCKED";
      const pulseDot = svgEl("circle", { cx: tx, cy: ty, r: 10, fill: "#facc15" });

      [nervePath, outerReticle, innerReticle, gateBar, gatePill, gateTxt, tgtTxt, pulseDot].forEach((n) => svg.appendChild(n));
      gsap.set(layer, { opacity: 0 });
      gsap.set(gateBar, { scaleY: 0, svgOrigin: `${gateX} ${gateY}` });
      gsap.set(outerReticle, { rotation: 0, svgOrigin: `${tx} ${ty}` });

      tl.to(layer, { opacity: 1, duration: 0.35, ease: "power2.out" }, xr.at);
      tl.to(outerReticle, { rotation: 180, duration: (xr.until - xr.at) || 3, ease: "none" }, xr.at);
      tl.to(gateBar, { scaleY: 1, duration: 0.35, ease: "back.out(2)" }, xr.at + 0.55);
      tl.to(pulseDot, { attr: { cx: gateX - 18, cy: gateY - 12 }, duration: 0.65, repeat: 3, ease: "power1.in" }, xr.at + 0.65);
      tl.to(layer, { opacity: 0, duration: 0.35, ease: "power2.in" }, xr.until);
    }

    function buildStamps(tl) {
      const badge = el("stamp-badge");
      gsap.set(badge, { opacity: 0 });
      (cfg.stamps || []).forEach((st) => {
        tl.set(badge, { textContent: st.text || "CONFIRMED", left: st.x ?? 250, top: st.y ?? 1100, rotation: st.rotation ?? -10, scale: 2.8, opacity: 0 }, st.at - 0.02);
        tl.to(badge, { scale: 1, opacity: 0.94, duration: 0.16, ease: "power4.in" }, st.at);
        tl.to("#camera-rig", { x: -9, y: 7, duration: 0.04 }, st.at + 0.12);
        tl.to("#camera-rig", { x: 8, y: -5, duration: 0.04 }, st.at + 0.16);
        tl.to("#camera-rig", { x: -4, y: 3, duration: 0.04 }, st.at + 0.2);
        tl.to("#camera-rig", { x: 0, y: 0, duration: 0.05 }, st.at + 0.24);
        if (st.until !== undefined) tl.to(badge, { opacity: 0, duration: 0.25 }, st.until);
      });
    }

    function buildFlipCounter(tl) {
      const box = el("flip-counter");
      const fc = cfg.flipCounter;
      if (!fc || !fc.values || !fc.values.length) { gsap.set(box, { opacity: 0 }); return; }
      box.style.left = `${fc.x ?? 260}px`;
      box.style.top = `${fc.y ?? 420}px`;
      el("flip-label").textContent = fc.label || "TIMER";
      el("flip-unit").textContent = fc.unit || "DAY";
      const valEl = el("flip-value");
      valEl.textContent = fc.values[0];
      gsap.set(box, { opacity: 0, scale: 0.9 });
      tl.to(box, { opacity: 1, scale: 1, duration: 0.35, ease: "back.out(1.6)" }, fc.at);
      const proxy = { idx: 0 };
      tl.to(proxy, {
        idx: fc.values.length - 1,
        duration: Math.max(0.4, (fc.values.length - 1) * (fc.stepDuration ?? 0.45)),
        ease: "none",
        onUpdate: () => { valEl.textContent = fc.values[Math.min(fc.values.length - 1, Math.round(proxy.idx))]; }
      }, fc.at + 0.4);
      if (fc.until !== undefined) tl.to(box, { opacity: 0, duration: 0.3 }, fc.until);
    }

    function buildWipes(tl) {
      const wipe = el("torn-wipe");
      gsap.set(wipe, { x: 0 });
      (cfg.wipes || []).forEach((w) => {
        tl.fromTo(wipe, { x: 0 }, { x: 2480, duration: w.duration ?? 0.55, ease: "power2.inOut" }, w.at);
      });
    }

    function buildCaptions(tl) {
      const pill = el("caption-pill");
      gsap.set(pill, { opacity: 0, y: 12 });
      (cfg.captions || []).forEach((cap) => {
        tl.set(pill, { textContent: cap.text }, cap.at);
        tl.to(pill, { opacity: 1, y: 0, duration: 0.18, ease: "power2.out" }, cap.at);
        tl.to(pill, { opacity: 0, y: -8, duration: 0.16, ease: "power2.in" }, cap.until);
      });
    }

    el("hdr-archive").textContent = meta.archiveLabel || "ARCHIVE // DOC-001";
    el("hdr-fig").textContent = meta.figBadge || "FIG. 1";
    el("hdr-scale").textContent = meta.scaleLabel || "SCALE 1:1";
    el("ftr-label").textContent = meta.footerLabel || "FIELD JOURNAL";

    let cutoutNodes = [];
    const masterTL = gsap.timeline({
      onUpdate: () => {
        const t = masterTL.time();
        el("ftr-timecode").textContent = formatTimecode(t);
        const cap = (cfg.captions || []).find((c) => t >= c.at && t <= c.until);
        if (cap) el("caption-pill").textContent = cap.text;
        const st = (cfg.stamps || []).find((s) => t >= s.at - 0.02 && t <= (s.until ?? totalDuration));
        if (st) el("stamp-badge").textContent = st.text || "CONFIRMED";
        const xr = cfg.xray;
        const inXray = Boolean(xr && t >= xr.at && t <= xr.until);
        el("stage").classList.toggle("xray-active", inXray);
        cutoutNodes.forEach((n) => {
          if (n.dataset.xraySwitch === "1") {
            n.className = `cutout-wrapper ${inXray ? "mode-xray" : n.dataset.baseMode}`;
          }
        });
      }
    });

    cutoutNodes = buildCutouts(masterTL);
    buildHeadlines(masterTL);
    buildCallouts(masterTL);
    buildTerminal(masterTL);
    buildChecklist(masterTL);
    buildXray(masterTL);
    buildStamps(masterTL);
    buildFlipCounter(masterTL);
    buildWipes(masterTL);
    buildCaptions(masterTL);
    masterTL.to({}, { duration: 0.01 }, totalDuration);

    window.STUDIO_TIMELINE = masterTL;

    if (window.self === window.top) {
      const fitStandalone = () => {
        const s = Math.min(window.innerWidth / 1080, window.innerHeight / 1920);
        const st = el("stage");
        document.body.style.cssText = "width:100vw;height:100vh;background:#0b0d12;display:flex;align-items:center;justify-content:center;";
        st.style.transform = `scale(${s})`;
        st.style.transformOrigin = "center center";
        st.style.flexShrink = "0";
      };
      fitStandalone();
      window.addEventListener("resize", fitStandalone);
    }
  }

  window.addEventListener("load", () => {
    if (window.SCENE_CONFIG) {
      initFieldJournalScene();
    }
  });
})();
