# Sun and moon

The sun on its way from sunrise to sunset, and the moon through the night. The sky changes with them. Read
[Widgets](README.md) first for how to load it.

```html
<article class="card widget widget-m widget-sun-moon" data-surface="bar" data-rise="07:11" data-set="16:58" data-time-zone="Asia/Tehran">
  <div class="widget-body">
    <h3 class="widget-title">Tehran</h3>
    <p class="widget-value"></p>
    <p class="widget-note" data-for="day">Sunset</p>
    <p class="widget-note" data-for="night">Sunrise</p>
    <div class="widget-way" aria-hidden="true"><i></i></div>
    <ul class="widget-rows widget-from-l">
      <li><span>Sunrise</span><b>07:11</b></li>
      <li><span>Daylight</span><b>9 h 47 min</b></li>
    </ul>
  </div>
</article>
```

```js
import { start } from "@abgin/abgin/widgets";
import { sunMoon } from "@abgin/abgin/widgets/sun-moon";

start(sunMoon);
```

| Attribute | What it does |
|---|---|
| `data-rise`, `data-set` | When the sun rises and sets there today, as hours and minutes of 24. Your weather data has them |
| `data-time-zone` | The zone of the place, by its IANA name. Without it, the reader's own |

The script writes what comes next in the value: the sunset by day, the sunrise by night. Of the two notes, the right one
shows by itself.

Without the script, set the place of the sun yourself, and `data-night` on the widget for the moon and a dark sky.

| Variable | What it changes |
|---|---|
| `--ab-sun-at` | How far it is on its way, from `0` to `1` |
| `--ab-sun-day` | The sky by day, a color or a gradient. Keep it light |
| `--ab-sun-night` | The sky by night. Keep it dark |
