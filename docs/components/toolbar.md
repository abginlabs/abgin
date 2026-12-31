# Toolbar

Use a toolbar to group related commands into one Tab stop, with arrow keys to move between controls.

**Any screen.**

```html
<div class="toolbar" role="toolbar" aria-label="Formatting">
  <div role="group" aria-label="Style">
    <button type="button" class="btn btn-ghost btn-square" aria-pressed="true" aria-label="Bold"><b>B</b></button>
    <button type="button" class="btn btn-ghost btn-square" aria-pressed="false" aria-label="Italic"><i>I</i></button>
  </div>
  <div role="separator" aria-orientation="vertical"></div>
  <button type="button" class="btn btn-ghost" disabled>Undo</button>
</div>
```

[Try it in the playground](../../examples/documentation/playground.html?component=toolbar), with every color, size, and
look, and its code for HTML, React, and Vue.

The [review commands example](../../examples/documentation/navigation.html#toolbar) keeps commands in one Tab stop. Use the arrows to reach the next command.

## Classes

Element: `<div role="toolbar">`. JavaScript: required (`@abgin/abgin/ui/toolbar`).

| Class | Meaning |
|---|---|
| `toolbar` | Base class |
| `toolbar-xs`, `toolbar-sm`, `toolbar-md`, `toolbar-lg`, `toolbar-xl` | Size; `md` is the default |
| `toolbar-fixed` | It floats at the bottom of the screen, and slides out of it while it is `inert` |

Use [buttons](button.md) and [button groups](join.md) inside the toolbar. They inherit its size unless they have their
own size modifier. `toolbar-fixed` lets it [float at the bottom of the screen](#a-floating-bar). Set `aria-orientation="vertical"` for a column and vertical keyboard navigation.

## A floating bar

A bar that follows people down a long page: the chosen shade and "Add to bag" in a shop, or the tools for the rows that
are selected. `data-show-after` lets it come when it is needed:

```html
<section id="product">…</section>

<div class="toolbar toolbar-fixed" role="toolbar" aria-label="Your choice" data-show-after="product">
  <button type="button" class="btn btn-ghost">Rouge, Fig</button>
  <button type="button" class="btn btn-ghost">Compare</button>
  <button type="button" class="btn btn-primary">Add to bag</button>
</div>
```

It rises when the part with that id has gone out at the top, and sinks away again when it is back. With an empty
`data-show-after` it comes after one screen. `@abgin/abgin/ui/show-after` (or `start()`) watches the page. While the bar
is away it is `inert`, so neither the Tab key nor a screen reader finds it, and it never leaves while the keyboard is in
it. Without the script it is there after a moment, and stays.

To move it yourself, leave `data-show-after` out and set `inert` on the bar. Keep a little room at the end of the page, so
the bar never lies on the last line. On one or two buttons leave `role="toolbar"` out.

## How it moves

| Moment | What you see |
|---|---|
| A `toolbar-fixed` comes or goes | It rises from below the screen on the smooth spring as it fades in, and sinks back |
| Anything else | The bar doesn't move. Its buttons press the way [buttons](button.md#how-it-moves) do |
| Keyboard focus | A focus ring fades in |

## JavaScript

```js
import { toolbar } from "@abgin/abgin";

toolbar.mount(document.querySelector(".toolbar"));
```

`mount()` is idempotent, and `unmount()` restores the original `tabindex` values. The behavior responds to controls
being added, removed, disabled, or hidden. If the page leaves each control in the normal Tab order, omit
`role="toolbar"`.

## Keyboard

| Key | Does |
|---|---|
| Tab, Shift+Tab | Enters and leaves the bar, at the control that had focus last |
| Arrow keys along the bar | The next or the previous control, in visual order, around the ends |
| Home, End | The first, the last control |

Text fields keep their own arrow keys. Navigation skips `disabled` controls and can reach controls marked
`aria-disabled="true"`. Controls inside the toolbar’s popovers have their own keyboard navigation.

## Customize it

| Token | Default | What it changes |
|---|---|---|
| `--ab-toolbar-bottom` | `1.25rem`, more above a home indicator | How far a `toolbar-fixed` stands from the bottom |
| `--ab-toolbar-gap` | `--ab-gap-tight` (6px) | The space between items |
| `--ab-toolbar-padding` | `--ab-gap-tight` (6px) | The space inside |
| `--ab-toolbar-bg` | the page color | The fill. Glass makes it see-through |
| `--ab-toolbar-border` | the border color | The line around it |
| `--ab-toolbar-shadow` | `--ab-elevation-2` | The shadow |
| `--ab-toolbar-radius` | the control radius plus the padding | The corners, so the buttons inside sit concentric |

## Style slots

These are [Look Contract](../LOOK_CONTRACT.md) slots. Standard leaves them unset and draws its own look; a style
such as Clay or Skeuo sets them to draw its own.

| Token | Default | What it changes |
|---|---|---|
| `--ab-toolbar-depth` | Unset | The toolbar: its shadow |

## Do and don't

| Do | Don't |
|---|---|
| Keep the tools people use most in the bar, in the same order on every screen. | Put every action in the bar. Move rare ones into a "More" menu. |
| Give icon-only buttons an `aria-label` and a [tooltip](tooltip.md). | Mix tools for different things in one toolbar. |

## Accessibility

- Name the toolbar and use it for a group of three or more controls.
- Use `aria-pressed` for toggle buttons. Give subgroups `role="group"` and a name, and use `role="separator"` for
  meaningful separators.

## Responsive

The bar is as wide as its controls and wraps when there is no room.

## Direction

Controls and arrow keys follow the direction, also when it changes.

## Standard and glass

A toolbar has the `bar` surface role by default, so its buttons share the bar’s glass material. Set
`data-surface="container"` and `data-glass-group` to leave the bar transparent and group the buttons’ surfaces.

```html
<div class="toolbar" role="toolbar" aria-label="View" data-surface="container" data-glass-group>
  <button type="button" class="btn">Day</button>
  <button type="button" class="btn">Week</button>
</div>
```

The attributes leave standard appearance unchanged. In glass appearance the engine merges eligible nearby buttons on a
shared layer. Without the engine, each button uses its CSS material.
