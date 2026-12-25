import { widgetPage } from "./kit/widget.ts";

export const page = widgetPage({
  since: "0.5.0",
  title: "Story widget",
  name: "story",
  lead: "A piece of news or a post, with its picture and its headline.",
  also: "news article blog post",
  colors: ["oklch(48% 0.09 200)", "oklch(50% 0.15 255)", "oklch(55% 0.15 30)"],
  body: () => `<img class="widget-picture" src="/waves.jpg" alt="" />
<h3 class="widget-title"><a href="/blog/waves">Three beaches for a windy weekend</a></h3>
<p class="widget-text widget-from-l">Where the waves are high, the parking is easy, and the tea is hot.</p>
<p class="widget-note">Travel blog, 4 minutes</p>`,
});
