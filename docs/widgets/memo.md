# Memo

A few words to yourself, on ruled paper. Read [Widgets](README.md) first for how to load it. It needs no script.

```html
<article class="card widget widget-s widget-memo" data-surface="bar">
  <div class="widget-body">
    <h3 class="widget-title">For the meeting</h3>
    <p class="widget-text">Ask Mina about the new price list. Show the two drafts, the blue one first.</p>
    <p class="widget-note">Changed two hours ago</p>
  </div>
</article>
```

It shows whole lines only, as many as fit, so put the most important first. A `<br>` begins a new line.

| Variable | What it changes |
|---|---|
| `--ab-memo-color` | The strip with the title |
| `--ab-memo-ink` | The title on it |
