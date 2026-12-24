# Service status

Do things work? One line answers it, and then there is a row for each service. Read [Widgets](README.md) first for how
to load it. It needs no script.

```html
<article class="card widget widget-m widget-service-status" data-surface="bar">
  <div class="widget-body">
    <h3 class="widget-title">Services</h3>
    <p class="widget-value">One is slow</p>
    <p class="widget-note">A minute ago</p>
    <ul class="widget-detail widget-rows">
      <li>
        <span class="status status-away" aria-hidden="true"></span>
        <b>Payments</b>
        <span class="widget-days" aria-hidden="true"><i></i><i data-level="slow"></i><i></i></span>
        <span>Slow</span>
      </li>
    </ul>
  </div>
</article>
```

Put what doesn't work first, so it is seen in every size.

The dot is Abgin's [`status`](../components/status.md), and its shape says the state too:

| Class | Use it for |
|---|---|
| `status-online` | Works |
| `status-away` | Slow |
| `status-busy` | Down |
| `status-offline` | Turned off |

`widget-days` is a strip of the last days, one `<i>` for each. `data-level="slow"` or `"down"` marks a day that wasn't
good, with a shorter bar in another color. It shows in large only.
