import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "path";

// The dev server proxies /api to the backend. Override the target with
// VITE_API_PROXY to run the frontend against a remote backend, e.g.
//   $env:VITE_API_PROXY="http://13.50.99.13"   (PowerShell)
const apiTarget = process.env.VITE_API_PROXY || "http://127.0.0.1:8000";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { "@": path.resolve(import.meta.dirname, "./src") },
  },
  server: {
    watch: {
      // electron-builder output: watching it spams reloads and locks files (EBUSY).
      ignored: ["**/release/**"],
    },
    proxy: {
      "/api": apiTarget,
    },
  },
});