import type { About } from "./types.ts";

const about: About = {
  title: "Bubbles",
  group: "Charts",
  design: { of: "ranking", name: "Bubbles" },
  text: "The more, the bigger.",
  find: "circles packed pages size share",
  needs: [],
  look: ["sweep", "oklch(55% 0.2 355)", 45],
  empty: "No visits yet",
  error: "Can't reach the numbers",
  html: `
<article class="card widget widget-m widget-ranking-bubbles" data-surface="bar">
  <div class="widget-body">
    <h3 class="widget-title">Top pages</h3>
    <ol class="widget-rows">
      <li style="--ab-ranking-share: 1"><i></i><span>Home</span><b>8.1K</b></li>
      <li style="--ab-ranking-share: 0.66"><i></i><span>Pricing</span><b>5.3K</b></li>
      <li style="--ab-ranking-share: 0.54"><i></i><span>Docs</span><b>4.4K</b></li>
      <li style="--ab-ranking-share: 0.37"><i></i><span>Blog</span><b>2.9K</b></li>
      <li style="--ab-ranking-share: 0.2"><i></i><span>About us</span><b>1.6K</b></li>
      <li style="--ab-ranking-share: 0.11"><i></i><span>Jobs</span><b>890</b></li>
      <li style="--ab-ranking-share: 0.07"><i></i><span>Contact</span><b>540</b></li>
    </ol>
  </div>
</article>`,
  names: { "li > span": "Name", "li > b": "Number" },
  rows: [
    { label: "Size of the bubble", as: "share", set: "--ab-ranking-share" },
    { label: "Color of the bubble", as: "color", set: "--ab-ranking-color" },
  ],
  follow: [{ in: ".widget-rows > li", read: "b", to: "--ab-ranking-share", by: "first" }],
  most: 7,
};
export default about;
