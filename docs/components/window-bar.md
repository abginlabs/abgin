# Window bar

Use a window bar for the top of a window, a dialog or a panel. It has the title and only the buttons that make sense
there: minimize, maximize and close, or close alone.

**Any screen.** On a touch screen the bar and its buttons grow, so every button answers to a finger.

```html
<section class="card" aria-labelledby="notes-title">
  <header class="window-bar">
    <h2 class="window-bar-title" id="notes-title"><svg …></svg><span>Notes</span></h2>
    <div class="window-bar-buttons">
      <button type="button" class="btn btn-circle window-bar-minimize" aria-label="Minimize Notes"></button>
      <button type="button" class="btn btn-circle window-bar-maximize" aria-label="Maximize Notes"></button>
      <button type="button" class="btn btn-circle window-bar-close" aria-label="Close Notes"></button>
    </div>
  </header>
  <div class="card-body">…</div>
</section>
```

The buttons are empty: the bar draws their signs, so you need no icons. Leave out the buttons you don't need, and keep
the order minimize, maximize, close.

[Try it in the playground](../../examples/documentation/playground.html?component=window-bar), with every layout and size.
The [overlays example](../../examples/documentation/overlays.html#window-bar) has it in a dialog.

Import `@abgin/abgin/css/components/window-bar.css`, and for Glass `@abgin/abgin/styles/glass/window-bar.css`.

## Classes

Element: a `<header>` in a window, a `<div>` in a dialog, with a heading and [buttons](button.md). JavaScript: none,
except for [`auto`](#as-on-the-visitors-computer).

| Class | Meaning |
|---|---|
| `window-bar` | Base class |
| `window-bar-title` | The title. Text alone, or an icon and a `<span>`. A long one ends in three dots |
| `window-bar-tools` | Your own controls, between the title and the buttons |
| `window-bar-buttons` | The buttons of the window |
| `window-bar-minimize`, `window-bar-maximize`, `window-bar-close` | What a button does, on `btn btn-circle` |
| `window-bar-dots` | The layout with three beads at the start and the title in the middle, as on a Mac |
| `window-bar-signs` | The layout with flat keys up to the corner, as on Windows |
| `window-bar-plain` | The bar as it is by itself, where the page chose another layout |
| `window-bar-xs`, `window-bar-sm`, `window-bar-md`, `window-bar-lg`, `window-bar-xl` | How high it is; `md` is the default |

## Three layouts

The markup stays the same, and so does the order in it. Only the look changes:

| Layout | Title | Buttons |
|---|---|---|
| By itself | At the start | At the end: two flat ones, and close as a soft round button |
| `window-bar-dots` | In the middle | At the start, close first: a red, an amber and a green bead. Their signs show when people point at them |
| `window-bar-signs` | At the start | At the end: flat keys as high as the bar. Close turns red under the pointer |

To choose for the whole app, put `data-window-bar` on the page or on a part of it. A class on one bar still wins.

```html
<html data-window-bar="dots">
```

Use it on the page or on parts beside each other, not on a part inside another one.

### As on the visitor's computer

`data-window-bar="auto"` gives Mac users beads, Windows users flat keys, and everybody else the plain bar. It needs a
small script, which `start()` loads by itself:

```js
import { windowBar } from "@abgin/abgin";

windowBar.mount(document.documentElement);
```

It writes what it chose in `data-window-bar-auto`. For your own code, `windowBarLayout()` returns `"dots"`, `"signs"` or
`"plain"`. An iPad and a phone get the plain bar.

## In a dialog

A dialog, a sheet and a drawer need a title and a way out, so close alone is enough. The bar is the first thing in the
box. It has no line there, goes up to the edges, and close needs no script:

```html
<dialog class="modal" id="share" aria-labelledby="share-title" closedby="any">
  <div class="modal-box">
    <div class="window-bar">
      <h2 class="window-bar-title" id="share-title">Share the album</h2>
      <div class="window-bar-buttons">
        <button type="button" class="btn btn-circle window-bar-close" command="close" commandfor="share" aria-label="Close"></button>
      </div>
    </div>
    <p>Everyone with the link can see the 48 photos.</p>
    <div class="modal-actions">
      <button type="button" class="btn btn-primary" autofocus>Copy the link</button>
    </div>
  </div>
</dialog>
```

- In a [modal](modal.md) it is the first child of `modal-box`, in place of `modal-title`. A `modal-body` after it scrolls
  below it.
- In a [sheet](sheet.md) it stands in place of `sheet-header`, after the grabber. `@abgin/abgin/ui/sheet` lets people pull the
  sheet by it.
- In a [drawer](drawer.md) it is the first child.
- The browser gives the focus to the first button, which is close. Put `autofocus` on the button or the field people came
  for.
- A question that needs an answer (`modal-alert`) has no bar. Its buttons are the ways out.

## With windows that move

[`@abgin/abgin/move/window`](../move/windows.md) uses this bar. It adds the three buttons, moves the window by the bar, and
sets everything in the next table by itself, except `data-unsaved`.

## What a window says

| Attribute | Where | What you see |
|---|---|---|
| `data-inactive` | On the window | Another window is in front: the title is lighter, and the buttons step back until people come to them |
| `data-maximized` | On the window | The sign of maximize turns to restore. Change its name too, to "Restore Notes" |
| `data-unsaved` | On the bar | A dot after the title. In the layout with beads it stands in the close bead |
| `disabled` | On a button | A quiet button that can't be pressed. It keeps its place, so close never moves |

The dot is a picture. Say it in words too:

```html
<header class="window-bar" data-unsaved>
  <h2 class="window-bar-title"><svg …></svg><span>Notes</span><span class="visually-hidden">, not saved</span></h2>
  …
</header>
```

## Your own controls

```html
<header class="window-bar window-bar-lg">
  <h2 class="window-bar-title">Photos</h2>
  <div class="window-bar-tools">
    <button type="button" class="btn btn-ghost btn-sm">Share</button>
  </div>
  <div class="window-bar-buttons">…</div>
</header>
```

Take `window-bar-lg` when they are more than one small button. Keep them few: the free room between the title and the
buttons is where people take hold of a window.

## How it moves

| Moment | What you see |
|---|---|
| The pointer or the focus comes to the beads | All three signs fade in |
| A button is pressed | It gives way a little, as every button does |
| A window comes to the front | Its bar changes at once |

With reduced motion the signs are there at once.

## Customize it

| Token | Default | What it changes |
|---|---|---|
| `--ab-window-bar-size` | 44px | How high the bar is |
| `--ab-window-bar-button` | 28px | How large a round button is |
| `--ab-window-bar-font-size` | the small text of the theme | The title |
| `--ab-window-bar-line` | the separator color | The line below the bar. `transparent` takes it away |
| `--ab-window-bar-key-fill` | from the style | The fill of the round close button. Set it and the four below on the buttons |
| `--ab-window-bar-key-depth` | from the style | The shadows and edges of the round close button |
| `--ab-window-bar-bead-fill` | from the style | The fill of a bead. `--ab-btn-color` is its red, amber or green |
| `--ab-window-bar-bead-face` | from the style | What is painted over the fill of a bead, such as a glint |
| `--ab-window-bar-bead-depth` | from the style | The shadows and edges of a bead |

A style paints the pieces with `--ab-window-bar-key-fill` and `--ab-window-bar-key-depth` for the round close button,
and `--ab-window-bar-bead-fill`, `--ab-window-bar-bead-face` and `--ab-window-bar-bead-depth` for a bead.

## Do and don't

| Do | Don't |
|---|---|
| Show only the buttons that do something. | Add minimize to a dialog. It has nowhere to go. |
| Name each button after its window: "Close Notes". | Name three windows' buttons "Close". |
| Ask before closing work that isn't saved. | Use the beads for anything but the window. Red means close there. |
| Use one layout in the whole app. | Mix two layouts on one screen. |

## Accessibility

- The title is a heading. Name the window or the dialog by it with `aria-labelledby`.
- Every button has its name in `aria-label`. With `start()` it shows as a tooltip too.
- A bead is 14 px, but it answers in 24 px around it, and in 44 px on a touch screen, where it is also larger and always
  shows its sign.
- The beads differ by place and by sign, not only by color. When people ask for more contrast, the signs always show.
- The Tab key follows the order people see: close first with the beads. A browser that can't do that yet follows the
  order in the markup.

## Direction

In right-to-left pages the title and the buttons change sides, in every layout.

## Standard and glass

The bar has no fill of its own. It is made of the window, and one line parts it from the content. In glass the close
button is a clear disc with light at its rim, and a bead is a drop of colored glass. Jelly has drops of jelly, Skeuo has
small lamps in metal rings, and Neumorphism and Clay make the beads of their own material.
