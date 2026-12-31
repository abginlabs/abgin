// The examples of the Move docs (docs/move/*.md) run as they are written. Each ```html block that holds a move-area is
// put on a page with Abgin's CSS and both Move sheets, and every ```js block after it, up to the next such block, runs
// there as a module of its own, in order. Nothing may throw, and when there was a script, every area is mounted after it.
// They import @abgin/abgin, as people do; the test page's import map points at its built files.
// Imports of @abgin/icons and @hugeicons/core-free-icons, which the test page's import map doesn't have, are pointed
// at the files in the repository: one file for each icon, which exports it as its default.

import { readdirSync, readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { open, pageErrors } from "./helpers.ts";
import { WINDOW_SHEETS } from "./move.ts";

const DOCS = new URL("../../docs/move/", import.meta.url);
const ICONS = "/apps/playground/node_modules/@hugeicons/core-free-icons/dist/esm/";

interface Example {
  readonly html: string;
  readonly scripts: string[];
  readonly line: number;
}

function examplesOf(text: string): Example[] {
  const examples: Example[] = [];
  const block = /^```(\w+)\n([\s\S]*?)^```$/gm;
  for (let match = block.exec(text); match; match = block.exec(text)) {
    const [, lang, code = ""] = match;
    const line = text.slice(0, match.index).split("\n").length;
    if (lang === "html" && code.includes('class="move-area')) examples.push({ html: code, scripts: [], line });
    else if (lang === "js") examples.at(-1)?.scripts.push(code);
  }
  return examples;
}

/** Points the imports the page's import map lacks at the repository's files. */
function runnable(code: string): string {
  return code
    .replace(/from "@abgin\/icons"/g, 'from "/packages/icons/dist/index.js"')
    .replace(/import \{([^}]*)\} from "@hugeicons\/core-free-icons";/g, (_, names: string) =>
      names
        .split(",")
        .map((name) => name.trim())
        .filter(Boolean)
        .map((name) => `import ${name} from "${ICONS}${name}.js";`)
        .join("\n"),
    );
}

async function run(page: Page, code: string): Promise<void> {
  await page.evaluate(
    (source) =>
      new Promise<void>((done, fail) => {
        const w = window as unknown as { ranExample?: () => void; failedExample?: (error: unknown) => void };
        w.ranExample = done;
        w.failedExample = fail;
        const script = document.createElement("script");
        script.type = "module";
        script.textContent = `${source}\nwindow.ranExample();`;
        // A module that throws never reaches its last line; the page's error says why.
        window.addEventListener(
          "error",
          (event) => {
            fail(new Error(event.message));
          },
          { once: true },
        );
        document.body.append(script);
      }),
    runnable(code),
  );
}

for (const file of readdirSync(DOCS).filter((name) => name.endsWith(".md"))) {
  const examples = examplesOf(readFileSync(new URL(file, DOCS), "utf8"));
  for (const example of examples)
    test(`${file}, the example at line ${String(example.line)}`, async ({ page }) => {
      const errors = pageErrors(page);
      // The page as written, nothing mounted: the docs' own scripts mount what they use.
      await open(page, WINDOW_SHEETS, example.html);
      for (const script of example.scripts) await run(page, script);
      const unmounted = await page.evaluate(async () => {
        const { moveAreaOf } = await import("@abgin/move");
        return [...document.querySelectorAll<HTMLElement>(".move-area")]
          .filter((area) => !moveAreaOf(area))
          .map((area) => area.id);
      });
      // An example of markup alone shows the page before its script; one with a script mounts every area.
      if (example.scripts.length) expect(unmounted).toEqual([]);
      expect(errors).toEqual([]);
    });
}
