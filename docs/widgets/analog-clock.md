# Analog clock

A clock with hands, for the time here or in another city. Read [Widgets](README.md) first for how to load it.

```html
<article class="card widget widget-s widget-analog-clock" data-surface="bar" data-time-zone="Asia/Tehran">
  <div class="widget-body">
    <h3 class="widget-title">Tehran</h3>
    <div class="widget-dial" role="img" aria-label="Clock">
      <i class="widget-hand widget-hand-hour"></i>
      <i class="widget-hand widget-hand-minute"></i>
      <i class="widget-hand widget-hand-second"></i>
    </div>
    <p class="widget-value widget-from-m"></p>
    <p class="widget-note widget-from-m"></p>
  </div>
</article>
```

```js
import { start } from "@abgin/abgin/widgets";
import { analogClock } from "@abgin/abgin/widgets/analog-clock";

start(analogClock);
```

Small, it is only the dial, and the title is there for a screen reader. Medium and large, it also writes the time and
the day in words.

## Options

| Attribute | What it does |
|---|---|
| `data-time-zone` | The zone to show, by its IANA name, such as `Europe/Berlin`. Without it, the reader's own time |
| `data-face` | `dots`, `numbers`, `roman` or `none`. Without it, twelve bars |

- Leave out the second hand, and the clock moves once a minute.
- The time and the day follow the language of the page. The digits are 0 to 9; the font of the page draws them.
- From 18:00 to 6:00 there, the widget has `data-night`, for CSS of your own.

```css
.widget-analog-clock[data-night] {
  --ab-widget-color: oklch(30% 0.08 270);
}
```

## Parts

| Class | Meaning |
|---|---|
| `widget-dial` | The dial. The script keeps its label at the time, for a screen reader |
| `widget-dial-solid` | On the dial: a full dial in the color of the words |
| `widget-hand` | A hand, with `widget-hand-hour`, `widget-hand-minute` or `widget-hand-second` |
| `widget-value` | The time in words. The script fills it |
| `widget-note` | The day. The script fills it |

## Variables

| Variable | What it changes |
|---|---|
| `--ab-clock-face` | The dial |
| `--ab-clock-mark` | The marks and the numbers |
| `--ab-clock-hand` | The hour and the minute hand |
| `--ab-clock-second` | The second hand and the cap in the middle |
| `--ab-clock-width` | How thick the hands are: `1` is normal, `1.5` is bold |
| `--ab-clock-time` | The time the hands show, in seconds of the day. The script sets it. Without the script, set it yourself, or the hands rest at ten past ten |

## Another time

`now` gets the time it is and returns the time to show, such as the time of your server:

```js
start({ ...analogClock, now: (date) => new Date(date.getTime() + serverOffset) });
```

## Motion

The hands move with the style's snappy spring. With reduced motion they go to their place at once. A clock that was out
of sight is right again as soon as it is seen.
