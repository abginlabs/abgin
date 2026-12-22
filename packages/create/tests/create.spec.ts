// @abgin/create: each starter becomes a complete app, made from the example page the browser tests check, and the
// command explains every mistake in words. Needs the package built (pnpm run build), which makes templates/.
// tools/consumers.ts goes further: it installs each new app from the packed packages and builds it.

import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import { createApp, packageNameOf, starters, styles, themeFor } from "../src/index.ts";

const PACKAGE = join(dirname(fileURLToPath(import.meta.url)), "..");
const EXAMPLES = join(PACKAGE, "..", "..", "examples", "documentation");
const CLI = join(PACKAGE, "dist", "cli.js");
const WORK = mkdtempSync(join(tmpdir(), "abgin-create-"));
afterAll(() => {
  rmSync(WORK, { recursive: true, force: true });
});

const read = (...path: string[]): string => readFileSync(join(...path), "utf8");
const PAGES: Readonly<Record<string, string>> = { app: "sample-app", dashboard: "dashboard", landing: "landing" };

describe("the starters", () => {
  it("are the phone app, the dashboard, and the landing page", () => {
    expect(starters().map((one) => one.name)).toEqual(["app", "dashboard", "landing"]);
    for (const one of starters()) {
      expect(one.title).not.toBe("");
      expect(one.description).toMatch(/\.$/);
    }
  });

  for (const starter of starters()) {
    describe(starter.name, () => {
      const dir = join(WORK, `new-${starter.name}`);
      const app = createApp({ directory: dir, template: starter.name });
      const page = PAGES[starter.name]!;

      it("writes a complete app", () => {
        expect(app.files).toEqual(
          expect.arrayContaining([
            ".gitignore",
            "README.md",
            "index.html",
            "package.json",
            "public/favicon.svg",
            "src/main.ts",
            "src/style.css",
            "src/theme.css",
            "tsconfig.json",
          ]),
        );
        for (const file of app.files) expect(existsSync(join(dir, file)), file).toBe(true);
        expect(existsSync(join(dir, "_gitignore"))).toBe(false);
      });

      it("keeps the example page's markup, with the script and stylesheets moved to src/", () => {
        const html = read(dir, "index.html");
        const example = read(EXAMPLES, `${page}.html`);
        expect(html).toContain('<script type="module" src="/src/main.ts"></script>');
        expect(html).toContain('<link rel="icon" href="/favicon.svg" type="image/svg+xml" />');
        expect(html).not.toMatch(/catalog|@abgin\//);
        expect(html.slice(html.indexOf("<body"))).toBe(example.slice(example.indexOf("<body")));
        // Every stylesheet the page links is imported by main.ts, in the same order, before the theme and the page's own.
        const linked = [...example.matchAll(/<link rel="stylesheet" href="(@abgin\/[^"]+)"/g)].map((m) => m[1]);
        const imported = [...read(dir, "src", "main.ts").matchAll(/^import "([^"]+)";$/gm)].map((m) => m[1]);
        expect(imported).toEqual([...linked, "./theme.css", "./style.css"]);
        expect(read(dir, "src", "style.css")).toBe(read(EXAMPLES, "src", "catalog", `${page}.css`));
      });

      it("depends on exactly the Abgin packages it imports, at this version, and on Vite", () => {
        const manifest = JSON.parse(read(dir, "package.json")) as {
          name: string;
          private: boolean;
          scripts: Record<string, string>;
          dependencies: Record<string, string>;
          devDependencies: Record<string, string>;
        };
        const version = (JSON.parse(read(PACKAGE, "package.json")) as { version: string }).version;
        expect(manifest.name).toBe(`new-${starter.name}`);
        expect(manifest.private).toBe(true);
        expect(manifest.scripts).toEqual({ dev: "vite", build: "tsc && vite build", preview: "vite preview" });
        const used = new Set(["@abgin/css"]);
        for (const file of app.files.filter((f) => f.endsWith(".ts")))
          for (const m of read(dir, file).matchAll(/(?:from|import) "(@abgin\/[\w-]+)/g)) used.add(m[1]!);
        expect(manifest.dependencies).toEqual(Object.fromEntries([...used].sort().map((name) => [name, version])));
        expect(Object.keys(manifest.devDependencies)).toEqual(["typescript", "vite"]);
      });

      it("names every source file in its README", () => {
        const readme = read(dir, "README.md");
        for (const file of app.files.filter((f) => f.startsWith("src/"))) expect(readme).toContain(`\`${file}\``);
        expect(readme).toContain(starter.title);
      });
    });
  }
});

describe("the styles", () => {
  const STYLES_PACKAGE = join(PACKAGE, "..", "styles");
  // The styles a starter loads on top: every style of @abgin/styles but Glass, which every starter has.
  const extra = Object.keys(
    (JSON.parse(read(STYLES_PACKAGE, "dist", "styles.json")) as { designs: Record<string, unknown> }).designs,
  ).filter((name) => name !== "glass");

  it("are Standard, Glass, and every style of @abgin/styles", () => {
    const names = styles().map((one) => one.name);
    expect(names.slice(0, 2)).toEqual(["standard", "glass"]);
    expect(names.slice(2).sort()).toEqual([...extra].sort());
    for (const one of styles()) expect(one.description).toMatch(/\.$/);
  });

  for (const starter of starters())
    for (const { name: style, title } of styles().slice(1)) {
      it(`starts the ${starter.name} in ${title}`, () => {
        const dir = join(WORK, `${starter.name}-${style}`);
        const app = createApp({ directory: dir, template: starter.name, style });
        expect(app.style).toMatchObject({ name: style, title });
        const html = read(dir, "index.html");
        expect(html).toContain(`data-style="${style}"`);
        // The look switch offers Standard and this style, with this style on.
        expect(
          [...html.matchAll(/type="radio" name="(?:design|look)" value="(\w+)"( checked)? \/>(\w+)</g)].map((m) =>
            m.slice(1),
          ),
        ).toEqual([
          ["standard", undefined, "Standard"],
          [style, " checked", title],
        ]);
        const main = read(dir, "src", "main.ts");
        const { dependencies } = JSON.parse(read(dir, "package.json")) as { dependencies: Record<string, string> };
        const sheet = `import "@abgin/styles/${style}.css";`;
        const engine = `import { start as startStyle } from "@abgin/styles/${style}/engine";`;
        const wired = extra.includes(style);
        // Glass's stylesheet is in every starter, with Standard's.
        expect(main.includes(sheet)).toBe(wired || style === "glass");
        // Only Clay and Jelly have motion that needs a script, and no starter turns the moving light on.
        const moves = ["clay", "jelly"].includes(style);
        expect(main.includes(engine)).toBe(moves);
        expect(main.includes("startStyle(document.documentElement);")).toBe(moves);
        expect(main).not.toMatch(/follow: "|light\.follow/);
        expect(main.includes("fonts/nunito.css")).toBe(["clay", "jelly"].includes(style));
        // Glass, in every starter's look switch, comes from @abgin/styles too.
        expect("@abgin/styles" in dependencies).toBe(true);
        // The style comes after Abgin's own stylesheets and before the theme and the page.
        if (wired) {
          expect(main.lastIndexOf('import "@abgin/css')).toBeLessThan(main.indexOf(sheet));
          expect(main.indexOf(sheet)).toBeLessThan(main.indexOf('import "./theme.css"'));
          expect(existsSync(join(STYLES_PACKAGE, "dist", `${style}.css`))).toBe(true);
          expect(existsSync(join(STYLES_PACKAGE, "dist", style, "engine.js"))).toBe(true);
        }
        // Nothing still speaks of Glass in another style.
        if (style !== "glass")
          for (const text of [html, main]) expect(text).not.toMatch(/turns the bars|value="glass"/);
      });
    }

  it("puts the brand color into a style that has colors of its own", () => {
    const theme = themeFor("#c2410c");
    for (const style of ["standard", "glass", "neumorphism"]) expect(themeFor("#c2410c", style)).toBe(theme);
    for (const style of ["clay", "jelly", "skeuo"]) {
      const css = themeFor("#c2410c", style);
      expect(css.startsWith(theme)).toBe(true);
      expect(css.slice(theme.length)).toContain(`[data-style="${style}"]`);
      expect(css.slice(theme.length)).toMatch(/--ab-color-primary: .*oklch\(/);
      expect(css.slice(theme.length)).toMatch(/--ab-color-primary-content: .*oklch\(/);
      // As deep as the style's own colors, so white letters read under its light and shadow.
      expect(css.slice(theme.length)).toMatch(/--ab-color-primary: (light-dark\()?oklch\(48% /);
      expect(css.slice(theme.length)).not.toContain("ink");
    }
  });

  it("keeps a bright brand color bright in a style, with more ink where it is text", () => {
    for (const style of ["clay", "jelly", "skeuo"]) {
      const css = themeFor("#fde047", style).slice(themeFor("#fde047").length);
      expect(css).toMatch(/--ab-color-primary: (light-dark\()?oklch\(90\.\d+% /);
      expect(css).toMatch(/-ink-(all|primary): calc\((62|70)%/);
    }
  });
});

describe("createApp", () => {
  it("writes a theme for a brand color, and the built-in look without one", () => {
    const plain = createApp({ directory: join(WORK, "plain"), template: "landing" });
    expect(read(plain.directory, "src", "theme.css")).toMatch(/^\/\* Your theme goes here\./);
    const branded = createApp({ directory: join(WORK, "branded"), template: "landing", color: "#c2410c" });
    const css = read(branded.directory, "src", "theme.css");
    expect(css).toBe(themeFor("#c2410c"));
    expect(css).toContain("@layer abgin.tokens");
    expect(css).toMatch(/--ab-color-primary: oklch\(/);
  });

  it("refuses a folder that is not empty, unless told to write into it", () => {
    const dir = join(WORK, "busy");
    mkdirSync(dir);
    writeFileSync(join(dir, "notes.txt"), "mine");
    expect(() => createApp({ directory: dir })).toThrow(/is not empty/);
    expect(existsSync(join(dir, "index.html"))).toBe(false);
    createApp({ directory: dir, overwrite: true });
    expect(read(dir, "notes.txt")).toBe("mine");
    expect(existsSync(join(dir, "index.html"))).toBe(true);
  });

  it("explains an unknown starter or color before it writes anything", () => {
    expect(() => createApp({ directory: join(WORK, "a"), template: "blog" })).toThrow(
      'There is no starter called "blog". Pick one of: app, dashboard, landing.',
    );
    expect(() => createApp({ directory: join(WORK, "a"), style: "brutal" })).toThrow(
      'There is no style called "brutal". Pick one of: standard, glass, neumorphism, clay, jelly, skeuo.',
    );
    expect(() => createApp({ directory: join(WORK, "b"), color: "banana" })).toThrow(/"banana" is not a color/);
    expect(existsSync(join(WORK, "a"))).toBe(false);
    expect(existsSync(join(WORK, "b"))).toBe(false);
  });

  it("makes a package name from any folder name", () => {
    expect(packageNameOf("My Shop")).toBe("my-shop");
    expect(packageNameOf("/tmp/Café Menu!")).toBe("caf-menu");
    expect(packageNameOf("_hidden")).toBe("hidden");
    expect(packageNameOf("!!!")).toBe("abgin-app");
    expect(createApp({ directory: join(WORK, "named"), name: "@me/site" }).name).toBe("@me/site");
  });
});

describe("the command", () => {
  const run = (args: string[], env: NodeJS.ProcessEnv = {}) =>
    spawnSync(process.execPath, [CLI, ...args], { cwd: WORK, encoding: "utf8", env: { ...process.env, ...env } });

  it("prints its help and version", () => {
    expect(execFileSync(process.execPath, [CLI, "--help"], { encoding: "utf8" })).toContain(
      "npm create @abgin@latest [folder] -- [options]",
    );
    const version = (JSON.parse(read(PACKAGE, "package.json")) as { version: string }).version;
    expect(execFileSync(process.execPath, [CLI, "--version"], { encoding: "utf8" }).trim()).toBe(version);
  });

  it("makes an app without asking when nobody is at the keyboard, and says what to type next", () => {
    const out = run(["from-cli", "--template", "dashboard"], { npm_config_user_agent: "pnpm/12.21.0 node/v24" });
    expect(out.status).toBe(0);
    expect(out.stdout).toContain("Made from-cli from the dashboard starter.");
    expect(out.stdout).toContain("  cd from-cli\n  pnpm install\n  pnpm dev\n");
    expect(existsSync(join(WORK, "from-cli", "index.html"))).toBe(true);
  });

  it("takes the look from --style, and says it", () => {
    const out = run(["in-clay", "-t", "landing", "--style", "clay", "--color", "#c2410c"]);
    expect(out.status).toBe(0);
    expect(out.stdout).toContain("Made in-clay from the landing page starter, in Clay.");
    expect(read(WORK, "in-clay", "src", "theme.css")).toBe(themeFor("#c2410c", "clay"));
    const wrong = run(["in-nothing", "--style", "nope"]);
    expect(wrong.status).toBe(1);
    expect(wrong.stderr).toContain('There is no style called "nope".');
  });

  it("says what went wrong in one line, and exits with an error", () => {
    const busy = run(["from-cli"]);
    expect(busy.status).toBe(1);
    expect(busy.stderr).toMatch(/is not empty\. Pick another name, or add --force to write into it anyway\.\n$/);
    const color = run(["colorful", "--color", "nope"]);
    expect(color.status).toBe(1);
    expect(color.stderr).toContain('"nope" is not a color Abgin can read.');
  });
});
