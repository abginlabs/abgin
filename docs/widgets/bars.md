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
and start the script once in your app, with `start()` or `@abgin/abgin/ui/chart`.

| Size | What it shows |
|---|---|
| Small | The value and the bars alone |
| Medium | The bars beside the value, with their scale and names |
| Large | A big chart below the value |

`data-current="last"` makes the newest bar strong and the others quiet, and its name bold. Leave it out when no bar
matters more. Up to a dozen bars read well at a glance; for more, use a [trend](trend.md).

## Designs

The same widget, drawn in other ways. Each design has a class and a small stylesheet of its own, in place of
`widget-bars` and `bars.css`. Its name leads to its HTML.

| Design | Class | What it shows | Needs from Abgin |
|---|---|---|---|
| [Hours](../../packages/widgets/about/bars-hours.ts) | `widget-bars-hours` | A whole day, a bar for each hour. What is behind you is quieter, and what comes is only a shade | `chart.css` and its script |
| [Tracks](../../packages/widgets/about/bars-tracks.ts) | `widget-bars-tracks` | Each day fills a track, so you see how far it was from the most it can be | `chart.css` and its script |
| [Stacked](../../packages/widgets/about/bars-stacked.ts) | `widget-bars-stacked` | What each day is made of, up to three parts on one bar | `chart.css` |
| [Pairs](../../packages/widgets/about/bars-pairs.ts) | `widget-bars-pairs` | Each value beside the one before it, such as this year beside the last | `chart.css` |
| [In and out](../../packages/widgets/about/bars-mirror.ts) | `widget-bars-mirror` | What came stands on a line, and what went hangs from it | `chart.css` |

| Design | Variable | Where | What it changes |
|---|---|---|---|
| Stacked, Pairs, In and out | `--ab-chart-max` | The chart | The top of the scale. In and out also has `--ab-chart-min`, its lower end under zero |
| Stacked | `--ab-bars-one`, `--ab-bars-two`, `--ab-bars-three` | A bar | Its parts, from the foot up |
| Stacked | `--ab-bars-one-color`, `--ab-bars-two-color`, `--ab-bars-three-color` | The widget | Their colors |
| Pairs | `--ab-chart-value`, `--ab-bars-before` | A bar | The value, and the one before it |
| Pairs | `--ab-bars-color`, `--ab-bars-before-color` | The widget | Their colors |
| In and out | `--ab-chart-value`, `--ab-bars-out` | A bar | What came, and what went |
| In and out | `--ab-bars-color`, `--ab-bars-out-color` | The widget | Their colors |

On Hours, `data-current` names the hour it is now. On Tracks, `data-max` is the top of a track. The page writes the bars
of the other three itself, so they need no script.
