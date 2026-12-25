# Bars

One number and the days that made it. Read [Widgets](README.md) first for how to load it.

```html
<article class="card widget widget-m widget-bars" data-surface="bar">
  <div class="widget-body">
    <h3 class="widget-title">Orders</h3>
    <p class="widget-value">1,970</p>
    <p class="widget-note widget-from-m">
      <span class="badge badge-sm badge-soft badge-success">+12%</span> this week
    </p>
    <div
      class="widget-detail chart chart-bars"
      data-values="240, 310, 180, 420, 390, 150, 280"
      data-labels="Mon, Tue, Wed, Thu, Fri, Sat, Sun"
      data-current="last"
      aria-label="Orders this week"
    ></div>
  </div>
</article>
```

Abgin's [chart](../components/chart.md) draws the picture from the numbers you write in `data-values`. Load `chart.css`,
and start the script once in your app, with `autoInit()` or `@abgin/ui/chart`.

| Size | What it shows |
|---|---|
| Small | The value and the bars alone |
| Medium | The bars beside the value, with their scale and names |
| Large | A big chart below the value |

`data-current="last"` makes the newest bar strong and the others quiet, and its name bold. Leave it out when no bar
matters more. Up to a dozen bars read well at a glance; for more, use a [trend](trend.md).
