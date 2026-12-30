import type { Page } from "./kit/page.ts";

const parts = `    <li><a class="[[toc-part]]" href="#ferry" aria-current="location">The night ferry</a></li>
    <li>
      <a class="toc-part" href="#bring">What to bring</a>
      <ol class="toc-list">
        <li><a class="toc-part" href="#warm">Something warm</a></li>
        <li><a class="toc-part" href="#read">Something to read</a></li>
      </ol>
    </li>
    <li><a class="toc-part" href="#morning">The morning</a></li>`;

const short = (name: string, words: string) => `<nav class="toc [[toc-${name}]]" aria-label="${words}">
  <ol class="toc-list">
    <li><a class="toc-part" href="#water">Water</a></li>
    <li><a class="toc-part" href="#light" aria-current="location">Light</a></li>
    <li><a class="toc-part" href="#soil">Soil</a></li>
  </ol>
</nav>`;

const article = `<article class="prose" [[id="story"]]>
    <h2>The night ferry</h2>
    <p>It leaves at ten each evening, and it is older than the road. It carried letters, oranges and wedding guests before anyone thought of a bridge.</p>
    <h2>What to bring</h2>
    <h3>Something warm</h3>
    <p>The best seat is outside, at the back. The wind comes up after the last lighthouse, so take a coat and a second pair of socks.</p>
    <h3>Something to read</h3>
    <p>There is no signal between the islands. A book is good, and the captain lends hers.</p>
    <h2>The morning</h2>
    <p>Coffee is ready at six. The harbor smells of bread by then, and the first bus waits for the ferry, even when it is late.</p>
  </article>`;

export const page: Page = {
  since: "0.8.1",
  title: "Contents list",
  lead: "The parts of a long article, with a mark at the one people are reading.",
  tile: {
    also: "table of contents toc on this page outline scrollspy article blog headings",
    html: `<nav class="toc" aria-label="On this page" style="inline-size: 11rem">
  <ol class="toc-list">
    <li><a class="toc-part" href="#a">Water</a></li>
    <li><a class="toc-part" href="#b" aria-current="location">Light</a></li>
    <li><a class="toc-part" href="#c">Soil</a></li>
  </ol>
</nav>`,
  },
  sheets: ["toc", "prose"],
  samples: [
    {
      title: "Basic",
      note: "A list inside an item holds the smaller parts.",
      code: `<nav class="[[toc]]" aria-labelledby="contents">
  <p class="[[toc-title]]" id="contents">On this page</p>
  <ol class="[[toc-list]]">
${parts}
  </ol>
</nav>`,
    },
    {
      title: "Let it write itself",
      note: "Name the article, and the list comes from its titles. The mark follows as you scroll.",
      screen: { title: "An article with its contents", height: 30, width: 48, plain: true },
      code: `<div class="page">
  ${article}
  <nav class="toc [[toc-sticky]]" [[data-toc="story"]] aria-label="On this page"></nav>
</div>
<style>
  .page {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 12rem;
    gap: var(--ab-gap-section);
    padding: var(--ab-gap-group);
  }
  /* On a phone the list stands above the article. */
  @media (width < 30rem) {
    .page { grid-template-columns: minmax(0, 1fr); }
    .toc { order: -1; }
  }
</style>`,
    },
    {
      title: "Colors",
      note: "It is the color of the mark.",
      code: [short("secondary", "Plants"), short("success", "Trees")].join("\n"),
    },
    {
      title: "Sizes",
      code: [short("sm", "Herbs"), short("lg", "Flowers")].join("\n"),
    },
  ],
  classes: [
    ["Element", "toc"],
    ["Parts", "toc-title toc-list toc-part"],
    ["Place", "toc-sticky"],
    ["Color", "toc-primary toc-secondary toc-accent toc-neutral toc-info toc-success toc-warning toc-error"],
    ["Size", "toc-xs toc-sm toc-md toc-lg toc-xl"],
  ],
  rows: [
    {
      title: "Settings",
      settings: [
        ["data-toc", "The id of the article, and the list writes itself"],
        ["data-toc-levels", "The titles that count, such as `2-4`. Without it, `2-3`"],
      ],
    },
    {
      title: "Customize",
      settings: [
        ["--ab-toc-color", "The color of the mark"],
        ["--ab-toc-mark", "How thick the mark is"],
        ["--ab-toc-line", "How thick the line is"],
        ["--ab-toc-indent", "How far smaller parts stand in"],
        ["--ab-toc-top", "Where `toc-sticky` stops below the top of the window"],
      ],
    },
    {
      title: "Its script",
      text: "`autoInit` finds it. Without the script the links still go to their parts. To start it yourself:",
      code: `import { toc } from "@abgin/ui/toc";

toc.mount(document.querySelector(".toc"));`,
    },
    {
      title: "Accessibility",
      points: [
        "Give the nav a name, from its title or an aria-label.",
        "The part people read has aria-current, a mark and heavier words, not only a color.",
        "With less motion the mark is at its new place at once.",
      ],
    },
  ],
};
