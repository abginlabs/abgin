# Heat map

When something happens most, by day and hour. Read [Widgets](README.md) first for how to load it.

```html
<article class="card widget widget-m widget-heat-map" data-surface="bar">
  <div class="widget-body">
    <h3 class="widget-title">Busy hours</h3>
    <p class="widget-value">Wed, 14:00</p>
    <p class="widget-note">is the busiest</p>
    <div
      class="widget-detail chart chart-heat"
      data-values="0, 0, 7, 11, 20, 24, 19, 14, …"
      data-columns="9, 10, 11, 12, 13, 14, 15, 16"
      data-rows="Mon, Tue, Wed, Thu, Fri, Sat, Sun"
      aria-label="Customers by day and hour"
    ></div>
  </div>
</article>
```

Abgin's [chart](../components/chart.md) draws the picture from the numbers you write in `data-values`. Load `chart.css`,
and start the script once in your app, with `start()` or `@abgin/abgin/ui/chart`. The numbers go row by row: all hours of Monday first, then Tuesday.

| Size | What it shows |
|---|---|
| Small | The squares alone, so let the title say what they are |
| Medium | The busiest time in words, and the squares with every other name |
| Large | Every day and every hour with its name |

The value says the answer in words, because nobody should have to compare shades. Up to twelve columns fit in medium.

## Designs

The same widget, drawn in other ways. Each design has a class and a small stylesheet of its own, in place of
`widget-heat-map` and `heat-map.css`. Its name leads to its HTML.

| Design | Class | What it shows | Needs from Abgin |
|---|---|---|---|
| [Half a year](../../packages/widgets/about/heat-map-year.ts) | `widget-heat-map-year` | A square for each day and a column for each week. Small shows the last twelve weeks | `chart.css` and its script |
| [Month](../../packages/widgets/about/heat-map-month.ts) | `widget-heat-map-month` | The days of a month, the busy ones marked | `chart.css` and its script |
| [Around the clock](../../packages/widgets/about/heat-map-clock.ts) | `widget-heat-map-clock` | The 24 hours of a day as a ring, midnight at the top | `chart.css` and its script |

| Design | Variable | Where | What it changes |
|---|---|---|---|
| Half a year, Around the clock | `--ab-heat-map-color` | The widget | The color of the strongest square or hour |
| Around the clock | `--ab-heat-map-ring` | The widget | How wide the ring is |

On Month, `data-columns` names the days of the week and `data-labels` the days. An empty place before the first of the
month keeps it in its column.
