# Goal

How far a value is to its target. Read [Widgets](README.md) first for how to load it. It needs no script.

```html
<article class="card widget widget-s widget-goal" data-surface="bar">
  <div class="widget-body">
    <h3 class="widget-title">Monthly goal</h3>
    <div class="widget-ring">
      <meter class="meter meter-circle" value="0.72" style="--ab-meter-value: 0.72" aria-label="Monthly goal"></meter>
      <p class="widget-value">72%</p>
    </div>
    <p class="widget-note widget-from-m">$72k of $100k, 8 days left</p>
  </div>
</article>
```

Small is the ring, medium puts the words beside it, and large is a big ring with the note at its foot.

The ring is Abgin's [`meter`](../components/meter.md). `value` is for the reader, and `--ab-meter-value` fills the ring
in browsers that can't read the attribute in CSS yet.

| Variable | What it changes |
|---|---|
| `--ab-goal-ring` | How big the ring is. Without it, the ring fills the widget |

## Designs

The same widget, drawn in other ways. Each design has a class and a small stylesheet of its own, in place of
`widget-goal` and `goal.css`. Its name leads to its HTML.

| Design | Class | What it shows | Needs from Abgin |
|---|---|---|---|
| [Water](../../packages/widgets/about/goal-water.ts) | `widget-goal-water` | Water that fills the widget from its foot, and reaches the top when the goal is done | |
| [Way](../../packages/widgets/about/goal-way.ts) | `widget-goal-way` | A line with five stops, ticked when you have passed them | |
| [Climb](../../packages/widgets/about/goal-climb.ts) | `widget-goal-climb` | Ten steps, each higher than the one before. The one you are on fills up | `chart.css` |
| [Week](../../packages/widgets/about/goal-week.ts) | `widget-goal-week` | A habit, such as a daily report: which days are done | |

| Design | Variable | Where | What it changes |
|---|---|---|---|
| Water, Way, Climb | `--ab-goal-share` | The widget | How far you are, from `0` to `1` |
| All four | `--ab-goal-color` | The widget | The color of what is done |
| Way, Week | `--ab-goal-ink` | The widget | The color of the ticks |

On Week, a day that is done gets `data-done`, and today gets `aria-current="date"`. Say it in words too, with
`<span class="visually-hidden">, done</span>` after the name of the day.
