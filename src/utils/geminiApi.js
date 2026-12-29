export const GEMINI_MODELS = [
  { id: "gemini-2.5-flash", label: "Gemini 2.5 Flash" },
  { id: "gemini-2.5-pro", label: "Gemini 2.5 Pro" },
  { id: "gemini-3.8-flash", label: "Gemini 3.8 Flash" }
];

const MODE_A_SYSTEM = `You are a motion-design generator for ReelCraft Studio (1080x1920, 9:16 vertical Shorts).
Output ONLY raw JavaScript starting with: window.SCENE_CONFIG = { ... };
Do NOT output markdown fences, explanations, or HTML.
Available assets can include "../assets/wasp.png", "../assets/magnifier.png", or any custom PNG names provided by the user.
Supported SCENE_CONFIG keys (1080x1920 coordinate stage, keep header y >= 165 and captions y <= 1560):
- meta: { duration, archiveLabel, figBadge, scaleLabel, footerLabel }
- cutouts: [{ id, src, blend: "cutout"|"multiply", xraySwitch: boolean, x, y, width, rotation, scale, zIndex, idleFloat: { y, rotation, duration }, enter: { at, from: "bottom"|"top"|"left"|"right"|"pop", duration, ease }, moves: [{ at, x, y, scale, rotation, opacity, duration, ease }], exit: { at, to: "left"|"right"|"bottom"|"top"|"fade", duration } }]
- headlines: [{ id, kicker, html (supports [[yellow]] and {{red}}), x, y, at, until }]
- callouts: [{ id, targetX, targetY, elbowX, elbowY, labelX, labelY, label, sub, at, until }]
- terminal: { at, until, x, y, prompt, targetPercent, fillDuration }
- checklist: { at, until, x, y, rotation, title, items: [{ text, mark: "cross"|"check", at }] }
- xray: { at, until, targetX, targetY, gateLabel, targetLabel }
- stamps: [{ text, x, y, rotation, at, until }]
- flipCounter: { at, until, x, y, label, unit, values: [...], stepDuration }
- wipes: [{ at, duration }]
- captions: [{ at, until, text }]`;

const MODE_B_SYSTEM = `You are a motion-graphics HTML/GSAP director for ReelCraft Studio (1080x1920, 9:16 vertical Shorts).
Output ONLY a complete single-file HTML document starting with <!DOCTYPE html>.
Do NOT output markdown code fences or prose explanations.
Rules:
- Aesthetic: Grounded tactile 2.5D motion explainer (warm desk/paper/matte editorial surfaces, bold 2-line punch headlines, real physical drop shadows, clean camera push-ins & whip transitions every <= 2s). NEVER produce sci-fi HUDs, glowing cyan radars, or futuristic matrix effects unless the topic explicitly requires space/cyber tech.
- Organize the HTML into 3 clear labeled sections: SECTION 1: CSS STYLES (<style>), SECTION 2: HTML LAYOUT (<div id="stage">), SECTION 3: JAVASCRIPT & GSAP (<script>).
- Fixed 1080x1920 stage (overflow: hidden) with inline <style> and safe margins (top >= 110px, bottom >= 140px).
- Include <script src="https://cdnjs.cloudflare.com/ajax/libs/gsap/3.12.5/gsap.min.js"><\/script>.
- Put the main animation inside one finite gsap.timeline() assigned to window.STUDIO_TIMELINE = masterTL;.
- Start composed at t = 0.0s and hide old scenes cleanly with autoAlpha: 0 when transitioning.
- Do NOT generate Play, Pause, Replay, Scrubber, or Hide UI buttons (ReelCraft Studio provides all playback controls).
- Prioritize rich visual cutout images: whenever the user has local PNGs in available assets (or when the subject benefits from visual objects), feature <img src="../assets/<filename>.png" /> prominently with 2.5D GSAP depth, gentle bounce, camera push-in, and physical drop-shadow instead of empty boxes.`;

function stripFences(raw) {
  let txt = (raw || "").trim();
  const match = txt.match(/^```(?:html|javascript|js|json)?\s*([\s\S]*?)\s*```$/i);
  if (match) txt = match[1].trim();
  return txt;
}

function findObjectBounds(source, markerRegex) {
  const m = source.match(markerRegex);
  if (!m) return null;
  const braceStart = source.indexOf("{", m.index);
  if (braceStart === -1) return null;

  let depth = 0;
  let quote = null;
  let escaped = false;

  for (let i = braceStart; i < source.length; i++) {
    const ch = source[i];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (ch === "\\" && quote) {
      escaped = true;
      continue;
    }
    if (quote) {
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") {
      quote = ch;
      continue;
    }
    if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) {
        return { declStart: m.index, braceStart, braceEnd: i };
      }
    }
  }
  return null;
}

async function callGemini({ apiKey, model, sysPrompt, userText }) {
  const cleanKey = (apiKey || "").replace(/[\r\n\t\s]+/g, "");
  if (!cleanKey) {
    throw new Error("Please enter your Google AI Studio Gemini API Key first.");
  }
  if (/[^\x21-\x7E]/.test(cleanKey)) {
    throw new Error("Invalid Gemini API Key — please paste a valid key (starts with AIza...) in Backup or AI bar.");
  }

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": cleanKey
    },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: sysPrompt }] },
      contents: [{ role: "user", parts: [{ text: userText }] }],
      generationConfig: { temperature: 0.7 }
    })
  });

  const data = await res.json();
  if (!res.ok) {
    const msg = data?.error?.message || `Gemini API error (${res.status})`;
    throw new Error(msg);
  }
  const candidate = data?.candidates?.[0]?.content?.parts?.[0]?.text || "";
  const cleaned = stripFences(candidate);
  if (!cleaned) throw new Error("Gemini returned an empty response.");
  return cleaned;
}

export async function generateVideoCode({ apiKey, model, mode, topic, availableAssets }) {
  const sysPrompt = mode === "modeA" ? MODE_A_SYSTEM : MODE_B_SYSTEM;
  const assetList = availableAssets.length ? availableAssets.join(", ") : "none";
  const userText = `Available local assets in ../assets/: ${assetList}\n\nCreate a high-retention 9:16 video for this script/topic:\n${topic}`;
  return callGemini({ apiKey, model, sysPrompt, userText });
}

export async function generateFromTemplate({
  apiKey,
  model,
  template,
  templateHtml,
  topic,
  availableAssets
}) {
  if (template.mode === "modeA") {
    return generateVideoCode({
      apiKey,
      model,
      mode: "modeA",
      topic,
      availableAssets
    });
  }

  const bounds = templateHtml
    ? findObjectBounds(templateHtml, /(?:const|let|var)\s+TEMPLATE_DATA\s*=/)
    : null;

  if (bounds && templateHtml) {
    const baseDataSnippet = templateHtml.slice(bounds.braceStart, bounds.braceEnd + 1);
    const sysPrompt = `You update JavaScript template data objects for ReelCraft Studio.
Output ONLY a valid JavaScript object literal starting with { and ending with } containing the EXACT same schema and keys as the input TEMPLATE_DATA.
Do NOT output const TEMPLATE_DATA =, HTML, markdown fences, or commentary.
Keep headline, badge, tag, and card copy concise so nothing overflows the layout.`;
    const userText = `Update this TEMPLATE_DATA object for the new topic below while preserving exact key structure and approximate text length:

New Topic:
${topic}

Original TEMPLATE_DATA:
${baseDataSnippet}`;

    const rawObj = await callGemini({ apiKey, model, sysPrompt, userText });
    const innerBounds = findObjectBounds(rawObj, /\{/);
    if (innerBounds) {
      const nextObj = rawObj.slice(innerBounds.braceStart, innerBounds.braceEnd + 1);
      return (
        templateHtml.slice(0, bounds.braceStart) +
        nextObj +
        templateHtml.slice(bounds.braceEnd + 1)
      );
    }
  }

  // Fallback for standalone HTML templates without TEMPLATE_DATA object
  const sysPrompt = MODE_B_SYSTEM;
  const userText = `Create a new 9:16 Reel in the exact same visual style and color aesthetic as the reference template below, tailored for this new topic:\n\nTopic:\n${topic}\n\nReference Template:\n${templateHtml || ""}`;
  return callGemini({ apiKey, model, sysPrompt, userText });
}
