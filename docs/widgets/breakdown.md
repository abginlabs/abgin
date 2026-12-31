# Breakdown

The parts of a whole, on one bar. Read [Widgets](README.md) first for how to load it.

```html
<article class="card widget widget-m widget-breakdown" data-surface="bar">
  <div class="widget-body">
    <h3 class="widget-title">Payments</h3>
    <p class="widget-value">52%</p>
    <p class="widget-note">by card</p>
    <div
      class="widget-detail chart chart-split chart-values"
      data-values="0.52, 0.26, 0.14, 0.08"
      data-labels="Card, Cash, Wallet, Other"
      data-format="percent"
      aria-label="How people pay"
    ></div>
  </div>
</article>
```

Abgin's [chart](../components/chart.md) draws the picture from the numbers you write in `data-values`. Load `chart.css`,
and start the script once in your app, with `start()` or `@abgin/abgin/ui/chart`.

| Size | What it shows |
|---|---|
| Small | The biggest part in words, and the bar |
| Medium | The bar beside it, and a row for each part with its number |
| Large | The same below it, with a thicker bar |

Put the biggest part first, and keep to four or five: join the small ones to "Other". The parts are steps of one color.
To give one a color of its own, set `--ab-chart-color` on it, as the
[chart's page](../components/chart.md) shows.

## Designs

The same widget, drawn in other ways. Each design has a class and a small stylesheet of its own, in place of
`widget-breakdown` and `breakdown.css`. Its name leads to its HTML.

| Design | Class | What it shows | Needs from Abgin |
|---|---|---|---|
| [Donut](../../packages/widgets/about/breakdown-donut.ts) | `widget-breakdown-donut` | The parts as a ring, with the whole in its middle. Medium and large name each part | `chart.css` and its script |
| [Dots](../../packages/widgets/about/breakdown-dots.ts) | `widget-breakdown-dots` | The whole as fifty dots, so one dot is two of a hundred. Large names the parts | `chart.css` and its script |
| [Blocks](../../packages/widgets/about/breakdown-blocks.ts) | `widget-breakdown-blocks` | The bigger the part, the bigger its block. The first four show, three of them in small | |

| Design | Variable | Where | What it changes |
|---|---|---|---|
| Donut | `--ab-breakdown-ring` | The widget | How wide the ring is. Without it, the ring fills the widget |
| Blocks | `--ab-breakdown-1` to `--ab-breakdown-4` | The list | How much each part is, in any unit |
| Blocks | `--ab-breakdown-color` | A block | Its color. The words on it turn light or dark by themselves |
