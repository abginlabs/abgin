# Digital clock

The time in big type, here or in another city. Read [Widgets](README.md) first for how to load it.

```html
<article class="card widget widget-s widget-digital-clock" data-surface="bar" data-time-zone="Asia/Tehran">
  <div class="widget-body">
    <h3 class="widget-title">Tehran</h3>
    <time class="widget-value"></time>
    <p class="widget-note"></p>
  </div>
</article>
```

```js
import { start } from "@abgin/abgin/widgets";
import { digitalClock } from "@abgin/abgin/widgets/digital-clock";

start(digitalClock);
```

Small and large put the hours over the minutes, and medium writes them in one line.

- `data-time-zone` is a zone by its IANA name, such as `Europe/Berlin`. Without it, the clock shows the reader's own
  time.
- The numbers, the date and 12 or 24 hours follow the language of the page. To choose the hours yourself, add it to the
  language: `lang="en-u-hc-h23"` counts to 23.
- From 18:00 to 6:00 there, the widget has `data-night`, for CSS of your own.

| Variable | What it changes |
|---|---|
| `--ab-clock-minute` | The color of the minutes |

To show your server's time, start a copy: `start({ ...digitalClock, now: () => serverTime() })`.
