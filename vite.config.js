import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "path";

const root = import.meta.dirname;

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": path.resolve(root, "./src"),
    },
  },
  build: {
    rolldownOptions: {
      // resume.html is served at /resume, by Vite in dev and by Cloudflare Pages.
      input: [path.resolve(root, "index.html"), path.resolve(root, "resume.html")],
    },
  },
});
