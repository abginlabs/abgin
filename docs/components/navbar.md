# Navbar

Use a navbar for a site’s brand, main links, and actions. Mark the current page from your application.

**Any screen.**

```html
<nav class="navbar" aria-label="Main">
  <a class="navbar-brand" href="/">Abgin</a>
  <button type="button" class="btn btn-ghost navbar-toggle" popovertarget="main-links">Menu</button>
  <ul class="navbar-items" id="main-links" popover>
    <li><a class="navbar-link" href="/docs" aria-current="page">Docs</a></li>
    <li><a class="navbar-link" href="/blog">Blog</a></li>
  </ul>
  <div class="navbar-end">
    <button type="button" class="btn btn-primary">Sign up</button>
  </div>
</nav>
```

[Try it in the playground](../../examples/documentation/playground.html?component=navbar), with every color, size, and
look, and its code for HTML, React, and Vue.

The [Background and Navbar example](../../examples/documentation/optical.html#navbar) shows a Standard bar, CSS Glass, and explicit optical rendering over a declared image.

## Classes

Element: `<nav>`, `<header>`. JavaScript: none.

| Class | Meaning |
|---|---|
| `navbar` | Base class |
| `navbar-brand` | The name of the site or application |
| `navbar-items` | The list of links |
| `navbar-link` | A link of the bar |
| `navbar-end` | Actions, at the end of the bar |
| `navbar-toggle` | The button that opens the list in a narrow bar (with `btn`) |
| `navbar-xs`, `navbar-sm`, `navbar-md`, `navbar-lg`, `navbar-xl` | Size; `md` is the default |
| `navbar-floating` | Distance to the edges, rounded corners, a border |
| `navbar-sticky` | Stays at the top while its container scrolls |
| `navbar-mega` | An item of the bar that opens a mega menu: a `<button>` with `navbar-link` and `popovertarget`. A chevron turns while it is open |
| `navbar-mega-panel` | The wide panel of a mega menu, a popover right after its button, under the whole bar |
| `navbar-mega-group` | One group of pages in the panel, a `<section>` named by its title. The groups sit side by side |
| `navbar-mega-title` | The title of a group, a heading |
| `navbar-mega-list` | The list of links of a group |
| `navbar-mega-link` | A page in a group: its name, and a note under it |
| `navbar-mega-note` | A short line under a link that says what the page is |

Children wrap when there is no room. `navbar-end` is pushed to the end; everything else keeps its order.

## A mega menu

A big site can show its pages in groups, in a wide panel that opens under the bar. Make the item a button with
`navbar-mega` and put a `navbar-mega-panel` popover right after it:

```html
<nav class="navbar" aria-label="Main">
  <a class="navbar-brand" href="/">Abgin</a>
  <ul class="navbar-items">
    <li>
      <button type="button" class="navbar-link navbar-mega" popovertarget="products">Products</button>
      <div class="navbar-mega-panel" popover id="products">
        <section class="navbar-mega-group" aria-labelledby="build">
          <h2 class="navbar-mega-title" id="build">Build</h2>
          <ul class="navbar-mega-list">
            <li>
              <a class="navbar-mega-link" href="/components">
                Components <span class="navbar-mega-note">Parts ready to use</span>
              </a>
            </li>
            <li>
              <a class="navbar-mega-link" href="/styles">
                Styles <span class="navbar-mega-note">Six looks for one page</span>
              </a>
            </li>
          </ul>
        </section>
        <section class="navbar-mega-group" aria-labelledby="learn">
          <h2 class="navbar-mega-title" id="learn">Learn</h2>
          <ul class="navbar-mega-list">
            <li><a class="navbar-mega-link" href="/docs">Documentation</a></li>
          </ul>
        </section>
      </div>
    </li>
    <li><a class="navbar-link" href="/pricing">Pricing</a></li>
  </ul>
</nav>
```

The browser opens and closes it, one panel at a time; Escape and a tap outside close it, with no script. The panel is
as wide as the bar, a gap below it, and its groups sit side by side, as many as fit. In a narrow bar it opens over the
opened list, as one column. Where the browser can't place it by the bar, it opens under the top of the screen, as wide
as the screen less a gap.

## How it moves

| Moment | What you see |
|---|---|
| Hover a link | It tints |
| Press a link | It tints a little more |
| Keyboard focus | A focus ring fades in |
| A mega menu opens | The panel fades in and drops a little into place; the chevron turns over |
| A mega menu closes | The panel is gone at once, and the chevron turns back |

The bar itself stays where it is. On narrow screens the list that opens from the button shows at once. With reduced
motion a mega menu opens at once.

## Responsive

The bar is a size container. Below 40rem of its own width:

- A list with `popover` collapses into a panel below the bar. The `navbar-toggle` button opens it. The browser handles
  Escape, outside presses, and focus return. Resizing to a wide bar while the panel is open leaves it usable until
  dismissal.
- A list without `popover` wraps onto its own line.

`navbar-sticky` sticks to the top of its scroll container. To pin a bar to the viewport, set `position: fixed` and
reserve space for it in your layout.

## Customize it

| Token | Default | What it changes |
|---|---|---|
| `--ab-navbar-height` | a control height plus `16px` | The least height. The size classes set it |
| `--ab-navbar-gap` | `--ab-gap-group` (16px) | The space between the groups |
| `--ab-navbar-bg` | the page color | The fill. Glass makes it see-through |
| `--ab-navbar-border` | the border color | The line under it |
| `--ab-navbar-shadow` | `--ab-elevation-2` | The shadow |
| `--ab-navbar-radius` | `0` | The corners. `navbar-floating` rounds them |
| `--ab-navbar-current` | primary, deep enough to read | The link of the current page and its line |

## Do and don't

| Do | Don't |
|---|---|
| Keep it to about five main links. | Put every page of the site in the bar. |
| Show where people are with `aria-current="page"`. | Show a row of links that runs off a phone screen. Move them into a [drawer](drawer.md), or use a [tab bar](tabbar.md). |

## Accessibility

- Give the `<nav>` a distinct name with `aria-label`. A page-level `<header>` can surround it as the banner.
- Set `aria-current="page"` on the current link. The style distinguishes it with a line and a heavier font weight besides the color.
- Use a native list of links for site navigation. `role="menubar"` is reserved for application commands.
- A mega menu's button says "Products, collapsed" and "expanded" by itself, from `popovertarget`. Name each group by
  its title with `aria-labelledby`, so a screen reader says the group before its links. Use the heading level that
  fits the page. The current page in the panel takes `aria-current="page"` too.
- Links have a minimum height of 24 px, which increases to 44 px for coarse pointers. Add a skip link before the bar at
  the page level.

## Keyboard

Tab and Shift+Tab, Enter; Escape closes the opened list and returns focus to its button. In a mega menu, Tab goes from
its button into the panel, through the groups in order, and on to the next item of the bar.

## Direction

Brand, links, and actions follow the inline axis of the bar. The opened list spans the viewport in both directions.
The groups of a mega menu start on the right from right to left.

## Standard and glass

The navbar uses the `bar` surface role. In glass appearance the built-in material targets 4.5:1 for text, and buttons
inside share the bar material. The opened link list remains an opaque panel above the bar.

- `navbar-floating` has a distance to the edges, rounded corners, and a border; it is the usual shape of a glass bar.
- Over a declared source (`data-backdrop-source`) that scrolls with the bar, the engine draws the bar. A sticky or fixed bar moves
  against its backdrop and keeps the CSS material.
- `data-glass-group` on a part of the bar with `data-surface="container"` merges the buttons in it (see [toolbar](toolbar.md)).

## Fallbacks

The list remains in the page when the Popover API is unavailable. A popover opens at the top of the viewport if CSS
anchor positioning is unavailable.

## Limits

One list becomes a panel. A second level of navigation is a [dropdown](dropdown.md) in the bar.
