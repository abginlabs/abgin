# Composer

Use a composer at the foot of a chat: the field where people write a question to an AI or a message to a person. It is one
quiet line that grows with the text, with one round button that sends.

**Any screen.** With room, everything stands in one line, and the buttons stay at the bottom while the text grows. On a phone
or in a narrow pane the words get the whole width, and the buttons stand under them.

```html
<form class="composer">
  <div class="input input-group input-group-grow">
    <textarea rows="1" aria-label="Your question" placeholder="Ask anything" name="question"></textarea>
    <div class="input-bar">
      <label class="btn btn-ghost btn-circle composer-add">
        <svg><!-- plus --></svg>
        <input type="file" name="files" multiple aria-label="Add a file" />
      </label>
      <button class="btn btn-primary btn-circle composer-send" aria-label="Send">
        <span class="swap" aria-hidden="true">
          <svg><!-- arrow up --></svg>
          <svg><!-- stop --></svg>
        </span>
      </button>
    </div>
  </div>
</form>
```

```js
import { composer } from "@abgin/abgin";

composer.mount(document.querySelector(".composer")); // or let start() mount it
```

[Try it in the playground](../../examples/documentation/playground.html?component=composer), with files, a choice and an
answer that can be stopped.

It is made of parts you know: an [input group](input-group.md), [buttons](button.md), a [swap](swap.md), and
[chips](chip.md) for the files, with a [progress](progress.md) bar in them. Import their styles too. The messages above it are a [chat](chat.md).

## Classes

Element: `<form>` around an input group. JavaScript: `@abgin/abgin/ui/composer`, optional.

| Class | Meaning |
|---|---|
| `composer` | Base class, on the form |
| `composer-large` | Larger words and more room, for the start of a chat |
| `composer-add` | A `<label class="btn">` around the file field. The field covers it, unseen, and takes the press and the focus |
| `composer-send` | The round button. It stands at the end of the row |
| `composer-files` | The list of the chosen files. The script writes it |

Everything but the text and the round button can go. Between them there is room for one quiet choice: a `btn-ghost` that
opens a menu, or a small [segmented control](segmented.md).

## What the script adds

- **Enter sends,** and Shift with Enter starts a new line. On a touch screen Enter starts a new line, because its keyboard has
  no Shift with Enter. Write `enterkeyhint="send"` on the textarea to send with it there too.
- **Nothing empty is sent.** Without text or a file the button is off.
- **Files** that people choose, paste or drop show as chips, each with a button that takes it out. They stay in the
  `<input type="file">`, so the form sends them. Its `accept` and `multiple` are followed.
- **Files on their way.** An app that uploads a file as soon as it is chosen says how far it is with `setFileState`, as in a
  [file input](file-input.md#files-on-their-way). The chip shows a bar under the name, then a check, or what went wrong.
- **Stop.** While the form has `aria-busy="true"` the round button is a stop button, and a press sends `abgin:stop`.

```js
form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const question = new FormData(form); // the text, and the files
  form.reset();
  form.ariaBusy = "true";
  await answer(question, stop.signal); // yours
  form.ariaBusy = "false";
});
form.addEventListener("abgin:stop", () => stop.abort());
```

When your app fills or empties the text by itself, the round button follows.

Without the script it is a plain form that sends its text and its files.

| Attribute | On | Meaning |
|---|---|---|
| `aria-busy="true"` | the form | An answer is coming |
| `data-stop-label` | the round button | The word for stop. "Stop" without it |
| `data-files-label` | the file field | The name of the list of files. "Files" without it |
| `data-remove-label` | the file field | The word before the name of a file on its button. "Remove" without it |
| `data-error-label` | the file field | What a failed file says when `setFileState` gives no message. "Couldn't upload" without it |

## How it moves

| Moment | What you see |
|---|---|
| Write a second line | The field grows, up to `--ab-input-group-max-rows` rows, and then it scrolls |
| Use the field | Its line gets a little stronger. There is no ring: the caret says where you type |
| An answer comes | The arrow in the round button turns into a square |
| Hold files over it | The line is dashed, in the color of the focus |

## Customize it

| Token | Default | What it changes |
|---|---|---|
| `--ab-composer-width` | `48rem` | How wide it gets |
| `--ab-composer-font-size` | `--ab-text-md` | The size of the text |
| `--ab-composer-padding` | `6px` | The room between the edge and the buttons |
| `--ab-composer-radius` | Unset: follows the round button | The corners. A single line is a pill |
| `--ab-composer-bg` | The page color, a little lighter | The fill |
| `--ab-composer-hint` | A light gray | The words in an empty field |
| `--ab-composer-shadow` | A wide soft shadow | The shadow |

## Do and don't

| Do | Don't |
|---|---|
| Use one round button for send and stop. | Put a send and a stop button side by side. |
| Keep the choice quiet, and one at most. | Fill the row with tools. Put them in the menu of the plus. |
| Give the text back when sending fails. | Clear the field before you know. |

## Accessibility

- The textarea needs a name of its own, such as `aria-label="Your question"`. The words in an empty field are not a name.
- The round button is named by what it does now. It stays in place with the focus when send becomes stop.
- When a file is taken out, the focus goes to the next one, and then back to the text.
- The words in the empty field have a contrast of at least 4.5 to 1. With increased contrast the edge is strong and has a
  ring in use, and in forced colors the browser's own colors are used.

## Direction

The plus stands where a line starts and the round button where it ends, so they change sides from right to left.

## Standard and glass

A field stays solid in Glass, as every field does, and the round button is glass. In Neumorphism, Clay, Jelly and Skeuo it
is carved into the page, like their other fields.

In pure glass (`data-material="clear"`) the composer is a pane of clear glass with the sheen at its rim, so the page
shows through it, blurred. Import `@abgin/abgin/styles/glass/composer.css` for it.

## Unsupported

Sending, answers and their storage are up to your app. For formatted text use an editor.
