import { versionPlace } from "./kit/page.ts";
import { indent, setupPage } from "./kit/setup.ts";

const cdn = `https://cdn.jsdelivr.net/npm/@abgin/abgin@${versionPlace}/dist`;

export const page = setupPage({
  since: "0.6.0",
  name: "html",
  title: "plain HTML",
  source: "packages/abgin/README.md",
  lead: "One file and an editor. Nothing to install, nothing to build.",
  install: "",
  installNote: "There is nothing to install. Your page loads Abgin with two lines.",
  styles: `<!-- index.html, in the head -->
[[<link rel="stylesheet" href="${cdn}/css/standard.css">]]`,
  script: `<!-- index.html, at the end of the body -->
<script type="module">
  import { [[start]] } from "${cdn}/abgin.js";
  start();
</script>`,
  where: "index.html",
  check: (tabs) => `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>My shop</title>
    <link rel="stylesheet" href="${cdn}/css/standard.css">
  </head>
  <body>
    ${indent(tabs, 4)}
    <script type="module">
      import { start } from "${cdn}/abgin.js";
      start();
    </script>
  </body>
</html>`,
  look: [
    `<link rel="stylesheet" href="${cdn.replace("/abgin@", "/styles@")}/[[clay.css]]">`,
    `<html lang="en" [[data-style="clay"]]>`,
  ],
  tailwind: {
    title: "Without a CDN",
    text: "Copy the folder dist of the package @abgin/abgin into your project, and link to the file in it.",
    code: `<link rel="stylesheet" href="[[/abgin/css/standard.css]]">`,
  },
  points: [
    "A page opened from the disk shows the styles. The script needs a small server, such as npx serve.",
    "WordPress, Shopify and other systems take the same two lines in the head and the foot of their theme.",
  ],
});
