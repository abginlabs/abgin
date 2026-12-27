# Select

Use a native select when a user chooses from a predefined list.

**Any screen.**

```html
<label for="country">Country</label>
<select class="select" id="country" name="country">
  <option>Iran</option>
  <option>Germany</option>
</select>
```

[Try it in the playground](../../examples/documentation/playground.html?component=select), with every color, size, and
look, and its code for HTML, React, and Vue.

### The list it opens

The list is still the browser's own select, so forms, typing to search and screen readers work as people know them, and it
needs no script. Its look depends on the browser:

| Where | The list you see |
|---|---|
| Chrome and Edge 135, Safari 27, with a mouse | A panel in your style: rounded rows, a check at the chosen one, quiet headings over groups |
| Firefox, and older browsers | The browser's own, in the colors of your theme |
| A phone or a tablet | The one of the device, which is made for a finger |
| High contrast (forced colors) | The one of the system |

Where Abgin draws the list, Enter and Space open it, and in Chrome and Edge an arrow key too. The choice of a closed select
no longer changes with an arrow key, as it does in the browser's own list on Windows and Linux. A press on the label opens the list as well.

A long option wraps in the list, and ends with dots in the closed box. If you set `inline-size: auto`, the box is as wide as
its present choice, not as its longest option.

### Only the list

Put `select-list` on a select that has a look of its own, such as one in a sentence or in an [input group](input-group.md).
The closed box stays yours, and the list matches your style. The box shows the browser's arrow; if you draw your own, hide
that one with `select::picker-icon { display: none }`. Don't set `appearance` on it yourself, or the browser draws its
own list again.

```html
<h1>I am making <select class="select-list" aria-label="What"><option>a music player</option><option>a bank</option></select></h1>
```

Try the [native select in the form example](../../examples/documentation/data-entry.html#select) to choose one option with the browser's built-in controls.

## Classes

Element: `<select>`. JavaScript: none.

| Class | Meaning |
|---|---|
| `select` | Base class |
| `select-list` | On a select without `select`: only the list it opens gets the look |
| `select-primary`, `select-secondary`, `select-accent`, `select-neutral`, `select-info`, `select-success`, `select-warning`, `select-error` | Semantic color |
| `select-xs`, `select-sm`, `select-md`, `select-lg`, `select-xl` | Size; `md` is the default |

Modifiers match the [input](input.md) styles. The look (an edge, a line, a fill or a slab) comes from a [field look](field.md#looks) such as `field-outline`, on
the control or on anything around it. Use `multiple` or a `size` greater than one to display a list box.

## How it moves

| Moment | What you see |
|---|---|
| Hover | The border gets a little stronger. A ghost field tints instead |
| Keyboard focus | A focus ring fades in |
| Invalid | The border turns to the error color |
| Disabled | Faded, nothing answers the pointer |
| The list opens | It grows a little and fades in, and fades out again. The browser's own list moves the way the system does |

## Customize it

| Token | Default | What it changes |
|---|---|---|
| `--ab-select-color` | none | A color for the line, such as red for an error. The color classes set it |
| `--ab-select-text` | the color, deep enough to see | The line when the field has a color |
| `--ab-select-bg` | base 100 | The fill |
| `--ab-select-fg` | the text color | The text |
| `--ab-select-border` | the strong border color | The line around it |
| `--ab-select-height` | `--ab-control-height-md` | The least height. The size classes set it |
| `--ab-select-padding` | `--ab-control-padding-md` | The space at each end. The size classes set it |
| `--ab-select-font-size` | `--ab-control-text-md` | The size of the text. The size classes set it. On touch screens it never goes under 16 px, so phones don't zoom in |
| `--ab-select-target` | `24px`, `44px` for a finger | The least height that reacts to a press |
| `--ab-select-shadow` | the well shadow of the style | The depth of the field, when no look sets one |
| `--ab-select-radius` | `--ab-radius-control` | The corners |
| `--ab-select-inset` | 1.5 × `--ab-space` | The list: the room between its edge and its rows |
| `--ab-select-list-size` | `24rem` | The list: how wide it gets at most. It is never narrower than its select |
| `--ab-select-list-max` | `21rem` | The list: how tall it gets before it scrolls |
| `--ab-select-list-radius` | `--ab-radius-container`, less where its words are close to the corner | The list: its corners |

## Style slots

These are [Look Contract](../LOOK_CONTRACT.md) slots. Standard leaves them unset and draws its own look; a style
such as Clay or Skeuo sets them to draw its own.

| Token | Default | What it changes |
|---|---|---|
| `--ab-select-focus-motion`, `--ab-select-press-motion` | Unset | The select: its motion when focused and motion when pressed |

## Do and don't

| Do | Don't |
|---|---|
| Use a select for about five to fifteen options. | Use a select for two options. [Radios](radio.md) or a [segmented control](segmented.md) show both at once. |
| Order options the way people expect: by name, by size, or by how often they are used. | Fill a select with hundreds of options. A [combobox](combobox.md) lets people type. |

## Accessibility

- Associate the native element with a visible label. The browser provides keyboard behavior and announcements, also where
  Abgin draws the list.
- Keep words in every option. A picture alone says nothing to a screen reader.
- `disabled` and the invalid styles work as for an input. `readonly` applies to supported input types and textareas.

## Direction

The closed control places its chevron at the inline end. In the list the words start on the right and the check stands on
the left. The browser's own list follows its own rules.

## Standard and glass

The select has the `container` surface role and uses the same CSS in both appearances. The list it opens is an overlay: with
glass it is frosted, also over another glass surface, because it opens above the page.

## Unsupported

`soft`, `link`, and shape modifiers are unavailable. A list you can search, or that looks the same in Firefox, is a
[combobox](combobox.md).
