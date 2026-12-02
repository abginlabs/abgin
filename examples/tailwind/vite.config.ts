import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

export default defineConfig({
  // Relative URLs: the built application works from any directory.
  base: "./",
  plugins: [tailwindcss()],
});
