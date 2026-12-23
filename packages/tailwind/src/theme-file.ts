/// <reference types="node" />
// A theme file for the plugin (`theme-file: "./brand.theme.json"`): @abgin/css's engine turns it into CSS, and this
// turns that CSS into Tailwind base styles, as the build does for the ready-made themes.

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import data, { type CssObject } from "#data";
import { themeFromFile, ThemeFileError, type ThemeFile } from "#engine";

/**
 * The rules of the engine's own CSS as Tailwind objects, as the build writes the ready-made themes: a rule is
 * `{ selector: declarations }`, an at-rule `{ "@media …": [rules] }`. Its CSS has one declaration a line, and a
 * bracket in a value (a url, a calc) holds no brace.
 */
function objects(css: string): CssObject[] {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, "");
  let i = 0;
  /** Up to the next `{`, `}` or `;` outside brackets. */
  const until = (): string => {
    const from = i;
    let depth = 0;
    for (; i < text.length; i++) {
      const c = text[i];
      if (c === "(") depth++;
      else if (c === ")") depth--;
      else if (depth === 0 && (c === "{" || c === "}" || c === ";")) break;
    }
    return text.slice(from, i).trim();
  };
  const declarations = (): CssObject => {
    const out: CssObject = {};
    for (;;) {
      const line = until();
      const c = text[i++];
      if (line) {
        const at = line.indexOf(":");
        const [property, value] = [line.slice(0, at).trim(), line.slice(at + 1).trim()];
        const seen = out[property];
        out[property] =
          seen === undefined ? value : [...(Array.isArray(seen) ? (seen as string[]) : [seen as string]), value];
      }
      if (c !== ";") return out;
    }
  };
  const rules = (): CssObject[] => {
    const out: CssObject[] = [];
    while (i < text.length) {
      const prelude = until();
      const c = text[i++];
      if (c !== "{") return out;
      out.push({ [prelude]: prelude.startsWith("@") ? rules() : declarations() });
    }
    return out;
  };
  return rules();
}

/** The base styles of the theme files at `paths`, relative to where the build runs. */
export function themeFileStyles(paths: readonly string[]): CssObject[] {
  const attributes = new RegExp(`\\[(${data.themeFiles.attributes.join("|")})(?=[\\]=~|^$*])`, "g");
  return paths.flatMap((path) => {
    let file: unknown;
    try {
      file = JSON.parse(readFileSync(resolve(path), "utf8"));
    } catch (error) {
      throw new Error(`@abgin/tailwind: the theme file ${path} can't be read as JSON: ${(error as Error).message}`, {
        cause: error,
      });
    }
    let css: string;
    try {
      css = themeFromFile(file, data.themeFiles.tokens as Parameters<typeof themeFromFile>[1], {
        themes: data.themeFiles.themes as Record<string, ThemeFile>,
      });
    } catch (error) {
      if (error instanceof ThemeFileError)
        throw new Error(`@abgin/tailwind: ${error.message.replace(/^the theme file/, path)}`, { cause: error });
      throw error;
    }
    // The attributes as the prefix will name them (the plugin puts the prefix in).
    return objects(css.replace(attributes, (_, name: string) => `[${name.replace(/^data-/, `data-${data.prefix}`)}`));
  });
}
