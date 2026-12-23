// `@abgin/css/theme-build`: a theme file as CSS, in Node, for a build or a script. The ready-made themes of @abgin/css
// are there to extend, and the tokens are its own. The `abgin-theme` command (bin/abgin-theme.js) runs this.
//
//   import { buildTheme } from "@abgin/css/theme-build";
//   writeFileSync("brand.css", buildTheme("brand.theme.json"));

/// <reference types="node" />

import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { TokenData } from "./theme.ts";
import { ThemeFileError, themeFromFile, type ThemeFile, type ThemeFileCssOptions } from "./theme-file.ts";

/** The package's own folder, from src (in the repository) or from dist (installed). */
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

/** The ready-made themes of @abgin/css, by name, as theme files. */
export function readyThemes(): Record<string, ThemeFile> {
  const dir = join(ROOT, "themes");
  return Object.fromEntries(
    readdirSync(dir)
      .filter((name) => name.endsWith(".theme.json"))
      .map((name) => [
        name.slice(0, -".theme.json".length),
        JSON.parse(readFileSync(join(dir, name), "utf8")) as ThemeFile,
      ]),
  );
}

/** The tokens and rules of @abgin/css (`@abgin/css/tokens.json`). */
export function tokenData(): TokenData {
  return JSON.parse(readFileSync(join(ROOT, "dist", "tokens.json"), "utf8")) as TokenData;
}

/**
 * The CSS of a theme file: a path to one, or its JSON, parsed. Anything wrong throws a ThemeFileError that says what,
 * where, and what is allowed.
 */
export function buildTheme(input: string | object, options: ThemeFileCssOptions = {}): string {
  let file: unknown = input;
  const where = typeof input === "string" ? input : "the theme file";
  if (typeof input === "string") {
    let text: string;
    try {
      text = readFileSync(input, "utf8");
    } catch {
      throw new ThemeFileError([{ path: "", message: "can't be read: is the path right?" }], where);
    }
    try {
      file = JSON.parse(text);
    } catch (error) {
      throw new ThemeFileError([{ path: "", message: `is not JSON: ${(error as Error).message}` }], where);
    }
  }
  try {
    return themeFromFile(file, tokenData(), { themes: readyThemes(), ...options });
  } catch (error) {
    if (error instanceof ThemeFileError) throw new ThemeFileError(error.problems, where);
    throw error;
  }
}

export { ThemeFileError };
