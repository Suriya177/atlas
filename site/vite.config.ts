import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  // Relative paths let the built site run from any folder or bucket.
  base: "./",
  build: { chunkSizeWarningLimit: 1200 },
  server: { port: 3100 },
});
