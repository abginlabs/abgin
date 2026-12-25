# Alert

The one thing that needs people now, and what they can do about it. Read [Widgets](README.md) first for how to load it.
It needs no script.

```html
<article class="card widget widget-s widget-alert" data-surface="bar" data-level="warning">
  <div class="widget-body">
    <span class="widget-sign"><svg aria-hidden="true">…</svg></span>
    <h3 class="widget-title">Storage is almost full</h3>
    <p class="widget-note widget-from-m">New files stop uploading in about two days.</p>
    <ul class="widget-rows widget-from-l">
      <li><span>Used</span><b>460 of 500 GB</b></li>
      <li><span>Biggest</span><b>Videos, 210 GB</b></li>
    </ul>
    <p class="widget-actions">
      <button class="btn btn-primary btn-sm">Make room</button>
      <button class="btn btn-ghost btn-sm">Later</button>
    </p>
  </div>
</article>
```

| `data-level` | For |
|---|---|
| `info` | Something to know |
| `success` | Something that went well |
| `warning`, or none | Something that needs an answer soon |
| `error` | Something that is broken |

The color comes from the theme. It says again what the words say, so write a title that is clear without it.

Small shows the first button alone, so put the main one first. Large has room for a few facts.

If the alert comes while people are on the page, add `role="status"` to the widget, or `role="alert"` if it can't wait.
A screen reader then says it.
