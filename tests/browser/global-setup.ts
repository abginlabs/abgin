// Generates the stylesheets that the prefix and Tailwind tests load (BUILD_AND_DISTRIBUTION.md sections 5 and 7): the
// prefixed @abgin/css, and the output of the Tailwind CSS plugin for every Abgin class, as Tailwind writes it in
// development (nested) and as its production build writes it (flattened and minified by Lightning CSS). It also builds
// Fern, the sample app of the examples, and the component playground against the built packages.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, firefox, type FullConfig } from "@playwright/test";
import { transform } from "lightningcss";
import { prefixCss } from "../../packages/css/scripts/prefix.ts";
import { build } from "../../packages/tailwind/tests/compile.ts";
import { buildCatalogPage } from "./catalog-build.ts";

/** The browsers Tailwind CSS 4.3 optimizes its output for (`@tailwindcss/node`): Safari 16.4, Chrome 111, Firefox 128. */
const TAILWIND_TARGETS = { safari: (16 << 16) | (4 << 8), chrome: 111 << 16, firefox: 128 << 16 };

/** Checks that the browser of project `name` draws WebGL 2 on a hosted runner, which installs no other browser. */
async function verifyHostedWebGL(config: FullConfig, name: string) {
  // The config holds every project, also with --project. WebKit's tests draw no WebGL.
  for (const project of config.projects.filter((p) => p.name === name && p.name !== "webkit")) {
    const { channel, headless, launchOptions } = project.use;
    const type = project.name === "firefox" ? firefox : chromium;
    const browser = await type.launch({
      ...launchOptions,
      ...(channel === undefined ? {} : { channel }),
      ...(headless === undefined ? {} : { headless }),
    });
    try {
      const page = await browser.newPage();
      const renderer = await page.evaluate(() => {
        const gl = document.createElement("canvas").getContext("webgl2");
        if (!gl) return null;
        const debug = gl.getExtension("WEBGL_debug_renderer_info");
        return String(gl.getParameter(debug?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER));
      });
      if (!renderer) throw new Error(`${project.name} cannot create WebGL 2 on the hosted runner.`);
      console.log(`${project.name} ${browser.version()} WebGL 2 renderer: ${renderer}`);
    } finally {
      await browser.close();
    }
  }
}

export default async function globalSetup(config: FullConfig): Promise<void> {
  const hosted = process.env["ABGIN_VERIFY_HOSTED_WEBGL"];
  if (hosted) await verifyHostedWebGL(config, hosted);
  const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
  // Standard and Glass in one file, as a page that loads both has them, and the same prefixed.
  const source = [
    readFileSync(join(root, "packages", "css", "dist", "standard.css"), "utf8"),
    readFileSync(join(root, "packages", "styles", "dist", "glass.css"), "utf8"),
  ].join("\n");
  const out = join(root, "tests", "browser", ".generated");
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, "abgin.css"), source);
  writeFileSync(join(out, "abgin.ab.css"), prefixCss(source, "ab-"));
  for (const name of [
    "sample-app",
    "playground",
    "playground-stage",
    "dashboard",
    "landing",
    "data-entry",
    "navigation",
    "overlays",
    "screens",
  ])
    await buildCatalogPage(root, out, name);

  const classes = JSON.parse(readFileSync(join(root, "packages", "css", "dist", "classes.json"), "utf8")) as {
    components: Record<string, { classes: string[] }>;
    utilities: string[];
  };
  const names = [...Object.values(classes.components).flatMap((c) => c.classes), ...classes.utilities];
  // The styles of @abgin/styles as Lightning CSS prints them, as the plugin reads them (values written alike: `.5`, not
  // `0.5`), and prefixed as @abgin/css is, for the Tailwind tests; and each with @abgin/css in one file as a production
  // build of a project writes it for Tailwind's browsers (light-dark() in custom properties lowered, with color-scheme).
  const styles = Object.keys(
    (
      JSON.parse(readFileSync(join(root, "packages", "styles", "dist", "styles.json"), "utf8")) as {
        designs: Record<string, unknown>;
      }
    ).designs,
  ).filter((name) => name !== "glass");
  for (const style of styles) {
    const css = readFileSync(join(root, "packages", "styles", "dist", `${style}.css`), "utf8");
    const prefixedCss = prefixCss(css, "ab-", `${style}.css`);
    writeFileSync(join(out, `${style}.css`), transform({ filename: `${style}.css`, code: Buffer.from(css) }).code);
    writeFileSync(join(out, `${style}.ab.css`), prefixedCss);
    for (const [name, text] of [
      [style, `${source}\n${css}`],
      [`${style}.ab`, `${prefixCss(source, "ab-")}\n${prefixedCss}`],
    ] as const) {
      const { code } = transform({
        filename: `${name}.css`,
        code: Buffer.from(text),
        minify: true,
        targets: TAILWIND_TARGETS,
      });
      writeFileSync(join(out, `${name}.min.css`), code);
    }
  }
  for (const [file, prefix, languages] of [
    ["tailwind", "", "glass"],
    ["tailwind-ab", "ab-", "glass"],
    ["tailwind-styles", "", ["glass", ...styles].join(", ")],
    ["tailwind-styles-ab", "ab-", ["glass", ...styles].join(", ")],
  ] as const) {
    const css = await build(
      `@layer theme, base, components, utilities;
       @import "tailwindcss/theme.css" layer(theme);
       @import "tailwindcss/utilities.css" layer(utilities);
       @plugin "@abgin/tailwind" { languages: ${languages}; prefix: "${prefix}"; }`,
      // Beside the classes, the words a page with a style or a theme has: the names of the two attributes.
      [...names.map((n) => `${prefix}${n}`), ...["style", "theme"].map((name) => `data-${prefix}${name}`)],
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
