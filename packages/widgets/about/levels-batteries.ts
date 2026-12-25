import type { About } from "./types.ts";

const about: About = {
  title: "Batteries",
  group: "Numbers",
  design: { of: "levels", name: "Batteries" },
  text: "How full several things are, each in the case of a battery.",
  find: "battery devices charge phone",
  needs: ["meter"],
  look: null,
  empty: "No devices yet",
  error: "Can't reach the devices",
  html: `
<article class="card widget widget-m widget-levels-batteries" data-surface="bar">
  <div class="widget-body">
    <h3 class="widget-title">Batteries</h3>
    <ul class="widget-rows">
      <li><meter class="meter meter-success" value="0.84" aria-label="Phone"></meter><span>Phone</span><b>84%</b></li>
      <li><meter class="meter meter-success" value="0.62" aria-label="Laptop"></meter><span>Laptop</span><b>62%</b></li>
      <li><meter class="meter meter-warning" value="0.35" aria-label="Headset"></meter><span>Headset</span><b>35%</b></li>
      <li><meter class="meter meter-error" value="0.12" aria-label="Watch"></meter><span>Watch</span><b>12%</b></li>
    </ul>
  </div>
</article>`,
  names: { "li > span": "Name", "li > b": "Number" },
  follow: [{ in: ".widget-rows > li", read: "b", to: "meter", by: "percent" }],
};
export default about;
