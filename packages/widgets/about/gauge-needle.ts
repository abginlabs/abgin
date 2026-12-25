import type { About } from "./types.ts";

const about: About = {
  title: "Needle",
  group: "Numbers",
  design: { of: "gauge", name: "Needle" },
  text: "A dial of three parts, with a needle on the value.",
  find: "speedometer load good warning dial",
  needs: [],
  look: null,
  empty: "No server chosen",
  error: "Can't reach the server",
  html: `
<article class="card widget widget-m widget-gauge-needle" data-surface="bar" style="--ab-gauge-share: 0.52">
  <div class="widget-body">
    <h3 class="widget-title">Server load</h3>
    <i class="widget-dial"></i>
    <p class="widget-value">52%</p>
    <p class="widget-note widget-from-m">Works well</p>
  </div>
</article>`,
  follow: [{ read: ".widget-value", to: "--ab-gauge-share", by: "percent" }],
  options: [
    { label: "Where the needle points", as: "share", set: "--ab-gauge-share" },
    { label: "Where the second part begins", as: "share", set: "--ab-gauge-fair", auto: 0.58 },
    { label: "Where the third part begins", as: "share", set: "--ab-gauge-poor", auto: 0.8 },
    { label: "First color", as: "color", set: "--ab-gauge-good" },
    { label: "Second color", as: "color", set: "--ab-gauge-busy" },
    { label: "Third color", as: "color", set: "--ab-gauge-much" },
    { label: "Size of the dial", as: "length", set: "--ab-gauge-size", min: 4, max: 24 },
  ],
};
export default about;
