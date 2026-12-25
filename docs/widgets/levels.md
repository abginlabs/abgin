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
