# List

The newest or the best of something: orders, people, pages. Read [Widgets](README.md) first for how to load it. It
needs no script.

```html
<article class="card widget widget-m widget-list" data-surface="bar">
  <div class="widget-body">
    <h3 class="widget-title">Latest orders</h3>
    <ul class="list list-plain list-xs widget-rows">
      <li class="list-item">
        <span class="list-leading"><span class="avatar" aria-hidden="true">MR</span></span>
        <span class="list-content">
          <span class="list-title">Mina Rahimi</span>
          <span class="list-subtitle">Two chairs, a minute ago</span>
        </span>
        <span class="list-trailing">$240</span>
      </li>
    </ul>
  </div>
</article>
```

The rows are Abgin's own [`list`](../components/list.md), so anything it can hold works here. Small keeps the title and
the value of each row. Medium and large add the picture and the second line.

Give it as many rows as large can show, about seven. Each size shows the ones that fit.
