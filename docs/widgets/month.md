# Month

This month, with a dot under the days that have something. Read [Widgets](README.md) first for how to load it.

```html
<article class="card widget widget-l widget-month" data-surface="bar" data-marks="2026-12-24 2026-12-28">
  <div class="widget-body">
    <h3 class="widget-title"></h3>
    <p class="widget-value"></p>
    <p class="widget-note"></p>
    <div class="widget-detail calendar"><input type="date" aria-label="Day" /></div>
  </div>
</article>
```

```js
import { autoInit } from "@abgin/abgin";
import { start } from "@abgin/abgin/widgets";
import { month } from "@abgin/abgin/widgets/month";

autoInit(); // draws the calendar
start(month); // puts the dots and writes today's date
```

The month is Abgin's [calendar](../components/calendar.md), so its languages, its own calendars such as the Persian one,
and its options work here too.

Small is the month alone, and medium has today's date in big type beside it. There the month is a picture: its days are
too small to press. In small the days with something are underlined, where a dot has no room. In large, people can
choose a day and go to other months. Listen for `change` on the input to show the events of that day.

| Attribute | What it does |
|---|---|
| `data-marks` | The days with a dot, as `yyyy-mm-dd`, with a space between them |

Leave the title, the value or the note empty, and the script writes the month, the day and the day of the week. Words of
your own stay, such as "Two events" in the note. The dots are for the eye, so say in the note what is on.

| Variable | What it changes |
|---|---|
| `--ab-month-mark` | The color of the dots |
