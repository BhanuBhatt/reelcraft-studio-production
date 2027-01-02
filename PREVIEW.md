# ReelCraft Studio

Run `npm run dev` and open `/`. The main app uses the Studio files in `public/preview`. Old `/preview/` links keep their query and scene fragment. Build with `npm run build` and serve `dist`.

Storyboards use browser-local drafts and IndexedDB for media. The app supports individual scene edits, undo/redo, search, scene locks, uploads, a white-background cutout tool, voiceover, SRT, an optional transition sound, self-contained HTML export, and storyboard JSON. JSON is a reference file and does not carry local media. The projects list belongs to one browser profile. Clearing site data removes the drafts. Code-mode attachments are session-only.

## One editor

**Start with Director** opens a conversation. Describe an idea, paste narration or import a voiceover with its transcript or SRT. Greetings stay in chat. A pasted script gets a local scene breakdown. Ask a question, edit the script, or choose **Plan visuals** to review visual choices first. Voice analysis runs locally and measures timing and pauses. After a page reload, reattach the original voice file in Audio if needed.

Approve a scene plan with **Approve & Build Reel** or type “haan ab bana de”. The browser estimates the number of model requests before the run. Each planning call covers up to 16 spoken beats. Motion runs in groups of up to three spoken scenes and skips subtitle gaps. **Manual draft** opens an editable storyboard without calling the model. The provider receives text, shot metadata and short conversation excerpts. Uploads, recordings and project HTML stay in the browser.

Each build asks for original HTML, CSS, SVG and GSAP plus separate motion tracks for photo layers. The API checks clip fields, layer tracks and JavaScript syntax. A scripts-only sandbox probes playback at seven times and checks reverse seeking. The host checks caption layout. Review the composition yourself before sharing. The Code tab shows the source. Code mode also accepts your own HTML.

**Stop** keeps completed batches in the chat draft on this device. **Resume build** reuses them. A request already sent may still count toward usage. Editing the plan resets that checkpoint. The optional repair checkbox allows at most one additional model request per run for validation failures. Transport errors never trigger an automatic retry. If motion remains incomplete, review the partial preview and retry unfinished shots in the editor.

After playback starts, the Director displays image prompts for planned backgrounds and cutouts. Type “image prompts” to bring the card back. Upload from the card to fill its scene and layer. Replacing a photo, undoing it or making a simple edit like “Scene 2 zoom in” uses no model request. Use a transparent PNG for cutouts or try the Cutout tool. Open Project details for usage, review notes and preferences.

Run `npm test`, `npm --prefix azure-director test` and `npm run build` before release. Update the Azure Function and Firebase Hosting together, backend first. The Function build stages the shared validation and prompt files. A stale Function package will lack the new motion contract.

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
