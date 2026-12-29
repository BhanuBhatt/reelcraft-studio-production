import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes("node_modules")) return;
          if (id.includes("firebase") || id.includes("@firebase")) return "vendor-firebase";
          if (id.includes("lucide-react")) return "vendor-icons";
          if (id.includes("react-dom") || id.includes("/react/") || id.includes("\\react\\") || id.includes("scheduler")) {
            return "vendor-react";
          }
        }
      }
    }
  },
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
