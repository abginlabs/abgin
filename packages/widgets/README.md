# @abgin/widgets

Phone-style widgets for admin panels and web apps, built on [Abgin](https://abgin.dev/). They take the
style and the theme of your page, and one color makes them colorful.

There are 33 so far, for numbers and charts, for work, for time, and for pictures, people and buttons. Eleven of them come
in more than one design, 71 in all. The package is new, and names may still change.

```sh
npm install @abgin/css @abgin/core @abgin/widgets
```

This package is also part of [`@abgin/abgin`](https://www.npmjs.com/package/@abgin/abgin), which has
all of Abgin in one install. There it is `@abgin/abgin/widgets`.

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

A link in the title opens the whole widget. `stack.css` puts several widgets in the place of one, to swipe through, and
`tiny.css` has a circle and a strip for one fact in a bar.

A tool that shows or edits widgets, as Abgin's own widget generator does, can read what each one is from
`@abgin/widgets/about`: its name, a sample of its HTML, what it needs, and every setting. `@abgin/widgets/about/all.css`
has the stylesheets of all of them. An app needs neither.

Read [Widgets](https://abgin.dev/docs/widgets/) for every widget, the sizes, colors,
materials and states, and how to make your own.
