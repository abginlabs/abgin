// The boundary checker must fail on every prohibited pattern of ARCHITECTURE.md section 5. Each case builds a
// small workspace in a temporary directory.

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { checkBoundaries } from "../../tools/check-boundaries.ts";

let dirs: string[] = [];
afterEach(() => {
  for (const d of dirs) rmSync(d, { recursive: true, force: true });
  dirs = [];
});

interface Pkg {
  name: string;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  exports?: Record<string, unknown>;
  imports?: Record<string, string>;
  sideEffects?: boolean;
  src?: string;
}

function workspace(...pkgs: Pkg[]): string {
  const root = mkdtempSync(join(tmpdir(), "abgin-boundaries-"));
  dirs.push(root);
  for (const p of pkgs) {
    const dir = join(root, "packages", p.name.replace(/^@abgin\//, ""));
    mkdirSync(join(dir, "src"), { recursive: true });
    const { src, ...manifest } = p;
    writeFileSync(
      join(dir, "package.json"),
      JSON.stringify({
        sideEffects: false,
        exports: { ".": "./dist/index.js", "./lifecycle": "./dist/lifecycle.js" },
        ...manifest,
      }),
    );
    writeFileSync(join(dir, "src", "index.ts"), src ?? "export {};\n");
  }
  return root;
}

const core: Pkg = { name: "@abgin/core" };

describe("tools/check-boundaries.ts", () => {
  it("accepts the approved graph", () => {
    const root = workspace(core, {
      name: "@abgin/ui",
      dependencies: { "@abgin/core": "workspace:*" },
      src: 'import { createScope } from "@abgin/core/lifecycle";\n',
    });
    expect(checkBoundaries(root).violations).toEqual([]);
  });

  it("rejects ui importing glass, statically or dynamically", () => {
    const glass: Pkg = { name: "@abgin/glass", dependencies: { "@abgin/core": "workspace:*" } };
    const ui: Pkg = {
      name: "@abgin/ui",
      dependencies: { "@abgin/core": "workspace:*", "@abgin/glass": "workspace:*" },
      src: 'export const load = () => import("@abgin/glass");\n',
    };
    const v = checkBoundaries(workspace(core, glass, ui)).violations.join("\n");
    expect(v).toMatch(/@abgin\/ui: must not depend on @abgin\/glass/);
    expect(v).toMatch(/@abgin\/ui must not import @abgin\/glass/);
  });

  it("rejects core importing another Abgin package, and undeclared imports", () => {
    const v = checkBoundaries(workspace({ name: "@abgin/core", src: 'import "@abgin/css";\n' })).violations.join("\n");
    expect(v).toMatch(/must not import @abgin\/css/);
    expect(v).toMatch(/does not declare/);
  });

  it("rejects internal paths, Node.js built-ins, frameworks, and unknown packages", () => {
    const ui: Pkg = {
      name: "@abgin/ui",
      dependencies: { "@abgin/core": "workspace:*", react: "19.0.0" },
      src: 'import "@abgin/core/src/config.ts";\nimport { readFileSync } from "node:fs";\n',
    };
    const v = checkBoundaries(workspace(core, ui, { name: "@abgin/extra" })).violations.join("\n");
    expect(v).toMatch(/not a public entry point/);
    expect(v).toMatch(/node:fs/);
    expect(v).toMatch(/framework react/);
    expect(v).toMatch(/@abgin\/extra: not an approved package/);
  });

  it("rejects exports outside dist and a missing sideEffects declaration", () => {
    const root = workspace({ name: "@abgin/core", exports: { "./internal": "./src/internal.ts" } });
    const v = checkBoundaries(root).violations.join("\n");
    expect(v).toMatch(/outside dist/);
    const root2 = mkdtempSync(join(tmpdir(), "abgin-boundaries-"));
    dirs.push(root2);
    mkdirSync(join(root2, "packages", "core"), { recursive: true });
    writeFileSync(
      join(root2, "packages", "core", "package.json"),
      JSON.stringify({ name: "@abgin/core", exports: {} }),
    );
    expect(checkBoundaries(root2).violations.join("\n")).toMatch(/sideEffects is not declared/);
  });

  it("lets the bundle import what it bundles, as build inputs only", () => {
    const src = 'import { createScope } from "@abgin/core/lifecycle";\n';
    const build = { "@abgin/core": "workspace:*" };
    expect(checkBoundaries(workspace(core, { name: "@abgin/abgin", devDependencies: build, src })).violations).toEqual(
      [],
    );
    const dependent = workspace(core, { name: "@abgin/abgin", dependencies: build, devDependencies: build, src });
    expect(checkBoundaries(dependent).violations.join("\n")).toMatch(/must not depend on @abgin\/core at run time/);
    // Only the bundle may import a package it declares for the build alone.
    const ui = workspace(core, { name: "@abgin/ui", devDependencies: build, src });
    expect(checkBoundaries(ui).violations.join("\n")).toMatch(/does not declare as a dependency/);
  });

  it("accepts a subpath import only when the package's imports field declares it", () => {
    const src = 'import data from "#data";\n';
    const declared = workspace(core, { name: "@abgin/core", imports: { "#data": "./dist/data.js" }, src });
    expect(checkBoundaries(declared).violations).toEqual([]);
    const missing = workspace(core, { name: "@abgin/core", src });
    expect(checkBoundaries(missing).violations.join("\n")).toMatch(/"imports" field of @abgin\/core does not declare/);
  });

  it("rejects a behavior that reads the style, and lets it read the class prefix", () => {
    const ui = (src: string): Pkg => ({ name: "@abgin/ui", dependencies: { "@abgin/core": "workspace:*" }, src });
    const core: Pkg = { name: "@abgin/core", exports: { ".": "./dist/index.js", "./config": "./dist/config.js" } };
    const reads = [
      'export const s = (el: Element) => el.closest("[data-style]");\n',
      "export const s = (el: HTMLElement) => el.dataset.material;\n",
      "export const s = (el: Element, p: string) => el.getAttribute(`data-${p}design`);\n",
      'export const jelly = (name: string) => name === "jelly";\n',
      'import { resolve } from "@abgin/core/config";\nexport const s = resolve;\n',
    ];
    for (const src of reads)
      expect(checkBoundaries(workspace(core, ui(src))).violations.join("\n"), src).toMatch(/a behavior (reads|takes)/);
    const fine =
      'import { readPrefix } from "@abgin/core/config";\n// in glass it turns into a lens\nexport const p = readPrefix;\n';
    expect(checkBoundaries(workspace(core, ui(fine))).violations).toEqual([]);
  });
});
