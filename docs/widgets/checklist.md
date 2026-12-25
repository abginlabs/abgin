# Checklist

What is left to do today, with a box to tick for each. Read [Widgets](README.md) first for how to load it. It needs no
script.

```html
<article class="card widget widget-s widget-checklist" data-surface="bar">
  <div class="widget-body">
    <h3 class="widget-title">To do today</h3>
    <p class="widget-value widget-from-m">4 left</p>
    <p class="widget-note widget-from-m">2 of 6 done</p>
    <ul class="widget-detail widget-rows">
      <li><label><input type="checkbox" class="checkbox" checked /><span>Send the offer</span><time>9:30</time></label></li>
      <li><label><input type="checkbox" class="checkbox" /><span>Call the bank</span><time>11:00</time></label></li>
      <li><label><input type="checkbox" class="checkbox" /><span>Review designs</span><time>13:00</time></label></li>
    </ul>
  </div>
</article>
```

Each row is a label around Abgin's [checkbox](../components/checkbox.md), so a press anywhere on it ticks the box. A
done task is crossed out. Your app hears `change` on the box, saves it, and writes the new count.

Small shows the first tasks alone, and medium and large also how many are left. The `<time>` is optional.
