import { widgetPage } from "./kit/widget.ts";

export const page = widgetPage({
  since: "0.5.0",
  title: "Tracker widget",
  name: "tracker",
  lead: "Where an order or a deploy is on its way.",
  also: "delivery shipping order parcel steps",
  sheets: ["steps"],
  rows: [
    "<li><span>Driver</span><b>Paul Vidal</b></li>",
    "<li><span>To</span><b>12 Garden Street</b></li>",
    "<li><span>Parcels</span><b>2, one is heavy</b></li>",
  ],
  colors: ["oklch(54% 0.15 225)", "oklch(56% 0.18 45)", "oklch(52% 0.15 160)"],
  more: [
    {
      title: "The steps",
      text: 'aria-current="step" stands on the one it has reached, and those before it are done. Three to five steps with short names fit best.',
    },
  ],
  body: (rows) => `<h3 class="widget-title">Order 2841</h3>
<p class="widget-value">On its way</p>
<p class="widget-note">Today, 14:00 to 16:00</p>
<ol class="steps" aria-label="Order 2841">
  <li>Packed</li>
  <li>Sent</li>
  <li aria-current="step">On its way</li>
  <li>Delivered</li>
</ol>
<ul class="widget-rows widget-from-l">
  ${rows}
</ul>`,
});
