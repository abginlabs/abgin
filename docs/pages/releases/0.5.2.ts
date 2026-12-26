import type { Release } from "../kit/release.ts";

export const release: Release = {
  date: "2026-12-26",
  lead: "Glass that moves stays glass, and the theme Khazar is now called Caspian.",
  improved: [
    ["grouping", "A card shows its own gaps while you change the density and the corners."],
    ["renderer", "Glass over a video, and a lens you can drag."],
  ],
  fixed: [["renderer", "Glass that a script moves all the time no longer turns flat."]],
  renamed: [
    ['data-theme="khazar"', 'data-theme="caspian"'],
    ["@abgin/css/themes/khazar.css", "@abgin/css/themes/caspian.css"],
  ],
};
