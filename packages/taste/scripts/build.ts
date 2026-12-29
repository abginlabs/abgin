// Build of @abgin/taste: each folder in tastes/ becomes `@abgin/taste/<name>`. A folder holds pictures, a template (an
// ordinary theme file) and taste.json, which says which picture goes where; it has no code of its own.
//
// What is written to dist/ for a taste:
//   <name>.js          the one line: puts the taste on when it is imported, with its stylesheet and small pictures inside
//   <name>/<file>.js   a large picture, which the page loads only when it has a place for it
//   <name>.css         the same stylesheet with links to the pictures, for a page's own CSS
//   <name>/<file>.svg  the pictures
//   tastes.json        what every taste.json says, sets first, for a page that shows the tastes, such as the website's
// An effect, like snow, is taste.json alone and becomes one small <name>.js.
//
// What it checks: every file taste.json names is there and draws nothing but shapes, every color is oklch(), and a
// template never sets a size, a border, a font or a style, so the page keeps its layout.
// TypeScript is built by `tsc -b` after this. Usage: node scripts/build.ts

import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { TokenData } from "../../css/src/theme.ts";
import { themeFromFile, type ThemeFile } from "../../css/src/theme-file.ts";
import { inGamut } from "../../css/src/color.ts";
import { lower } from "../../css/scripts/build.ts";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const TASTES = join(ROOT, "tastes");
const DIST = join(ROOT, "dist");
const CSS = join(ROOT, "..", "css", "dist");

/** taste.json. */
export interface TasteFile {
  readonly name: string;
  readonly label: string;
  readonly kind: "set" | "effect";
  readonly description: string;
  readonly template?: string;
  readonly edge?: {
    /**
     * `plant` grows grass in four greens. `pour` lays snow, or anything thick, in the color on top and the one below.
     * `lace` sews lace on, in the color of its thread and of its ribbon. `wreath` binds leaves in three greens with
     * flowers. `cloth` lays the hem of a cloth over, in the color of the cloth and of its thread.
     */
    readonly make: "plant" | "pour" | "lace" | "wreath" | "cloth";
    readonly colors: readonly string[];
    /** For `pour`: it runs like juice, and does not lie like snow. */
    readonly wet?: true;
    /** The two colors of a hero's ground. What is poured can do without: its picture stands on the same. */
    readonly ground?: readonly string[];
    /** For `plant` and `wreath`. In a wreath each flower also has a `count` of petals. */
    readonly flowers?: readonly { readonly petals: string; readonly heart: string; readonly count?: number }[];
  };
  readonly sitter?: string;
  readonly garland?: string;
  readonly hat?: string;
  /** Where the hat goes: beside the first letter of the app's name, over its corner, or right on top of it. */
  readonly hatOn?: "corner" | "letter";
  readonly handle?: string;
  readonly lead?: string;
  readonly mark?: string;
  readonly turn?: string;
  readonly empty?: string;
  readonly scene?: string;
  readonly air?: {
    readonly make: "arils" | "bats" | "petals" | "hearts" | "snow" | "rain" | "seeds" | "slices" | "stars";
    readonly colors: readonly string[];
    /** On a dark page, for what would not show there in the first ones. */
    readonly dark?: readonly string[];
  };
}

/** The places that hold a picture. The first ones are small and travel with the stylesheet; the others are loaded. */
export const SMALL = ["sitter", "garland", "hat", "handle", "lead", "mark", "turn"] as const;
export const LARGE = ["empty", "scene"] as const;
const PICTURES = [...SMALL, ...LARGE] as const;

/** Everything of a taste folder, by file name. */
export interface Folder {
  readonly file: TasteFile;
  readonly template: ThemeFile | null;
  readonly pictures: Readonly<Record<string, string>>;
}

const OKLCH = /^oklch\(([\d.]+)% ([\d.]+) ([\d.]+)\)$/;

export function readFolder(name: string): Folder {
  const dir = join(TASTES, name);
  const file = JSON.parse(readFileSync(join(dir, "taste.json"), "utf8")) as TasteFile;
  return {
    file,
    template: file.template ? (JSON.parse(readFileSync(join(dir, file.template), "utf8")) as ThemeFile) : null,
    pictures: Object.fromEntries(
      readdirSync(dir)
        .filter((one) => one.endsWith(".svg"))
        .map((one) => [one, readFileSync(join(dir, one), "utf8").trim()]),
    ),
  };
}

/** What is wrong with a taste, one line each; empty when all is well. */
export function problemsOf(name: string, { file, template, pictures }: Folder): string[] {
  const problems: string[] = [];
  if (file.name !== name) problems.push(`its name is "${file.name}", and its folder is "${name}"`);
  if (!/^[a-z][a-z0-9-]*$/.test(file.name) || file.name === "off") problems.push(`"${file.name}" can't be its name`);
  for (const place of PICTURES) {
    const picture = file[place];
    if (picture && !(picture in pictures)) problems.push(`${place}: ${picture} is missing`);
  }
  for (const [picture, svg] of Object.entries(pictures)) {
    if (!PICTURES.some((place) => file[place] === picture)) problems.push(`${picture} has no place`);
    if (!/^<svg [^>]*viewBox="[-\d. ]+"/.test(svg)) problems.push(`${picture}: begins with <svg> and its viewBox`);
    // Only shapes and paint: no script, nothing loaded, and no text a reader would miss.
    const foreign = /<(?:script|foreignObject|image|text|style|a|animate\w*)\b|\bon\w+=|href="(?!#)/i.exec(svg);
    if (foreign) problems.push(`${picture}: ${foreign[0]} has no place in a picture`);
    const other = /#[\da-f]{3,8}\b(?=["; ])|\b(?:rgba?|hsla?)\(/i.exec(svg.replaceAll(/url\(#[^)]*\)/g, ""));
    if (other) problems.push(`${picture}: ${other[0]} is not an oklch() color`);
  }
  const colors = [
    ...(file.edge?.colors ?? []),
    ...(file.edge?.ground ?? []),
    ...(file.edge?.flowers ?? []).flatMap(({ petals, heart }) => [petals, heart]),
    ...(file.air?.colors ?? []),
    ...(file.air?.dark ?? []),
  ];
  for (const color of colors) if (!OKLCH.test(color)) problems.push(`${color} is not oklch(L% C H)`);
  // A canvas shows a color outside of sRGB as something else on some screens, so what falls stays inside.
  for (const color of [...(file.air?.colors ?? []), ...(file.air?.dark ?? [])]) {
    const [, l, c, h] = OKLCH.exec(color)?.map(Number) ?? [];
    if (l !== undefined && !inGamut({ l: l / 100, c: c ?? 0, h: h ?? 0, alpha: 1 }))
      problems.push(`${color} is more than a screen can show`);
  }
  if (file.edge?.make === "plant" && file.edge.colors.length !== 4) problems.push("edge: grass has four greens");
  if (file.edge?.make === "wreath" && (file.edge.colors.length !== 3 || !file.edge.flowers?.length))
    problems.push("edge: a wreath has three greens, and flowers");
  if (
    ["pour", "lace", "cloth"].includes(file.edge?.make ?? "") &&
    (file.edge?.colors.length !== 2 || file.edge.flowers)
  )
    problems.push(`edge: "${file.edge?.make ?? ""}" takes two colors and no flowers`);
  if (
    file.edge?.ground
      ? file.edge.make === "plant" || file.edge.ground.length !== 2
      : /lace|wreath|cloth/.test(file.edge?.make ?? "")
  )
    problems.push("edge: the ground has two colors. Lace, a wreath and a cloth need one, and grass is its own");
  if (file.edge?.wet && file.edge.make !== "pour") problems.push("edge: only what is poured can be wet");
  if (file.air?.make === "slices" && file.air.colors.length !== 4)
    problems.push("air: slices have four colors, of the peel, the skin, the flesh and the leaves");
  if (file.kind === "effect")
    for (const key of Object.keys(file))
      if (!["name", "label", "kind", "description", "air"].includes(key))
        problems.push(`an effect only fills the air, and this one has "${key}"`);
  if (file.kind === "effect" && !file.air) problems.push("an effect needs air");
  if (template) {
    if (template.name !== name) problems.push(`the template's name is "${template.name}"`);
    for (const key of ["size", "border", "font", "styles", "style"])
      if (key in template) problems.push(`the template sets "${key}", which would move the page or change its style`);
  }
  return problems;
}

/** Where the pictures show: everywhere, but not in a part that turned them off. */
const WORN = ':root:not([data-taste="off"])';
const AWAY = ':not([data-taste="off"], [data-taste="off"] *)';

/**
 * The template: the theme file's CSS for a page with `data-theme-over="<name>"`, laid over the page's own theme. The app
 * keeps its `data-theme`, so its light and dark switch works as before and nothing is lost when the template goes off. A
 * theme whose name ends in "light" or "dark" says what the page is; any other follows the system, as `auto` does. A part
 * of the page with `light`, `dark` or `auto` takes the template too, unless `data-taste-template="off"` is on it; a part
 * with a theme of its own keeps that.
 */
export function templateOf(name: string, theme: ThemeFile, data: TokenData, themes: Record<string, ThemeFile>): string {
  // Rounder corners ask for more room in a list, a menu or a widget, and that would move the page. So only cards get the
  // template's corner, and only as far as the room they have allows it (docs/GROUPING.md). A widget keeps its own.
  const { box, ...radius } = theme.radius ?? {};
  const card =
    box &&
    `@layer abgin.taste { :root[data-theme-over="${name}"] .card:not(.widget) { --ab-card-radius: max(var(--ab-radius-container), min(${box} * var(--ab-roundness, 1), var(--ab-space) * 5 / var(--ab-private-corner-room))); } }`;
  const css = themeFromFile({ ...theme, radius }, data, { themes }).replace(/^\/\*[^*]*\*\/\s*/, "");
  const [, colors = "", system = "", dials = ""] =
    /^([\s\S]*?)(@media \(prefers-color-scheme: dark\) \{[\s\S]*?\n {2}\})([\s\S]*)$/.exec(css) ?? [];
  if (!system) throw new Error(`${name}: the template needs a light and a dark side`);
  const page = `:root[data-theme-over="${name}"]`;
  const own = (mode: "" | "-light" | "-dark"): string => `[data-theme="${name}${mode}"]`;
  /** The parts of the page with one of these themes, but not one that keeps its own colors. */
  const parts = (...modes: readonly string[]): string =>
    `${page} :is(${modes.map((mode) => `[data-theme="${mode}"]`).join(", ")}):not([data-taste-template="off"])`;
  const light = `:is(${page}:not([data-theme$="dark"]), ${parts("light", "auto")})`;
  const dark = `:is(${page}[data-theme$="dark"], ${parts("dark")})`;
  const auto = `:is(${page}:not([data-theme$="light"], [data-theme$="dark"]), ${parts("auto")})`;
  const any = `:is(${page}, ${parts("light", "dark", "auto")})`;
  /** Rewrites every selector list; a selector without a new form goes, and a rule with none left goes too. */
  const rewrite = (part: string, forms: Readonly<Record<string, string>>): string =>
    part.replaceAll(/([^{};]+)\{([^{}]*)\}/g, (whole, prelude: string, body: string) => {
      if (!prelude.includes(`"${name}`)) return whole;
      const list = selectorsOf(prelude).flatMap((selector) => {
        const from = [own("-light"), own("-dark"), own("")].find((one) => selector.includes(one));
        const to = from && forms[from];
        return to ? [selector.replaceAll(from, to)] : [];
      });
      return list.length ? `${list.join(", ")} {${body}}` : "";
    });
  // The rule for "<name>-light" says the same as the one for "<name>", which stands for both here.
  const out =
    rewrite(colors, { [own("")]: light, [own("-dark")]: dark }) +
    rewrite(system, { [own("")]: auto }) +
    rewrite(dials, { [own("")]: any });
  // The pair of themes a light and dark switch writes stays the app's own.
  return `${out.replaceAll(/\s*--ab-private-theme-(?:light|dark): [^;]*;/g, "")}\n${card ?? ""}`;
}

/** Splits a selector list at its own commas, not at those inside :is() and :not(). */
function selectorsOf(list: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let from = 0;
  for (const { 0: sign, index } of list.matchAll(/[(),]/g)) {
    depth += sign === "(" ? 1 : sign === ")" ? -1 : 0;
    if (sign !== "," || depth) continue;
    out.push(list.slice(from, index));
    from = index + 1;
  }
  return [...out, list.slice(from)].map((one) => one.trim());
}

/** src/places.css with the taste's condition in front of each selector, and without the parts that turned it off. */
export function placesOf(css: string): string {
  const frames = css.indexOf("@keyframes");
  const [rules, keyframes] = [css.slice(0, frames), css.slice(frames)];
  return (
    rules.replaceAll(/\/\*[\s\S]*?\*\//g, "").replaceAll(/([^{};]+)\{/g, (whole, prelude: string) => {
      const list = prelude.trim();
      if (list.startsWith("@")) return whole;
      const out = selectorsOf(list).map((selector) => {
        const [, part = "", layer = ""] = /^(.*?)(::[\w-]+)?$/s.exec(selector) ?? [];
        return `${WORN} ${part}${AWAY}${layer}`;
      });
      return `${out.join(",\n")} {`;
    }) + keyframes
  );
}

const dataUrl = (svg: string): string => `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;

/** The stylesheet of a taste, with `link` for the address of each picture it names. */
function sheetOf(folder: Folder, places: string, template: string, link: (picture: string) => string | null): string {
  const { file } = folder;
  const pictures = PICTURES.flatMap((place) => {
    const url = file[place] ? link(file[place]) : null;
    return url ? [`--ab-taste-${place}: ${url};`] : [];
  });
  // Grass is up in a second. Snow settles, and its drops come last.
  if (file.edge?.make === "pour") pictures.push("--ab-private-taste-grow: 2.4s;");
  if (file.hatOn === "letter")
    pictures.push("--ab-private-taste-hat: auto calc(50% + 0.35em); --ab-private-taste-hat-start: -0.24em;");
  return `${template}\n@layer abgin.taste { :root { --ab-taste: ${file.name}; ${pictures.join(" ")} } }\n${places}`;
}

/** The module people import. */
function moduleOf({ file, pictures }: Folder, css: string): string {
  const triple = (color: string): string => {
    const [, l = "0", c = "0", h = "0"] = OKLCH.exec(color) ?? [];
    return `[${String(Number(l) / 100)}, ${String(Number(c))}, ${String(Number(h))}]`;
  };
  const picture = (one: string): string => `() => import("./${file.name}/${one.replace(/\.svg$/, ".js")}")`;
  const ratio = (one: string): number => {
    const [, , , width = 1, height = 1] =
      /viewBox="([-\d.]+) ([-\d.]+) ([\d.]+) ([\d.]+)"/.exec(pictures[one] ?? "") ?? [];
    return Number((Number(width) / Number(height)).toFixed(3));
  };
  const flowers = (file.edge?.flowers ?? []).map(
    ({ petals, heart, count }) =>
      `{ petals: ${triple(petals)}, heart: ${triple(heart)}${count ? `, count: ${String(count)}` : ""} }`,
  );
  const { wet, ground } = file.edge ?? {};
  const floor = ground && `[${ground.map(triple).join(", ")}]`;
  const more = file.edge?.make === "pour" ? [wet ? "run" : floor && "null", floor].filter(Boolean) : [floor];
  const parts = [
    `name: ${JSON.stringify(file.name)}`,
    `label: ${JSON.stringify(file.label)}`,
    `kind: ${JSON.stringify(file.kind)}`,
    css && `css: ${JSON.stringify(css)}`,
    file.kind === "set" && "dress",
    file.template && "template: true",
    file.edge &&
      (file.edge.flowers
        ? `edge: ${file.edge.make}([${file.edge.colors.map(triple).join(", ")}], [${flowers.join(", ")}]${floor ? `, ${floor}` : ""})`
        : `edge: ${file.edge.make}(${[...file.edge.colors.map(triple), ...more].join(", ")})`),
    file.garland && "garland: true",
    file.sitter && "sitter: true",
    file.lead && "lead: true",
    file.scene && `scene: { picture: ${picture(file.scene)}, ratio: ${String(ratio(file.scene))} }`,
    file.empty && `empty: ${picture(file.empty)}`,
    file.air &&
      `effect: ${file.air.make}(${[file.air.colors, ...(["petals", "hearts", "slices"].includes(file.air.make) ? [] : [file.air.dark ?? file.air.colors])].map((list) => JSON.stringify(list)).join(", ")})`,
  ].filter(Boolean);
  return [
    `// ${file.label}: ${file.description}`,
    `// Made by scripts/build.ts from tastes/${file.name}. Importing it puts the taste on.`,
    'import { wear } from "./index.js";',
    file.kind === "set" && 'import { dress } from "./dress.js";',
    file.edge && `import { ${file.edge.make} } from "./${file.edge.make}.js";`,
    file.edge?.wet && 'import { run } from "./run.js";',
    file.air && `import { ${file.air.make} } from "./effects/${file.air.make}.js";`,
    `export default wear({\n  ${parts.join(",\n  ")},\n});`,
    "",
  ]
    .filter((line) => typeof line === "string")
    .join("\n");
}

/** What Node.js gets for the same import: a page rendered on a server has nothing to dress yet, so nothing is read there. */
const serverOf = ({ name, label, kind }: TasteFile): string =>
  `export default { taste: ${JSON.stringify({ name, label, kind })}, play() {}, remove() {} };\n`;

const types = (file: TasteFile): string =>
  `import type { Worn } from "./index.js";\n/** ${file.label}: ${file.description} */\ndeclare const worn: Worn;\nexport default worn;\n`;

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const data = JSON.parse(readFileSync(join(CSS, "tokens.json"), "utf8")) as TokenData;
  const ready = Object.fromEntries(
    readdirSync(join(CSS, "themes"))
      .filter((one) => one.endsWith(".theme.json"))
      .map((one) => [
        one.slice(0, -".theme.json".length),
        JSON.parse(readFileSync(join(CSS, "themes", one), "utf8")) as ThemeFile,
      ]),
  );
  const places = placesOf(readFileSync(join(ROOT, "src", "places.css"), "utf8"));
  const names = readdirSync(TASTES, { withFileTypes: true })
    .filter((one) => one.isDirectory())
    .map(({ name }) => name);
  // Without this, a file of a taste that is gone would travel with the package for ever. tsc writes its part again.
  rmSync(DIST, { recursive: true, force: true });
  rmSync(join(ROOT, "tsconfig.tsbuildinfo"), { force: true });
  mkdirSync(DIST, { recursive: true });
  const list: TasteFile[] = [];
  for (const name of names) {
    const folder = readFolder(name);
    const problems = problemsOf(name, folder);
    if (problems.length) throw new Error(`@abgin/taste/${name}:\n- ${problems.join("\n- ")}`);
    list.push(folder.file);
    writeFileSync(join(DIST, `${name}.server.js`), serverOf(folder.file));
    writeFileSync(join(DIST, `${name}.d.ts`), types(folder.file));
    if (folder.file.kind === "effect") {
      writeFileSync(join(DIST, `${name}.js`), moduleOf(folder, ""));
      continue;
    }
    const template = folder.template ? templateOf(name, folder.template, data, ready) : "";
    const small = new Set(SMALL.map((place) => folder.file[place]));
    const linked = sheetOf(folder, places, template, (one) => `url("${name}/${one}")`);
    const inside = sheetOf(folder, places, template, (one) =>
      small.has(one) ? dataUrl(folder.pictures[one] ?? "") : null,
    );
    mkdirSync(join(DIST, name));
    writeFileSync(join(DIST, `${name}.css`), lower(linked, `${name}.css`));
    writeFileSync(join(DIST, `${name}.js`), moduleOf(folder, lower(inside, `${name}.css`, true)));
    for (const [file, svg] of Object.entries(folder.pictures)) {
      writeFileSync(join(DIST, name, file), `${svg}\n`);
      if (LARGE.some((place) => folder.file[place] === file))
        writeFileSync(join(DIST, name, file.replace(/\.svg$/, ".js")), `export default ${JSON.stringify(svg)};\n`);
    }
  }
  list.sort((a, b) => Number(b.kind === "set") - Number(a.kind === "set"));
  const about = list.map((file) => ({ ...file, template: undefined }));
  writeFileSync(join(DIST, "tastes.json"), `${JSON.stringify(about, null, 2)}\n`);
  console.log(`@abgin/taste: ${names.join(", ")}.`);
}
