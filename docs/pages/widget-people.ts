import { widgetPage } from "./kit/widget.ts";

const person = (initials: string, name: string, work: string, color: string, here = false) => `<li>
  <span class="indicator indicator-circle indicator-bottom">
    <span class="avatar avatar-${color}" aria-hidden="true">${initials}</span>${here ? `\n    <span class="indicator-item indicator-success"></span>` : ""}
  </span>
  <b>${name}${here ? `<span class="visually-hidden">, here now</span>` : ""}</b>
  <small>${work}</small>
</li>`;

export const page = widgetPage({
  since: "0.5.0",
  title: "People widget",
  name: "people",
  lead: "The faces of a team, and who is here now.",
  also: "team avatars members online presence",
  sheets: ["avatar", "indicator"],
  few: 4,
  rows: [
    person("MR", "Mina", "Design", "primary", true),
    person("JK", "Jonas", "Sales", "success", true),
    person("SA", "Sara", "Photos", "warning"),
    person("OT", "Omar", "Finance", "error", true),
    person("LB", "Lena", "Support", "info"),
    person("EN", "Emi", "Design", "neutral", true),
    person("PV", "Paul", "Delivery", "success"),
    person("AK", "Aida", "Sales", "error", true),
    person("RT", "Reza", "Code", "primary"),
  ],
  colors: ["oklch(50% 0.13 215)", "oklch(55% 0.18 330)", "oklch(52% 0.16 280)"],
  note: "A screen reader doesn’t see the dot, so the words say who is here too.",
  body: (rows) => `<h3 class="widget-title">Team</h3>
<ul class="widget-rows">
  ${rows}
</ul>`,
});
