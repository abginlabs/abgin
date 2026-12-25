import type { About } from "./types.ts";

const about: About = {
  title: "Board",
  group: "Charts",
  design: { of: "ranking", name: "Board" },
  text: "Who is first, and who climbs or falls.",
  find: "leaderboard table people sales team places",
  needs: ["avatar"],
  look: null,
  empty: "No sales yet",
  error: "Can't reach the numbers",
  html: `
<article class="card widget widget-m widget-ranking-board" data-surface="bar">
  <div class="widget-body">
    <h3 class="widget-title">Sales this month</h3>
    <ol class="widget-rows">
      <li>
        <span class="avatar" aria-hidden="true">SA</span>
        <span>Sara Ahmadi</span>
        <b>$42,300</b>
        <small class="widget-up"><span class="visually-hidden">Up</span>2</small>
      </li>
      <li>
        <span class="avatar" aria-hidden="true">JK</span>
        <span>Jonas Keller</span>
        <b>$31,150</b>
        <small class="widget-down"><span class="visually-hidden">Down</span>1</small>
      </li>
      <li>
        <span class="avatar" aria-hidden="true">OT</span>
        <span>Omar Turan</span>
        <b>$24,800</b>
        <small>–</small>
      </li>
      <li>
        <span class="avatar" aria-hidden="true">MR</span>
        <span>Mina Rossi</span>
        <b>$19,400</b>
        <small class="widget-up"><span class="visually-hidden">Up</span>1</small>
      </li>
      <li>
        <span class="avatar" aria-hidden="true">LB</span>
        <span>Lena Berg</span>
        <b>$16,250</b>
        <small class="widget-down"><span class="visually-hidden">Down</span>2</small>
      </li>
      <li>
        <span class="avatar" aria-hidden="true">TS</span>
        <span>Tom Silva</span>
        <b>$12,900</b>
        <small>–</small>
      </li>
    </ol>
  </div>
</article>`,
  names: { "li > span:not(.avatar)": "Name", "li > b": "Number", "li > .avatar": "Initials", "li > small": "Moved by" },
  show: { "li > .avatar": "Faces", "li > small": "Up and down" },
  rows: [{ label: "It went", as: "choice", on: "small", class: { Up: "widget-up", Down: "widget-down" } }],
};
export default about;
