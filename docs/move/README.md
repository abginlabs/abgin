# Move

Objects that people move and resize freely inside an area, with a mouse, a finger, a pen or the keyboard. Think of a
desk of icons, a board of notes, a dashboard whose cards each person puts where they like, or windows inside a web app.
`@abgin/move` does that for you.

> The package is new, and names may still change.

```html
<div class="move-area" id="desk" aria-label="Desk" data-move-overlap="settle" style="block-size: 22rem">
  <article class="card" data-move="notes" aria-label="Notes" style="--ab-move-x: 1rem; --ab-move-y: 1rem; inline-size: 12rem">
    <div class="card-body"><h3 class="card-title">Notes</h3><p>Call the printer.</p></div>
  </article>
  <article class="card" data-move="todo" aria-label="To do" style="--ab-move-x: 15rem; --ab-move-y: 1rem; inline-size: 12rem">
    <div class="card-body"><h3 class="card-title">To do</h3><p>Send the invoice.</p></div>
  </article>
  <article class="card" data-move="photo" aria-label="Photo" style="--ab-move-x: 1rem; --ab-move-y: 10rem; inline-size: 12rem">
    <div class="card-body"><h3 class="card-title">Photo</h3><p>The view from the office.</p></div>
  </article>
</div>
```

```js
import { moveArea } from "@abgin/abgin/move";

moveArea.mount(document.getElementById("desk"));
```

That's a working desk. Drag a card and it moves. Let it go over another card and it lands on the nearest free place.
Tab to a card and the arrow keys move it.

- `move-area` is the area. Objects stay inside it, and it needs a height.
- `data-move` makes an element an object and gives it a name. Events and saved layouts know it by that name.
- `aria-label` is the name a screen reader says, as in "Notes moved to 24, 16."
- `--ab-move-x` and `--ab-move-y` are where it stands, from the start and the top of the area. It stands there before
  any script runs.
- `data-move-overlap` says what happens when objects meet. See [Areas and objects](areas.md).

The objects are your own elements: an Abgin card, a tile, anything. They keep the style and the theme of the page.

## When to use it

Use it when the place of a thing is up to the person: a desk, a board, a layout they arrange and come back to.

Don't use it for a list in an order, a form, or the layout of a page. A list that people sort by dragging is still a
list: people expect the rest to close up, and a free place means nothing there. Move would only get in the way.

On a small phone a free layout is often the wrong choice too. See [On a small screen](#on-a-small-screen).

## Install

```sh
npm install @abgin/abgin
```

```css
@import "@abgin/abgin/css";
@import "@abgin/abgin/move/move.css";
```

`move.css` places the objects and draws what Move shows: a lifted object, a picked one, a guide line. It has no colors
of its own; they come from your theme. Windows need a second sheet, `@abgin/abgin/move/window.css`.

## Parts

The engine moves, picks, layers and locks objects, and does the five rules. Everything else is a part of its own,
mounted on the same area, so your bundle holds only the parts you import.

```js
import { moveArea } from "@abgin/abgin/move";
import { moveResize } from "@abgin/abgin/move/resize";
import { moveSnap } from "@abgin/abgin/move/snap";

const desk = document.getElementById("desk");
moveArea.mount(desk);
moveResize.mount(desk);
moveSnap.mount(desk);
```

A part mounts the engine by itself if it isn't mounted yet. `unmount` takes everything away again, and the objects stay
where they stood.

The sizes are what each part adds to the engine, minified and compressed with Brotli. The engine itself is about 9 kB,
or 11 kB with what it takes from `@abgin/core` and `@abgin/ui`. A page that already uses Abgin has most of that.

| Import | What it adds | Size |
|---|---|---|
| `@abgin/move` | The engine: moving, picking, layers, locks, the five rules, the keyboard | 9 kB |
| `@abgin/abgin/move/resize` | Sides and corners to pull, and Alt with the arrow keys. [Resize and snap](resize-and-snap.md) | 2.5 kB |
| `@abgin/abgin/move/snap` | Snapping to edges, middles and steps. [Resize and snap](resize-and-snap.md) | 1.1 kB |
| `@abgin/abgin/move/menu` | Your context menu on a right click, a long press or Shift+F10. [Menus](menu.md) | 0.7 kB, and 4 kB for the context menu of `@abgin/ui` if the page has none |
| `@abgin/abgin/move/arrange` | Front, back, lock, align, space evenly, tidy up, also as [a grid of tiles](areas.md#a-grid-of-tiles). [Menus](menu.md) | 2.9 kB |
| `@abgin/abgin/move/drop` | Objects into folders and into other areas. [Dropping](drop.md) | 2.3 kB |
| `@abgin/abgin/move/layout` | Where everything is, as JSON, and back. [History and saving](history-and-saving.md) | 1.6 kB |
| `@abgin/abgin/move/history` | Undo and redo, with `/layout` inside. [History and saving](history-and-saving.md) | 2.5 kB |
| `@abgin/abgin/move/window` | Windows with a title bar, halves and a dock. [Windows](windows.md) | 6.4 kB, with the toolbar of `@abgin/ui` for the dock |
| `@abgin/abgin/move/snap-layouts` | A choice of layouts at the maximize button, with `/window` inside. [Windows](windows.md#snap-layouts) | 3.4 kB more |
| `@abgin/abgin/move/move.css` | The look of the area and its objects | 1.3 kB |
| `@abgin/abgin/move/window.css` | The look of windows and the dock | 0.6 kB |
| `@abgin/abgin/move/snap-layouts.css` | The look of the snap layouts | 0.7 kB |

Move fetches nothing and saves nothing. Your app keeps the layout wherever it keeps things.

## What to know before you start

- Places are CSS pixels inside the area, from its start and its top. In right-to-left text the start is the right.
- Objects never leave their area by a drag, unless you use [dropping](drop.md).
- Touch was tested with an emulated finger in Chromium, Firefox and WebKit, not on a real phone. Try it on yours.
- Every word Move says can be yours. See [Keyboard and access](keyboard-and-access.md).

## On a small screen

A desk that is wider than the phone is hard to use. Often a plain list of the same objects is better: unmount Move and
take the class away, and the objects are ordinary elements in the order they are in the page.

```html
<div class="move-area" id="board" aria-label="Board" style="block-size: 20rem">
  <article class="card" data-move="plan" aria-label="Plan" style="--ab-move-x: 1rem; --ab-move-y: 1rem; inline-size: 12rem">
    <div class="card-body"><h3 class="card-title">Plan</h3></div>
  </article>
  <article class="card" data-move="notes" aria-label="Notes" style="--ab-move-x: 15rem; --ab-move-y: 1rem; inline-size: 12rem">
    <div class="card-body"><h3 class="card-title">Notes</h3></div>
  </article>
</div>
```

```js
import { moveArea } from "@abgin/abgin/move";

const board = document.getElementById("board");
const small = matchMedia("(width < 40rem)");

function follow() {
  if (small.matches) {
    moveArea.unmount(board);
    board.classList.remove("move-area");
  } else {
    board.classList.add("move-area");
    moveArea.mount(board);
  }
}

small.addEventListener("change", follow);
follow();
```

Unmounted, the objects lose everything Move gave them and keep what you wrote. Their places stay in `--ab-move-x` and
`--ab-move-y`, so they come back to them on a wider screen. Unmount every part you mounted, not only the engine.
