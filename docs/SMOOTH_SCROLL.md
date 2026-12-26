# Smooth scroll

A mouse wheel moves a page in jumps. Smooth scroll makes one movement of them, and lets you choose how it comes to rest:
softly, firmly, slowly, on a spring, or exactly at the parts of your page. It suits a page that tells a story, such as
the front page of a hotel or a product. In an admin panel or a long table people want to arrive at once, so leave it out
there.

```html
<html data-smooth-scroll="glide">
```

```js
import { smoothScroll } from "@abgin/ui/smooth-scroll";

smoothScroll.mount(document.documentElement);
// or let @abgin/ui/auto mount it wherever the attribute is, now and later
```

Nothing happens without the attribute. It works on `<html>` for the page, and on any box that scrolls up and down.

## Five ways to stop

| Value | How it stops | Rests after |
|---|---|---|
| `glide` | Slows down softly, like a boat that reaches the shore | 0.9 s |
| `brake` | Goes at an even speed and stops firmly | 0.55 s |
| `float` | Comes to rest slowly, like something in water | 2 s |
| `spring` | Goes a little too far and comes back | 1.15 s |
| `magnet` | Glides, and rests at the parts you name when one is near | 0.9 s |
| empty | The calm spring of the style: Standard glides, Jelly and Clay come back a little, Skeuo is short | 0.6 to 1 s |

Wheel steps that follow each other add up, so three of them go three times as far in one movement.

## Settings

They stand next to `data-smooth-scroll`, and you can change them at any time.

| Attribute | What it does | Without it |
|---|---|---|
| `data-smooth-scroll` | Turns it on, and says how it stops. `off` turns it off, also for a part inside | off |
| `data-scroll-speed` | How far a step of the wheel goes: `2` is twice as far | `1` |
| `data-scroll-length` | The seconds from one step until the page rests | the one of the stop |
| `data-scroll-threshold` | A movement whose first step is smaller, in px, is a touchpad and stays with the browser | `30` |
| `data-scroll-rest` | Where the magnet rests: the ids of the parts, or the attribute on the parts themselves | nowhere |

## Stop at a part of the page

**The magnet** takes the ids of your parts. When the hand rests, the page goes on to the nearest one in its direction,
or back to one it only just passed. Nearest means within two fifths of what one sees, so a part is never a trap: one
step of the wheel leaves it.

```html
<html data-smooth-scroll="magnet" data-scroll-rest="rooms kitchen garden">
  <section id="rooms">…</section>
  <section id="kitchen">…</section>
  <section id="garden">…</section>
</html>
```

Without ids, write `data-scroll-rest` on each part.

**A link** to a part moves there in the same way, with every stop. The address, the history and the focus are the
browser's.

```html
<a href="#garden">The garden</a>
```

**A script** does the same with `smoothScrollTo`, which takes an id or an element. Where smooth scroll is off, the
browser goes there at once.

```js
import { smoothScrollTo } from "@abgin/ui/smooth-scroll";

smoothScrollTo("garden");
```

A bar that stays at the top would cover the headline of the part. Give it room with `scroll-padding-top` on the page, or
`scroll-margin-top` on the part:

```css
html {
  scroll-padding-top: 5rem;
}
```

## What stays with the browser

The page's own scroll does the moving. Sticky parts, the scrollbar, scroll-driven animations and finding a word in the
page work as before, and `scrollend` comes once, when the page rests.

| What you do | What happens |
|---|---|
| Swipe on a phone or a touchpad | The browser scrolls. It is smooth there already |
| Use the arrow keys, Page Down, Home, End or the scrollbar | The browser scrolls. A movement that is on its way stops |
| Press anywhere while the page moves | It stops there |
| Turn the wheel over a list, a text field or a map that scrolls itself | That one scrolls. It is not smooth, unless it has the attribute too |
| Zoom with Ctrl and the wheel | The browser zooms |

## Accessibility

- People who ask their system for less motion get the browser's own scroll. So does a part with
  `data-motion="reduced"`.
- Keep `data-scroll-speed` near 1. People know how far a step of their wheel goes.
- The magnet is for parts about as tall as the screen. In a long text it would move the line people read.

## The curve by itself

`createScrollMotion(SCROLL_STOPS.spring)` is the movement without a page: `aim(to)`, `step(seconds)` and `at`. Use it to
draw the curve of a stop, or to move something of your own in the same way.
