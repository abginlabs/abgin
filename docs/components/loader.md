# Page loader

Use it when a page needs a moment before it looks right: large pictures, a portfolio, an app that starts slowly. A cover
with your logo stands on top of the page, and opens when everything is there.

**Any screen.** A page that is ready at once needs none. The cover then only fades, in a fifth of a second.

```html
<body>
  <div class="loader" role="status">
    <img class="loader-breathe" src="/logo.svg" alt="Loading" width="96" height="96" />
  </div>

  <div id="app">…</div>
</body>
```

```js
import { loader } from "@abgin/ui/loader";

loader.mount(document.querySelector(".loader"));
// or let @abgin/ui/auto mount it
```

Put it first in the body, above the element of your app, so no framework has to start before it is seen. Load its
stylesheet with a `<link>` in the head, not from a script.

[Try it in the playground](../../examples/documentation/playground.html?component=loader), with every opening. The
[task feedback example](../../examples/documentation/feedback.html#loader) has one over a card.

## Classes

Element: `<div role="status">`. JavaScript: `@abgin/ui/loader` opens it. Without it the loader opens after ten seconds.

| Class | Meaning |
|---|---|
| `loader` | Base class. It opens like a curtain, with a second layer behind it |
| `loader-fade` `loader-doors` `loader-iris` `loader-stairs` `loader-wave` `loader-tiles` `loader-through` | Another way to open |
| `loader-breathe` | On the logo: it grows and shrinks a little |
| `loader-draw` | On an `<svg>` with strokes: its lines draw themselves |
| `loader-fill` | On the logo: it fills from the bottom as the page comes |
| `loader-percent` | On an empty `<span>`: the percent as a number |
| `loader-inside` | Covers the box it stands in, not the page |

Anything can stand in the middle: a logo, a [spinner](spinner.md), a sentence, your own animation. A `<progress>` in the
loader shows the percent by itself. `loader-through` opens through the shape of the first `<img>` or `<svg>` in it, which
should be one color on nothing.

## What it waits for

1. The page with its styles and scripts, and the fonts.
2. All pictures, but not those with `loading="lazy"`.
3. Something to see. An app that a script builds is empty at first.
4. What your app asks for:

```js
import { loaderWait } from "@abgin/ui/loader";

loaderWait(fetch("/api/orders"));
```

It goes on when that is done, whether it went well or not. An app without modules can write `data-loader-wait` on the
loader, and send the event `abgin:ready` on the document when it is ready.

It never waits longer than `--ab-loader-most`. A picture that doesn't come can't lock people out, and neither can a
script that fails.

## Settings

| Attribute | Meaning |
|---|---|
| `data-loader-once` | Only on the first page people open in a tab |
| `data-loader-least="1200"` | The shortest time it is seen, in milliseconds. For an intro that has to play to its end |
| `data-loader-wait` | It stays closed until the event `abgin:ready` |

## Close it again

An app that changes its page without loading a new one can cover the change:

```js
import { loaderClose, loaderOpen } from "@abgin/ui/loader";

await loaderClose(cover);
await showNextPage();
await loaderOpen(cover);
```

The loader sends `abgin:loader` when it starts to open and when it has covered the page again. `event.detail.open` says
which. It is a good moment to start the first motion of your page.

## Over one part of the page

```html
<section class="card">
  …
  <div class="loader loader-inside loader-fade" role="status">
    <span class="spinner spinner-lg" role="img" aria-label="Loading"></span>
  </div>
</section>
```

It waits for the pictures in that box. `loaderWait(promise, element)` lets this one wait for more, and not the one of the
page.

## How it moves

| Moment | What you see |
|---|---|
| It opens | The logo leaves, the cover goes up like a curtain, and a layer in the main color follows it |
| The same with `loader-fade` | The cover melts away |
| `loader-doors` | Two halves go to the sides |
| `loader-iris` | A round hole opens where the logo was |
| `loader-stairs` | Columns go up, one after the other |
| `loader-wave` | The cover is pulled up, and its edge hangs behind like water |
| `loader-tiles` | Tiles turn and shrink, from one corner to the other |
| `loader-through` | The logo becomes a window, and grows until you are through |
| It closes again | The same way back |

With reduced motion it only fades.

## Customize it

| Token | Default | What it changes |
|---|---|---|
| `--ab-loader-color` | the color of the page | The cover |
| `--ab-loader-content` | the color of the text | What stands in the middle |
| `--ab-loader-layer` | the primary color | The second layer of the curtain, and the ring of the iris |
| `--ab-loader-time` | about 1.1 s | How long it takes to open |
| `--ab-loader-most` | `10s` | The longest wait |
| `--ab-loader-value` | from the script | How much has come, from 0 to 1, for a drawing of your own |
| `--ab-loader-logo` | the logo in it | For `loader-through`: another picture for the hole, as `url(…)` |

## Do and don't

| Do | Don't |
|---|---|
| Give pictures far down the page `loading="lazy"`, so nobody waits for them. | Make people wait for a video or for the pictures of a whole gallery. |
| Keep the logo small, or write its SVG into the page, so it is there at once. | Put a heavy animation in it. It has to load as well. |
| Use one opening for the whole website. | Show it on every page of a fast website. `data-loader-once` is enough there. |

## Accessibility

- `role="status"` and the text of the logo tell a screen reader that the page loads.
- The Tab key waits while the page is covered, so nobody lands on something they can't see.
- With reduced motion nothing travels and the logo stays where it is.

## Search engines

The page under the cover is drawn all the time. A search engine reads it as always, and the time to the largest picture
(LCP) stays the same.

## Direction

In right-to-left pages the stairs and the tiles start at the other side, and the tiles turn the other way.

## Standard and glass

The cover takes the colors of the theme. It is never made of glass: what is behind it isn't ready to be seen.
