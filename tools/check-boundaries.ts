// Package-boundary check (ARCHITECTURE.md sections 4 and 5). Reads every workspace package manifest and every
// import in packages/*/src (static, re-export, and dynamic), and fails on a prohibited dependency, an import of
// an undeclared package, an import of a non-exported (internal) path, a Node.js built-in in browser code (only the
// packages that run in Node.js, @abgin/create and @abgin/mcp, may use them), a framework dependency, or an export that points outside the build
// output. A bundling package (`@abgin/abgin`, D-100) declares the Abgin packages its build output contains as
// devDependencies and must not depend on them at run time. A behavior never knows the style (LOOK_CONTRACT.md section
// 7, rule 1): code in @abgin/ui, @abgin/widgets, @abgin/move and @abgin/core reads no data-style, data-design or data-material, names no style, and
// takes from @abgin/core/config only what has nothing to do with the style. configure() and resolve() in core's own
// config.ts are the one place that reads them, for the page to set.
// Usage: node tools/check-boundaries.ts (writes artifacts/verification/package-graph.json)

import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

interface Manifest {
  name: string;
  private?: boolean;
  sideEffects?: boolean | string[];
  exports?: Record<string, unknown>;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
  imports?: Record<string, unknown>;
}

export interface Edge {
  from: string;
  to: string;
  kind: "dependency" | "bundled" | "import";
  file?: string;
  specifier?: string;
}

export interface BoundaryReport {
  schema: "abgin-package-graph/1";
  generatedBy: string;
  packages: {
    name: string;
    private: boolean;
    sideEffects: boolean | string[] | null;
    exports: string[];
    dependencies: string[];
    bundles: string[];
    allowedAbginDependencies: readonly string[] | null;
  }[];
  edges: Edge[];
  notScaffolded: string[];
  violations: string[];
}

/** Allowed runtime dependencies on other Abgin packages (ARCHITECTURE.md section 4). */
export const ALLOWED: Readonly<Record<string, readonly string[]>> = {
  "@abgin/core": [],
  "@abgin/css": [],
  "@abgin/icons": [],
  "@abgin/ui": ["@abgin/core"],
  "@abgin/glass": ["@abgin/core"],
  "@abgin/styles": ["@abgin/core"],
  "@abgin/widgets": ["@abgin/core"],
  "@abgin/move": ["@abgin/core", "@abgin/ui"],
  "@abgin/taste": ["@abgin/core"],
  "@abgin/tailwind": ["@abgin/css"],
  "@abgin/abgin": ["@abgin/core", "@abgin/css", "@abgin/styles", "@abgin/ui", "@abgin/glass"],
  "@abgin/create": ["@abgin/css"],
  // What it knows is written into its build (D-143).
  "@abgin/mcp": [],
};
/** Packages that run in Node.js and may use its built-ins (D-111, D-143). Everything else runs in browsers. */
export const NODE_PACKAGES: ReadonlySet<string> = new Set(["@abgin/create", "@abgin/mcp"]);
/** Build tools inside a browser package: the plugin for Vite and what it makes a theme with (D-142). No page loads them. */
export const NODE_FILES: ReadonlySet<string> = new Set(["packages/css/src/vite.ts", "packages/css/src/theme-build.ts"]);
/** Packages whose build output contains the Abgin packages they import (D-100). */
export const BUNDLES: ReadonlySet<string> = new Set(["@abgin/abgin"]);
const REPORT_DIR = join(ROOT, "artifacts", "verification");
/** The packages of behaviors, which show state with native attributes and ARIA and never read the style. */
const BEHAVIOR_PACKAGES: ReadonlySet<string> = new Set(["@abgin/ui", "@abgin/widgets", "@abgin/move", "@abgin/core"]);
/** The one file of them that reads the style: the page's configuration. */
const CONFIG_FILE = "src/config.ts";
/** What a behavior must not read: the attributes that pick a style, and the names of the styles. */
const STYLE_READS: readonly RegExp[] = [
  /data-(?:\$\{[^}]*\}|[a-z][a-z0-9]*-)?(?:style|design|material)\b/,
  /dataset\s*(?:\.|\[\s*["'`])(?:style|design|material)\b/,
  /\battributeName\(\s*["'`](?:style|material)["'`]/,
  /["'`](?:standard|glass|neumorphism|clay|jelly|skeuo)["'`]/,
];
/** What a behavior may take from @abgin/core/config. */
const CONFIG_FOR_BEHAVIORS: ReadonlySet<string> = new Set(["readPrefix", "assertPrefix"]);
const FRAMEWORKS = /^(react|react-dom|vue|@vue\/.*|svelte|@angular\/.*|preact|solid-js|laravel-.*|livewire|htmx\.org)$/;
const IMPORT =
  /(?:^|[\s;}])(?:import|export)\s+(?:type\s+)?(?:[^'"`;]*?\sfrom\s+)?["']([^"']+)["']|import\(\s*["']([^"']+)["']\s*\)/g;

function sourceFiles(dir: string): string[] {
  let names: string[];
  try {
    names = readdirSync(dir);
  } catch {
    return [];
  }
  return names.flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? sourceFiles(path) : /\.(ts|js|mjs)$/.test(name) ? [path] : [];
  });
}

function exportTargets(exports: Record<string, unknown>): string[] {
  return Object.values(exports).flatMap((t) =>
    typeof t === "string" ? [t] : Object.values(t as Record<string, string>).filter((v) => typeof v === "string"),
  );
}

function isExported(exportsMap: Record<string, unknown>, subpath: string): boolean {
  return Object.keys(exportsMap).some((key) => {
    if (key === subpath) return true;
    if (!key.includes("*")) return false;
    const pattern = new RegExp(`^${key.replace(/[.]/g, "\\.").replace("*", "[^/]+")}$`);
    return pattern.test(subpath);
  });
}

/** Checks the workspace at `root` (a directory with packages/<dir>/package.json and src/). */
export function checkBoundaries(root: string): BoundaryReport {
  const packages = readdirSync(join(root, "packages")).map((dir) => {
    const path = join(root, "packages", dir);
    return { dir: path, manifest: JSON.parse(readFileSync(join(path, "package.json"), "utf8")) as Manifest };
  });
  const byName = new Map(packages.map((p) => [p.manifest.name, p]));
  const violations: string[] = [];
  const edges: Edge[] = [];

  for (const { dir, manifest } of packages) {
    const name = manifest.name;
    const allowed = ALLOWED[name];
    if (!allowed) {
      violations.push(`${name}: not an approved package (ARCHITECTURE.md section 3)`);
      continue;
    }
    const runtime = { ...manifest.dependencies, ...manifest.peerDependencies, ...manifest.optionalDependencies };
    const bundled = BUNDLES.has(name)
      ? Object.keys(manifest.devDependencies ?? {}).filter((dep) => dep.startsWith("@abgin/"))
      : [];
    for (const dep of bundled) {
      edges.push({ from: name, to: dep, kind: "bundled" });
      if (!allowed.includes(dep)) violations.push(`${name}: must not bundle ${dep}`);
    }
    if (bundled.length) {
      for (const dep of Object.keys(runtime))
        if (dep.startsWith("@abgin/"))
          violations.push(`${name}: bundles the Abgin packages it uses and must not depend on ${dep} at run time`);
    }
    for (const dep of Object.keys(runtime)) {
      if (FRAMEWORKS.test(dep)) violations.push(`${name}: depends on the framework ${dep}`);
      if (dep.startsWith("@abgin/") || dep === "abgin") {
        edges.push({ from: name, to: dep, kind: "dependency" });
        if (!allowed.includes(dep)) violations.push(`${name}: must not depend on ${dep}`);
      }
    }
    for (const target of exportTargets(manifest.exports ?? {})) {
      if (!/^\.\/(dist\/|package\.json$)/.test(target))
        violations.push(`${name}: export target ${target} is outside dist/`);
    }
    if (manifest.sideEffects === undefined) violations.push(`${name}: sideEffects is not declared`);
    for (const file of sourceFiles(join(dir, "src"))) {
      const where = relative(root, file).replaceAll("\\", "/");
      if (BEHAVIOR_PACKAGES.has(name) && relative(dir, file).replaceAll("\\", "/") !== CONFIG_FILE) {
        const code = readFileSync(file, "utf8").replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, "");
        for (const pattern of STYLE_READS)
          if (pattern.test(code)) violations.push(`${where}: a behavior reads the style (${pattern.source})`);
        for (const imported of code.matchAll(
          /import\s*(?:type\s*)?\{([^}]*)\}\s*from\s*["'`]@abgin\/core\/config["'`]/g,
        ))
          for (const binding of imported[1]!.split(",")) {
            const id = binding
              .trim()
              .replace(/^type\s+/, "")
              .split(/\s+as\s+/)[0]!;
            if (id && !CONFIG_FOR_BEHAVIORS.has(id) && !/^[A-Z]/.test(id))
              violations.push(`${where}: a behavior takes ${id} from @abgin/core/config, which reads the style`);
          }
      }
      for (const match of readFileSync(file, "utf8").matchAll(IMPORT)) {
        const specifier = match[1] ?? match[2] ?? "";
        if (specifier.startsWith(".")) continue;
        // A subpath import (`#data`) is the package's own file, declared in its `imports` field.
        if (specifier.startsWith("#")) {
          if (!manifest.imports || !(specifier in manifest.imports))
            violations.push(`${where}: imports ${specifier}, which the "imports" field of ${name} does not declare`);
          continue;
        }
        if (specifier.startsWith("node:")) {
          if (NODE_PACKAGES.has(name) || NODE_FILES.has(where.replaceAll("\\", "/"))) continue;
          violations.push(`${where}: imports ${specifier} (browser packages must not depend on Node.js built-ins)`);
          continue;
        }
        const target = specifier.startsWith("@")
          ? specifier.split("/").slice(0, 2).join("/")
          : (specifier.split("/")[0] ?? "");
        edges.push({ from: name, to: target, kind: "import", file: where, specifier });
        if (FRAMEWORKS.test(target)) violations.push(`${where}: imports the framework ${target}`);
        if (!(target in runtime) && !bundled.includes(target))
          violations.push(`${where}: imports ${target}, which ${name} does not declare as a dependency`);
        if ((target.startsWith("@abgin/") || target === "abgin") && !allowed.includes(target)) {
          violations.push(`${where}: ${name} must not import ${target}`);
        }
        const targetPackage = byName.get(target);
        if (targetPackage && !isExported(targetPackage.manifest.exports ?? {}, `.${specifier.slice(target.length)}`)) {
          violations.push(`${where}: ${specifier} is not a public entry point of ${target}`);
        }
      }
    }
  }

  return {
    schema: "abgin-package-graph/1",
    generatedBy: "tools/check-boundaries.ts",
    packages: packages.map(({ manifest }) => ({
      name: manifest.name,
      private: manifest.private ?? false,
      sideEffects: manifest.sideEffects ?? null,
      exports: Object.keys(manifest.exports ?? {}),
      dependencies: Object.keys(manifest.dependencies ?? {}),
      bundles: BUNDLES.has(manifest.name)
        ? Object.keys(manifest.devDependencies ?? {}).filter((dep) => dep.startsWith("@abgin/"))
        : [],
      allowedAbginDependencies: ALLOWED[manifest.name] ?? null,
    })),
    edges,
    notScaffolded: Object.keys(ALLOWED).filter((n) => !byName.has(n)),
    violations,
  };
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const report = checkBoundaries(ROOT);
  const reportPath = join(REPORT_DIR, "package-graph.json");
  mkdirSync(REPORT_DIR, { recursive: true });
  writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`);
  const lines = report.packages.map(
    (p) =>
      `  ${p.name} -> ${p.dependencies.filter((d) => d.startsWith("@abgin/")).join(", ") || "(none)"}` +
      (p.bundles.length ? ` (bundles ${p.bundles.join(", ")})` : ""),
  );
  console.log(
    `Package graph (${report.packages.length} packages; not yet scaffolded: ${report.notScaffolded.join(", ") || "none"}):`,
  );
  console.log(lines.join("\n"));
  console.log(`Import edges checked: ${report.edges.filter((e) => e.kind === "import").length}`);
  console.log(`Report: ${relative(ROOT, reportPath).replaceAll("\\", "/")}`);
  if (report.violations.length) {
    console.error(`Boundary violations:\n- ${report.violations.join("\n- ")}`);
    process.exit(1);
  }
  console.log("No boundary violations.");
}
