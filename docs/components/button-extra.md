# Button extras

Small parts that go inside a [button](button.md): a second line, a count, a dot for something new, a key that does the
same, a mark for a link that opens a new tab, and a label that folds away where there is no room. And a dashed line
for a button that adds something.

**Any screen.** A folding label suits a bar that gets narrow on a phone, and the key hint hides itself on a touch screen.

```html
<button type="button" class="btn btn-primary">
  <span class="btn-label">Download<span class="btn-sub">macOS, 42 MB</span></span>
</button>
<button type="button" class="btn">Inbox<span class="btn-count">12</span></button>
<button type="button" class="btn btn-outline" aria-keyshortcuts="Control+K">Search<kbd class="btn-kbd">Ctrl K</kbd></button>
<a class="btn btn-ghost btn-external" href="https://example.com/docs" target="_blank">Read the docs</a>
<button type="button" class="btn btn-outline btn-dash">Add a column</button>
```

[Try it in the playground](../../examples/documentation/playground.html?component=button-extra), with its code for
HTML, React, and Vue.

It also draws the [feedback of a button](button.md#feedback-while-work-runs) while work runs: busy at the button's
size, a tick when it is done, a cross when it failed, and a progress fill.

Each part takes the button's colors and grows with its size: in a `btn-primary btn-lg` button they are larger and in
its text color. Import `@abgin/css/components/button-extra.css` next to the button.

## Classes

Element: inside a `<button>` or an `<a>` with the `btn` class. JavaScript: none. The [tooltip](tooltip.md) script,
`@abgin/ui/tooltip`, shows the name of a folded or icon-only button on hover and focus.

| Class | Meaning |
|---|---|
| `btn-label` | The label in an element of its own, so it can fold away or have a second line. Its lines start on one edge |
| `btn-sub` | A second, smaller line inside `btn-label`, such as a size or a price |
| `btn-fold` | On the button: in a container narrower than 30rem the label folds away and the button turns square around its icon |
| `btn-count` | How many there are, in a quiet capsule after the label |
| `btn-dot` | A dot on the top end corner, for something new. Empty, last in the button |
| `btn-kbd` | A key that does the same, at the end, on a `<kbd>`. Hidden on a touch screen |
| `btn-external` | On a link that opens a new tab: an arrow out of a box after the label |
| `btn-dash` | A dashed line, for a button that adds something: in the label's color on a button with a color, and the strong line of the page on one without. With `btn-outline`, `btn-soft` or `btn-ghost` |
| `btn-split` | On a [button group](join.md): a split button, the main action and a narrow button at its end that opens a menu of other ways to do it |
| `btn-split-toggle` | The narrow button of a split button. Open, it rests pressed and its arrow turns over |
| `btn-say` | Inside a button: what it says, a stack of short texts in one place. The first is its name; each other waits for its moment, named with `data-say` (`holding`, `armed`, `done`, `failed`). The button is as wide as the longest |
| `btn-hold` | A button you hold to confirm, with `data-hold` and `@abgin/ui/button`: a fill sweeps out from where you pressed, then a ring and a tick. In its color: `btn-error` for what can't be undone. Without words, a ring around it fills |
| `btn-copy` | A copy button, with `data-copy-from` and `@abgin/ui/clipboard`: its icon turns into a tick for a moment |

A folding label needs a container to measure: give the bar `container-type: inline-size`.

```html
<div class="toolbar" role="toolbar" aria-label="Message" style="container-type: inline-size">
  <button type="button" class="btn btn-ghost btn-fold">
    <span class="icon" data-icon="box" aria-hidden="true"></span><span class="btn-label">Archive</span>
  </button>
  <button type="button" class="btn btn-ghost btn-square" aria-label="Messages, new ones">
    <span class="icon" data-icon="bell" aria-hidden="true"></span><span class="btn-dot"></span>
  </button>
</div>
```

## How it moves

| Moment | What you see |
|---|---|
| A dot appears | It pops in from nothing on the snappy spring |
| The label folds | The button turns square at once when the bar gets narrow; nothing slides |
| Press | The button gives way as every button does; its parts go with it |

With reduced motion the dot is just there.

## Customize it

| Token | Default | What it changes |
|---|---|---|
| `--ab-btn-dot-color` | `--ab-color-error` | The color of the dot |
| `--ab-btn-dot-ring` | `--ab-color-base-100` | The ring that parts the dot from the button, in the page color |

## Do and don't

| Do | Don't |
|---|---|
| Keep a second line short: a size, a price, a place. | Write a sentence in it. Put that next to the button. |
| Say what the dot means in the button's name, such as "Messages, new ones". | Leave the dot to say it alone. People who don't see it miss it. |
| Show the key that really does the same, and set `aria-keyshortcuts`. | Show a key hint for a key nothing listens to. |
| Mark every link that opens a new tab with `btn-external`. | Open a new tab without warning. |
| Use the dashed line for a button that adds a new thing to a group. | Use it for an ordinary action, or as a disabled look. |

## Accessibility

- A folded label is hidden from sight only: screen readers still read it, and `@abgin/ui/tooltip` shows it on hover
  and focus. An icon-only `btn-square` or `btn-circle` with an `aria-label` gets the same tooltip.
- The dot is drawn and says nothing. Put what it means in the button's name.
- The count is read with the label, "Inbox 12". If that is unclear, give the button an `aria-label`, such as
  "Inbox, 12 unread".
- `btn-external` adds "opens in a new tab" to the name the button is read with.
- The key hint is part of the name too. Set `aria-keyshortcuts` so the shortcut is also announced as one.

## Direction

The count, the key hint and the arrow sit at the end of the label, and the dot on the top end corner: top right, or top
left right to left. The arrow of `btn-external` turns to point where the text goes.

## Standard and glass

The parts have no material of their own: they are drawn in the button's text color, so they suit a solid, a soft, a
glass, or a ghost button alike. In Neumorphism, Clay, Jelly and Skeuo the dashed line is drawn a little stronger, so it
shows on their raised buttons, and in Skeuo the second line keeps its ordinary letters under an uppercase label.

## Limits

A folding label folds by the width of its container, not of the window. A button outside a container that measures
keeps its label.
