# Player

What is playing now, with its cover, how far it is, and the buttons. Read [Widgets](README.md) first for how to load it.
It needs no script. The sound is your app's.

```html
<article class="card widget widget-m widget-player" data-surface="bar" data-playing>
  <div class="widget-body">
    <img class="widget-cover" src="cover.jpg" alt="" />
    <h3 class="widget-title">Golden Hour</h3>
    <p class="widget-note">Nora Field</p>
    <div class="widget-time widget-from-m">
      <progress class="progress" value="0.4" aria-label="Played"></progress>
      <time>1:24</time>
      <time>3:36</time>
    </div>
    <p class="widget-actions">
      <button class="btn btn-ghost btn-circle btn-sm" aria-label="Back"><svg>…</svg></button>
      <button class="btn btn-primary btn-circle btn-sm" aria-label="Pause"><svg>…</svg></button>
      <button class="btn btn-ghost btn-circle btn-sm" aria-label="Next"><svg>…</svg></button>
    </p>
  </div>
</article>
```

| Attribute | What it does |
|---|---|
| `data-playing` | It is playing, so the cover has its full size. Without it, the cover steps back a little |

Small keeps the cover, the name and the main button. When it pauses, take `data-playing` away, and change the icon and
the `aria-label` of the button to "Play".

It looks best in a color of the cover: `data-theme="tint"` with `--ab-widget-color`.
