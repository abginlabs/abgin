# Countdown

The time left until something starts. Read [Widgets](README.md) first for how to load it.

```html
<article class="card widget widget-m widget-countdown" data-surface="bar">
  <div class="widget-body">
    <h3 class="widget-title">New year sale</h3>
    <div class="countdown" role="timer" aria-label="Time left until the sale" data-countdown-to="2027-01-01T00:00:00Z">
      <span class="countdown-unit" data-unit="days"><span class="countdown-value">07</span><span class="countdown-label">days</span></span>
      <span class="countdown-unit" data-unit="hours"><span class="countdown-value">13</span><span class="countdown-label">hours</span></span>
      <span class="countdown-unit" data-unit="minutes"><span class="countdown-value">50</span><span class="countdown-label">minutes</span></span>
      <span class="countdown-unit" data-unit="seconds"><span class="countdown-value">24</span><span class="countdown-label">seconds</span></span>
    </div>
    <p class="widget-note">Starts on 1 January</p>
  </div>
</article>
```

The numbers are Abgin's [countdown](../components/countdown.md), with all its options. Its script turns them, and
`autoInit()` starts it. The widget has no script of its own.

Small shows the first two units, medium all four in a row, and large in two rows. The note says when it is, for people
who come back to the page later.
