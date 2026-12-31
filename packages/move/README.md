# @abgin/move

Objects that people move and resize freely inside an area, with a mouse, a finger, a pen or the keyboard, built on
[Abgin](https://abgin.dev/). For desks, boards, dashboards your users arrange, and windows inside a
page. The objects are ordinary Abgin components, so they take the style and the theme of your page.

The package is new, and names may still change.

```sh
npm install @abgin/css @abgin/core @abgin/ui @abgin/move
```

This package is also part of [`@abgin/abgin`](https://www.npmjs.com/package/@abgin/abgin), which has
all of Abgin in one install. There it is `@abgin/abgin/move`.

```css
@import "@abgin/css";
@import "@abgin/move/move.css";
```

```html
<div class="move-area" id="desk" data-move-overlap="settle">
  <article class="card" data-move="notes" aria-label="Notes" tabindex="0" style="--ab-move-x: 2rem; --ab-move-y: 1rem">…</article>
  <article class="card" data-move="todo" aria-label="To do" tabindex="0">…</article>
</div>
```

```js
import { moveArea } from "@abgin/move";

moveArea.mount(document.getElementById("desk"));
```

`data-move-overlap` says what happens when objects meet: `overlap` (the default), `block`, `settle`, `push` or `swap`.
The arrow keys move the focused object, and Space picks it.

## Parts

The engine is all a page needs. Each other ability is a part of its own, mounted on the same area, so your bundle holds
only the ones you import.

| Import | What it adds |
|---|---|
| `@abgin/move/resize` | Sides and corners to pull, and Alt with the arrow keys |
| `@abgin/move/snap` | Snapping to edges, middles and steps |
| `@abgin/move/menu` | A right click, a long press or Shift+F10 opens your context menu |
| `@abgin/move/arrange` | Front, back, lock, align, space evenly, tidy up, also as a grid of tiles |
| `@abgin/move/drop` | Objects into folders and into other areas |
| `@abgin/move/history` | Undo and redo |
| `@abgin/move/layout` | Where everything is, as JSON, and back |
| `@abgin/move/window` | Windows with a title bar, halves and a dock (with `@abgin/move/window.css`) |
| `@abgin/move/snap-layouts` | A choice of layouts at the maximize button (with `@abgin/move/snap-layouts.css`) |

The package fetches and saves nothing: keep the JSON of `/layout` wherever your app keeps things.

Read [Move](https://abgin.dev/docs/move/) for every part: areas and objects,
resizing and snapping, menus, dropping, history and saving, windows, and the keys and words for people who don't use a
pointer.

## Your words

Every word an area says, on the screen or to a screen reader, is English by default. Give your own:

```js
import { setMoveWords } from "@abgin/move";

setMoveWords(document, {
  picked: (name) => `${name} gewählt.`,
  list: (names) => new Intl.ListFormat("de").format(names),
});
```

The windows have a dock of their own. To use yours, put an [app dock](https://abgin.dev/docs/components/dock/) in the area and name
it there: `data-move-dock="apps"`. An icon stands for the window whose `data-move` is its `value`. Its marks follow the
window, a press shows, raises or minimizes it, and a window without an icon gets one while it is open, unless it
has `data-move-dock="none"`.

The top of a window is the [window bar](https://abgin.dev/docs/components/window-bar/) of `@abgin/css`, so load
`@abgin/css/components/window-bar.css` too. It has a layout as on a Mac and one as on Windows, and Move adds the buttons,
or uses the ones you write in it.

With a class prefix (`ab-`), the scripts write and find prefixed classes, as `@abgin/ui` does; prefix the two
stylesheets with the same build step as Abgin's.
