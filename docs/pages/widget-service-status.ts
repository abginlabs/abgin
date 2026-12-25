import { widgetPage } from "./kit/widget.ts";

/** The last two weeks, a line for each day. `bad` says which ones were slow or down. */
const days = (bad: Readonly<Record<number, "slow" | "down">> = {}) =>
  Array.from({ length: 14 }, (_, day) => `<i${bad[day] ? ` data-level="${bad[day]}"` : ""}></i>`).join("");
const service = (name: string, status: string, word: string, bad?: Parameters<typeof days>[0]) => `<li>
  <span class="status status-${status}" aria-hidden="true"></span>
  <b>${name}</b>
  <span class="widget-days" aria-hidden="true">${days(bad)}</span>
  <span>${word}</span>
</li>`;

export const page = widgetPage({
  since: "0.5.0",
  title: "Service status widget",
  name: "service-status",
  lead: "Do things work? One line answers it, and there is a row for each service.",
  also: "uptime health servers monitoring",
  sheets: ["status"],
  few: 2,
  rows: [
    service("Payments", "away", "Slow", { 6: "slow", 13: "slow" }),
    service("Website", "online", "Works"),
    service("API", "online", "Works", { 9: "down" }),
    service("Search", "online", "Works"),
    service("Email", "online", "Works", { 3: "slow" }),
  ],
  colors: ["oklch(50% 0.14 160)", "oklch(48% 0.14 265)", "oklch(52% 0.16 300)"],
  more: [
    {
      title: "The words of the dots",
      text: "The shape of a dot says the state too. Put what doesn’t work first, so every size shows it.",
      settings: [
        ["status-online", "Works"],
        ["status-away", "Slow"],
        ["status-busy", "Down"],
        ["status-offline", "Turned off"],
      ],
    },
    {
      title: "The last days",
      text: "The large size has a strip with one line for each day.",
      settings: [["data-level", "On a day that wasn’t good: slow or down"]],
    },
  ],
  body: (rows) => `<h3 class="widget-title">Services</h3>
<p class="widget-value">One is slow</p>
<p class="widget-note">A minute ago</p>
<ul class="widget-detail widget-rows">
  ${rows}
</ul>`,
});
