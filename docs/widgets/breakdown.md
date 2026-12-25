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
and start the script once in your app, with `autoInit()` or `@abgin/ui/chart`.

| Size | What it shows |
|---|---|
| Small | The biggest part in words, and the bar |
| Medium | The bar beside it, and a row for each part with its number |
| Large | The same below it, with a thicker bar |

Put the biggest part first, and keep to four or five: join the small ones to "Other". The parts are steps of one color.
To give one a color of its own, set `--ab-chart-color` on it, as the
[chart's page](../components/chart.md) shows.
