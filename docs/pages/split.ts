import type { Page } from "./kit/page.ts";

const area = (words: string) => `<div style="padding: 1rem">${words}</div>`;
const looks = [
  ["", "Thin"],
  ["split-grip", "With a grabber"],
  ["split-gap", "Panes with room"],
  ["split-quiet", "Hidden until you come near"],
]
  .map(
    ([value, words]) =>
      `<label class="chip chip-sm"><input type="radio" name="line" value="${value ?? ""}"${value ? "" : " checked"} />${words ?? ""}</label>`,
  )
  .join("");
const title = (words: string) =>
  `<div style="padding: 0.625rem 1rem; border-block-end: 1px solid var(--ab-color-border); font-size: 0.8125rem; font-weight: 600">${words}</div>`;
const source = (words: string) =>
  `<pre dir="ltr" style="margin: 0; padding: 0.875rem 1rem; font: 0.8125rem/1.7 var(--ab-font-mono)">${words}</pre>`;
const folder = (icon: string, words: string, more = "") =>
  `<li><a class="menu-item" href="#mail"${more}>{{${icon}.icon}}<span class="split-label">${words}</span></a></li>`;
const mail = (from: string, about: string, first = "") =>
  `<li><a class="menu-item" href="#mail"${first}><span><b>${from}</b><br />${about}</span></a></li>`;

export const page: Page = {
  since: "0.8.1",
  title: "Split panes",
  lead: "Areas with a line between them. People drag the line and choose how large each area is.",
  tile: {
    also: "splitter resizable resize panels divider drag layout gutter window editor",
    html: `<div class="split card" style="inline-size: 9rem; block-size: 5rem"><div class="split-pane" style="--ab-split-size: 35%"></div><div class="split-handle"></div><div class="split-pane"></div></div>`,
  },
  sheets: ["split", "chip", "icon", "stack"],
  samples: [
    {
      title: "Try it",
      note: "Drag a line, or take the point where two lines meet. Pull one all the way to close the files or the terminal, and press a line twice to put it back.",
      wide: true,
      code: `<div class="[[split]] card">
  <nav class="split-pane" aria-label="Files" data-split-closes
    style="--ab-split-size: 11rem; --ab-split-min: 8rem">…</nav>
  <div class="split split-vertical split-pane" aria-label="Code and terminal">
    <section class="split-pane" aria-label="Code">…</section>
    <section class="split-pane" aria-label="Terminal" data-split-closes
      style="--ab-split-size: 32%">…</section>
  </div>
</div>`,
      live: `<form class="stack" id="split-settings"><fieldset class="chip-group"><legend>The line between the panes</legend>${looks}</fieldset></form>
<div style="inline-size: 100%">
<div class="split card" id="split-try" style="block-size: 24rem">
  <nav class="split-pane" id="split-files" aria-label="Files" data-split-closes style="--ab-split-size: 11rem; --ab-split-min: 8rem; --ab-split-max: 18rem">
    <ul class="menu" style="padding: 0.5rem"><li><a class="menu-item" href="#server" aria-current="page">server.js</a></li><li><a class="menu-item" href="#cities">cities.js</a></li><li><a class="menu-item" href="#units">units.js</a></li><li><a class="menu-item" href="#readme">README.md</a></li></ul>
  </nav>
  <div class="split split-vertical split-pane" aria-label="Code and terminal" style="--ab-split-min: 11rem">
    <section class="split-pane" aria-label="Code" style="--ab-split-min: 5rem">${title("server.js")}${source(`import { createServer } from "node:http";

createServer((request, response) => {
  // Warmer than yesterday.
  response.end(JSON.stringify({ degrees: 23 }));
}).listen(4600);`)}</section>
    <section class="split-pane" id="split-terminal" aria-label="Terminal" data-split-closes style="--ab-split-size: 34%; --ab-split-min: 5rem">${title("Terminal")}${source(`$ node server.js
Listening on port 4600`)}</section>
  </div>
</div></div>
<div style="display: flex; gap: 0.5rem; inline-size: 100%"><button class="btn btn-sm" type="button" data-split-toggle="split-files">Files</button><button class="btn btn-sm" type="button" data-split-toggle="split-terminal">Terminal</button></div>`,
    },
    {
      title: "A mail app",
      note: "The folders close to a strip of icons. The second line likes to stop at half of the width. On a phone the panes stand one under the other.",
      wide: true,
      code: `<div class="split [[split-stack]] card" [[data-split-stops="50%"]] data-persist="mail">
  <nav class="split-pane [[split-rail]]" aria-label="Folders" data-split-closes
    style="--ab-split-size: 10rem; --ab-split-min: 8rem; --ab-split-max: 14rem">
    <a class="menu-item" href="/inbox">{{mail.icon}} <span class="[[split-label]]">Inbox</span></a>
    …
  </nav>
  <section class="split-pane" aria-label="Messages"
    style="--ab-split-size: 38%; --ab-split-min: 10rem">…</section>
  <article class="split-pane" aria-label="Open message"
    style="--ab-split-min: 10rem">…</article>
</div>`,
      live: `<div class="split split-stack card" data-split-stops="50%" style="inline-size: 100%; min-block-size: 20rem">
  <nav class="split-pane split-rail" aria-label="Folders" data-split-closes style="--ab-split-size: 10rem; --ab-split-min: 8rem; --ab-split-max: 14rem">
    <ul class="menu" style="padding: 0.5rem; white-space: nowrap; overflow: hidden">${folder("mail", "Inbox", ' aria-current="page"')}${folder("edit", "Drafts")}${folder("upload", "Sent")}${folder("trash", "Bin")}</ul>
  </nav>
  <section class="split-pane" aria-label="Messages" style="--ab-split-size: 38%; --ab-split-min: 10rem">
    <ul class="menu" style="padding: 0.5rem">${mail("Leila Karimi", "The keys are with the neighbor", ' aria-current="page"')}${mail("City library", "Two books are due on Monday")}${mail("Omid Taheri", "Drawings, third version")}</ul>
  </section>
  <article class="split-pane" aria-label="Open message" style="--ab-split-min: 10rem">
    <div style="padding: 1.25rem"><b>The keys are with the neighbor</b><p>He is home until eight. The left lock sticks a little, so pull the door first and then turn.</p><p>Leila</p></div>
  </article>
</div>`,
    },
    {
      title: "One above the other",
      note: "The photo keeps its share, and the notes get the rest.",
      columns: true,
      code: `<div class="split [[split-vertical]] split-grip card" style="inline-size: 100%; block-size: 20rem">
  <div class="split-pane" aria-label="Photo" style="--ab-split-size: 55%; --ab-split-min: 5rem">
    <img src="/valley-small.jpg" alt="Fog between two granite walls" style="inline-size: 100%; block-size: 100%; object-fit: cover" />
  </div>
  <div class="split-pane" aria-label="Notes" style="--ab-split-min: 4rem">
    <p style="margin: 1rem">Waited an hour for the fog to lift, and then hoped it would stay.</p>
  </div>
</div>`,
    },
    {
      title: "A pane that goes away",
      note: "Any button on the page opens and closes it. The button knows whether it is open.",
      code: `<button class="btn btn-sm" type="button" [[data-split-toggle="details"]]>Details</button>

<div class="split card" style="inline-size: 100%; block-size: 15rem">
  <div class="split-pane" aria-label="Chat" style="--ab-split-min: 8rem">
    <p style="margin: 1rem">Is the shop still open?</p>
  </div>
  <aside class="split-pane" id="details" aria-label="Details" [[data-split-closes]]
    style="--ab-split-size: 9rem; --ab-split-min: 7rem">
    <p style="margin: 1rem">Omid repairs lamps, radios and one very old projector.</p>
  </aside>
</div>`,
    },
    {
      title: "One large pane",
      note: "The button gives a pane all the room, and the same press brings the others back as they were.",
      code: `<div class="split card" style="inline-size: 100%; block-size: 15rem">
  <div class="split-pane" id="drawing" aria-label="Drawing" style="--ab-split-min: 8rem">
    <button class="btn btn-sm" type="button" [[data-split-large="drawing"]] style="margin: 1rem">Large</button>
    <p style="margin: 1rem">The first floor, with the new kitchen.</p>
  </div>
  <div class="split-pane" aria-label="Notes" style="--ab-split-min: 8rem">
    <p style="margin: 1rem">The window should look at the garden.</p>
  </div>
</div>`,
    },
    {
      title: "Panes as cards",
      note: "With room between them, each pane is a card of its own.",
      wide: true,
      code: `<div class="split [[split-gap]]" style="inline-size: 100%; block-size: 12rem">
  <div class="split-pane [[card]]" aria-label="Plan" style="--ab-split-size: 40%; --ab-split-min: 6rem">
    ${area("Tuesday: paint the door.")}
  </div>
  <div class="split-pane [[card]]" aria-label="Shopping" style="--ab-split-min: 6rem">
    ${area("Two brushes, tape, and the blue that isn't too blue.")}
  </div>
</div>`,
    },
    {
      title: "Sizes",
      note: "Use any unit. A pane without a size takes the rest, and keeps its share when the window changes.",
      codeOnly: true,
      code: `<div class="split">
  <nav class="split-pane" style="[[--ab-split-size]]: 16rem; [[--ab-split-min]]: 10rem; [[--ab-split-max]]: 24rem">…</nav>
  <main class="split-pane">…</main>
  <aside class="split-pane" style="[[--ab-split-size]]: 25%">…</aside>
</div>`,
    },
    {
      title: "Remember the sizes",
      note: "The browser keeps them under the name you give. Or keep them on your server, so they follow people to another computer.",
      codeOnly: true,
      code: `<div class="split" [[data-persist="mail"]]>…</div>`,
      next: [
        `import { [[setSplit]] } from "@abgin/ui/split";

const panes = document.querySelector(".split");

panes.addEventListener("[[abgin:split]]", ({ detail }) => {
  save({ sizes: detail.sizes, closed: detail.closed });
});

setSplit(panes, saved.sizes, saved.closed);`,
      ],
    },
    {
      title: "Move it from your code",
      codeOnly: true,
      code: `import { [[splitTo]], [[toggleSplit]] } from "@abgin/ui/split";

toggleSplit(files); // open or close
toggleSplit(files, false); // close
splitTo(files, "20rem"); // any CSS length, or a percentage
splitTo(files, null); // back to the size of your CSS`,
    },
    {
      title: "Add a pane, and take one away",
      note: "A new pane takes half of the one before it and slides in. When it goes, that one gets its room back.",
      codeOnly: true,
      code: `import { [[largePane]], [[removePane]] } from "@abgin/ui/split";

terminal.before(preview); // slides in, with half of the pane before it
preview.setAttribute("[[data-split-new]]", "terminal"); // or of the pane with this id

await removePane(preview); // slides shut, and leaves the page
await removePane(preview, () => setPanes([])); // the same, when your app draws the page

largePane(editor); // all the room, and back with the next call`,
    },
    {
      title: "In Livewire",
      note: "Livewire may draw what is inside the panes. The sizes stay.",
      codeOnly: true,
      code: `<div class="split card" [[data-persist="orders"]]>
  <section class="split-pane" aria-label="Orders" style="--ab-split-size: 40%">
    @foreach ($orders as $order)
      <button class="menu-item" wire:click="open({{ $order->id }})">{{ $order->title }}</button>
    @endforeach
  </section>
  <section class="split-pane" aria-label="Order">…</section>
</div>`,
    },
    {
      title: "In React",
      codeOnly: true,
      code: `import { useEffect, useRef } from "react";
import { [[split]] } from "@abgin/ui/split";

export function Workspace({ files, children }) {
  const panes = useRef(null);
  useEffect(() => {
    const element = panes.current;
    split.mount(element);
    return () => split.unmount(element);
  }, []);
  return (
    <div className="split card" ref={panes}>
      <nav className="split-pane" aria-label="Files" style={{ "--ab-split-size": "16rem" }}>{files}</nav>
      <main className="split-pane">{children}</main>
    </div>
  );
}`,
    },
    {
      title: "In Vue",
      codeOnly: true,
      code: `<div class="split card" ref="panes">
  <nav class="split-pane" aria-label="Files" style="--ab-split-size: 16rem"><slot name="files" /></nav>
  <main class="split-pane"><slot /></main>
</div>

<script setup>
import { onBeforeUnmount, onMounted, ref } from "vue";
import { [[split]] } from "@abgin/ui/split";

const panes = ref();
onMounted(() => split.mount(panes.value));
onBeforeUnmount(() => split.unmount(panes.value));
</script>`,
    },
  ],
  classes: [
    ["Layout", "split-vertical split-pane split-stack"],
    ["The line", "split-grip split-gap split-quiet"],
    ["For a pane that closes", "split-rail split-label"],
    ["Made by the script", "split-handle split-grabber"],
  ],
  rows: [
    {
      title: "Settings",
      settings: [
        ["data-split-closes", "On a pane: pulling its line past the smallest size closes it"],
        ["data-split-closed", "On a pane: it is closed at the start"],
        ["data-split-toggle", "On a button: the `id` of the pane it opens and closes"],
        ["data-split-large", "On a button: the `id` of the pane that gets all the room, and gives it back"],
        ["data-split-new", "On a pane your app adds: the `id` of the pane whose half it takes"],
        ["data-split-stops", "Places where a line likes to stop, such as `33.3% 50%`"],
        ["data-persist", "A name under which the browser remembers the sizes"],
        ["data-label-handle", "How a line is called. `Resize {name}` is the default"],
      ],
    },
    {
      title: "Customize",
      settings: [
        ["--ab-split-size", "On a pane: its size, such as `16rem` or `30%`"],
        ["--ab-split-min", "On a pane: the smallest size"],
        ["--ab-split-max", "On a pane: the largest size"],
        ["--ab-split-rail", "On a pane with `split-rail`: how wide the strip is"],
        ["--ab-split-line", "The color of the line"],
        ["--ab-split-active", "Its color in the hand and with the focus"],
        ["--ab-split-room", "How thick the line is, or the room between the panes"],
        ["--ab-split-reach", "How far beside the line it can be taken"],
        ["--ab-split-radius", "The corners of the panes"],
      ],
    },
    {
      title: "On a narrow screen",
      points: [
        "A pane that can close does so by itself when the smallest sizes no longer fit, and comes back when they do.",
        "A pane that holds another split is never smaller than the panes in it need.",
        "When people open one more, another that can close makes room for it.",
        "With `split-stack` the panes stand one under the other on a phone, and each is as tall as its content.",
      ],
    },
    {
      title: "Its script",
      text: "`autoInit` finds it. Without the script the panes stand in their sizes, and no line can be moved. To start it yourself:",
      code: `import { split } from "@abgin/ui/split";

split.mount(document.querySelector(".split"));`,
    },
    {
      title: "Accessibility",
      points: [
        "Every line can be reached with Tab. The arrow keys move it, with Shift in larger steps.",
        "Home and End go as far as it can. Enter closes the pane beside it, or opens it.",
        "Escape puts everything back while people drag.",
        "Give each pane an `aria-label` or a heading. The line takes its name from it.",
        "With less motion the panes change at once.",
      ],
    },
    {
      title: "Right-to-left",
      text: "The first pane is on the right, and a line moves the way the arrow key points.",
    },
  ],
};
