# History and saving

People change their minds. `@abgin/abgin/move/history` gives an area undo and redo, and `@abgin/abgin/move/layout` writes where
everything is as JSON, and puts it back. Read [Move](README.md) first.

```html
<div class="move-area" id="board" aria-label="Board" data-move-overlap="settle" style="block-size: 18rem">
  <article class="card" data-move="plan" aria-label="Plan" style="--ab-move-x: 1rem; --ab-move-y: 1rem; inline-size: 10rem">
    <div class="card-body">Plan</div>
  </article>
  <article class="card" data-move="notes" aria-label="Notes" style="--ab-move-x: 13rem; --ab-move-y: 1rem; inline-size: 10rem">
    <div class="card-body">Notes</div>
  </article>
  <article class="card" data-move="ideas" aria-label="Ideas" style="--ab-move-x: 1rem; --ab-move-y: 8rem; inline-size: 10rem">
    <div class="card-body">Ideas</div>
  </article>
</div>
<div class="join" role="group" aria-label="History">
  <button type="button" class="btn btn-sm join-item" id="undo" disabled>Undo</button>
  <button type="button" class="btn btn-sm join-item" id="redo" disabled>Redo</button>
</div>
```

```js
import { createScope } from "@abgin/abgin";
import { moveArea } from "@abgin/abgin/move";
import { HISTORY_EVENT, moveHistory } from "@abgin/abgin/move/history";
import { loadLayout, saveLayout } from "@abgin/abgin/move/layout";

const board = document.getElementById("board");
moveArea.mount(board);

// What this person left here last time, if anything. A layout that can't be read changes nothing.
function stored(key) {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null");
  } catch {
    return null;
  }
}
loadLayout(board, stored("board-layout"));

const history = moveHistory(board, createScope());
const undo = document.getElementById("undo");
const redo = document.getElementById("redo");
undo.addEventListener("click", () => history.undo());
redo.addEventListener("click", () => history.redo());

board.addEventListener(HISTORY_EVENT, (event) => {
  undo.disabled = !event.detail.canUndo;
  redo.disabled = !event.detail.canRedo;
  localStorage.setItem("board-layout", JSON.stringify(saveLayout(board)));
});
```

Move a card, then press Undo, or Ctrl+Z (Cmd+Z on a Mac) with the focus on the board: it glides back. Reload the page
and the cards are where you left them.

Mount the area before you start its history: the history starts from the layout it finds. Load a saved layout before
it too, so the first undo doesn't go back to the layout in the markup.

## Undo and redo

`moveHistory(root, scope)` keeps a step by itself after each of these, in the area and in every area inside it:

| What | The step's name |
|---|---|
| A move by a drag, the keyboard or a button | Move |
| An arrangement: align, space evenly, tidy up | Arrange |
| A resize | Resize |
| A lock or an unlock | Lock |
| Bring to front, send to back | Layer |
| A window maximized, put in a half or a corner, restored, minimized or shown | Maximize, Restore, Minimize… |
| A move into another area | Move into Drafts |

Changes that come together make one step: a move that pushes three neighbors is undone as one. The area's own moves,
as when it gets smaller and objects come inside, are no step of anyone's.

Ctrl+Z or Cmd+Z undoes. Ctrl+Shift+Z, Cmd+Shift+Z or Ctrl+Y redoes. The keys work while the focus is in the area, and
not in a field: a field keeps its own undo. After an undo a screen reader hears "Undone: move.", and with nothing left,
"Nothing to undo."

After every change the root sends `abgin:history`. Its detail says `canUndo`, `canRedo`, `kind` (`add`, `undo`, `redo`
or `clear`) and the step's `label`, so you can enable your buttons and show what an undo would undo.

It keeps the last 100 steps. Give it another number with `moveHistory(root, scope, { limit: 30 })`. Dispose of the scope
and the history stops listening.

### Steps of your own

What only your page knows, such as deleting an object, putting files into a closed folder or making a copy, your page
adds as a step, after it did it:

```html
<div class="move-area" id="tray" aria-label="Tray" style="block-size: 12rem">
  <article class="card" data-move="receipt" aria-label="Receipt" style="--ab-move-x: 1rem; --ab-move-y: 1rem; inline-size: 10rem">
    <div class="card-body">Receipt</div>
  </article>
</div>
<button type="button" class="btn btn-sm" id="delete">Delete the receipt</button>
```

```js
import { createScope } from "@abgin/abgin";
import { moveArea } from "@abgin/abgin/move";
import { moveHistory } from "@abgin/abgin/move/history";

const tray = document.getElementById("tray");
moveArea.mount(tray);
const history = moveHistory(tray, createScope());

document.getElementById("delete").addEventListener("click", () => {
  const receipt = tray.querySelector('[data-move="receipt"]');
  if (!receipt) return;
  receipt.remove();
  history.add({
    label: "Delete",
    undo: () => tray.append(receipt),
    redo: () => receipt.remove(),
  });
});
```

The label is what a screen reader hears after an undo: "Undone: delete." Each function puts the page in the state of
that side of the step; the history then takes the layout as it is as the start of the next one.

## Saving and loading

`saveLayout(root)` gives where everything is, in the area and every area inside it that has an id, as plain data you
can turn into JSON:

```json
{
  "version": 1,
  "areas": [
    {
      "id": "board",
      "width": 640,
      "height": 288,
      "objects": [
        { "name": "plan", "x": 16, "y": 16, "width": 160, "height": 58, "sized": false, "layer": 0, "locked": false }
      ]
    }
  ]
}
```

- Areas are known by their id, objects by their `data-move` name. Keep both the same from visit to visit.
- `x` and `y` are CSS pixels from the start and the top of the room inside the area. `width` and `height` of an area are
  that room.
- `sized` says the object has a size of its own, from a resize. Without it, its size comes from its content again.
- A window keeps its half, its corner or its share of the room, whether it is minimized, and where it goes back to.

`loadLayout(root, data)` puts it all back. Objects go back into the area they were saved in, when both are on the
page. Objects that aren't on the page are left out, and objects the layout doesn't name stay where they are. Pass
`{ animate: true }` to let them glide.

It returns `false` and changes nothing when the data is no saved layout at all, such as a broken string or another
version. Of a layout that is partly damaged, by a hand or an older app, it puts back what it can read.

Move fetches nothing and saves nothing by itself. Keep the JSON wherever your app keeps things: the browser's storage,
your server, a file.

### On another screen

Places are pixels, so a layout saved on a wide screen meets a narrower area on a phone. Then:

- Places come closer together across the width, in proportion. Heights and places down the area stay as saved.
- Objects that would now cover each other step aside to the nearest free place, unless one was set on the other on
  purpose, covering at least half of the smaller one.
- An area that is now too short for them grows.

A layout this squeezed is often hard to use. See [on a small screen](README.md#on-a-small-screen).

## Reference

| Name | Kind | What it does |
|---|---|---|
| `moveHistory()` | Function, `@abgin/abgin/move/history` | Undo and redo for an area and the areas inside it. Takes the root, a scope, and `{ limit }` |
| `add()` | History | Adds a step your page did itself: `{ label, undo, redo }` |
| `undo()`, `redo()` | History | Undoes or redoes a step. Returns whether there was one |
| `canUndo()`, `canRedo()` | History | Whether there is a step to undo or redo |
| `top()` | History | The step an undo would undo, or `null` |
| `clear()` | History | Forgets every step, as after a reset |
| `rebase()` | History | Takes the layout as it is now as the start of the next step, after a change that is no step |
| `abgin:history` | Event, root | After a step was kept, undone or redone, or the history cleared: `detail.canUndo`, `detail.canRedo`, `detail.kind`, `detail.label` |
| `HISTORY_EVENT` | Constant, `@abgin/abgin/move/history` | The name of that event |
| `saveLayout()` | Function, `@abgin/abgin/move/layout` | Where everything in an area and the areas inside it is, as data |
| `loadLayout()` | Function, `@abgin/abgin/move/layout` | Puts a saved layout back. Returns `false` when the data is none |
| `sameLayout()` | Function, `@abgin/abgin/move/layout` | Whether two layouts put everything in the same places, sizes, layers and areas |
| `SavedLayout`, `SavedArea`, `SavedObject` | Type, `@abgin/abgin/move/layout` | The shape of a saved layout |
