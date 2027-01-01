# Windows

Windows inside a web app: each with a title bar to move it by, buttons to minimize, maximize and close it, halves and
corners to put it in, and a dock that lists them. `@abgin/abgin/move/window` makes an object a window. Read [Move](README.md)
first.

```html
<div class="move-area" id="workspace" aria-label="Workspace" style="block-size: 26rem">
  <section class="card" data-move="mail" data-move-window data-move-resize style="--ab-move-x: 1rem; --ab-move-y: 1rem; inline-size: 18rem">
    <header class="window-bar" data-move-handle><h2 class="window-bar-title">Mail</h2></header>
    <div class="move-window-body"><p>Three new messages.</p></div>
  </section>
  <section class="card" data-move="calendar" data-move-window data-move-resize style="--ab-move-x: 21rem; --ab-move-y: 3rem; inline-size: 18rem">
    <header class="window-bar" data-move-handle><h2 class="window-bar-title">Calendar</h2></header>
    <div class="move-window-body"><p>Lunch with Sara at one.</p></div>
  </section>
</div>
```

```js
import { moveResize } from "@abgin/abgin/move/resize";
import { moveWindows } from "@abgin/abgin/move/window";

const workspace = document.getElementById("workspace");
moveWindows.mount(workspace);
moveResize.mount(workspace);
```

Drag a window by its title. Drag it to the left or the right edge and it takes that half, to a corner and it takes that
quarter, to the top and it fills the workspace. Pull it away and it has its own size again.

Add `@abgin/abgin/move/window.css` beside `move.css`, and `@abgin/abgin/css/components/window-bar.css` for the bar. A window is an
object with `data-move-window`, and the rest is yours:

- A [window bar](../components/window-bar.md) with `data-move-handle` is the title bar. Only the bar drags the window, so the content stays free
  for reading, selecting and scrolling.
- `window-bar-title` is its title. It names the window for a screen reader, on its buttons and in the dock.
- `move-window-body` is the content. It scrolls by itself when the window is smaller than it.
- `data-move-resize` gives it sides and corners to pull. See [Resize and snap](resize-and-snap.md).

A window always overlaps the others, also on a desk whose objects settle. A press or the focus in a window makes it
the active one: it comes to the front, with a deeper shadow, and the others are quieter.

`moveWindows` mounts the engine too, if it isn't mounted yet.

## The buttons

Move adds three buttons to the bar: minimize, maximize (restore when it is maximized), and close. They are named in
`aria-label`, as in "Close Mail", and the bar draws their signs.

The bar has three layouts, and Move works with each. Put the class on one bar, or `data-window-bar` on the area or the
page:

| Layout | On one bar | On everything in a part |
|---|---|---|
| The title at the start, round buttons at the end | `window-bar` | |
| Three beads at the start, as on a Mac | `window-bar-dots` | `data-window-bar="dots"` |
| Flat keys up to the corner, as on Windows | `window-bar-signs` | `data-window-bar="signs"` |
| The one of the visitor's computer | | `data-window-bar="auto"`, with `@abgin/abgin/ui/window-bar` |

Write the buttons yourself when a window needs fewer, and Move uses them as they are:

```html
<header class="window-bar" data-move-handle>
  <h2 class="window-bar-title">Notes</h2>
  <div class="window-bar-buttons">
    <button type="button" class="btn btn-circle window-bar-close" aria-label="Close Notes"></button>
  </div>
</header>
```

An icon in the title, an `<svg>`, an `<img>` or anything with `aria-hidden="true"`, stands for the window in the dock too.

## Halves, corners and the whole

| Way | What it does |
|---|---|
| Drag the bar to the left or right edge | That half |
| Drag it to a corner | That quarter |
| Drag it to the top edge | The whole area |
| Double-click the bar, or the maximize button | The whole area, or back |
| Ctrl+Shift with the left or right arrow | The left or right half, as you see it, also in right-to-left text |
| Ctrl+Shift+Up | The whole area |
| Ctrl+Shift+Down | Back to its own place and size |

A pale shape shows where it will go while you drag. Esc while you drag goes back. The keys work in a window, not in a
field. `data-move-zones="off"` on the area turns the edges and corners off.

Windows that meet share the edge between them: pull it on one, and all that touch it follow, down to 160 pixels wide and
120 high. Each keeps its share of the room, also when the browser's window gets larger or smaller. A window pulled away
from a side of the area is a window of its own size again.

Maximized from edge to edge, a window has no round corners.

When it leaves a half or the whole, a window gets back the place and the size it had before.

## Snap layouts

`@abgin/abgin/move/snap-layouts` offers more ways to share the room. Rest on the maximize button of a window, and a small choice
opens: two halves, two thirds and one, three thirds, a half with two quarters, four quarters, and a wide middle. Press the
part this window should take. The next free part then shows the other windows as small pictures, and one press puts one
there, until the layout is full.

```html
<div class="move-area" id="studio" aria-label="Studio" style="block-size: 30rem">
  <section class="card" data-move="plan" data-move-window data-move-resize style="--ab-move-x: 1rem; --ab-move-y: 1rem; inline-size: 18rem">
    <header class="window-bar" data-move-handle><h2 class="window-bar-title">Plan</h2></header>
    <div class="move-window-body"><p>Paint the door on Saturday.</p></div>
  </section>
  <section class="card" data-move="costs" data-move-window data-move-resize style="--ab-move-x: 21rem; --ab-move-y: 3rem; inline-size: 18rem">
    <header class="window-bar" data-move-handle><h2 class="window-bar-title">Costs</h2></header>
    <div class="move-window-body"><p>Two pots of blue.</p></div>
  </section>
</div>
```

```js
import { moveSnapLayouts } from "@abgin/abgin/move/snap-layouts";

moveSnapLayouts.mount(document.getElementById("studio"));
```

Load `@abgin/abgin/move/snap-layouts.css` with it, and the [popover](../components/popover.md) of `@abgin/css`, which the choice
is.

| Way | What it does |
|---|---|
| Rest with the mouse or a pen on the maximize button | Opens the choice |
| Hold the button with a finger | Opens it too, with larger parts |
| Arrow down on the button | Opens it, and the arrows move between the parts |
| Esc, or a press beside it | Closes it, and also ends the choice of a window for the next part |

Your own layouts go in `data-move-layouts` on the area: the zones of a layout with spaces between them, and a comma after
each layout.

```html
<div class="move-area" data-move-layouts="start end, start-quarter middle end-quarter" aria-label="Desk"></div>
```

A layout is left out while the area is too small for it, so that no part is under 200 pixels wide and 160 high.

## The dock

A toolbar at the bottom of the area lists the windows. Its buttons show a window, bring it to the front, or minimize it
when it is in front already. The dock lies over the lower edge of the area and moves nothing there; only a window in a
half, a corner or the whole leaves room for it.

The minimize button sends a window to the dock, and a screen reader hears "Mail minimized." Its dock button says
"Minimized" as its description, and brings it back. The focus is then where it was in the window. From your code,
`minimizeWindow(window)` does what the button does, and `openWindow(area, window)` brings the window back.

## Opening and closing

```html
<div class="move-area" id="desk" aria-label="Desk" style="block-size: 20rem"></div>
<button type="button" class="btn btn-sm" id="open-notes">Open notes</button>
<template id="notes">
  <section class="card" data-move="notes" data-move-window style="inline-size: 16rem">
    <header class="window-bar" data-move-handle><h2 class="window-bar-title">Notes</h2></header>
    <div class="move-window-body"><p>Buy milk.</p></div>
  </section>
</template>
```

```js
import { CLOSED_EVENT, moveWindows, openWindow } from "@abgin/abgin/move/window";

const desk = document.getElementById("desk");
moveWindows.mount(desk);

const notes = document.getElementById("notes").content.firstElementChild.cloneNode(true);
document.getElementById("open-notes").addEventListener("click", (event) => {
  openWindow(desk, notes, undefined, event.currentTarget);
});

desk.addEventListener(CLOSED_EVENT, (event) => {
  console.log(`${event.detail.window.dataset.move} closed`);
});
```

`openWindow(area, window, at, opener)` puts the window in the area if it isn't there yet, brings it to the front and
gives it the focus. `at` is a place, `{ x, y }` in pixels from the start and the top of the area. Without it the window
opens a title bar below and after the one in front, so every title stays in sight. A window that closed and opens again
comes back to its last place and size. When it closes, the focus goes back to `opener`, or to whatever had it when it
opened.

The close button, `closeWindow(window)` and a `window-close` menu item first send `abgin:close` from the window. Cancel
it to keep the window open, such as to ask about changes not saved yet. Then the window fades, Move takes it out of the
page, the area sends `abgin:closed`, and a screen reader hears "Notes closed." Keep the element if you want to open it
again. With `data-move-keep` the window stays in the page and is only hidden. Use it where React or Vue owns the element:
`openWindow()` shows it again.

When the text of the title changes, the dock and the names of the buttons follow.

`setZone(window, zone)` puts a window in a half, a corner or the whole from your code, and `setZone(window, null)` puts
it back. A zone has a name, or four numbers:

| Zone | The part |
|---|---|
| `max` | All of it |
| `start`, `end` | A half |
| `start-top`, `start-bottom`, `end-top`, `end-bottom` | A quarter in a corner |
| `start-third`, `middle-third`, `end-third` | A third |
| `start-two-thirds`, `end-two-thirds` | Two thirds |
| `middle`, `start-quarter`, `end-quarter` | A wide middle, and the narrow parts beside it |
| `0 0 0.4 1` | Your own: where it starts, its top, its end and its bottom, from 0 to 1 |

After someone pulls an edge, `data-move-zone` holds the four numbers.

After every change of a window's place in this sense, the area sends `abgin:window` with `detail.window` and
`detail.state`: a zone, `normal` or `minimized`. [History](history-and-saving.md) undoes these changes, and a
[saved layout](history-and-saving.md#saving-and-loading) keeps them.

## On a small screen

In an area narrower than 600 pixels, every window fills it, and the dock switches between them. A window that opens
there opens filled.

## Reference

| Name | Kind | What it does |
|---|---|---|
| `moveWindows` | Behavior, `@abgin/abgin/move/window` | Mount it on the area. It mounts the engine too |
| `data-move-window` | Attribute, object | Makes the object a window |
| `window-bar` | Class, of [window bar](../components/window-bar.md) | The title bar. Give it `data-move-handle` |
| `window-bar-title` | Class | The title, which names the window. An icon in it is shown in the dock too |
| `move-window-body` | Class | The content, which scrolls |
| `data-move-zones` | Attribute, area | `off`: no halves or corners from a drag to an edge |
| `data-move-zone` | Attribute, window, set by Move | Its [zone](#opening-and-closing): a name, or four numbers |
| `moveSnapLayouts` | Behavior, `@abgin/abgin/move/snap-layouts` | The layouts at the maximize button. It mounts `moveWindows` too |
| `SNAP_LAYOUTS` | Constant, `@abgin/abgin/move/snap-layouts` | The layouts it offers, as `data-move-layouts` writes them |
| `data-move-dock` | Attribute, area | The `id` of your own dock |
| `data-move-dock="none"` | Attribute, window | No dock lists it, such as the second window of an app that has its icon already. Your page brings it back with `openWindow()` |
| `data-move-keep` | Attribute, window | Closing hides the window and leaves it in the page |
| `data-move-layouts` | Attribute, area | Your own layouts: zones with spaces, a comma after each layout |
| `data-move-minimized` | Attribute, window, set by Move | It is in the dock |
| `data-move-active` | Attribute, window, set by Move | It is the active one |
| `data-inactive`, `data-maximized` | Attribute, window, set by Move | Another one is active; it fills the area. The bar reads both |
| `data-move-restore` | Attribute, window, set by Move | The place and size it goes back to |
| `move-dock` | Class, set by Move | The dock |
| `abgin:close` | Event, window | Before it closes. Cancel it to keep it open |
| `abgin:closed` | Event, area | After it closed: `detail.window` |
| `abgin:window` | Event, area | It took a zone, was restored, minimized or shown: `detail.window`, `detail.state` |
| `CLOSE_EVENT`, `CLOSED_EVENT`, `WINDOW_EVENT` | Constant, `@abgin/abgin/move/window` | The names of the three events |
| `openWindow()` | Function, `@abgin/abgin/move/window` | Opens a window in an area |
| `closeWindow()` | Function, `@abgin/abgin/move/window` | Asks a window to close. Returns `false` when the page kept it open |
| `minimizeWindow()` | Function, `@abgin/abgin/move/window` | Sends a window to the dock |
| `setZone()` | Function, `@abgin/abgin/move/window` | Puts a window in a zone, or back with `null` |
