import { widgetPage } from "./kit/widget.ts";

const event = (name: string, time: string, about = "") => `<li${about}><b>${name}</b><time>${time}</time></li>`;
const inColor = (name: string) => ` style="--ab-agenda-color: var(--ab-color-${name})"`;

export const page = widgetPage({
  since: "0.5.0",
  title: "Agenda widget",
  name: "agenda",
  lead: "Today, and what comes next.",
  also: "calendar events day meetings schedule",
  rows: [
    event("Design review", "10:00 to 11:00", ' aria-current="time"'),
    event("Lunch with Sara", "12:30 to 13:30", inColor("success")),
    event("Release 0.5", "15:00 to 15:30", inColor("warning")),
    event("Call with Berlin", "16:00 to 16:45"),
    event("Gym", "18:30 to 19:30", inColor("success")),
    event("Dinner", "20:00 to 21:30", inColor("success")),
  ],
  colors: ["oklch(60% 0.2 25)", "oklch(55% 0.17 280)", "oklch(60% 0.13 190)"],
  more: [
    {
      title: "The events",
      points: [
        'aria-current="time" marks the one that is on now.',
        "Leave out those that are over, so the first is always the next one.",
      ],
      settings: [["--ab-agenda-color", "On an event: the color of its line, such as the calendar it is from"]],
    },
  ],
  body: (rows) => `<h3 class="widget-title">Thursday</h3>
<p class="widget-value">24</p>
<p class="widget-note widget-from-m">6 events</p>
<ol class="widget-detail widget-rows">
  ${rows}
</ol>`,
});
