import type { About } from "./types.ts";

const about: About = {
  title: "Flow",
  group: "Charts",
  design: { of: "funnel", name: "Flow" },
  text: "People as a river that gets narrower at each step.",
  find: "sankey river steps conversion sales",
  needs: [],
  look: ["glow", "oklch(47% 0.15 255)", 60],
  empty: "No visits yet",
  error: "Can't reach the numbers",
  html: `
<article class="card widget widget-m widget-funnel-flow" data-surface="bar">
  <div class="widget-body">
    <h3 class="widget-title">Conversion</h3>
    <p class="widget-value">16%</p>
    <p class="widget-note">of visits buy</p>
    <ol class="widget-detail widget-rows">
      <li style="--ab-funnel-share: 1; --ab-funnel-next: 0.62"><i></i><span>Visits</span><b>12,400</b></li>
      <li style="--ab-funnel-share: 0.62; --ab-funnel-next: 0.34"><i></i><span>Cart</span><b>7,690</b></li>
      <li style="--ab-funnel-share: 0.34; --ab-funnel-next: 0.16"><i></i><span>Checkout</span><b>4,220</b></li>
      <li style="--ab-funnel-share: 0.16"><i></i><span>Orders</span><b>1,980</b></li>
    </ol>
  </div>
</article>`,
  names: { "li > span": "Name", "li > b": "Number" },
  rows: [{ label: "Width of the river", as: "share", set: "--ab-funnel-share", next: "--ab-funnel-next" }],
  follow: [{ in: ".widget-rows > li", read: "b", to: "--ab-funnel-share", by: "first" }],
  options: [{ label: "Color of the river", as: "color", set: "--ab-funnel-color" }],
};
export default about;
