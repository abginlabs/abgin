import type { Page } from "./kit/page.ts";

const card = (title: string, text: string, attributes = "") => `<article class="card"${attributes}>
  <div class="card-body">
    <h3 class="card-title">${title}</h3>
    <p>${text}</p>
    <div class="card-actions"><button class="btn btn-soft btn-primary">Pay</button></div>
  </div>
</article>`;

export const page: Page = {
  since: "0.10.0",
  title: "Taste template",
  route: "/docs/taste/template/",
  source: "packages/taste/README.md",
  lead: "The colors, corners and depth of a taste. They lie over your theme, which stays as you wrote it.",
  tile: { also: "taste colors corners own theme flash first frame" },
  samples: [
    {
      title: "Keep your own theme",
      note: "The pictures stay, and your colors are back.",
      codeOnly: true,
      code: `import { configure } from "@abgin/abgin";

configure({ [[tasteTemplate: "off"]] });`,
    },
    {
      title: "Keep your colors in a part",
      note: "Name the theme of that part, and the template passes it by.",
      screen: {
        title: "Two cards in a taste. One of them keeps its own colors.",
        width: 48,
        height: 17,
        tall: true,
        plain: true,
        room: "middle",
      },
      code: `<article class="card" data-taste="off" [[data-taste-template="off"]] [[data-theme="light"]]>
  <div class="card-body">
    <h3 class="card-title">Your invoice</h3>
    <button class="btn btn-soft btn-primary">Pay</button>
  </div>
</article>`,
      live: `<div data-taste-try style="inline-size: 100%; display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 16rem), 1fr)); align-items: start; gap: var(--ab-gap-page) var(--ab-gap-section)">
${card("Your deposit", "It wears the taste of the page.")}
${card("Your invoice", "It keeps its own colors.", ` data-taste="off" data-taste-template="off" data-theme="light"`)}
</div>`,
    },
    {
      title: "From the first frame",
      note: "The script arrives after your page. With its stylesheet and this attribute, the colors are there at once.",
      codeOnly: true,
      code: `@import "@abgin/abgin/css";
@import "[[@abgin/abgin/taste/nowruz.css]]";`,
      next: [
        `<html [[data-theme-over="nowruz"]]>`,
        `<script>
  // In the head, so that who turned it off never sees it.
  try {
    const choice = localStorage.getItem("[[abgin-taste]]");
    if (choice === "off") document.documentElement.dataset.taste = choice;
  } catch {}
</script>`,
      ],
    },
  ],
  rows: [
    {
      title: "What it changes",
      settings: [
        ["Colors", "All of them, light and dark."],
        ["Corners", "Of badges, of buttons and fields, and of cards."],
        ["Depth", "How strong the shadows are."],
        ["Text fields", "The kind they have, when you named none."],
        ["Motion", "How fast things move."],
      ],
    },
    {
      title: "What stays yours",
      points: [
        "Your fonts, sizes and borders, and the style.",
        "`data-theme`. Your switch for light and dark works as before.",
        "Your theme. It is back the moment the template is off.",
      ],
    },
  ],
};
