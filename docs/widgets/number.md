# Number

One value and how it changed. Read [Widgets](README.md) first for how to load it. It needs no script.

```html
<article class="card widget widget-m widget-number" data-surface="bar">
  <div class="widget-body">
    <h3 class="widget-title">Sales today</h3>
    <p class="widget-value">$12,480</p>
    <p class="widget-note"><span class="badge badge-sm badge-soft badge-success">+12%</span> in a day</p>
    <ul class="widget-detail widget-rows">
      <li><span>Website</span><meter class="meter meter-sm" value="0.62" aria-label="Website"></meter><b>$7,740</b></li>
      <li><span>App</span><meter class="meter meter-sm" value="0.27" aria-label="App"></meter><b>$3,370</b></li>
    </ul>
  </div>
</article>
```

| Size | What it shows |
|---|---|
| Small | The value and the change |
| Medium | Where it comes from, beside it |
| Large | The same below it, with a bar for each |

The rows are yours to leave out. Without them, medium and large show the value alone.

Write the sign of the change, `+12%` or `-3%`. The color alone doesn't say it.

## Designs

The same widget, drawn in other ways. Each design has a class and a small stylesheet of its own, in place of
`widget-number` and `number.css`. Its name leads to its HTML.

| Design | Class | What it shows | Needs from Abgin |
|---|---|---|---|
| [Big](../../packages/widgets/about/number-big.ts) | `widget-number-big` | The number fills the widget, for a screen on the wall or the one value that counts. Large adds what it is made of | `badge.css` |
| [Counter](../../packages/widgets/about/number-counter.ts) | `widget-number-counter` | A number on flaps, like the board of a station, for one that runs all day. Large adds more numbers | `badge.css` |
| [Now and before](../../packages/widgets/about/number-before.ts) | `widget-number-before` | A value beside the one it is measured against, each on a bar. Large has room for a third | |
| [Three](../../packages/widgets/about/number-trio.ts) | `widget-number-trio` | Three values that belong together, each under its sign. Small keeps the first one | |
| [Four](../../packages/widgets/about/number-four.ts) | `widget-number-four` | Four values with a hairline between them, and how each changed. Small leaves the changes out | |

| Design | Variable | Where | What it changes |
|---|---|---|---|
| Big, Counter | `--ab-number-letters` | The widget | How many letters the number has, so it fits: `7` for $12,480. Without it, 7 on Big and 6 on Counter |
| Counter | `--ab-number-flap`, `--ab-number-ink` | The widget | The color of the flaps, and of the digits on them |
| Now and before | `--ab-number-share` | A row | How long its bar is, from `0` to `1` |
| Now and before | `--ab-number-color`, `--ab-number-ink` | The widget | The first bar, and the word on it |
| Three | `--ab-number-color` | A row | The color of its sign |

Write the number of a Counter as one word, without a comma. On Four, a change gets `widget-up` or `widget-down` for its
color and its arrow, and says it with its sign too: `+12%`.
