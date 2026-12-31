// What the project on this computer uses: its framework, its version of Abgin, and the classes that version has. It only
// reads, and nothing leaves the computer.

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, extname, isAbsolute, join, relative, resolve } from "node:path";

export interface Project {
  readonly folder: string;
  /** The page of its guide, `setup-vue`. */
  readonly guide?: string;
  readonly tailwind: boolean;
  /** The Abgin packages it asks for. */
  readonly packages: readonly string[];
  /** The version of @abgin/abgin, @abgin/css or @abgin/tailwind that is installed. */
  readonly version?: string;
  /** The folder of that package. */
  readonly installed?: string;
}

function readJson(path: string): Record<string, unknown> | undefined {
  try {
    return JSON.parse(readFileSync(path, "utf8")) as Record<string, unknown>;
  } catch {
    return undefined;
  }
}

const keys = (value: unknown): string[] => (value && typeof value === "object" ? Object.keys(value) : []);

/** The most special one first: a Nuxt app depends on Vue too. */
const GUIDES: readonly (readonly [dependency: RegExp, guide: string])[] = [
  [/^livewire\/(?:livewire|flux)$/, "setup-livewire"],
  [/^laravel\/framework$/, "setup-laravel"],
  [/^next$/, "setup-nextjs"],
  [/^nuxt$/, "setup-nuxt"],
  [/^astro$/, "setup-astro"],
  [/^@angular\/core$/, "setup-angular"],
  [/^svelte$/, "setup-svelte"],
  [/^vue$/, "setup-vue"],
  [/^react$/, "setup-react"],
  [/^vite$/, "setup-vite"],
];

/** The folder of an installed package, in this folder or one above it. */
function findPackage(folder: string, name: string): string | undefined {
  for (let at = folder; ; at = dirname(at)) {
    const path = join(at, "node_modules", ...name.split("/"));
    if (existsSync(join(path, "package.json"))) return path;
    if (dirname(at) === at) return undefined;
  }
}

export function readProject(folder: string): Project {
  const at = resolve(folder);
  const node = readJson(join(at, "package.json"));
  const php = readJson(join(at, "composer.json"));
  const names = [node?.["dependencies"], node?.["devDependencies"], php?.["require"], php?.["require-dev"]].flatMap(
    keys,
  );
  const guide =
    GUIDES.find(([dependency]) => names.some((name) => dependency.test(name)))?.[1] ??
    (existsSync(join(at, "manage.py")) ? "setup-django" : undefined);
  const installed = ["@abgin/abgin", "@abgin/css", "@abgin/tailwind"]
    .map((name) => findPackage(at, name))
    .find((path) => path !== undefined);
  const version = installed && readJson(join(installed, "package.json"))?.["version"];
  return {
    folder: at,
    tailwind: names.includes("tailwindcss"),
    packages: names.filter((name) => name.startsWith("@abgin/")),
    ...(guide && { guide }),
    ...(installed && { installed }),
    ...(typeof version === "string" && { version }),
  };
}

/** Whether the first version comes before the second: `0.8.1`, `0.10.0`. */
export function older(first: string, second: string): boolean {
  const [a, b] = [first, second].map((version) => version.split(/[.-]/).slice(0, 3).map(Number)) as [
    number[],
    number[],
  ];
  const at = a.findIndex((part, index) => part !== b[index]);
  return at >= 0 && (a[at] ?? 0) < (b[at] ?? 0);
}

/** The classes of the installed version, when the project has @abgin/abgin or @abgin/css. */
export function installedClasses({ installed }: Project): ReadonlySet<string> | undefined {
  const lists =
    installed === undefined
      ? undefined
      : (readJson(join(installed, "dist", "css", "classes.json")) ?? readJson(join(installed, "dist", "classes.json")));
  const components = lists?.["components"] as Record<string, { classes: string[] }> | undefined;
  return components && new Set(Object.values(components).flatMap(({ classes }) => classes));
}

export const PAGE_FILES: ReadonlySet<string> = new Set(
  ".html .htm .php .vue .svelte .astro .jsx .tsx .js .ts .mjs .css .scss .less .twig .njk .liquid .hbs .ejs .erb .cshtml .razor .md .mdx".split(
    " ",
  ),
);
const LARGEST = 2 ** 21;

/** A file of the project. Only pages, scripts and stylesheets inside its folder are read. */
export function readFile(folder: string, name: string): string {
  const path = resolve(folder, name);
  const inside = relative(resolve(folder), path);
  if (inside.startsWith("..") || isAbsolute(inside)) throw new Error(`${name} is outside the project ${folder}.`);
  if (!PAGE_FILES.has(extname(path).toLowerCase())) throw new Error(`${name} is not a page, a script or a stylesheet.`);
  if (!existsSync(path)) throw new Error(`There is no file ${name} in ${folder}.`);
  const size = statSync(path).size;
  if (size > LARGEST) throw new Error(`${name} is too large to check.`);
  return readFileSync(path, "utf8");
}

const SKIP = new Set("node_modules vendor dist build out public storage coverage target".split(" "));

/** The text of the project's own stylesheets, so its own classes are not taken for mistakes. */
export function ownStyles(folder: string): string {
  const texts: string[] = [];
  let left = 2000;
  const walk = (at: string, depth: number): void => {
    let entries;
    try {
      entries = readdirSync(at, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (left-- <= 0) return;
      const path = join(at, entry.name);
      if (entry.isDirectory()) {
        if (depth < 8 && !entry.name.startsWith(".") && !SKIP.has(entry.name)) walk(path, depth + 1);
      } else if (/\.(?:css|scss|less)$/.test(entry.name) && statSync(path).size < LARGEST) {
        texts.push(readFileSync(path, "utf8"));
      }
    }
  };
  // Never through a whole computer: only a folder that is a project.
  if (["package.json", "composer.json", "manage.py", "index.html"].some((name) => existsSync(join(folder, name))))
    walk(resolve(folder), 0);
  return texts.join("\n");
}
