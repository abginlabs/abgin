import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { lstatSync, readFileSync, realpathSync } from "node:fs";
import { isAbsolute, join, posix, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const root = resolve(import.meta.dirname, "..");
export const documentationRoot = join(root, "examples", "documentation");

interface CatalogComponent {
  name: string;
  base: string;
  css: string;
  optional?: boolean;
  javascript: string;
  module: string | null;
}

interface Specimen {
  anchor: string;
  interaction: "static" | "native" | "enhanced" | "optical";
}

interface Example {
  id: string;
  page: string;
  sources: string[];
  components: Record<string, Specimen>;
  features?: Record<string, string>;
}

export interface Inventory {
  version: number;
  examples: Example[];
}

const idPattern = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
const sourcePath =
  /^(?:[a-z][a-z0-9-]*\.html|src\/(?:catalog\/)?[a-z][a-z0-9-]*\.(?:css|js|ts)|assets\/[a-z][a-z0-9-]*\.(?:png|webp|jpg|svg))$/;
const packagePath = /^@abgin\/(?:core|css|glass|styles|ui)(?:\/[a-z0-9][a-z0-9./-]*)?$/;

export function documentationInventory(): Inventory {
  return JSON.parse(readFileSync(join(documentationRoot, "examples.json"), "utf8")) as Inventory;
}

function sourceBytes(root: string, path: string): Buffer {
  if (!sourcePath.test(path)) throw new Error(`Disallowed example path ${path}`);
  const file = join(root, path);
  const physicalPath = relative(realpathSync(root), realpathSync(file));
  if (!lstatSync(file).isFile() || isAbsolute(physicalPath) || physicalPath.startsWith(`..${sep}`))
    throw new Error(`Example file escapes its source root: ${path}`);
  return readFileSync(file);
}

function importsIn(path: string, source: string): string[] {
  if (path.endsWith(".html"))
    return Array.from(
      source.matchAll(/<(?:link|script|img|source)\b[^>]*?\s(?:href|src)="([^"]+)"/g),
      (match) => match[1]!,
    );
  if (path.endsWith(".css")) return Array.from(source.matchAll(/@import\s+"([^"]+)"/g), (match) => match[1]!);
  if (!/\.[jt]s$/.test(path)) return [];

  const imports: string[] = [];
  function visit(node: ts.Node) {
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier) {
      if (ts.isStringLiteral(node.moduleSpecifier)) imports.push(node.moduleSpecifier.text);
    }
    if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
      const specifier = node.arguments[0];
      if (!specifier || !ts.isStringLiteral(specifier)) throw new Error(`Use a literal dynamic import in ${path}`);
      imports.push(specifier.text);
    }
    ts.forEachChild(node, visit);
  }
  visit(ts.createSourceFile(path, source, ts.ScriptTarget.Latest));
  return imports;
}

/** Uses the installed candidate when its package.json is supplied, otherwise the built workspace exports. */
export function validateDocumentationInventory(
  inventory: Inventory,
  installedManifest?: string,
  sourceRoot = documentationRoot,
  readImports = importsIn,
) {
  if (inventory.version !== 1 || !Array.isArray(inventory.examples)) throw new Error("Invalid example inventory");
  const require = createRequire(installedManifest ?? join(root, "apps", "playground", "package.json"));
  const { components } = require("@abgin/css/components.json") as { components: CatalogComponent[] };
  const catalog = new Map(components.map((component) => [component.name, component]));
  const classes = require("@abgin/css/classes.json") as {
    utilities: string[];
    components: Record<string, { classes: string[] }>;
  };
  const publicClasses = new Set([
    ...classes.utilities,
    ...Object.values(classes.components).flatMap((record) => record.classes),
  ]);
  const featureImports = new Map([
    ["background", "@abgin/css/background.css"],
    ["prose", "@abgin/css/prose.css"],
    ["clipboard", "@abgin/ui/clipboard"],
  ]);
  const usedFeatures = new Set<string>();
  const coverage = new Set<string>();
  const ids = new Set<string>();
  const pages = new Set<string>();
  const results = inventory.examples.map((example) => {
    const { id, page, sources, components, features = {} } = example;
    if (!idPattern.test(id) || ids.has(id)) throw new Error(`Invalid or duplicate example ID ${id}`);
    ids.add(id);
    if (!page.endsWith(".html") || pages.has(page)) throw new Error(`Invalid or duplicate example page ${page}`);
    pages.add(page);
    const paths = [page, ...sources];
    if (new Set(paths).size !== paths.length) throw new Error(`Duplicate source in ${id}`);
    const files = new Map(paths.map((path) => [path, sourceBytes(sourceRoot, path)]));
    const html = files.get(page)!.toString("utf8");
    const anchors = Array.from(html.matchAll(/\sid="([^"]+)"/g), (match) => match[1]!);
    if (new Set(anchors).size !== anchors.length) throw new Error(`Duplicate HTML ID in ${page}`);
    const imports = new Set<string>();
    const visited = new Set<string>();
    function walk(path: string) {
      if (visited.has(path)) return;
      visited.add(path);
      for (const specifier of readImports(path, files.get(path)!.toString("utf8"))) {
        if (packagePath.test(specifier)) {
          require.resolve(specifier);
          imports.add(specifier);
        } else {
          if (!specifier.startsWith("./") && !specifier.startsWith("../"))
            throw new Error(`Invalid dependency ${specifier} in ${path}`);
          const dependency = posix.join(posix.dirname(path), specifier);
          if (!files.has(dependency)) throw new Error(`Undeclared source ${dependency} in ${id}`);
          walk(dependency);
        }
      }
    }
    walk(page);
    if (visited.size !== paths.length) throw new Error(`Unused canonical source in ${id}`);
    const css = [...imports].filter((specifier) => specifier.endsWith(".css"));
    const stylesheetClasses = new Set(publicClasses);
    for (const path of sources.filter((path) => path.endsWith(".css"))) {
      for (const match of files
        .get(path)!
        .toString("utf8")
        .matchAll(/\.([a-z][a-z0-9-]*)\b/g))
        stylesheetClasses.add(match[1]!);
    }
    for (const capability of ["background", "prose"]) {
      const optional = featureImports.get(capability)!;
      if (!imports.has(optional)) continue;
      const source = readFileSync(require.resolve(optional), "utf8");
      for (const match of source.matchAll(/\.([a-z][a-z0-9-]*)\b/g)) stylesheetClasses.add(match[1]!);
    }
    const usedClasses = new Set(
      Array.from(html.matchAll(/\sclass="([^"]+)"/g), (match) => match[1]!.split(/\s+/)).flat(),
    );
    for (const name of usedClasses) {
      if (!stylesheetClasses.has(name)) throw new Error(`Unknown class ${name} in ${page}`);
    }
    for (const [component, { anchor, interaction }] of Object.entries(components)) {
      const metadata = catalog.get(component);
      if (!metadata) throw new Error(`Unknown component ${component} in ${id}`);
      const renderedByBehavior = interaction === "enhanced" && metadata.module && imports.has(metadata.module);
      if (!anchors.includes(anchor) || (!usedClasses.has(metadata.base) && !renderedByBehavior))
        throw new Error(`Missing ${component} specimen ${page}#${anchor}`);
      if (!(["static", "native", "enhanced", "optical"] as const).includes(interaction))
        throw new Error(`Invalid interaction for ${component} in ${id}`);
      if (
        !imports.has(`@abgin/css/${metadata.css}`) &&
        (metadata.optional || !css.some((name) => /\/(?:abgin|standard)\.css$/.test(name)))
      )
        throw new Error(`Missing stylesheet for ${component} in ${id}`);
      if (
        metadata.module &&
        (metadata.javascript === "required" || interaction === "enhanced") &&
        !imports.has(metadata.module)
      )
        throw new Error(`Missing ${metadata.module} setup for ${id}`);
      if (
        interaction === "optical" &&
        !["@abgin/glass/loader", "@abgin/glass/webgl", "@abgin/css/surfaces.json"].every((entry) => imports.has(entry))
      )
        throw new Error(`Missing optical setup for ${id}`);
      coverage.add(component);
    }
    for (const [feature, anchor] of Object.entries(features)) {
      const entry = featureImports.get(feature);
      if (!entry || !anchors.includes(anchor) || !imports.has(entry))
        throw new Error(`Invalid ${feature} specimen in ${id}`);
      usedFeatures.add(feature);
    }
    return {
      id,
      page,
      components,
      features,
      imports: [...imports].sort(),
      sources: [...files].map(([path, bytes]) => ({
        path,
        bytes: bytes.length,
        sha256: createHash("sha256").update(bytes).digest("hex"),
      })),
    };
  });
  const missing = [...catalog.keys()].filter((name) => !coverage.has(name));
  if (missing.length) throw new Error(`Missing component coverage: ${missing.join(", ")}`);
  if (usedFeatures.size !== featureImports.size) throw new Error("Missing optional feature specimens");
  return { componentCount: coverage.size, examples: results };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const installedManifest = process.argv[2];
  const result = validateDocumentationInventory(
    documentationInventory(),
    installedManifest && resolve(installedManifest),
  );
  console.log(JSON.stringify(result, null, 2));
}
