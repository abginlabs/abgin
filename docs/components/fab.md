# Floating action button

Use a floating action button for the one main action of a screen, such as New note or New order. It is a round button
that floats over the page in the bottom corner and stays there while the page scrolls.

**Best on phones.** On a wide screen the main action usually has room in a toolbar or a sidebar. Show the floating
button on a phone, where those are out of sight, and hide it on wider screens.

```html
<button type="button" class="btn btn-primary btn-circle btn-xl fab" aria-label="New note">
  <span class="icon" data-icon="plus" aria-hidden="true"></span>
</button>
```

[Try it in the playground](../../examples/documentation/playground.html?component=fab), with its code for HTML, React,
and Vue.

The [dashboard starter](../../examples/documentation/dashboard.html#fab) shows a New order button at phone width, where
the sidebar is tucked away. It opens the same dialog as the sidebar's button.

## Classes

Element: a `<button>`, or an `<a>` for a link, with the `btn` class. JavaScript: none.

| Class | Meaning |
|---|---|
| `fab` | Floats the button in the bottom corner on the end side: bottom right, or bottom left in a right-to-left page |
| `fab-start` | The bottom corner on the start side instead |

Everything else comes from the [button](button.md): `btn-primary` and the other colors, `btn-lg` or `btn-xl` for its
size, and `btn-circle` for a round button with an icon. Leave `btn-circle` out for a capsule with a short label, such
as "Compose".

## Where it sits

The button keeps 20 px from the edges of the screen, or more where the screen has rounded corners or a home indicator,
using the safe areas of the device. When the page has a fixed [tab bar](tabbar.md), it rises above it. It stays above
the page and under dialogs, sheets, and menus.

The button covers whatever scrolls under it, so leave room at the end of the page for the last row: about the height of
the button and a gap, 88 px for an `xl` button.

## How it moves

| Moment | What you see |
|---|---|
| It appears | It pops in from half its size on the button's spring, when it is added or loses `hidden` |
| Press | It squeezes a little and springs back, like every button |
| Keyboard focus | The focus ring takes the place of its shadow |

With reduced motion it appears at once, and nothing squeezes.

## Customize it

| Token | Default | What it changes |
|---|---|---|
| `--ab-fab-margin` | 20 px, or the side safe area | The space between the button and the side of the screen |
| `--ab-fab-bottom` | 20 px, or the bottom safe area; above a fixed tab bar | The space between the button and the bottom of the screen |
| `--ab-fab-shadow` | `--ab-elevation-3` | The shadow that lifts the button off the page |

## Do and don't

| Do | Don't |
|---|---|
| Use one floating button for the main action of the screen. | Float two or three buttons in the corners. |
| Give an icon-only button an `aria-label`, such as "New note". | Rely on a plus sign alone to say what it does. |
| Leave room at the end of the page so it covers nothing for good. | Let it sit over the last row or the page's own buttons. |

## Accessibility

- It is a real button, so it takes the keyboard focus and answers Enter and Space. Put it where it comes in the reading
  order, usually after the main content.
- An icon-only button needs a name: `aria-label="New note"`.
- Its target is at least 44 px, from the button sizes. `btn-lg` and `btn-xl` are 48 and 56 px.
- If it opens a menu or a dialog, use `command` and `commandfor`, or `aria-expanded` with a menu, as for any button.

## Direction

Right to left, `fab` sits in the bottom left corner and `fab-start` in the bottom right.

## Standard and glass

In the standard appearance it is a solid button with a soft shadow. In glass it is a glass button, tinted by its color,
floating over the page as the buttons of iPhone do.

## Disabled

A disabled floating button takes the look of a disabled button. Most of the time, hide the button instead of disabling
it.

## Unsupported

Its own colors, sizes, and variants: they come from the button.

## Limits

A fixed element floats with the nearest ancestor that has a `transform`, a `filter`, or `contain: layout` or `paint`.
Keep the button out of such elements, or it floats with them instead of with the screen.
