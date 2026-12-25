import { widgetPage } from "./kit/widget.ts";

const units = ["days", "hours", "minutes", "seconds"]
  .map(
    (name) =>
      `<span class="countdown-unit" data-unit="${name}"><span class="countdown-value"></span><span class="countdown-label">${name}</span></span>`,
  )
  .join("\n  ");

export const page = widgetPage({
  since: "0.5.0",
  title: "Countdown widget",
  name: "countdown",
  lead: "The time left until something starts.",
  also: "timer launch sale event days",
  sheets: ["countdown"],
  colors: ["oklch(55% 0.2 20)", "oklch(50% 0.17 270)", "oklch(55% 0.16 165)"],
  note: "autoInit() starts it, like every countdown. Say in the note when it is, for people who come back later.",
  more: [
    {
      title: "More about it",
      text: "The numbers are a Countdown, with all its options.",
    },
  ],
  body: () => `<h3 class="widget-title">New year sale</h3>
<div class="countdown" role="timer" aria-label="Time left until the sale" data-countdown-to="2027-01-01T00:00:00Z">
  ${units}
</div>
<p class="widget-note">Starts on 1 January</p>`,
});
