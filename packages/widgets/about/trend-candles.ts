import type { About } from "./types.ts";

const about: About = {
  title: "Candles",
  group: "Charts",
  design: { of: "trend", name: "Candles" },
  text: "How a price moved: a candle that rose is full, one that fell is hollow.",
  find: "price stock share market trading crypto ohlc",
  needs: ["chart", "badge"],
  look: null,
  empty: "No prices yet",
  error: "Can't reach the market",
  html: `
<article class="card widget widget-m widget-trend-candles" data-surface="bar">
  <div class="widget-body">
    <h3 class="widget-title">Share price</h3>
    <p class="widget-value">$184.30</p>
    <p class="widget-note widget-from-m"><span class="badge badge-sm badge-soft badge-success">+4.7%</span> today</p>
    <div
      class="widget-detail chart"
      role="img"
      aria-label="The price of the last twelve days, up from $163 to $184"
      style="--ab-chart-min: 160; --ab-chart-max: 188"
    >
      <i style="--ab-trend-open: 163; --ab-trend-close: 167.2; --ab-trend-low: 161.8; --ab-trend-high: 168.8"></i>
      <i style="--ab-trend-open: 167.2; --ab-trend-close: 165.1; --ab-trend-low: 163.3; --ab-trend-high: 168.3"></i>
      <i style="--ab-trend-open: 165.1; --ab-trend-close: 170.5; --ab-trend-low: 164.1; --ab-trend-high: 172.5"></i>
      <i style="--ab-trend-open: 170.5; --ab-trend-close: 173.6; --ab-trend-low: 168.3; --ab-trend-high: 174.9"></i>
      <i style="--ab-trend-open: 173.6; --ab-trend-close: 169.7; --ab-trend-low: 168.3; --ab-trend-high: 175.8"></i>
      <i style="--ab-trend-open: 169.7; --ab-trend-close: 167.5; --ab-trend-low: 165.5; --ab-trend-high: 170.7"></i>
      <i style="--ab-trend-open: 167.5; --ab-trend-close: 173.3; --ab-trend-low: 166.4; --ab-trend-high: 174.8"></i>
      <i style="--ab-trend-open: 173.3; --ab-trend-close: 177.4; --ab-trend-low: 171.7; --ab-trend-high: 179.5"></i>
      <i style="--ab-trend-open: 177.4; --ab-trend-close: 174.2; --ab-trend-low: 172.1; --ab-trend-high: 178.6"></i>
      <i style="--ab-trend-open: 174.2; --ab-trend-close: 180.6; --ab-trend-low: 172.9; --ab-trend-high: 182.4"></i>
      <i style="--ab-trend-open: 180.6; --ab-trend-close: 176; --ab-trend-low: 174.3; --ab-trend-high: 181.7"></i>
      <i style="--ab-trend-open: 176; --ab-trend-close: 184.3; --ab-trend-low: 175; --ab-trend-high: 185.7"></i>
    </div>
  </div>
</article>`,
  options: [
    {
      label: "Prices, the oldest first",
      as: "marks",
      on: ".chart",
      ends: "span",
      marks: {
        First: "--ab-trend-open",
        Last: "--ab-trend-close",
        Lowest: "--ab-trend-low",
        Highest: "--ab-trend-high",
      },
    },
    { label: "Color when it rose", as: "color", set: "--ab-trend-up" },
    { label: "Color when it fell", as: "color", set: "--ab-trend-down" },
  ],
};
export default about;
