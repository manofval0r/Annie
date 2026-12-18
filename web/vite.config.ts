import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { rmSync } from "node:fs";
import { resolve } from "node:path";

// Point ANNIE_API at a deployed Worker to try the web app without running the server locally.
const api = process.env.ANNIE_API ?? "http://localhost:3000";

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    {
      name: "clean-public-assets",
      buildStart() {
        rmSync(resolve(__dirname, "../public/assets"), { recursive: true, force: true });
      },
    },
  ],
  build: {
    outDir: "../public",
    emptyOutDir: false,
    rollupOptions: {
      output: {
        manualChunks: {
          motion: ["framer-motion"],
          math: ["katex"],
        },
      },
    },
  },
  server: {
    port: 5173,
    proxy: {
      "/message": api,
      "/api": api,
      "/monitor": api,
      "/kill": api,
      "/artifacts": api,
      "/auth": api,
    },
  },
});
