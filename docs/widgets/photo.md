# Photo

One picture from edge to edge, with a few words on it. Read [Widgets](README.md) first for how to load it. It needs no
script.

```html
<article class="card widget widget-m widget-photo" data-surface="bar">
  <img class="widget-art" src="damavand.jpg" alt="A mountain at sunrise" />
  <div class="widget-body">
    <h3 class="widget-title">Mount Damavand</h3>
    <p class="widget-note">Two years ago today</p>
  </div>
</article>
```

The words are white, on a shade that rises from the bottom, so they read on any picture, light or dark.

To make all of it one link, put the link around the title: `<h3 class="widget-title"><a href="…">…</a></h3>`.
A button or another link in the widget keeps its own press.

| Variable | What it changes |
|---|---|
| `--ab-photo-position` | The part of the picture that always shows, such as `50% 20%` for a face near the top |
| `--ab-photo-shade` | The color of the shade. Keep it dark |
