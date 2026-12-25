# Rings

Up to three goals in one picture, one ring in another. Read [Widgets](README.md) first for how to load it. It needs no script.

```html
<article class="card widget widget-m widget-rings" data-surface="bar">
  <div class="widget-body">
    <h3 class="widget-title">Today's goals</h3>
    <div class="widget-ring">
      <meter
        class="meter meter-circle"
        value="0.82"
        style="--ab-meter-value: 0.82; --ab-rings-color: var(--ab-color-error)"
        aria-label="Sales"
      ></meter>
      <meter
        class="meter meter-circle"
        value="0.6"
        style="--ab-meter-value: 0.6; --ab-rings-color: var(--ab-color-success)"
        aria-label="Calls"
      ></meter>
    </div>
    <ul class="widget-detail widget-rows">
      <li style="--ab-rings-color: var(--ab-color-error)"><span>Sales</span><b>82%</b></li>
      <li style="--ab-rings-color: var(--ab-color-success)"><span>Calls</span><b>60%</b></li>
    </ul>
  </div>
</article>
```

The most important goal is the first `<meter>`, the ring outside. Keep the rows in the same order, and give a ring and
its row the same `--ab-rings-color`.

Small is the rings alone, medium puts the rows beside them, and large puts them below. On a colored widget the rings
take its color, each a step quieter than the one around it.

For one goal, use [goal](goal.md): it has the value in the middle.

| Variable | Where | What it changes |
|---|---|---|
| `--ab-rings-color` | A ring and its row | Their color |
| `--ab-rings-size` | The widget | How big the outer ring is. Without it, the rings fill the widget |

## Designs

The same widget, drawn in other ways. Each design has a class and a small stylesheet of its own, in place of
`widget-rings` and `rings.css`. Its name leads to its HTML.

| Design | Class | What it shows | Needs from Abgin |
|---|---|---|---|
| [Pills](../../packages/widgets/about/rings-pills.ts) | `widget-rings-pills` | Each goal fills a pill from its foot, like the sliders of a phone, with its sign on it | |
| [Arches](../../packages/widgets/about/rings-arches.ts) | `widget-rings-arches` | Half rings, one in another, in half the room | `meter.css` |
| [Wide bars](../../packages/widgets/about/rings-bars.ts) | `widget-rings-bars` | Each goal on a bar as high as a row, with its name and its value on it | |

| Design | Variable | Where | What it changes |
|---|---|---|---|
| Pills, Wide bars | `--ab-rings-share` | A pill or a row | How full it is, from `0` to `1` |
| All three | `--ab-rings-color` | A goal and its row | Their color. On Wide bars keep it quiet, because the words stand on it |
| Arches | `--ab-rings-size` | The widget | How wide the outer arch is. Without it, the arches fill the widget |
