# ReelCraft Studio

Run `npm run dev` and open `/`. The main app uses the Studio files in `public/preview`. Old `/preview/` links keep their query and scene fragment. Build with `npm run build` and serve `dist`.

Storyboards use browser-local drafts and IndexedDB for media. The app supports individual scene edits, undo/redo, search, scene locks, uploads, a white-background cutout tool, voiceover, SRT, an optional transition sound, self-contained HTML export, and storyboard JSON. JSON is a reference file and does not carry local media. The projects list belongs to one browser profile. Clearing site data removes the drafts. Code-mode attachments are session-only.

## One editor

Create opens the working draft. The same Director conversation covers planning, approval, preview and revisions. The Scenes, Assets, Audio and Code panels stay available. Voiceover accepts a recording and transcript or SRT on the composer. Recording analysis runs in the browser. It measures timing and pauses, without speech recognition.

A configured Azure deployment receives ideas and script lines automatically on Start creating. Voice recordings, uploaded files and project HTML are excluded. Up to 16 spoken beats go into each planning request. A preinstalled browser model is the fallback. Without either, the app opens a local draft and labels AI as offline. An idea alone cannot become a full script offline.

Once the plan is visible, type feedback, approve with “haan bana de” or click Create reel. The editor handles simple commands such as “Scene 2 zoom in” locally. Creative edits send the target shot, user request, up to four recent short conversation snippets and enabled preferences. Explicit project-wide discussion can include up to 20 spoken shots. Use Project details to manage memory. Drafts and chat remain in this browser profile.

The motion pass sends up to three eligible hero concepts together for custom HTML, CSS and GSAP. Locked shots, silent beats, charts and existing physical cutout actions keep their own choreography. Generated fragments run inside separate scripts-only sandbox frames with network access restricted by CSP. Their clock follows the editor and HTML export. Host layout checks cover caption placement and media, excluding the internals of custom frames. Inspect the visual result before sharing. The Code tab shows the actual reel source, including generated clips. Code mode opens supplied HTML directly.

In Project details compare saved storyboards or a local reference video at the same relative time. The statistics describe movement and timing. They do not predict creative quality or views. Local reference files stay on the device.

## Optional private Azure test server

Run `node server/reelcraft-preview.mjs` using Node 22.18+ and open http://127.0.0.1:4178/ on the same computer. The gateway serves the same static preview as the site. Normal static hosting and Vite do not start the gateway. To enable an Azure integration, set these variables in the server process only.

- AZURE_OPENAI_API_KEY and AZURE_CHAT_URL for text. Use the complete HTTPS chat completions URL, including the API version when required. AZURE_CHAT_DEPLOYMENT sets the model field when required. Use a deployment supporting JSON object responses and max_completion_tokens.
- ENABLE_PRO_IMAGES=1, AZURE_IMAGE_URL and optionally AZURE_IMAGE_API_KEY and AZURE_IMAGE_DEPLOYMENT enable the private image test. The image key defaults to the text key. Use a GPT Image compatible generations endpoint with PNG base64 responses. The image API receives a prompt and size. It creates a new visual and does not inpaint an existing photograph.
- TEXT_REQUEST_LIMIT defaults to 20 and IMAGE_REQUEST_LIMIT defaults to 3. These are per-process request caps. They reset on restart and are not billing or per-user quotas. Each attempt counts even if cancelled or unsuccessful. Azure may bill for requests.
- Optionally configure AZURE_CODE_URL and AZURE_CODE_DEPLOYMENT for a separate coding deployment on the same credential. Otherwise the chat deployment handles motion. Image generation requires an explicit request.
- The usage panel estimates USD from provider token usage. Set CHAT_INPUT_USD_PER_MILLION, CHAT_OUTPUT_USD_PER_MILLION, CODE_INPUT_USD_PER_MILLION, CODE_OUTPUT_USD_PER_MILLION and IMAGE_USD as applicable. Missing rates or token counts show as unpriced. These estimates exclude hosting, discounts, and requests lost to interruptions. Consult the provider bill for final totals.

Keep this single-creator gateway on loopback. A public service still needs authentication, durable entitlement and spend checks, secure hosted storage, and provider monitoring. Pricing is illustrative. Payments, user accounts and MP4 rendering are not connected.

Run `node --test tests/*.test.mjs` for local checks. The tests use mock provider responses and do not use cloud credits.

## HTML and GSAP playback

Choose Code mode, paste a trusted HTML document or fragment, then select Open editor. HTML files and Markdown fences are supported. After editing, use Run preview or Ctrl / Cmd + Enter. In the storyboard editor, Code shows the current project with scene data first. View linked source immediately or select the layers icon to inspect embedded files. Copy and HTML include all available media. A missing asset produces a warning and leaves linked source available for inspection. Edit copy opens a separate sandboxed project, preserving the original and its history. The code editor recalculates caption groups and total duration from scene text and seconds at playback.

The preview uses a sandboxed iframe and includes [GSAP 3.12.5](https://github.com/greensock/GSAP/blob/3.12.5/dist/gsap.min.js) with its original license notice. For reliable playback and seeking, use a finite timeline assigned to `window.STUDIO_TIMELINE`. Third-party scripts and network images are blocked. For `<img>` references, attach matching filenames through Add images. Reattach them after reloading. Download HTML saves the source and does not bundle assets.

Large code drafts use IndexedDB with a project-specific key. Smaller drafts remain in local storage. A draft from before this update may need its original source pasted again if the old 60,000-character limit truncated it.


## Motion Lab

Open `/#motion` and choose **Play all** for the 12-scene study. Turn on sound with the speaker button. Each preset has its own temporary edits while the lab is open. Choose **Open in editor** to save the active scene as a local project, or **Edit full reel** during the combined preview to save all twelve. Reloading the lab resets unsaved studies. The download button exports the active preview as standalone HTML.

For a project you already have, choose **Scenes → Motion** on an unlocked scene. Test a look, adjust its settings, then use **Apply to scene**. The original images, wording and length stay in place unless you change those fields yourself. Use Undo in the editor to reverse the edit. The first scene has no incoming transition. The lab can preview individual studies against the preceding study.

- **Motion** controls the camera, layout, type animation, foreground animation, incoming transition, timing, and grain. Object sequence supports independently timed parts. Select None to remove a sequence. Change a single part from Assets by selecting its slot before choosing a replacement. For Seats, enter a whole number from 1 to 200 in Content. Larger totals use a numeric counter in automatic mode.
- **Content** controls copy, labels, artwork and graphics. Add a cutout or upload an image. The editor's Assets panel also has a white-background cutout tool. Bars and lines accept 2–16 comma-separated values. A counter accepts an end or a start and end. Enter 10000 for ten thousand. Route draws an illustrative line with two labels. Use Set start or Set end and tap the preview to position each point on your own map. The camera pauses during placement. The curve is illustrative and does not calculate a geographic path.
- **Sound** offers four synthesized cues and a per-scene gain and position. For Drop, Sync to landing follows the object's first contact as its entrance speed changes. The editor's Audio tab has the master switch, voiceover, and duration fitting. Voiceover matching scales time by scene, without speech recognition.
- With focus outside form controls, Space toggles playback and the arrows step by 1/60 s. Reduced-motion users can start the preview manually.

The editor, lab and exported GSAP player share the sampler in `motion.js`. All sample images and fonts ship locally. No provider key is needed. The lab edits storyboard data. Handwritten HTML stays in the separate sandboxed code mode. Run `node --test tests/*.test.mjs` for the whole preview test suite.
