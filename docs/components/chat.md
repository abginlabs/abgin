# Chat

Use a chat to show a conversation as message bubbles: a support chat, the messages under an order, or a talk between
two people. Messages from one person sit close together as one group. Your own messages sit on the other side, in the
main color.

**Any screen.** The bubbles grow with their words, up to 80% of the width.

```html
<ol class="chat" aria-label="Messages with Sara">
  <li class="chat-group">
    <span class="avatar avatar-sm chat-avatar" role="img" aria-label="Sara Ahmadi">SA</span>
    <div class="chat-stack">
      <p class="chat-meta"><span class="chat-name">Sara</span> <time class="chat-time" datetime="09:41">09:41</time></p>
      <p class="chat-bubble">Hi! Are we still on for lunch?</p>
      <p class="chat-bubble">The new place by the river.</p>
    </div>
  </li>
  <li class="chat-group chat-mine">
    <div class="chat-stack">
      <p class="chat-meta"><time class="chat-time" datetime="09:43">09:43</time></p>
      <p class="chat-bubble">Yes, one o'clock.</p>
    </div>
  </li>
</ol>
```

[Try it in the playground](../../examples/documentation/playground.html?component=chat), with a conversation in English
and one in Persian, from right to left.

## Classes

Element: an `<ol>` of messages, with a `<li>` for each run of messages from one person and a `<time>` in each.
JavaScript: none.

| Class | Meaning |
|---|---|
| `chat` | Base class, on the list. Runs of messages stand apart from each other |
| `chat-group` | One run of messages from one person, with their picture beside it |
| `chat-mine` | Your own run: it sits at the end side, and its bubbles take the main color |
| `chat-avatar` | The picture of the person, an [avatar](avatar.md). It sits at the bottom of the run |
| `chat-stack` | The name, the time, and the bubbles of a run, one under the other |
| `chat-meta` | The line above the bubbles, with the name and the time, in small quiet text |
| `chat-name` | The name of the person |
| `chat-time` | The time, with numbers of equal width |
| `chat-bubble` | One message |
| `chat-day` | A line in the middle, on an `<li>` of its own: the day, or news such as "Omid joined" |
| `chat-quote` | In a bubble: the message it answers, with a name and one line of text. A link goes there |
| `chat-reactions` | After a bubble: small buttons that lie over its lower edge |
| `chat-typing` | A bubble of three dots that says someone is typing. Put three empty elements in it |

Where two bubbles of one run meet, and where a run points at its picture, the corners are small, so the run reads as
one shape.

## In a group

Give each person a number from 1 to 8 with `data-person`. They get a color of their own, in their name, their picture, their
bubbles, and in what stands in the bubbles: a button, a progress bar, a link, a [voice message](voice.md).

```html
<ol class="chat" aria-label="Messages in The lake house">
  <li class="chat-day"><time datetime="2026-12-28">Yesterday</time></li>
  <li class="chat-group" data-person="3">
    <span class="avatar avatar-sm chat-avatar" role="img" aria-label="Omid">OS</span>
    <div class="chat-stack">
      <p class="chat-meta"><span class="chat-name">Omid</span></p>
      <p class="chat-bubble" id="m12">I found the key under the blue pot.</p>
      <div class="chat-reactions">
        <button type="button" class="btn btn-xs btn-pill" aria-pressed="true" aria-label="Heart, 2, also from you">❤️ 2</button>
      </div>
    </div>
  </li>
  <li class="chat-group chat-mine">
    <div class="chat-stack">
      <div class="chat-bubble">
        <a class="chat-quote" href="#m12" data-person="3"><span class="chat-name">Omid</span> <span>I found the key…</span></a>
        Then we are in!
      </div>
    </div>
  </li>
</ol>
```

| Attribute | Meaning |
|---|---|
| `data-person="1"` to `"8"` | On a `chat-group` or a `chat-quote`: the color of this person |
| `data-primary` | On them: one of the `primaries` of your [theme file](../THEMES.md#another-main-color-for-one-part) |

For any other color set `--ab-chat-color` in the `style` of the element. The words stay readable: a name is mixed with the
color of the text, and a bubble takes only a little of the color.

**The quote** is a link to the message it answers, or a `<button>` when your app scrolls by itself. The message comes
forward once when people get there. A long text is cut after one line.

**Reactions** are small [buttons](button.md) with `aria-pressed="true"` on your own. To choose one, put a row of buttons into
a [context menu](context-menu.md) of the message, so a long press and a right click open it.

**In your own bubble** the main color is the ground, so a `btn-primary`, a progress bar or a link in it takes the color of
the words.

## Is typing

```html
<li class="chat-group">
  <span class="avatar avatar-sm chat-avatar" role="img" aria-label="Sara Ahmadi">SA</span>
  <div class="chat-stack">
    <span class="chat-typing" role="status" aria-label="Sara is typing"><i></i><i></i><i></i></span>
  </div>
</li>
```

Remove it when the message comes, and add the message in its place.

## An answer from an AI

A long answer reads better without a bubble. Put it in `chat-answer`, and add `prose` to it for titles,
lists and code ([Prose](../PROSE.md)). While it is made, `chat-now` is one quiet line that says what happens now, and `chat-steps` keeps the finished steps
folded away.

```html
<li class="chat-group">
  <div class="chat-stack">
    <details class="chat-steps">
      <summary>Looked in two books</summary>
      <ol>
        <li>Compared your photo with 40 others</li>
        <li>Read about water and light</li>
      </ol>
    </details>
    <div class="chat-answer">
      <p>Most likely it gets too much water.</p>
    </div>
  </div>
</li>
<li class="chat-group">
  <div class="chat-stack"><p class="chat-now" role="status">Reading about light</p></div>
</li>
```

| Class | Meaning |
|---|---|
| `chat-answer` | A long message without a bubble. It takes the width, up to a good line |
| `chat-now` | What happens now, in one line. A light goes through its words |
| `chat-steps` | A `<details>` with the steps in an `<ol>`. With `aria-busy="true"` its title has the light too, and `aria-current="step"` marks the step that runs |

The field for the next question is a [composer](composer.md).

## How it moves

| Moment | What you see |
|---|---|
| Someone is typing | The three dots rise one after another, again and again (`--ab-duration-slow`) |
| Something happens now | A light goes through the words of `chat-now`, again and again |
| A message comes | It shows at once, in its place at the bottom |
| A reaction comes | It grows out of the edge of the bubble (`--ab-spring-bouncy`) |
| People follow a quote | The message it leads to comes forward once |

With reduced motion the dots and the words keep still.

## Customize it

| Token | Default | What it changes |
|---|---|---|
| `--ab-chat-color` | Unset | A color of your own for a person, on a `chat-group` or a `chat-quote` |
| `--ab-chat-radius` | `--ab-radius-container` | The corners of a bubble |
| `--ab-chat-join` | `--ab-radius-indicator` | The small corners where two bubbles of a run meet |
| `--ab-chat-width` | `min(32rem, 80%)` | How wide a bubble can grow |
| `--ab-chat-answer-width` | `48rem` | How wide an answer without a bubble can grow |
| `--ab-chat-now-light` | A lighter gray | The light that goes through the line about now |

## Style slots

These are [Look Contract](../LOOK_CONTRACT.md) slots. Standard leaves them unset, and the bubbles of others take the
fill of a region; a style sets them to draw its own.

| Token | Default | What it changes |
|---|---|---|
| `--ab-chat-bubble-fill`, `--ab-chat-bubble-edge`, `--ab-chat-bubble-depth` | Unset: the region's fill, edge and shadow | The bubbles of others: their fill, outline and shadow |
| `--ab-chat-mine-fill`, `--ab-chat-mine-ink` | Unset: the main color and its text | Your own bubbles: their fill and their text |

## Do and don't

| Do | Don't |
|---|---|
| Put the messages one person sends in a row into one `chat-group`. | Give each message its own group. The runs stop reading as one person. |
| Show the time once, above the run. | Write the time under every bubble. |
| Name the list, such as "Messages with Sara". | Tell your messages from the others by color alone. They also sit on the other side. |

## Accessibility

- The list is named by `aria-label`, and a screen reader counts its runs. Each run starts with the name, so it is clear
  who said what. Your own runs need no name; add a hidden "You" in `chat-meta` if your page shows names for both.
- The picture has the person's name, such as `role="img"` and `aria-label="Sara Ahmadi"`.
- A color never says alone who wrote something: the name or the picture stands beside it.
- Say in the name of a reaction what it is, how many there are, and if one is yours.
- The typing bubble has `role="status"` and a name, so a screen reader says "Sara is typing" once, when it shows.
- Write the time in a `<time>` with `datetime`, so it can be read as a time.
- In forced colors every bubble has an outline.

## Direction

The sides follow the text direction. Messages of others start where a line starts, and your own end where it ends: on
a Persian page the others are on the right and yours on the left. The small corners follow them.

## Standard and glass

In both, the bubbles of others take the fill of a region, which stays opaque in Glass, since they hold text. Your own
take the main color.

In pure glass (`data-material="clear"`) the bubbles of others are panes of clear glass, and your own are glass tinted with
the main color. With `data-glass-legible` a soft shade behind the words keeps them readable on any photo. Import `@abgin/abgin/styles/glass/chat.css`
for it.

## Unsupported

Sizes of its own, and color classes such as `chat-primary`. Your messages take the main color and the others the color of the
surface or of the person, so it is always clear who said what. A bubble is as big as its words, in the text size of the page. Sending, reading receipts,
and loading older messages are up to your app.

## Limits

A very long word or a link breaks where it has to, so it never makes a bubble wider than `--ab-chat-width`.
