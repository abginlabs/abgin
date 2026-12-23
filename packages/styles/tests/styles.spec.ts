// The rules every style of @abgin/styles keeps, checked on the built package (STYLES.md). A style may restyle
// components, unlike a pack, so these take the place of the pack's "selects no component": everything it adds stays in
// the design layer and inside its own region, its manifest matches its files, and the whole style stays small. What
// the browser has to show (contrast, reduced transparency, focus, a clean region inside) is in
// tests/browser/styles.e2e.ts.

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { brotliCompressSync, constants } from "node:zlib";
import { Features, transform } from "lightningcss";
import { describe, expect, it } from "vitest";
import { createTheme, themeCss, type TokenData } from "../../css/src/theme.ts";

const ROOT = join(import.meta.dirname, "..");
const DIST = join(ROOT, "dist");
const SRC = join(ROOT, "src");
/** About 17 KB compressed for a whole style, its base and every patch: as much as Standard itself. */
const LIMIT = 17_000;

interface Pack {
  readonly name: string;
  readonly label: string;
  readonly css: string;
  readonly patches: Readonly<Record<string, string>>;
  readonly engine?: string;
  readonly fixed?: { readonly css: string; readonly patches: Readonly<Record<string, string>> };
}
const designs = (JSON.parse(readFileSync(join(DIST, "styles.json"), "utf8")) as { designs: Record<string, Pack> })
  .designs;
/** The file of the package an import path of it names. */
const file = (path: string): string => join(DIST, path.replace(/^@abgin\/styles\//, ""));

/** The selectors of every style rule, with the at-rules they sit in; the blocks of @property and @font-face are skipped. */
function selectors(css: string): { selector: string; within: string[] }[] {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const found: { selector: string; within: string[] }[] = [];
  const stack: string[] = [];
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === ";") start = i + 1;
    else if (c === "}") {
      stack.pop();
      start = i + 1;
    } else if (c === "{") {
      const prelude = text.slice(start, i).trim();
      start = i + 1;
      if (/^@(property|font-face|keyframes)/.test(prelude)) {
        // Skip the whole block.
        let depth = 1;
        while (depth > 0 && ++i < text.length) depth += text[i] === "{" ? 1 : text[i] === "}" ? -1 : 0;
        start = i + 1;
      } else if (prelude.startsWith("@")) stack.push(prelude);
      else {
        found.push({ selector: prelude, within: [...stack] });
        stack.push(prelude);
      }
    }
  }
  return found;
}

/** The selectors of a list, split at its own commas only, not those inside :is() or :where(). */
function parts(list: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < list.length; i++) {
    const c = list[i];
    if (c === "(") depth++;
    else if (c === ")") depth--;
    else if (c === "," && depth === 0) {
      out.push(list.slice(start, i));
      start = i + 1;
    }
  }
  out.push(list.slice(start));
  return out.map((p) => p.trim());
}

/**
 * Glass is generated from the token model of @abgin/css (scripts/glass.ts): its rules are not scoped to a region but
 * weighted by its own switch, which outside Glass leaves every value to the style around it, and its base carries the
 * material tokens. Its own checks are in packages/css/tests, next to the model it comes from.
 */
const GENERATED = new Set(["glass"]);

describe("@abgin/styles", () => {
  it("lists every style it has", () => {
    const folders = readdirSync(SRC).filter(
      (dir) =>
        existsSync(join(SRC, dir, `${dir}.json`)) || (GENERATED.has(dir) && existsSync(join(SRC, dir, "patches"))),
    );
    expect(Object.keys(designs).sort()).toEqual(folders.sort());
  });

  it("builds Glass as a style: its base, every patch it has, the opt-in material, and its engine in @abgin/glass", () => {
    const glass = designs["glass"];
    expect(glass?.css).toBe("@abgin/styles/glass/base.css");
    expect(glass?.engine).toBe("@abgin/glass");
    const patches = readdirSync(join(SRC, "glass", "patches")).map((f) => f.replace(/\.css$/, ""));
    expect(Object.keys(glass?.patches ?? {}).sort()).toEqual(patches.sort());
    for (const [component, path] of Object.entries(glass?.patches ?? {})) {
      expect(path, component).toBe(`@abgin/styles/glass/${component}.css`);
      expect(existsSync(file(path)), path).toBe(true);
    }
    for (const path of ["glass.css", "glass/base.css", "glass/vivid.css"])
      expect(existsSync(join(DIST, path)), path).toBe(true);
    expect(existsSync(join(DIST, "glass", "engine.js"))).toBe(false);
  });
});

for (const [name, pack] of Object.entries(designs).filter(([name]) => !GENERATED.has(name))) {
  describe(`style ${name}`, () => {
    const whole = readFileSync(join(DIST, `${name}.css`), "utf8");

    it("has every file its manifest names, and the one engine every style shares, with no engine of its own", () => {
      expect(existsSync(file(pack.css)), pack.css).toBe(true);
      for (const [component, path] of Object.entries(pack.patches)) {
        expect(path, component).toBe(`@abgin/styles/${name}/${component}.css`);
        expect(existsSync(file(path)), path).toBe(true);
      }
      expect(pack.engine).toBe("@abgin/styles/engine");
      expect(existsSync(join(DIST, "engine.js"))).toBe(true);
      expect(existsSync(join(DIST, name, "engine.js"))).toBe(false);
    });

    it("keeps everything in the design layer and inside its own region", () => {
      const rules = selectors(whole);
      expect(rules.length).toBeGreaterThan(0);
      for (const { selector, within } of rules) {
        expect(within[0], `"${selector}" is in @layer abgin.design`).toBe("@layer abgin.design");
        for (const part of parts(selector))
          // The one shared rule a region of another style starts clean with.
          if (part !== ":where([data-style])")
            expect(part, `"${part}" stays inside [data-style="${name}"]`).toContain(`[data-style="${name}"]`);
      }
    });

    it("puts every rule inside its gate, so a nested region of another design is left alone", () => {
      // Each rule holds & and sits in the gate (scripts/nesting.ts); one outside it would stand for the page root and
      // never draw. Lightning CSS writes such a top-level & as :scope.
      for (const path of [pack.css, ...Object.values(pack.patches)]) {
        const { code } = transform({ filename: path, code: readFileSync(file(path)), include: Features.Nesting });
        expect(code.toString(), path).not.toContain(":scope");
      }
    });

    it("has a fixed build: the same rules on the page, with no region and no gate, and smaller", () => {
      const fixed = pack.fixed!;
      expect(fixed.css).toBe(`@abgin/styles/${name}/fixed/base.css`);
      expect(Object.keys(fixed.patches)).toEqual(Object.keys(pack.patches));
      const size = (paths: string[]): number =>
        brotliCompressSync(
          transform({
            filename: "all.css",
            code: Buffer.from(paths.map((p) => readFileSync(file(p), "utf8")).join("\n")),
            minify: true,
          }).code,
        ).length;
      for (const path of [fixed.css, ...Object.values(fixed.patches)]) {
        const css = readFileSync(file(path), "utf8");
        expect(css, path).not.toContain("data-style");
        const { code } = transform({ filename: path, code: Buffer.from(css), include: Features.Nesting });
        expect(code.toString(), path).not.toContain(":scope");
      }
      expect(size([fixed.css, ...Object.values(fixed.patches)])).toBeLessThan(
        size([pack.css, ...Object.values(pack.patches)]),
      );
    });

    it("reads back only what a theme of your own keeps a copy of", () => {
      const tokens = JSON.parse(readFileSync(join(ROOT, "..", "css", "dist", "tokens.json"), "utf8")) as TokenData;
      const theme = themeCss(createTheme({ roundness: 1.5 }, tokens), { name: "brand" });
      const read = new Set([...whole.matchAll(/var\((--ab-private-theme-[\w-]+)/g)].map((m) => m[1]!));
      expect(read.size).toBeGreaterThan(0);
      for (const token of read) expect(theme, token).toMatch(new RegExp(`${token}: (?!initial)`));
    });

    it(`is no more than ${LIMIT} bytes compressed, the whole style`, () => {
      const { code } = transform({ filename: `${name}.css`, code: Buffer.from(whole), minify: true });
      const size = brotliCompressSync(code, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } }).length;
      expect(size).toBeLessThanOrEqual(LIMIT);
    });
  });
}
