import { resolve } from "node:path";
import { defineConfig } from "vite";

// The showcase: one page for each design language. Private; `base: "./"` lets the built pages be served from any path
// (the browser tests serve them from the repository root).
export default defineConfig({
  base: "./",
  build: {
    outDir: "dist",
    emptyOutDir: true,
    modulePreload: { polyfill: false },
    rolldownOptions: {
      input: {
        index: resolve(import.meta.dirname, "index.html"),
        standard: resolve(import.meta.dirname, "standard.html"),
        glass: resolve(import.meta.dirname, "glass.html"),
      },
    },
  },
});
