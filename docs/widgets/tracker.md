# Tracker

Where an order, a deploy or a request is on its way. Read [Widgets](README.md) first for how to load it. It needs no
script.

```html
<article class="card widget widget-m widget-tracker" data-surface="bar">
  <div class="widget-body">
    <h3 class="widget-title">Order 2841</h3>
    <p class="widget-value">On its way</p>
    <p class="widget-note">Today, 14:00 to 16:00</p>
    <ol class="steps" aria-label="Order 2841">
      <li>Packed</li>
      <li>Sent</li>
      <li aria-current="step">On its way</li>
      <li>Delivered</li>
    </ol>
    <ul class="widget-rows widget-from-l">
      <li><span>Driver</span><b>Paul Vidal</b></li>
      <li><span>To</span><b>12 Garden Street</b></li>
    </ul>
  </div>
</article>
```

The way is Abgin's [steps](../components/steps.md). Put `aria-current="step"` on the one it has reached, and those
before it are done.

Small shows the marks, medium names them, and large adds the rows with what else there is to know. Three to five steps
with short names fit best.
