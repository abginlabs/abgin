import { widgetPage } from "./kit/widget.ts";

const levels = [
  ["info", "bell", "A new version is ready", "Update"],
  ["success", "check", "The backup is done", "Open"],
  ["warning", "alert", "Storage is almost full", "Make room"],
  ["error", "close", "Payments are down", "See why"],
] as const;

export const page = widgetPage({
  since: "0.5.0",
  title: "Alert widget",
  name: "alert",
  lead: "The one thing that needs people now, and what they can do about it.",
  also: "warning error notice problem",
  attributes: 'data-level="warning"',
  rows: ["<li><span>Used</span><b>460 of 500 GB</b></li>", "<li><span>Biggest</span><b>Videos, 210 GB</b></li>"],
  samples: [
    {
      title: "Levels",
      note: "The color repeats what the words say, so write a title that is clear without it.",
      code: levels
        .map(
          ([level]) =>
            `<article class="card widget widget-s widget-alert" data-surface="bar" [[data-level="${level}"]]>…</article>`,
        )
        .join("\n"),
      live: levels
        .map(
          ([
            level,
            icon,
            title,
            action,
          ]) => `<article class="card widget widget-s widget-alert" data-surface="bar" data-level="${level}">
  <div class="widget-body">
    <span class="widget-sign">{{${icon}}}</span>
    <h3 class="widget-title">${title}</h3>
    <p class="widget-actions"><button class="btn btn-primary btn-sm">${action}</button></p>
  </div>
</article>`,
        )
        .join("\n"),
    },
  ],
  more: [
    {
      title: "Accessibility",
      text: 'If it comes while people are on the page, add role="status" to the widget, or role="alert" if it can’t wait. A screen reader then says it.',
    },
  ],
  body: (rows) => `<span class="widget-sign">{{alert}}</span>
<h3 class="widget-title">Storage is almost full</h3>
<p class="widget-note widget-from-m">New files stop uploading in about two days.</p>
<ul class="widget-rows widget-from-l">
  ${rows}
</ul>
<p class="widget-actions">
  <button class="btn btn-primary btn-sm">Make room</button>
  <button class="btn btn-ghost btn-sm">Later</button>
</p>`,
});
