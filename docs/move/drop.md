# Dropping

Objects can go into other objects, like a file into a folder, and from one area into another, like out of an open
folder onto the desk. `@abgin/abgin/move/drop` does both. Read [Move](README.md) first.

```html
<div class="move-area" id="desk" aria-label="Desk" data-move-overlap="settle" style="block-size: 18rem">
  <article class="card" data-move="projects" aria-label="Projects" data-move-kind="folder" data-move-accepts="file" style="--ab-move-x: 1rem; --ab-move-y: 1rem; inline-size: 10rem">
    <div class="card-body"><h3 class="card-title">Projects</h3><p><span class="count">0</span> files</p></div>
  </article>
  <article class="card" data-move="report" aria-label="Report" data-move-kind="file" style="--ab-move-x: 13rem; --ab-move-y: 1rem; inline-size: 9rem">
    <div class="card-body">Report</div>
  </article>
  <article class="card" data-move="invoice" aria-label="Invoice" data-move-kind="file" style="--ab-move-x: 13rem; --ab-move-y: 7rem; inline-size: 9rem">
    <div class="card-body">Invoice</div>
  </article>
  <article class="card" data-move="photo" aria-label="Photo" data-move-kind="picture" style="--ab-move-x: 1rem; --ab-move-y: 9rem; inline-size: 9rem">
    <div class="card-body">Photo</div>
  </article>
</div>
```

```js
import { DROPPED_EVENT, moveDrop } from "@abgin/abgin/move/drop";

const desk = document.getElementById("desk");
moveDrop.mount(desk);

desk.addEventListener(DROPPED_EVENT, (event) => {
  const { objects, into, mode, target } = event.detail;
  if (into !== "object" || mode !== "move") return;
  // The files are in the folder now. Your app keeps them there, and takes them off the desk.
  for (const file of objects) file.remove();
  const count = target.querySelector(".count");
  count.textContent = String(Number(count.textContent) + objects.length);
});
```

Drag the report onto the middle of the folder and let go: it shrinks into the folder, and the count goes up. Drag the
photo there and the folder says no, and the photo goes back.

`moveDrop` mounts the engine too, if it isn't mounted yet. Mount it on every area whose objects can go somewhere else.

## What takes what

- `data-move-kind` says what an object is: `file`, `picture`, any word of yours.
- `data-move-accepts` on an object makes it a target. It lists the kinds it takes, with spaces between them, or `*` for
  all of them.

An object without `data-move-accepts` is no target. A target takes a group of objects only when it takes every one of
them, and never one of them or something inside one of them.

## While you drag

The pointer decides, not the edge of the object. Over the middle of a target, the target lights up, and the area's rule
waits: nothing settles, pushes or swaps. The outer fifth of the target on each side still follows the rule, so a folder
can still be pushed or swapped by its rim.

Over a target that doesn't take what you drag, a "no" sign shows on what you hold, and the target gets a dashed line
in the error color. Let go there and the objects go back, and a screen reader hears "Projects doesn't take Photo; it
went back."

Hold Ctrl or Alt to copy instead of move. A plus sign shows on what you hold. Copying only means something over a target
or in another area: let go in the same area and it is an ordinary move.

## Before and after

Every drop sends two events from the target:

1. `abgin:drop` before anything happens. Cancel it and the objects go back: "Report went back."
2. `abgin:dropped` after the objects went in. Now your page does its part.

Move never takes an element away or copies one. What happens after a drop is up to your page:

| Into | Move | Copy |
|---|---|---|
| An object | The objects shrink into it and stay hidden. Take them away, or put them where your app keeps them | The objects go back. Make the copies yourself |
| Another area | The elements are in that area already | The objects go back. Make the copies there yourself |

The detail of both events is the same:

| Field | What it is |
|---|---|
| `objects` | The objects that went |
| `target` | The object or the area they went into |
| `into` | `"object"` or `"area"` |
| `mode` | `"move"` or `"copy"` |
| `from` | The area they came from |
| `home` | Where each stood before, in that area: `{ el, x, y }` |
| `places` | Into an area, where each landed there: `{ el, x, y }`. Empty into an object |
| `by` | `"pointer"` for a drag, `"menu"` for `dropInto()` |

After a drop, a screen reader hears "Report moved into Projects." If your page tells people itself, with a toast for
example, cancel `abgin:dropped`. The area then says nothing, so the words are heard once.

## Into another area

An area that takes objects from other areas has `data-move-accepts` too. An area without it takes nothing from outside.

```html
<div class="move-area" id="home" aria-label="Desk" data-move-accepts="*" data-move-overlap="settle" style="block-size: 22rem">
  <article class="card" data-move="letter" aria-label="Letter" style="--ab-move-x: 1rem; --ab-move-y: 1rem; inline-size: 9rem">
    <div class="card-body">Letter</div>
  </article>
  <article class="card" data-move="drafts" aria-label="Drafts folder" style="--ab-move-x: 12rem; --ab-move-y: 1rem; inline-size: 20rem">
    <div class="card-body">
      <h3 class="card-title" data-move-handle>Drafts</h3>
      <div class="move-area" id="drafts" aria-label="Drafts" data-move-accepts="*" data-move-overlap="settle" style="block-size: 12rem">
        <article class="card" data-move="notes" aria-label="Notes" style="--ab-move-x: 0.5rem; --ab-move-y: 0.5rem; inline-size: 8rem">
          <div class="card-body">Notes</div>
        </article>
      </div>
    </div>
  </article>
</div>
```

```js
import { moveDrop } from "@abgin/abgin/move/drop";

moveDrop.mount(document.getElementById("home"));
moveDrop.mount(document.getElementById("drafts"));
```

Drag the letter into the Drafts folder: it goes in where you let go, still where your pointer held it, and the rule of
the Drafts area counts from there. Drag the notes out onto the desk and they come out. A screen reader hears "Letter
moved into Drafts." and "Notes moved out of Drafts."

The title of the folder is its handle, so a drag inside the folder moves what is in it, and a drag on the title moves
the folder. See [handles](areas.md#handles).

## Opening while you drag

Give a target `data-move-opens`, and when a drag rests on it, it opens: a fill grows over it for 600 ms, then the
target sends `abgin:open`. Your page shows what is inside, such as the folder's own area, while the drag goes on. It
sends it once for each target in a drag.

```html
<div class="move-area" id="files" aria-label="Files" data-move-overlap="settle" style="block-size: 12rem">
  <article class="card" data-move="archive" aria-label="Archive" data-move-kind="folder" data-move-accepts="*" data-move-opens style="--ab-move-x: 1rem; --ab-move-y: 1rem; inline-size: 10rem">
    <div class="card-body">Archive</div>
  </article>
  <article class="card" data-move="old-report" aria-label="Old report" data-move-kind="file" style="--ab-move-x: 13rem; --ab-move-y: 1rem; inline-size: 10rem">
    <div class="card-body">Old report</div>
  </article>
</div>
```

```js
import { OPEN_EVENT, moveDrop } from "@abgin/abgin/move/drop";

const files = document.getElementById("files");
moveDrop.mount(files);

files.addEventListener(OPEN_EVENT, (event) => {
  const { target, objects } = event.detail;
  console.log(`Open ${target.getAttribute("aria-label")} for ${objects.length} objects`);
});
```

## Without dragging

Not everyone can drag, so give every drop another way, such as a Move to item in the object's [menu](menu.md). These
functions do what a drag does, with the same events and the same words:

```js
import { dropInto, moveOut, outerAreaOf, targetsFor } from "@abgin/abgin/move/drop";

const old = document.querySelector('[data-move="old-report"]');

// Everything that takes it: objects and areas, but not the area it is in.
const targets = targetsFor([old]);

// Into the first of them, as a move; "copy" copies.
if (targets[0]) dropInto([old], targets[0], "move");

// Out of an inner area, into the one around it.
if (outerAreaOf([old])) moveOut([old]);
```

`dropInto` returns whether the objects went. Into an area, each one goes to a free place there, near its start. Into an
object, they shrink into it, as with a drag. `abgin:drop` and `abgin:dropped` say `by: "menu"`.

## What it doesn't do

- A window is moved, never dropped into something.
- It isn't the browser's drag and drop. Files from the computer and things from other windows or tabs don't come in.
- There is no key of its own. From the keyboard, a menu item with `dropInto` does it.
- Touch was tested with an emulated finger in Chromium, Firefox and WebKit, not on a real phone.

## Reference

| Name | Kind | What it does |
|---|---|---|
| `moveDrop` | Behavior, `@abgin/abgin/move/drop` | Mount it on each area whose objects can go somewhere else. It mounts the engine too |
| `data-move-kind` | Attribute, object | What the object is, for the targets to take or not |
| `data-move-accepts` | Attribute, object or area | The kinds it takes, with spaces between, or `*` for all |
| `data-move-opens` | Attribute, object | A drag that rests on it opens it, with `abgin:open` |
| `data-move-target` | Attribute, object or area, set by Move | `yes` or `no`, while a drag is over it |
| `data-move-over` | Attribute, object, set by Move | `yes` or `no`, on what is dragged over a target |
| `move-badge` | Class, set by Move | The plus or the "no" sign on what you hold |
| `move-fill` | Class, set by Move | The fill that grows over a target before it opens |
| `abgin:drop` | Event, target | Before the objects go in. Cancel it and they go back |
| `abgin:dropped` | Event, target | After they went in. Cancel it to say nothing |
| `abgin:open` | Event, object | A drag rested on it: `detail.target`, `detail.objects` |
| `DROP_EVENT`, `DROPPED_EVENT`, `OPEN_EVENT` | Constant, `@abgin/abgin/move/drop` | The names of the three events |
| `accepts()` | Function, `@abgin/abgin/move/drop` | Whether a target takes every one of some objects |
| `targetsFor()` | Function, `@abgin/abgin/move/drop` | Everything that takes some objects, but not the area they are in |
| `dropInto()` | Function, `@abgin/abgin/move/drop` | Moves or copies objects into a target, without a drag |
| `outerAreaOf()` | Function, `@abgin/abgin/move/drop` | The area around the one some objects are in, or `null` |
| `moveOut()` | Function, `@abgin/abgin/move/drop` | Moves objects out into the area around theirs |
