// Makes a new Abgin app in a folder from one of the starters in templates/ (D-111). The starters are built from the
// example pages of the repository, so a new app starts from a page the browser tests check. The command line in
// cli.ts asks for what is missing and calls createApp.

import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createTheme, themeCss } from "@abgin/css/theme";
import tokens from "@abgin/css/tokens.json" with { type: "json" };
import { brandInStyle, restyle, STYLES, type StyleInfo } from "./styles.ts";

export type { StyleInfo } from "./styles.ts";

export interface StarterInfo {
  /** What you pass as `template`: `app`, `dashboard`, or `landing`. */
  readonly name: string;
  readonly title: string;
  readonly description: string;
  /** The Abgin packages the starter depends on. */
  readonly packages: readonly string[];
}

interface TemplatesJson {
  readonly starters: readonly StarterInfo[];
  readonly versions: { readonly abgin: string; readonly typescript: string; readonly vite: string };
}

export interface CreateOptions {
  /** The folder to make the app in, relative to the working directory or absolute. It may exist if it is empty. */
  readonly directory: string;
  /** The starter. Default: `app`. */
  readonly template?: string;
  /** The look the app opens in, a name from `styles()`. Default: `standard`. */
  readonly style?: string;
  /** The package name in package.json. Default: made from the folder's name. */
  readonly name?: string;
  /** A brand color, such as `#0a84ff` or `oklch(0.6 0.2 250)`, for src/theme.css. Default: the built-in themes. */
  readonly color?: string;
  /** Write into a folder that is not empty. Files with the same names are replaced. Default: false. */
  readonly overwrite?: boolean;
}

export interface CreateResult {
  /** The absolute path of the app. */
  readonly directory: string;
  readonly name: string;
  readonly starter: StarterInfo;
  readonly style: StyleInfo;
  /** The files written, relative to the app, in the order they were written. */
  readonly files: readonly string[];
}

const TEMPLATES = fileURLToPath(new URL("../templates/", import.meta.url));

function templates(): TemplatesJson {
  return JSON.parse(readFileSync(join(TEMPLATES, "templates.json"), "utf8")) as TemplatesJson;
}

/** The starters you can pick from. */
export function starters(): readonly StarterInfo[] {
  return templates().starters;
}

/** The looks you can pick from. */
export function styles(): readonly StyleInfo[] {
  return STYLES.map(({ name, title, description }) => ({ name, title, description }));
}

/** A valid npm package name made from a folder name: lowercase, with dashes for anything else. */
export function packageNameOf(directory: string): string {
  const name = basename(resolve(directory))
    .toLowerCase()
    .replace(/[^a-z0-9._~-]+/g, "-")
    .replace(/^[._-]+|-+$/g, "");
  return name || "abgin-app";
}

/** The files under a folder, relative to it, sorted so the result is the same on every system. */
function filesIn(dir: string, prefix = ""): string[] {
  return readdirSync(dir, { withFileTypes: true })
    .sort((a, b) => (a.name < b.name ? -1 : 1))
    .flatMap((entry) =>
      entry.isDirectory() ? filesIn(join(dir, entry.name), `${prefix}${entry.name}/`) : [`${prefix}${entry.name}`],
    );
}

function styleOf(name: string): (typeof STYLES)[number] {
  const style = STYLES.find((one) => one.name === name);
  if (!style)
    throw new Error(`There is no style called "${name}". Pick one of: ${STYLES.map((one) => one.name).join(", ")}.`);
  return style;
}

/**
 * The CSS of src/theme.css for a brand color, for a page in `style`. Throws a readable error when the color can't be
 * read.
 */
export function themeFor(color: string, style = "standard"): string {
  const look = styleOf(style);
  try {
    const theme = createTheme({ primary: color }, tokens);
    return themeCss(theme) + brandInStyle(look, theme.light.tokens, theme.dark.tokens);
  } catch {
    throw new Error(`"${color}" is not a color Abgin can read. Use a hex color like #0a84ff, rgb(), or oklch().`);
  }
}

export function createApp(options: CreateOptions): CreateResult {
  const { starters: all, versions } = templates();
  const template = options.template ?? "app";
  const starter = all.find((one) => one.name === template);
  if (!starter)
    throw new Error(`There is no starter called "${template}". Pick one of: ${all.map((one) => one.name).join(", ")}.`);
  const style = styleOf(options.style ?? "standard");
  const directory = resolve(options.directory);
  const name = options.name ?? packageNameOf(directory);
  // Checked before anything is written, so a mistake leaves no half-made app behind.
  const theme = options.color === undefined ? undefined : themeFor(options.color, style.name);
  if (existsSync(directory) && readdirSync(directory).length > 0 && !options.overwrite)
    throw new Error(`The folder ${directory} is not empty. Pick another folder, or allow writing into it.`);

  mkdirSync(directory, { recursive: true });
  const files: string[] = [];
  for (const source of [join(TEMPLATES, "shared"), join(TEMPLATES, starter.name)]) {
    cpSync(source, directory, { recursive: true });
    files.push(...filesIn(source));
  }
  // npm leaves .gitignore files out of packages, so the starters carry it as _gitignore.
  renameSync(join(directory, "_gitignore"), join(directory, ".gitignore"));
  files[files.indexOf("_gitignore")] = ".gitignore";
  const text = Object.fromEntries(
    files
      .filter((file) => /\.(html|md|ts)$/.test(file))
      .map((file) => [file, readFileSync(join(directory, file), "utf8")]),
  );
  for (const [file, content] of Object.entries(restyle(text, style)))
    if (content !== text[file]) writeFileSync(join(directory, file), content);
  if (theme !== undefined) writeFileSync(join(directory, "src", "theme.css"), theme);

  const packages = [...starter.packages, ...(style.extra ? ["@abgin/styles"] : [])].sort();
  const manifest = {
    name,
    private: true,
    version: "0.0.0",
    type: "module",
    scripts: { dev: "vite", build: "tsc && vite build", preview: "vite preview" },
    dependencies: Object.fromEntries(packages.map((pkg) => [pkg, versions.abgin])),
    devDependencies: { typescript: versions.typescript, vite: versions.vite },
  };
  writeFileSync(join(directory, "package.json"), `${JSON.stringify(manifest, null, 2)}\n`);
  files.push("package.json");
  const { title, description } = style;
  return {
    directory,
    name,
    starter,
    style: { name: style.name, title, description },
    files: [...new Set(files)],
  };
}
