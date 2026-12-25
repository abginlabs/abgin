# Ranking

The first ones of something, such as pages, countries or products. Read [Widgets](README.md) first for how to load it. It needs no script.

```html
<article class="card widget widget-s widget-ranking" data-surface="bar">
  <div class="widget-body">
    <h3 class="widget-title">Top pages</h3>
    <ol class="widget-rows">
      <li style="--ab-ranking-share: 1"><i></i><span>Home</span><b>8,120</b></li>
      <li style="--ab-ranking-share: 0.66"><i></i><span>Pricing</span><b>5,340</b></li>
      <li style="--ab-ranking-share: 0.54"><i></i><span>Docs</span><b>4,410</b></li>
      <li style="--ab-ranking-share: 0.37"><i></i><span>Blog</span><b>2,980</b></li>
    </ol>
  </div>
</article>
```

Each row has three parts: an empty `<i>` for the bar, the name, which can be a link, and the number.

Every size shows as many whole rows as fit, three or four in small and medium and seven in large. So send about eight,
the first one first. A long name ends in three dots.

| Variable | Where | What it changes |
|---|---|---|
| `--ab-ranking-share` | A row | How long the bar is: the number divided by the first one, from `0` to `1` |
| `--ab-ranking-color` | The widget | The color of the bars. Keep it quiet, because the names stand on them |

## Designs

The same widget, drawn in other ways. Each design has a class and a small stylesheet of its own, in place of
`widget-ranking` and `ranking.css`. Its name leads to its HTML.

| Design | Class | What it shows | Needs from Abgin |
|---|---|---|---|
| [Podium](../../packages/widgets/about/ranking-podium.ts) | `widget-ranking-podium` | The best three, the first in the middle and highest | `avatar.css` |
| [Board](../../packages/widgets/about/ranking-board.ts) | `widget-ranking-board` | Who is first, and who climbs or falls. As many rows show as fit | `avatar.css` |
| [Bubbles](../../packages/widgets/about/ranking-bubbles.ts) | `widget-ranking-bubbles` | The more, the bigger. Small shows three, medium four, and large five | |

| Design | Variable | Where | What it changes |
|---|---|---|---|
| Podium | `--ab-ranking-color` | The widget | The color of the steps. Keep it quiet, because the words stand on them |
| Bubbles | `--ab-ranking-share` | A row | How big it is, by its area, from `0` to `1` |
| Bubbles | `--ab-ranking-color` | A row, or the widget | Its color. The words on it turn light or dark by themselves |

The list is in the order of the places, and the places are counted by themselves. On Board, how far one moved gets
`widget-up` or `widget-down`; say "up" or "down" for a screen reader with `visually-hidden`.
