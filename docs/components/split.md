# Split panes

Use split panes when people work in two or more areas at once and want to choose how large each one is: the files, the code
and the terminal of an editor, or the folders, the messages and the open message of a mail app. They drag the line between
two areas.

**Any screen,** but best on a computer or a tablet. On a phone there is rarely room for two areas. Let the panes stand one under the other
with `split-stack`, or let the extra ones close: a pane that can close does so by itself when the window is too narrow.

```html
<div class="split" style="block-size: 30rem">
  <nav class="split-pane" aria-label="Folders" style="--ab-split-size: 16rem; --ab-split-min: 10rem" data-split-closes>…</nav>
  <main class="split-pane" aria-label="Messages">…</main>
</div>
```

```js
import { split } from "@abgin/ui/split";

split.mount(document.querySelector(".split")); // or let @abgin/ui/auto mount it
```

You write the panes, and the script puts the lines between them. The sizes are plain CSS, so the page stands right before
the script runs. A pane keeps the unit you wrote: `16rem` stays 16rem in a wider window, and `30%` stays 30 percent. A pane
without a size takes the rest.

[Try it in the playground](../../examples/documentation/playground.html?component=split), with every look. The
[code example](../../examples/documentation/code.html#split) has the files of a project beside the open one.

## Classes

Element: `<div>`, with panes of any element. JavaScript: `@abgin/ui/split`.

| Class | Meaning |
|---|---|
| `split` | Base class. The panes stand side by side. Give it a height |
| `split-vertical` | The panes stand one above the other |
| `split-pane` | One area. It scrolls by itself when its content is larger |
| `split-rail` | On a pane that can close: a strip stays, for icons |
| `split-label` | Words beside the icons of a `split-rail`. They fade when only the strip is left |
| `split-grip` | The line has a grabber on it |
| `split-gap` | There is room between the panes, with a grabber in it. Make each pane a [card](card.md) |
| `split-quiet` | The line shows only when the mouse comes near, or the keyboard is on it |
| `split-stack` | On a phone the panes stand one under the other, without lines |
| `split-handle` `split-grabber` | Made by the script: the line, and the grabber on it |

A split can be a pane of another split: `<div class="split split-vertical split-pane">`. Where the lines of both meet, one
hand moves both.

A pane that holds a split is never smaller than what the panes in it need. Give it a `--ab-split-min` of its own when it
should stay larger than that.

You may write a `split-handle` yourself, for example to give one line stops of its own, or `aria-disabled="true"` so that it
stays where it is.

## Settings

| Attribute | Meaning |
|---|---|
| `data-split-closes` | On a pane: people can close it, by pulling its line past the smallest size |
| `data-split-closed` | On a pane: it is closed. Write it for a pane that is closed at the start |
| `data-split-toggle="files"` | On a button anywhere on the page: opens and closes the pane with this `id` |
| `data-split-large="editor"` | On a button anywhere on the page: gives the pane with this `id` all the room, and with the next press everything its place back |
| `data-split-new="editor"` | On a pane your app adds: the `id` of the pane whose half it takes. Without it that is the one before it |
| `data-split-stops="33.3% 50%"` | On the split or on one line: places where the line likes to stop, counted from the start |
| `data-persist="mail"` | On the split: the browser remembers the sizes under this name |
| `data-label-handle` | On the split: how a line is called. `Resize {name}` is the default, with the label or the heading of the pane before it |

## JavaScript

```js
import { largePane, removePane, setSplit, splitTo, toggleSplit } from "@abgin/ui/split";

toggleSplit(files); // open or close
toggleSplit(files, true); // open
splitTo(files, "20rem"); // any CSS length, or a percentage
splitTo(files, null); // back to the size of your CSS
largePane(editor); // all the room, and back with the next call
largePane(editor, false); // back
removePane(preview); // slides shut, and leaves the page
```

**The event `abgin:split`** is sent on the split when people let a line go, after a key, after a button, and when a pane came
or went. `event.detail` has the `sizes`, one text for each pane, `closed`, one yes or no for each, and `large`, the place of
the pane that has all the room, or `null`.

**Remember the sizes on your server** in place of the browser:

```js
split.addEventListener("abgin:split", ({ detail }) => {
  save({ sizes: detail.sizes, closed: detail.closed });
});

setSplit(split, saved.sizes, saved.closed);
```

When a framework draws the page anew and takes the sizes off, the script puts them back.

### Panes that come and go

Add a pane to the page, or show one that was `hidden`, and it slides in beside the others. It takes half of the pane before
it, or its own `--ab-split-size`. When it goes, that pane gets the room back. A pane that your app draws in the place of
another one has its size, and nothing moves.

Use `removePane()` to close a pane for good. It slides shut with what is in it, and then it leaves the page. An app that
draws the page itself says how:

```js
import { removePane } from "@abgin/ui/split";

removePane(element, () => setPanes((panes) => panes.filter((pane) => pane.id !== element.id)));
```

A split that your app has just drawn around a pane starts with the new one sliding in, when that pane has `data-split-new`
with the `id` of the first.

### One large pane

`largePane()`, or a button with `data-split-large`, gives one pane all the room for a while. The others slide away with
their lines and wait, so what is in them is as it was when they come back. A pane in a split that is a pane itself fills the
splits around it too. Put an element between them where it should stop. Any other change, such as a button that opens the
terminal, brings all panes back first.

## Keyboard

Every line can be reached with Tab.

| Key | What happens |
|---|---|
| Left and right arrow | Move the line. In a `split-vertical`, up and down |
| Shift and an arrow | Move it five times as far |
| Home, End | The pane before the line gets as small or as large as it can |
| Enter | Closes the pane beside the line, or opens it. When none can close, the line goes back to its first place |
| Escape | While dragging: everything goes back to where it was |

A line that is pressed twice goes back to its first place as well.

## How it moves

| Moment | What you see |
|---|---|
| People drag a line | It follows the hand. When a pane is at its smallest, the next one gives way |
| At the end | The grabber gives a little and springs back |
| Past the smallest size | A pane that can close glides shut. Its content keeps its shape and slides under the line |
| Near a stop | The line jumps to it, and lets go again when the hand goes on |
| A pane comes, or goes | It slides in from its line, or shut behind it, and its neighbor gives and takes the room |
| One pane gets all the room | The others slide away under their lines, and come back the same way |
| A button, a key, or two presses | The panes glide to their new sizes |

With reduced motion the panes change at once.

## Customize it

| Token | Default | What it changes |
|---|---|---|
| `--ab-split-size` | the rest | On a pane: its size, such as `16rem` or `30%` |
| `--ab-split-min` | `0`, or 160 pixels when it can close, or what the panes in it need | On a pane: the smallest size |
| `--ab-split-max` | none | On a pane: the largest size |
| `--ab-split-rail` | `3.5rem` | On a pane with `split-rail`: how wide the strip is |
| `--ab-split-line` | `--ab-color-border` | The color of the line |
| `--ab-split-active` | `--ab-color-primary` | Its color in the hand, under the mouse, and with the focus |
| `--ab-split-room` | one line, or `--ab-gap-group` with `split-gap` | How thick the line is |
| `--ab-split-reach` | 6 pixels, 18 for fingers | How far beside the line it can be taken |
| `--ab-split-radius` | `0`, or `--ab-radius-container` with `split-gap` | The corners of the panes |

## Do and don't

| Do | Don't |
|---|---|
| Give each pane a smallest size at which it still makes sense. | Let a list shrink until only its first letters are left. |
| Add a button for a pane that can close. | Hope that people find the line at the edge. |
| Use two or three panes. | Fill a screen with six, each too small to work in. |

## Accessibility

- A line follows the [window splitter pattern](https://www.w3.org/WAI/ARIA/apg/patterns/windowsplitter/) of the W3C: it is a
  `separator` with the focus, and says where it is between 0 and 100 percent.
- Give each pane an `aria-label` or a heading. The line takes its name from it: "Resize Folders".
- Nobody has to drag: keys, a button and two presses do the same.
- A pane that scrolls and holds nothing Tab stops at becomes a stop itself, so people can scroll it with the arrow keys.
- A closed pane can't be reached with Tab, and a focus inside goes to the line. With `split-rail` the strip stays usable.

## Direction

In right-to-left pages the first pane is on the right, and a line moves the way the arrow key points.

## Standard and glass

The panes have no surface of their own. Put a split into a [card](card.md), or use `split-gap` with a card for each pane:
then they take the look of the style, glass included.
