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
