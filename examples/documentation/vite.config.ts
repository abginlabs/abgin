import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

export default defineConfig({
  base: "./",
  plugins: [tailwindcss()],
  build: {
    assetsInlineLimit: 0,
    rolldownOptions: { input: ["selective/index.html", "tailwind/index.html"] },
  },
});
