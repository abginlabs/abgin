# Sortable

Use it where people decide the order: a playlist, the columns of a board, the photos of an album, the rows of a table.
They drag an item with a mouse or a finger, or move it with the keyboard.

**Any screen.** On a phone the handle is as big as a finger. Without a handle a finger rests on an item first, so a swipe
still scrolls the page.

```html
<ul class="list sortable" aria-label="Tonight’s set">
  <li class="list-row" data-sort-id="7">
    <button type="button" class="sortable-handle" aria-label="Move Harbor lights"></button>
    <span class="list-content"><span class="list-title">Harbor lights</span></span>
  </li>
  <li class="list-row" data-sort-id="8">
    <button type="button" class="sortable-handle" aria-label="Move Paper boats"></button>
    <span class="list-content"><span class="list-title">Paper boats</span></span>
  </li>
</ul>
```

```js
import { sortable } from "@abgin/ui/sortable";

const list = document.querySelector(".sortable");
sortable.mount(list); // or let @abgin/ui/auto mount it
list.addEventListener("abgin:sort", (event) => {
  const { id, index } = event.detail; // save it: item 7 is now at place 3
});
```

`sortable` goes on the element whose children people sort: a [list](list.md), a column of [cards](card.md), a grid of
pictures, or the `<tbody>` of a [table](table.md). It finds out by itself how they stand.

[Try it in the playground](../../examples/documentation/playground.html?component=sortable), with every look. The
[settings example](../../examples/documentation/settings.html#languages) sorts the languages people read.

## Classes

Element: `<ul>`, `<ol>`, `<div>`, `<tbody>`. JavaScript: `@abgin/ui/sortable`, or the sorting of Livewire or Alpine.

| Class | Meaning |
|---|---|
| `sortable` | Base class, on the element around the items |
| `sortable-handle` | A button in an item. Only this part drags it, and it draws its own grip. An icon inside takes its place |
| `sortable-empty` | Last in the list: what an empty list says |
| `sortable-tilt` | An item in the hand leans into the way it moves |
| `sortable-stretch` | It stretches with the speed |
| `sortable-line` | A line shows where the item will land, in place of a soft slot |
| `sortable-plain` | Only the free room shows it |
| `sortable-layer` `sortable-lane` `sortable-slot` `sortable-lift` | Made by the script while an item moves: the layer over the page, the slot, and the item in the hand |

## Settings

| Attribute | Meaning |
|---|---|
| `data-sort-group="tasks"` | On the list: lists of the same group give each other items |
| `data-sort-limit="3"` | On the list: it takes no more than this many |
| `data-sort-id="7"` | On an item: its id, which the event tells |
| `data-sort-label="Harbor lights"` | On an item: its name for a screen reader. Without it the title of the item is read |
| `data-sort-locked` | On an item: people can't pick it up |
| `data-sort-ignore` | On a part of an item: a press there never starts a drag. Links, buttons and fields need no such mark |
| `data-label-move` `data-label-lift` `data-label-place` `data-label-list` `data-label-drop` `data-label-back` `data-label-full` | On the list: the words a screen reader says, with `{name}`, `{place}`, `{count}` and `{list}` in them |

## JavaScript

The list an item lands in sends `abgin:sort`. `event.detail` has the `id`, the `item`, the lists `from` and `to`, and the
places `oldIndex` and `index`, counted from 0.

**An app that draws its own list,** such as React or Vue, cancels the event and changes its data. The script then leaves the
elements alone, waits for the new ones, and lets everything glide to its place. When nothing changes within 1.2 seconds,
the item goes back.

```js
import { reorder } from "@abgin/ui/sortable";

list.addEventListener("abgin:sort", (event) => {
  event.preventDefault();
  setSongs((songs) => reorder(songs, event.detail.oldIndex, event.detail.index));
});
```

**Livewire 4 and Alpine** have their own sorting. Put `sortable` beside `wire:sort` or `x-sort`, and this script steps aside
and only gives the look. For the keyboard and a screen reader, let this script sort and Livewire save:

```html
<ul class="list sortable" x-on:abgin:sort="$wire.move($event.detail.id, $event.detail.index)">
```

**Move an item yourself,** for a button "Move to the top" or an undo. It glides there, and sends the event too:

```js
import { sortTo } from "@abgin/ui/sortable";

sortTo(item, 0); // sortTo(item, 0, otherList) moves it to another list
```

## Keyboard

| Key | What happens |
|---|---|
| Space or Enter on the handle | Picks the item up, and drops it |
| Arrow keys | Move it. In a board, left and right take it to the next column |
| Home, End | Move it to the start or the end |
| Escape | Puts it back, also during a drag |

Without a handle the item itself takes the focus, and Space picks it up. A tap works too: tap the handle, then the place.

## How it moves

| Moment | What you see |
|---|---|
| An item is picked up | It rises a little and floats, in the material of the style |
| It moves | The others make room on a spring, and a soft slot shows the place |
| The same with `sortable-tilt` | It leans into the way it goes, around the point where you hold it |
| `sortable-stretch` | It gets longer the faster it goes. In Jelly it always does, a little |
| It comes near an edge | What scrolls there scrolls |
| It lands | It settles into the slot |

With reduced motion everything is in its place at once.

## Customize it

| Token | Default | What it changes |
|---|---|---|
| `--ab-sortable-color` | the primary color | The slot, the line, and the ring around a list that takes the item |
| `--ab-sortable-lift` | `0.03` | How much an item grows in the hand. `0` is not at all |
| `--ab-sortable-tilt` | `0`, or `9` with `sortable-tilt` | How far it leans, in degrees |
| `--ab-sortable-stretch` | `0`, or `0.16` with `sortable-stretch` | How much longer it may get |
| `--ab-sortable-offset` | `0` | The room between a list of a group and its ring |

## Do and don't

| Do | Don't |
|---|---|
| Give rows a handle when they have links or fields in them. | Make a row drag that people also want to select text in. |
| Save the order when it changes, and offer an undo. | Ask people to press Save after each move. |
| Offer "Move to the top" in a long list. | Let people drag an item past two hundred others. |

## Accessibility

- The handle is a button with a name, such as "Move Harbor lights". Without a name the script writes one.
- A screen reader hears that an item is picked up, each new place, and where it lands.
- Nobody has to drag: the keyboard and two taps do the same.
- The focus stays on the item that moved, also when a framework draws the list anew.

## Direction

In right-to-left pages a row and a grid start at the right, and the left arrow goes on.

## Standard and glass

The item in the hand is an `overlay` surface, like a popover: opaque in Standard, glass in Glass.
