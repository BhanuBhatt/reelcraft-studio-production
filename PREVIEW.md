# ReelCraft Studio design preview

Run `npm run dev` and open `/preview/`. The interactive design is self-contained in `public/preview` and also works on a static server. The original editor remains at `/`.

This prototype uses sample artwork and browser-local drafts. AI, authentication, background removal, cloud rendering, MP4 export and billing are preview flows. There are no requests to Firebase, Azure, AI services or payment providers. Selected media stays in the current browser session. The prices and plan allowances are illustrative.

## HTML and GSAP playback

Choose Code mode, paste a trusted HTML document or fragment, then select Open editor. HTML files and Markdown fences are supported. After editing, use Run preview or Ctrl / Cmd + Enter. A storyboard's Code tab opens the source as a separate project.

The preview uses a sandboxed iframe and includes [GSAP 3.12.5](https://github.com/greensock/GSAP/blob/3.12.5/dist/gsap.min.js) with its original license notice. For reliable playback and seeking, use a finite timeline assigned to `window.STUDIO_TIMELINE`. Third-party scripts and network images are blocked. For `<img>` references, attach matching filenames through Add images. Reattach them after reloading. Download HTML saves the source and does not bundle assets.

Code projects use the browser’s existing draft storage. A draft from before this update may need its original source pasted again if the old 60,000-character limit truncated it.
