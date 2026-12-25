# Activity

Who did what, and when, the newest first. Read [Widgets](README.md) first for how to load it. It needs no script.

```html
<article class="card widget widget-m widget-activity" data-surface="bar">
  <div class="widget-body">
    <h3 class="widget-title">Activity</h3>
    <ol class="timeline widget-rows">
      <li class="timeline-success">
        <span class="timeline-icon" aria-hidden="true"><svg>…</svg></span>
        <strong>Mina approved the budget</strong>
        <time>4 minutes ago</time>
      </li>
      <li>
        <strong>Sara renamed Spring sale</strong>
        <time>Two hours ago</time>
      </li>
    </ol>
  </div>
</article>
```

The rows are Abgin's [timeline](../components/timeline.md). Without an icon, an event has a dot. A color class, such as
`timeline-success` or `timeline-error`, colors its mark, so say what happened in the words too.

Every size shows as many whole events as fit: two in small and medium, six in large. In medium and large a long name
ends in three dots.
