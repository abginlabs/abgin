import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  // Relative URLs: the built application works from any directory.
  base: "./",
  plugins: [react()],
});
