# Areas and objects

An area holds objects and the rules for them. An object is any element in it with `data-move`. Read [Move](README.md)
first for how to load it.

```html
<div class="move-area" id="board" aria-label="Board" data-move-overlap="block" data-move-gap="0.5rem" style="block-size: 22rem">
  <article class="card" data-move="today" aria-label="Today" style="--ab-move-x: 1rem; --ab-move-y: 1rem; inline-size: 14rem">
    <header class="card-body" data-move-handle><h3 class="card-title">Today</h3></header>
    <div class="card-body"><a href="#plan">Open the plan</a></div>
  </article>
  <article class="card" data-move="logo" aria-label="Logo" data-move-locked style="--ab-move-x: 17rem; --ab-move-y: 1rem; inline-size: 8rem">
    <div class="card-body">Logo</div>
  </article>
  <article class="card" data-move="later" aria-label="Later" style="--ab-move-x: 1rem; --ab-move-y: 11rem; inline-size: 14rem">
    <div class="card-body">Later</div>
  </article>
</div>
<p id="said" aria-hidden="true"></p>
```

```js
import { MOVE_EVENT, moveArea } from "@abgin/abgin/move";

const board = document.getElementById("board");
moveArea.mount(board);

board.addEventListener(MOVE_EVENT, (event) => {
  const { moved, by } = event.detail;
  document.getElementById("said").textContent = moved
    .map((object) => `${object.name} to ${object.x}, ${object.y} by ${by}`)
    .join("; ");
});
```

"Today" moves only by its header, and its link still opens. "Logo" is locked: it stays, and the others stop at it.

## Objects

An object is a child of the area with `data-move="name"`. The name is how events and saved layouts know it, so keep it
the same from visit to visit and unique in the area.

Its place is `--ab-move-x` and `--ab-move-y`, from the start and the top of the area, inside its padding. Write it in the
markup and the object stands there before the script runs. Any length works there, `1rem` too. Once something moves
it, Move writes pixels.

An object without a width of its own keeps the width it would have at the start of the area.

Give each object a name a person can hear: `aria-label`, or `data-move-label` when the label is only for Move. Without
one, Move says its `data-move` name. If it has no tab stop, Move gives it one, and the role `group`.

### Handles

With a `data-move-handle` inside, only that part drags the object. The rest is free for reading, selecting text and
scrolling, and a finger on the handle drags at once, with no wait. A list in there that people sort with the browser's own
drag and drop goes on working, and so does anything else with `draggable="true"`.

Links, buttons, fields, `label`, `summary` and editable text keep their own clicks and never start a drag. Put
`data-move-ignore` on anything else that should do the same.

## Picking

| Do this | And |
|---|---|
| Click an object | It is the one picked |
| Ctrl, Cmd or Shift with a click | Adds it to the picks or takes it out |
| Draw a box on the empty area | Picks what the box touches |
| Ctrl or Cmd with A | Picks all |
| Escape, or a click on the empty area | No picks |

Picked objects move together, by a drag, the arrow keys or the direction buttons. From your own code, use
`moveAreaOf(area).pick(objects)` and `.picked()`.

## Layers

A pressed object comes to the front. `data-move-top` keeps an object above all the others, as a note pinned on top.
The menu actions Bring to front and Send to back are in [Menus](menu.md).

## Locking

`data-move-locked` keeps an object where it is. It can't be dragged or moved by a key, and in every rule but
`overlap` it is a wall for the others. Add or take the attribute, or use `setLocked()` from `@abgin/abgin/move/arrange`.

## When objects meet

`data-move-overlap` on the area sets the rule. An object can have a rule of its own in the same attribute, as a window
does on a desk of icons. An object whose rule is `overlap` is no wall for the others, and they are none for it.

| Rule | What happens | Good for |
|---|---|---|
| `overlap` | Objects may cover each other. This is the default | Notes on a board, windows |
| `block` | An object stops at a neighbor's edge and slides along it | A floor plan, seats |
| `settle` | It may cover others while it moves, then lands on the nearest free place | A desk of icons |
| `push` | It pushes the neighbors ahead of it, in a chain. When they can't go, it stops as in `block` | A row of cards to make room in |
| `swap` | Over an object of about its size, the two change places. Otherwise as in `settle` | Tiles, also in [a grid](#a-grid-of-tiles) |

`data-move-gap` is the smallest space between two objects in every rule but `overlap`, in any CSS length. Without it,
the gap is `--ab-gap-related`.

In `settle` and `swap` a faint outline shows where the object will land while you drag. "About its size" for `swap`
means neither side is more than one and a half times the other's, and the dragged object covers about a third of the
smaller one.

### No room

In `settle` and `swap`, if there is no free place where you let go, the object goes back to where it started, and a screen reader hears
"There is no free place there; it went back." A dashed line in the error color shows this while you still hold it.

### A smaller area

When the area gets smaller, objects that no longer fit come inside, each to the nearest free place. Move remembers where
they were put, so they go back there when the area grows again. An object wider than its area keeps to the start.

The area sends `abgin:move` with `by: "area"` for these moves. You don't have to save them: they are the area's, not
the person's.

## Areas inside objects

An area can sit inside an object of another area, as an open folder on a desk. Each keeps its own objects and rules,
and the outer one leaves the inner one alone. Moving objects from one to the other is in [Dropping](drop.md).

## From your own code

```js
import { moveArea, moveAreaOf } from "@abgin/abgin/move";

const board = document.getElementById("board");
moveArea.mount(board);

const area = moveAreaOf(board);
const later = board.querySelector('[data-move="later"]');
area.moveTo(later, 240, 160);
console.log(area.placeOf(later));
```

`moveTo` follows the rule of the area: in every rule but `overlap` the object goes to the nearest free place. It sends
`abgin:move` with `by: "app"`.

## A grid of tiles

For a dashboard, let the tiles fill the whole width. Put `data-move-columns` on the area and call `tidy()` once.

```html
<div class="move-area" id="board-tiles" aria-label="Dashboard" data-move-overlap="swap" data-move-columns="10rem">
  <article class="card" data-move="sales" aria-label="Sales" data-move-span="2"><div class="card-body">Sales</div></article>
  <article class="card" data-move="tasks" aria-label="Tasks"><div class="card-body">Tasks</div></article>
  <article class="card" data-move="map" aria-label="Map" data-move-span="2 2"><div class="card-body">Map</div></article>
  <article class="card" data-move="mail" aria-label="Mail"><div class="card-body">Mail</div></article>
</div>
<p id="tiles-order" aria-hidden="true"></p>
```

```js
import { moveArea, ORDER_EVENT } from "@abgin/abgin/move";
import { tidy } from "@abgin/abgin/move/arrange";

const tiles = document.getElementById("board-tiles");
moveArea.mount(tiles);
tidy(tiles, { animate: false });

tiles.addEventListener(ORDER_EVENT, (event) => {
  document.getElementById("tiles-order").textContent = event.detail.order.join(", ");
});
```

`data-move-columns="10rem"` makes as many columns as fit when each is at least that wide, so a phone gets one or two and a
wide screen gets more. A plain number, such as `4`, is always that many.

`data-move-span="2"` makes a tile two columns wide, and `"2 1"` or `"2 2"` says how many rows it takes too. A small tile
fills the hole that a wide one leaves. Rows are as tall as the tile that needs the most, or as `data-move-row` says. The
area needs no height of its own: it grows with its rows.

After `tidy()` the grid looks after itself. It closes up after a drag, when a tile comes or goes, and when the area gets
wider or narrower. With fewer columns for a while the tiles keep their order, so they stand where they were once
there is room again. Call `tidy()` again after you change a span.

- Use it with `data-move-overlap="swap"`. In a grid a small tile and a wide one change places too.
- An arrow key moves a tile by a whole tile: to the next one, the one before, or the one above or below.
- A locked tile stays in its cell. With another number of columns it takes its turn like the others.
- Leave [resizing](resize-and-snap.md) off, because the grid sets the sizes. Windows float over the grid, as always.

After people moved something, the area sends `abgin:order` with the names of all its objects as they are read, from the
top and the start. It works without a grid too, and an undo sends it as well. To keep the order, save that list, and
next time write the tiles into the page in the same order. `moveAreaOf(area).order()` gives the list at any time.

## Reference

| Name | Kind | What it does |
|---|---|---|
| `move-area` | Class | The area. It needs a height |
| `data-move` | Attribute, object | Makes it an object, with its name |
| `--ab-move-x`, `--ab-move-y` | Property, object | Its place, from the start and the top of the area |
| `data-move-overlap` | Attribute, area or object | `overlap`, `block`, `settle`, `push` or `swap` |
| `data-move-gap` | Attribute, area | The smallest gap between objects, any CSS length |
| `--ab-move-gap` | Property, area | The same, from your CSS |
| `data-move-columns` | Attribute, area | A grid for `tidy()`: how many columns, or how wide each is at least |
| `data-move-row` | Attribute, area | How tall a row of the grid is. Without it, as the tile that needs the most |
| `data-move-span` | Attribute, object | How many columns, and rows, a tile takes: `2` or `2 1` |
| `data-move-handle` | Attribute, inside an object | Only this part drags the object |
| `data-move-ignore` | Attribute, inside an object | Keeps its own clicks; never starts a drag |
| `data-move-label` | Attribute, object | The name Move says, when there is no `aria-label` |
| `data-move-locked` | Attribute, object | It stays, and it is a wall for the others |
| `data-move-top` | Attribute, object | Always above the others |
| `data-move-picked` | Attribute, object, set by Move | It is picked |
| `data-move-lifted` | Attribute, object, set by Move | It is held up during a drag |
| `abgin:move` | Event, area | Objects moved: `detail.moved` with `name`, `x`, `y`, and `detail.by` |
| `abgin:order` | Event, area | The objects are in another order: `detail.order`, all their names |
| `abgin:move-change` | Event, area | A layer, a lock or a window changed: `detail.what`, `detail.objects`, `detail.window` |
| `MOVE_EVENT`, `ORDER_EVENT`, `CHANGE_EVENT` | Constant | The names of the three events |
| `moveArea` | Behavior | `moveArea.mount(area)` and `moveArea.unmount(area)` |
| `moveAreaOf()` | Function | The area's handle, or `null` when it isn't mounted |
| `areaAround()` | Function | The nearest area an element is in |
| `objects()`, `picked()`, `pick()` | Handle | The objects, the picked ones, and picking from code |
| `placeOf()` | Handle | Where an object stands or is going, and its size |
| `order()` | Handle | The names of all objects as they are read, windows aside |
| `moveTo()` | Handle | Moves an object under the area's rule |
| `add()` | Handle | Brings an element in and lets it glide to a free place, with no event |
| `announce()` | Handle | Says something to a screen reader, through the area's own live region |
