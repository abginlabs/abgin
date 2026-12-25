# @abgin/widgets

Phone-style widgets for admin panels and web apps, built on [Abgin](https://github.com/abginlabs/abgin). They take the
style and the theme of your page, and one color makes them colorful.

There are fifteen so far: number, goal, list, agenda, service status, weather, an analog clock, and eight with a
picture: trend, bars, breakdown, heat map, funnel, ranking, gauge and rings. The package is new, and names may still
change.

```sh
npm install @abgin/css @abgin/core @abgin/widgets
```

```css
@import "@abgin/css";
@import "@abgin/widgets/base.css";
@import "@abgin/widgets/number.css";
```

```html
<article class="card widget widget-s widget-number" data-surface="bar">
  <div class="widget-body">
    <h3 class="widget-title">Sales today</h3>
    <p class="widget-value">$12,480</p>
    <p class="widget-note"><span class="badge badge-sm badge-soft badge-success">+12%</span> in a day</p>
  </div>
</article>
```

Most widgets need no script. One that lives, such as the clock, has one:

```js
import { start } from "@abgin/widgets";
import { analogClock } from "@abgin/widgets/analog-clock";

start(analogClock);
```

`base.css` and `start` are the parent of every widget. Each widget adds one small file of its own, so your bundle holds
only the widgets you name.

Read [Widgets](https://github.com/abginlabs/abgin/blob/main/docs/widgets/README.md) for every widget, the sizes, colors,
materials and states, and how to make your own.
