# World clocks

The time in several cities, each on a piece of its own sky: light by day, dark by night. Read [Widgets](README.md) first
for how to load it.

```html
<article class="card widget widget-m widget-world-clocks" data-surface="bar">
  <div class="widget-body">
    <h3 class="widget-title">World clocks</h3>
    <ul class="widget-rows">
      <li data-time-zone="Europe/Berlin"><b>Berlin</b><span></span><time></time></li>
      <li data-time-zone="Asia/Tokyo"><b>Tokyo</b><span></span><time></time></li>
      <li data-time-zone="America/New_York"><b>New York</b><span></span><time></time></li>
    </ul>
  </div>
</article>
```

```js
import { start } from "@abgin/abgin/widgets";
import { worldClocks } from "@abgin/abgin/widgets/world-clocks";

start(worldClocks);
```

The script writes the time in `<time>`, and in the `<span>` how far the city is from the reader's own time: "+5:30", or
"+13, tomorrow" if it is another day there. It puts `data-night` on a city from 18:00 to 6:00.

Every size shows as many whole cities as fit, so put the most important first. Small has the names and the times
alone.

| Variable | Where | What it changes |
|---|---|---|
| `--ab-world-day` | The widget or a city | The sky by day, a color or a gradient. Keep it light: the words on it are dark |
| `--ab-world-night` | The widget or a city | The sky by night. Keep it dark: the words on it are light |
