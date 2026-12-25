import { widgetPage } from "./kit/widget.ts";

export const page = widgetPage({
  since: "0.5.0",
  title: "Photo widget",
  name: "photo",
  lead: "One picture from edge to edge, with a few words on it.",
  also: "image picture gallery memory",
  behind: `<img class="widget-art" src="/lake.jpg" alt="A snowy mountain behind a lake at night" />`,
  note: "The words are white on a dark shade, so they read on any picture.",
  more: [
    {
      title: "All of it a link",
      text: "Put the link around the title. The whole widget opens it.",
      code: `<h3 class="widget-title"><a href="/photos/lake">A night at the lake</a></h3>`,
    },
    {
      title: "Customize",
      settings: [
        ["--ab-photo-position", "The part of the picture that always shows, such as 50% 20% for a face near the top"],
        ["--ab-photo-shade", "The color of the shade. Keep it dark"],
      ],
    },
  ],
  body: () => `<h3 class="widget-title">A night at the lake</h3>
<p class="widget-note">Two years ago today</p>`,
});
