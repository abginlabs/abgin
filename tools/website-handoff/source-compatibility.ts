import { deepStrictEqual } from "node:assert";
import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import ts from "typescript";

const packages = ["@abgin/core", "@abgin/css", "@abgin/ui", "@abgin/glass", "@abgin/tailwind", "abgin"];
const metadataPaths = ["components.json", "classes.json", "tokens.json", "surfaces.json"];

export type ApprovedPackages = ReadonlyMap<
  string,
  { manifest: Record<string, unknown>; files: ReadonlyMap<string, Buffer> }
>;

export type ReleaseStatus = "candidate" | "stable" | "prerelease";

function packageFile(path: string) {
  return (
    /^package\.json$|^(?:dist\/[a-zA-Z0-9._-]+(?:\/[a-zA-Z0-9._-]+)*)$/.test(path) &&
    path.split("/").every((part) => part !== "." && part !== ".." && !part.endsWith("."))
  );
}

export function extractApprovedInstallation(
  root: string,
  approvedPackages: ApprovedPackages,
  frameworkVersion: string,
  status: ReleaseStatus,
) {
  if (approvedPackages.size !== packages.length) throw new Error("The coordinated package set is incomplete.");
  for (const name of packages) {
    const pkg = approvedPackages.get(name);
    if (
      !pkg ||
      pkg.manifest["name"] !== name ||
      pkg.manifest["version"] !== frameworkVersion ||
      (status === "candidate" ? pkg.manifest["private"] !== true : pkg.manifest["private"] === true)
    ) {
      throw new Error(`The accepted package identity differs for ${name}.`);
    }
    const manifestBytes = pkg.files.get("package.json");
    if (!manifestBytes) throw new Error(`No package manifest is available for ${name}.`);
    deepStrictEqual(JSON.parse(manifestBytes.toString("utf8")), pkg.manifest, `Invalid verified manifest for ${name}`);
    for (const [file, contents] of pkg.files) {
      if (file !== "package.json" && !file.startsWith("dist/")) continue;
      if (!packageFile(file)) throw new Error(`Unexpected installed file ${name}/${file}.`);
      const path = join(root, "node_modules", name, file);
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, contents, { flag: "wx" });
    }
  }
  const manifest = join(root, "package.json");
  writeFileSync(manifest, '{"private":true}', { flag: "wx" });
  return manifest;
}

interface ComponentIndex {
  components: { name: string; base: string; css: string }[];
}

interface ClassIndex {
  components: Record<string, { classes: string[] }>;
  utilities: string[];
}

interface PublicApi {
  schema: string;
  packages: {
    name: string;
    exports: Record<string, string | { types?: string }>;
    declarations: Record<string, string[]>;
  }[];
  classes: Record<string, string[]>;
  utilities: string[];
  optionalStylesheets: Record<string, string[]>;
  customProperties: string[];
}

export function verifyPublicDocumentation(
  read: (path: string) => Buffer,
  installedManifest: string,
  approvedPackages: ApprovedPackages,
) {
  const require = createRequire(installedManifest);
  const css = approvedPackages.get("@abgin/css")!;
  const packageRoot = join(dirname(installedManifest), "node_modules", "@abgin", "css");
  function readMetadata(file: string): unknown {
    const bytes = css.files.get(`dist/${file}`);
    if (!bytes || require.resolve(`@abgin/css/${file}`) !== join(packageRoot, "dist", file)) {
      throw new Error(`The accepted CSS metadata export for ${file} differs.`);
    }
    return JSON.parse(bytes.toString("utf8"));
  }
  const metadata = new Map(metadataPaths.map((file) => [file, readMetadata(file)]));
  const components = metadata.get("components.json") as ComponentIndex;
  const classes = metadata.get("classes.json") as ClassIndex;
  const api = JSON.parse(read("docs/public-api.json").toString("utf8")) as PublicApi;
  if (api.schema !== "abgin-public-api/1") throw new Error("Unsupported public API inventory.");
  deepStrictEqual(
    api.packages.map(({ name }) => name).sort(),
    [...packages].sort(),
    "The public API package set differs",
  );
  deepStrictEqual(
    api.classes,
    Object.fromEntries(Object.entries(classes.components).map(([name, item]) => [name, item.classes])),
    "The public API class inventory differs from the accepted package",
  );
  deepStrictEqual(api.utilities, classes.utilities, "The public utility list differs from the accepted package");

  const catalog = read("docs/components/README.md").toString("utf8");
  const catalogRows = [...catalog.matchAll(/^\|\s*\[[^\]]+\]\(([a-z][a-z0-9-]*\.md)\)\s*\|\s*([^|]+)\|/gm)];
  deepStrictEqual(
    catalogRows.map(([, file]) => file).sort(),
    components.components.map(({ name }) => name + ".md").sort(),
    "The component catalog differs from the accepted package",
  );
  for (const { name, base } of components.components) {
    const row = catalogRows.find(([, file]) => file === name + ".md");
    if (!row?.[2]?.includes("`" + base + "`")) throw new Error(`Incorrect catalog class for ${name}.`);
    const guide = read(`docs/components/${name}.md`).toString("utf8");
    const section = guide.split(/^## Classes[ \t]*\r?$/m)[1]?.split(/^## /m)[0] ?? "";
    const documented = new Set(
      [...section.matchAll(/^\|[ \t]*([^|\n]+)\|/gm)].flatMap(([, cell]) =>
        [...cell!.matchAll(/`([a-z0-9-]+)`/g)].map(([, cls]) => cls),
      ),
    );
    const shipped = classes.components[name]?.classes;
    if (
      !shipped ||
      !documented.size ||
      shipped.length !== documented.size ||
      shipped.some((cls) => !documented.has(cls))
    ) {
      throw new Error(`The ${name} Classes table differs from the accepted package.`);
    }
  }

  const sheets = ["abgin.css", ...components.components.map(({ css }) => css), ...Object.keys(api.optionalStylesheets)];
  const customProperties = new Set<string>();
  for (const sheet of sheets) {
    const contents = css.files.get("dist/" + sheet)?.toString("utf8");
    if (!contents) throw new Error(`The accepted CSS package is missing ${sheet}.`);
    const classes = api.optionalStylesheets[sheet];
    if (classes) {
      const family = sheet.slice(0, -".css".length);
      const listed = new Set(
        [...contents.matchAll(/\.([a-z][a-z0-9-]*)\b/g)]
          .map(([, value]) => value!)
          .filter((name) => name === family || name.startsWith(family + "-")),
      );
      deepStrictEqual([...listed].sort(), [...classes].sort(), `Optional stylesheet classes differ for ${sheet}`);
    }
    for (const name of contents.match(/--ab-[\w-]+/g) ?? []) {
      if (!name.startsWith("--ab-private-")) customProperties.add(name);
    }
  }
  deepStrictEqual(
    [...customProperties].sort(),
    api.customProperties,
    "The custom properties differ from the accepted package",
  );

  const declarations = api.packages.flatMap(({ name, exports, declarations }) => {
    const pkg = approvedPackages.get(name)!;
    deepStrictEqual(exports, pkg.manifest["exports"], `The public exports differ for ${name}`);
    const typed = Object.entries(exports).flatMap(([entry, target]) =>
      typeof target === "object" && target.types ? [[entry, target.types] as const] : [],
    );
    deepStrictEqual(
      typed.map(([entry]) => entry).sort(),
      Object.keys(declarations).sort(),
      `Typed entry points differ for ${name}`,
    );
    return typed.map(([entry, path]) => {
      const file = path.replace(/^\.\//, "");
      if (!path.startsWith("./") || !packageFile(file) || !pkg.files.has(file)) {
        throw new Error(`Missing accepted declaration for ${name} ${entry}.`);
      }
      const root = dirname(require.resolve(name + "/package.json"));
      return { name, entry, path: join(root, file), symbols: declarations[entry] };
    });
  });
  const program = ts.createProgram(
    declarations.map(({ path }) => path),
    {
      module: ts.ModuleKind.NodeNext,
      noEmit: true,
      skipLibCheck: true,
      types: [],
    },
  );
  const checker = program.getTypeChecker();
  for (const { name, entry, path, symbols } of declarations) {
    const source = program.getSourceFile(path);
    const module = source && checker.getSymbolAtLocation(source);
    if (!module) throw new Error(`Unreadable accepted declaration for ${name} ${entry}.`);
    deepStrictEqual(
      checker
        .getExportsOfModule(module)
        .map((symbol) => symbol.getName())
        .sort(),
      symbols,
      `Documented declarations differ for ${name} ${entry}`,
    );
  }
  const symbols = new Map(
    api.packages.flatMap(({ name, declarations }) =>
      Object.entries(declarations).map(
        ([entry, names]) => [entry === "." ? name : name + "/" + entry.slice(2), new Set(names)] as const,
      ),
    ),
  );
  const classNames = new Set([
    ...classes.utilities,
    ...Object.values(classes.components).flatMap(({ classes }) => classes),
    ...Object.values(api.optionalStylesheets).flat(),
  ]);
  return {
    components: components.components.map(({ name }) => name),
    declarations: declarations.length,
    symbols,
    classNames,
  };
}
