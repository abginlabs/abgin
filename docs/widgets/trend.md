# Trend

One value and the way it took. Read [Widgets](README.md) first for how to load it.

```html
<article class="card widget widget-m widget-trend" data-surface="bar">
  <div class="widget-body">
    <h3 class="widget-title">Revenue</h3>
    <p class="widget-value">$48,200</p>
    <p class="widget-note widget-from-m">
      <span class="badge badge-sm badge-soft badge-success">+8%</span> this year
    </p>
    <div
      class="widget-detail chart chart-line"
      data-values="21000, 24500, 23800, 29000, 33500, 31800, 36200, 39900, 38400, 43100, 45600, 48200"
      data-labels="Jan, Feb, Mar, Apr, May, Jun, Jul, Aug, Sep, Oct, Nov, Dec"
      data-format="currency:USD"
      aria-label="Revenue this year"
    ></div>
  </div>
</article>
```

Abgin's [chart](../components/chart.md) draws the picture from the numbers you write in `data-values`. Load `chart.css`,
and start the script once in your app, with `autoInit()` or `@abgin/ui/chart`.

| Size | What it shows |
|---|---|
| Small | The value and the line alone |
| Medium | The line beside the value, with its scale and as many names as fit |
| Large | A big chart below the value |

A line needs no zero at its foot, so the scale begins near the smallest number. For another beginning or end, use
`data-min` and `data-max`. The line's own settings, such as `--ab-chart-line`, are on the
[chart's page](../components/chart.md#customize-it).
