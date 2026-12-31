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
and start the script once in your app, with `start()` or `@abgin/abgin/ui/chart`.

| Size | What it shows |
|---|---|
| Small | The value and the line alone |
| Medium | The line beside the value, with its scale and as many names as fit |
| Large | A big chart below the value |

A line needs no zero at its foot, so the scale begins near the smallest number. For another beginning or end, use
`data-min` and `data-max`. The line's own settings, such as `--ab-chart-line`, are on the
[chart's page](../components/chart.md#customize-it).

## Designs

The same widget, drawn in other ways. Each design has a class and a small stylesheet of its own, in place of
`widget-trend` and `trend.css`. Its name leads to its HTML.

| Design | Class | What it shows | Needs from Abgin |
|---|---|---|---|
| [To the edges](../../packages/widgets/about/trend-edge.ts) | `widget-trend-edge` | The line runs through the whole widget, behind its words | `chart.css` and its script, `badge.css` |
| [Two lines](../../packages/widgets/about/trend-two.ts) | `widget-trend-two` | A value, and the same days before it as a dotted line | `chart.css` and its script |
| [Watch list](../../packages/widgets/about/trend-watch.ts) | `widget-trend-watch` | A few things that go up and down, each with its line, its value and its change | `chart.css` and its script |
| [Candles](../../packages/widgets/about/trend-candles.ts) | `widget-trend-candles` | How a price moved. A candle that rose is full, one that fell is hollow | `chart.css`, `badge.css` |
| [From and to](../../packages/widgets/about/trend-range.ts) | `widget-trend-range` | The lowest and the highest of each day, on a bar between the two | `chart.css` |

| Design | Variable | Where | What it changes |
|---|---|---|---|
| Candles, From and to | `--ab-chart-min`, `--ab-chart-max` | The chart | The two ends of the scale |
| Candles | `--ab-trend-open`, `--ab-trend-close`, `--ab-trend-low`, `--ab-trend-high` | A mark | Its four prices: the first, the last, the lowest and the highest |
| Candles | `--ab-trend-up`, `--ab-trend-down` | The widget | The color of a price that rose, and of one that fell |
| From and to | `--ab-trend-low`, `--ab-trend-high` | A mark | Its two values |
| From and to | `--ab-trend-color` | The widget | The color of the bars |

Two lines are two charts on one place, so give both the same `data-min` and `data-max`. On the Watch list a change gets
`widget-up` or `widget-down`, and says it with its sign too: `+8.2%`.
