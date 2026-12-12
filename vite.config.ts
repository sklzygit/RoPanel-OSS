import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const host = process.env.TAURI_DEV_HOST;

export default defineConfig({
  plugins: [react(), tailwindcss()],
  clearScreen: false,
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes("node_modules")) return undefined;
          if (
            id.includes("react-dom")
            || id.includes("react/jsx-runtime")
            || id.includes("scheduler")
            || /node_modules[\\/ ]react[\\/ ]/.test(id)
          ) {
            return "react-vendor";
          }
          if (id.includes("@tauri-apps")) return "tauri-vendor";
          if (id.includes("lucide-react")) return "icons-vendor";
          if (id.includes("i18next")) return "i18n-vendor";
          return undefined;
        },
      },
    },
  },
  server: {
    port: 1420,
    strictPort: true,
    host: host || false,
    hmr: host
      ? {
          protocol: "ws",
          host,
          port: 1421,
        }
      : undefined,
    watch: {
      ignored: ["**/src-tauri/**"],
    },
  },
});
