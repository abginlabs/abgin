import type { About } from "./types.ts";

const about: About = {
  title: "From and to",
  group: "Charts",
  design: { of: "trend", name: "From and to" },
  text: "The lowest and the highest of each day.",
  find: "range min max pulse heart temperature response",
  needs: ["chart"],
  look: ["sweep", "oklch(50% 0.2 10)", 40],
  empty: "Nothing measured yet",
  error: "Can't reach the server",
  html: `
<article class="card widget widget-m widget-trend-range" data-surface="bar">
  <div class="widget-body">
    <h3 class="widget-title">Response</h3>
    <p class="widget-value">94 <small>ms</small></p>
    <p class="widget-note widget-from-m">Best 62, worst 148</p>
    <div
      class="widget-detail chart chart-bars chart-plain"
      role="img"
      aria-label="The fastest and the slowest answer of the last twelve days, between 62 and 148 milliseconds"
      style="--ab-chart-min: 55; --ab-chart-max: 150"
    >
      <i style="--ab-trend-low: 68; --ab-trend-high: 111"><span>7</span></i>
      <i style="--ab-trend-low: 75; --ab-trend-high: 123"><span>8</span></i>
      <i style="--ab-trend-low: 62; --ab-trend-high: 106"><span>9</span></i>
      <i style="--ab-trend-low: 80; --ab-trend-high: 142"><span>10</span></i>
      <i style="--ab-trend-low: 72; --ab-trend-high: 117"><span>11</span></i>
      <i style="--ab-trend-low: 86; --ab-trend-high: 134"><span>12</span></i>
      <i style="--ab-trend-low: 70; --ab-trend-high: 109"><span>13</span></i>
      <i style="--ab-trend-low: 64; --ab-trend-high: 101"><span>14</span></i>
      <i style="--ab-trend-low: 78; --ab-trend-high: 148"><span>15</span></i>
      <i style="--ab-trend-low: 74; --ab-trend-high: 121"><span>16</span></i>
      <i style="--ab-trend-low: 66; --ab-trend-high: 103"><span>17</span></i>
      <i style="--ab-trend-low: 70; --ab-trend-high: 113"><span>18</span></i>
    </div>
  </div>
</article>`,
  names: { ".widget-value small": "Unit" },
  options: [
    {
      label: "Names and numbers",
      as: "marks",
      on: ".chart",
      ends: "span",
      marks: {
        Lowest: "--ab-trend-low",
        Highest: "--ab-trend-high",
      },
    },
    { label: "Color of the bars", as: "color", set: "--ab-trend-color" },
  ],
};
export default about;
