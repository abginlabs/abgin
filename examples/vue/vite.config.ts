import vue from "@vitejs/plugin-vue";
import { defineConfig } from "vite";

export default defineConfig({
  // Relative URLs: the built application works from any directory.
  base: "./",
  plugins: [vue()],
});
