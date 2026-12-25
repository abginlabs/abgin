# Inbox

Messages or approvals that wait for an answer. Read [Widgets](README.md) first for how to load it. It needs no script.

```html
<article class="card widget widget-m widget-inbox" data-surface="bar">
  <div class="widget-body">
    <h3 class="widget-title">Inbox</h3>
    <p class="widget-value">12</p>
    <div class="avatar-group" aria-hidden="true">
      <span class="avatar">MR</span><span class="avatar">JK</span><span class="avatar">+10</span>
    </div>
    <p class="widget-note">3 new</p>
    <ul class="list list-plain list-xs widget-detail widget-rows">
      <li class="list-item" data-new>
        <span class="list-leading"><span class="avatar" aria-hidden="true">MR</span></span>
        <span class="list-content">
          <span class="list-title">Mina Rahimi<span class="visually-hidden">, new</span></span>
          <span class="list-subtitle">Can you approve the budget?</span>
        </span>
        <time class="list-trailing">9:42</time>
      </li>
    </ul>
  </div>
</article>
```

Small is the number and the faces of who asks. Medium and large also show the messages, as Abgin's
[list](../components/list.md). To open one, make the row a link: `<li><a class="list-item" href="…">`.

`data-new` on a row makes it bold, with a dot. A screen reader doesn't see that, so add ", new" to the name in words.
