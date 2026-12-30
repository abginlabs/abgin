# Icon grid

Use an icon grid where [app icons](app-icon.md), folders, files and [widgets](../widgets/README.md) stand in order: the home screen
of a phone, a desktop in the browser, a launcher, a file window, or the list of all apps. With one small script people
also move them, make folders, and take things away.

**Any screen.** A grid makes as many columns as fit, and its cells follow the size of the icons. A desktop makes as many
rows as fit.

**For rows of text use a [list](list.md),** and for cards in any order people like, [sortable](sortable.md). For a few open
apps in one bar, use a [dock](dock.md).

```html
<ul class="icon-grid" aria-label="Apps">
  <li>
    <a class="app-icon" href="/mail" style="--ab-app-icon-color: oklch(56% 0.19 256)">
      <span class="app-icon-face"><svg …></svg></span>
      <span class="app-icon-label">Mail</span>
    </a>
  </li>
  <li>…</li>
</ul>
```

[Try it in the playground](../../examples/documentation/playground.html?component=icon-grid). The
[navigation example](../../examples/documentation/navigation.html#icon-grid) has a small home screen to rearrange.

```css
@import "@abgin/css/components/app-icon.css";
@import "@abgin/css/components/icon-grid.css";
/* the button that removes an icon, and a count, are in standard.css and */
@import "@abgin/css/components/indicator.css";
```

## Classes

Element: `<ul>` with an `<li>` for each icon. JavaScript: only where people move things, `@abgin/ui/icon-grid`.

| Class | Meaning |
|---|---|
| `icon-grid` | Rows that fill the width |
| `icon-grid-columns` | A desktop: it fills the height, from top to bottom, and an icon may have a cell of its own |
| `icon-grid-wrap` | A longer name goes on in a second line, for files in a window or a launcher. A desktop does so by itself |
| `icon-grid-pages` | Around several grids: pages that people swipe |
| `icon-grid-title` | On an `<li>`: a heading between the icons |
| `icon-grid-remove` | A small button in an `<li>` that takes the icon away. It shows while people arrange, and draws a minus when it is empty |
| `icon-grid-hand` `icon-grid-box` | Made by the script: what is in the hand, and the box that chooses several |

## A home screen

Several grids side by side, with the dots of a [page control](page-control.md) below. A widget, or any card, takes two or four columns
with `data-span`, and small icons fill the holes.

```html
<div class="icon-grid-pages">
  <ul class="icon-grid" id="page-1" aria-label="Page 1" style="--ab-icon-grid-columns: 4">
    <li data-span="2 2"><article class="card">…</article></li>
    <li><a class="app-icon" href="/mail">…</a></li>
  </ul>
  <ul class="icon-grid" id="page-2" aria-label="Page 2" style="--ab-icon-grid-columns: 4">…</ul>
</div>
<nav class="page-control" aria-label="Pages">
  <a class="page-control-dot" href="#page-1" aria-label="Page 1" aria-current="true"></a>
  <a class="page-control-dot" href="#page-2" aria-label="Page 2"></a>
</nav>
```

A finger swipes the pages. Where people may move the icons (`data-icon-grid`), a mouse pulls them too: a quick pull to the side
turns the page, and a mouse that holds still first lifts the icon under it.

| Attribute | Columns and rows |
|---|---|
| `data-span="2 2"` | A small widget |
| `data-span="4 2"` | A wide one. The grid needs four columns or more |
| `data-span="4 4"` | A large one |

The icon, the widget or the [card](card.md) comes first in its `<li>`.

On a desktop a widget has a cell of its own too, the one where it starts. Icons and other widgets stay clear of all the
cells it covers.

## A desktop

It fills the height of its place. Icons follow each other from top to bottom, or stand in a cell of their own, counted
from 1.

```html
<ul class="icon-grid icon-grid-columns" aria-label="Desktop">
  <li style="--ab-icon-grid-x: 1; --ab-icon-grid-y: 2">
    <button class="app-icon app-icon-folder" type="button" aria-expanded="false">…</button>
  </li>
</ul>
```

## Every app, kind by kind

```html
<ul class="icon-grid" aria-label="All apps">
  <li class="icon-grid-title">Work</li>
  <li><a class="app-icon" href="/mail">…</a></li>
  <li class="icon-grid-title">Evening</li>
  <li><a class="app-icon" href="/music">…</a></li>
</ul>
```

## Moving things

Put `data-icon-grid` on the grid and mount the script, or let `@abgin/ui/auto` do it.

```html
<ul class="icon-grid" data-icon-grid aria-label="Apps">
  <li data-icon-id="mail"><a class="app-icon" href="/mail">…</a></li>
</ul>
```

```js
import { iconGrid } from "@abgin/ui/icon-grid";

const grid = document.querySelector(".icon-grid");
iconGrid.mount(grid);
grid.addEventListener("abgin:icon-grid", (event) => {
  const { action, ids, index } = event.detail; // save it: mail is now at place 3
});
```

People drag with a mouse. A finger rests on an icon first, so a swipe still scrolls. The others make room.

| What people do | What happens |
|---|---|
| Drop an app on an app | They become a folder that opens as a panel, with both in it |
| Drop an app on a folder of apps | It goes in, and is drawn small on the face |
| Drag an app out of the open folder | The panel closes, and the app goes where it is dropped. An empty folder goes away |
| Drag a file or a folder over a folder | The folder opens for it and takes it |
| Drag something over an icon with `data-icon-takes` | It takes it as a folder does, and keeps its own look: a bin, a printer |
| Hold something at the side of a page | The next page comes |

A folder takes things into the grid its `popovertarget` or `aria-controls` names. Without one the item leaves the page,
and your app has it from the event.

### On the grid

| Attribute | Meaning |
|---|---|
| `data-icon-grid` | People may move what is in it |
| `data-icon-grid="choose"` | A desktop or a file window: the first press chooses, a double press opens. A box or Ctrl chooses several, and they move together. Use buttons here, not links |
| `data-icon-grid="look"` | Space asks for a [quick look](#a-quick-look), and Shift with Space picks an icon up |
| `data-icon-grid="flat"` | Apps make no folders. `"choose flat"` is both |
| `data-grid-group="files"` | Grids with the same name, or inside one element with a name, give each other icons. Pages, and a folder with its grid, do so by themselves |
| `data-icon-limit="24"` | It takes no more than this many from another grid |
| `data-arranging` | On the grid or the pages: the icons rest loosely, and their remove buttons show |
| `data-label-lift` `data-label-place` `data-label-cell` `data-label-drop` `data-label-back` `data-label-into` `data-label-removed` `data-label-chosen` | What a screen reader says, with `{name}`, `{place}`, `{count}`, `{x}`, `{y}` and `{folder}` in them |
| `data-icon-takes` | On an `app-icon`: things can be dropped on it, though it is no folder. The grid sends `into`, with its item as `target` |
| `data-label-folder` | The name of a new folder. "Folder" without it |

On an item, `data-icon-id` is the name your app knows it by.

### A quick look

On a computer, Space shows what is in a file. Say `look`, and the grid sends `abgin:icon-look` from the item and leaves
the rest to you:

```html
<ul class="icon-grid icon-grid-columns" data-icon-grid="choose look">…</ul>
```

```js
grid.addEventListener("abgin:icon-look", (event) => show(event.detail.id));
```

`event.detail` has the `id` of the item, from `data-icon-id`, and the `item`. Shift with Space picks the icon up then.

### Arranging

Give each item a button that removes it. Holding an icon, or your own button, starts arranging. A press on an empty
place, or Escape, ends it.

```html
<li data-icon-id="mail">
  <a class="app-icon" href="/mail">…</a>
  <button class="btn btn-circle btn-neutral icon-grid-remove" type="button" aria-label="Remove Mail"></button>
</li>
```

```js
import { arrangeIcons } from "@abgin/ui/icon-grid";

edit.addEventListener("click", () => arrangeIcons(grid)); // arrangeIcons(grid, false) ends it
```

### The event

`abgin:icon-grid` comes once for each change, before it is made. It is sent on the grid the icon lands in; on the grid of
the folder or the app it was dropped on; or on the grid it was removed from.

| In `event.detail` | Meaning |
|---|---|
| `action` | `move`, `folder` (two apps make one), `into` (a folder that is there), or `remove` |
| `ids`, `items` | What moved: each `data-icon-id`, and the elements |
| `from`, `to` | The grid it left and the grid it lands in. `to` is `null` where it is in none |
| `index` | Its new place, counted from 0, without the ones that moved with it |
| `cells` | On a desktop, the column and row of each |
| `target` | The item with the app or the folder it was dropped on |

**An app that draws its own grid,** such as React or Vue, cancels the event and changes its data. The script has put
everything back by then, so nothing is in the way, and the icons glide to where they are drawn.

```js
grid.addEventListener("abgin:icon-grid", (event) => {
  event.preventDefault();
  const { action, ids, index } = event.detail;
  if (action !== "move") return;
  setApps((apps) => apps.filter((app) => !ids.includes(app.id)).toSpliced(index, 0, ...apps.filter((app) => ids.includes(app.id))));
});
```

Cancel `remove` to ask first, and call `removeIcon` or remove it yourself when the answer is yes.

### From your own code

```js
import { joinIcons } from "@abgin/ui/icon-grid";

joinIcons(item, folder); // for a menu: "Move to Travel". True when the folder takes it
```

`removeIcon(item)` takes one away. Both send the event.

## Keyboard

A grid that people may change is one Tab stop.

| Key | What happens |
|---|---|
| Arrow keys, Home, End | Go from icon to icon, and on to the next page |
| Enter | Opens the icon |
| Space | Picks it up, and puts it down. With `data-icon-grid="look"`, Shift and Space pick it up |
| Arrow keys, with an icon picked up | Move it |
| Shift and an arrow key, with an icon picked up | Puts it together with the icon on that side |
| Escape | Puts it back, also during a drag. Then it ends arranging |

While people arrange, a tap picks an icon up and a tap on another place puts it there, so nobody has to drag.

## How it moves

| Moment | What you see |
|---|---|
| An icon is picked up | It grows a little and floats, and a soft shape keeps its place |
| It rests between two others | They make room on the `snappy` spring |
| It is over an app or a folder | The app gets smaller and a folder forms around it; a folder tips open |
| It lands | It settles into its cell, or shrinks into the folder |
| People arrange | The icons rock softly, not all at the same time |

With reduced motion nothing rocks or glides, and everything is in its place at once.

## Customize it

| Token | Default | What it changes |
|---|---|---|
| `--ab-app-icon-size` | 3.75rem | On the grid: the size of the icons, and of the cells with them |
| `--ab-icon-grid-columns` | as many as fit | How many columns |
| `--ab-icon-grid-gap` | the `group` gap | The room between the rows |
| `--ab-icon-grid-x`, `--ab-icon-grid-y` | the next free cell | On an item of a desktop: its column and row |

## Do and don't

| Do | Don't |
|---|---|
| Give a phone four columns, and let a wide window have as many as fit. | Set a fixed number of columns for every screen. |
| Save the order when it changes. | Ask people to press Save after each move. |
| Ask before an app with data in it is removed. | Hide the only way to remove something behind a long press: offer a button "Edit" too. |
| Keep one size of icon in a grid. | Mix sizes. The cells can follow only one. |

## Accessibility

- It is a list with a name, so a screen reader says how many things are in it. Give each grid an `aria-label`.
- A screen reader hears that an icon is picked up, each new place, and where it lands.
- Everything a drag does, the keyboard does too. Moving works with two taps while people arrange, and `joinIcons` puts
  "Move to a folder" into a menu.
- What may take an icon changes its shape and size, not only its color.
- The remove button has a target of 28 px and needs a name: "Remove Mail".

## Direction

In right-to-left pages the first icon and the first column of a desktop are at the right, the pages follow to the left,
and the arrow keys go the way they point.

## Standard and glass

The grid has no surface of its own. The icons, the widgets and the panel of a folder bring the material of the style.
