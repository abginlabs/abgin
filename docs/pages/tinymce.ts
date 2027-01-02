import { versionPlace } from "./kit/page.ts";
import type { Page } from "./kit/page.ts";

const story = `<h2>Saffron rice</h2>
<p>Ready in <strong>forty minutes</strong>, for four people.</p>
<ul><li>Two cups of basmati</li><li>A pinch of saffron</li></ul>
<blockquote><p>The crust is the best part.</p></blockquote>`;

const field = (id: string, label: string, text: string) =>
  `<textarea id="${id}" class="textarea" aria-label="${label}" rows="8">${text}</textarea>`;

const cdn = `https://cdn.jsdelivr.net/npm/@abgin/abgin@${versionPlace}/dist`;

export const page: Page = {
  since: "0.11.0",
  title: "TinyMCE",
  route: "/docs/third-party/tinymce/",
  source: "docs/third-party/tinymce.md",
  lead: "The text editor TinyMCE, with the buttons, menus, fields and dialogs of Abgin. It follows your style and theme.",
  sheets: ["modal", "toolbar", "prose", "third-party/tinymce"],
  samples: [
    {
      title: "Basic",
      note: "Put your options into `tinymceLook`. Change the style or the theme in the top bar, and the editor follows.",
      wide: true,
      code: `<label for="recipe">Recipe</label>
<textarea id="recipe">…</textarea>`,
      next: [
        `tinymce.init([[tinymceLook]]({
  selector: "#recipe",
  license_key: "gpl",
  plugins: "lists link image table code searchreplace wordcount",
}));`,
      ],
      live: field("recipe", "A recipe", story),
    },
    {
      title: "Add it",
      note: "TinyMCE is a package of its own, version 8 or newer. Import the plugins you name in your options.",
      codeOnly: true,
      code: `npm install @abgin/abgin [[tinymce]]`,
      next: [
        `import tinymce from "tinymce";
import "tinymce/models/dom";
import "tinymce/themes/silver";
import "tinymce/icons/default";
import "tinymce/skins/ui/oxide/skin.js";
import "tinymce/skins/ui/oxide/content.js";
import "tinymce/plugins/lists";
import "tinymce/plugins/link";

import "@abgin/abgin/css";
import [["@abgin/abgin/css/third-party/tinymce.css"]];
import { [[tinymceLook]] } from "@abgin/abgin";`,
      ],
    },
    {
      title: "A few tools",
      note: "One short row for a comment or a message.",
      wide: true,
      code: `tinymce.init(tinymceLook({
  selector: "#comment",
  license_key: "gpl",
  plugins: "lists link",
  [[toolbar: "bold italic | bullist numlist | link"]],
  [[menubar: false]],
  [[statusbar: false]],
  height: 200,
}));`,
      live: field("comment", "A comment", "<p>We made it on Sunday, and nothing was left.</p>"),
    },
    {
      title: "Write right in the page",
      note: "Press the text. The bar comes, and the text keeps its place.",
      wide: true,
      code: `<article class="prose" [[id="letter"]]>…</article>`,
      next: [
        `import "tinymce/skins/ui/oxide/content.inline.js";

tinymce.init(tinymceLook({
  selector: "#letter",
  license_key: "gpl",
  plugins: "lists link",
  toolbar: "blocks | bold italic | link",
  menubar: false,
  [[inline: true]],
}));`,
      ],
      live: `<article class="prose" id="letter">
  <h3>The night ferry</h3>
  <p>It leaves at ten each evening. The best seat is outside, at the back.</p>
</article>`,
    },
    {
      title: "In a dialog",
      note: "Its menus and its own dialogs open inside yours.",
      code: `<button class="btn" command="show-modal" commandfor="write">Write a note</button>

<dialog class="modal modal-lg" id="write" aria-labelledby="write-title">
  <form class="modal-box" method="dialog">
    <h2 class="modal-title" id="write-title">A note for the cook</h2>
    [[<textarea id="note" aria-label="Note"></textarea>]]
    <div class="modal-actions"><button class="btn btn-primary">Send</button></div>
  </form>
</dialog>`,
      live: `<button class="btn" command="show-modal" commandfor="write">Write a note</button>
<dialog class="modal modal-lg" id="write" aria-labelledby="write-title">
  <form class="modal-box" method="dialog">
    <h2 class="modal-title" id="write-title">A note for the cook</h2>
    ${field("note", "A note", "<p>More saffron next time, please.</p>")}
    <div class="modal-actions"><button class="btn btn-primary">Send</button></div>
  </form>
</dialog>`,
    },
    {
      title: "Show the text",
      note: "On your page the saved text looks as it did in the editor. Clean it on your server first.",
      wide: true,
      code: `<article class="[[prose]]">
  ${story.replaceAll("\n", "\n  ")}
</article>`,
    },
    {
      title: "Your own icons",
      note: "By the names TinyMCE has for them. The others stay as they are.",
      codeOnly: true,
      code: `tinymce.init(tinymceLook(options, {
  [[icons]]: { bold: '<svg width="24" height="24">…</svg>' },
}));`,
    },
    {
      title: "Without a build step",
      codeOnly: true,
      code: `<link rel="stylesheet" href="${cdn}/css/standard.css">
<link rel="stylesheet" href="${cdn}/css/third-party/tinymce.css">

<script src="https://cdn.jsdelivr.net/npm/tinymce@8/tinymce.min.js"></script>
<script type="module">
  import { tinymceLook } from "${cdn}/[[tinymce.js]]";

  tinymce.init(tinymceLook({ selector: "textarea", license_key: "gpl" }));
</script>`,
    },
    {
      title: "With Tailwind",
      note: "The classes of the editor come by themselves.",
      codeOnly: true,
      code: `@import "tailwindcss";
@plugin "@abgin/abgin/tailwind";
@import [["@abgin/abgin/css/third-party/tinymce.css"]];`,
    },
  ],
  rows: [
    {
      title: "What stays yours",
      points: [
        "Every option of TinyMCE, also your own content_style, body_class and setup.",
        "content_css is off, because the text has the look of Article text. Give a file, and it is loaded too.",
        "In React, Vue or Angular, give what tinymceLook returns to the init of TinyMCE’s own component.",
      ],
    },
    {
      title: "Its license",
      text: 'TinyMCE is not a part of Abgin. It is free under the GPL, which `license_key: "gpl"` says, and sold for apps the GPL does not suit. Abgin stays MIT.',
    },
    {
      title: "Accessibility",
      points: [
        "Alt and F10 goes to the toolbar, Alt and F9 to the menus, and Escape back to the text.",
        "A tool that is on has a ring besides its color.",
      ],
    },
    {
      title: "Right-to-left",
      text: 'The text follows the direction of the page around it. The menus turn with a language pack of TinyMCE, such as `language: "fa"`.',
    },
  ],
};
