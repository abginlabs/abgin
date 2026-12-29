# Beads on a string

Use beads for a few things that belong together and may be fun: what a group has pinned, the guests of a party, the days of
a trip. They hang on a string, swing when the pointer passes, and people can pull them. A garland or a curtain of small
beads is decoration for an invitation or a party page.

**Any screen.** A string beside a page needs the room of a tablet or a computer; on a phone use a garland, or one string in
a panel.

```html
<ul class="beads" aria-label="For the weekend">
  <li>
    <a class="btn btn-primary btn-circle" href="/house" aria-label="The house">…</a>
    <span class="beads-label"><strong>The house</strong><small>Ours until Sunday</small></span>
  </li>
  <li aria-hidden="true"><span class="beads-seed"></span></li>
</ul>
```

```js
import { beads } from "@abgin/ui/beads";

beads.mount(document.querySelector(".beads")); // or let @abgin/ui/auto mount it
```

The first thing in an item is the bead: a round [button](button.md), an [avatar](avatar.md), a picture. Without the script
all of it hangs still in the same places, so nothing jumps when the script comes.

[Try it in the playground](../../examples/documentation/playground.html?component=beads). The
[meetup example](../../examples/documentation/meetup.html#start) has a garland.

## Classes

Element: a `<ul>` or `<ol>` with an `<li>` for each bead. CSS: `@abgin/css/components/beads.css`. JavaScript:
`@abgin/ui/beads`.

| Class | Meaning |
|---|---|
| `beads` | A string that hangs down |
| `beads-garland` | It hangs between two sides, and its middle sags |
| `beads-curtain` | On a `<div>` around several strings: they hang beside each other |
| `beads-label` | A name beside a bead, or under it in a garland, with a `<small>` for a second line |
| `beads-seed` | A small round bead that is only there to be pretty |

## Settings

| Attribute | Meaning |
|---|---|
| `data-beads-loose` | On the list: a bead that is pulled far enough comes off, and so does the one with the focus with Delete |
| `data-beads-fixed` | On an item: nobody can pull it |

## Beads that come and go

A bead you add grows on its place, and the ones around it make room. `hangBead()` lets it fly there instead, from an
element or from a place in the window:

```js
import { hangBead, swingBeads } from "@abgin/ui/beads";

list.append(item);
hangBead(item, message);

swingBeads(list, 6); // a push: 1 is a breath, 10 a gust, below 0 to the left
```

With `data-beads-loose` a bead sends `abgin:bead` when it comes off, with the `item` in `event.detail`. Cancel it to keep
the bead, or when your app draws the list itself and takes the item out of its own data.

## How it moves

| Moment | What you see |
|---|---|
| The string comes into view | It swings a little once, so people know that it can |
| The pointer passes | The near beads go along. The one under the pointer comes to rest |
| People pull a bead | The string goes with it, and swings back after |
| A loose bead is pulled far | It turns pale and small: let go, and it is off |
| A bead comes with `hangBead()` | It flies in an arc to its place |

With reduced motion nothing swings or flies. Pulling still moves a bead, and it goes back at once. Nothing is measured while
the string is still.

## Customize it

| Token | Default | What it changes |
|---|---|---|
| `--ab-beads-drop` | `4rem` | The string over the first bead |
| `--ab-beads-gap` | `--ab-gap-section` | The string between two beads |
| `--ab-beads-slack` | `1.08` | How much longer than its way a garland is |
| `--ab-beads-reach` | `150px` | How far a loose bead is pulled until it comes off |
| `--ab-beads-size` | The height of a button | The width of the widest bead |
| `--ab-beads-string` | `2px` | How thick the string is |
| `--ab-beads-color` | A gray of the page | The color of the string |
| `--ab-beads-color-seed` | The main color | The color of the small beads |

## Do and don't

| Do | Don't |
|---|---|
| Hang four to seven things on a string. | Hang a long list there. Use a [list](list.md). |
| Offer "Remove" in a menu of the bead too. | Let pulling be the only way. |
| Hide beads that are only pretty with `aria-hidden="true"`. | Let a screen reader count them. |

## Accessibility

- It is a list with links or buttons, and Tab goes from one to the next. Give the list a name.
- A bead with the focus or under the pointer comes to rest, so it is easy to press.
- After Delete the next bead has the focus.
- A finger pulls a bead to the side. Up and down still scrolls the page.

## Direction

In right-to-left pages the names stand on the left of the beads, and a garland begins on the right.

## Standard and glass

The beads are the buttons, avatars and pictures of your style. The string is drawn behind them, so it shows through clear
glass.
