import type { Page } from "./kit/page.ts";

const chips = (label: string, name: string, list: readonly (readonly [value: string, label: string])[]) =>
  `<fieldset class="chip-group"><legend>${label}</legend>${list
    .map(
      ([value, words]) =>
        `<label class="chip chip-sm"><input type="radio" name="${name}" value="${value}"${value ? "" : " checked"} />${words}</label>`,
    )
    .join("")}</fieldset>`;

type Song = readonly [id: string, title: string, note: string];
const songs: readonly Song[] = [
  ["1", "Harbor lights", "Opens in the dark, only voice"],
  ["2", "Paper boats", "Capo on the second fret"],
  ["3", "The long way home", "Nora takes the solo"],
  ["4", "Salt", "New, first time on stage"],
  ["5", "Slow train", "Piano to the front"],
];
const song = ([id, title, note]: Song, more = "") => `  <li class="list-row" data-sort-id="${id}"${more}>
    <button type="button" class="sortable-handle" aria-label="Move ${title}"></button>
    <span class="list-content"><span class="list-title">${title}</span><span class="list-subtitle">${note}</span></span>
  </li>`;
const list = (of: readonly Song[], more = "", names = "") =>
  `<ul class="list sortable${names && ` ${names}`}" aria-label="Tonight’s set"${more} style="inline-size: 100%">\n${of.map((each) => song(each)).join("\n")}\n</ul>`;

const task = (id: string, title: string, text: string) =>
  `<article class="card" data-sort-id="${id}"><div class="card-body"><h3 class="card-title">${title}</h3><p>${text}</p></div></article>`;
const column = (title: string, cards: readonly string[], more = "", empty = "Nothing here yet") =>
  `<div class="stack" style="flex: 1 1 11rem; min-inline-size: 0"><strong>${title}</strong><div class="sortable stack" data-sort-group="gig" aria-label="${title}"${more} style="flex: 1; min-block-size: 7rem; border-radius: 1rem; --ab-sortable-offset: 5px">${cards.join("")}<p class="sortable-empty">${empty}</p></div></div>`;

const cover = (n: number, hue: number) =>
  `<div data-sort-id="${n}" role="img" aria-label="Cover ${n}" style="aspect-ratio: 1; border-radius: 1rem; background: linear-gradient(150deg, oklch(80% 0.12 ${hue}), oklch(54% 0.15 ${hue + 40}))"></div>`;
const guest = (id: string, name: string, seats: string) =>
  `<tr data-sort-id="${id}"><td style="inline-size: 3rem"><button type="button" class="sortable-handle" aria-label="Move ${name}"></button></td><td>${name}</td><td>${seats}</td></tr>`;

export const page: Page = {
  since: "0.7.0",
  title: "Sortable",
  lead: "People put a list in their own order, with a mouse, a finger or the keyboard.",
  tile: {
    also: "drag and drop reorder kanban board sort rows sortablejs dnd arrange",
    html: `<span class="sortable-handle"></span>`,
  },
  sheets: ["sortable", "list", "card", "chip", "stack", "table"],
  samples: [
    {
      title: "Try it",
      note: "Drag a song by its dots. Or press Space on them, move with the arrow keys, and press Space again.",
      wide: true,
      code: `<ul class="[[list sortable]]" aria-label="Tonight’s set">
  <li class="list-row" [[data-sort-id="1"]]>
    <button type="button" class="[[sortable-handle]]" aria-label="Move Harbor lights"></button>
    <span class="list-content">…</span>
  </li>
  …
</ul>`,
      live: `<form class="stack" id="sortable-settings">
  ${chips("In your hand", "carry", [
    ["", "Calm"],
    ["sortable-tilt", "Leans"],
    ["sortable-stretch", "Stretches"],
  ])}
  ${chips("Where it lands", "mark", [
    ["", "Soft slot"],
    ["sortable-line", "Line"],
    ["sortable-plain", "Only room"],
  ])}
</form>
${list(songs, ` id="sortable-try"`)}`,
    },
    {
      title: "A board",
      note: "Lists of one group give each other items. “In the van” takes three, then it refuses. Here the whole card drags.",
      wide: true,
      code: `<div class="sortable" [[data-sort-group="gig"]] aria-label="To load">
  <article class="card" data-sort-id="1">…</article>
</div>

<div class="sortable" data-sort-group="gig" [[data-sort-limit="3"]] aria-label="In the van">
  …
  <p class="[[sortable-empty]]">Nothing here yet</p>
</div>`,
      live: `<div style="display: flex; flex-wrap: wrap; gap: 1.25rem; inline-size: 100%">${column("To load", [task("1", "Drum kit", "Six cases"), task("2", "Merch box", "Shirts in S and M")])}${column("In the van", [task("3", "Two amps", "Left wall"), task("4", "Cables", "All tested")], ` data-sort-limit="3"`)}${column("On stage", [], "", "Nothing on stage yet")}</div>`,
    },
    {
      title: "A grid",
      note: "Pictures, tiles or widgets. The arrow keys go in all four directions.",
      wide: true,
      code: `<div class="[[sortable]]" style="display: grid; grid-template-columns: repeat(auto-fill, minmax(5.5rem, 1fr)); gap: 0.75rem">
  <div data-sort-id="1">…</div>
  …
</div>`,
      live: `<div class="sortable" aria-label="Covers" style="display: grid; grid-template-columns: repeat(auto-fill, minmax(5.5rem, 1fr)); gap: 0.75rem; inline-size: 100%">${[25, 60, 95, 150, 195, 235, 280, 330].map((hue, i) => cover(i + 1, hue)).join("")}</div>`,
    },
    {
      title: "Rows of a table",
      wide: true,
      code: `<table class="table">
  <thead>…</thead>
  <tbody class="[[sortable]]">
    <tr data-sort-id="1">
      <td><button type="button" class="sortable-handle" aria-label="Move Ilse"></button></td>
      <td>Ilse</td>
      …
    </tr>
  </tbody>
</table>`,
      live: `<div class="table-scroll" style="inline-size: 100%"><table class="table"><thead><tr><th><span class="visually-hidden">Move</span></th><th>Guest</th><th>Seats</th></tr></thead><tbody class="sortable" aria-label="Guests">${guest("1", "Ilse Brandt", "2")}${guest("2", "Studio Ambrose", "4")}${guest("3", "Jonas", "1")}${guest("4", "The corner café", "3")}</tbody></table></div>`,
    },
    {
      title: "Not this one",
      note: "A locked item can’t be picked up. The others still pass it.",
      wide: true,
      code: `<li class="list-row" [[data-sort-locked]]>…</li>`,
      live: `<ul class="list sortable" aria-label="Encore" style="inline-size: 100%">\n${song(songs[0] as Song, " data-sort-locked")}\n${songs
        .slice(1, 4)
        .map((each) => song(each))
        .join("\n")}\n</ul>`,
    },
    {
      title: "Save the order",
      codeOnly: true,
      code: `list.addEventListener("[[abgin:sort]]", (event) => {
  const { id, index, from, to } = event.detail;
  fetch(\`/songs/\${id}\`, { method: "PATCH", body: JSON.stringify({ place: index }) });
});`,
    },
    {
      title: "Livewire 4, with its own sorting",
      note: "Livewire moves the rows and Abgin gives the look. Abgin’s script steps aside by itself.",
      codeOnly: true,
      code: `<ul class="list [[sortable]]" [[wire:sort="move"]]>
  @foreach ($songs as $song)
    <li class="list-row" wire:key="{{ $song->id }}" wire:sort:item="{{ $song->id }}">
      <button type="button" class="sortable-handle" wire:sort:handle aria-label="Move {{ $song->title }}"></button>
      <span class="list-content">{{ $song->title }}</span>
    </li>
  @endforeach
</ul>`,
    },
    {
      title: "Livewire 4, with the keyboard too",
      note: "Abgin sorts and Livewire saves. The method gets the id and the new place, as with `wire:sort`.",
      codeOnly: true,
      code: `<ul class="list sortable" [[x-on:abgin:sort]]="$wire.move($event.detail.id, $event.detail.index)">
  @foreach ($songs as $song)
    <li class="list-row" wire:key="{{ $song->id }}" [[data-sort-id]]="{{ $song->id }}">…</li>
  @endforeach
</ul>`,
    },
    {
      title: "React",
      note: "Cancel the event and change your data. React draws the new order, and the rows glide there.",
      codeOnly: true,
      code: `import { [[reorder]] } from "@abgin/ui/sortable";

const list = useRef(null);
useEffect(() => {
  const element = list.current;
  const sort = (event) => {
    [[event.preventDefault()]];
    setSongs((songs) => reorder(songs, event.detail.oldIndex, event.detail.index));
  };
  element.addEventListener("abgin:sort", sort);
  return () => element.removeEventListener("abgin:sort", sort);
}, []);

return (
  <ul ref={list} className="list sortable">
    {songs.map((song) => <li key={song.id} data-sort-id={song.id} className="list-row">…</li>)}
  </ul>
);`,
    },
    {
      title: "Vue",
      codeOnly: true,
      code: `<ul class="list sortable" [[@abgin:sort.prevent]]="sort">
  <li v-for="song in songs" :key="song.id" :data-sort-id="song.id" class="list-row">…</li>
</ul>

<script setup>
import { reorder } from "@abgin/ui/sortable";
const sort = ({ detail }) => (songs.value = reorder(songs.value, detail.oldIndex, detail.index));
</script>`,
    },
    {
      title: "A button “Move to the top”",
      note: "Good in a long list. The item glides there, and the event is sent as after a drag.",
      codeOnly: true,
      code: `import { [[sortTo]] } from "@abgin/ui/sortable";

button.addEventListener("click", () => sortTo(button.closest("li"), 0));`,
    },
  ],
  classes: [
    ["Parts", "sortable-handle sortable-empty"],
    ["In your hand", "sortable-tilt sortable-stretch"],
    ["Where it lands", "sortable-line sortable-plain"],
    ["Made by the script", "sortable-layer sortable-lane sortable-slot sortable-lift"],
  ],
  rows: [
    {
      title: "For the list",
      settings: [
        ["data-sort-group", "Lists with the same name give each other items"],
        ["data-sort-limit", "How many items it takes at most"],
        [
          "data-label-lift",
          "What a screen reader says when an item is picked up. Others: `place`, `list`, `drop`, `back`",
        ],
      ],
    },
    {
      title: "For an item",
      settings: [
        ["data-sort-id", "Its id, which the event tells"],
        ["data-sort-label", "Its name for a screen reader, when the title is not enough"],
        ["data-sort-locked", "People can’t pick it up"],
        ["data-sort-ignore", "On a part of it: a press there never starts a drag"],
      ],
    },
    {
      title: "Customize",
      settings: [
        ["--ab-sortable-color", "The slot, the line and the ring around a list that takes the item"],
        ["--ab-sortable-lift", "How much an item grows in the hand. `0.03` is the default"],
        ["--ab-sortable-tilt", "How far it leans, in degrees"],
        ["--ab-sortable-stretch", "How much longer it gets when it is fast"],
      ],
    },
    {
      title: "With or without a handle",
      points: [
        "Give rows a handle when they have links, fields or text to select.",
        "Without one the whole item drags, which suits cards and pictures.",
        "On a phone a finger rests on such an item first, so a swipe still scrolls.",
      ],
    },
    {
      title: "Its script",
      text: "`autoInit` finds it. To start it yourself:",
      code: `import { sortable } from "@abgin/ui/sortable";

sortable.mount(document.querySelector(".sortable"));`,
    },
    {
      title: "Accessibility",
      points: [
        "Space picks an item up and drops it, the arrow keys move it, and Escape puts it back.",
        "A screen reader hears each new place.",
        "Two taps do it without dragging: the handle, then the place.",
        "With less motion everything is in its place at once.",
      ],
    },
    {
      title: "Right-to-left",
      text: "A row and a grid start at the right, and the left arrow goes on.",
    },
  ],
};
