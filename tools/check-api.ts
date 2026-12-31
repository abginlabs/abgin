// Compare the built public API against the reviewed inventory. Update with --write when reviewing an API change.
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";
import { classesIn, OPTIONAL_STYLESHEETS } from "../packages/css/scripts/build.ts";

const root = join(import.meta.dirname, "..");
const css = join(root, "packages", "css", "dist");
const spec = readFileSync(join(root, "docs", "spec", "COMPONENT_STANDARD.md"), "utf8");
const classes = JSON.parse(readFileSync(join(css, "classes.json"), "utf8")) as {
  components: Record<string, { classes: string[] }>;
  utilities: string[];
};
const configuration = spec.split("### 2.6 Configuration attributes")[1]?.split("### 2.7 Optional prefix")[0] ?? "";
const attributes = Array.from(configuration.matchAll(/^\| `([a-z-]+)` \| (.+?) \|/gm), ([, name, values]) => ({
  name,
  values,
}));
if (!attributes.length) throw new Error("The configuration attribute table is missing.");
const optionalStylesheets = new Map(OPTIONAL_STYLESHEETS.map((name) => [name, readFileSync(join(css, name), "utf8")]));
const componentSheets = Object.keys(classes.components).map((name) =>
  readFileSync(join(css, "components", `${name}.css`), "utf8"),
);
// Standard and Glass, which @abgin/styles builds from the same tokens.
const publicCss = [
  readFileSync(join(css, "standard.css"), "utf8"),
  readFileSync(join(root, "packages", "styles", "dist", "glass.css"), "utf8"),
  ...componentSheets,
  ...optionalStylesheets.values(),
];
const customProperties = [
  ...new Set(
    publicCss.flatMap((sheet) =>
      (sheet.match(/--ab-[\w-]+/g) ?? []).filter((name) => !name.startsWith("--ab-private-")),
    ),
  ),
].sort();

interface Manifest {
  name: string;
  exports: Record<string, string | { types?: string }>;
}

const packages = readdirSync(join(root, "packages"))
  .sort()
  .map((directory) => {
    const path = join(root, "packages", directory);
    const manifest = JSON.parse(readFileSync(join(path, "package.json"), "utf8")) as Manifest;
    // A path with a star (`@abgin/abgin/ui/*`) passes on another package, whose names are listed there.
    const entries = Object.entries(manifest.exports).sort(([a], [b]) => (a < b ? -1 : 1));
    const declarations = Object.fromEntries(
      entries.flatMap(([entry, target]) =>
        typeof target !== "string" && target.types && !entry.includes("*") ? [[entry, join(path, target.types)]] : [],
      ),
    );
    return { name: manifest.name, entries, declarations };
  });

const program = ts.createProgram(
  packages.flatMap((pkg) => Object.values(pkg.declarations)),
  {
    module: ts.ModuleKind.NodeNext,
    noEmit: true,
    skipLibCheck: true,
  },
);
const checker = program.getTypeChecker();
const inventory = {
  schema: "abgin-public-api/1",
  packages: packages.map(({ name, entries, declarations }) => ({
    name,
    exports: Object.fromEntries(entries),
    declarations: Object.fromEntries(
      Object.entries(declarations).map(([entry, path]) => {
        const source = program.getSourceFile(path);
        const symbol = source && checker.getSymbolAtLocation(source);
        if (!symbol) throw new Error(`Unable to read declarations for ${name} ${entry}. Build the packages first.`);
        return [
          entry,
          checker
            .getExportsOfModule(symbol)
            .map((item) => item.getName())
            .sort(),
        ];
      }),
    ),
  })),
  classes: Object.fromEntries(Object.entries(classes.components).map(([name, component]) => [name, component.classes])),
  optionalStylesheets: Object.fromEntries(
    Array.from(optionalStylesheets, ([name, sheet]) => {
      const family = name.slice(0, -".css".length);
      return [name, classesIn(sheet, name).filter((cls) => cls === family || cls.startsWith(`${family}-`))];
    }),
  ),
  utilities: classes.utilities,
  attributes,
  customProperties,
  events: ["abgin:select"],
};

const file = join(root, "docs", "public-api.json");
const actual = `${JSON.stringify(inventory, null, 2)}\n`;
if (process.argv.includes("--write")) {
  writeFileSync(file, actual);
  console.log("Wrote docs/public-api.json.");
} else if (readFileSync(file, "utf8").replaceAll("\r\n", "\n") !== actual) {
  console.error("The built public API differs from docs/public-api.json. Review the change before updating it.");
  process.exitCode = 1;
} else {
  console.log(`Public API matches the inventory for ${String(packages.length)} packages.`);
}
