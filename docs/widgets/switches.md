# Switches

Things to turn on and off, such as the lights of an office or the features of a site. Read [Widgets](README.md) first
for how to load it. It needs no script.

```html
<article class="card widget widget-m widget-switches" data-surface="bar">
  <div class="widget-body">
    <h3 class="widget-title">Office</h3>
    <ul class="widget-rows">
      <li>
        <label>
          <span class="widget-sign"><svg aria-hidden="true">…</svg></span>
          <b>Lights</b>
          <small>Four lamps</small>
          <input type="checkbox" role="switch" class="toggle toggle-sm" checked aria-label="Lights" />
        </label>
      </li>
    </ul>
  </div>
</article>
```

Each row is a label around Abgin's [toggle](../components/toggle.md), so a press anywhere on it turns it. The icon fills
with the color while it is on. Your app hears `change` on the toggle.

Every size shows as many whole rows as fit. The `<small>` line shows in large.
