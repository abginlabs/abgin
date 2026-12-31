// Builds the starters of @abgin/create from the example pages, so a new app starts from the same page the browser tests
// check (D-111). Each starter is one page in examples/documentation: its HTML becomes index.html, its script
// src/main.ts, its stylesheet src/style.css, and the local modules the script imports go beside it. The Abgin stylesheets
// the page links move into main.ts as imports, because the Vite dev server does not resolve package names in <link>.
// The example pages use the small packages; a new app installs @abgin/abgin alone, so their imports get its paths (D-145).
// The result goes to templates/, with templates.json listing each starter, the packages it needs, and their versions.
// Usage: node scripts/build.ts

import assert from "node:assert/strict";
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const PACKAGE = join(dirname(fileURLToPath(import.meta.url)), "..");
const ROOT = join(PACKAGE, "..", "..");
const EXAMPLES = join(ROOT, "examples", "documentation");
const OUT = join(PACKAGE, "templates");

export interface Starter {
  /** What people type after --template. */
  readonly name: string;
  /** The example page it is made from, without .html. */
  readonly page: string;
  readonly title: string;
  readonly description: string;
}

export const STARTERS: readonly Starter[] = [
  {
    name: "app",
    page: "sample-app",
    title: "Phone app",
    description: "Fern, a plant care app for phones: screens, sheets, swipe actions, a tab bar, English and Persian.",
  },
  {
    name: "dashboard",
    page: "dashboard",
    title: "Dashboard",
    description:
      "A shop's back office: a sidebar, figures, a sales chart, and a table of orders with search and menus.",
  },
  {
    name: "landing",
    page: "landing",
    title: "Landing page",
    description: "A product page: a hero, features, steps, stories, prices, questions, and a sign-up form.",
  },
];

const read = (path: string): string => readFileSync(path, "utf8");
const write = (path: string, contents: string): void => {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, contents);
};

/** The version of a tool in the workspace catalog (pnpm-workspace.yaml), so starters use what the repository tests. */
function catalogVersion(name: string): string {
  const match = new RegExp(`^\\s+"?${name}"?:\\s*(\\S+)\\s*$`, "m").exec(read(join(ROOT, "pnpm-workspace.yaml")));
  assert(match?.[1], `pnpm-workspace.yaml has no catalog version for ${name}`);
  return match[1];
}

/** The local modules a script imports, and the ones they import, by file name. */
function localModules(file: string, seen = new Set<string>()): Set<string> {
  for (const match of read(join(EXAMPLES, "src", "catalog", file)).matchAll(/from\s+"\.\/([\w-]+\.ts)"/g)) {
    const name = match[1]!;
    if (seen.has(name)) continue;
    seen.add(name);
    localModules(name, seen);
  }
  return seen;
}

/**
 * A script of the examples with the imports of an app that has @abgin/abgin: `@abgin/css/x.css` is `@abgin/abgin/css/x.css`,
 * and everything of @abgin/core and @abgin/ui comes from `@abgin/abgin` in one line.
 */
export function fromOnePackage(script: string): string {
  const names: string[] = [];
  const plain = script.replace(
    /^import \{ ([^}]+) \} from "@abgin\/(?:core|ui)(?:\/[\w-]+)?";\n/gm,
    (_, list: string) => {
      names.push(...list.split(", "));
      return names.length === list.split(", ").length ? "import @abgin;\n" : "";
    },
  );
  return plain
    .replace("import @abgin;", `import { ${names.sort().join(", ")} } from "@abgin/abgin";`)
    .replace(/(?<=["`])@abgin\/(?=(?:core|css|glass|icons|move|styles|taste|ui|widgets)\b)/g, "@abgin/abgin/")
    .replace("@abgin/abgin/css/standard.css", "@abgin/abgin/css")
    .replaceAll(/(?<=through )@abgin\/ui\/auto/g, "autoInit()");
}

/** What the local modules of the starters hold, for the table in their README. */
const MODULES: Readonly<Record<string, string>> = {
  "icons.ts": "The icons, drawn wherever the page says `data-icon`. Use any icon set the same way.",
  "sample-app-fa.ts": "The Persian words, for the language switch.",
};

function readme(starter: Starter, modules: readonly string[]): string {
  const rows = [
    ["index.html", "The page: Abgin components written as plain HTML."],
    ["src/main.ts", "The Abgin stylesheets, then the code that fills the page and makes it work."],
    ["src/style.css", "The layout of this page. Abgin draws the components."],
    ["src/theme.css", "Your colors, corners, density, glass, and motion. Empty means Abgin's built-in themes."],
    ...modules.map((name) => [`src/${name}`, MODULES[name] ?? "A module that main.ts imports."]),
    ["vite.config.js", "Builds for browsers that have `light-dark()`, so dark mode works the same after a build."],
  ];
  return `# ${starter.title}

${starter.description}

Made with [Abgin](https://abgin.dev/), from the ${starter.name} starter of \`@abgin/create\`.

## Run it

\`\`\`sh
npm install
npm run dev
\`\`\`

Then open the address it prints. \`npm run build\` makes the finished site in \`dist/\`, and \`npm run preview\` shows
it. With pnpm, Yarn, or Bun, use their install and run commands instead.

## Where things are

| File | What it holds |
| --- | --- |
${rows.map(([file, what]) => `| \`${file!}\` | ${what!} |`).join("\n")}

## Make it yours

- Change the brand color: make a theme with the
  [theme builder](https://abgin.dev/docs/styling/themes/) and paste its CSS into
  \`src/theme.css\`.
- Try the other looks: set \`data-style="glass"\` or \`data-theme="dark"\` on \`<html>\` in \`index.html\`.
- Look up any component, its classes, and its tokens in the
  [component pages](https://abgin.dev/docs/components/).
- Replace the sample data in \`src/main.ts\` with your own.
`;
}

/** Makes one starter from its page and returns the Abgin packages it needs. */
function buildStarter(starter: Starter): string[] {
  const dir = join(OUT, starter.name);
  const html = read(join(EXAMPLES, `${starter.page}.html`));
  const sheets = [...html.matchAll(/^\s*<link rel="stylesheet" href="(@abgin\/[^"]+)" \/>\n/gm)];
  assert(sheets.length > 0, `${starter.page}.html links no Abgin stylesheet`);

  // index.html: the same page, with its stylesheets moved into the script, an icon, and the script at its new place.
  let page = html;
  for (const [line] of sheets) page = page.replace(line, "");
  page = page
    .replace(
      /^(\s*)<link rel="stylesheet" href="\.\/src\/catalog\/[\w-]+\.css" \/>\n/m,
      '$1<link rel="icon" href="/favicon.svg" type="image/svg+xml" />\n',
    )
    .replace(`./src/catalog/${starter.page}.ts`, "/src/main.ts");
  for (const left of ["./src/catalog", "./assets/", "./index.html"])
    assert(!page.includes(left), `${starter.page}.html still names ${left} after it became a starter`);
  write(join(dir, "index.html"), page);

  // src/main.ts: the stylesheets first, in the page's order, then the theme and the page's own styles.
  const imports = [...sheets.map(([, href]) => `import "${href!}";`), 'import "./theme.css";', 'import "./style.css";'];
  const script = read(join(EXAMPLES, "src", "catalog", `${starter.page}.ts`));
  const header = /^(?:\/\/.*\n)+\n/.exec(script)?.[0] ?? "";
  const sheetsNote = "// Abgin's stylesheets, then your theme, then this page's own styles.\n";
  const main = `${header}${sheetsNote}${imports.join("\n")}\n\n${script.slice(header.length)}`;
  write(join(dir, "src", "main.ts"), fromOnePackage(main));
  cpSync(join(EXAMPLES, "src", "catalog", `${starter.page}.css`), join(dir, "src", "style.css"));
  for (const name of localModules(`${starter.page}.ts`))
    write(join(dir, "src", name), fromOnePackage(read(join(EXAMPLES, "src", "catalog", name))));

  write(join(dir, "README.md"), readme(starter, [...localModules(`${starter.page}.ts`)]));

  // The Abgin packages it needs: every package its scripts import, which is @abgin/abgin alone.
  const packages = new Set<string>();
  for (const name of ["main.ts", ...localModules(`${starter.page}.ts`)])
    for (const match of read(join(dir, "src", name)).matchAll(/(?:from|import)\s+"(@abgin\/[\w-]+)/g))
      packages.add(match[1]!);
  return [...packages].sort();
}

rmSync(OUT, { recursive: true, force: true });
const version = (JSON.parse(read(join(PACKAGE, "package.json"))) as { version: string }).version;
const starters = STARTERS.map((starter) => ({
  name: starter.name,
  title: starter.title,
  description: starter.description,
  packages: buildStarter(starter),
}));
cpSync(join(PACKAGE, "shared"), join(OUT, "shared"), { recursive: true });
write(
  join(OUT, "templates.json"),
  `${JSON.stringify(
    {
      starters,
      versions: {
        abgin: version,
        typescript: catalogVersion("typescript"),
        vite: catalogVersion("vite"),
      },
    },
    null,
    2,
  )}\n`,
);
console.log(`@abgin/create: ${String(starters.length)} starters written to templates/`);
