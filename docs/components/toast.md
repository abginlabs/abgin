# Toast

Use a toast for a brief notification that appears above the page without interrupting the current task.

**Any screen.**

```js
import { createToaster, createScope } from "@abgin/abgin";

const toaster = createToaster(createScope(), { placement: "block-end end", max: 3 });

toaster.show("Draft saved");
toaster.show({
  title: "Upload failed",
  message: "The file is larger than 10 MB.",
  color: "error",
  action: { label: "Try again", onClick: () => retry() },
});
```

The toaster generates the DOM below. Applications can style these elements.

```html
<div class="toast-region" role="region" popover="manual" aria-label="Notifications" data-placement="block-end end">
  <div aria-live="polite">
    <div class="toast toast-success" dir="auto">
      <div class="toast-body"><strong>Saved</strong><p>The draft is saved.</p></div>
      <span class="toast-time" aria-hidden="true" style="--ab-toast-time: 6000ms"></span>
    </div>
  </div>
</div>
```

[Try it in the playground](../../examples/documentation/playground.html?component=toast), with every color, size, and
look, and its code for HTML, React, and Vue.

Use the [task feedback example](../../examples/documentation/feedback.html#toast) to see completion posted to a local toaster without moving focus.

## Classes

Element: `<div> in a live region`. JavaScript: required (`@abgin/abgin/ui/toast`).

| Class | Meaning |
|---|---|
| `toast` | Base class |
| `toast-region` | Where toasts are; created by the script |
| `toast-body` | Title and message |
| `toast-time` | The line at the foot that shows the time left; created by the script |
| `toast-primary`, `toast-secondary`, `toast-accent`, `toast-neutral`, `toast-info`, `toast-success`, `toast-warning`, `toast-error` | Semantic color; `neutral` is the default |
| `toast-xs`, `toast-sm`, `toast-md`, `toast-lg`, `toast-xl` | Size of the text and the padding; `md` is the default |

Use an [alert](alert.md) for feedback tied to a section and a [modal](modal.md) when the user must respond before
proceeding.

## How it moves

| Moment | What you see |
|---|---|
| Appears | It rises into place on a spring, and the line at its foot starts to run out |
| You point at it, or reach it with Tab | The line stops, and every toast waits. It goes on when you leave |
| Goes away | It fades out the way it came, and the others close the gap |

With reduced motion it appears and goes at once, with no line. The time is the same.

## JavaScript

| Option of `createToaster(scope, options)` | Default | Meaning |
|---|---|---|
| `placement` | `block-end end` | Block side and inline alignment: `start`, `center`, `end` |
| `max` | 3 | Toasts shown at once; others wait |
| `duration` | 6000 | Milliseconds a toast stays |
| `label`, `dismissLabel` | `Notifications`, `Dismiss` | Accessible names, to be translated: of the region, and of the button that closes a toast that stays |
| `container` | the body | The element the region is in, for its theme, appearance, and direction |
| `document` | `document` | The document to use |

| Option of `show(message \| options)` | Default | Meaning |
|---|---|---|
| `message`, `title` | | Plain text |
| `color` | `neutral` | `info`, `success`, `warning`, `error` |
| `duration` | Toaster duration, twice as long with an action | Milliseconds, or `Infinity` for one that stays until someone closes it |
| `action` | | `{ label, onClick }`. The button closes the toast unless the handler returns `false`. |
| `dismissLabel` | none | Gives a toast with a time a close button too, with this name. One that stays always has one |
| `assertive` | `true` for errors | Interrupts assistive technology |
| `onClose` | | Called once, when it is gone |

`show()` returns `{ element, closed, close() }`. `shown` and `waiting` give the visible and queued counts. `clear()`
closes visible and queued toasts. Disposing the scope removes the toaster and its resources. Toast styles depend on
[button](button.md) styles, and class selection includes that dependency.

## Customize it

| Token | Default | What it changes |
|---|---|---|
| `--ab-toast-color` | the strong border color | The color. The color classes set it |
| `--ab-toast-text` | the color, deep enough to read | The status mark |
| `--ab-toast-bg` | the page color | The fill. Glass makes it see-through |
| `--ab-toast-fg` | the text color | The text |
| `--ab-toast-border` | the border color | The line around it |
| `--ab-toast-shadow` | `--ab-elevation-3` | The shadow |
| `--ab-toast-radius` | `--ab-radius-control` | The corners |
| `--ab-toast-font-size` | `--ab-text-sm` | The size of the text. The size classes set it |
| `--ab-toast-padding-block` | `12px` | The space above and below the text |
| `--ab-toast-padding-start`, `--ab-toast-padding-end` | `16px`, `8px` | The space at the start and the end. The end is smaller beside a button, which has room of its own |
| `--ab-toast-time-size` | `3px` | How thick the line of the time is |
| `--ab-toast-time` | `6s` | How long the line of the time runs. The script sets it |
| `--ab-toast-gap` | `--ab-gap-related` (8px) | The space between toasts in a stack |
| `--ab-toast-inset` | `16px`, or the safe area | The distance from the edges of the screen |
| `--ab-toast-room` | `0px` | Room to keep free below the toasts, such as the height of a dock. Set it on the page: `:root { --ab-toast-room: 4rem }` |

## Do and don't

| Do | Don't |
|---|---|
| Use a toast to confirm what just happened: "Message sent". | Put an error that needs action in a toast that goes away. Use an [alert](alert.md). |
| Add Undo when the action can be taken back. | Show several toasts at once for one action. |
| Keep it to one short line. | Put a form or a long message in a toast. |

## Accessibility

- The toaster creates separate polite and assertive live regions before adding messages. Errors are assertive by
  default.
- A new toast leaves focus where it is. Timers pause while a toast has pointer hover or focus, and while the document is
  hidden. A toast with an action stays twice as long. Give it `duration: Infinity` when people must not miss it.
- State the outcome in the message. Its icon and color are secondary cues.
- The toaster uses the open modal as its container while the background is inert.

## Keyboard

The buttons are in the Tab order, at the end of the page or of the open modal. Escape closes the toast that has focus. Then focus goes to the
next toast, or back to where it was.

## Responsive

The region stays in its corner of the window, however far the page is scrolled and whatever the page's own styles say
about its sections. It fits inside the viewport and accounts for safe areas. Only the toasts intercept pointer events.

A page in a frame has the frame as its window. In a frame as tall as its content the corner can be out of sight, so let
the page around it show the toasts: `createToaster(scope, { document: parent.document })`. That page then needs the
toast's styles, and both have to come from the same address.

## Direction

Placement uses logical sides. Each toast uses `dir="auto"` to follow its own text.

## Standard and glass

Toasts have the `overlay` surface role. In glass appearance they use the CSS material.

## Fallbacks

Without the Popover API the region is fixed, without being above open dialogs. With reduced motion toasts appear at once.

## Limits

Toasts disappear at once when they close. There is no history: what must not be missed does not belong in a toast.

## With Tailwind

A toast is made by the script, so no class of it stands in your page. Write the name of the function once in your CSS,
and its look comes along: `@source inline("createToaster");`.
