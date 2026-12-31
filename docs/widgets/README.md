# Widgets

A widget is a small tile that shows one thing at a glance: the time, a number, a list of three. Phones have them on the
home screen. `@abgin/widgets` brings them to admin panels and web apps.

> The package is new, and names may still change.

There are 33 widgets. Eleven of them come in more than one design, 71 in all: a number can also be a counter on flaps, a
trend can be candles, and a breakdown can be a donut. The page of each widget shows its designs.

| Widget | What it shows | Needs from Abgin |
|---|---|---|
| [Number](number.md) | One value, how it changed, and where it comes from | `badge.css`, `meter.css` |
| [Goal](goal.md) | How far a value is to its target, on a ring | `meter.css` |
| [List](list.md) | The newest or the best of something, such as orders | `list.css`, `avatar.css` |
| [Agenda](agenda.md) | Today, and what comes next | |
| [Service status](service-status.md) | Do things work, and one row for each | `status.css` |
| [Weather](weather.md) | Now, the next hours and the next days | |
| [Trend](trend.md) | One value and the way it took | `chart.css` and its script, `badge.css` |
| [Bars](bars.md) | One number and the days that made it | `chart.css` and its script, `badge.css` |
| [Breakdown](breakdown.md) | The parts of a whole | `chart.css` and its script |
| [Heat map](heat-map.md) | When something happens most, by day and hour | `chart.css` and its script |
| [Funnel](funnel.md) | How many go on from step to step | |
| [Ranking](ranking.md) | The first ones of something, each on a bar | |
| [Gauge](gauge.md) | Where a value stands between two ends | `meter.css` |
| [Rings](rings.md) | Up to three goals in one picture | `meter.css` |
| [Checklist](checklist.md) | What is left to do, with a box to tick | `checkbox.css` |
| [Activity](activity.md) | Who did what, the newest first | `timeline.css` |
| [Inbox](inbox.md) | Messages or approvals that wait for an answer | `list.css`, `avatar.css` |
| [Alert](alert.md) | The one thing that needs people now, with its button | `button.css` |
| [Tracker](tracker.md) | Where an order or a deploy is on its way | `steps.css` |
| [Levels](levels.md) | How full several things are, such as batteries | `meter.css` |
| [Month](month.md) | The month, with a dot under busy days. It has a script | `calendar.css` and its script |
| [Analog clock](analog-clock.md) | The time here or in another city, with hands. It has a script | |
| [Digital clock](digital-clock.md) | The time in big type. It has a script | |
| [World clocks](world-clocks.md) | The time in several cities, and whether it is night there. It has a script | |
| [Countdown](countdown.md) | The time left until something | `countdown.css` and its script |
| [Player](player.md) | What is playing now, and the buttons | `button.css`, `progress.css` |
| [Photo](photo.md) | One picture from edge to edge | |
| [Story](story.md) | A piece of news with its picture | |
| [Memo](memo.md) | A few words to yourself, on ruled paper | |
| [Sun and moon](sun-moon.md) | The sun on its way through the day. It has a script | |
| [Quick actions](quick-actions.md) | The things people do most, one press away | `tile.css` |
| [Switches](switches.md) | Things to turn on and off | `toggle.css` |
| [People](people.md) | A team, and who is here now | `avatar.css`, `indicator.css` |

`@abgin/css` brings the badge, button, checkbox, progress and toggle. Load the others beside it, such as
`@import "@abgin/abgin/css/components/meter.css";`.

The charts, the calendar and the countdown inside a widget are Abgin's own, and scripts from `@abgin/ui` draw them. If your
app calls `start()`, they run already.

A widget is design only. It shows what your page puts in it, and it doesn't fetch data. For a grid, use the one you
have, such as Tailwind's.

```html
<article class="card widget widget-s widget-analog-clock" data-surface="bar" data-time-zone="Asia/Tehran">…</article>
```

- `card` makes it an Abgin card, so it takes the style and the theme of the page.
- `widget` is the parent: the frame, the sizes, the colors and the states that all widgets share.
- `widget-analog-clock` is the widget itself.
- `data-surface="bar"` makes the frame real glass in the Glass style. The other styles ignore it.

## Make one without writing code

The [widget generator](../../apps/playground/widget-generator.html) in the playground (`pnpm run dev`) shows every
widget as it is, and lets you change all of it: the words and the numbers, the size, the color, a gradient or a picture
of your own, the material, the corners and the letters. Take another **design** of a widget, and your words, numbers and
colors go along. **Surprise me** gives a new look at every press. Then **Copy the HTML**. Only what you changed is in
it, and beside it stand the stylesheets and the script it needs. Paste the HTML of a widget you have, and you can go on
from there.

## Load only what you use

```sh
npm install @abgin/abgin
```

Load the parent once in your app. Then add one line for each widget you use, and one for each style you use with
colored widgets:

```css
@import "@abgin/abgin/css";
@import "@abgin/abgin/widgets/base.css";
@import "@abgin/abgin/widgets/analog-clock.css";

/* Only if you use the Jelly style with colored widgets. */
@import "@abgin/abgin/styles/jelly.css";
@import "@abgin/abgin/widgets/materials/jelly.css";
```

A widget that lives, such as a clock, has a script too. Give the ones you use to `start`, once, in the browser:

```js
import { start } from "@abgin/abgin/widgets";
import { analogClock } from "@abgin/abgin/widgets/analog-clock";

start(analogClock);
```

It runs on the widgets that are on the page now and on the ones that come later, and it cleans up after the ones that
leave. A widget that only shows something needs no script of its own.

Your bundle holds the parent and the widgets you name. It stays the same however many widgets the package has.

If you load Abgin's CSS by component, a widget needs `card.css`, and `skeleton.css` for the pulse while it loads.

## Sizes

| Class | Shape |
|---|---|
| `widget-s` | A small square |
| `widget-m` | A wide tile, about two small ones |
| `widget-l` | A big square |
| none | It fills the place you give it |

A widget measures its own room, so it is right in any grid. From 17rem wide it shows the parts with `widget-from-m`.
From 17rem wide and high it also shows the ones with `widget-from-l`.

Two more parts know the size by themselves:

| Class | What it does |
|---|---|
| `widget-detail` | More about the value. Small hides it, medium puts it beside the value, large below it |
| `widget-rows` | On a list: it shows as many whole rows as fit, and never a cut one. Put the most important first |

So you can send the same six rows to every size. A row that didn't fit is still there for a screen reader, and if it
has a link, it comes into view when the keyboard reaches it.

Two more shapes are for places too small for a widget, and several widgets can share one place:

- [Tiny widgets](tiny.md): a circle or a strip with one fact, for a bar or the head of a page.
- [Stacks](stack.md): people swipe from one widget to the next.

## A whole widget as a link

Put a link in the title, and the whole widget opens the page behind it:

```html
<h3 class="widget-title"><a href="/sales">Sales today</a></h3>
```

It works in every widget and needs no script. A screen reader hears one short link, "Sales today", and not all the
words in the widget. Buttons, boxes and other links in the widget keep their own press.

A widget that is only there to be pressed, such as [quick actions](quick-actions.md), needs no link in its title.

## Colors

Without any setting, a widget looks like the page. Two things make it colorful:

```html
<article class="card widget widget-s widget-analog-clock" data-theme="tint" style="--ab-widget-color: oklch(60% 0.2 20)">
```

`data-theme="tint"` makes a small theme from that one color, for the words and lines and for every Abgin component
inside. Any color works: if the words wouldn't read on it, the widget makes it a little deeper or lighter.

| Set | What it does |
|---|---|
| `--ab-widget-color` | The one color |
| `widget-sweep` | A gradient of it, from corner to corner |
| `widget-glow` | Soft light of three colors that belong to it |
| `--ab-widget-turn` | How far the gradient's colors are from the first, in degrees of hue: `50`, or `-70` |
| `--ab-widget-bg` | A gradient or a picture of your own. Set `--ab-widget-color` to the tone behind the words |
| `--ab-widget-plate` | On a colored widget, the color behind a badge or initials |

On a colored widget, badges and status dots take the widget's color too, as on a phone. So say what they mean in words
or with a shape: "+12%", "Slow".

For a drawing of your own, put it first in the widget with the class `widget-art`, and color it with
`--ab-widget-tone`, `--ab-widget-tone-2`, `--ab-widget-tone-3` and `--ab-widget-line`. For quiet words of your own, use
`--ab-widget-quiet`: it reads on every color.

On a picture of your own, check that the words read. The widget can't see the picture.

### Materials

In a style, a colored widget is made of that style's material: jelly, clay, colored glass, enamel in a metal rim. Each is
a file in `materials/`, named after its style. To change one, or to give Standard one, set its parts yourself:
`--ab-widget-gloss` (light and shade over the color), `--ab-widget-rim` (the edge), `--ab-widget-depth` (the shadow)
and `--ab-widget-well` (a sunken place inside, such as a dial).

## States

| `data-state` | What shows |
|---|---|
| none | The content |
| `loading` | The title and the shape of the content. Add `aria-busy="true"` |
| `empty` | The title and the `widget-message` with `data-for="empty"` |
| `error` | The title and the `widget-message` with `data-for="error"` |
| `old` | The content, and `widget-stamp` in place of the note, for "Updated 2 hours ago" |

## Change a widget

- **Its look:** set its variables, or write CSS for its parts. Your CSS wins over the package without `!important`.
- **A part of its script:** copy it with the part you change. If two widgets fit an element, the last one you give to
  `start` runs.

  ```js
  start(analogClock, { ...analogClock, match: "#server-time", now: () => new Date(Date.now() + serverOffset) });
  ```

## Make your own

A widget is a class, a small stylesheet, and a script if it lives. The parent brings the frame, the sizes, the
colors, the materials and the states.

```css
.widget-seconds .widget-value {
  font-size: 40cqmin;
}
```

```js
const seconds = {
  name: "seconds", // runs on .widget-seconds
  setup(element, { every }) {
    every("second", (date) => {
      element.querySelector(".widget-value").textContent = date.getSeconds();
    });
  },
};
start(analogClock, seconds);
```

`setup` gets the element and three tools:

| Tool | What it does |
|---|---|
| `every(beat, run)` | Runs at every new `"second"` or `"minute"`. All widgets share one timer, and it rests while the widget is out of sight or the page is hidden |
| `scope` | From [`@abgin/abgin/core/lifecycle`](../../packages/core): what you `listen()` to, `track()` or give to `onDispose()` is cleaned up when the widget leaves |
| `lang` | The language around the widget, for numbers and dates |

List the attributes your widget reads in `options`, such as `["data-time-zone"]`: when one changes, the widget begins
again.

### Adding one to the package

1. Put `NAME.css` in `packages/widgets/src`, and `NAME.ts` if it lives, with its export in `package.json`.
2. Describe it in `packages/widgets/about/NAME.ts`: its title and group, a sample of its HTML, and the settings that only
   this widget has ([how to write one](../../packages/widgets/about/README.md)).
3. Write its page in this folder, and [the one for the website](../pages/README.md#write-a-page),
   `docs/pages/widget-NAME.ts`.

That is all. The widgets page and the widget generator of the playground show it after the next build, and the browser
tests look at it in every style, size and direction.

**Another design of a widget** is named after it: `gauge-needle.css` for `widget-gauge-needle`, and `gauge-needle.ts` in
`about` with `design: { of: "gauge", name: "Needle" }`. It is a widget of its own and stands in for the first design, so
nobody loads both. The generator shows it as a choice of the gauge, and the website on the gauge's page. Name it in
`docs/widgets/gauge.md`, with the settings that only it has.

Each widget may add at most 1,200 bytes to the parent, compressed. `pnpm run size` lists what each one adds.

The build refuses a stylesheet that imports another one, names another widget, or has a rule that doesn't start at
`.widget-NAME`, and a parent that names a widget. That is what keeps an app's bundle as small with 200 widgets as with
one. It also stops at a setting that the widget reads and its description does not offer, so there is nothing people
can't change in the generator.
