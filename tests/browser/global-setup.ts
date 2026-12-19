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

async function verifyHostedWebGL(config: FullConfig) {
  // WebKit runs only the component contract, which draws no WebGL.
  for (const project of config.projects.filter((p) => p.name !== "webkit")) {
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
  if (process.env["ABGIN_VERIFY_HOSTED_WEBGL"] === "1") await verifyHostedWebGL(config);
  const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
  const source = readFileSync(join(root, "packages", "css", "dist", "abgin.css"), "utf8");
  const out = join(root, "tests", "browser", ".generated");
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, "abgin.ab.css"), prefixCss(source, "ab-"));
  for (const name of [
    "sample-app",
    "playground",
    "playground-stage",
    "theme-builder",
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
  for (const [file, prefix] of [
    ["tailwind", ""],
    ["tailwind-ab", "ab-"],
  ] as const) {
    const css = await build(
      `@layer theme, base, components, utilities;
       @import "tailwindcss/theme.css" layer(theme);
       @import "tailwindcss/utilities.css" layer(utilities);
       @plugin "@abgin/tailwind" { languages: glass; prefix: "${prefix}"; }`,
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
