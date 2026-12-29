# Masonry

Use it for things of different heights that people look through: cards of recipes, notes, quotes, products with long and
short names, or a wall of photos. They stand in columns, and each one sits close under the one above it, so there are no
holes as in a grid with rows.

**Any screen.** On a phone there is one column of cards, or two of photos. When people compare things, or look for one by
its place, use a grid with rows or a [table](table.md).

```html
<div class="masonry">
  <article class="card">…</article>
  <article class="card">…</article>
</div>
```

```js
import { masonry } from "@abgin/ui/masonry";

masonry.mount(document.querySelector(".masonry")); // or let @abgin/ui/auto mount it
```

[Try it in the playground](../../examples/documentation/playground.html?component=masonry), with every look. The
[meetup example](../../examples/documentation/meetup.html#notes) has the notes that people left.

## Classes

Element: `<div>`, `<ul>` or `<ol>` around cards, pictures or anything else. JavaScript: `@abgin/ui/masonry`.

| Class | Meaning |
|---|---|
| `masonry` | Base class. As many columns as fit |
| `masonry-ordered` | The columns take the items strictly in turn, whatever their heights |
| `masonry-two` | On an item: it takes two columns. Where there is only one, it takes that one |
| `masonry-full` | On an item: it takes all columns, for a heading or something large |

An item with `hidden` takes no place. That is all a filter needs.

## Which one goes where

The first items stand side by side at the top. Each next one goes to the column with the most room. Columns that differ by
less than the gap count as equal, and among those the next one in turn has it. So people still read from side to side, and
the order on the screen stays close to the order in the page.

With `masonry-ordered` the first item is always in the first column, the second in the second, and so on. The order is
exact, and the columns end at more different heights.

## In which browsers

CSS has this layout as `display: grid-lanes`. Safari has it since 26.4, on iPhone, iPad and Mac. Chrome, Edge and Firefox
don't turn it on by themselves yet (December 2026). There the script works out the places by the same rules, and it stops
doing so by itself in every browser that learns the layout.

- **Without the script,** or before it runs, those browsers show a grid with rows: the same columns and the same order, with
  room under the shorter items.
- **`masonry-two` without the script** takes two columns in a window wider than 40rem, and one in a narrower one.
- **On paper** the items stand in rows.

## JavaScript

There is nothing to call. The script notices when items come, go, change their order or their height, and when a picture has
loaded. React, Vue and Livewire can draw the items as they like. The script writes `grid-area` and `margin-block-start` in
the `style` of each item, and puts them back when a framework takes them off.

- **Give pictures `width` and `height`,** so they have their room before they load and nothing jumps.
- **A photo that opens large** is a [gallery](gallery.md) in columns: `<div class="gallery masonry">`. `gallery-columns`
  needs no script, but its order goes down each column.

## How it moves

| Moment | What you see |
|---|---|
| Items come | They fade in one after another, and the others make room |
| Items go, or a filter hides them | What stays glides together into its new place |
| The window changes its width | The items are in their new columns at once |
| An item grows, such as an open accordion | The ones under it follow it |

With reduced motion nothing glides, and new items only fade in.

## Customize it

| Token | Default | What it changes |
|---|---|---|
| `--ab-masonry-size` | `16rem` | The smallest width of a column. There are as many as fit, and they share the width |
| `--ab-masonry-columns` | none | The most columns there may be |
| `--ab-masonry-gap` | `--ab-gap-group` | The room between the items. For photos, `var(--ab-gap-related)` is good |

## Do and don't

| Do | Don't |
|---|---|
| Use it for things people look through in any order | Use it for steps, results by rank, or anything people compare line by line |
| Let the heights follow the content | Give every item the same height. That is a grid |
| Keep wide items few, one in six or so | Mix many wide and narrow items, which leaves holes above the wide ones |
| Use a [sortable](sortable.md) list or a grid of equal cards when people put things in their own order | Put `sortable` on it. While people drag, the others make room in rows and lie over each other |

## Accessibility

The items stay in the order of the page, so the Tab key and a screen reader go through them as you wrote them. On the screen
the next item is beside or a little below the last one. Use a `<ul>` or an `<ol>` when it matters how many there are.

## Direction

In right-to-left pages the first item is at the right, and the next ones follow to the left.

## Standard and glass

Masonry is only a layout and looks the same in every style. The cards in it take their look from the style.
