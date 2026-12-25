import type { About } from "./types.ts";

const about: About = {
  title: "Pills",
  group: "Numbers",
  design: { of: "rings", name: "Pills" },
  text: "Up to three goals, like the sliders of a phone.",
  find: "goals progress three bars sliders",
  needs: [],
  look: ["glow", "oklch(45% 0.12 200)", 50],
  empty: "No goals set",
  error: "Can't reach the numbers",
  html: `
<article class="card widget widget-m widget-rings-pills" data-surface="bar">
  <div class="widget-body">
    <h3 class="widget-title">Today's goals</h3>
    <div class="widget-pills" aria-hidden="true">
      <span style="--ab-rings-share: 0.82"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2.5v19M17 7.5A3.5 2.5 0 0 0 13.5 5h-3a3.5 3.5 0 0 0 0 7h3a3.5 3.5 0 0 1 0 7h-3A3.5 2.5 0 0 1 7 16.5" /></svg></span>
      <span style="--ab-rings-share: 0.6"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 4h4l1.5 5L8 10.5a12 12 0 0 0 5.5 5.5l1.5-2.5 5 1.5v4a2 2 0 0 1-2 2A15 15 0 0 1 3 6a2 2 0 0 1 2-2Z" /></svg></span>
      <span style="--ab-rings-share: 0.45"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2.5" /><path d="m4 7.5 8 6 8-6" /></svg></span>
    </div>
    <ul class="widget-detail widget-rows">
      <li><span>Sales</span><b>82%</b></li>
      <li><span>Calls</span><b>60%</b></li>
      <li><span>Mails</span><b>45%</b></li>
    </ul>
  </div>
</article>`,
  twins: ".widget-pills > span",
  names: { "li > span": "Name", "li > b": "Number" },
  rows: [{ label: "Color", as: "color", set: "--ab-rings-color", twin: true, page: true }],
  follow: [{ in: ".widget-rows > li", read: "b", to: "twin", by: "percent", set: "--ab-rings-share" }],
};
export default about;
