# Resize and snap

Two parts of their own: `@abgin/abgin/move/resize` gives objects sides and corners to pull, and `@abgin/abgin/move/snap` lines them
up while they move or change size. Read [Move](README.md) first.

```html
<div class="move-area" id="plan" aria-label="Plan" data-move-overlap="block" data-move-snap="edges" style="block-size: 22rem">
  <article class="card" data-move="kitchen" aria-label="Kitchen" data-move-resize style="--ab-move-x: 1rem; --ab-move-y: 1rem; inline-size: 12rem; min-block-size: 6rem">
    <div class="card-body">Kitchen</div>
  </article>
  <article class="card" data-move="hall" aria-label="Hall" data-move-resize="end bottom bottom-end" style="--ab-move-x: 15rem; --ab-move-y: 1rem; inline-size: 10rem">
    <div class="card-body">Hall</div>
  </article>
</div>
<button type="button" class="btn btn-sm" data-move-size="wider" data-move-for="plan">Wider</button>
<button type="button" class="btn btn-sm" data-move-size="narrower" data-move-for="plan">Narrower</button>
```

```js
import { moveArea } from "@abgin/abgin/move";
import { moveResize } from "@abgin/abgin/move/resize";
import { moveSnap } from "@abgin/abgin/move/snap";

const plan = document.getElementById("plan");
moveArea.mount(plan);
moveResize.mount(plan);
moveSnap.mount(plan);
```

## Resize

`data-move-resize` on an object gives it four sides and four corners to pull. Give it a list to have only some of them:
`start`, `end`, `top`, `bottom`, `top-start`, `top-end`, `bottom-start` and `bottom-end`. Start and end follow the
direction of the text.

The opposite side stays where it is.

| Hold | And |
|---|---|
| Shift | It keeps its shape |
| Alt | Both sides move, from the middle |
| Ctrl or Cmd | No snapping for this pull |
| Escape | It goes back to the size it had |

The smallest size comes from the object's `min-inline-size` and `min-block-size` in CSS, and from its content, which is
never cut: a narrower card grows taller. The largest comes from `max-inline-size` and `max-block-size`, and from the
area.

Once resized, the object has a size of its own, in `--ab-move-width` and `--ab-move-height`, and `data-move-sized`.

### Without a pointer

Alt with an arrow key resizes the focused object, by 8 pixels, or 40 with Shift. Buttons with `data-move-size` (`wider`,
`narrower`, `taller` or `shorter`) and `data-move-for` with the area's id resize the picked objects, by 40 pixels or by
`data-move-step`.

### When objects meet

A pull counts the area's rule, with two differences:

- In `block` and `push`, a side stops at a neighbor. Resizing never pushes: in `push` it acts as in `block`.
- In `settle` and `swap`, a size that covers a neighbor finds the nearest free place when you let go. Resizing never
  swaps: in `swap` it acts as in `settle`. If no place is free, it goes back to the size it had.

After each resize the area sends `abgin:resize`.

## Snap

`data-move-snap` on the area sets what objects line up with:

| Value | They snap to |
|---|---|
| `edges` | The area's edges and middle, the neighbors' edges and middles, and their edges a gap away |
| a number, such as `16` | Steps of that many pixels from the area's start and top |
| `none` | Nothing. This is the default |

Within 6 pixels of a line the object jumps onto it, and a thin line in the theme's main color shows what it lines up
with. Holding Ctrl or Cmd turns snapping off for that drag or pull.

Snapping only suggests a place. The area's rule and its gap still decide, and a line the rule didn't let the object reach
isn't shown.

## Reference

| Name | Kind | What it does |
|---|---|---|
| `moveResize` | Behavior, `@abgin/abgin/move/resize` | Mount it on the area |
| `data-move-resize` | Attribute, object | All sides and corners, or a list of them |
| `data-move-size` | Attribute, button | `wider`, `narrower`, `taller` or `shorter`, for the picked objects |
| `data-move-for` | Attribute, button | The id of the area the button works on |
| `data-move-step` | Attribute, button | How far it goes, in pixels. 40 without it |
| `data-move-sized` | Attribute, object, set by Move | It has a size of its own |
| `--ab-move-width`, `--ab-move-height` | Property, object | That size |
| `data-move-grip` | Attribute, set by Move | One of the sides or corners Move draws |
| `data-move-resizing` | Attribute, area, set by Move | A pull is going on |
| `abgin:resize` | Event, area | `detail.resized` with `name`, `x`, `y`, `width`, `height`, and `detail.by` |
| `RESIZE_EVENT` | Constant, `@abgin/abgin/move/resize` | The name of that event |
| `moveSnap` | Behavior, `@abgin/abgin/move/snap` | Mount it on the area |
| `data-move-snap` | Attribute, area | `edges`, a step in pixels, or `none` |
