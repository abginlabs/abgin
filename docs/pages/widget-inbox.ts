import { widgetPage } from "./kit/widget.ts";

const letter = (
  initials: string,
  name: string,
  words: string,
  time: string,
  unread = false,
) => `<li class="list-item"${unread ? " data-new" : ""}>
  <span class="list-leading"><span class="avatar" aria-hidden="true">${initials}</span></span>
  <span class="list-content">
    <span class="list-title">${name}${unread ? '<span class="visually-hidden">, new</span>' : ""}</span>
    <span class="list-subtitle">${words}</span>
  </span>
  <time class="list-trailing">${time}</time>
</li>`;

export const page = widgetPage({
  since: "0.5.0",
  title: "Inbox widget",
  name: "inbox",
  lead: "Messages or approvals that wait for an answer.",
  also: "mail messages approvals unread",
  sheets: ["list", "avatar"],
  few: 2,
  rows: [
    letter("MR", "Mina Rahimi", "Can you approve the budget?", "9:42", true),
    letter("JK", "Jonas Keller", "The contract is ready to sign", "9:10", true),
    letter("SA", "Sara Ahmadi", "Photos for the new page", "8:55", true),
    letter("LB", "Lena Brandt", "Thanks, that works for me", "Wed"),
    letter("OT", "Omar Tahan", "Invoice 118", "Wed"),
    letter("EN", "Emi Nakano", "Lunch on Friday?", "Tue"),
  ],
  colors: ["oklch(55% 0.17 255)", "oklch(54% 0.18 310)", "oklch(56% 0.16 35)"],
  more: [
    {
      title: "New messages, and opening one",
      points: [
        "data-new makes a row bold, with a dot. A screen reader doesn’t see that, so the name says “, new” too.",
        "To open a message, make its row a link.",
      ],
    },
  ],
  body: (rows) => `<h3 class="widget-title">Inbox</h3>
<p class="widget-value">12</p>
<div class="avatar-group" aria-hidden="true">
  <span class="avatar">MR</span><span class="avatar">JK</span><span class="avatar">SA</span><span class="avatar">+9</span>
</div>
<p class="widget-note">3 new</p>
<ul class="list list-plain list-xs widget-detail widget-rows">
  ${rows}
</ul>`,
});
