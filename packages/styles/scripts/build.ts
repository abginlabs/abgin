// Build of @abgin/styles. Each folder of src/ that holds a manifest of its own name (src/clay/clay.json) is a style.
// The manifest has the format of a design pack (D-113): the style's stylesheet and its patches by component. Every
// style shares one motion engine, @abgin/styles/engine, which reads the values of the style from its CSS. This script checks each style against @abgin/css and writes, for each one:
//
//   dist/<style>/base.css         what every region of the style needs: the shared reset and the style's stylesheet
//   dist/<style>/<component>.css  one patch, for builds that pick components
//   dist/<style>.css              the whole style in one file: the base and every patch
//   dist/<style>/fixed/…          the same files for an app that never switches (LOOK_CONTRACT.md section 6): the style
//                                 baked in on :root, with no gate and nothing to take back for a region inside
//
// A style made in a color theme of @abgin/css names it in its manifest; the build puts the theme's colors in the
// style's :--theme rule, so its region takes them while its theme is a built-in one or that one.
// and dist/styles.json, every style as a pack manifest whose files are full import paths, for `selectCss` and tools.
// Glass is generated from the tokens of @abgin/css instead (scripts/glass.ts): src/glass holds its patches only.
// It also copies the optional fonts. TypeScript (the engine) is built by `tsc -b` after this.
// Usage: node scripts/build.ts

import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { transform } from "lightningcss";
import { onlyOklch } from "../../css/scripts/build.ts";
import { pairedValues, readFamilies } from "../../css/scripts/themes.ts";
import { buildGlass } from "./glass.ts";
import { gate, resetOf } from "./nesting.ts";
import { checkLayers, checkPseudo, checkSpecial, readParts, unusedCases, type Special } from "./special.ts";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SRC = join(ROOT, "src");
// For the tests of a sample component and a sample style (tests/samples), and only for them: ABGIN_CSS_DIST is a build
// of @abgin/css to read, ABGIN_STYLES_DIST where to write, and ABGIN_EXTRA_STYLES a folder of more styles. Unset, the
// build reads and writes the folders of the packages.
const CSS_DIST = process.env["ABGIN_CSS_DIST"] ?? join(ROOT, "..", "css", "dist");
const DIST = process.env["ABGIN_STYLES_DIST"] ?? join(ROOT, "dist");
const EXTRA = process.env["ABGIN_EXTRA_STYLES"];
const PACKAGE = "@abgin/styles";
/** The built tokens of @abgin/css: what a region of another design inside a style goes back to. */
const TOKENS = join(CSS_DIST, "tokens.css");
/** The built roles of @abgin/css: which components are controls, overlays, bars (components.json, `surfaces`). */
const ROLES = join(CSS_DIST, "roles.json");

interface StyleManifest {
  readonly version: 1;
  readonly name: string;
  readonly label: string;
  readonly css: string;
  /** The color theme of @abgin/css the style is made in, by the name of its light theme. */
  readonly theme?: string;
  readonly patches?: Readonly<Record<string, string>>;
  /** The real properties the style sets on components, by file (`base` or a component), each with why (special.ts). */
  readonly special?: Readonly<Record<string, Special>>;
}

interface DesignPack {
  readonly version: 1;
  readonly name: string;
  readonly label: string;
  readonly css: string;
  readonly patches: Record<string, string>;
  readonly engine?: string;
  readonly fixed?: { readonly css: string; readonly patches: Record<string, string> };
}

/** A style baked in for an app that never switches: its region is the page itself. `:root` weighs what
    `[data-style="…"]` weighs, so every rule wins and loses as it does in the switchable build. */
const fixedOf = (css: string, style: string): string =>
  // The page itself is in no other part, so what themeOf() says about an outer theme is never true there.
  css
    .replaceAll(`[data-style="${style}"]`, ":root")
    .replace(
      /(\n {2}:root:where\(:not\()(.*), \[data-theme-over\] \*, \[data-theme-over\], .*\)\),/,
      "$1$2, [data-theme-over])),",
    );

const problems: string[] = [];
const read = (file: string): string => readFileSync(file, "utf8");

/** Fails on CSS the browser would drop: a syntax error anywhere loses a rule without a word. And on a color that is
    not oklch() (AGENTS.md). */
function check(name: string, css: string): void {
  try {
    transform({ filename: name, code: Buffer.from(css), errorRecovery: false });
    onlyOklch(css, name);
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

/** The components of @abgin/css, by name. */
const components = new Set(
  (JSON.parse(read(join(CSS_DIST, "components.json"))) as { components: { name: string }[] }).components.map(
    (c) => c.name,
  ),
);
const clean = read(join(SRC, "shared", "clean.css"));
// A fixed style has no region of another style inside it to clean: it keeps only the page's one light.
const light = /@property --ab-light-angle \{[^}]*\}/.exec(clean)?.[0];
if (!light) throw new Error("shared/clean.css: @property --ab-light-angle is missing");
const fixedClean = `@layer abgin.design {\n  ${light}\n}`;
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
/** The color themes of @abgin/css, by the name of their light theme (one theme file each, in its themes/). */
const families = new Map(readFamilies(join(ROOT, "..", "css", "themes")).map((f) => [f.name, f]));

/** A style's own colors: the theme its manifest names, which the build puts in the `:--theme` rule of its stylesheet,
    beside the style's own values there. The rule holds where the region's theme is a built-in one or the style's own,
    so nothing looks different; another theme reaches the style. */
function themeOf(style: string, css: string, name: string | undefined): string {
  const at = css.indexOf(":--theme {");
  if (!name) {
    if (at >= 0) problems.push(`${style}: its stylesheet has a :--theme rule and its manifest names no theme`);
    return css;
  }
  const family = families.get(name);
  if (!family) {
    problems.push(`${style}: its theme "${name}" is not a theme of @abgin/css`);
    return css;
  }
  if (at < 0) {
    problems.push(`${style}: its manifest names a theme and its stylesheet has no :--theme rule to put it in`);
    return css;
  }
  const own = [family.name, family.light.name, family.dark.name, "light", "dark", "auto"]
    .map((t) => `[data-theme="${t}"]`)
    .join(", ");
  // Another theme: one by any other name, or one laid over the whole page (data-theme-over, the template of a taste).
  const other = `[data-theme]:not(${own})`;
  const over = "[data-theme-over]";
  const paired =
    `[data-style="${style}"]:where(:not(${other}, ${over} *, ${over}, ${other} *:not([data-theme]))),\n  ` +
    `[data-style="${style}"] [data-theme]:where(:not(${over} *, ${other}))`;
  const close = css.indexOf("\n  }", at);
  const values = pairedValues(family)
    .map(([property, value]) => `\n    ${property}: ${value};`)
    .join("");
  return css.slice(0, at) + paired + css.slice(at + ":--theme".length, close) + values + css.slice(close);
}

if (!existsSync(TOKENS)) throw new Error("@abgin/styles: build @abgin/css first (its dist/tokens.css is missing)");
const tokens = read(TOKENS);
/** Each style by the folder that holds it. */
const folders = new Map(
  [SRC, ...(EXTRA ? [EXTRA] : [])].flatMap((root) =>
    readdirSync(root)
      .filter((dir) => existsSync(join(root, dir, `${dir}.json`)))
      .map((dir): [string, string] => [dir, join(root, dir)]),
  ),
);
const styles = [...folders.keys()];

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
/** Every class of the components, and which pseudo-elements each part leaves free (components.json). */
const parts = readParts(CSS_DIST);
for (const style of styles) {
  const dir = folders.get(style)!;
  const manifest = JSON.parse(read(join(dir, `${style}.json`))) as StyleManifest;
  if (manifest.name !== style) problems.push(`${style}: its manifest is named "${manifest.name}"`);
  const special = manifest.special ?? {};
  problems.push(...checkSpecial(`${style}/${manifest.css}`, "base", read(join(dir, manifest.css)), special));
  problems.push(...unusedCases(style, special, new Set(["base", ...Object.keys(manifest.patches ?? {})])));
  const source = roles(`${style}/${manifest.css}`, themeOf(style, read(join(dir, manifest.css)), manifest.theme));
  inLayer(`${style}/${manifest.css}`, source);
  const layers = new Map<string, Set<"before" | "after">>();
  problems.push(...checkPseudo(`${style}/${manifest.css}`, "base", source, parts, special, layers));
  // Every rule that reaches into the region stays out of a region of another design inside it (nesting.ts).
  const gated = gate(source, style);
  const passed = new Set(gated.inherited);
  problems.push(...gated.problems.map((p) => `${style}/${manifest.css}: ${p}`));

  mkdirSync(join(DIST, style, "fixed"), { recursive: true });
  const patches: Record<string, string> = {};
  const fixedPatches: Record<string, string> = {};
  const patchCss: string[] = [];
  for (const [component, file] of Object.entries(manifest.patches ?? {})) {
    if (!components.has(component)) problems.push(`${style}: "${component}" is not a component of @abgin/css`);
    const path = join(dir, file);
    if (!existsSync(path)) {
      problems.push(`${style}: ${file} is missing`);
      continue;
    }
    problems.push(...checkSpecial(`${style}/${file}`, component, read(path), special));
    const patch = roles(`${style}/${file}`, read(path));
    inLayer(`${style}/${file}`, patch);
    problems.push(...checkPseudo(`${style}/${file}`, component, patch, parts, special, layers));
    const { css, inherited, problems: found } = gate(patch, style);
    problems.push(...found.map((p) => `${style}/${file}: ${p}`));
    for (const name of inherited) passed.add(name);
    check(`${style}/${file}`, css);
    writeFileSync(join(DIST, style, `${component}.css`), css);
    patches[component] = `${PACKAGE}/${style}/${component}.css`;
    const fixed = fixedOf(patch, style);
    check(`${style}/fixed/${component}.css`, fixed);
    writeFileSync(join(DIST, style, "fixed", `${component}.css`), fixed);
    fixedPatches[component] = `${PACKAGE}/${style}/fixed/${component}.css`;
    patchCss.push(css);
  }
  problems.push(...checkLayers(style, layers));
  // A region of another design inside the style takes the values of Standard again, for what the style passes down.
  const reset = resetOf(style, passed, tokens);
  problems.push(...reset.problems);
  const baseCss = `${clean.trim()}\n\n${gated.css.trim()}\n${reset.css ? `\n${reset.css}` : ""}`;
  check(`${style}/base.css`, baseCss);
  writeFileSync(join(DIST, style, "base.css"), baseCss);
  const fixedBase = `${fixedClean}\n\n${fixedOf(source, style).trim()}\n`;
  check(`${style}/fixed/base.css`, fixedBase);
  writeFileSync(join(DIST, style, "fixed", "base.css"), fixedBase);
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
    engine: `${PACKAGE}/engine`,
    fixed: { css: `${PACKAGE}/${style}/fixed/base.css`, patches: fixedPatches },
  };
}

// Glass: its base comes from the token model, and its rules are gated by its own weight instead of a scope.
if (existsSync(join(SRC, "glass", "patches"))) {
  const glass = buildGlass(join(SRC, "glass"), join(ROOT, "..", "css", "src", "shared"), parts);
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
