# Voice message

Use a voice message when people speak instead of writing: in a chat, under an order, or as a note to a photo. It shows how
loud the voice is as bars, plays, and jumps to the place people press. A second part, the recorder, makes one.

**Any screen.** The bars get closer together where there is little room.

```html
<div class="voice" data-bars="18 46 84 62 30 52 96 74 40 22" data-seconds="9">
  <audio controls preload="none" src="/hello.m4a"></audio>
</div>
```

```js
import { voice } from "@abgin/abgin";

voice.mount(document.querySelector(".voice")); // or let start() mount it
```

The script adds the button, the bars and the time. The `<audio>` still plays, so your app can use it as any other. Without
the script it is the player of the browser. It is made for short messages, not for music or a podcast.

[Try it in the playground](../../examples/documentation/playground.html?component=voice). In the
[meetup example](../../examples/documentation/meetup.html#questions) people can speak their question.

## Classes

Element: a `<div>` around an `<audio>`. CSS: `@abgin/abgin/css/components/voice.css`. JavaScript: `@abgin/abgin/ui/voice`, and
`@abgin/abgin/ui/voice-recorder` to record.

| Class | Meaning |
|---|---|
| `voice` | A message |
| `voice-recorder` | The row that records one |
| `voice-play` | The play button. The script makes it; put your own `<button class="btn voice-play">` first for another look |
| `voice-sign`, `voice-bars`, `voice-time` | Made by the script: the sign in the button, the bars, the time |
| `voice-says`, `voice-cancel`, `voice-done` | Made by the script in the recorder: what it says, and its two buttons |

## Settings

| Attribute | Meaning |
|---|---|
| `data-bars` | How loud it is from its start to its end, as numbers from 0 to 100. About 40 is right |
| `data-seconds` | How long it is, so the time stands there before the sound is loaded |
| `data-voice-record="recorder"` | On a button: the `id` of the recorder it opens |
| `data-label-play`, `data-label-pause` | What a screen reader says of the button. `Play` and `Pause` are the defaults |
| `data-label-place`, `data-label-time` | How the bars are called, and what they say: `{at} of {all}` is the default |
| `data-label-failed` | What it says when the sound can't be played |
| `data-label`, `data-label-cancel`, `data-label-done` | On the recorder: its name and its buttons |
| `data-label-denied`, `data-label-missing` | On the recorder: the page may not listen, or there is no microphone |

## In a chat

In a [bubble](chat.md) it takes the color of the bubble: in your own the color of its words, and with `data-person` the
color of that person. Only one message plays at a time on the page.

## Record one

```html
<form class="composer">
  … <button type="button" class="btn btn-ghost btn-circle" data-voice-record="recorder" aria-label="Record a voice message">…</button> …
</form>
<div class="voice-recorder" id="recorder" hidden></div>
```

The button opens the recorder. A form right before it, such as a [composer](composer.md), makes room for it. The row has a
button that throws the recording away, the time, the bars of what is heard, and a button for when people are done. Then it
sends `abgin:voice`:

| `event.detail` | Meaning |
|---|---|
| `blob` | The sound, in the format this browser records |
| `seconds` | How long it is |
| `bars` | How loud it is, 40 numbers from 0 to 100, for `data-bars` |

```js
document.addEventListener("abgin:voice", ({ detail }) => {
  send(detail.blob, detail.seconds, detail.bars.join(" "));
});
```

Nothing leaves the page by itself: your app sends it. The microphone is open only while people record.

For an older recording without bars, `barsOf(blob)` from `@abgin/abgin/ui/voice` reads them from the sound. It reads the whole
file, so do it once and keep the numbers.

## Keyboard

| Key | What happens |
|---|---|
| Space or Enter on the button | Plays, and pauses |
| Arrow keys on the bars | Go back or on a little |
| Page Up, Page Down, Home, End on the bars | Go further, to the start, to the end |
| Escape in the recorder | Throws the recording away |

## How it moves

| Moment | What you see |
|---|---|
| It plays | The bars take their color one after another |
| People record | New bars come in at the end, and the old ones go away at the start |

## Customize it

| Token | Default | What it changes |
|---|---|---|
| `--ab-voice-color` | The main color, a little nearer to the text | The bars that were heard |
| `--ab-voice-rest` | A third of the text color | The bars still to come |
| `--ab-voice-height` | `1.75rem` | How high the loudest bar is |
| `--ab-voice-bar` | `2.5px` | How wide a bar is |
| `--ab-voice-step` | `5px` | How far it is from one bar to the next |

## Do and don't

| Do | Don't |
|---|---|
| Save the bars and the seconds with the sound. | Load every sound of a long chat only to draw its bars. |
| Offer the words of a message as text too. | Send a recording before people say that they are done. |
| Write `preload="none"` where there are many messages. | Use it for music. |

## Accessibility

- The bars are a slider. A screen reader says how far the message is, and the arrow keys move it.
- When the recorder opens, the focus is on the button that ends it. When it closes, it goes back to the button that opened
  it.
- When the page may not listen, the row says so in words.

## Direction

In right-to-left pages the bars begin on the right, and the arrow keys move the way they point.

## Standard and glass

The button is a [button](button.md) of your style. The recorder is a field, as sunken or as clear as the fields of the
style.

## Limits

Browsers let a page use the microphone only on `https` and on your own computer. Each records its own format: WebM in most,
MP4 in Safari. Older versions of Safari can't play WebM, so convert the sound on your server when everybody has to hear it.
