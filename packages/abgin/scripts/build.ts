// Builds the standalone distribution (BUILD_AND_DISTRIBUTION.md section 5, D-100): one browser-ready ES module whose
// behaviors, toaster, and glass parts are lazy chunks next to it, minified copies of the @abgin/css style sheets, and a
// manifest with the size and SHA-256 digest of every file. Run after the other packages are built (`tsc -b` first).
// Usage: node scripts/build.ts (from packages/abgin).

import { createHash } from "node:crypto";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { brotliCompressSync, constants, gzipSync } from "node:zlib";
import browserslist from "browserslist";
import { browserslistToTargets, transform } from "lightningcss";
import { rolldown } from "rolldown";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const DIST = join(ROOT, "dist");
const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")) as { name: string; version: string };
const BANNER = `/*! ${pkg.name} ${pkg.version} | MIT License */`;
const require = createRequire(import.meta.url);
const CSS = join(dirname(require.resolve("@abgin/css/package.json")), "dist");
/** Glass comes from @abgin/styles: its files keep the names they had here (glass.css, glass/<component>.css). */
const STYLES = join(dirname(require.resolve("@abgin/styles/package.json")), "dist");
const TARGETS = browserslistToTargets(browserslist("baseline widely available with downstream"));
const WORKSPACE = join(ROOT, "..", "..");

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : [path];
  });
}

function sizes(code: Buffer): { bytes: number; gzip: number; brotli: number } {
  return {
    bytes: code.length,
    gzip: gzipSync(code, { level: 9 }).length,
    brotli: brotliCompressSync(code, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } }).length,
  };
}

for (const name of readdirSync(DIST, { withFileTypes: true }))
  if (name.name !== "types") rmSync(join(DIST, name.name), { recursive: true, force: true });

// JavaScript: the entry and its lazy chunks. The entry also holds the modules it shares with chunks (the lifecycle and the
// configuration), so that a page loads one file before it needs a behavior; it exports them under short internal names
// for those chunks ("allow-extension"), which are not API.
const bundle = await rolldown({
  input: { abgin: join(ROOT, "src", "index.ts") },
  platform: "browser",
  logLevel: "warn",
  preserveEntrySignatures: "allow-extension",
});
const { output } = await bundle.write({
  dir: DIST,
  format: "esm",
  minify: true,
  sourcemap: true,
  banner: BANNER,
  entryFileNames: "[name].js",
  chunkFileNames: "chunks/[name]-[hash].js",
});
await bundle.close();
const chunks = output
  .filter((o) => o.type === "chunk")
  .map((chunk) => ({
    file: chunk.fileName,
    kind: chunk.isEntry ? "entry" : "lazy",
    imports: [...chunk.imports].sort(),
    modules: chunk.moduleIds
      .filter((id) => (chunk.modules[id]?.renderedLength ?? 1) > 0)
      .map((id) =>
        id.startsWith("\0")
          ? `rolldown:${id.slice(1)}`
          : relative(WORKSPACE, id)
              .replaceAll("\\", "/")
              .replace(/^packages\/([^/]+)\//, "@abgin/$1/"),
      )
      .sort(),
  }))
  .sort((a, b) => a.file.localeCompare(b.file));
for (const chunk of chunks.filter((c) => c.kind === "entry")) {
  if (chunk.modules.some((id) => id.startsWith("@abgin/glass/")))
    throw new Error(`${chunk.file} contains glass modules; glass must stay in lazy chunks`);
  if (chunk.imports.length) throw new Error(`${chunk.file} imports ${chunk.imports.join(", ")} statically`);
}

// The bundled Rolldown runtime helpers carry the compiler package's MIT copyright and license.
if (chunks.some((chunk) => chunk.modules.includes("rolldown:rolldown/runtime.js"))) {
  const rolldownPackage = dirname(require.resolve("rolldown/package.json"));
  const license = readFileSync(join(rolldownPackage, "LICENSE"), "utf8").replaceAll("\r\n", "\n");
  writeFileSync(join(DIST, "THIRD-PARTY-NOTICES.txt"), `Rolldown runtime helpers\n\n${license}`);
}

// Declarations: the entry's, which name no other package.
const types = readFileSync(join(DIST, "types", "index.d.ts"), "utf8");
if (/from\s+["']@abgin\//.test(types)) throw new Error("dist/types/index.d.ts imports another package");
copyFileSync(join(DIST, "types", "index.d.ts"), join(DIST, "index.d.ts"));

// Style sheets: every file of @abgin/css and of Glass, minified, under the same names. The minifier shortens the layer order statement
// to the layers a file defines later; the whole statement is restored, so that the order is the same whichever file a page
// loads first and whatever layers the page declares in between (BUILD_AND_DISTRIBUTION.md section 4).
const ORDER = "@layer abgin.reset,abgin.tokens,abgin.base,abgin.components,abgin.design,abgin.utilities;";
/** Every style sheet of the bundle by its name: @abgin/css, Glass, and abgin.css, which is Standard and Glass in one. */
const sheets = new Map<string, string>();
for (const source of files(CSS).filter((f) => f.endsWith(".css")))
  sheets.set(relative(CSS, source).replaceAll("\\", "/"), readFileSync(source, "utf8"));
for (const source of [join(STYLES, "glass.css"), ...files(join(STYLES, "glass"))].filter((f) => f.endsWith(".css")))
  sheets.set(relative(STYLES, source).replaceAll("\\", "/"), readFileSync(source, "utf8"));
sheets.set("abgin.css", `${sheets.get("standard.css") ?? ""}\n${sheets.get("glass.css") ?? ""}`);
for (const [name, original] of sheets) {
  const { code } = transform({ filename: name, code: Buffer.from(original), minify: true, targets: TARGETS });
  let css = code.toString();
  if (original.startsWith("@layer abgin.reset, abgin.tokens,")) {
    // Removed entirely when the file defines every layer in order.
    const statement = /^@layer abgin\.reset[^{;]*;/.exec(css);
    css = ORDER + css.slice(statement ? statement[0].length : 0);
  }
  mkdirSync(dirname(join(DIST, "css", name)), { recursive: true });
  writeFileSync(join(DIST, "css", name), `/*! ${pkg.name} ${pkg.version} | MIT License | ${name} */\n${css}`);
}

// Checked against the registry and the tokens: every style sheet and behavior of a component is here, and minification
// dropped no custom property.
const registry = JSON.parse(readFileSync(join(CSS, "components.json"), "utf8")) as {
  components: { name: string; css: string; module: string | null }[];
};
const glassPatches = (
  JSON.parse(readFileSync(join(STYLES, "styles.json"), "utf8")) as {
    designs: Record<string, { patches: Record<string, string> }>;
  }
).designs["glass"]?.patches;
if (!glassPatches) throw new Error("@abgin/styles has no Glass");
const bundled = new Set(chunks.flatMap((c) => c.modules));
for (const component of registry.components) {
  for (const file of [component.css, glassPatches[component.name]?.replace(/^@abgin\/styles\//, "")])
    if (file && !existsSync(join(DIST, "css", file))) throw new Error(`css/${file} of ${component.name} is missing`);
  const module = component.module?.replace(/^@abgin\/(ui|styles)\//, "@abgin/$1/dist/");
  if (module && !bundled.has(`${module}.js`)) throw new Error(`${component.module ?? ""} is in no chunk`);
}
const declared = (css: string): Set<string> => new Set([...css.matchAll(/(--ab-[\w-]+)\s*:/g)].map((m) => m[1] ?? ""));
for (const [name, original] of sheets) {
  const kept = declared(readFileSync(join(DIST, "css", name), "utf8"));
  const lost = [...declared(original)].filter((p) => !kept.has(p));
  if (lost.length) throw new Error(`css/${name} lost ${lost.join(", ")}`);
}

// Manifest: every published file of dist/, its sizes and digest, and the modules of every chunk.
const published = files(DIST)
  .map((path) => relative(DIST, path).replaceAll("\\", "/"))
  .filter((path) => !path.startsWith("types/"))
  .sort();
const manifest = {
  schema: "abgin-distribution/1",
  name: pkg.name,
  version: pkg.version,
  entry: "abgin.js",
  files: published.map((path) => {
    const code = readFileSync(join(DIST, path));
    return { path, ...sizes(code), sha256: createHash("sha256").update(code).digest("hex") };
  }),
  chunks,
};
writeFileSync(join(DIST, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
const entry = manifest.files.find((f) => f.path === "abgin.js");
console.log(
  `abgin: ${String(manifest.files.length)} files; abgin.js ${String(entry?.bytes)} B (${String(entry?.brotli)} B Brotli), ` +
    `${String(chunks.length - 1)} lazy chunks`,
);
