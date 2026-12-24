// Before and after: three parts that still draw something Abgin has as a component, next to the same part made with
// that component, in every style, light and dark. Only to look at: nothing in the packages changes until the owner
// picks. The "after" markup is what the part would write; where the part's own CSS would get in the way, this page's
// CSS hides it (compare.css), only here. Every choice lives in the address (?design=clay&theme=dark&dir=rtl).
// Development only.

import { createScope } from "@abgin/core/lifecycle";
import {
  applyLook,
  DESIGNS,
  loadEngine,
  lookFrom,
  schemeOf,
  searchOf,
  THEMES,
  type DesignName,
  type PackEngine,
  type ThemeName,
} from "./gallery-shared.ts";

const look = lookFrom(location.search);
const root = document.documentElement;
const find = (id: string): HTMLElement => {
  const element = document.getElementById(id);
  if (!element) throw new Error(`missing #${id}`);
  return element;
};
const bar = find("bar");
const main = find("blocks");

type Options = readonly (readonly [value: string, label: string])[];
const words = (values: readonly string[]): Options =>
  values.map((word) => [word, word.charAt(0).toUpperCase() + word.slice(1)]);

function dial(name: string, label: string, options: Options, current: string): string {
  const items = options
    .map(
      ([value, text]) =>
        `<label class="segmented-item"><input type="radio" name="${name}" value="${value}"${value === current ? " checked" : ""} />${text}</label>`,
    )
    .join("");
  return `<fieldset class="segmented segmented-sm" aria-label="${label}">${items}</fieldset>`;
}

const DIRECTIONS: Options = [
  ["ltr", "Left to right"],
  ["rtl", "Right to left"],
];
find("styles").innerHTML = dial("design", "Style", DESIGNS, look.design);
find("dials").innerHTML = [
  dial("theme", "Theme", words([...THEMES, "both"]), look.theme),
  dial("dir", "Direction", DIRECTIONS, look.dir),
].join("");

// ---- The parts ----

interface Block {
  id: string;
  name: string;
  idea: string;
  look: string;
  before: string;
  after: string;
}

const buttons = (count: (n: string) => string): string => `<div class="c-row">
  <button type="button" class="btn"><span>Inbox</span>${count("12")}</button>
  <button type="button" class="btn btn-primary"><span>Inbox</span>${count("3")}</button>
  <button type="button" class="btn btn-soft btn-sm"><span>Drafts</span>${count("128")}</button>
  <button type="button" class="btn btn-ghost btn-lg"><span>Sent</span>${count("9")}</button>
</div>`;

const chat = (typing: string): string => `<ol class="chat" aria-label="Messages with Sara">
  <li class="chat-group">
    <span class="avatar avatar-sm chat-avatar" role="img" aria-label="Sara Ahmadi">SA</span>
    <div class="chat-stack">
      <p class="chat-bubble">Are we still on for lunch?</p>
      ${typing}
    </div>
  </li>
</ol>`;

const password = (bar: string, rules: string): string => `<div class="field">
  <label class="field-label" for="new">New password</label>
  <div class="input input-group"><input id="new" type="password" value="Shiraz7" autocomplete="off" /></div>
  ${bar}
  <ul class="input-rules"${rules}>
    <li data-met>8 letters or more</li>
    <li data-met>A number</li>
    <li>A capital letter</li>
  </ul>
</div>`;

const BLOCKS: Block[] = [
  {
    id: "count",
    name: "The count on a button",
    idea: "Now <code>btn-count</code> paints its own quiet capsule. After, it is a <code>badge badge-soft</code>, sized to the button.",
    look: "Is the badge as quiet as the capsule, the same height in every size, and does it keep the button's ink on a filled button?",
    before: buttons((n) => `<span class="btn-count">${n}</span>`),
    after: buttons((n) => `<span class="badge badge-soft c-count">${n}</span>`),
  },
  {
    id: "typing",
    name: "Someone is typing",
    idea: "Now <code>chat-typing</code> draws three dots of its own that rise. After, the bubble holds a <code>spinner spinner-dots</code>.",
    look: "Do the dots read as someone typing rather than loading, and do they keep still with reduced motion?",
    before: chat(`<span class="chat-typing" role="status" aria-label="Sara is typing"><i></i><i></i><i></i></span>`),
    after: chat(
      `<span class="chat-bubble c-typing" role="status" aria-label="Sara is typing"><span class="spinner spinner-dots" aria-hidden="true"></span></span>`,
    ),
  },
  {
    id: "strength",
    name: "How strong a password is",
    idea: "Now <code>input-rules</code> draws its own bar. After, the bar is a <code>progress</code>, in the color of how far it has come.",
    look: "Is the progress as thin and as close to the field, and does its color say weak, fair and strong in every style?",
    before: password("", ` data-level="fair" style="--ab-private-input-group-part: 0.667"`),
    after: password(
      `<progress class="progress progress-warning progress-sm c-strength" value="2" max="3" aria-label="Strength: fair">Fair</progress>`,
      ` data-level="fair"`,
    ),
  },
];

function column(block: Block, theme: ThemeName): HTMLElement {
  const box = document.createElement("div");
  box.className = "c-theme";
  box.dataset["theme"] = theme;
  box.setAttribute("role", "group");
  box.setAttribute("aria-label", `${block.name}, ${theme}`);
  box.innerHTML = [
    ["Now", block.before, "c-before"],
    ["With the component", block.after, "c-after"],
  ]
    .map(
      ([caption, html, kind], index) =>
        `<figure class="c-part ${kind ?? ""}"><figcaption class="text-halo">${caption ?? ""}</figcaption><div class="c-body">${(html ?? "").replaceAll('id="new"', `id="${block.id}-${theme}-${String(index)}"`).replaceAll('for="new"', `for="${block.id}-${theme}-${String(index)}"`)}</div></figure>`,
    )
    .join("");
  return box;
}

function build(): void {
  const shown = look.theme === "both" ? THEMES : [look.theme];
  main.replaceChildren(
    ...BLOCKS.map((block, i) => {
      const section = document.createElement("section");
      section.className = "c-block";
      section.id = block.id;
      section.setAttribute("aria-labelledby", `${block.id}-name`);
      const head = document.createElement("header");
      head.className = "text-halo";
      head.innerHTML = `<h2 id="${block.id}-name">${String(i + 1)}. ${block.name}</h2><p>${block.idea}</p><p class="c-look"><strong>Look for:</strong> ${block.look}</p>`;
      const themes = document.createElement("div");
      themes.className = "c-themes";
      themes.append(...shown.map((theme) => column(block, theme)));
      section.append(head, themes);
      return section;
    }),
  );
}

function show(): void {
  applyLook(root, look, look.theme === "both" ? "auto" : look.theme);
  for (const box of main.querySelectorAll<HTMLElement>(".c-theme")) applyLook(box, look, schemeOf(box));
  document.title = `${DESIGNS.find(([name]) => name === look.design)?.[1] ?? ""} · Before and after`;
  history.replaceState(null, "", `./compare.html${searchOf(look)}${location.hash}`);
  find("gestalt-link").setAttribute("href", `./gestalt.html${searchOf(look)}`);
}

let engine: ReturnType<PackEngine["start"]> | undefined;
let loading = 0;
async function startEngine(design: DesignName): Promise<void> {
  engine?.light.stop();
  engine = undefined;
  const ticket = ++loading;
  const loaded = await loadEngine(design);
  if (ticket !== loading || !loaded) return;
  engine = loaded.start(root, { follow: look.light ? "pointer" : "none" });
}

const scope = createScope();
scope.listen(bar, "change", (event) => {
  const input = event.target;
  if (!(input instanceof HTMLInputElement)) return;
  switch (input.name) {
    case "design":
      look.design = input.value as DesignName;
      look.picture = look.design === "glass";
      void startEngine(look.design);
      break;
    case "theme":
      look.theme = input.value as typeof look.theme;
      build();
      break;
    case "dir":
      look.dir = input.value as typeof look.dir;
      break;
  }
  show();
});

build();
show();
void startEngine(look.design).then(() => {
  root.dataset["ready"] = "true";
});
