# Windows

Windows inside a web app: each with a title bar to move it by, buttons to minimize, maximize and close it, halves and
corners to put it in, and a dock that lists them. `@abgin/move/window` makes an object a window. Read [Move](README.md)
first.

```html
<div class="move-area" id="workspace" aria-label="Workspace" style="block-size: 26rem">
  <section class="card" data-move="mail" data-move-window data-move-resize style="--ab-move-x: 1rem; --ab-move-y: 1rem; inline-size: 18rem">
    <header class="move-window-bar" data-move-handle><h2 class="move-window-title">Mail</h2></header>
    <div class="move-window-body"><p>Three new messages.</p></div>
  </section>
  <section class="card" data-move="calendar" data-move-window data-move-resize style="--ab-move-x: 21rem; --ab-move-y: 3rem; inline-size: 18rem">
    <header class="move-window-bar" data-move-handle><h2 class="move-window-title">Calendar</h2></header>
    <div class="move-window-body"><p>Lunch with Sara at one.</p></div>
  </section>
</div>
```

```js
import { createIconSet, hugeicons } from "@abgin/icons";
import { ArrowExpand01Icon, ArrowShrink01Icon, Cancel01Icon, MinusSignIcon } from "@hugeicons/core-free-icons";
import { moveResize } from "@abgin/move/resize";
import { moveWindows } from "@abgin/move/window";

const workspace = document.getElementById("workspace");
moveWindows.mount(workspace);
moveResize.mount(workspace);

// The buttons name their icons; the page draws them, as it draws its own.
const icon = createIconSet({ icons: { ArrowExpand01Icon, ArrowShrink01Icon, Cancel01Icon, MinusSignIcon }, ...hugeicons });
for (const glyph of workspace.querySelectorAll(".move-window-glyph[data-icon]")) {
  glyph.innerHTML = icon.render(glyph.dataset.icon);
}
```

Drag a window by its title. Drag it to the left or the right edge and it takes that half, to a corner and it takes that
quarter, to the top and it fills the workspace. Pull it away and it has its own size again.

Add `@abgin/move/window.css` beside `move.css`. A window is an object with `data-move-window`, and the rest is yours:

- `move-window-bar` with `data-move-handle` is the title bar. Only the bar drags the window, so the content stays free
  for reading, selecting and scrolling.
- `move-window-title` is its title. It names the window for a screen reader, on its buttons and in the dock.
- `move-window-body` is the content. It scrolls by itself when the window is smaller than it.
- `data-move-resize` gives it sides and corners to pull. See [Resize and snap](resize-and-snap.md).

A window always overlaps the others, also on a desk whose objects settle. A press or the focus in a window makes it
the active one: it comes to the front, with a deeper shadow, and the others are quieter.

`moveWindows` mounts the engine too, if it isn't mounted yet.

## The buttons

Move adds three buttons to the bar: minimize, maximize (restore when it is maximized), and close. They are Abgin ghost
buttons, named in `aria-label`, as in "Close Mail". They come at the end of the bar; `data-move-window-buttons="start"`
on the window or on the area puts them at its start.

Each holds a `span` with a Hugeicons name in `data-icon`: `minus-sign`, `arrow-expand-01`, `arrow-shrink-01` and
`cancel-01`. Move draws no icons. Your page draws them, as above, with any icons you like, and
`data-move-icon-minimize`, `data-move-icon-maximize`, `data-move-icon-restore` or `data-move-icon-close` on the window or
the area names another. Without an icon drawn, a button still has its name.

An icon in the bar with the class `move-window-icon` stands for the window in the dock too.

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

Two windows in the two halves share the edge between them: pull that edge of one and the other follows, down to 160
pixels each. A window in a half that you make narrower or shorter is a window of its own size again.

When it leaves a half or the whole, a window gets back the place and the size it had before.

## The dock

A toolbar at the bottom of the area lists the windows. Its buttons show a window, bring it to the front, or minimize it
when it is in front already. The dock lies over the lower edge of the area and moves nothing there; only a window in a
half, a corner or the whole leaves room for it.

The minimize button sends a window to the dock, and a screen reader hears "Mail minimized." Its dock button says
"Minimized" as its description, and brings it back.

## Opening and closing

```html
<div class="move-area" id="desk" aria-label="Desk" style="block-size: 20rem"></div>
<button type="button" class="btn btn-sm" id="open-notes">Open notes</button>
<template id="notes">
  <section class="card" data-move="notes" data-move-window style="inline-size: 16rem">
    <header class="move-window-bar" data-move-handle><h2 class="move-window-title">Notes</h2></header>
    <div class="move-window-body"><p>Buy milk.</p></div>
  </section>
</template>
```

```js
import { CLOSED_EVENT, moveWindows, openWindow } from "@abgin/move/window";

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
again.

`setZone(window, zone)` puts a window in a half, a corner or the whole from your code, and `setZone(window, null)` puts
it back. The zones are `max`, `start`, `end`, `start-top`, `start-bottom`, `end-top` and `end-bottom`.

After every change of a window's place in this sense, the area sends `abgin:window` with `detail.window` and
`detail.state`: a zone, `normal` or `minimized`. [History](history-and-saving.md) undoes these changes, and a
[saved layout](history-and-saving.md#saving-and-loading) keeps them.

## On a small screen

In an area narrower than 600 pixels, every window fills it, and the dock switches between them. A window that opens
there opens filled.

## Reference

| Name | Kind | What it does |
|---|---|---|
| `moveWindows` | Behavior, `@abgin/move/window` | Mount it on the area. It mounts the engine too |
| `data-move-window` | Attribute, object | Makes the object a window |
| `move-window-bar` | Class | The title bar. Give it `data-move-handle` |
| `move-window-title` | Class | The title, which names the window |
| `move-window-body` | Class | The content, which scrolls |
| `move-window-icon` | Class | An icon in the bar, shown in the dock too |
| `data-move-window-buttons` | Attribute, window or area | `start` puts the buttons at the start of the bar |
| `data-move-icon-minimize`, `data-move-icon-maximize`, `data-move-icon-restore`, `data-move-icon-close` | Attribute, window or area | Another icon name for a button |
| `data-move-zones` | Attribute, area | `off`: no halves or corners from a drag to an edge |
| `data-move-zone` | Attribute, window, set by Move | Its zone: `max`, `start`, `end`, `start-top`, `start-bottom`, `end-top`, `end-bottom` |
| `data-move-minimized` | Attribute, window, set by Move | It is in the dock |
| `data-move-active` | Attribute, window, set by Move | It is the active one |
| `data-move-restore` | Attribute, window, set by Move | The place and size it goes back to |
| `move-dock` | Class, set by Move | The dock |
| `abgin:close` | Event, window | Before it closes. Cancel it to keep it open |
| `abgin:closed` | Event, area | After it closed: `detail.window` |
| `abgin:window` | Event, area | It took a zone, was restored, minimized or shown: `detail.window`, `detail.state` |
| `CLOSE_EVENT`, `CLOSED_EVENT`, `WINDOW_EVENT` | Constant, `@abgin/move/window` | The names of the three events |
| `openWindow()` | Function, `@abgin/move/window` | Opens a window in an area |
| `closeWindow()` | Function, `@abgin/move/window` | Asks a window to close. Returns `false` when the page kept it open |
| `setZone()` | Function, `@abgin/move/window` | Puts a window in a zone, or back with `null` |
