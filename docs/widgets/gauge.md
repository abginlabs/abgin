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
