# Funnel

How many go on from step to step. Read [Widgets](README.md) first for how to load it. It needs no script.

```html
<article class="card widget widget-m widget-funnel" data-surface="bar">
  <div class="widget-body">
    <h3 class="widget-title">Conversion</h3>
    <p class="widget-value">16%</p>
    <p class="widget-note">of visits buy</p>
    <ol class="widget-detail widget-rows">
      <li style="--ab-funnel-share: 1; --ab-funnel-next: 0.62"><i></i><span>Visits</span><b>12,400</b></li>
      <li style="--ab-funnel-share: 0.62; --ab-funnel-next: 0.34"><i></i><span>Cart</span><b>7,690</b></li>
      <li style="--ab-funnel-share: 0.34; --ab-funnel-next: 0.16"><i></i><span>Checkout</span><b>4,220</b></li>
      <li style="--ab-funnel-share: 0.16"><i></i><span>Orders</span><b>1,980</b></li>
    </ol>
  </div>
</article>
```

Each row has three parts: an empty `<i>` for the band, the name, and the number.

| Size | What it shows |
|---|---|
| Small | The share that stays, and the bands alone |
| Medium | The bands beside it, with their names and numbers |
| Large | A big funnel below it |

Three to five steps read best.

| Variable | Where | What it changes |
|---|---|---|
| `--ab-funnel-share` | A row | How wide the band is: its share of the first step, from `0` to `1` |
| `--ab-funnel-next` | A row | The share of the step after it, so the band leans in to it. Leave it out on the last row |
| `--ab-funnel-color` | The widget | The color. Each step is a little quieter than the one before |

## Designs

The same widget, drawn in other ways. Each design has a class and a small stylesheet of its own, in place of
`widget-funnel` and `funnel.css`. Its name leads to its HTML.

| Design | Class | What it shows |
|---|---|---|
| [Flow](../../packages/widgets/about/funnel-flow.ts) | `widget-funnel-flow` | People as a river that gets narrower at each step |
| [Stairs](../../packages/widgets/about/funnel-stairs.ts) | `widget-funnel-stairs` | How many are left at each step, and how many went |

Both take the same HTML and the same variables as the funnel.
