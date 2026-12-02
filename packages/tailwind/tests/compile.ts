// Compiles CSS with the installed Tailwind CSS and this package's built plugin, as @tailwindcss/node does: stylesheets
// from node_modules, `@plugin "@abgin/tailwind"` from dist/. Shared by the unit tests and the browser equality test.

import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { compile } from "tailwindcss";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(join(ROOT, "package.json"));

function stylesheet(id: string, base: string): { path: string; base: string; content: string } {
  const path = id.startsWith(".")
    ? resolve(base, id)
    : id === "tailwindcss"
      ? require.resolve("tailwindcss/index.css")
      : require.resolve(id.endsWith(".css") ? id : `${id}/index.css`);
  return { path, base: dirname(path), content: readFileSync(path, "utf8") };
}

/** Compiles `css` and builds it for `candidates` (the class names Tailwind would find in the sources). */
export async function build(css: string, candidates: readonly string[]): Promise<string> {
  const compiler = await compile(css, {
    base: ROOT,
    loadStylesheet: async (id, base) => Promise.resolve(stylesheet(id, base)),
    loadModule: async (id, base) => {
      const path = id === "@abgin/tailwind" ? join(ROOT, "dist", "index.js") : resolve(base, id);
      const module = (await import(pathToFileURL(path).href)) as { default: unknown };
      return { path, base: dirname(path), module: module.default as never };
    },
  });
  return compiler.build([...candidates]);
}
