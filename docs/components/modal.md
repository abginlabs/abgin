# Modal

Use a modal when a decision or task needs the user’s attention before they return to the page.

**Any screen.**

```html
<button type="button" class="btn btn-error" command="show-modal" commandfor="delete-file">Delete</button>

<dialog class="modal" id="delete-file" aria-labelledby="delete-title" aria-describedby="delete-text">
  <form class="modal-box" method="dialog">
    <h2 class="modal-title" id="delete-title">Delete this file?</h2>
    <p id="delete-text">This cannot be undone.</p>
    <div class="modal-actions">
      <button class="btn btn-ghost" value="cancel" autofocus>Cancel</button>
      <button class="btn btn-soft btn-error" value="delete">Delete</button>
    </div>
  </form>
</dialog>
```

[Try it in the playground](../../examples/documentation/playground.html?component=modal), with every color, size, and
look, and its code for HTML, React, and Vue.

The [review commands example](../../examples/documentation/navigation.html#modal) asks for confirmation before resetting local state. Focus starts on **Cancel** and returns to the trigger after dismissal.

In a dialog, Delete and other red actions are red words on a soft fill, `btn btn-soft btn-error`, not a filled
button: people stop and read before they delete. See [one main action](../spec/COMPONENT_STANDARD.md#210-one-main-action).

## Classes

Element: `<dialog>`. JavaScript: optional (`@abgin/abgin/ui/modal`).

| Class | Meaning |
|---|---|
| `modal` | Base class |
| `modal-box` | The visible box |
| `modal-title` | The heading |
| `modal-body` | Content that scrolls on its own between the title and the actions |
| `modal-actions` | A row of buttons at the end |
| `modal-alert` | An alert: a short question and two or three answers, as on a phone. See [Alerts](#alerts) |
| `modal-xs`, `modal-sm`, `modal-md`, `modal-lg`, `modal-xl` | Size; `md` is the default |
| `modal-full` | Covers the whole screen, from edge to edge, clear of the notch and the rounded corners |
| `modal-full-phone` | Covers the whole screen on a phone only; on a wider screen it is a box of its size |

Opening a native `<dialog>` modally puts it in the top layer and makes the background inert. The browser manages focus
and Escape. Use `closedby="any"` to allow an outside press to close it, or `closedby="none"` to require an explicit
close action.

## A title and a close button

A dialog people may just leave has its title in a [window bar](window-bar.md), with a close button at its end. The bar
takes the place of `modal-title`, goes up to the edges of the box, and needs its stylesheet,
`@abgin/abgin/css/components/window-bar.css`.

```html
<dialog class="modal" id="album" aria-labelledby="album-title" closedby="any">
  <form class="modal-box" method="dialog">
    <div class="window-bar">
      <h2 class="window-bar-title" id="album-title">Share the album</h2>
      <div class="window-bar-buttons">
        <button class="btn btn-circle window-bar-close" value="close" aria-label="Close"></button>
      </div>
    </div>
    <p>Everyone with the link can see the 48 photos.</p>
    <div class="modal-actions">
      <button class="btn btn-primary" value="copy" autofocus>Copy the link</button>
    </div>
  </form>
</dialog>
```

With `window-bar-dots` or `window-bar-signs` the same bar looks as on a Mac or on Windows. A question that needs an
answer, as at the top of this page, has no close button: its answers are the ways out.

## A long body

Put what may grow long in a `modal-body` between the title and the actions. Only the body scrolls: the title and the
actions stay where they are, its scroll bar runs along the side of the box, and what passes the title or the actions
fades out instead of ending on a hard edge. Keys scroll it once it has the focus, and a short body looks as the box did
without it.

```html
<form class="modal-box" method="dialog">
  <h2 class="modal-title" id="terms-title">Terms of use</h2>
  <div class="modal-body">
    <p>…</p>
  </div>
  <div class="modal-actions">…</div>
</form>
```

## The whole screen

`modal-full` makes the box cover the whole screen, from edge to edge, with no corners and no rise; its content keeps
clear of a notch and of rounded screen corners. `modal-full-phone` does so on a phone only, up to 30 rem (480 px), and is a box
of its size on a wider screen: a long form that needs all of a phone and only a box on a desk. With
`@abgin/abgin/ui/modal`, it covers the room of the page's scroll bar too; without it, on a screen whose scroll bars take room,
that strip stays the dimmed page.

## Alerts

An alert asks one short question and offers two or three answers, like the alerts on a phone. Add `modal-alert` to
the dialog and `role="alertdialog"`, so screen readers announce it as an alert.

```html
<button type="button" class="btn btn-soft btn-error" command="show-modal" commandfor="delete-photo">Delete photo</button>

<dialog class="modal modal-alert" id="delete-photo" role="alertdialog" aria-labelledby="delete-photo-title"
  aria-describedby="delete-photo-text">
  <form class="modal-box" method="dialog">
    <h2 class="modal-title" id="delete-photo-title">Delete this photo?</h2>
    <p id="delete-photo-text">It will be deleted from all your devices.</p>
    <div class="modal-actions">
      <button class="btn btn-soft" value="cancel" autofocus>Cancel</button>
      <button class="btn btn-soft btn-error" value="delete">Delete</button>
    </div>
  </form>
</dialog>
```

The box is 300 px wide, with round corners and the text at the start. The buttons become capsules across its width.
Two sit side by side, and three or more go one above the other. A button whose label needs more than half the width
gets a line of its own.

- Write the title as the question, such as "Delete this photo?", and keep the message to a sentence or two.
- Label the buttons with what they do, such as "Delete", not "Yes" and "OK".
- Use the button colors to say what each answer is: `btn-soft` for Cancel, `btn-error` for an action that destroys
  something, and `btn-primary` for the answer most people choose.
- Put Cancel first and start on it with `autofocus`, so Enter never destroys anything by accident. With three or more
  answers, put Cancel last.
- Leave out `closedby="any"`: an alert waits for an answer, and Escape still cancels it.

The text starts at the reading edge, as alerts on current phones do. For centered text, add `style="text-align:
center"` to the box. A size class after `modal-alert`, such as `modal-sm`, makes the box wider.

## How it moves

| Moment | What you see |
|---|---|
| Open | The box fades in and rises a little into place, and the scrim fades in behind it |
| An alert opens | The box fades in and settles from a little larger, with a quick spring, instead of rising |
| Close | The box and the scrim fade out |

With reduced motion it appears and disappears at once.

## Customize it

| Token | Default | What it changes |
|---|---|---|
| `--ab-modal-size` | `512px`, `300px` for an alert | The width of the box. The size classes set it. |
| `--ab-modal-scrim` | the theme's scrim | The dimmed page behind. It is lighter in Glass. |
| `--ab-modal-rise` | `16px`, none for an alert | How far the box rises into place as it opens. |
| `--ab-modal-padding` | `24px`, `20px` for an alert | The space inside the box. It grows with very round corners ([room at the corners](../spec/DESIGN_TOKENS.md#room-at-the-corners)). |
| `--ab-modal-radius` | `16px`, `32px` for an alert, at most `40px` | The corners of the box. |
| `--ab-modal-bg`, `--ab-modal-border`, `--ab-modal-shadow` | `base-100`, the border color, a high shadow | The box itself. |

## JavaScript

The example uses browser invoker commands. In browsers that support `<dialog>` but lack invoker commands, call
`dialog.showModal()` from an event listener or mount the optional behavior.

```js
import { modal } from "@abgin/abgin";

modal.mount(document);
```

Mount once to handle current and dynamically added modals. The behavior supplies missing invoker commands and `closedby`
support, closes nested popovers, restores focus if an open dialog is removed, and prevents scrollbar-related layout
shifts. Use the native `showModal()`, `close(value)`, `returnValue`, and `close` and `cancel` events. Call
`preventDefault()` in a `cancel` listener to keep the dialog open.

## Keyboard

Tab and Shift+Tab stay inside (the browser's own controls may be in between), Escape closes the topmost dialog or popover, Enter submits a
form.

## Do and don't

| Do | Don't |
|---|---|
| Use it for something that must be done or decided before going on. | Use a modal for something people may want to read while they work. |
| Write buttons that say what they do: "Delete file" and "Keep file". | Write "Yes" and "No". |
| Keep it short. A long form belongs on a page or in a [sheet](sheet.md). | Open a modal from a modal. |

## Accessibility

- Name the dialog with `aria-labelledby`. Use `aria-describedby` for a short description.
- Use `autofocus` to choose the first focus target. For a destructive decision, start on the safer action. In a long
  dialog, use a heading with `tabindex="-1"` if it should receive initial focus.
- Every modal needs a visible way out besides Escape.
- The page behind does not scroll, and gets its scrolling back however the dialog goes.

## Nothing jumps

While a dialog is open the scrollbar of the page is gone. The page keeps its room at the side, and so do Abgin's bars and
buttons that are fixed to the window: a [navbar](navbar.md), a [dock](dock.md), a [tab bar](tabbar.md), a
[toolbar](toolbar.md), a [FAB](fab.md), [back to top](to-top.md) and [toasts](toast.md). It is the same for a drawer, a sheet,
the command palette and the gallery. What you fix to the window yourself can use the same two values:

```css
.my-bar {
  position: fixed;
  inset-inline: var(--ab-scroll-room-start, 0px) var(--ab-scroll-room-end, 0px);
}
```

They are there only while a dialog is open and the scrollbar takes room.

## Responsive

The box fits the viewport and scrolls internally when its content is too tall. Browser tests cover reaching the actions
at 320 × 300 px and with text enlarged to 200%.

## Direction

The box and its actions follow the direction of the dialog.

## Standard and glass

The dialog box uses the `overlay` surface role. In glass appearance its CSS text material targets 4.5:1, nested controls
share that material, and the scrim is lighter. The viewport-fixed box uses CSS material at every glass quality.

## Fallbacks

The dialog disappears immediately in browsers without `overlay` transitions. Reduced motion also disables movement.
Without the optional behavior the room of the scrollbar stays empty beside the dimmed page.

## Limits

A [drawer](drawer.md) is a modal at an edge. Toasts of an open modal are shown inside it.
