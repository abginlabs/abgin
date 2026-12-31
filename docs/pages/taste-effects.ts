import type { Page } from "./kit/page.ts";

export const page: Page = {
  since: "0.10.0",
  title: "Taste effects",
  route: "/docs/taste/effects/",
  source: "packages/taste/README.md",
  lead: "Something falls behind your cards for five seconds, once in a visit. Then the page is still again.",
  tile: { also: "taste snow rain stars petals confetti falling animation weather" },
  samples: [
    {
      title: "Let it fall again",
      note: "From your own code, as often as you like.",
      screen: {
        title: "A button that lets petals fall",
        width: 48,
        height: 21,
        tall: true,
        plain: true,
        opens: "#fall",
      },
      code: `import nowruz from "@abgin/abgin/taste/nowruz";

nowruz.[[play]]();`,
      live: `<div data-taste-try style="display: grid; place-items: center; block-size: 100dvh; padding: var(--ab-gap-section)">
  <article class="card" style="inline-size: min(100%, 22rem)">
    <div class="card-body">
      <h3 class="card-title">The garden room</h3>
      <p>Your key waits at the door from Friday noon.</p>
      <div class="card-actions">
        <button class="btn btn-primary" id="fall">Let it fall</button>
        <button class="btn btn-soft" id="save">Save</button>
      </div>
    </div>
  </article>
</div>`,
    },
    {
      title: "When something works",
      note: "A handful flies up from every success toast. Press Save above to see it.",
      codeOnly: true,
      code: `toaster.show({ message: "Your stay is saved.", [[color: "success"]] });`,
    },
    {
      title: "Only an effect",
      note: "No colors and no pictures. Next to a taste it takes the place of its own.",
      codeOnly: true,
      code: `import "@abgin/abgin/taste/[[snow]]"; // Or rain, stars, petals.`,
    },
    {
      title: "Let nothing fall",
      codeOnly: true,
      code: `import { configure } from "@abgin/abgin";

configure({ [[tasteEffect: "off"]] });`,
    },
  ],
  rows: [
    {
      title: "When it falls",
      points: [
        "When people arrive at your site, and when they reload a page.",
        "Not again on their way from page to page, or back.",
        "When the effect is turned on again.",
        "A handful, when a toast says that something worked or a countdown ends.",
      ],
    },
    {
      title: "Accessibility",
      points: [
        "With reduced motion nothing falls, also not from your own code.",
        "It ends by itself after five seconds, so it needs no button to stop it.",
        "It falls behind cards and words, and never takes a click.",
      ],
    },
  ],
};
