# Combobox

A combobox is a text field that suggests what to type. As you type, a list under the field keeps only the
suggestions that match, and you pick one with a tap, a click, or the arrow keys and Enter. Use it for a city, a
person, a tag, or anything else with many likely answers where people may still type their own.

**Any screen.**

Import `@abgin/css/components/combobox.css` or `abgin/components/combobox.css` alongside the tokens and base
stylesheet. For the glass look, also import `@abgin/css/glass/combobox.css`. The list needs `@abgin/ui/combobox`, or
`@abgin/ui/auto`, which loads it when a page has a combobox.

```html
<label for="city" class="field-label">City</label>
<div class="combobox">
  <input class="input" id="city" name="city" list="cities">
  <datalist id="cities">
    <option value="Tehran"></option>
    <option value="Tabriz"></option>
    <option value="Isfahan"></option>
    <option value="Shiraz"></option>
  </datalist>
</div>
```

[Try it in the playground](../../examples/documentation/playground.html?component=combobox), with every color, size, and
look, and its code for HTML, React, and Vue.

```js
import { combobox } from "@abgin/ui/combobox";

for (const element of document.querySelectorAll(".combobox")) combobox.mount(element);
```

The suggestions are a plain `<datalist>`, so the field works before the script loads, or without it: the browser
shows them in a popup of its own. The script shows them in a list that matches the rest of the page instead.

The value is whatever is in the field. A suggestion only fills it in, so people can always type something that is
not on the list. To make them pick from a fixed set, use a [select](select.md) or a [picker](picker.md).

## When to use it

- For long lists of likely answers, like cities or people. For a handful of choices, a [select](select.md) or a
  [segmented control](segmented.md) shows them all at once.
- When typing is quicker than scrolling. For a date, use a [calendar](calendar.md).
- For search, a [search field](search.md) with its own results list usually fits better.

## How it works

- A click in the field shows every suggestion. Typing keeps the ones that contain what you typed anywhere, ignoring
  capital letters and accents, so "zur" finds "Zürich".
- ArrowDown and ArrowUp move through the list, and go round at the ends. Alt+ArrowDown opens the list without
  moving in it, and Alt+ArrowUp closes it.
- Enter or a click puts the suggestion in the field and closes the list. Enter with no suggestion marked sends the
  form as usual.
- Escape, Tab, or a click anywhere else closes the list. Escape in a [modal](modal.md) closes only the list, and the
  next Escape closes the modal.
- When nothing matches, or the only match is already in the field, the list stays closed.
- Only this list shows. The script takes the `list` off the field, and sets `autocomplete="abgin-off"` on every
  field it types in: Chrome and Firefox show saved addresses over a field they take for a city even with `"off"`, and a
  value they don't know stops them. An `autocomplete` of your own, other than `"off"`, stays.

## Suggestions with a detail

Text inside an option, or its `label`, shows in gray under the value. The value is what goes in the field, and
typing matches both.

```html
<datalist id="people">
  <option value="mina@example.com">Mina Rahimi</option>
  <option value="arash@example.com">Arash Karimi</option>
</datalist>
```

A disabled `<option>` never shows.

## Suggestions from a server

Change the options of the datalist whenever you like, for example with results you fetch as someone types. The list
shows the new ones at once.

```js
const field = document.querySelector("#city");
const cities = document.querySelector("#cities");

field.addEventListener("input", async () => {
  const response = await fetch(`/cities?q=${encodeURIComponent(field.value)}`);
  const names = await response.json();
  cities.replaceChildren(...names.map((name) => new Option("", name)));
});
```

## Classes

Element: a `<div>` around an `<input list>` and its `<datalist>`. JavaScript: optional, `@abgin/ui/combobox`.

| Class | Use |
|---|---|
| `combobox` | Base class, on the `<div>` around the field and its datalist. |
| `combobox-list` | The list under the field. The script makes it; you never write it. |
| `combobox-option` | One suggestion in the list. The script makes these too. |
| `combobox-field` | The field the script puts in place of a select, or around tags. |
| `combobox-value`, `combobox-placeholder` | What the field of a select shows: the choice, or the words for none. |
| `combobox-chip`, `combobox-chip-text`, `combobox-remove` | A chip for each choice or tag, and its remove button. |
| `combobox-more` | How many more are chosen than the field shows. |
| `combobox-tags`, `combobox-type` | The field of tags, and the input you type them in. |
| `combobox-native` | The select or input the script stands in for, still in the form. |
| `combobox-panel`, `combobox-head`, `combobox-search`, `combobox-scroll` | The panel of a select, its search box, and the part that scrolls. |
| `combobox-group`, `combobox-header`, `combobox-text` | A group of options with its header, and the words of an option. |
| `combobox-picture`, `combobox-avatar` | The picture of an option, round for a person. |
| `combobox-match` | What matches the search. |
| `combobox-empty`, `combobox-loading`, `combobox-load` | No matches, waiting for your application, and the row that asks for more. |
| `combobox-foot`, `combobox-count` | Under the options of a select of many: how many, and the actions for all. |

The field is an [input](input.md), so its classes work as usual: `input-sm` for a smaller field, `input-error` for
one with a problem.

## How it moves

| Moment | What you see |
|---|---|
| The list opens | It grows a little out of the field and fades in, on the smooth spring |
| The list closes | It fades out a little faster, shrinking back toward the field |
| A suggestion is marked | Its gray fill fades in (`--ab-duration-fast`) |

The list opens again with every letter you type, so it only grows from 94% of its size, not from half like a menu.
With reduced motion it appears and goes at once.

## Events

Picking a suggestion fires `input` and then `change` on the field, the same events typing and leaving the field
fire. A form, a validator, or a framework sees no difference.

## Customize it

| Token | Default | What it changes |
|---|---|---|
| `--ab-combobox-max-block` | `18rem` | The tallest the list gets before it scrolls. |
| `--ab-combobox-max-size` | `24rem` | The widest the list gets. It is never narrower than the field. |
| `--ab-combobox-inset` | `6px` | The space around the suggestions inside the list. |
| `--ab-combobox-offset` | `--ab-gap-tight` (6px) | The gap between the field and the list. |
| `--ab-combobox-radius` | `--ab-radius-container` | The corners of the list. |
| `--ab-combobox-bg`, `--ab-combobox-fg`, `--ab-combobox-border`, `--ab-combobox-shadow` | the menu's | The colors and shadow of the list. |

## Do and don't

| Do | Don't |
|---|---|
| Use it when there are too many options to scroll and people know what to type, like a city. | Use it for a handful of options. A [select](select.md) or a [segmented control](segmented.md) is quicker. |
| Give it a visible label. | Use the placeholder as the label. It disappears as soon as people type. |

## Accessibility

- The field becomes a combobox for screen readers, which say when the list is open. The list gets the name of the
  field's label, so give the field a `<label>` or `aria-label`.
- The focus stays in the field the whole time, so people can keep typing. The arrow keys mark a suggestion with
  `aria-activedescendant`, and screen readers read it out.
- The script turns off the browser's own autofill list for the field, so the two lists never cover each other.
- A disabled or read-only field shows no list.
- Each suggestion is at least 44 px tall on touch screens, like the items of a [menu](menu.md).

## Direction

The list lines up with the start edge of the field: the left edge in left-to-right text, the right edge in
right-to-left. Near the bottom of the window it opens above the field instead.

## Standard and glass

In Standard the list is a solid panel with a shadow, like a [dropdown](dropdown.md) menu. With
`data-design="glass"` it is a glass panel. With reduced transparency it turns back into a solid one.
