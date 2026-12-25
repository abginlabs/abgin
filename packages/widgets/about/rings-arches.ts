import type { About } from "./types.ts";

const about: About = {
  title: "Arches",
  group: "Numbers",
  design: { of: "rings", name: "Arches" },
  text: "Up to three goals as half rings, in half the room.",
  find: "goals progress three rainbow half",
  needs: ["meter"],
  look: null,
  empty: "No goals set",
  error: "Can't reach the numbers",
  html: `
<article class="card widget widget-m widget-rings-arches" data-surface="bar">
  <div class="widget-body">
    <h3 class="widget-title">Today's goals</h3>
    <div class="widget-ring">
      <meter class="meter meter-circle" value="0.82" aria-label="Sales" style="--ab-meter-value: 0.82"></meter>
      <meter class="meter meter-circle" value="0.6" aria-label="Calls" style="--ab-meter-value: 0.6"></meter>
      <meter class="meter meter-circle" value="0.45" aria-label="Mails" style="--ab-meter-value: 0.45"></meter>
    </div>
    <ul class="widget-detail widget-rows">
      <li><span>Sales</span><b>82%</b></li>
      <li><span>Calls</span><b>60%</b></li>
      <li><span>Mails</span><b>45%</b></li>
    </ul>
  </div>
</article>`,
  twins: ".widget-ring > meter",
  names: { "li > span": "Name", "li > b": "Number" },
  rows: [{ label: "Color", as: "color", set: "--ab-rings-color", twin: true, page: true }],
  follow: [{ in: ".widget-rows > li", read: "b", to: "twin", by: "percent" }],
  options: [{ label: "Size of the arches", as: "length", set: "--ab-rings-size", min: 4, max: 24 }],
};
export default about;
