import type { Release } from "../kit/release.ts";

export const release: Release = {
  date: "next",
  lead: "The theme Khazar is now called Caspian.",
  renamed: [
    ['data-theme="khazar"', 'data-theme="caspian"'],
    ["@abgin/css/themes/khazar.css", "@abgin/css/themes/caspian.css"],
  ],
};
