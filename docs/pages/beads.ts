import type { Page } from "./kit/page.ts";

const seed = `<li aria-hidden="true"><span class="[[beads-seed]]"></span></li>`;
const plain = seed.replace(/\[\[|\]\]/g, "");
const bead = (icon: string, title: string, note: string, color = "", mark = false) =>
  `  <li>
    <a class="btn ${color ? `${color} ` : ""}btn-circle" href="#${title.toLowerCase().replaceAll(" ", "-")}" aria-label="${title}">{{${icon}}}</a>
    <span class="${mark ? "[[beads-label]]" : "beads-label"}"><strong>${title}</strong><small>${note}</small></span>
  </li>`;

export const page: Page = {
  since: "0.8.1",
  title: "Beads on a string",
  lead: "Things that hang on a string. They swing when you pass, and people can pull them.",
  tile: {
    also: "string garland curtain hang swing pull physics rope bunting party decoration pinned",
    size: "small",
    html: `<ul class="beads" style="--ab-beads-drop: 1.25rem; --ab-beads-gap: 0.75rem">
  <li><span class="btn btn-primary btn-circle">{{home}}</span><span class="beads-label"><strong>The house</strong></span></li>
  <li><span class="btn btn-circle">{{key}}</span><span class="beads-label"><strong>Door code</strong></span></li>
</ul>`,
  },
  sheets: ["beads", "avatar"],
  samples: [
    {
      title: "Basic",
      note: "The first thing in an item is the bead: a round button, a picture, an avatar. Pull one and let it go.",
      code: `<ul class="[[beads]]" aria-label="For the weekend">
${bead("home", "The house", "Ours until Sunday", "btn-primary", true)}
${bead("key", "Door code", "For Nika", "", true)}
${bead("ticket", "Friday 07:40", "Platform 4", "btn-accent", true)}
</ul>`,
    },
    {
      title: "Garland",
      note: "From side to side. The small beads are only there to be pretty.",
      wide: true,
      code: `<ul class="beads [[beads-garland]]" aria-label="Who comes">
  ${plain}
  <li><img class="avatar" src="/tulips.jpg" alt="Sara" /><span class="beads-label">Sara</span></li>
  ${plain}
  <li><span class="avatar" role="img" aria-label="Omid">OS</span><span class="beads-label">Omid</span></li>
  ${plain}
  <li><img class="avatar" src="/magnolia.jpg" alt="Leila" /><span class="beads-label">Leila</span></li>
  ${plain}
</ul>`,
    },
    {
      title: "Curtain",
      note: "A few strings of different lengths beside each other.",
      wide: true,
      code: `<div class="[[beads-curtain]]" aria-hidden="true" style="inline-size: 100%; block-size: 13rem">
${[3, 5, 4, 6, 3, 5, 4]
  .map(
    (count, i) =>
      `  <ul class="beads" style="--ab-beads-drop: ${String(1 + ((i * 2) % 3))}rem; --ab-beads-gap: 0.75rem; --ab-beads-color-seed: var(--ab-color-${["primary", "accent", "secondary"][i % 3] ?? "primary"})">${`<li><span class="beads-seed"></span></li>`.repeat(count)}</ul>`,
  )
  .join("\n")}
</div>`,
    },
    {
      title: "Pull one off",
      note: "Pull a bead far to the side, or press Delete on it. The last one is fixed.",
      code: `<ul class="beads" [[data-beads-loose]] aria-label="Still to do">
${bead("bell", "Call the baker", "Before noon")}
${bead("book", "Wrap the book", "Blue paper", "btn-primary")}
${bead("heart", "Say thanks", "Always", "btn-accent").replace("<li>", "<li [[data-beads-fixed]]>")}
</ul>`,
    },
    {
      title: "Ask before it comes off",
      note: "Cancel the event, and the bead swings back.",
      codeOnly: true,
      code: `list.addEventListener("[[abgin:bead]]", (event) => {
  if (event.detail.item.id === "house") event.preventDefault();
});`,
    },
    {
      title: "Let one fly there",
      note: "A new item grows on its place. With this it comes from a message, a button, or any other place on the page.",
      codeOnly: true,
      code: `import { [[hangBead]], [[swingBeads]] } from "@abgin/ui/beads";

list.append(item);
hangBead(item, message); // an element, or { x, y } in the window

swingBeads(list, 6); // a push: 1 is a breath, 10 a gust, below 0 to the left`,
    },
    {
      title: "In React",
      note: "Cancel the event and change your state. The others move up by themselves.",
      codeOnly: true,
      code: `import { useEffect, useRef } from "react";
import { beads } from "@abgin/ui/beads";

export function Beads({ items, onRemove }) {
  const root = useRef(null);
  useEffect(() => {
    const element = root.current;
    const off = (event) => {
      event.preventDefault();
      onRemove(event.detail.item.id);
    };
    beads.mount(element);
    element.addEventListener("abgin:bead", off);
    return () => {
      element.removeEventListener("abgin:bead", off);
      beads.unmount(element);
    };
  }, [onRemove]);
  return (
    <ul className="beads" data-beads-loose="" ref={root}>
      {items.map(({ id, icon, name }) => (
        <li key={id} id={id}>
          <button type="button" className="btn btn-circle" aria-label={name}>{icon}</button>
          <span className="beads-label"><strong>{name}</strong></span>
        </li>
      ))}
    </ul>
  );
}`,
    },
  ],
  classes: [
    ["Kinds", "beads beads-garland beads-curtain"],
    ["Parts", "beads-label beads-seed"],
  ],
  rows: [
    {
      title: "Settings",
      settings: [
        ["data-beads-loose", "On the list: a bead that is pulled far enough comes off"],
        ["data-beads-fixed", "On an item: nobody can pull it"],
      ],
    },
    {
      title: "Customize",
      settings: [
        ["--ab-beads-drop", "The string over the first bead"],
        ["--ab-beads-gap", "The string between two beads"],
        ["--ab-beads-slack", "How much longer than its way a garland is: `1.02` is tight, `1.3` sags deep"],
        ["--ab-beads-reach", "How far a loose bead is pulled until it comes off"],
        ["--ab-beads-size", "The width of the widest bead, when yours are larger than a button"],
        ["--ab-beads-string", "How thick the string is"],
        ["--ab-beads-color", "Its color"],
        ["--ab-beads-color-seed", "The color of the small beads"],
      ],
    },
    {
      title: "Beside a page",
      text: "Let a string hang from the top of a column that stays while the page scrolls:",
      code: `<aside style="position: sticky; top: 0; align-self: start">
  <ul class="beads" aria-label="Pinned">…</ul>
</aside>`,
    },
    {
      title: "Its script",
      text: "`autoInit` finds it. Without the script the beads hang still, in the same places. To start it yourself:",
      code: `import { beads } from "@abgin/ui/beads";

beads.mount(document.querySelector(".beads"));`,
    },
    {
      title: "Accessibility",
      points: [
        "With less motion nothing swings, and nothing flies. Pulling and Delete still work.",
        "Pulling is never the only way: offer “Remove” in a menu of the bead too.",
        "Give the list a name, and hide beads that are only pretty with `aria-hidden`.",
        "A bead under the pointer or with the focus comes to rest, so it is easy to press.",
      ],
    },
    {
      title: "Right-to-left",
      text: "The names stand on the left of the beads, and a garland begins on the right.",
    },
  ],
};
