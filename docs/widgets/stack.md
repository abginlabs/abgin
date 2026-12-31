# Stacks

Several widgets in the place of one. People swipe sideways, and the next widget slides over the one before. Read
[Widgets](README.md) first for how to load them.

```html
<section class="carousel widget-stack widget-m" aria-roledescription="carousel" aria-label="The shop">
  <div class="carousel-track" tabindex="0">
    <div class="carousel-item" id="shop-1" role="group" aria-label="1 of 2">
      <article class="card widget widget-trend" data-surface="bar">…</article>
    </div>
    <div class="carousel-item" id="shop-2" role="group" aria-label="2 of 2">
      <article class="card widget widget-goal" data-surface="bar">…</article>
    </div>
  </div>
  <nav class="page-control" aria-label="The shop">
    <a class="page-control-dot" href="#shop-1" aria-label="1 of 2" aria-current="true"></a>
    <a class="page-control-dot" href="#shop-2" aria-label="2 of 2"></a>
  </nav>
</section>
```

It is Abgin's [carousel](../components/carousel.md) with its [page control](../components/page-control.md):

```css
@import "@abgin/abgin/css/components/carousel.css";
@import "@abgin/abgin/css/components/page-control.css";
@import "@abgin/abgin/widgets/stack.css";
```

Give the size, such as `widget-m`, to the stack. All widgets in it are as large as the stack.

Three or four widgets are enough, and they should belong together: the numbers of one shop, not everything there is. Put
the most important one first, because many people never swipe.

## Its scripts

A finger, a trackpad, the arrow keys and the dots work without a script. Two small ones make it complete:

```js
import { pageControl } from "@abgin/abgin";
import { start } from "@abgin/abgin/widgets";
import { stack } from "@abgin/abgin/widgets/stack";

// Lights the dot of the widget on show. start() of @abgin/abgin does it too.
for (const dots of document.querySelectorAll(".page-control")) pageControl.mount(dots);
// Lets a mouse pull the widgets, as a finger does.
start(stack);
```

A pull never presses what is under the pointer, so the widgets can be [links](README.md#a-whole-widget-as-a-link).

## Around it

The dots lie in the space under the stack, so it lines up with the widgets beside it. Leave at least 1rem there.

| Variable | What it changes |
|---|---|
| `--ab-stack-room` | How far the shadow of a widget may reach at its sides: 2rem, and 1rem on a phone. On a narrow screen, make it no larger than the margin of the page |

Someone who asks for less motion sees the widgets move side by side, and nothing slides over anything. So does a browser that
can't tie a motion to the scrolling. From right to left, the stack begins at the right.
