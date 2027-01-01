// The stylesheet of the page inside TinyMCE, as text in packages/ui/src/tinymce-content.ts: prose.css with its layer taken
// off, because that page has nothing else of Abgin, and the few rules the page itself needs. tinymceLook gives it the
// tokens. Run `node tools/tinymce-content.ts` after a change of prose.css; a unit test fails until then.

import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import browserslist from "browserslist";
import { browserslistToTargets, transform } from "lightningcss";
import { TARGET_QUERY } from "../packages/css/scripts/build.ts";

const ROOT = join(import.meta.dirname, "..");
export const CONTENT_FILE = join(ROOT, "packages", "ui", "src", "tinymce-content.ts");

/** The page: see-through, so the field around it shows its fill, and with the font and the color of the text there. */
const PAGE = `
html { background-color: transparent; }
body {
  box-sizing: border-box;
  margin: 0;
  padding: var(--ab-gap-group);
  background-color: transparent;
  color: var(--ab-color-base-content);
  font-family: var(--ab-theme-font-text, var(--ab-font-sans));
  line-height: var(--ab-leading-relaxed);
  accent-color: var(--ab-color-primary);
}
body > :first-child { margin-block-start: 0; }
body > :last-child { margin-block-end: 0; }
.mce-content-body[data-mce-placeholder]:not(.mce-visualblocks)::before {
  inset-inline-start: var(--ab-gap-group);
  color: var(--ab-color-muted);
}
.mce-content-body :is(a, img, video, hr, table)[data-mce-selected] { outline-color: var(--ab-color-primary); }
.mce-content-body div.mce-resizehandle {
  border-color: var(--ab-color-base-100);
  background-color: var(--ab-color-primary);
}
::selection { background-color: color-mix(in oklab, var(--ab-color-primary) 28%, transparent); }
`;

export function tinymceContent(): string {
  const prose = readFileSync(join(ROOT, "packages", "css", "src", "prose.css"), "utf8");
  const body = /@layer abgin\.base \{([\s\S]*)\}\s*$/.exec(prose)?.[1];
  if (!body) throw new Error("prose.css is no longer one layer");
  const { code } = transform({
    filename: "tinymce-content.css",
    code: Buffer.from(body + PAGE),
    minify: true,
    targets: browserslistToTargets(browserslist(TARGET_QUERY)),
  });
  // The short form of `transparent` is a hex color, and Abgin writes none.
  const text = code.toString().replaceAll(/#0000\b/g, "transparent");
  return `// Written by tools/tinymce-content.ts from prose.css. Don't change it here.

/** The stylesheet of the page inside TinyMCE: the look of \`prose\`. */
export const TINYMCE_CONTENT =
  ${JSON.stringify(text)};
`;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url)
  writeFileSync(CONTENT_FILE, tinymceContent());
