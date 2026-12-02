// Generates the stylesheets that the prefix and Tailwind tests load (BUILD_AND_DISTRIBUTION.md sections 5 and 7): the
// prefixed @abgin/css, and the output of the Tailwind CSS plugin for every Abgin class, as Tailwind writes it in
// development (nested) and as its production build writes it (flattened and minified by Lightning CSS).

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { transform } from "lightningcss";
import { prefixCss } from "../../packages/css/scripts/prefix.ts";
import { build } from "../../packages/tailwind/tests/compile.ts";

/** The browsers Tailwind CSS 4.3 optimizes its output for (`@tailwindcss/node`): Safari 16.4, Chrome 111, Firefox 128. */
const TAILWIND_TARGETS = { safari: (16 << 16) | (4 << 8), chrome: 111 << 16, firefox: 128 << 16 };

export default async function globalSetup(): Promise<void> {
  const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
  const source = readFileSync(join(root, "packages", "css", "dist", "abgin.css"), "utf8");
  const out = join(root, "tests", "browser", ".generated");
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, "abgin.ab.css"), prefixCss(source, "ab-"));

  const classes = JSON.parse(readFileSync(join(root, "packages", "css", "dist", "classes.json"), "utf8")) as {
    components: Record<string, { classes: string[] }>;
    utilities: string[];
  };
  const names = [...Object.values(classes.components).flatMap((c) => c.classes), ...classes.utilities];
  for (const [file, prefix] of [
    ["tailwind", ""],
    ["tailwind-ab", "ab-"],
  ] as const) {
    const css = await build(
      `@layer theme, base, components, utilities;
       @import "tailwindcss/theme.css" layer(theme);
       @import "tailwindcss/utilities.css" layer(utilities);
       @plugin "@abgin/tailwind" { glass: true; prefix: "${prefix}"; }`,
      names.map((n) => `${prefix}${n}`),
    );
    writeFileSync(join(out, `${file}.css`), css);
    const { code } = transform({
      filename: `${file}.css`,
      code: Buffer.from(css),
      minify: true,
      targets: TAILWIND_TARGETS,
    });
    writeFileSync(join(out, `${file}.min.css`), code);
  }
}
