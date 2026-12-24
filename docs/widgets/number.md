# Number

One value and how it changed. Read [Widgets](README.md) first for how to load it. It needs no script.

```html
<article class="card widget widget-m widget-number" data-surface="bar">
  <div class="widget-body">
    <h3 class="widget-title">Sales today</h3>
    <p class="widget-value">$12,480</p>
    <p class="widget-note"><span class="badge badge-sm badge-soft badge-success">+12%</span> in a day</p>
    <ul class="widget-detail widget-rows">
      <li><span>Website</span><meter class="meter meter-sm" value="0.62" aria-label="Website"></meter><b>$7,740</b></li>
      <li><span>App</span><meter class="meter meter-sm" value="0.27" aria-label="App"></meter><b>$3,370</b></li>
    </ul>
  </div>
</article>
```

| Size | What it shows |
|---|---|
| Small | The value and the change |
| Medium | Where it comes from, beside it |
| Large | The same below it, with a bar for each |

The rows are yours to leave out. Without them, medium and large show the value alone.

Write the sign of the change, `+12%` or `-3%`. The color alone doesn't say it.
