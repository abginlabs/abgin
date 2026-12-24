# @abgin/widgets

Phone-style widgets for admin panels and web apps, built on [Abgin](https://github.com/abginlabs/abgin). They take the
style and the theme of your page, and one color makes them colorful.

The package is new and has one widget, an analog clock. Names may still change.

```sh
npm install @abgin/css @abgin/core @abgin/widgets
```

```css
@import "@abgin/css";
@import "@abgin/widgets/base.css";
@import "@abgin/widgets/analog-clock.css";
```

```html
<article class="card widget widget-s widget-analog-clock" data-surface="bar" data-time-zone="Asia/Tehran">
  <div class="widget-body">
    <h3 class="widget-title">Tehran</h3>
    <div class="widget-dial" role="img" aria-label="Clock">
      <i class="widget-hand widget-hand-hour"></i>
      <i class="widget-hand widget-hand-minute"></i>
      <i class="widget-hand widget-hand-second"></i>
    </div>
  </div>
</article>
```

```js
import { start } from "@abgin/widgets";
import { analogClock } from "@abgin/widgets/analog-clock";

start(analogClock);
```

`base.css` and `start` are the parent of every widget. Each widget adds one small file of its own, so your bundle holds
only the widgets you name.

- [Widgets](https://github.com/abginlabs/abgin/blob/main/docs/widgets/README.md): sizes, colors, materials, states, and
  how to make your own.
- [Analog clock](https://github.com/abginlabs/abgin/blob/main/docs/widgets/analog-clock.md): zones, dials and parts.
