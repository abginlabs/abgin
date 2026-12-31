# Mockup

Use a mockup to show how something looks on a device: your website on a phone, a tablet and a laptop, your app on a
landing page, a few lines of code in a window. It draws the device around whatever you put in.

**Any screen.** It is as wide as its place, on a phone too, and never larger than the real device.

**The real size.** The screen has the width of the real device, and the whole device shrinks to the room it has. So a
page in an `<iframe>` shows its true mobile view, not a squeezed desktop.

**No script, no pictures.** Everything is CSS, in one optional file.

```html
<div class="mockup mockup-phone">
  <iframe class="mockup-screen" src="/shop" title="The shop on a phone" loading="lazy"></iframe>
</div>
```

[Try it in the playground](../../examples/documentation/playground.html?component=mockup), with every device and every
setting. The [code example](../../examples/documentation/code.html#mockup) shows a preview in a window and on a phone.

## Classes

Element: a `<div>` around the content, or around an `<iframe>`. JavaScript: none.

| Class | Meaning |
|---|---|
| `mockup` | Base class, always with one of the five devices |
| `mockup-phone` | A phone with a long camera |
| `mockup-tablet` | A tablet |
| `mockup-laptop` | A laptop, with the edge of its keyboard |
| `mockup-window` | A window of a computer |
| `mockup-browser` | A window with an address |
| `mockup-hole` | On a phone: a small round camera, and corners that are less round |
| `mockup-long` | On a tablet: a longer screen |
| `mockup-signs` | On a window or a browser: put away, fill and close, at the end of the bar, in place of three dots at its start |
| `mockup-landscape` | A phone or a tablet on its side |
| `mockup-bare` | The screen alone, with no frame |
| `mockup-full` | On a phone: the content goes under the camera, such as a photo |
| `mockup-fit` | The whole device is never taller than the window. `--ab-mockup-room` is what stays free over and under it |
| `mockup-desktop` | On a window or a browser: the page inside is 1280 by 800 and is drawn smaller |
| `mockup-silver` | A silver frame |
| `mockup-material` | A frame of the page's style: clay in Clay, glass in Glass |
| `mockup-screen` | What the device shows: an `<iframe>`, a `<div>`, an `<img>` or a `<video>`. Exactly one |
| `mockup-status` | Optional, after the screen of a phone or a tablet: the time you write in it, the signs, and the line at the foot |
| `mockup-bar` | Before the screen of a window or a browser: its bar, with the buttons |
| `mockup-title` | In the bar: the name of the window |
| `mockup-address` | In the bar: the address of the page |

## The size of each screen

| Device | Width and height | On its side |
|---|---|---|
| `mockup-phone` | 402 × 874 | 874 × 402 |
| `mockup-phone mockup-hole` | 412 × 915 | 915 × 412 |
| `mockup-tablet` | 820 × 1180 | 1180 × 820 |
| `mockup-tablet mockup-long` | 800 × 1280 | 1280 × 800 |
| `mockup-laptop` | 1280 × 800 | |
| `mockup-window` or `mockup-browser` with `mockup-desktop` | 1280 × 800 | |

For another device, write its size as two numbers:

```html
<div class="mockup mockup-phone mockup-hole" style="--ab-mockup-width: 360; --ab-mockup-height: 780">…</div>
```

A phone keeps the strip beside its camera free, as a browser does. The strip has the color of `--ab-mockup-page`: give
it the color of the page inside.

### Room for the camera

With `mockup-full` the content runs under the camera. `--ab-mockup-camera` is how far the camera comes down, in pixels
of the page inside: 48 on a phone, 38 with `mockup-hole`, and 0 wherever nothing covers the content. On its side it is
the same distance from the start. Content in a `<div>` reads it from CSS:

```css
.my-title { padding-block-start: var(--ab-mockup-camera, 0px); }
```

A page in an `<iframe>` can't see it, because CSS stops at the frame. Where both pages are yours, hand it over:

```js
const frame = document.querySelector("iframe.mockup-screen");
const hand = () => {
  const room = getComputedStyle(frame).getPropertyValue("--ab-mockup-camera");
  frame.contentDocument?.documentElement.style.setProperty("--ab-mockup-camera", room);
};
frame.addEventListener("load", hand);
hand();
```

One line in that page then fits a real phone, which tells the room by itself, and the drawn one:

```css
header { padding-block-start: max(env(safe-area-inset-top), var(--ab-mockup-camera, 0px)); }
```

## What to put in it

- **An `<iframe>`** has a window of its own. Media queries in that page see the width of the device.
- **A `<div>`** holds content of your own page. Its container queries see the device, but its media queries see your
  page.
- **A picture** fills the screen.

Some websites forbid others to show them in a frame. Use a picture of those.

## How it moves

| Moment | What you see |
|---|---|
| Its place gets wider or narrower | The device grows or shrinks with it, and what is inside keeps its layout |
| Scrolling over the screen | The content moves under the camera and the status bar |

Nothing moves by itself, so there is nothing to turn off for people who ask for less motion.

## Customize it

| Token | Default | What it changes |
|---|---|---|
| `--ab-mockup-size` | as wide as its place | How wide it is, such as `16rem` or `50%` |
| `--ab-mockup-room` | twice `--ab-gap-page` | With `mockup-fit`: how much of the window stays free |
| `--ab-mockup-camera` | set by the phone | Read it, don't set it: with `mockup-full`, how far the camera comes down |
| `--ab-mockup-width`, `--ab-mockup-height` | see the table above | The screen, in its own pixels. Numbers without a unit |
| `--ab-mockup-page` | `--ab-color-base-100` | The color around the camera and behind the content |
| `--ab-mockup-body` | a dark gray | The frame |
| `--ab-mockup-glass` | nearly black | The edge between the frame and the screen, and the camera, which stays black with `mockup-material` |
| `--ab-mockup-bezel` | 8 on a phone | How wide that edge is, in pixels of the device |
| `--ab-mockup-rim` | 6 on a phone | How wide the frame around it is |
| `--ab-mockup-corner` | 58 on a phone | How round the screen is |
| `--ab-mockup-shadow` | a soft shadow | What lifts it off the page |

## Do and don't

| Do | Don't |
|---|---|
| Show a page at the width of the device in an `<iframe>`, with `loading="lazy"`. | Put many live pages on one page. Each one loads whole, so use pictures for a long row. |
| Let the content decide how tall a window is. | Use a window mockup for a window people should move or close. That is [Move](../move/windows.md). |

## Accessibility

- Give an `<iframe>` a `title` that says what it shows, and a picture an `alt`.
- For decoration, put `inert` on the screen. The keyboard and screen readers then skip what is inside.
- A `<div>` that scrolls and has nothing to press can't be reached with the keyboard. Give it `tabindex="0"`,
  `role="region"` and an `aria-label`. The focus ring goes around the whole device.
- The status bar is a picture: write `aria-hidden="true"` on it.
- The buttons of a window are drawn, and nobody can press them.

## Direction

A device looks the same in both directions. In right-to-left pages the bar of a window turns round: the dots stand on
the right, and the signs on the left.

## Standard and glass

A window and a browser are cards with a bar, in the material of the page's style. The devices are dark or silver in
every style, and `mockup-material` makes them of the style itself: a pane of glass, a soft piece of clay, a plate of
metal.

The glass part is `@abgin/abgin/styles/glass/mockup.css`. Load it next to `@abgin/abgin/styles/glass.css`; without it the frame is
a plain card.
