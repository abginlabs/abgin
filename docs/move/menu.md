# Menus

A right click on an object opens your menu for it. So do a long press on a touch screen, Shift+F10 and the menu key.
`@abgin/abgin/move/menu` opens the menus, and `@abgin/abgin/move/arrange` has what their items usually do. Read [Move](README.md)
first.

```html
<div class="move-area" id="desk" aria-label="Desk" data-move-overlap="settle" data-move-menu-object="one" data-move-menu-group="many" data-move-menu-area="all" style="block-size: 20rem">
  <article class="card" data-move="notes" aria-label="Notes" style="--ab-move-x: 1rem; --ab-move-y: 1rem; inline-size: 10rem">
    <div class="card-body">Notes</div>
  </article>
  <article class="card" data-move="todo" aria-label="To do" style="--ab-move-x: 13rem; --ab-move-y: 4rem; inline-size: 10rem">
    <div class="card-body">To do</div>
  </article>
  <article class="card" data-move="photo" aria-label="Photo" style="--ab-move-x: 25rem; --ab-move-y: 2rem; inline-size: 10rem">
    <div class="card-body">Photo</div>
  </article>
</div>

<div class="context-menu" popover id="one" role="menu" aria-label="Object">
  <ul class="menu" role="none">
    <li role="none"><button class="menu-item" role="menuitem" data-move-action="front">Bring to front</button></li>
    <li role="none"><button class="menu-item" role="menuitem" data-move-action="back">Send to back</button></li>
    <li role="none"><button class="menu-item" role="menuitem" data-move-action="lock">Lock</button></li>
  </ul>
</div>
<div class="context-menu" popover id="many" role="menu" aria-label="Picked objects">
  <ul class="menu" role="none">
    <li role="none"><button class="menu-item" role="menuitem" data-move-action="align-top">Line up their tops</button></li>
    <li role="none"><button class="menu-item" role="menuitem" data-move-action="space">Space evenly</button></li>
  </ul>
</div>
<div class="context-menu" popover id="all" role="menu" aria-label="Desk">
  <ul class="menu" role="none">
    <li role="none"><button class="menu-item" role="menuitem" data-move-action="tidy">Tidy up</button></li>
    <li role="none"><button class="menu-item" role="menuitem" data-move-action="pick-all">Pick all</button></li>
  </ul>
</div>
```

```js
import { moveArea } from "@abgin/abgin/move";
import { MENU_EVENT, MENU_OPEN_EVENT, moveMenu } from "@abgin/abgin/move/menu";
import { align, bringToFront, pickAll, sendToBack, setLocked, spaceEvenly, tidy } from "@abgin/abgin/move/arrange";

const desk = document.getElementById("desk");
moveArea.mount(desk);
moveMenu.mount(desk);

// Before a menu opens: the lock item says what it will do.
desk.addEventListener(MENU_OPEN_EVENT, (event) => {
  const { menu, objects } = event.detail;
  const item = menu.querySelector('[data-move-action="lock"]');
  if (item) item.textContent = objects.every((o) => o.hasAttribute("data-move-locked")) ? "Unlock" : "Lock";
});

// An item was chosen.
desk.addEventListener(MENU_EVENT, (event) => {
  const { action, objects } = event.detail;
  if (action === "front") bringToFront(desk, objects);
  if (action === "back") sendToBack(desk, objects);
  if (action === "lock") setLocked(desk, objects, !objects.every((o) => o.hasAttribute("data-move-locked")));
  if (action === "align-top") align(desk, objects, "top");
  if (action === "space") spaceEvenly(desk, objects);
  if (action === "tidy") tidy(desk);
  if (action === "pick-all") pickAll(desk);
});
```

The menus are Abgin [context menus](../components/context-menu.md), written by you, so the items and their words are
yours. Move only opens the right one and tells you which item was chosen, for which objects.

## Which menu opens

| Where | Menu |
|---|---|
| On an object | `data-move-menu-object` of the area, or the object's own `data-move-menu` |
| On a picked object, while several are picked | `data-move-menu-group` |
| On the empty area | `data-move-menu-area` |

A right click on an object that isn't picked picks it first. On a picked one it keeps the picks, so the menu is for all
of them. Fields keep the browser's own menu, with Copy and Paste.

On a touch screen, rest a finger on an object and let go without moving: its menu opens. Rest it and then move, and you
drag, as before.

Shift+F10 or the menu key opens the menu of the focused object, and the focus goes back to it when the menu closes.

## What the items do

Give each item a `data-move-action`. Move sends `abgin:move-menu` with it, and you do the work. These functions from
`@abgin/abgin/move/arrange` do the usual things. Each takes the area and the objects, works under the area's rule, animates,
and tells a screen reader what happened:

| Function | What it does |
|---|---|
| `bringToFront(area, objects)` | Puts them above the others, in their order |
| `sendToBack(area, objects)` | Puts them below the others |
| `setLocked(area, objects, locked)` | Locks or unlocks them |
| `align(area, objects, edge)` | Lines them up on `left`, `center`, `right`, `top`, `middle` or `bottom` |
| `spaceEvenly(area, objects)` | The same space between them, the way they are spread most. It needs three |
| `tidy(area)` | Every object that isn't locked in clean rows, in reading order, around the locked ones. With `data-move-columns` on the area the tiles fill its whole width: [a grid of tiles](areas.md#a-grid-of-tiles) |
| `pickAll(area)` | Picks every object |

In every rule but `overlap`, an object that an arrangement would put on another goes to the nearest free place.

A window takes five actions by itself: `window-left`, `window-right`, `window-max`, `window-min` and `window-close`. See
[Windows](windows.md).

## Moving without dragging

Not everyone can drag. Every move has another way (WCAG 2.5.7):

- Tab to an object and use the arrow keys: 8 pixels a press, 40 with Shift. Space picks it. See
  [Keyboard and access](keyboard-and-access.md).
- Buttons with `data-move-by` (`left`, `right`, `up` or `down`) and `data-move-for` with the area's id move the picked
  objects, 40 pixels a click or tap, or `data-move-step`.
- The menu, with items that call `align`, `tidy` or your own moves.

```html
<div class="move-area" id="shelf" aria-label="Shelf" style="block-size: 12rem">
  <article class="card" data-move="box" aria-label="Box" style="--ab-move-x: 1rem; --ab-move-y: 1rem; inline-size: 8rem">
    <div class="card-body">Box</div>
  </article>
</div>
<div class="join" role="group" aria-label="Move the picked objects">
  <button type="button" class="btn btn-sm join-item" data-move-by="left" data-move-for="shelf">Left</button>
  <button type="button" class="btn btn-sm join-item" data-move-by="right" data-move-for="shelf">Right</button>
  <button type="button" class="btn btn-sm join-item" data-move-by="up" data-move-for="shelf">Up</button>
  <button type="button" class="btn btn-sm join-item" data-move-by="down" data-move-for="shelf" data-move-step="8">Down a little</button>
</div>
```

```js
import { moveArea } from "@abgin/abgin/move";

moveArea.mount(document.getElementById("shelf"));
```

With nothing picked, a screen reader hears "Pick an object first."

## Reference

| Name | Kind | What it does |
|---|---|---|
| `moveMenu` | Behavior, `@abgin/abgin/move/menu` | Mount it on the area. It mounts Abgin's context menu too |
| `data-move-menu-object` | Attribute, area | The id of the menu for one object |
| `data-move-menu-group` | Attribute, area | The id of the menu for several picked objects |
| `data-move-menu-area` | Attribute, area | The id of the menu for the empty area |
| `data-move-menu` | Attribute, object | The id of this object's own menu |
| `data-move-action` | Attribute, menu item | What the item does, sent with `abgin:move-menu` |
| `abgin:move-menu-open` | Event, area | Before a menu opens: `detail.kind`, `detail.menu`, `detail.objects` |
| `abgin:move-menu` | Event, area | An item was chosen: `detail.action`, `detail.kind`, `detail.objects`, `detail.from` |
| `MENU_OPEN_EVENT`, `MENU_EVENT` | Constant, `@abgin/abgin/move/menu` | The names of the two events |
| `bringToFront()`, `sendToBack()` | Function, `@abgin/abgin/move/arrange` | Layers |
| `setLocked()` | Function, `@abgin/abgin/move/arrange` | Locks or unlocks |
| `align()`, `spaceEvenly()`, `tidy()` | Function, `@abgin/abgin/move/arrange` | Arranging |
| `pickAll()` | Function, `@abgin/abgin/move/arrange` | Picks every object |
| `data-move-by` | Attribute, button | `left`, `right`, `up` or `down`, for the picked objects |
| `data-move-for` | Attribute, button | The id of the area |
| `data-move-step` | Attribute, button | How far, in pixels. 40 without it |
