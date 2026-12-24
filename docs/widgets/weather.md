# Weather

Now, the next hours and the next days. Read [Widgets](README.md) first for how to load it. It needs no script.

```html
<article class="card widget widget-l widget-weather" data-surface="bar" data-theme="tint" data-sky="clear">
  <div class="widget-body">
    <h3 class="widget-title">Tehran</h3>
    <span class="widget-sky" aria-hidden="true"><svg>…</svg></span>
    <p class="widget-value">21°</p>
    <p class="widget-note">Sunny, 13° to 24°</p>
    <ul class="widget-detail widget-hours">
      <li><time>14</time><svg role="img" aria-label="Sunny">…</svg><b>23°</b></li>
    </ul>
    <ul class="widget-rows widget-days">
      <li>
        <b>Fri</b><svg role="img" aria-label="Sunny">…</svg><span>13°</span>
        <i style="--ab-weather-low: 0.2; --ab-weather-high: 0.9"></i>
        <b>25°</b>
      </li>
    </ul>
  </div>
</article>
```

Small shows now, medium adds the hours, and large the days too. The icons are yours: any `svg` works. Name them, or
write the weather in words.

## The color of the sky

With `data-theme="tint"`, `data-sky` colors the widget: `clear`, `clouds`, `rain`, `snow`, `storm` or `night`. Add
`widget-sweep` or `widget-glow` for a sky with more than one color. Your own `--ab-widget-color` wins over it. Without
`data-theme="tint"`, the widget has the page's look.

## The bars of the days

Each day has a bar from its low to its high, and all of them share one scale: the coldest and the warmest of the week.
Set where a bar begins and ends, from 0 to 1:

```js
bar.style.setProperty("--ab-weather-low", (low - coldest) / (warmest - coldest));
bar.style.setProperty("--ab-weather-high", (high - coldest) / (warmest - coldest));
```
