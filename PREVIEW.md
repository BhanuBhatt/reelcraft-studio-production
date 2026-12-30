# ReelCraft Studio design preview

Run `npm run dev` and open `/preview/`. The interactive design is self-contained in `public/preview` and also works on a static server. The original editor remains at `/`.

Storyboards use browser-local drafts and IndexedDB for media. The app supports individual scene edits, undo/redo, search, scene locks, uploads, a white-background cutout tool, voiceover, SRT, an optional transition sound, self-contained HTML export, and storyboard JSON. JSON is a reference file and does not carry local media. The projects list belongs to one browser profile. Clearing site data removes the drafts. Code-mode attachments are session-only.

## Try the scene editor

Open /preview/#studio for a fresh copy of the 12-second goat example. In Director, try “Mala hata do”, then “Scene 2 zoom in aur text yellow kar do”. The sample uses an alternate photograph from the library. Local commands also handle captions, duration, motion, and quoted replacements. Choose Assets to upload a background or overlay, copy the current prompt, or make a transparent PNG. Use the scene menu to change order or duplicate. Search appears on boards with six or more scenes.

The editor stores a stable ID for every scene. Only the targeted field changes are applied. Each undo record contains just the affected scene(s) and positions. A pending model reply is discarded if the user edits the project or changes the target scene. The template and command features work without AI. If the browser exposes an already installed LanguageModel, the editor can use it for custom drafts and rewrites. Check and approve model edits before applying. The editor never initiates a model download.

## Optional private Azure test server

Run `node server/reelcraft-preview.mjs` using Node 22.18+ and open http://127.0.0.1:4178/preview/ on the same computer. The gateway serves the same static preview as the site. Normal static hosting and Vite do not start the gateway. To enable an Azure integration, set these variables in the server process only.

- AZURE_OPENAI_API_KEY and AZURE_CHAT_URL for text. Use the complete HTTPS chat completions URL, including the API version when required. AZURE_CHAT_DEPLOYMENT sets the model field when required. Use a deployment supporting JSON object responses and max_completion_tokens.
- ENABLE_PRO_IMAGES=1, AZURE_IMAGE_URL and optionally AZURE_IMAGE_API_KEY and AZURE_IMAGE_DEPLOYMENT enable the private image test. The image key defaults to the text key. Use a GPT Image compatible generations endpoint with PNG base64 responses. The image API receives a prompt and size. It creates a new visual and does not inpaint an existing photograph.
- TEXT_REQUEST_LIMIT defaults to 20 and IMAGE_REQUEST_LIMIT defaults to 3. These are per-process request caps. They reset on restart and are not billing or per-user quotas. Each attempt counts even if cancelled or unsuccessful. Azure may bill for requests.
- Director starts in local mode. With the gateway enabled, click Local tools to opt into Azure rewrites. Known simple edits still run locally. Only selected scene fields and the instruction are forwarded for rewrites. The separate story planning action sends the topic and format. Asset generation requires a separate click. Batch generation skips locked scenes and backgrounds the creator has already replaced.

Keep this single-creator gateway on loopback. A public service still needs authentication, durable entitlement and spend checks, secure hosted storage, and provider monitoring. Pricing is illustrative. Payments, user accounts and MP4 rendering are not connected.

Run `node --test tests/preview.test.mjs` for local checks. The tests use mock provider responses and do not use cloud credits.

## HTML and GSAP playback

Choose Code mode, paste a trusted HTML document or fragment, then select Open editor. HTML files and Markdown fences are supported. After editing, use Run preview or Ctrl / Cmd + Enter. A storyboard's Code tab opens the source as a separate project.

The preview uses a sandboxed iframe and includes [GSAP 3.12.5](https://github.com/greensock/GSAP/blob/3.12.5/dist/gsap.min.js) with its original license notice. For reliable playback and seeking, use a finite timeline assigned to `window.STUDIO_TIMELINE`. Third-party scripts and network images are blocked. For `<img>` references, attach matching filenames through Add images. Reattach them after reloading. Download HTML saves the source and does not bundle assets.

Code projects use the browser’s existing draft storage. A draft from before this update may need its original source pasted again if the old 60,000-character limit truncated it.


## Motion Lab

Open `/preview/#motion` and choose **Play all** for the 12-scene study. Turn on sound with the speaker button. Each preset has its own temporary edits while the lab is open. Choose **Open in editor** to save the active scene as a local project, or **Edit full reel** during the combined preview to save all twelve. Reloading the lab resets unsaved studies. The download button exports the active preview as standalone HTML.

For a project you already have, choose **Scenes → Motion** on an unlocked scene. Test a look, adjust its settings, then use **Apply to scene**. The original images, wording and length stay in place unless you change those fields yourself. Use Undo in the editor to reverse the edit. The first scene has no incoming transition. The lab can preview individual studies against the preceding study.

- **Motion** controls the camera, layout, type animation, foreground animation, incoming transition, timing, and grain. Object movement needs a foreground layer.
- **Content** controls copy, labels, artwork and graphics. Add a cutout or upload an image. The editor's Assets panel also has a white-background cutout tool. Bars and lines accept 2–16 comma-separated values. A counter accepts an end or a start and end. Enter 10000 for ten thousand. Route draws an illustrative line with two labels. Use Set start or Set end and tap the preview to position each point on your own map. The camera pauses during placement. The curve is illustrative and does not calculate a geographic path.
- **Sound** offers four synthesized cues and a per-scene gain and position. For Drop, Sync to landing follows the object's first contact as its entrance speed changes. The editor's Audio tab has the master switch, voiceover, and duration fitting. Voiceover matching scales time by scene, without speech recognition.
- With focus outside form controls, Space toggles playback and the arrows step by 1/60 s. Reduced-motion users can start the preview manually.

The editor, lab and exported GSAP player share the sampler in `motion.js`. All sample images and fonts ship locally. No provider key is needed. The lab edits storyboard data. Handwritten HTML stays in the separate sandboxed code mode. Run `node --test tests/*.test.mjs` for the whole preview test suite.
