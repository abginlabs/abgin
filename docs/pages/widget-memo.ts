import { widgetPage } from "./kit/widget.ts";

export const page = widgetPage({
  since: "0.5.0",
  title: "Memo widget",
  name: "memo",
  lead: "A few words to yourself, on ruled paper.",
  also: "note notes text reminder",
  note: "It shows as many whole lines as fit, so put the most important first.",
  more: [
    {
      title: "Customize",
      settings: [
        ["--ab-memo-color", "The strip with the title"],
        ["--ab-memo-ink", "The title on it"],
      ],
    },
  ],
  body: () => `<h3 class="widget-title">For the meeting</h3>
<p class="widget-text">Ask Mina about the new price list. Show the two drafts, the blue one first. Omar needs an answer on the chairs before noon. Book the big room for Tuesday.</p>
<p class="widget-note">Changed two hours ago</p>`,
});
