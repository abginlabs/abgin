# Levels

How full several things are: batteries, disks, shelves. Read [Widgets](README.md) first for how to load it. It needs no
script.

```html
<article class="card widget widget-s widget-levels" data-surface="bar">
  <div class="widget-body">
    <h3 class="widget-title">Batteries</h3>
    <ul class="widget-rows">
      <li>
        <span class="widget-ring">
          <meter class="meter meter-circle meter-success" value="0.84" style="--ab-meter-value: 0.84" aria-label="Phone"></meter>
          <svg aria-hidden="true">…</svg>
        </span>
        <b>84%</b>
        <span>Phone</span>
      </li>
    </ul>
  </div>
</article>
```

Each row has three parts: the ring with an icon in it, the number, and the name. The ring is Abgin's
[meter](../components/meter.md). A low one gets `meter-warning` or `meter-error`.

Small shows four rings, medium also says how full each is, and large is a list with names.

| Variable | What it changes |
|---|---|
| `--ab-levels-ring` | How big a ring is |

## Designs

The same widget, drawn in other ways. Each design has a class and a small stylesheet of its own, in place of
`widget-levels` and `levels.css`. Its name leads to its HTML.

| Design | Class | What it shows | Needs from Abgin |
|---|---|---|---|
| [Batteries](../../packages/widgets/about/levels-batteries.ts) | `widget-levels-batteries` | Each one in the case of a battery, up to four. Medium and large add the numbers | `meter.css` |
| [Tiles](../../packages/widgets/about/levels-tiles.ts) | `widget-levels-tiles` | Each one a tile that fills from its foot, with its sign, its number and its name on it | |

| Design | Variable | Where | What it changes |
|---|---|---|---|
| Tiles | `--ab-levels-share` | A tile | How full it is, from `0` to `1` |
| Tiles | `--ab-levels-color` | A tile, or the widget | Its color. Keep it quiet, because the words stand on it |

A battery that is low gets `meter-warning` or `meter-error`, as in the first design.
