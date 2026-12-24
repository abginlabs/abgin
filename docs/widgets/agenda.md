# Agenda

Today, and what comes next. Read [Widgets](README.md) first for how to load it. It needs no script.

```html
<article class="card widget widget-m widget-agenda" data-surface="bar">
  <div class="widget-body">
    <h3 class="widget-title">Thursday</h3>
    <p class="widget-value">24</p>
    <p class="widget-note widget-from-m">6 events</p>
    <ol class="widget-detail widget-rows">
      <li aria-current="time"><b>Design review</b><time>10:00 to 11:00</time></li>
      <li style="--ab-agenda-color: var(--ab-color-success)"><b>Lunch with Sara</b><time>12:30 to 13:30</time></li>
    </ol>
  </div>
</article>
```

Small shows the date and the first event, medium and large a list of them. Leave out the events that are over, so the
first is always the next one.

- `aria-current="time"` marks the event that is on now.
- `--ab-agenda-color` on an event is the color of its line, such as the calendar it is from.
