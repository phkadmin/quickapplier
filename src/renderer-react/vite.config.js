import path from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  root: path.resolve(process.cwd(), "src/renderer-react"),
  base: "./",
  plugins: [react()],
  build: {
    outDir: path.resolve(process.cwd(), "src/renderer-react/dist"),
    emptyOutDir: true
  },
  resolve: {
    alias: {
      "@": path.resolve(process.cwd(), "src/renderer-react/src")
    }
  },
  server: {
    port: 5173,
    strictPort: true
  }
});
