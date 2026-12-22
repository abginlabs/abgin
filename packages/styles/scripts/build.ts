// Build of @abgin/styles. Each folder of src/ that holds a manifest of its own name (src/clay/clay.json) is a style.
// The manifest has the format of a design pack (D-113): the style's stylesheet, its patches by component, and its
// engine. This script checks each style against @abgin/css and writes, for each one:
//
//   dist/<style>/base.css         what every region of the style needs: the shared reset and the style's stylesheet
//   dist/<style>/<component>.css  one patch, for builds that pick components
//   dist/<style>.css              the whole style in one file: the base and every patch
//   dist/themes/<style>.css       the style's own colors, where it has them (a :--theme rule in its stylesheet), as
//                                 a theme for any style: data-theme="<style>" and "<style>-dark"
//
// and dist/styles.json, every style as a pack manifest whose files are full import paths, for `selectCss` and tools.
// Glass is generated from the tokens of @abgin/css instead (scripts/glass.ts): src/glass holds its patches only.
// It also copies the optional fonts. TypeScript (the engines) is built by `tsc -b` after this.
// Usage: node scripts/build.ts

import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { transform } from "lightningcss";
import { keptName } from "../../css/src/kept.ts";
import { buildGlass } from "./glass.ts";
import { gate, resetOf } from "./nesting.ts";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SRC = join(ROOT, "src");
const DIST = join(ROOT, "dist");
const PACKAGE = "@abgin/styles";
/** The components of @abgin/css, by the name of their manifest. */
const COMPONENTS = join(ROOT, "..", "css", "src", "components");
/** The built tokens of @abgin/css: what a region of another design inside a style goes back to. */
const TOKENS = join(ROOT, "..", "css", "dist", "tokens.css");
/** The built themes of @abgin/css: a style's theme is one of them with the style's colors over it. */
const BUILT_THEMES = join(ROOT, "..", "css", "dist", "themes");
/** The built roles of @abgin/css: which components are controls, overlays, bars (components.json, `surfaces`). */
const ROLES = join(ROOT, "..", "css", "dist", "roles.json");

interface StyleManifest {
  readonly version: 1;
  readonly name: string;
  readonly label: string;
  readonly css: string;
  readonly patches?: Readonly<Record<string, string>>;
  readonly engine?: string;
}

interface DesignPack {
  readonly version: 1;
  readonly name: string;
  readonly label: string;
  readonly css: string;
  readonly patches: Record<string, string>;
  readonly engine?: string;
}

const problems: string[] = [];
const read = (file: string): string => readFileSync(file, "utf8");

/** Fails on CSS the browser would drop: a syntax error anywhere loses a rule without a word. */
function check(name: string, css: string): void {
  try {
    transform({ filename: name, code: Buffer.from(css), errorRecovery: false });
  } catch (error) {
    problems.push(`${name}: ${(error as Error).message}`);
  }
}

/** The whole text must sit in the design layer, so a style never wins over an app's own CSS by its layer. */
function inLayer(name: string, css: string): void {
  const bare = css.replace(/\/\*[\s\S]*?\*\//g, "").trim();
  if (bare && !bare.startsWith("@layer abgin.design {"))
    problems.push(`${name}: everything goes in @layer abgin.design`);
}

const components = new Set(
  readdirSync(COMPONENTS)
    .filter((f) => f.endsWith(".json"))
    .map((f) => f.slice(0, -".json".length)),
);
const clean = read(join(SRC, "shared", "clean.css"));
if (!existsSync(ROLES)) throw new Error("@abgin/styles: build @abgin/css first (its dist/roles.json is missing)");

/** A style writes its values for a role, `:--control`, and never names a component (docs/LOOK_CONTRACT.md, section
    3): this turns each role into the list of the components that have it, so a new component joins its role on its
    own. */
const roleLists = new Map<string, string[]>();
for (const { selector, role } of (JSON.parse(read(ROLES)) as { roles: { selector: string; role: string }[] }).roles)
  roleLists.set(role, [...(roleLists.get(role) ?? []), selector]);
function roles(name: string, css: string): string {
  return css.replace(/:--([a-z]+)\b/g, (_, role: string) => {
    const list = roleLists.get(role);
    if (list) return `:is(${list.join(", ")})`;
    problems.push(`${name}: :--${role} is not a role of @abgin/css`);
    return `:--${role}`;
  });
}
/** The top-level text of `text` with each light-dark(a, b) turned into the side of `scheme`. */
function sideOf(text: string, scheme: "light" | "dark"): string {
  let out = "";
  let at = 0;
  for (;;) {
    const start = text.indexOf("light-dark(", at);
    if (start < 0) return out + text.slice(at);
    let depth = 0;
    let comma = -1;
    let end = start + "light-dark".length;
    for (; end < text.length; end++) {
      const c = text[end];
      if (c === "(") depth++;
      else if (c === ")" && --depth === 0) break;
      else if (c === "," && depth === 1 && comma < 0) comma = end;
    }
    const pick = scheme === "light" ? text.slice(start + "light-dark(".length, comma) : text.slice(comma + 1, end);
    out += text.slice(at, start) + sideOf(pick.trim(), scheme);
    at = end + 1;
  }
}

/** The declarations of the first rule of a built theme file. */
function builtTheme(scheme: "light" | "dark"): [string, string][] {
  const css = read(join(BUILT_THEMES, `${scheme}.css`)).replace(/\/\*[\s\S]*?\*\//g, "");
  const open = css.indexOf("{", css.indexOf("{") + 1);
  return css
    .slice(open + 1, css.indexOf("}", open))
    .split(";")
    .map((d) => d.trim())
    .filter(Boolean)
    .map((d) => [d.slice(0, d.indexOf(":")).trim(), d.slice(d.indexOf(":") + 1).trim()]);
}

/** A style's own colors: the `:--theme` rule of its stylesheet. In the style it holds where the region's theme is a
    built-in one or the style's own, so nothing looks different; another theme reaches the style. Out of it comes a
    theme for any style: the built-in one of each scheme, complete, with the style's colors (its --ab- values) over it,
    and each of them again under its kept name (kept.ts), for a region of another design inside. */
function themeOf(style: string, css: string): { css: string; theme: string | null } {
  const at = css.indexOf(":--theme {");
  if (at < 0) return { css, theme: null };
  const body = css.slice(at + ":--theme {".length, css.indexOf("}", at));
  const own = ["light", "dark", "auto", style, `${style}-dark`].map((t) => `[data-theme="${t}"]`).join(", ");
  const paired =
    `[data-style="${style}"]:where([data-theme]:where(${own}), :not([data-theme]):not(:where([data-theme]:not(${own})) *)),\n  ` +
    `[data-style="${style}"] [data-theme]:where(${own})`;
  const colors = body
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .split(/;\s*\n/)
    .map((d) => d.trim())
    .filter((d) => d.startsWith("--ab-"))
    .map(
      (d) =>
        [
          d.slice(0, d.indexOf(":")).trim(),
          d
            .slice(d.indexOf(":") + 1)
            .trim()
            .replace(/;$/, ""),
        ] as const,
    );
  const block = (selector: string, scheme: "light" | "dark"): string => {
    const values = new Map(builtTheme(scheme));
    for (const [name, value] of colors) values.set(name, sideOf(value, scheme).replace(/\s+/g, " "));
    for (const [name, value] of colors) {
      const kept = keptName(name);
      if (kept) values.set(kept, sideOf(value, scheme).replace(/\s+/g, " "));
    }
    return `  ${selector} {\n${[...values].map(([k, v]) => `    ${k}: ${v};`).join("\n")}\n  }`;
  };
  const kept = colors.map(([name]) => keptName(name)).filter((k): k is string => k !== null);
  const theme = `/* The colors of ${style} as a theme for any style: data-theme="${style}", and "${style}-dark" for dark. A ${style}
   region takes them by itself; load this file for the theme anywhere else. */
@layer abgin.tokens {
  /* Another theme inside drops the second copies (kept.ts). */
  :where([data-theme]) {
${kept.map((k) => `    ${k}: initial;`).join("\n")}
  }
${block(`[data-theme="${style}"]`, "light")}
${block(`[data-theme="${style}-dark"]`, "dark")}
}
`;
  return { css: css.slice(0, at) + paired + css.slice(at + ":--theme".length), theme };
}

if (!existsSync(TOKENS)) throw new Error("@abgin/styles: build @abgin/css first (its dist/tokens.css is missing)");
const tokens = read(TOKENS);
const styles = readdirSync(SRC).filter((dir) => existsSync(join(SRC, dir, `${dir}.json`)));

// What this script wrote last time goes; what tsc wrote stays, so `tsc -b` can tell it is up to date.
function clear(dir: string): void {
  if (!existsSync(dir)) return;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) clear(path);
    else if (/\.(css|json|woff2|txt)$/.test(entry.name)) rmSync(path);
  }
}
clear(DIST);
mkdirSync(DIST, { recursive: true });

const designs: Record<string, DesignPack> = {};
for (const style of styles) {
  const dir = join(SRC, style);
  const manifest = JSON.parse(read(join(dir, `${style}.json`))) as StyleManifest;
  if (manifest.name !== style) problems.push(`${style}: its manifest is named "${manifest.name}"`);
  const themed = themeOf(style, read(join(dir, manifest.css)));
  const source = roles(`${style}/${manifest.css}`, themed.css);
  if (themed.theme) {
    mkdirSync(join(DIST, "themes"), { recursive: true });
    check(`themes/${style}.css`, themed.theme);
    writeFileSync(join(DIST, "themes", `${style}.css`), themed.theme);
  }
  inLayer(`${style}/${manifest.css}`, source);
  // Every rule that reaches into the region stays out of a region of another design inside it (nesting.ts).
  const gated = gate(source, style);
  const passed = new Set(gated.inherited);
  problems.push(...gated.problems.map((p) => `${style}/${manifest.css}: ${p}`));

  mkdirSync(join(DIST, style), { recursive: true });
  const patches: Record<string, string> = {};
  const patchCss: string[] = [];
  for (const [component, file] of Object.entries(manifest.patches ?? {})) {
    if (!components.has(component)) problems.push(`${style}: "${component}" is not a component of @abgin/css`);
    const path = join(dir, file);
    if (!existsSync(path)) {
      problems.push(`${style}: ${file} is missing`);
      continue;
    }
    const patch = roles(`${style}/${file}`, read(path));
    inLayer(`${style}/${file}`, patch);
    const { css, inherited, problems: found } = gate(patch, style);
    problems.push(...found.map((p) => `${style}/${file}: ${p}`));
    for (const name of inherited) passed.add(name);
    check(`${style}/${file}`, css);
    writeFileSync(join(DIST, style, `${component}.css`), css);
    patches[component] = `${PACKAGE}/${style}/${component}.css`;
    patchCss.push(css);
  }
  // A region of another design inside the style takes the values of Standard again, for what the style passes down.
  const reset = resetOf(style, passed, tokens);
  problems.push(...reset.problems);
  const baseCss = `${clean.trim()}\n\n${gated.css.trim()}\n${reset.css ? `\n${reset.css}` : ""}`;
  check(`${style}/base.css`, baseCss);
  writeFileSync(join(DIST, style, "base.css"), baseCss);
  const whole = [baseCss, ...patchCss];
  // A patch file nobody lists would never ship.
  const listed = new Set(Object.values(manifest.patches ?? {}).map((f) => f.replace(/^\.\//, "")));
  if (existsSync(join(dir, "patches")))
    for (const file of readdirSync(join(dir, "patches")))
      if (file.endsWith(".css") && !listed.has(`patches/${file}`))
        problems.push(`${style}: patches/${file} is not in the manifest`);

  writeFileSync(join(DIST, `${style}.css`), whole.join("\n"));
  designs[style] = {
    version: 1,
    name: style,
    label: manifest.label,
    css: `${PACKAGE}/${style}/base.css`,
    patches,
    ...(manifest.engine ? { engine: `${PACKAGE}/${style}/engine` } : {}),
  };
}

// Glass: its base comes from the token model, and its rules are gated by its own weight instead of a scope.
if (existsSync(join(SRC, "glass", "patches"))) {
  const glass = buildGlass(join(SRC, "glass"), join(ROOT, "..", "css", "src", "shared"));
  problems.push(...glass.problems);
  for (const [name, css] of glass.files) {
    mkdirSync(dirname(join(DIST, name)), { recursive: true });
    writeFileSync(join(DIST, name), css);
  }
  designs["glass"] = {
    version: 1,
    name: "glass",
    label: "Glass",
    css: `${PACKAGE}/glass/base.css`,
    patches: Object.fromEntries(glass.patched.map((c) => [c, `${PACKAGE}/glass/${c}.css`])),
    engine: "@abgin/glass",
  };
}

// The optional fonts, as they are.
const fonts = join(SRC, "fonts");
if (existsSync(fonts)) {
  mkdirSync(join(DIST, "fonts"), { recursive: true });
  for (const file of readdirSync(fonts)) copyFileSync(join(fonts, file), join(DIST, "fonts", file));
}

writeFileSync(join(DIST, "styles.json"), `${JSON.stringify({ version: 1, designs }, null, 2)}\n`);

if (problems.length) {
  console.error(problems.map((p) => `@abgin/styles: ${p}`).join("\n"));
  process.exit(1);
}
console.log(`@abgin/styles: ${styles.length + (designs["glass"] ? 1 : 0)} styles (${Object.keys(designs).join(", ")})`);
