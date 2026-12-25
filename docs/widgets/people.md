# People

The faces of a team, and who is here now. Read [Widgets](README.md) first for how to load it. It needs no script.

```html
<article class="card widget widget-m widget-people" data-surface="bar">
  <div class="widget-body">
    <h3 class="widget-title">Team</h3>
    <ul class="widget-rows">
      <li>
        <span class="indicator indicator-circle indicator-bottom">
          <span class="avatar avatar-primary" aria-hidden="true">MR</span>
          <span class="indicator-item indicator-success"></span>
        </span>
        <b>Mina<span class="visually-hidden">, here now</span></b>
        <small>Design</small>
      </li>
    </ul>
  </div>
</article>
```

Each face is Abgin's [avatar](../components/avatar.md), with a photo or initials, and an
[indicator](../components/indicator.md) for who is here. A screen reader doesn't see the dot, so say it in words too.

Small shows four faces, medium says who they are and what they do, and large has room for nine.
