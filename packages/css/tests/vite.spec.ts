// The plugin for Vite (`src/vite.ts`): what counts as a use in a file, and the sheet and the behaviors of a small project.

import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import abgin, { classText, type AbginViteOptions } from "../src/vite.ts";

const root = mkdtempSync(join(tmpdir(), "abgin-vite-"));
afterAll(() => {
  rmSync(root, { recursive: true, force: true });
});
mkdirSync(join(root, "views"));
writeFileSync(
  join(root, "views", "page.blade.php"),
  `<table><tr><td>A list, a card and a menu</td></tr></table>
<button class="btn btn-primary">Save</button><div class="tabs" data-style="clay"></div>`,
);
writeFileSync(join(root, "main.js"), `import list from "./list.js";\nlist.modal();`);
writeFileSync(
  join(root, "brand.theme.json"),
  JSON.stringify({ name: "brand", light: { primary: "oklch(0.55 0.2 20)" } }),
);

const build = async (options: AbginViteOptions) => {
  const plugin = abgin(options);
  plugin.configResolved({ root, build: { outDir: "dist" } });
  await plugin.buildStart.call({ addWatchFile: () => undefined });
  return {
    css: readFileSync(plugin.resolveId("virtual:abgin.css") ?? "", "utf8"),
    behaviors: plugin.load(plugin.resolveId("virtual:abgin/behaviors") ?? "") ?? "",
  };
};

describe("@abgin/css/vite", () => {
  it("reads classes, and no tag names, imports, calls or plain text", () => {
    expect(classText(`<table class="card">a menu</table>`)).toContain("card");
    for (const text of [`<table>a menu</table>`, `import list from "./table.js"`, `list.menu()`, `<p>It's a menu</p>`])
      expect(classText(text)).not.toMatch(/\b(?:table|list|menu)\b/);
    // What a script or a template puts together stays.
    for (const text of ["`btn btn-${color}`", `{{ on ? 'btn' : 'card' }}`, `cn("btn", { card: true })`])
      expect(classText(text)).toMatch(/\bbtn\b/);
  });

  it("gives the components, the style, the theme and the behaviors of a project, and no others", async () => {
    const { css, behaviors } = await build({ theme: "brand.theme.json", include: ["badge"], add: ["prose"] });
    for (const file of ["button", "tabs", "badge"]) expect(css).toContain(`@abgin/css/components/${file}.css`);
    for (const file of ["table", "list", "card", "menu", "modal"]) expect(css).not.toContain(`components/${file}.css`);
    expect(css).toContain("clay");
    expect(css).toContain("@abgin/css/prose.css");
    expect(css.trimEnd().endsWith(`@import "./brand.css";`)).toBe(true);
    expect(behaviors).toContain(`["tabs",`);
    expect(behaviors).not.toContain(`["modal",`);
  });

  it("keeps light-dark() in the build, unless the project has a target", () => {
    expect(abgin().config({})).toHaveProperty("build.cssTarget");
    expect(abgin().config({ build: { cssTarget: "es2020" } })).toBeUndefined();
  });
});
