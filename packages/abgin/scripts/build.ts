// Builds @abgin/abgin, which is two things in one package (BUILD_AND_DISTRIBUTION.md section 5):
// - All of Abgin for a bundler (D-145): `dist/index.js`, and a folder for each package, whose modules pass on what that
//   package has. `@abgin/ui/tabs` is `@abgin/abgin/ui/tabs`, and so on, without an exception.
// - The standalone distribution (D-100): one browser-ready ES module whose behaviors, toaster, and glass parts are lazy
//   chunks next to it. The style sheets serve both: minified copies, so a page can link to them and a build can import them.
// A manifest lists the size and SHA-256 digest of every file. Run after the other packages are built (`tsc -b` first).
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
const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")) as {
  name: string;
  version: string;
  sideEffects: string[];
};
const BANNER = `/*! ${pkg.name} ${pkg.version} | MIT License */`;
const require = createRequire(import.meta.url);
/** The packages people reach through this one, each in a folder of its name. */
const PARTS = ["core", "css", "glass", "icons", "move", "styles", "tailwind", "taste", "ui", "widgets"] as const;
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
  input: { abgin: join(ROOT, "src", "start.ts") },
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

// TinyMCE in Abgin's look, for a page without a build step. A file of its own, because few pages have an editor.
const tinymce = await rolldown({ input: require.resolve("@abgin/ui/tinymce"), platform: "browser", logLevel: "warn" });
await tinymce.write({ file: join(DIST, "tinymce.js"), format: "esm", minify: true, banner: BANNER });
await tinymce.close();

// The bundled Rolldown runtime helpers carry the compiler package's MIT copyright and license.
if (chunks.some((chunk) => chunk.modules.includes("rolldown:rolldown/runtime.js"))) {
  const rolldownPackage = dirname(require.resolve("rolldown/package.json"));
  const license = readFileSync(join(rolldownPackage, "LICENSE"), "utf8").replaceAll("\r\n", "\n");
  writeFileSync(join(DIST, "THIRD-PARTY-NOTICES.txt"), `Rolldown runtime helpers\n\n${license}`);
}

// For a bundler: the entry and `start()`, which take everything else from the packages, so a build holds one copy of each.
const modules = await rolldown({
  input: join(ROOT, "src", "index.ts"),
  external: (id) => id.startsWith("@abgin/") && !id.endsWith(".json"),
  platform: "neutral",
  logLevel: "warn",
});
await modules.write({
  dir: DIST,
  format: "esm",
  banner: BANNER,
  preserveModules: true,
  preserveModulesRoot: join(ROOT, "src"),
  entryFileNames: "[name].js",
});
await modules.close();

// Declarations: those of `start()` serve the standalone module too, and name no other package.
for (const name of ["index", "start"]) copyFileSync(join(DIST, "types", `${name}.d.ts`), join(DIST, `${name}.d.ts`));
if (/from\s+["']@abgin\//.test(readFileSync(join(DIST, "start.d.ts"), "utf8")))
  throw new Error("dist/start.d.ts imports another package");

// Every module of every package under its own path. A module with an effect, such as a taste, keeps it.
interface PartManifest {
  exports: Record<string, string | { types: string; node?: string; default: string }>;
  sideEffects: false | string[];
}
const folderOf = (part: string): string => dirname(require.resolve(`@abgin/${part}/package.json`));
const uiModules: string[] = [];
for (const part of PARTS) {
  const manifest = JSON.parse(readFileSync(join(folderOf(part), "package.json"), "utf8")) as PartManifest;
  mkdirSync(join(DIST, part), { recursive: true });
  for (const [key, target] of Object.entries(manifest.exports)) {
    if (typeof target === "string") {
      if (key === "./vite-client") copyFileSync(join(folderOf(part), target), join(DIST, part, "vite-client.d.ts"));
      continue;
    }
    const name = key === "." ? "index" : key.slice(2);
    const from = `@abgin/${part}${key.slice(1)}`;
    if (part === "ui") uiModules.push(from);
    const hasDefault = /export\s+(?:default\b|\{[^}]*\bdefault\b)/.test(
      readFileSync(join(folderOf(part), target.default), "utf8"),
    );
    const code = `export * from "${from}";\n${hasDefault ? `export { default } from "${from}";\n` : ""}`;
    writeFileSync(join(DIST, part, `${name}.js`), `${BANNER}\n${code}`);
    writeFileSync(join(DIST, part, `${name}.d.ts`), code);
    const effect = manifest.sideEffects !== false && manifest.sideEffects.includes(target.default);
    if (effect && !pkg.sideEffects.includes(`./dist/${part}/${name}.js`))
      throw new Error(`"sideEffects" of ${pkg.name} doesn't name ./dist/${part}/${name}.js`);
  }
}
writeFileSync(join(DIST, "css", "index.d.ts"), "export {};\n");
const entryCode = readFileSync(join(ROOT, "src", "index.ts"), "utf8");
for (const from of uiModules)
  if (!entryCode.includes(`export * from "${from}";`)) throw new Error(`src/index.ts doesn't pass on ${from}`);

// Style sheets: every file of the packages, minified, under the same names. Glass is in css/ too, for pages that copy only
// that folder. The minifier shortens the layer order statement
// to the layers a file defines later; the whole statement is restored, so that the order is the same whichever file a page
// loads first and whatever layers the page declares in between (BUILD_AND_DISTRIBUTION.md section 4).
const ORDER = "@layer abgin.reset,abgin.tokens,abgin.base,abgin.components,abgin.design,abgin.utilities;";
/** Every style sheet by its place in dist/. */
const sheets = new Map<string, string>();
const read = (part: string, file: string): string => readFileSync(join(folderOf(part), "dist", file), "utf8");
for (const part of PARTS) {
  const dist = join(folderOf(part), "dist");
  for (const path of files(dist)) {
    const file = relative(dist, path).replaceAll("\\", "/");
    if (file.endsWith(".css")) sheets.set(`${part}/${file}`, readFileSync(path, "utf8"));
    // What the style sheets and the people need beside them: pictures, letters with their license, and the lists.
    else if (/\.(?:svg|woff2|json)$/.test(file) || file === "fonts/OFL.txt") {
      if (part === "tailwind") continue;
      mkdirSync(dirname(join(DIST, part, file)), { recursive: true });
      copyFileSync(path, join(DIST, part, file));
    }
  }
}
for (const [name, css] of [...sheets])
  if (/^styles\/glass(?:\.css$|\/)/.test(name)) sheets.set(name.replace("styles/", "css/"), css);
// abgin.css is Standard and Glass in one, and all.css is every component, also those standard.css leaves out.
const registry = JSON.parse(read("css", "components.json")) as {
  components: { name: string; css: string; module: string | null; optional?: boolean }[];
};
sheets.set("css/abgin.css", `${read("css", "standard.css")}\n${read("styles", "glass.css")}`);
sheets.set(
  "css/all.css",
  [read("css", "standard.css"), ...registry.components.filter((c) => c.optional).map((c) => read("css", c.css))].join(
    "\n",
  ),
);
// The same for Glass, whose file has the components of standard.css. The other styles have all of theirs in one file.
sheets.set(
  "styles/glass/all.css",
  [
    read("styles", "glass.css"),
    ...registry.components
      .filter((c) => c.optional && sheets.has(`styles/glass/${c.name}.css`))
      .map((c) => read("styles", `glass/${c.name}.css`)),
  ].join("\n"),
);
for (const [name, original] of sheets) {
  const { code } = transform({ filename: name, code: Buffer.from(original), minify: true, targets: TARGETS });
  let css = code.toString();
  if (original.startsWith("@layer abgin.reset, abgin.tokens,")) {
    // Removed entirely when the file defines every layer in order.
    const statement = /^@layer abgin\.reset[^{;]*;/.exec(css);
    css = ORDER + css.slice(statement ? statement[0].length : 0);
  }
  mkdirSync(dirname(join(DIST, name)), { recursive: true });
  writeFileSync(join(DIST, name), `/*! ${pkg.name} ${pkg.version} | MIT License | ${name} */\n${css}`);
}

// Checked against the registry and the tokens: every style sheet and behavior of a component is here, and minification
// dropped no custom property.
const glassPatches = (
  JSON.parse(read("styles", "styles.json")) as {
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
  const kept = declared(readFileSync(join(DIST, name), "utf8"));
  const lost = [...declared(original)].filter((p) => !kept.has(p));
  if (lost.length) throw new Error(`${name} lost ${lost.join(", ")}`);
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
