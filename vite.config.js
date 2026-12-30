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
      // resume.html and lake.html are served at /resume and /lake, by Vite in dev and by Cloudflare Pages.
      // blog/shell.html is the empty page that functions/blog fills with posts.
      input: ["index.html", "resume.html", "lake.html", "blog/shell.html"].map((file) => path.resolve(root, file)),
    },
  },
});
