// `@abgin/abgin` is every package in one (D-145): each path of a package is there under the package's name, with the same
// names in it, and an import of one behavior costs a page what it costs from the small package. Requires a build.

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { rolldown } from "rolldown";
import { describe, expect, it } from "vitest";

const PACKAGES = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "packages");
const PARTS = ["core", "css", "glass", "icons", "move", "styles", "tailwind", "taste", "ui", "widgets"];
type Target = string | { node?: string; default: string };
const exportsOf = (part: string): Record<string, Target> =>
  (JSON.parse(readFileSync(join(PACKAGES, part, "package.json"), "utf8")) as { exports: Record<string, Target> })
    .exports;

/** The file a path of @abgin/abgin leads to, as Node.js and bundlers find it: the longest fitting key wins. */
function resolveInWhole(path: string): string {
  const whole = exportsOf("abgin");
  const keys = Object.keys(whole).filter((key) => {
    const [before = "", after = ""] = key.split("*");
    return key.includes("*")
      ? path.startsWith(before) && path.endsWith(after) && path.length >= key.length
      : key === path;
  });
  const [key] = keys.sort((a, b) => b.split("*")[0]!.length - a.split("*")[0]!.length || b.length - a.length);
  const target = key === undefined ? undefined : whole[key];
  if (key === undefined || target === undefined) throw new Error(`@abgin/abgin has no ${path}`);
  const [before = "", after = ""] = key.split("*");
  const file = typeof target === "string" ? target : target.default;
  return join(PACKAGES, "abgin", file.replace("*", path.slice(before.length, path.length - after.length)));
}

async function sizeOf(code: string): Promise<number> {
  const build = await rolldown({
    input: "entry",
    platform: "browser",
    plugins: [
      {
        name: "entry",
        resolveId: (id) => (id === "entry" ? id : undefined),
        load: (id) => (id === "entry" ? code : undefined),
      },
    ],
  });
  const { output } = await build.generate({ format: "esm", minify: true });
  await build.close();
  return output.reduce((sum, file) => sum + (file.type === "chunk" ? file.code.length : 0), 0);
}

describe("@abgin/abgin", () => {
  it("finds all it brings on the page of the browser tests, which has no bundler", () => {
    const page = readFileSync(join(PACKAGES, "..", "tests", "browser", "fixtures", "blank.html"), "utf8");
    const index = readFileSync(join(PACKAGES, "abgin", "src", "index.ts"), "utf8");
    for (const [, name = ""] of index.matchAll(/^export .* from "(@abgin\/[^"]+)";$/gm))
      expect(page, `The import map of blank.html misses ${name}`).toContain(`"${name}":`);
  });

  it("has every module of every package, with the same names in it", async () => {
    for (const part of PARTS)
      for (const [key, target] of Object.entries(exportsOf(part))) {
        if (key === "./package.json" || key.includes("*")) continue;
        const file = resolveInWhole(`./${part}${key.slice(1)}`);
        if (typeof target === "string") {
          expect(readFileSync(file, "utf8").length, file).toBeGreaterThan(0);
          continue;
        }
        const own = join(PACKAGES, part, target.node ?? target.default);
        const [whole, small] = (await Promise.all(
          [file, own].map((path) => import(/* @vite-ignore */ pathToFileURL(path).href)),
        )) as [object, object];
        expect(Object.keys(whole).sort(), `@abgin/abgin/${part}${key.slice(1)}`).toEqual(Object.keys(small).sort());
      }
  });

  it("brings only what is imported", async () => {
    const whole = join(PACKAGES, "abgin", "dist", "index.js").replaceAll("\\", "/");
    const small = join(PACKAGES, "ui", "dist", "tabs.js").replaceAll("\\", "/");
    expect(await sizeOf(`export { tabs } from "${whole}";`)).toBe(await sizeOf(`export { tabs } from "${small}";`));
    expect(await sizeOf(`import "${whole}";`)).toBe(0);
  });
});
