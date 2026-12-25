import { widgetPage } from "./kit/widget.ts";

export const page = widgetPage({
  since: "0.5.0",
  title: "Player widget",
  name: "player",
  lead: "What is playing now, and the buttons for it.",
  also: "music song media audio podcast",
  attributes: "data-playing",
  colors: ["oklch(55% 0.17 35)", "oklch(45% 0.14 320)", "oklch(58% 0.18 15)"],
  note: "The sound is your app’s. When it stops, take data-playing away and turn the button into “Play”.",
  more: [
    {
      title: "Playing",
      settings: [
        ["data-playing", "It is playing, so the cover has its full size. Without it, the cover steps back a little"],
      ],
    },
  ],
  body: () => `<img class="widget-cover" src="/tulips.jpg" alt="" />
<h3 class="widget-title">Golden Hour</h3>
<p class="widget-note">Nora Field</p>
<div class="widget-time widget-from-m">
  <progress class="progress" value="0.4" aria-label="Played"></progress>
  <time>1:24</time>
  <time>3:36</time>
</div>
<p class="widget-actions">
  <button class="btn btn-ghost btn-circle btn-sm" aria-label="Back">{{previous}}</button>
  <button class="btn btn-primary btn-circle btn-sm" aria-label="Pause">{{pause}}</button>
  <button class="btn btn-ghost btn-circle btn-sm" aria-label="Next">{{next}}</button>
</p>`,
});
