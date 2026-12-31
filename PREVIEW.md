# ReelCraft Studio

Run `npm run dev` and open `/`. The main app uses the Studio files in `public/preview`. Old `/preview/` links keep their query and scene fragment. Build with `npm run build` and serve `dist`.

Storyboards use browser-local drafts and IndexedDB for media. The app supports individual scene edits, undo/redo, search, scene locks, uploads, a white-background cutout tool, voiceover, SRT, an optional transition sound, self-contained HTML export, and storyboard JSON. JSON is a reference file and does not carry local media. The projects list belongs to one browser profile. Clearing site data removes the drafts. Code-mode attachments are session-only.

## Plan a reel

Choose **Plan reel** to review the proposed shots and discuss changes. **Quick generate** skips the planning room. Code mode opens the supplied HTML directly.

- Choose a shot or name it in chat. Try “Scene 2 zoom in”, “Dark red theme aur hook sarcastic bana”, “SFX off” or “all scenes slow”. The pencil edits a shot directly. Simple edits use local rules. A sarcastic treatment adjusts delivery and sound while preserving narration. Voiceover, subtitles and fixed length lock shot durations.
- Send “yes” or “haan bhai bana de”, or choose **Approve & create**. The preview uses a snapshot of those shots. Return to the plan with the back arrow. Pending plans, chat and 32 undo steps live in the tab until reload or replacement. Open the editor to save the draft.
- Project memory is optional. The enabled draft stores style, palette and a short preference note locally. The current shot supplies the relevant scene fields. In the editor, use **Project memory** to change the note or turn memory off. Turning it off removes the note from that draft and leaves the scene edits intact. Chat history and the preference note are excluded from standalone HTML and storyboard JSON.
- On a supported device or with the gateway below, opt in to shot planning or free-form chat separately. Local commands run first. A `revise_plan` request carries the instruction and a single shot, plus limited preferences if enabled. Model replies can change only validated shot fields. A prompt edit prepares an image request for later. Approval, media generation and rendering are separate actions.

## Director’s cut

Open /#director for a seven-shot example based on an excerpt from the goat script. The sample contains synthesized sound cues and an illustrative image collection. The original recording is not included. Turn on the speaker and press Play to hear the cues.

- In Create, choose Script and paste your own text or an SRT. Idea mode accepts a reviewed outline. For Voiceover, attach an audio file and paste a transcript. A transcript is required for planning. Quick generate without a transcript opens three blank scenes. A recording sets the duration and can move estimated boundaries toward nearby quiet intervals. This does not transcribe speech. Valid SRT takes precedence and preserves gaps. Check for any difference between the last subtitle and the recording.
- Scenes plays one shot at a time. Looks offers three treatments and preserves the line and its duration. Checks samples rendered frames for media availability, text bounds, and proximity to data and objects. After a change it rechecks only changed shots. Review pacing, image relevance and facts yourself. A layout check cannot guarantee a good creative decision.
- Download Image prompts for a shot-by-shot list. Open in editor saves to the current browser. Until then the plan is temporary. In the editor, try “Scene 2 slow reveal”, “Scene 3 SFX off” or “Scene 4 paper tear”. Undo restores a changed scene. Automatic counters follow an unambiguous number in the caption until you manually edit the chart, unit or values in Motion Lab.
- Default Local rules use punctuation, Hindi, Hinglish and English keywords, a finite photo and cutout collection, type and single-number graphics. Unmatched ideas can use type alone. There is no image generation charge for this pass. To fill a gap, copy the prompt, upload an image and use Assets → Cutout if needed.
- With a compatible installed browser model or the optional local Azure gateway, a separate confirmation lets the model propose shots. This step accepts up to 16 scenes, 600 characters per line and 6,000 characters total. One request sends only indexed script lines, style and aspect ratio. Suggestions are restricted to known controls, image prompts and explanations. They cannot supply HTML, scene text or durations. Failed validation keeps the last good cut. A later rewrite uses the selected scene endpoint. The standalone site has no hosted Azure gateway.

## Try the scene editor

Open /#studio for a fresh copy of the 12-second goat example. In Director, try “Mala hata do”, then “Scene 2 zoom in aur text yellow kar do”. The sample uses an alternate photograph from the library. Local commands also handle captions, duration, motion, and quoted replacements. Choose Assets to upload a background or overlay, copy the current prompt, or make a transparent PNG. Use the scene menu to change order or duplicate. Search appears on boards with six or more scenes.

The editor stores a stable ID for every scene. Only the targeted field changes are applied. Each undo record contains just the affected scene(s) and positions. A pending model reply is discarded if the user edits the project or changes the target scene. The template and command features work without AI. If the browser exposes an already installed LanguageModel, the editor can use it for custom drafts and rewrites. Check and approve model edits before applying. The editor never initiates a model download.

## Optional private Azure test server

Run `node server/reelcraft-preview.mjs` using Node 22.18+ and open http://127.0.0.1:4178/ on the same computer. The gateway serves the same static preview as the site. Normal static hosting and Vite do not start the gateway. To enable an Azure integration, set these variables in the server process only.

- AZURE_OPENAI_API_KEY and AZURE_CHAT_URL for text. Use the complete HTTPS chat completions URL, including the API version when required. AZURE_CHAT_DEPLOYMENT sets the model field when required. Use a deployment supporting JSON object responses and max_completion_tokens.
- ENABLE_PRO_IMAGES=1, AZURE_IMAGE_URL and optionally AZURE_IMAGE_API_KEY and AZURE_IMAGE_DEPLOYMENT enable the private image test. The image key defaults to the text key. Use a GPT Image compatible generations endpoint with PNG base64 responses. The image API receives a prompt and size. It creates a new visual and does not inpaint an existing photograph.
- TEXT_REQUEST_LIMIT defaults to 20 and IMAGE_REQUEST_LIMIT defaults to 3. These are per-process request caps. They reset on restart and are not billing or per-user quotas. Each attempt counts even if cancelled or unsuccessful. Azure may bill for requests.
- Director starts in local mode. With the gateway enabled, click Local tools to opt into Azure rewrites. Known simple edits still run locally. Rewrites send selected scene fields, the instruction and enabled project preferences. The separate story planning action sends the topic and format. Asset generation requires a separate click. Batch generation skips locked scenes and backgrounds the creator has already replaced.

Keep this single-creator gateway on loopback. A public service still needs authentication, durable entitlement and spend checks, secure hosted storage, and provider monitoring. Pricing is illustrative. Payments, user accounts and MP4 rendering are not connected.

Run `node --test tests/*.test.mjs` for local checks. The tests use mock provider responses and do not use cloud credits.

## HTML and GSAP playback

Choose Code mode, paste a trusted HTML document or fragment, then select Open editor. HTML files and Markdown fences are supported. After editing, use Run preview or Ctrl / Cmd + Enter. In Director’s cut and the storyboard editor, Code shows the current project with scene data first. View linked source immediately or select the layers icon to inspect embedded files. Copy and HTML include all available media. A missing asset produces a warning and leaves linked source available for inspection. Edit copy opens a separate sandboxed project, preserving the original and its history. The code editor recalculates caption groups and total duration from scene text and seconds at playback.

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
