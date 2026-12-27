# Back to top

Use it on a long page that people read from the top to the end: an article, a guide, a shop with many rows. A small
button waits in the corner and brings them back up, and it can show how far they have read.

**Any screen,** but only on long pages. On a page of fewer than about four screens people are faster with their own scroll. One button
is enough. In an app with its own bar at the top, a tap on that bar is what people know from their phone.

```html
<div class="to-top to-top-ring">
  <a class="btn btn-circle btn-xl" href="#top" aria-label="Back to top"><svg …></svg></a>
</div>
```

```js
import { toTop } from "@abgin/ui/to-top";

toTop.mount(document.querySelector(".to-top"));
// or let @abgin/ui/auto mount it, now and later
```

It can stand anywhere in the page. `#top` is the top of every page, so you need no element with that id.

[Try it in the playground](../../examples/documentation/playground.html?component=to-top), with every motion. The
[navigation example](../../examples/documentation/navigation.html#to-top) has one in a box that scrolls.

## Classes

Element: a `<div>` around an `<a>` that is a [button](button.md). JavaScript: `@abgin/ui/to-top` lets it come and
go. Without it the button is always there.

| Class | Meaning |
|---|---|
| `to-top` | Base class. The button shows after one screen, in the bottom corner at the end, and rises |
| `to-top-pop` `to-top-roll` `to-top-flip` `to-top-drop` `to-top-launch` | Another way to come and go |
| `to-top-ring` | A ring around the button fills as people read on |
| `to-top-number` | The percent under the arrow. For a button of `btn-lg` or `btn-xl` |
| `to-top-level` | A level rises in the button |
| `to-top-center` `to-top-start` | In the middle of the bottom edge, or in the corner at the start |
| `to-top-inside` | In a box that scrolls, as the last thing in it |
| `to-top-read` | On an article: the percent is the one of the article, not of the page |

The button brings its own color, size and shape: `btn-primary`, `btn-lg`, `btn-circle`. With words in it, use `btn-pill`
and leave out the `aria-label`.

## Where it goes

The address of the link says it. `href="#rooms"` goes to the part with the id `rooms`, and the label should say so:
"Back to the rooms". A bar that stays at the top would cover the headline there, so give the page a
`scroll-padding-top`.

While the pointer or the keyboard is on the button, the page scrolls there smoothly. With
[smooth scroll](../SMOOTH_SCROLL.md) on the page it moves with the stop you chose.

## When it shows

After one screen. Three other ways:

```html
<!-- after a distance -->
<div class="to-top" style="--ab-to-top-after: 25rem">…</div>

<!-- when a part is gone -->
<section data-to-top-from>The large picture at the top</section>

<!-- only on the way up -->
<div class="to-top" data-to-top="up">…</div>
```

One part of the page can have `data-to-top-from`, and one can have `to-top-read`. Set these before the script mounts the
button; `data-to-top` can change at any time.

## In a box

A list or a panel that scrolls by itself can have one too. Put it last in the box:

```html
<div class="card" tabindex="0" role="region" aria-label="Orders" style="overflow-y: auto">
  …
  <div class="to-top to-top-inside">
    <a class="btn btn-circle" href="#top" aria-label="Back to the first order"><svg …></svg></a>
  </div>
</div>
```

The script scrolls the box and nothing else. A link alone would move the page around the box as well. An address such as
`#order-20` goes to that part of the box.

## How it moves

| Moment | What you see |
|---|---|
| It comes, and it goes | It rises like something in water, on the spring of the style, and sinks again |
| The same with `to-top-pop` | It grows from a dot, a little too large at first, and shrinks to a dot |
| `to-top-roll` | It rolls in from the edge like a wheel, and rolls away |
| `to-top-flip` | It turns over like a coin, and turns its back |
| `to-top-drop` | It falls in like a ball and bounces twice, then falls out of the bottom |
| `to-top-launch` | It flies in from below. To go it ducks, stretches and leaves through the top |
| The page scrolls | The ring, the number or the level follows at once |

It turns round where it is when people change their mind. With reduced motion the button fades and nothing travels.

## Customize it

| Token | Default | What it changes |
|---|---|---|
| `--ab-to-top-after` | one screen, `10rem` in a box | How far people scroll before it shows |
| `--ab-to-top-color` | the primary color, or the color of the words on a colored button | The ring and the level |
| `--ab-to-top-ring` | 3px | How thick the ring is, and its distance from the edge |
| `--ab-to-top-margin` | 1.25rem | Its distance from the side |
| `--ab-to-top-bottom` | 1.25rem | Its distance from the bottom |
| `--ab-to-top-shadow` | the third elevation | The shadow under it |

A [floating action button](fab.md) in the same corner and a fixed [tab bar](tabbar.md) keep their place, and this button
stands above them.

## Do and don't

| Do | Don't |
|---|---|
| Keep it small, and in the corner where people look for it. | Put one after every section. |
| Say where it goes: "Back to top", "Back to the rooms". | Make it the loudest button of the page. It is a help, not the main action. |
| Choose one motion for the whole website. | Use it for "Next page" or a chat. Those are other buttons. |

## Accessibility

- It is a link, so Enter works, and it goes to the top without a script too.
- Out of sight it is gone for the keyboard and for a screen reader too.
- After a press the next Tab starts at the top of the page. In a box the focus stays with the box.
- The percent is for the eye only. A screen reader has its own way to say how far one has read.

## Direction

In right-to-left pages it stands in the bottom left corner, `to-top-start` is on the right, and `to-top-roll` rolls in
from its own edge and turns the other way. The ring always fills clockwise, as the [meter](meter.md) does.

## Older browsers

The percent follows the scroll with scroll-driven animations, so it needs no script: Chrome and Edge 115, Safari 26,
Firefox 159. In an older browser the button comes and goes in the same way, without a percent.

## Standard and glass

The button takes the look of the style. In glass it is a small pane of its own that blurs what goes by under it.
