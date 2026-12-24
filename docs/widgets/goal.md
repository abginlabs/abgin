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
