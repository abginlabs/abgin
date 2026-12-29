import { resolve } from "node:path";
import { defineConfig } from "vite";

// Development fixture, not the product website. `base: "./"` lets the built pages be served from any path
// (the browser tests serve them from the repository root).
export default defineConfig({
  base: "./",
  build: {
    outDir: "dist",
    emptyOutDir: true,
    // The targets support module preloading; the polyfill would be a script of its own on every page.
    modulePreload: { polyfill: false },
    // Browsers with light-dark(), so the CSS is built as Abgin ships it (docs/INSTALLATION.md, "Keep light-dark()").
    cssTarget: ["chrome123", "edge123", "firefox120", "safari17.5", "ios17.5"],
    rolldownOptions: {
      input: {
        index: resolve(import.meta.dirname, "index.html"),
        "css-only": resolve(import.meta.dirname, "css-only.html"),
        glass: resolve(import.meta.dirname, "glass.html"),
        optics: resolve(import.meta.dirname, "optics.html"),
        material: resolve(import.meta.dirname, "material.html"),
        geometry: resolve(import.meta.dirname, "geometry.html"),
        motion: resolve(import.meta.dirname, "motion.html"),
        accessibility: resolve(import.meta.dirname, "accessibility.html"),
        components: resolve(import.meta.dirname, "components.html"),
        reading: resolve(import.meta.dirname, "reading.html"),
        compositions: resolve(import.meta.dirname, "compositions.html"),
        "docs-standard": resolve(import.meta.dirname, "docs-standard.html"),
        "docs-glass": resolve(import.meta.dirname, "docs-glass.html"),
        background: resolve(import.meta.dirname, "background.html"),
        app: resolve(import.meta.dirname, "app.html"),
        performance: resolve(import.meta.dirname, "performance.html"),
        "performance-scene": resolve(import.meta.dirname, "performance-scene.html"),
        "device-check": resolve(import.meta.dirname, "device-check.html"),
        "device-scene": resolve(import.meta.dirname, "device-scene.html"),
        gallery: resolve(import.meta.dirname, "gallery.html"),
        "gallery-frame": resolve(import.meta.dirname, "gallery-frame.html"),
        gestalt: resolve(import.meta.dirname, "gestalt.html"),
        looks: resolve(import.meta.dirname, "looks.html"),
        theme: resolve(import.meta.dirname, "theme.html"),
        typography: resolve(import.meta.dirname, "typography.html"),
        move: resolve(import.meta.dirname, "move.html"),
        taste: resolve(import.meta.dirname, "taste.html"),
        widgets: resolve(import.meta.dirname, "widgets.html"),
        "widget-generator": resolve(import.meta.dirname, "widget-generator.html"),
        "pure-glass": resolve(import.meta.dirname, "pure-glass.html"),
      },
    },
  },
});
