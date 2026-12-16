# Input

Use an input for a single line of text or a native text-like field such as email or search.

**Any screen.**

```html
<label for="name">Name</label>
<input class="input" type="text" id="name" name="name" autocomplete="name" />
```

[Try it in the playground](../../examples/documentation/playground.html?component=input), with every color, size, and
look, and its code for HTML, React, and Vue.

The [form example](../../examples/documentation/data-entry.html#input) pairs native text entry with an explicit label and a description that can include an error.

## Classes

Element: `<input>`. JavaScript: none.

| Class | Meaning |
|---|---|
| `input` | Base class |
| `input-primary`, `input-secondary`, `input-accent`, `input-neutral`, `input-info`, `input-success`, `input-warning`, `input-error` | Semantic color |
| `input-xs`, `input-sm`, `input-md`, `input-lg`, `input-xl` | Size; `md` is the default |
| `input-outline` | Border without a fill |
| `input-ghost` | Neither fill nor border at rest |

Color modifiers set the border color. `input-outline` has a transparent fill. `input-ghost` is transparent with no
visible border at rest, and shows its field styling on hover or focus.

## How it moves

| Moment | What you see |
|---|---|
| Hover | The border gets a little stronger. A ghost field tints instead |
| Keyboard or pointer focus | A focus ring fades in, also after a click, because the field takes text |
| Invalid | The border turns to the error color |
| Disabled | Faded, nothing answers the pointer |

Fields never move or grow, so text stays where you are typing.

## States

| State | Markup | Look |
|---|---|---|
| Disabled | `disabled` | Muted text on a filled field, legible |
| Read-only | `readonly` | A dashed border; the text can be focused, selected, and copied |
| Required | `required` | The mark is the [field's](field.md) |
| Invalid | `aria-invalid="true"`, `:user-invalid` | A thicker border in the error color; the message is the field's |

## Accessibility

- Associate the input with a visible `<label for>`. See [Field](field.md) to attach a hint or error. The built-in themes
  target 4.5:1 for placeholder text.
- A two-tone ring indicates keyboard focus.
- With coarse pointers the text is at least 16 px to help avoid automatic focus zoom on mobile browsers.

## Direction

Text is aligned to the start of the field's own direction. `dir="ltr"` or `dir="auto"` on the field sets it for mixed content.

## Standard and glass

The input has the `container` surface role and uses the same CSS in both appearances. The default fill is opaque, while
`input-outline` and `input-ghost` still follow their variant styles.

## Unsupported

`soft`, `link`, and shape modifiers are unavailable. Native file and color pickers retain their browser styling.
