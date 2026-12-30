import type { Page } from "./kit/page.ts";

export const page: Page = {
  since: "0.8.1",
  title: "Chat",
  lead: "A talk between people, in bubbles.",
  tile: {
    also: "message bubble conversation",
    size: "small",
    html: `<ol class="chat">
  <li class="chat-group"><div class="chat-stack"><p class="chat-bubble">Lunch at noon?</p></div></li>
  <li class="chat-group chat-mine"><div class="chat-stack"><p class="chat-bubble">Yes!</p></div></li>
</ol>`,
  },
  sheets: ["chat", "avatar", "prose", "context-menu", "menu"],
  samples: [
    {
      title: "Basic",
      note: "Two people. Messages one after the other stand close together.",
      columns: true,
      code: `<ol class="[[chat]]" aria-label="Messages with Sara">
  <li class="[[chat-group]]">
    <div class="[[chat-stack]]">
      <p class="[[chat-bubble]]">Are we still on for lunch?</p>
      <p class="[[chat-bubble]]">The place by the river.</p>
    </div>
  </li>
  <li class="chat-group [[chat-mine]]">
    <div class="chat-stack">
      <p class="chat-bubble">Yes, one o’clock.</p>
    </div>
  </li>
</ol>`,
    },
    {
      title: "With pictures and names",
      columns: true,
      code: `<ol class="chat" aria-label="Messages in Weekend plans">
  <li class="chat-group">
    <img class="avatar avatar-sm [[chat-avatar]]" src="/tulips.jpg" alt="Sara Ahmadi" />
    <div class="chat-stack">
      <p class="[[chat-meta]]"><span class="[[chat-name]]">Sara</span> <time class="[[chat-time]]" datetime="09:41">09:41</time></p>
      <p class="chat-bubble">Who brings the tea?</p>
    </div>
  </li>
  <li class="chat-group">
    <span class="avatar avatar-sm [[chat-avatar]]" role="img" aria-label="Omid Sadeghi">OS</span>
    <div class="chat-stack">
      <p class="chat-meta"><span class="chat-name">Omid</span> <time class="chat-time" datetime="09:42">09:42</time></p>
      <p class="chat-bubble">I do.</p>
    </div>
  </li>
  <li class="chat-group chat-mine">
    <div class="chat-stack">
      <p class="chat-meta"><time class="chat-time" datetime="09:43">09:43</time></p>
      <p class="chat-bubble">Then I bring the cake.</p>
    </div>
  </li>
</ol>`,
    },
    {
      title: "A color for each person",
      note: "Eight colors that are easy to tell apart. They reach the name, the picture, the bubbles, and what is in them.",
      wide: true,
      code: `<ol class="chat" aria-label="Messages in The lake house" style="inline-size: 100%">
  <li class="[[chat-day]]"><time datetime="2026-12-28">Yesterday</time></li>
  <li class="chat-group" [[data-person="3"]]>
    <span class="avatar avatar-sm chat-avatar" role="img" aria-label="Omid">OS</span>
    <div class="chat-stack">
      <p class="chat-meta"><span class="chat-name">Omid</span> <time class="chat-time" datetime="19:02">19:02</time></p>
      <p class="chat-bubble" id="message-12">I found the key under the blue pot.</p>
    </div>
  </li>
  <li class="chat-group" [[data-person="4"]]>
    <span class="avatar avatar-sm chat-avatar" role="img" aria-label="Leila">LM</span>
    <div class="chat-stack">
      <p class="chat-meta"><span class="chat-name">Leila</span> <time class="chat-time" datetime="19:05">19:05</time></p>
      <p class="chat-bubble">Then we are in. Who cooks?</p>
    </div>
  </li>
</ol>`,
    },
    {
      title: "Quote and reactions",
      note: "The quote leads to its message, which comes forward once. A reaction is a small button with a count.",
      wide: true,
      code: `<ol class="chat" aria-label="Messages in The lake house" style="inline-size: 100%">
  <li class="chat-group" data-person="4">
    <div class="chat-stack">
      <p class="chat-meta"><span class="chat-name">Leila</span></p>
      <p class="chat-bubble" [[id="message-13"]]>Soup on Friday, and somebody brings bread?</p>
      <div class="[[chat-reactions]]">
        <button type="button" class="btn btn-xs btn-pill" [[aria-pressed="true"]] aria-label="Heart, 2, also from you">❤️ 2</button>
        <button type="button" class="btn btn-xs btn-pill" aria-pressed="false" aria-label="Soup, 1">🍲 1</button>
      </div>
    </div>
  </li>
  <li class="chat-group chat-mine">
    <div class="chat-stack">
      <div class="chat-bubble">
        <a class="[[chat-quote]]" [[href="#message-13"]] data-person="4">
          <span class="chat-name">Leila</span>
          <span>Soup on Friday, and somebody brings bread?</span>
        </a>
        The bread is mine.
      </div>
    </div>
  </li>
</ol>`,
    },
    {
      title: "React with a long press",
      note: "Hold the message, or right-click it.",
      more: ["Context menu", "/docs/components/context-menu/"],
      wide: true,
      code: `<ol class="chat" aria-label="Messages with Omid" style="inline-size: 100%">
  <li class="chat-group" data-person="3">
    <div class="chat-stack">
      <p class="chat-bubble" [[data-context-menu="react"]] tabindex="0">We take the boat at nine.</p>
    </div>
  </li>
</ol>
<div class="context-menu" popover id="react" role="menu" aria-label="Message">
  <ul class="menu" role="none">
    <li role="none" style="display: flex">
      <button class="btn btn-ghost btn-circle" role="menuitem" aria-label="Heart">❤️</button>
      <button class="btn btn-ghost btn-circle" role="menuitem" aria-label="Laugh">😄</button>
      <button class="btn btn-ghost btn-circle" role="menuitem" aria-label="Thumbs up">👍</button>
    </li>
    <li role="none"><button class="menu-item" role="menuitem">Reply</button></li>
    <li role="none"><button class="menu-item" role="menuitem">Copy</button></li>
  </ul>
</div>`,
    },
    {
      title: "Is typing",
      note: "Put the message in its place when it comes.",
      columns: true,
      code: `<ol class="chat" aria-label="Messages with Sara">
  <li class="chat-group">
    <div class="chat-stack">
      <span class="[[chat-typing]]" role="status" aria-label="Sara is typing"><i></i><i></i><i></i></span>
    </div>
  </li>
</ol>`,
    },
    {
      title: "An answer from an AI",
      note: "A long answer needs no bubble. While it is made, one line says what happens now, and the finished steps fold away.",
      wide: true,
      code: `<ol class="chat" aria-label="Your garden">
  <li class="chat-group chat-mine">
    <div class="chat-stack"><p class="chat-bubble">Why are the leaves yellow?</p></div>
  </li>
  <li class="chat-group">
    <div class="chat-stack">
      <details class="[[chat-steps]]">
        <summary>Looked in two books</summary>
        <ol>
          <li>Compared your photo with 40 others</li>
          <li>Read about water and light</li>
        </ol>
      </details>
      <div class="[[chat-answer]] prose">
        <p>Most likely it gets <strong>too much water</strong>. Two things help:</p>
        <ul>
          <li>Wait until the top of the soil is dry.</li>
          <li>Use a pot with a hole in the bottom.</li>
        </ul>
      </div>
    </div>
  </li>
  <li class="chat-group chat-mine">
    <div class="chat-stack"><p class="chat-bubble">And how much light?</p></div>
  </li>
  <li class="chat-group">
    <div class="chat-stack"><p class="[[chat-now]]" role="status">Reading about light</p></div>
  </li>
</ol>`,
    },
  ],
  classes: [
    ["Parts", "chat-group chat-stack chat-bubble chat-avatar chat-meta chat-name chat-time"],
    ["Your own messages", "chat-mine"],
    ["Around a message", "chat-day chat-quote chat-reactions"],
    ["Is typing", "chat-typing"],
    ["An answer from an AI", "chat-answer chat-now chat-steps"],
  ],
  rows: [
    {
      title: "Settings",
      settings: [
        ["data-person", "On a `chat-group` or a `chat-quote`: the color of this person, `1` to `8`"],
        ["data-primary", "On them: one of the `primaries` of your theme file, by its name"],
      ],
    },
    {
      title: "Customize",
      settings: [
        ["--ab-chat-color", "Any other color for a person"],
        ["--ab-chat-radius", "The corners of a bubble"],
        ["--ab-chat-join", "The small corners where two bubbles meet"],
        ["--ab-chat-width", "How wide a bubble can grow"],
        ["--ab-chat-answer-width", "How wide an answer without a bubble can grow"],
        ["--ab-chat-now-light", "The light that goes through the line about now"],
      ],
    },
    {
      title: "Accessibility",
      points: [
        "Name the list, such as “Messages with Sara”.",
        "Start the messages of each person with their name, so it is clear who said what.",
        "A color says who wrote something only beside a name or a picture, never alone.",
        "Say in the name of a reaction what it is, how many there are, and if one is yours.",
        "“Sara is typing” is said once, when it shows.",
      ],
    },
    {
      title: "Right-to-left",
      text: "The others stand on the right and you on the left. There is nothing to set.",
    },
  ],
};
