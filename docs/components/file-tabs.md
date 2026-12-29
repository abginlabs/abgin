# File tabs

Use file tabs when people open several things of the same kind and decide which ones stay: the files of an editor, the
queries of a database tool, the orders someone works on. They close a tab, put them in another order, and in a window with
[split panes](split.md) they take one to another pane, or to its edge to open a new one there.

**Any screen,** but dragging to a pane needs the room of a tablet or a computer. On a phone the list scrolls sideways, and
people close and choose.

For the fixed parts of a page, such as Profile and Billing, use [tabs](tabs.md): people don't close those.

```html
<div class="tabs file-tabs">
  <div class="tabs-list" role="tablist" aria-label="Open files">
    <button type="button" class="tab" role="tab" aria-selected="true" aria-controls="menu" data-sort-id="menu.md">menu.md</button>
    <button type="button" class="tab" role="tab" aria-selected="false" aria-controls="prices" data-sort-id="prices.csv" data-unsaved>prices.csv</button>
  </div>
  <div class="tabs-panel" role="tabpanel" id="menu">…</div>
  <div class="tabs-panel" role="tabpanel" id="prices" hidden>…</div>
</div>
```

```js
import { fileTabs } from "@abgin/ui/file-tabs";

fileTabs.mount(document.querySelector(".file-tabs")); // or let @abgin/ui/auto mount it
```

They are [tabs](tabs.md), so `tabs-soft`, `tabs-outline`, the colors and the sizes go with them. The script adds the cross
to each tab and starts the tabs and the [sorting](sortable.md) of the list too.

[Try it in the playground](../../examples/documentation/playground.html?component=file-tabs), with every look. The
[navigation example](../../examples/documentation/navigation.html#file-tabs) has two open files.

## Classes

Element: `<div class="tabs file-tabs">`. CSS: `@abgin/css/components/file-tabs.css` and `sortable.css`. JavaScript:
`@abgin/ui/file-tabs`.

| Class | Meaning |
|---|---|
| `file-tabs` | Goes with `tabs`: people can close and move its tabs |
| `file-tabs-close` | Made by the script: the cross in a tab |

## Settings

| Attribute | Meaning |
|---|---|
| `data-sort-id="menu.md"` | On a tab: its name in the events |
| `data-unsaved` | On a tab: a dot stands in the place of the cross until the pointer comes |
| `data-keep` | On a tab: it has no cross. On the file tabs: their pane stays when the last tab is gone |
| `data-sort-group="files"` | On the list: tabs go to the other lists with the same name, and to the edges of their panes |
| `data-sort-locked` | On a tab: it keeps its place |
| `data-label-unsaved` | On the file tabs: what a screen reader says of an unsaved tab. `Not saved` is the default |
| `data-label-place` | On the file tabs: what it says after a key moved a tab. `{place} of {count}` is the default |

## Panes

Put file tabs into each pane of a split, and give the lists the same `data-sort-group`:

```html
<div class="split" style="block-size: 30rem">
  <div class="split-pane"><div class="tabs file-tabs">…</div></div>
  <div class="split-pane"><div class="tabs file-tabs">…</div></div>
</div>
```

| A tab is dropped | What happens |
|---|---|
| Between other tabs | It stands there |
| On the middle of another pane | It is the last tab of that pane |
| On an edge of a pane | A new pane opens on that side, with half of the room |
| The last tab leaves a pane | The pane closes and gives its room back. The only one stays, empty |

While a tab moves, a field shows the place where it would go.

## JavaScript

```js
import { closeTab, splitTab } from "@abgin/ui/file-tabs";

closeTab(tab); // as its cross does
splitTab(tab, "end"); // a new pane beside this one: start, end, top or bottom
```

| Event | Sent before | `event.detail` |
|---|---|---|
| `abgin:file-close` | a tab closes | `id`, `tab` |
| `abgin:sort` | a tab gets another place or another list | as for [sortable](sortable.md) |
| `abgin:file-split` | a new pane opens | `id`, `tab`, `pane` (which gives half of its room), `side` |
| `abgin:select` | (after another tab was chosen) | `tab`, `panel`, `previous` |

**Ask before unsaved work is lost.** Cancel the event, and call `tab.remove()` when people say so:

```js
document.addEventListener("abgin:file-close", (event) => {
  if (!event.detail.tab.hasAttribute("data-unsaved")) return;
  event.preventDefault();
  askToSave(event.detail);
});
```

**When your app draws the page,** cancel the three events and change your state. The tabs glide to the new order. Give the
new pane `data-split-new` with the `id` of `detail.pane`, and it slides in from there. When a pane has no tab left, call
[`removePane()`](split.md#panes-that-come-and-go).

## Keyboard

| Key | What happens |
|---|---|
| Arrow keys, Home, End | Another tab, as in all [tabs](tabs.md) |
| Delete | Closes the tab. The one that takes its place has the focus |
| Ctrl or Command, Shift and an arrow | Moves the tab one place. Past the last place it goes on in the next pane |

The middle button of a mouse closes a tab too. A finger rests on a tab for a moment to pick it up, so a swipe still scrolls
the list.

## How it moves

| Moment | What you see |
|---|---|
| A tab closes | The ones after it glide into its place |
| People drag a tab | It floats with the pointer, and the others make room |
| It comes over the edge of a pane | A field shows the half where the new pane would open |
| It is dropped there | The new pane slides in from that side |
| The last tab of a pane goes | The pane slides shut |

With reduced motion all of it changes at once.

## Customize it

| Token | Default | What it changes |
|---|---|---|
| `--ab-file-tabs-close` | `1.25em` | The size of the cross with the room around it |

## Do and don't

| Do | Don't |
|---|---|
| Show unsaved work with `data-unsaved`, and ask before it closes. | Close a file with changes at once. |
| Offer "Split right" as a button or in a menu too. | Let dragging be the only way to a second pane. |
| Give each tab a short name. | Write the whole path of a file into its tab. |

## Accessibility

- The cross is only for the pointer: a tab is one thing for a screen reader, which hears that Delete closes it. On a phone,
  offer "Close" in a menu of your app as well.
- An unsaved tab says so.
- After a key moved a tab, its new place is read out.

## Direction

In right-to-left pages the first tab is on the right, `start` is the right side of a pane, and the keys move a tab the way
their arrow points.

## Standard and glass

They have the look of the tabs in every style. The field that shows where a tab would go is the one of
[sortable](sortable.md).
