import { defineConfig } from "vite";

const legacy = `<!doctype html><meta charset="utf-8"><title>ReelCraft Studio</title>
<script>location.replace('/' + location.search + location.hash)</script>
<a href="/">Open ReelCraft Studio</a>`

function legacyLinks(server) {
  server.middlewares.use((req, res, next) => {
    if (!/^\/preview(?:\/index\.html|\/)?(?:\?|$)/.test(req.url || "")) return next()
    res.setHeader("Content-Type", "text/html; charset=utf-8")
    res.end(legacy)
  })
}

export default defineConfig({
  // The Studio modules ship unchanged so exported timelines can serialize their functions.
  publicDir: "public/preview",
  plugins: [{
    name: "studio-legacy-links",
    configureServer: legacyLinks,
    configurePreviewServer: legacyLinks,
    generateBundle() {
      this.emitFile({ type: "asset", fileName: "preview/index.html", source: legacy })
    }
  }],
  server: {
    port: 5173,
    proxy: {
      "/__videos": "http://127.0.0.1:4173",
      "/__assets": "http://127.0.0.1:4173",
      "/__export_status": "http://127.0.0.1:4173",
      "/__export_progress": "http://127.0.0.1:4173",
      "/__export_mp4": "http://127.0.0.1:4173",
      "/__cancel_export": "http://127.0.0.1:4173",
      "/__install_playwright": "http://127.0.0.1:4173",
      "/exports": "http://127.0.0.1:4173"
    }
  }
});

