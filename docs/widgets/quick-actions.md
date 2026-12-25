# Quick actions

The things people do most, one press away. Read [Widgets](README.md) first for how to load it. It needs no script.

```html
<article class="card widget widget-m widget-quick-actions" data-surface="bar">
  <div class="widget-body">
    <h3 class="widget-title">Quick actions</h3>
    <ul class="widget-rows">
      <li>
        <button class="tile tile-primary">
          <span class="tile-media"><svg aria-hidden="true">…</svg></span>
          <span class="tile-label">New order</span>
        </button>
      </li>
      <li>
        <a class="tile tile-success" href="/invoices/new">
          <span class="tile-media"><svg aria-hidden="true">…</svg></span>
          <span class="tile-label">Invoice</span>
        </a>
      </li>
    </ul>
  </div>
</article>
```

Each one is Abgin's [tile](../components/tile.md), a button or a link, in a color of its own.

Small shows four icons, medium four with their names, and large six. In small a screen reader still reads the names.
Choose icons people know, and names of one or two short words.
