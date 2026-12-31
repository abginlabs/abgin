# Keyboard and access

Everything you can do to an object with a pointer, you can do without one, and a screen reader hears what happened.
This page lists the keys, what Move says, how to give it words of your own, and what it doesn't do yet. Read
[Move](README.md) first.

```html
<div class="move-area" id="shelf" aria-label="Shelf" data-move-overlap="settle" style="block-size: 14rem">
  <article class="card" data-move="jam" aria-label="Jam" style="--ab-move-x: 1rem; --ab-move-y: 1rem; inline-size: 8rem">
    <div class="card-body">Jam</div>
  </article>
  <article class="card" data-move="honey" aria-label="Honey" style="--ab-move-x: 11rem; --ab-move-y: 1rem; inline-size: 8rem">
    <div class="card-body">Honey</div>
  </article>
</div>
```

```js
import { moveArea, setMoveWords } from "@abgin/abgin/move";

const shelf = document.getElementById("shelf");
setMoveWords(shelf, {
  movable: "movible",
  list: (names) => new Intl.ListFormat("es").format(names),
  movedTo: (names, x, y) => `${names} se movió a ${x}, ${y}.`,
  picked: (name) => `${name} seleccionado.`,
});
moveArea.mount(shelf);
```

Tab to the jam and press the right arrow: it moves 8 pixels, and a screen reader hears "Jam se movió a 24, 16." in
the words given here.

## Keys

On an object with the focus:

| Keys | What they do | Part |
|---|---|---|
| Tab | Goes to the next object, in the order of the page | Engine |
| Arrows | Move it, or the picked objects with it, 8 pixels | Engine |
| Shift with the arrows | Move it 40 pixels | Engine |
| Space | Picks it alone | Engine |
| Ctrl, Cmd or Shift with Space | Adds it to the picked objects, or takes it out | Engine |
| Ctrl+A or Cmd+A | Picks every object in the area | Engine |
| Escape | Clears the picks; during a drag, puts it back | Engine |
| Alt with the arrows | Resizes it, 8 pixels, or 40 with Shift | [Resize](resize-and-snap.md) |
| Shift+F10 or the menu key | Opens its menu | [Menu](menu.md) |
| Ctrl+Z or Cmd+Z | Undoes | [History](history-and-saving.md) |
| Ctrl+Shift+Z, Cmd+Shift+Z or Ctrl+Y | Redoes | [History](history-and-saving.md) |
| Ctrl+Shift with the left or right arrow | Puts a window in that half | [Windows](windows.md) |
| Arrow down on the maximize button | Opens the snap layouts | [Windows](windows.md#snap-layouts) |
| Ctrl+Shift+Up or Down | Fills the area with a window, or gives it back its own size | [Windows](windows.md) |

The arrows move as you see them, also in right-to-left text. Fields, links and buttons inside an object keep their own
keys. During a drag, Ctrl or Cmd turns snapping off, and Ctrl or Alt copies when you [drop](drop.md).

Not everyone can drag, and not everyone can use these keys either. Every move has a way with single clicks or taps too
(WCAG 2.5.7): buttons with `data-move-by`, `data-move-size`, and menu items. See
[moving without dragging](menu.md#moving-without-dragging).

## What a screen reader hears

An object is a `group` with the role description "movable", unless it has a role of its own, and a window is a
`dialog` with the role description "window". Both words can be yours. An object's name comes from `aria-label`, then
`data-move-label`, then its `data-move` name. If it has no tab stop, Move gives it one.

After each change, the area says what happened through a live region of its own:

| When | Move says |
|---|---|
| A move | "Notes moved to 24, 16." The numbers are pixels from the start and the top of the area |
| A move that pushed others | "Notes moved to 24, 16. It pushed To do." |
| A swap | "Notes and To do changed places." |
| No room where it was let go | "There is no free place there; it went back." |
| A move that can't go further | "Notes can't move further that way." |
| A locked object | "Notes is locked." |
| A move button with nothing picked | "Pick an object first." |
| Picking | "Notes picked.", "To do picked. 2 picked.", "All 3 objects picked." |
| A resize | "Notes is now 200 by 120." |
| A drop | "Report moved into Projects.", "Projects doesn't take Photo; it went back." |
| An undo | "Undone: move.", "Nothing to undo." |
| A window | "Mail maximized.", "Mail minimized.", "Mail closed." |

## Your own words

`setMoveWords(root, words)` gives Move words of your own, for another language or a voice of your own. Give it the
document for every area, or an area for that area and the areas inside it. The words nearest to an area count, and the
ones you leave out stay as they were. Call it before the words are needed: a screen reader hears the words of the
moment.

Every word is a string or a function that gets the names, already joined by your `list`. The full list is the
`MoveWords` type. These are the groups:

| Group | Words |
|---|---|
| Names | `list` |
| Moving and picking | `movable`, `locked`, `pickFirst`, `cantMove`, `movedTo`, `pushed`, `swapped`, `noRoom`, `allPicked`, `picked`, `pickedToo`, `unpicked` |
| Arranging | `front`, `back`, `lockChanged`, `linedUp`, `spaceNeedsThree`, `spaced`, `tidied` |
| Resizing | `noRoomForSize`, `cantResizeWay`, `sizeNow`, `cantResize`, `pickResizable` |
| Dropping | `refused`, `wentBack`, `into`, `outOf` |
| Undo and redo | `stepMove`, `stepArrange`, `stepResize`, `stepLock`, `stepLayer`, `stepWindow`, `stepInto`, `undone`, `redone`, `nothingToUndo`, `nothingToRedo` |
| Windows | `windowRole`, `window`, `minimize`, `maximize`, `restore`, `close`, `windowPlaced`, `minimized`, `shown`, `closed`, `dock`, `dockMinimized`, `layouts`, `layoutsOpen`, `windowPart`, `windowFor` |

Each part keeps its own English, so a page pays only for the words of the parts it uses.

## Motion

With reduced motion, nothing travels. Objects go to their place at once, an object that drops into a folder only fades,
and a window that closes or goes to the dock fades too.

## What it doesn't do yet

- Tab follows the order of the page, not the places people gave the objects, so after many moves it can jump around
  the area.
- Which objects are picked is shown, and said when it changes, but it is no state a screen reader keeps: going back to
  a picked object doesn't say so.
- Touch was tested with an emulated finger in Chromium, Firefox and WebKit, not on a real phone, and not with a screen
  reader on a phone.

## Reference

| Name | Kind | What it does |
|---|---|---|
| `setMoveWords()` | Function, `@abgin/move` | Gives an area, or the document, words of your own |
| `MoveWords` | Type, `@abgin/move` | Every word Move says |
| `aria-label` | Attribute, object or area | The name Move says |
| `data-move-label` | Attribute, object | The name Move says, when there is no `aria-label` |
| `data-move-by` | Attribute, button | Moves the picked objects: `left`, `right`, `up` or `down` |
| `data-move-for` | Attribute, button | The id of the area the button works on |
| `data-move-step` | Attribute, button | How far, in pixels. 40 without it |
