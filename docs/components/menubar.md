# Menu bar

The menus of an application in a row, such as File, Edit and View. Use it in an app with many commands: an editor, a
desktop, a tool that stays open all day.

**Any screen.**

```html
<div class="menubar menubar-sm" role="menubar" aria-label="Notes">
  <button type="button" class="btn btn-ghost" role="menuitem" popovertarget="file-menu" aria-haspopup="menu">File</button>
  <ul class="dropdown-menu menu" popover id="file-menu" role="menu" aria-label="File">
    <li role="none"><button type="button" class="menu-item" role="menuitem">New note <kbd class="kbd">Ctrl N</kbd></button></li>
    <li role="none"><button type="button" class="menu-item" role="menuitem">Print <kbd class="kbd">Ctrl P</kbd></button></li>
    <li role="separator"></li>
    <li role="none"><button type="button" class="menu-item" role="menuitem">Close</button></li>
  </ul>

  <button type="button" class="btn btn-ghost" role="menuitem" popovertarget="view-menu" aria-haspopup="menu">View</button>
  <ul class="dropdown-menu menu" popover id="view-menu" role="menu" aria-label="View">
    <li role="none"><button type="button" class="menu-item" role="menuitemcheckbox" aria-checked="true">Side bar</button></li>
    <li role="none"><button type="button" class="menu-item" role="menuitem">Zoom in <kbd class="kbd">Ctrl +</kbd></button></li>
  </ul>
</div>
```

[Try it in the playground](../../examples/documentation/playground.html?component=menubar), with every size and look, and
its code for HTML, React, and Vue.

The [navigation example](../../examples/documentation/navigation.html#menubar) has the menus of a small editor.

Each button is followed by the menu it opens. The buttons are [buttons](button.md), the menus are
[dropdowns](dropdown.md) with a [menu](menu.md) in them, so everything those can do works here: submenus, checked items,
items that are off, and the name of a key at the end ([kbd](kbd.md)).

## Classes

Element: `<div role="menubar">`. JavaScript: required (`@abgin/abgin/ui/menubar`, with `@abgin/abgin/ui/dropdown` for the menus).
Load `@abgin/abgin/css/components/menubar.css` with it.

| Class | Meaning |
|---|---|
| `menubar` | Base class |
| `menubar-xs`, `menubar-sm`, `menubar-md`, `menubar-lg`, `menubar-xl` | Size of the bar and its menus; `md` is the default |

## Where it stands

It has no fill of its own. In a window it comes right after the [window bar](window-bar.md), and its first name begins
where the title does:

```html
<section class="card">
  <header class="window-bar">…</header>
  <div class="menubar menubar-sm" role="menubar" aria-label="Notes">…</div>
  <div class="card-body">…</div>
</section>
```

At the top of a desktop it is a bar of its own. Add `toolbar` for its surface:

```html
<div class="toolbar menubar menubar-sm" role="menubar" aria-label="Notes">…</div>
```

Over a photo, [`data-theme-behind`](../THEMES.md#words-on-a-photo) gives it dark or white words, whichever can be read
there.

## Checked items

An item that is on or off has `role="menuitemcheckbox"` and `aria-checked`. One of several has `role="menuitemradio"`,
in a `role="group"`. The menu changes the mark, and your app listens to `abgin:check`, which the item sends just before.
`detail.checked` is what it will be. Call `preventDefault()` when your app says no, or sets `aria-checked` itself as React does:

```html
<li role="none"><button type="button" class="menu-item" role="menuitemcheckbox" aria-checked="true">Side bar</button></li>
```

```js
menubar.addEventListener("abgin:check", (event) => showSideBar(event.detail.checked));
```

## How it moves

| Moment | What you see |
|---|---|
| The first menu opens | It comes as every dropdown does |
| People go on to the next menu | It is there at once. Nobody waits for a menu they pass by |
| The last one closes | It fades as every dropdown does |

## JavaScript

```js
import { dropdown, menubar } from "@abgin/abgin";

dropdown.mount(document);
menubar.mount(document.querySelector(".menubar"));
```

`start()` does both. The menus have to stand in the bar. Menus and items can come, go and change at any time, such
as when another window comes to the front.

The bar shows the name of a key, it doesn't listen to it. Do that in your app, and say it in `aria-keyshortcuts` on the
item too.

## Keyboard

| Key | Does |
|---|---|
| Tab, Shift+Tab | Enters and leaves the bar, at the name that had the focus last |
| Arrow keys to the side | The next or the previous name. While a menu is open, the next or the previous menu |
| Arrow down, Enter, Space | Opens the menu at its first item |
| Arrow up | Opens it at its last item |
| Home, End | The first, the last name |
| A letter | The next name that starts with it |
| Escape | Closes the menu, and the focus is on its name again |

In a menu the arrows, Home, End and letters go from item to item. An arrow to the side opens a submenu where there is one.

## With the pointer

A press opens a menu. While one is open, the others open as the pointer comes to their names. On a touch screen a tap opens
each.

## Customize it

| Token | Default | What it changes |
|---|---|---|
| `--ab-menubar-height` | `--ab-control-height-md` | How tall the bar is. The size classes set it |
| `--ab-menubar-padding` | `--ab-control-padding-md` | How far the first name stands from the edge, and the names from each other |
| `--ab-menubar-font-size` | `--ab-control-text-md` | The size of the names |

The settings of [buttons](button.md#customize-it) and [dropdowns](dropdown.md) work on the bar too.

## Do and don't

| Do | Don't |
|---|---|
| Use the names people know: File, Edit, View, Help. | Use it for the pages of a website. That is a [navbar](navbar.md). |
| Keep each name to one word. | Hide the only way to something in it. Show the main actions as buttons too. |
| Turn an item off when it can't be used now. | Take it away, so the others move. |

## Accessibility

- `role="menubar"`, `role="menu"` and the roles of the items belong together, and the scripts bring their keys. Without
  the scripts leave the roles out.
- Name the bar after its app with `aria-label`, and each menu after its button.
- The whole bar is one Tab stop.

## Direction

In right-to-left pages the first name is on the right, and the left arrow goes to the next one.

## Standard and glass

The names are ghost buttons in every style, and the one whose menu is open keeps a wash. The menus are the panels of the
style: glass, clay, jelly.
