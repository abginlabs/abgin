import type { Page } from "./kit/page.ts";

const choice = (name: string, label: string) => `      <label class="field-inline">
        <input class="toggle" type="checkbox" role="switch" name="${name}" checked />
        <span class="field-label">${label}</span>
      </label>`;

export const page: Page = {
  since: "0.10.0",
  title: "Taste settings",
  route: "/docs/taste/settings/",
  source: "packages/taste/README.md",
  lead: "Turn a taste off, keep only a part of it, or let your visitors decide.",
  tile: { also: "taste configure options turn off switch visitors" },
  sheets: ["navbar"],
  samples: [
    {
      title: "Three settings",
      note: "Try them here. In your app they work before and after the import, and `null` turns each one on again.",
      screen: {
        title: "A small app in a taste, with a switch for each setting",
        width: 56,
        height: 24,
        tall: true,
        plain: true,
        room: "middle",
      },
      code: `import { configure } from "@abgin/abgin";

configure({ [[taste: "off"]] }); // Nothing of it shows.
configure({ [[tasteTemplate: "off"]] }); // Your own theme, with the pictures.
configure({ [[tasteEffect: "off"]] }); // Nothing falls.`,
      live: `<nav class="navbar navbar-floating" aria-label="Main" style="inline-size: 100%">
  <a class="navbar-brand" href="#">Plum House</a>
  <ul class="navbar-items">
    <li><a class="navbar-link" href="#" aria-current="page">Your stay</a></li>
    <li><a class="navbar-link" href="#">Kitchen</a></li>
  </ul>
</nav>
<div style="inline-size: 100%; margin-block-start: var(--ab-gap-page); display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 17rem), 1fr)); align-items: start; gap: var(--ab-gap-page) var(--ab-gap-section)">
  <article class="card">
    <div class="card-body">
      <h3 class="card-title">The garden room</h3>
      <p>Friday to Monday, three nights, breakfast at the long table.</p>
      <div class="card-actions"><button class="btn btn-primary">Confirm</button></div>
    </div>
  </article>
  <form class="card" id="taste-settings" data-taste-try>
    <div class="card-body">
      <h3 class="card-title">What shows</h3>
${[choice("taste", "The taste"), choice("taste-template", "Its template"), choice("taste-effect", "Its effect")].join("\n")}
    </div>
  </form>
</div>`,
    },
    {
      title: "In your HTML",
      note: "The same three settings, without a script.",
      codeOnly: true,
      code: `<html [[data-taste="off"]]>
<html [[data-taste-template="off"]]>
<html [[data-taste-effect="off"]]>`,
    },
    {
      title: "Leave a part plain",
      note: "No pictures in here. The rest of the page keeps them.",
      codeOnly: true,
      code: `<section [[data-taste="off"]]>
  <h2>Pay your invoice</h2>
</section>`,
    },
    {
      title: "Let your visitors decide",
      note: "Put it on a checkbox or a button, anywhere on the page. Their device remembers what they chose.",
      codeOnly: true,
      code: `<label class="field-inline">
  <input class="toggle" type="checkbox" role="switch" [[data-taste-switch]] checked />
  <span class="field-label">Decorations of the season</span>
</label>`,
    },
    {
      title: "Know what they chose",
      codeOnly: true,
      code: `document.addEventListener("[[abgin:taste]]", ({ detail }) => {
  console.log([[detail.on]]);
});`,
    },
    {
      title: "Take it off for good",
      note: "Until the next import. `off` only hides it.",
      codeOnly: true,
      code: `import nowruz from "@abgin/abgin/taste/nowruz";

nowruz.[[remove]]();`,
    },
  ],
  settings: [
    ["data-taste", "`off` on `<html>` takes everything off. On any other element, only its pictures."],
    [
      "data-taste-template",
      "`off` on `<html>` gives you your own theme back. It works on a part of the page too, next to its `data-theme`.",
    ],
    ["data-taste-effect", "`off` on `<html>` lets nothing fall."],
    ["data-taste-switch", "On a checkbox or a button: your visitors turn the whole taste off and on."],
    ["data-theme-over", "The template that lies over your theme now. The script writes it."],
  ],
  rows: [
    {
      title: "When two settings meet",
      points: [
        "`taste` off wins. The other two have nothing left to turn on.",
        "A visitor who turned it off sees nothing of it, also with your next taste, until they turn it on again.",
        "An effect you import by itself follows `taste` and `tasteEffect` too.",
      ],
    },
    {
      title: "Accessibility",
      points: [
        "A button with the switch gets `aria-pressed`. A checkbox says by itself whether it is on.",
        "Write what it does on it, such as “Decorations of the season”.",
      ],
    },
  ],
};
