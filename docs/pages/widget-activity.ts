import { widgetPage } from "./kit/widget.ts";

const done = (color: string, icon: string, name: string, time: string) => `<li${color && ` class="timeline-${color}"`}>
  <span class="timeline-icon" aria-hidden="true">{{${icon}}}</span>
  <strong>${name}</strong>
  <time>${time}</time>
</li>`;

export const page = widgetPage({
  since: "0.5.0",
  title: "Activity widget",
  name: "activity",
  lead: "Who did what, the newest first.",
  also: "feed log history events timeline",
  sheets: ["timeline"],
  few: 2,
  rows: [
    done("success", "check", "Mina approved the budget", "4 minutes ago"),
    done("primary", "user", "Jonas joined the team", "20 minutes ago"),
    done("error", "close", "Payment 2841 failed", "An hour ago"),
    done("", "edit", "Sara renamed Spring sale", "Two hours ago"),
    done("success", "card", "Omar paid invoice 118", "Yesterday, 16:20"),
    done("", "edit", "Lena changed the logo", "Yesterday, 11:05"),
  ],
  colors: ["oklch(50% 0.13 240)", "oklch(55% 0.18 320)", "oklch(54% 0.14 165)"],
  body: (rows) => `<h3 class="widget-title">Activity</h3>
<ol class="timeline widget-rows">
  ${rows}
</ol>`,
});
