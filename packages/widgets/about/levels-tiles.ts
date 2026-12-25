import type { About } from "./types.ts";

const about: About = {
  title: "Full tiles",
  group: "Numbers",
  design: { of: "levels", name: "Tiles" },
  text: "How full several things are, on tiles that fill from the foot.",
  find: "stock storage rooms shelves",
  needs: [],
  look: ["glow", "oklch(48% 0.12 150)", 40],
  empty: "No rooms yet",
  error: "Can't reach the rooms",
  html: `
<article class="card widget widget-m widget-levels-tiles" data-surface="bar">
  <div class="widget-body">
    <h3 class="widget-title">Storage rooms</h3>
    <ul class="widget-rows">
      <li style="--ab-levels-share: 0.84"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m12 3 8 4.5v9L12 21l-8-4.5v-9ZM4 7.5l8 4.5 8-4.5M12 12v9" /></svg><b>84%</b><span>North</span></li>
      <li style="--ab-levels-share: 0.62"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m4 11 8-7 8 7v9H4ZM10 20v-6h4v6" /></svg><b>62%</b><span>East</span></li>
      <li style="--ab-levels-share: 0.35"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12v8h14v-8M3 9l2-5h14l2 5a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0ZM10 20v-4h4v4" /></svg><b>35%</b><span>Shop</span></li>
      <li style="--ab-levels-share: 0.12"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 17H3V6h11v11H9M14 10h4l3 4v3h-2" /><circle cx="7" cy="17.5" r="2" /><circle cx="17" cy="17.5" r="2" /></svg><b>12%</b><span>Van</span></li>
    </ul>
  </div>
</article>`,
  names: { "li > span": "Name", "li > b": "Number" },
  rows: [
    { label: "How full", as: "share", set: "--ab-levels-share" },
    {
      label: "Color",
      as: "color",
      set: "--ab-levels-color",
      help: "Keep it quiet, because the words stand on it.",
    },
  ],
  follow: [{ in: ".widget-rows > li", read: "b", to: "--ab-levels-share", by: "percent" }],
  most: 4,
};
export default about;
