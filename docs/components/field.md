# Field

Use a field to lay out a form control with its label, hint, and validation message.

**Any screen.**

```html
<div class="field">
  <label class="field-label" for="email">Email</label>
  <input class="input" id="email" type="email" required aria-describedby="email-hint" />
  <p class="field-hint" id="email-hint">We write once a month.</p>
</div>
```

[Try it in the playground](../../examples/documentation/playground.html?component=field), with every color, size, and
look, and its code for HTML, React, and Vue.

A group of controls is a `<fieldset>` with a `<legend>`:

```html
<fieldset class="field">
  <legend class="field-label">Plan</legend>
  <label class="field-inline"><input class="radio" type="radio" name="plan" /><span class="field-label">Monthly</span></label>
  <label class="field-inline"><input class="radio" type="radio" name="plan" /><span class="field-label">Yearly</span></label>
</fieldset>
```

Fields go in a group the same way, and a [stack](stack.md) keeps the groups apart. Each label then belongs to its own
field, and each field to its own group. The title of such a group is a step larger and bolder than the labels in it:

```html
<form class="stack stack-lg">
  <fieldset class="field">
    <legend class="field-label">Contact</legend>
    <div class="field"><label class="field-label" for="name">Name</label><input class="input" id="name" /></div>
    <div class="field"><label class="field-label" for="mail">Email</label><input class="input" id="mail" type="email" /></div>
  </fieldset>
  <fieldset class="field">
    <legend class="field-label">Card</legend>
    <div class="field"><label class="field-label" for="number">Card number</label><input class="input" id="number" /></div>
    <div class="field"><label class="field-label" for="expiry">Expiry</label><input class="input" id="expiry" /></div>
  </fieldset>
</form>
```

| Between | Gap |
|---|---|
| A label, its control, and its hint | tight (6px) |
| Radio buttons or checkboxes in one group | related (8px) |
| Fields in one group | group (16px) |
| Groups, in a `stack-lg` | section (32px) |

The [form validation example](../../examples/documentation/data-entry.html#field) keeps the hint available while it shows or clears an application error.

## Classes

Element: `<div> with <label for>`, `<fieldset> with <legend>`, `<label>`. JavaScript: optional, `@abgin/ui/field`.

| Class | Meaning |
|---|---|
| `field` | Base class |
| `field-label` | The label or legend |
| `field-hint` | Help text. Under a control people type in, it starts where the typed text starts |
| `field-error` | The message of an invalid control |
| `field-optional` | The word "Optional" in a label |
| `field-xs`, `field-sm`, `field-md`, `field-lg`, `field-xl` | Size; `md` is the default |
| `field-inline` | A control beside its label |
| `field-validate` | The error shows by itself, only while the control is wrong |

The field size sets the label and descendant control sizes. An explicit size on a control takes precedence.

## How it moves

| Moment | What you see |
|---|---|
| Anything | The field doesn't move. The control inside shows hover and focus, and an error message appears at once |

## Validation

Check values in the browser or on the server. To present a validation error, set `aria-invalid="true"`, show the
error text, and include its ID alongside the hint IDs in `aria-describedby`. When the value is valid, hide or remove
the error, remove `aria-invalid`, and keep the hint IDs.

```html
<label class="field-label" for="code">Verification code</label>
<input class="input" id="code" name="code" inputmode="numeric" aria-invalid="true" aria-describedby="code-hint code-error" />
<p class="field-hint" id="code-hint">Use the code from your confirmation email.</p>
<p class="field-error" id="code-error">Enter the 6 digits of the code.</p>
```

Without `aria-invalid`, controls show the browser's own state after the user's input (`:user-invalid`).

### Errors that show by themselves

With `field-validate` the rules are the control's own, such as `required`, `type`, `minlength` and `pattern`. The error
stays hidden until someone leaves the control or sends the form with a wrong value:

```html
<div class="field field-validate" data-required="Enter your email." data-type="That isn't an email address yet.">
  <label class="field-label" for="mail">Email</label>
  <input class="input" id="mail" name="mail" type="email" required />
  <p class="field-error"></p>
</div>
```

```js
import { field } from "@abgin/ui/field";

for (const element of document.querySelectorAll(".field-validate")) field.mount(element);
// or let @abgin/ui/auto mount them, now and later
```

The script writes the message, connects it to the control, and takes it away as soon as the value is right. When a form is
sent, the first wrong field gets the focus. Say what is wrong in your own words with an attribute for each reason:

| Attribute | Shows when |
|---|---|
| `data-required` | Nothing is entered |
| `data-type` | It isn't an email address, a web address or a number |
| `data-pattern` | It doesn't match the `pattern` |
| `data-short`, `data-long` | It has fewer or more letters than `minlength` or `maxlength` |
| `data-min`, `data-max`, `data-step` | A number or a date is out of range, or between two steps |

Without one, the text already in the `field-error` shows, or else the browser's own message in its language. Without the
script, a `field-error` with a text still shows and hides by itself.

For an answer from your server, use the browser's own way: `control.setCustomValidity("That name is taken")`, then
`control.reportValidity()`. Set it to `""` when someone changes the value.

## Required or optional

A required control gets a star by itself. Where most fields are required, mark the few others instead:

```html
<div class="field">
  <label class="field-label" for="company">Company <span class="field-optional">Optional</span></label>
  <input class="input" id="company" name="company" />
</div>
```

Use one of the two in a form, not both.

## Disabled

A field follows its control: when the input, select, or checkbox inside it is `disabled`, the label turns muted. Text
fields stay readable instead of fading, so people can still read what was entered.

## Customize it

| Token | Default | What it changes |
|---|---|---|
| `--ab-field-font-size` | `--ab-control-text-md` | The size of the label. The error is a little smaller. The size classes set it |
| `--ab-field-gap` | `--ab-gap-tight` (6px) | The space between the label, the control, and the hint. In a group it is the space between the choices (8px) or the fields (16px) |

## Do and don't

| Do | Don't |
|---|---|
| Give every control a visible label. | Use a placeholder as the label. It disappears when people type. |
| Put a hint under the control before a mistake happens: "At least 8 characters". | Show an error before people have finished typing. |
| Say how to fix an error: "Enter a date after today". | Write only "Invalid". |

## Accessibility

- Connect labels and messages using `for` and `aria-describedby` with existing IDs. Use `<fieldset>` and `<legend>` to
  label a group.
- The required and error marks are decorative. Convey the state with `required` and a text message. Browsers without
  support for alternative text on generated content may announce the mark.
- The built-in themes target 4.5:1 contrast for muted labels on disabled controls.

## Direction

Labels, marks, and inline controls follow the inline axis. Fields for addresses, numbers, or code can have their own direction:
`<input class="input" type="email" dir="ltr" />`.

## Standard and glass

No material in either appearance.

## Limits

The decorative required mark and the wider gaps of a group need `:has()`. Native `required` validation and semantics still apply when the mark is
unavailable.
