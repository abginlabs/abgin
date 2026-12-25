// The pictures of the widgets' samples, drawn here, so the pages need no files. An app has photos.

const drawing = (body: string): string =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" preserveAspectRatio="xMidYMid slice">${body}</svg>`)}`;
const COVER = drawing(
  '<defs><linearGradient id="a" x2="1" y2="1"><stop stop-color="oklch(72% 0.19 45)"/><stop offset="1" stop-color="oklch(48% 0.2 330)"/></linearGradient></defs><rect width="400" height="400" fill="url(#a)"/><circle cx="200" cy="215" r="105" fill="oklch(88% 0.15 85)"/><path d="M0 250h400v150H0Z" fill="oklch(34% 0.13 310)"/><path d="M95 275h210M120 305h160M150 335h100" stroke="oklch(80% 0.16 60)" stroke-width="10" stroke-linecap="round"/>',
);
const HILLS = drawing(
  '<defs><linearGradient id="a" x2="0" y2="1"><stop stop-color="oklch(74% 0.1 240)"/><stop offset="0.7" stop-color="oklch(90% 0.08 70)"/></linearGradient></defs><rect width="400" height="400" fill="url(#a)"/><circle cx="285" cy="130" r="34" fill="oklch(97% 0.06 95)"/><path d="m0 250 90-95 70 70 85-110 155 150v135H0Z" fill="oklch(58% 0.08 265)"/><path d="m0 300 120-80 110 75 80-50 90 60v95H0Z" fill="oklch(44% 0.08 220)"/><path d="M0 345c90-40 160 20 240-8s120-20 160-6v69H0Z" fill="oklch(34% 0.07 165)"/>',
);
const DESK = drawing(
  '<rect width="400" height="400" fill="oklch(86% 0.06 190)"/><path d="M0 285h400v115H0Z" fill="oklch(66% 0.09 60)"/><rect x="105" y="135" width="190" height="125" rx="12" fill="oklch(28% 0.03 260)"/><rect x="117" y="147" width="166" height="101" rx="5" fill="oklch(70% 0.15 255)"/><path d="M185 260h30v25h-30Z" fill="oklch(28% 0.03 260)"/><rect x="150" y="280" width="100" height="10" rx="5" fill="oklch(28% 0.03 260)"/><path d="M325 285c-22-40-20-90 0-115 20 25 22 75 0 115Z" fill="oklch(55% 0.13 150)"/><rect x="305" y="262" width="40" height="34" rx="6" fill="oklch(94% 0.02 80)"/>',
);

/** By the names the samples give their files. */
export const DRAWINGS: Readonly<Record<string, string>> = {
  "cover.jpg": COVER,
  "photo.jpg": HILLS,
  "story.jpg": DESK,
};
