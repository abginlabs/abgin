import type { Page } from "./kit/page.ts";

export const page: Page = {
  since: "0.8.1",
  title: "Handwriting",
  lead: "A short line that writes itself, stroke by stroke, the way a hand moves a pen.",
  tile: {
    also: "script cursive signature pen ink write draw letters greeting invitation calligraphy",
    size: "small",
    html: `<p class="handwriting handwriting-sm" style="margin: 0">Hello</p>`,
  },
  sheets: ["handwriting"],
  samples: [
    {
      title: "Basic",
      note: "It writes itself when people see it. The words stay text.",
      code: `<p class="[[handwriting]]">Good morning</p>`,
    },
    {
      title: "Write it again",
      note: "Change the text, and the new words are written. The button writes the same ones again.",
      code: `<p class="handwriting" id="guest" aria-live="polite">Leila</p>
<div class="join">
  <button class="btn join-item" type="button" data-guest="José">José</button>
  <button class="btn join-item" type="button" data-guest="Zoë">Zoë</button>
  <button class="btn btn-primary join-item" type="button" id="guest-again">Again</button>
</div>
<script type="module">
  import { [[writeAgain]] } from "@abgin/ui/handwriting";

  guest.textContent = "José"; // the new name is written by itself
  await [[writeAgain(guest)]]; // done with the last stroke
</script>`,
      live: `<p class="handwriting" id="guest" aria-live="polite">Leila</p>
<div class="join">
  <button class="btn join-item" type="button" data-guest="José">José</button>
  <button class="btn join-item" type="button" data-guest="Zoë">Zoë</button>
  <button class="btn btn-primary join-item" type="button" id="guest-again">Again</button>
</div>`,
    },
    {
      title: "Sizes",
      code: `<p class="handwriting [[handwriting-sm]]">See you soon</p>
<p class="handwriting">See you soon</p>
<p class="handwriting [[handwriting-lg]]">See you</p>`,
    },
    {
      title: "Pen and color",
      note: "It has the color of the text around it.",
      code: `<p class="handwriting" style="[[--ab-handwriting-pen]]: 0.075; color: var(--ab-color-primary)">Merci</p>
<p class="handwriting" style="[[--ab-handwriting-pen]]: 0.02">Grüße</p>`,
    },
    {
      title: "A signature",
      note: "Under a letter or a note from a person.",
      code: `<figure class="card" style="margin: 0; max-inline-size: 22rem">
  <blockquote class="card-body" style="margin: 0">
    <p>We bake until everything is sold, and then we go home. Come early.</p>
    <p class="[[handwriting handwriting-sm]]">Ingrid Fjord</p>
  </blockquote>
</figure>`,
    },
    {
      title: "In React",
      note: "Give it the words. When they change, it writes the new ones.",
      codeOnly: true,
      code: `import { useEffect, useRef } from "react";
import { handwriting } from "@abgin/ui/handwriting";

export function Handwriting({ children }) {
  const root = useRef(null);
  useEffect(() => {
    const element = root.current;
    handwriting.mount(element);
    return () => handwriting.unmount(element);
  }, []);
  return <p className="handwriting" ref={root}>{children}</p>;
}`,
    },
  ],
  classes: [
    ["Element", "handwriting"],
    ["Size", "handwriting-xs handwriting-sm handwriting-md handwriting-lg handwriting-xl"],
  ],
  rows: [
    {
      title: "Settings",
      settings: [["data-handwriting", "`still`: all of it is there at once"]],
    },
    {
      title: "Customize",
      settings: [
        ["--ab-handwriting-size", "The size of the letters"],
        ["--ab-handwriting-pen", "How thick the pen is, as a part of the size"],
        ["--ab-handwriting-speed", "How fast the hand is: how many times the size in a second"],
        ["--ab-handwriting-font", "The font without the script, and of other scripts"],
      ],
    },
    {
      title: "Letters",
      text: "The hand knows every letter of the European languages in Latin script. Another script keeps its font and appears from its start. The letters are EMS Allure, free for any work under the SIL Open Font License 1.1. The license is in the package as `OFL.txt`.",
    },
    {
      title: "Its script",
      text: "`autoInit` finds it. Without the script the words stand there in a script font of the device. To start it yourself:",
      code: `import { handwriting } from "@abgin/ui/handwriting";

handwriting.mount(document.querySelector(".handwriting"));`,
    },
    {
      title: "Accessibility",
      points: [
        "A screen reader reads the text once, and never waits for the hand.",
        "With less motion, and on paper, all of it is there at once.",
        "Use it for one short line. Text to read needs a plain font.",
      ],
    },
  ],
};
