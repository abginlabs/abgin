import type { About } from "./types.ts";

const about: About = {
  title: "Ticks",
  group: "Numbers",
  design: { of: "gauge", name: "Ticks" },
  text: "A value on a ring of small lines, like a thermostat.",
  find: "temperature thermostat heating room dial",
  needs: ["meter"],
  look: ["glow", "oklch(56% 0.19 40)", 40],
  empty: "No room chosen",
  error: "Can't reach the heating",
  html: `
<article class="card widget widget-m widget-gauge-ticks" data-surface="bar">
  <div class="widget-body">
    <h3 class="widget-title">Office</h3>
    <div class="widget-ring">
      <meter class="meter meter-circle" value="0.64" aria-label="Warmth" style="--ab-meter-value: 0.64"></meter>
      <p class="widget-value">21.5°</p>
    </div>
    <p class="widget-note widget-from-m">Heating to 22°</p>
  </div>
</article>`,
  options: [{ label: "Size of the ring", as: "length", set: "--ab-gauge-ring", min: 3, max: 20 }],
  without: ["Thickness of the ring"],
};
export default about;
