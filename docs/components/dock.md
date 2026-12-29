# Dock

Use a dock when your page is a place to work with several apps or tools, and people go back and forth between them: an
admin panel with windows, a drawing program, an online desktop. A click starts an app, brings its window to the front,
or brings it back.

**Any screen,** and at home on a large one. On a phone the icons get smaller and the names go away. For the three to five
parts of a phone app, use a [tab bar](tabbar.md).

**It opens nothing by itself.** It draws the bar and tells your page which icon was pressed. Windows from
`@abgin/move` can take it over; the dock needs no other package.

```html
<div class="toolbar dock dock-fixed" role="toolbar" aria-label="Apps">
  <button class="btn btn-info dock-item" type="button" value="mail" data-running aria-current="true">
    <svg …></svg><span class="dock-label">Mail</span>
  </button>
  <button class="btn btn-warning dock-item" type="button" value="notes">
    <svg …></svg><span class="dock-label">Notes</span>
  </button>
  <span role="separator" aria-orientation="vertical"></span>
  <button class="btn btn-ghost dock-item" type="button" value="trash">
    <svg …></svg><span class="dock-label">Trash</span>
  </button>
</div>
```

```js
import { dock } from "@abgin/ui/dock";
import { toolbar } from "@abgin/ui/toolbar";

const apps = document.querySelector(".dock");
toolbar.mount(apps); // one stop for the Tab key, and the arrow keys
dock.mount(apps); // the wave
// or let @abgin/ui/auto mount both, now and later
```

[Try it in the playground](../../examples/documentation/playground.html?component=dock), with the names above the icons
and every size. The [navigation example](../../examples/documentation/navigation.html#dock) opens a few apps.

## Classes

Element: `<div role="toolbar">` with the class [`toolbar`](toolbar.md), of [buttons](button.md). JavaScript: optional
(`@abgin/ui/dock`). Without it, the icon under the pointer grows and the two beside it half as much.

| Class | Meaning |
|---|---|
| `dock` | Base class, next to `toolbar`, which draws the bar in every style |
| `dock-item` | An app, on a `btn` or an [`app-icon`](app-icon.md). A color such as `btn-info` gives the icon its material; `btn-ghost` has none, for a picture that brings its own |
| `dock-label` | The name of the app, inside its button |
| `dock-tips` | No names in the bar. The icon under the pointer or with the focus has its name above it |
| `dock-fixed` | The bar floats at the bottom of the screen, and slides out of it while it is `inert` |
| `dock-xs` `dock-sm` `dock-md` `dock-lg` `dock-xl` | How large the icons are: 32, 40, 48, 56 and 64 px |

The icon is an `<svg>` or an `<img>`. A `role="separator"` parts the apps from other things, such as the trash.

## What an icon says

| Attribute | What you see |
|---|---|
| `data-running` | A dot: the app is open |
| `aria-current="true"` | A line: the app is in front |
| `aria-busy="true"` | A ring around the icon: the app is starting |
| `disabled` | A quiet icon that can't be pressed |

For a count, put the class `indicator` on the icon and an [indicator](indicator.md) in it. It grows with the icon:

```html
<button class="btn btn-info dock-item indicator" type="button" value="mail">
  <svg …></svg><span class="dock-label">Mail</span>
  <span class="indicator-item">4<span class="visually-hidden"> new</span></span>
</button>
```

A screen reader says "Mail 4 new". Leave out `aria-label`: people who speak to their computer say the name they see.

## App icons, folders and pictures in it

An [app icon](app-icon.md) can stand in the dock in place of a button, with the same markup as anywhere else: its own
color or picture, a folder, or a folder of apps. Put `dock-item` on it and name it with `dock-label`. The dock sizes it.
Everything in the table above works on it too.

```html
<button class="app-icon dock-item" type="button" value="photos" data-running>
  <span class="app-icon-face"><img src="photos.png" alt="" /></span>
  <span class="dock-label">Photos</span>
</button>
```

## Open an app

A press sends `abgin:dock` from the icon. Its `detail` has `app`, the `value` of the button, and `running`, whether it
has `data-running`. Give your work to `waitUntil()`, and the ring turns until it is done:

```js
apps.addEventListener("abgin:dock", (event) => {
  const { app, running, waitUntil } = event.detail;
  if (running) bringToFront(app);
  else waitUntil(start(app));
});
```

Your page writes `data-running` and `aria-current`, because only it knows what is open.

### With windows from Move

Put the dock in an area with [windows](../../packages/move/README.md), and give the area the dock's id with
`data-move-dock="apps"`. Each icon stands for the window whose `data-move` is its `value`. Now the marks follow the windows. A press on an icon brings its window to the front or back from where it was minimized,
and a press on the one in front minimizes it, into its icon. A window that has no icon gets one while it is open. What
is left for you is to open an app that isn't running, with `openWindow()`.

## As the menu of an app

With links instead of buttons a dock is the main menu of an app, on a page that is all pictures or play. Use a `<nav>`
without the role, and `aria-current="page"` on the place people are in:

```html
<nav class="toolbar dock dock-fixed" aria-label="Main">
  <a class="btn btn-info dock-item" href="/books" aria-current="page">
    <svg …></svg><span class="dock-label">Books</span>
  </a>
  <a class="btn btn-success dock-item" href="/games">
    <svg …></svg><span class="dock-label">Games</span>
  </a>
</nav>
```

When a page or a player covers the whole screen, set `inert` on the dock. It slides away, and neither the keyboard nor
a screen reader finds it. Take `inert` off and it comes back.

## How it moves

| Moment | What you see |
|---|---|
| The pointer comes to the bar | The icon under it grows upward and its neighbors less, on the `snappy` spring |
| It moves along the bar | The wave follows it at once. What is under the pointer stays under it |
| The arrow keys, Home and End | The wave goes from icon to icon |
| The pointer or the focus leaves | Every icon goes back to its size |
| A `dock-fixed` becomes `inert` | It slides out below the screen, and back in after |
| A finger | Nothing grows, since a finger covers what it presses |

The bar gets wider with its icons and keeps its height, so nothing on the page moves. With reduced motion nothing grows.

Where the icons don't fit, they get smaller, down to 32 px, and the names go away. If even that is too wide, the bar
scrolls.

## Customize it

| Token | Default | What it changes |
|---|---|---|
| `--ab-dock-size` | 3rem | An icon at rest |
| `--ab-dock-zoom` | 1.6 | How much the icon under the pointer grows. `1` turns the wave off |
| `--ab-dock-label-size` | the smallest text of the theme | The names in the bar |
| `--ab-dock-mark-color` | the primary color | The line of the app in front |
| `--ab-dock-mark-size` | 5px | The dot, and how thick the line is |
| `--ab-dock-bend` | 1 | How round the bar is next to its icons |

The tokens of the [toolbar](toolbar.md), such as `--ab-toolbar-gap`, change the bar.

The script writes `data-abgin-dock` on the bar, and `data-dock-fit` with `small` or `scroll` where the icons don't fit.

## Do and don't

| Do | Don't |
|---|---|
| Give each app a color of its own, or its own picture. Here a color says which app it is, not which one matters. | Use a dock for commands such as Save and Undo. That is a [toolbar](toolbar.md). |
| Keep to about ten icons, and the same order every day. | Move the app in front to the start. People remember places. |
| Use short names, one word if you can. | Leave out the name. A picture alone is a riddle. |

## Accessibility

- `role="toolbar"` and an `aria-label` make it one stop for the Tab key. The arrow keys, Home and End go from app to
  app, and Enter opens one.
- The name of each app is text in its button, also with `dock-tips`, where only the eye has to ask for it.
- A screen reader says which app is in front, from `aria-current`. If yours should also say that an app is open, write it
  in `aria-description`, in the language of the page.
- The marks differ in shape, not only in color.

## Direction

In right-to-left pages the first app is on the right, and the arrow keys and the wave go the other way.

## Standard and glass

In Standard the bar is a white plate with full colors on it. In glass the bar is a pane that blurs what is behind it, and
the icons lie on it without a second layer of glass. In Neumorphism, Clay, Jelly and Skeuo each icon is a small piece of
the style's own material.

In pure glass (`data-material="clear"`) each button is clear glass with a trace of its color, and its symbol is a deep
shade of that color, the same as an app icon there. Import `@abgin/styles/glass/dock.css` for it.

The dock keeps to the glass of the stylesheet while its icons grow, because the
[glass engine](../../packages/glass/README.md) draws a surface only while its size rests.
