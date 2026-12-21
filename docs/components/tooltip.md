# Tooltip

Use a tooltip for a short, supplemental description of a control. It appears on hover or keyboard focus.

**Any screen**, but phones have no hover, so never put anything only in a tooltip.

```html
<button type="button" class="btn btn-square" aria-label="Save" aria-describedby="save-tip">S</button>
<span class="tooltip" role="tooltip" popover="manual" id="save-tip">Saves the document (Ctrl+S)</span>
```

[Try it in the playground](../../examples/documentation/playground.html?component=tooltip), with every color, size, and
look, and its code for HTML, React, and Vue.

The [Tooltip example](../../examples/documentation/overlays.html#tooltip) covers pointer and keyboard activation plus the native description when enhancement is unavailable.

## Classes

Element: `<span popover="manual" role="tooltip">`. JavaScript: required (`@abgin/ui/tooltip`).

| Class | Meaning |
|---|---|
| `tooltip` | Base class |
| `tooltip-primary`, `tooltip-secondary`, `tooltip-accent`, `tooltip-neutral`, `tooltip-info`, `tooltip-success`, `tooltip-warning`, `tooltip-error` | A solid tag in that color, in Standard and in Glass. Without one it is dark on light pages and light on dark ones |
| `tooltip-xs`, `tooltip-sm`, `tooltip-md`, `tooltip-lg`, `tooltip-xl` | Size of the text and the padding; `md` is the default |

Link to the tooltip with `aria-describedby` to supply a description or with `aria-labelledby` to supply the control’s
name. `data-placement` uses the [dropdown placement options](dropdown.md#placement) and defaults to
`block-start center`.

## JavaScript

```js
import { tooltip } from "@abgin/ui/tooltip";

tooltip.mount(document);
```

Mount once per document. Tooltips appear after 500 ms of hover, immediately when moving between open tooltips, and
immediately on keyboard focus. Set `data-delay="200"` on one tooltip or use `tooltips(root, scope, { delay, linger })`
to configure timing for a root. Call `tooltip.unmount(document)` when disposing the document's behavior scope.

## Keyboard

Keyboard focus on the control shows its tooltip. Escape dismisses the tooltip first, leaving any enclosing dialog open.
Focus stays on the control.

## Customize it

| Token | Default | What it changes |
|---|---|---|
| `--ab-tooltip-color` | none, so the text color | The fill. The color classes set it |
| `--ab-tooltip-content` | none, so the page color | The text on that fill |
| `--ab-tooltip-bg` | the color | The fill as drawn. Glass makes it see-through |
| `--ab-tooltip-fg` | the content color | The text |
| `--ab-tooltip-border` | `transparent` | The line around it |
| `--ab-tooltip-shadow` | `--ab-elevation-2` | The shadow |
| `--ab-tooltip-radius` | `--ab-radius-control` | The corners |
| `--ab-tooltip-font-size` | `--ab-text-xs` | The size of the text. The size classes set it |
| `--ab-tooltip-padding-block`, `--ab-tooltip-padding-inline` | `4px`, `8px` | The space inside |
| `--ab-tooltip-max-size` | `18rem` | The widest it gets |
| `--ab-tooltip-offset` | `--ab-gap-tight` (6px) | The space between the element and the tooltip |

## Do and don't

| Do | Don't |
|---|---|
| Use it to name an icon button or to give a short hint. | Put anything to press, or to read for long, in a tooltip. |
| Keep it to a few words. | Hide something people need on a phone in a tooltip. There is no hover there. |

## Accessibility

- A tooltip referenced by `aria-describedby` supplies description text even when visually hidden.
- The tooltip can be hovered or dismissed with Escape. It remains visible while the pointer is over it or the trigger
  retains focus.
- Keep the tooltip text-only. Use a [popover](popover.md) for focusable content. The behavior logs a warning if it finds
  focusable content in a tooltip.
- Holding the trigger on touch shows the tooltip, while tapping activates the control. Keep essential instructions
  visible outside the tooltip.
- Use `aria-disabled="true"` when an unavailable control must stay focusable to explain its state. The application must
  suppress activation.

## Responsive

The tooltip fits within the viewport and flips when space is limited.

## Direction

Placement and text follow the direction.

## How it moves

| Moment | What you see |
|---|---|
| Show | The tooltip fades in and swells a little toward its control, from 90% of its size |
| Hide | It fades out and shrinks back, quickly |

A tooltip only hints, so it doesn't travel as far as a menu. With reduced motion it appears and disappears at once.

## Standard and glass

The standard tooltip is dark on light pages and light on dark ones. In the glass appearance it is an overlay surface with the colors of the
page; it needs no engine and keeps the CSS material.

## Fallbacks

Without the Popover API, the text remains in the flow after its control. With the API but without JavaScript, the
tooltip stays visually hidden and can still supply the description.
