# Gauge

Where a value stands between two ends. Read [Widgets](README.md) first for how to load it. It needs no script.

```html
<article class="card widget widget-s widget-gauge" data-surface="bar">
  <div class="widget-body">
    <h3 class="widget-title">Server load</h3>
    <div class="widget-ring">
      <meter class="meter meter-circle" value="0.68" style="--ab-meter-value: 0.68" aria-label="Server load"></meter>
      <p class="widget-value">68%</p>
      <small>0</small><small>100</small>
    </div>
    <p class="widget-note widget-from-m">Normal, 12 of 18 cores busy</p>
  </div>
</article>
```

Small is the arc with the value in the middle, medium puts the words beside it, and large is a big arc with the note at
its foot. The two `<small>` are the ends of the scale. Leave both out when everyone knows them.

Use a gauge for a value that goes up and down, such as load or temperature. For one that grows to a target, use a
[goal](goal.md).

The arc is Abgin's [`meter`](../components/meter.md). `value` is for the reader, and `--ab-meter-value` fills the arc.
To warn, give the meter another color, such as `style="--ab-meter-color: var(--ab-color-warning)"`, and say it in the
note too: "High, 17 of 18 cores busy".

| Variable | What it changes |
|---|---|
| `--ab-gauge-ring` | How big the arc is. Without it, the arc fills the widget |

## Designs

The same widget, drawn in other ways. Each design has a class and a small stylesheet of its own, in place of
`widget-gauge` and `gauge.css`. Its name leads to its HTML.

| Design | Class | What it shows | Needs from Abgin |
|---|---|---|---|
| [Needle](../../packages/widgets/about/gauge-needle.ts) | `widget-gauge-needle` | A dial of three parts, good, busy and too much, with a needle on the value | |
| [Scale](../../packages/widgets/about/gauge-scale.ts) | `widget-gauge-scale` | A line that runs from good to bad, with a mark on it, such as for the air of a city | |
| [Ticks](../../packages/widgets/about/gauge-ticks.ts) | `widget-gauge-ticks` | A ring of small lines, like a thermostat, with the value in the middle | `meter.css` |

| Design | Variable | Where | What it changes |
|---|---|---|---|
| Needle, Scale | `--ab-gauge-share` | The widget | Where the value stands, from `0` to `1` |
| Needle | `--ab-gauge-fair`, `--ab-gauge-poor` | The widget | Where the second and the third part begin: `0.58` and `0.8` |
| Needle | `--ab-gauge-good`, `--ab-gauge-busy`, `--ab-gauge-much` | The widget | The colors of the three parts |
| Needle | `--ab-gauge-size` | The widget | How wide the dial is |
| Scale | `--ab-gauge-colors` | The widget | The line: a gradient from left to right |
| Ticks | `--ab-gauge-ring` | The widget | How big the ring is. Without it, the ring fills the widget |

Say in words what the value means, as in "Works well". The color and the place alone don't.
