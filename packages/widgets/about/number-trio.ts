import type { About } from "./types.ts";

const about: About = {
  title: "Three with icons",
  group: "Numbers",
  design: { of: "number", name: "Three" },
  text: "Three values that belong together, each under its sign.",
  find: "kpi stats icons overview",
  needs: [],
  look: null,
  empty: "No sales yet",
  error: "Can't reach the shop",
  html: `
<article class="card widget widget-m widget-number-trio" data-surface="bar">
  <div class="widget-body">
    <h3 class="widget-title">The shop today</h3>
    <ul class="widget-rows">
      <li><i><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 8h12l1 12H5Z" /><path d="M9 8V6a3 3 0 0 1 6 0v2" /></svg></i><b>318</b><span>Orders</span></li>
      <li><i><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.8a3.5 3.5 0 0 1 0 6.4M18 14.2a6.5 6.5 0 0 1 3.5 5.8" /></svg></i><b>9,204</b><span>Visitors</span></li>
      <li><i><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-2.9-5.6 2.9 1.1-6.2L3 9.6l6.2-.9Z" /></svg></i><b>4.8</b><span>Rating</span></li>
    </ul>
  </div>
</article>`,
  names: { "li > span": "Name", "li > b": "Number" },
  rows: [{ label: "Color of the sign", as: "color", set: "--ab-number-color", page: true }],
  most: 3,
};
export default about;
