// Packed-package verification (BUILD_AND_DISTRIBUTION.md section 12): packs every package as a publish would (pnpm pack,
// which resolves workspace ranges), lists the actual archive contents, and installs the tarballs with npm
// into copies of the examples in a temporary directory outside the workspace, so nothing resolves through workspace
// links. It builds each example, measures what the builds produce, checks that every entry point imports in Node.js
// without a DOM (server rendering), and runs the examples' smoke tests in the browsers (tests/consumers).
//
// Usage: node tools/consumers.ts [--only a,b] [--skip a,b] [--no-browsers]   (after pnpm run build; needs the network)
// Laravel needs PHP 8.3+ and Composer on PATH; Django needs Python 3.12+ (ABGIN_PYTHON, or `python` on PATH). An example
// whose tools are missing is reported as not run. Writes artifacts/verification/consumers.{json,md}.

import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, isAbsolute, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { brotliCompressSync, constants, gzipSync } from "node:zlib";
import { readPackageTarball } from "./package-tarball.ts";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const WORK = mkdtempSync(join(tmpdir(), "abgin-consumers-"));
const TARBALLS = join(WORK, "tarballs");
const REPORT_DIR = join(ROOT, "artifacts", "verification");
const EXAMPLES = [
  "html",
  "vite-ts",
  "tailwind",
  "documentation",
  "react",
  "vue",
  "create",
  "laravel",
  "django",
] as const;
const LARAVEL = { skeleton: "laravel/laravel:13.11.0", livewire: "livewire/livewire:4.4.10" };

const args = process.argv.slice(2);
const listArg = (name: string): string[] | null => {
  const i = args.indexOf(name);
  return i >= 0 ? (args[i + 1] ?? "").split(",").filter(Boolean) : null;
};
const only = listArg("--only");
const skip = listArg("--skip") ?? [];
const selected = EXAMPLES.filter((e) => (!only || only.includes(e)) && !skip.includes(e));

type Status = "passed" | "failed" | "not run";
interface Step {
  name: string;
  status: Status;
  detail?: string;
  seconds?: number;
}
interface Asset {
  file: string;
  bytes: number;
  gzip: number;
  brotli: number;
}
interface ExampleResult {
  name: string;
  steps: Step[];
  assets: Asset[];
  abginPackages: Record<string, string[]>;
  installed?: Record<string, { path: string; verifiedFiles: number }>;
}

function run(command: string, commandArgs: string[], cwd: string, env: NodeJS.ProcessEnv = {}): string {
  const result = spawnSync(command, commandArgs, {
    cwd,
    encoding: "utf8",
    // npm, composer, and a bare python are command scripts on Windows; an absolute path is run as it is.
    shell: process.platform === "win32" && !isAbsolute(command),
    env: { ...process.env, ...env },
    maxBuffer: 64 * 1024 * 1024,
  });
  if (result.status !== 0)
    throw new Error(
      `${command} ${commandArgs.join(" ")} (in ${cwd}) exited with ${String(result.status)}:\n${(result.stdout + result.stderr).slice(-3000)}`,
    );
  return result.stdout;
}

function step(result: ExampleResult, name: string, work: () => string | undefined): boolean {
  const started = Date.now();
  try {
    const detail = work();
    result.steps.push({
      name,
      status: "passed",
      seconds: (Date.now() - started) / 1000,
      ...(detail ? { detail } : {}),
    });
    console.log(`  ${result.name}: ${name} passed`);
    return true;
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    result.steps.push({ name, status: "failed", detail, seconds: (Date.now() - started) / 1000 });
    console.error(`  ${result.name}: ${name} FAILED\n${detail}`);
    return false;
  }
}

function sizes(file: string): Asset {
  const code = readFileSync(file);
  return {
    file,
    bytes: code.length,
    gzip: gzipSync(code, { level: 9 }).length,
    brotli: brotliCompressSync(code, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } }).length,
  };
}

function files(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : [path];
  });
}

// 1. Pack every package and inspect the exact bytes that npm will install.
mkdirSync(TARBALLS, { recursive: true });
const pnpm =
  process.env["npm_execpath"] && /pnpm/i.test(process.env["npm_execpath"]) ? process.env["npm_execpath"] : null;
const packages: {
  name: string;
  version: string;
  dir: string;
  tarball: string;
  files: string[];
  unpacked: number;
  size: number;
  sha256: string;
  integrity: string;
  artifactHashes: Record<string, string>;
}[] = [];
for (const dir of readdirSync(join(ROOT, "packages"))) {
  const pkgDir = join(ROOT, "packages", dir);
  const manifest = JSON.parse(readFileSync(join(pkgDir, "package.json"), "utf8")) as {
    name: string;
    version: string;
  };
  if (pnpm && /\.(c?js|mjs)$/.test(pnpm))
    execFileSync(process.execPath, [pnpm, "pack", "--pack-destination", TARBALLS], { cwd: pkgDir });
  else run(pnpm ?? "pnpm", ["pack", "--pack-destination", TARBALLS], pkgDir);
  const tarball = readdirSync(TARBALLS).find(
    (f) => f.startsWith(manifest.name.replace("@", "").replace("/", "-") + "-") && f.endsWith(".tgz"),
  );
  if (!tarball) throw new Error(`No tarball for ${manifest.name}`);
  const archive = join(TARBALLS, tarball);
  const packed = readPackageTarball(archive);
  const dist = new Map([...packed.files].filter(([path]) => path.startsWith("dist/")));
  const artifactHashes: Record<string, string> = {};
  for (const [path, bytes] of dist) {
    if (!readFileSync(join(pkgDir, path)).equals(bytes))
      throw new Error(`${manifest.name}: ${path} differs from the production build`);
    artifactHashes[path] = createHash("sha256").update(bytes).digest("hex");
  }
  packages.push({
    name: manifest.name,
    version: manifest.version,
    dir,
    tarball: archive,
    files: [...packed.files.keys()].sort(),
    unpacked: [...packed.files.values()].reduce((sum, file) => sum + file.length, 0),
    size: packed.bytes.length,
    sha256: packed.sha256,
    integrity: packed.integrity,
    artifactHashes,
  });
}
console.log(`Packed ${String(packages.length)} packages into ${TARBALLS}`);

/** Copies an example and points its Abgin dependencies at the tarballs (also where one package depends on another). */
function prepare(name: string, into = join(WORK, name)): string {
  cpSync(join(ROOT, "examples", name), into, {
    recursive: true,
    filter: (src) => !/[\\/](node_modules|dist|dist-server|static[\\/]abgin)([\\/]|$)/.test(src),
  });
  return useTarballs(into);
}

/** Points the Abgin dependencies of the project in `into` at the tarballs. */
function useTarballs(into: string): string {
  const path = join(into, "package.json");
  const manifest = JSON.parse(readFileSync(path, "utf8")) as Record<string, Record<string, string> | undefined>;
  const spec = (p: (typeof packages)[number]): string => `file:${relative(into, p.tarball).replaceAll("\\", "/")}`;
  for (const field of ["dependencies", "devDependencies"]) {
    const deps = manifest[field];
    if (!deps) continue;
    for (const p of packages) if (p.name in deps) deps[p.name] = spec(p);
  }
  manifest["overrides"] = Object.fromEntries(packages.map((p) => [p.name, spec(p)]));
  writeFileSync(path, `${JSON.stringify(manifest, null, 2)}\n`);
  return into;
}

function install(result: ExampleResult, dir: string): boolean {
  return step(result, "npm install (tarballs)", () => {
    run("npm", ["install", "--no-audit", "--no-fund", "--loglevel=error"], dir);
    // Each Abgin package is installed once, from its tarball.
    const tree = JSON.parse(run("npm", ["ls", "--all", "--json"], dir)) as { dependencies?: Record<string, unknown> };
    const found: Record<string, string[]> = {};
    const walk = (deps: Record<string, unknown> | undefined, path: string): void => {
      for (const [name, node] of Object.entries(deps ?? {})) {
        const n = node as { version?: string; resolved?: string; dependencies?: Record<string, unknown> };
        if (packages.some((p) => p.name === name)) (found[name] ??= []).push(`${path}${name}@${n.version ?? "?"}`);
        walk(n.dependencies, `${path}${name} > `);
      }
    };
    walk(tree.dependencies, "");
    result.abginPackages = found;
    const lock = JSON.parse(readFileSync(join(dir, "package-lock.json"), "utf8")) as {
      packages: Record<string, { integrity?: string; resolved?: string; link?: boolean }>;
    };
    const installed: NonNullable<ExampleResult["installed"]> = {};
    for (const p of packages) {
      const module = `node_modules/${p.name}`;
      const matches = Object.entries(lock.packages).filter(([path]) => path === module || path.endsWith(`/${module}`));
      if (!(p.name in found) && !matches.length) continue;
      if (matches.length !== 1) throw new Error(`${p.name} has ${String(matches.length)} physical installations`);
      const [path, entry] = matches[0]!;
      if (
        entry.link ||
        lstatSync(join(dir, path)).isSymbolicLink() ||
        entry.integrity !== p.integrity ||
        !entry.resolved?.startsWith("file:") ||
        resolve(dir, entry.resolved.slice("file:".length)) !== p.tarball
      )
        throw new Error(`${p.name} was not installed from the expected tarball`);
      for (const [file, sha256] of Object.entries(p.artifactHashes)) {
        if (
          createHash("sha256")
            .update(readFileSync(join(dir, path, file)))
            .digest("hex") !== sha256
        )
          throw new Error(`${p.name}: installed ${file} differs from the packed file`);
      }
      installed[p.name] = { path, verifiedFiles: Object.keys(p.artifactHashes).length };
    }
    result.installed = installed;
    return Object.keys(found).join(", ");
  });
}

/** Give one HTML composition the actual entry styles and script for each distribution. */
function prepareDocumentation(dir: string): string {
  cpSync(join(ROOT, "apps/playground/public/background-assets/wide.png"), join(dir, "scene.png"));
  const page = readFileSync(join(dir, "page.html"), "utf8");
  for (const variant of ["selective", "tailwind", "standalone"] as const) {
    const route = join(dir, variant);
    mkdirSync(route);
    const links =
      variant === "standalone"
        ? ["abgin.css", "components/code.css", "components/kbd.css", "prose.css", "background.css"].map(
            (file) => `../node_modules/@abgin/abgin/dist/css/${file}`,
          )
        : [`../src/${variant}.css`];
    const script = variant === "standalone" ? "standalone.js" : "modular.ts";
    const html = page
      .replace(
        "<!-- Distribution styles -->",
        links.map((href) => `<link rel="stylesheet" href="${href}" />`).join("\n    "),
      )
      .replace("<!-- Distribution script -->", `<script type="module" src="../src/${script}"></script>`);
    writeFileSync(join(route, "index.html"), html);
  }
  return "selective, standalone, and Tailwind";
}

/** Runs in the Node consumer: imports every JavaScript entry point of every package from node_modules. */
const NODE_CHECK = `import { existsSync, readFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const require = createRequire(import.meta.url);
const before = new Set(Object.getOwnPropertyNames(globalThis));
const names = ${JSON.stringify(packages.map((p) => p.name))};
let modules = 0, styles = 0, metadata = 0;
for (const name of names) {
  const manifestPath = require.resolve(name + "/package.json");
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  for (const [key, target] of Object.entries(manifest.exports)) {
    const specifier = key === "." ? name : name + key.slice(1);
    if (typeof target === "object" && target.default.endsWith(".js")) {
      const [folder, after] = target.default.split("*");
      const found = key.includes("*")
        ? readdirSync(join(dirname(manifestPath), folder))
            .filter((file) => file.endsWith(after) && file !== "index.js")
            .map((file) => specifier.replace("*", file.slice(0, -after.length)))
        : [specifier];
      for (const subpath of found) {
        await import(subpath);
        modules++;
      }
    } else if (typeof target === "string") {
      const specifiers = [specifier];
      if (key.includes("*")) {
        const [before, after] = target.split("*");
        const folder = dirname(before + "file");
        specifiers.splice(0, 1, ...readdirSync(join(dirname(manifestPath), folder))
          .filter((file) => file.endsWith(after))
          .map((file) => specifier.replace("*", file.slice(0, -after.length))));
        if (!specifiers.length) throw new Error("no files for " + specifier);
      }
      for (const subpath of specifiers) {
        const resolved = fileURLToPath(import.meta.resolve(subpath));
        if (!existsSync(resolved)) throw new Error("missing " + subpath);
        if (resolved.endsWith(".css")) styles++;
        else metadata++;
      }
    }
  }
}
const added = Object.getOwnPropertyNames(globalThis).filter((n) => !before.has(n));
if (added.length) throw new Error("globals added by importing: " + added.join(", "));
if (typeof document !== "undefined") throw new Error("a DOM appeared");
const { start } = await import("@abgin/abgin");
let threw = false;
try { start(); } catch { threw = true; }
if (!threw) throw new Error("start() without a document must fail loudly");
const { compile } = await import("tailwindcss");
const compiler = await compile('@import "tailwindcss/utilities.css" layer(utilities); @plugin "@abgin/tailwind";', {
  base: process.cwd(),
  loadStylesheet: async (id) => ({ path: id, base: process.cwd(), content: readFileSync(require.resolve("tailwindcss/utilities.css"), "utf8") }),
  loadModule: async (id) => ({ path: id, base: process.cwd(), module: (await import(id)).default }),
});
const css = compiler.build(["btn", "btn-primary"]);
if (!css.includes(".btn-primary")) throw new Error("the Tailwind plugin emitted no .btn-primary");
// CommonJS configurations load the ES module through require(esm).
if (typeof require("@abgin/abgin/tailwind").default !== "function") throw new Error("require(\\"@abgin/abgin/tailwind\\") failed");
if (typeof require("@abgin/tailwind").default !== "function") throw new Error("require(\\"@abgin/tailwind\\") failed");
console.log(modules + " modules imported, " + styles + " CSS and " + metadata + " metadata entry points resolved, no globals added; the Tailwind plugin loads from node_modules");
`;

const results: ExampleResult[] = [];
const ready: Record<string, boolean> = {};

// 2. Node.js: every JavaScript entry point imports without a DOM, adds no global, and starts nothing.
{
  const result: ExampleResult = { name: "node", steps: [], assets: [], abginPackages: {} };
  results.push(result);
  const dir = join(WORK, "node");
  mkdirSync(dir, { recursive: true });
  writeFileSync(
    join(dir, "package.json"),
    `${JSON.stringify(
      {
        name: "abgin-consumer-node",
        private: true,
        type: "module",
        dependencies: Object.fromEntries(packages.map((p) => [p.name, `file:../tarballs/${basename(p.tarball)}`])),
        devDependencies: { tailwindcss: "4.3.5" },
        overrides: Object.fromEntries(packages.map((p) => [p.name, `file:../tarballs/${basename(p.tarball)}`])),
      },
      null,
      2,
    )}\n`,
  );
  if (install(result, dir))
    step(result, "import every entry point in Node.js", () => {
      writeFileSync(join(dir, "check.js"), NODE_CHECK);
      return run(process.execPath, ["check.js"], dir).trim();
    });
}

for (const name of selected) {
  console.log(`\n${name}`);
  if (name === "create") {
    create();
    continue;
  }
  const result: ExampleResult = { name, steps: [], assets: [], abginPackages: {} };
  results.push(result);
  if (name === "laravel") {
    laravel(result);
    continue;
  }
  if (name === "django") {
    django(result);
    continue;
  }

  const dir = prepare(name);
  if (!install(result, dir)) continue;
  if (name === "documentation" && !step(result, "prepare documentation variants", () => prepareDocumentation(dir)))
    continue;
  const scripts = (JSON.parse(readFileSync(join(dir, "package.json"), "utf8")) as { scripts?: Record<string, string> })
    .scripts;
  if (
    scripts?.["build"] &&
    !step(result, "npm run build", () => {
      run("npm", ["run", "build"], dir);
      return undefined;
    })
  )
    continue;
  result.assets = files(join(dir, "dist"))
    .filter((f) => (name === "documentation" ? /\.(js|css|html|png)$/ : /\.(js|css)$/).test(f))
    .map((f) => ({ ...sizes(f), file: relative(dir, f).replaceAll("\\", "/") }));
  if (name === "documentation")
    for (const file of ["standalone/index.html", "src/standalone.js", "src/layout.css", "scene.png"])
      result.assets.push({ ...sizes(join(dir, file)), file });
  ready[name] = true;
  if (name === "react") {
    const strict: ExampleResult = { name: "react-strict", steps: [], assets: [], abginPackages: result.abginPackages };
    results.push(strict);
    ready["react-strict"] = step(strict, "build and prerender with React development effects", () => {
      const vite = join(dir, "node_modules", "vite", "bin", "vite.js");
      const env = { NODE_ENV: "development" };
      run(process.execPath, [vite, "build", "--outDir", "dist-strict"], dir, env);
      run(
        process.execPath,
        [vite, "build", "--ssr", "src/entry-server.tsx", "--outDir", "dist-server-strict"],
        dir,
        env,
      );
      return run(process.execPath, ["prerender.js", "dist-strict", "dist-server-strict"], dir, env).trim();
    });
  }
}

/**
 * Installs the packed @abgin/create, makes an app from each of its starters with its own command, and one in a style
 * of @abgin/styles, installs each app
 * from the tarballs, and builds it the way a new user would (`npm run build`: type check, then Vite).
 */
function create(): void {
  const tool: ExampleResult = { name: "create", steps: [], assets: [], abginPackages: {} };
  results.push(tool);
  const cli = join(WORK, "create");
  mkdirSync(cli, { recursive: true });
  writeFileSync(
    join(cli, "package.json"),
    `${JSON.stringify({ name: "abgin-consumer-create", private: true, dependencies: { "@abgin/create": "*" } }, null, 2)}\n`,
  );
  useTarballs(cli);
  if (!install(tool, cli)) return;
  const command = join(cli, "node_modules", "@abgin", "create", "dist", "cli.js");
  const starters = JSON.parse(
    readFileSync(join(cli, "node_modules", "@abgin", "create", "templates", "templates.json"), "utf8"),
  ) as { starters: { name: string }[] };
  const apps: { name: string; args: string[] }[] = [
    ...starters.starters.map(({ name }) => ({ name, args: ["--template", name] })),
    { name: "landing-clay", args: ["--template", "landing", "--style", "clay"] },
  ];
  for (const { name, args } of apps) {
    const result: ExampleResult = { name: `create-${name}`, steps: [], assets: [], abginPackages: {} };
    results.push(result);
    const dir = join(WORK, `create-${name}`);
    if (
      !step(
        result,
        `npm create @abgin -- ${args.join(" ")}`,
        () =>
          run(process.execPath, [command, dir, ...args], WORK)
            .trim()
            .split("\n")[1],
      )
    )
      continue;
    useTarballs(dir);
    if (!install(result, dir)) continue;
    if (
      !step(result, "npm run build", () => {
        run("npm", ["run", "build"], dir);
        return undefined;
      })
    )
      continue;
    result.assets = files(join(dir, "dist"))
      .filter((f) => /\.(js|css)$/.test(f))
      .map((f) => ({ ...sizes(f), file: relative(dir, f).replaceAll("\\", "/") }));
  }
}

function laravel(result: ExampleResult): void {
  const dir = join(WORK, "laravel");
  const tools = spawnSync("composer", ["--version"], { shell: process.platform === "win32", encoding: "utf8" });
  const php = spawnSync("php", ["--version"], { shell: process.platform === "win32", encoding: "utf8" });
  if (tools.status !== 0 || php.status !== 0 || !/^PHP 8\.([3-9]|\d\d)\./.test(php.stdout)) {
    result.steps.push({ name: "Laravel application", status: "not run", detail: "PHP 8.3+ and Composer are needed" });
    return;
  }
  if (
    !step(result, `composer create-project ${LARAVEL.skeleton}`, () => {
      run("composer", ["create-project", LARAVEL.skeleton, dir, "--no-interaction", "--prefer-dist", "--quiet"], WORK);
      return php.stdout.split("\n")[0];
    })
  )
    return;
  if (
    !step(result, `composer require ${LARAVEL.livewire}`, () =>
      run("composer", ["require", LARAVEL.livewire, "--no-interaction", "--quiet"], dir),
    )
  )
    return;
  // The example's files replace the skeleton's.
  for (const old of ["package-lock.json", "resources/views/welcome.blade.php"]) rmSync(join(dir, old), { force: true });
  prepare("laravel", dir);
  if (!install(result, dir)) return;
  if (
    !step(result, "npm run build", () => {
      run("npm", ["run", "build"], dir);
      return undefined;
    })
  )
    return;
  result.assets = files(join(dir, "public", "build"))
    .filter((f) => /\.(js|css)$/.test(f))
    .map((f) => ({ ...sizes(f), file: relative(dir, f).replaceAll("\\", "/") }));
  ready["laravel"] = true;
}

function django(result: ExampleResult): void {
  const python = process.env["ABGIN_PYTHON"] ?? "python";
  const version = spawnSync(python, ["--version"], {
    encoding: "utf8",
    shell: process.platform === "win32" && !isAbsolute(python),
  });
  if (version.status !== 0 || !/^Python 3\.(1[2-9]|[2-9]\d)\./.test(version.stdout.trim())) {
    result.steps.push({
      name: "Django application",
      status: "not run",
      detail: "Python 3.12+ is needed (ABGIN_PYTHON)",
    });
    return;
  }
  const dir = prepare("django");
  const venv = join(WORK, "django-venv");
  const venvPython = join(venv, process.platform === "win32" ? "Scripts/python.exe" : "bin/python");
  if (
    !step(result, "pip install -r requirements.txt (virtual environment)", () => {
      run(python, ["-m", "venv", venv], WORK);
      run(
        venvPython,
        ["-m", "pip", "install", "--quiet", "--disable-pip-version-check", "-r", "requirements.txt"],
        dir,
      );
      return run(venvPython, ["-c", "import django; print(django.get_version())"], dir).trim();
    })
  )
    return;
  if (!install(result, dir)) return;
  if (!step(result, "npm run assets", () => run("npm", ["run", "assets"], dir).trim())) return;
  if (!step(result, "manage.py check", () => run(venvPython, ["manage.py", "check"], dir).trim())) return;
  writeFileSync(join(WORK, "django-python.txt"), venvPython);
  ready["django"] = true;
}

// 3. Smoke tests of the installed examples in the browsers.
const browsers = !args.includes("--no-browsers");
const suites = Object.keys(ready).filter((name) => ready[name]);
let browserFailure: string | undefined;
if (browsers && suites.length) {
  console.log(`\nBrowser smoke tests: ${suites.join(", ")}`);
  const json = join(ROOT, "test-results", "consumers-results.json");
  rmSync(json, { force: true });
  const out = spawnSync(
    process.execPath,
    [join(ROOT, "node_modules", "@playwright", "test", "cli.js"), "test", "-c", "playwright.consumers.config.ts"],
    {
      cwd: ROOT,
      stdio: "inherit",
      env: {
        ...process.env,
        PLAYWRIGHT_BROWSERS_PATH: "0",
        ABGIN_CONSUMERS: WORK,
        ABGIN_CONSUMERS_READY: suites.join(","),
      },
    },
  );
  const parsed = existsSync(json)
    ? (JSON.parse(readFileSync(json, "utf8")) as {
        suites: {
          file: string;
          specs: {
            title: string;
            tests: { projectName: string; results: { status: string; error?: { message?: string } }[] }[];
          }[];
        }[];
        errors?: { message?: string }[];
      })
    : null;
  for (const suite of parsed?.suites ?? []) {
    const name = basename(suite.file).replace(/\.e2e\.ts$/, "");
    const result = results.find((r) => r.name === name);
    if (!result) continue;
    for (const spec of suite.specs)
      for (const test of spec.tests) {
        const last = test.results.at(-1);
        const status = last?.status;
        result.steps.push({
          name: `browser (${test.projectName}): ${spec.title}`,
          status: status === "passed" ? "passed" : status === "skipped" ? "not run" : "failed",
          ...(last?.error?.message ? { detail: last.error.message } : {}),
        });
      }
  }
  const missing = suites.filter(
    (name) => !results.find((r) => r.name === name)?.steps.some((s) => s.name.startsWith("browser (")),
  );
  if (out.status !== 0 || !parsed || missing.length) {
    browserFailure = [
      `Playwright exited ${String(out.status)}${out.signal ? ` (${out.signal})` : ""}`,
      out.error?.message,
      parsed ? undefined : "no JSON results",
      missing.length ? `no browser cases for ${missing.join(", ")}` : undefined,
      ...(parsed?.errors ?? []).map((error) => error.message),
    ]
      .filter(Boolean)
      .join("\n");
  }
} else if (!browsers)
  for (const name of suites)
    results
      .find((r) => r.name === name)
      ?.steps.push({ name: "browser smoke tests", status: "not run", detail: "--no-browsers" });

// 4. Report.
mkdirSync(REPORT_DIR, { recursive: true });
const report = {
  schema: "abgin-consumers/2",
  generatedBy: "tools/consumers.ts",
  node: process.version,
  npm: run("npm", ["--version"], ROOT).trim(),
  platform: `${process.platform} ${process.arch}`,
  packages: packages.map(({ tarball, ...p }) => ({ ...p, tarball: basename(tarball) })),
  examples: results,
  browserFailure,
};
writeFileSync(join(REPORT_DIR, "consumers.json"), `${JSON.stringify(report, null, 2)}\n`);
const kb = (n: number): string => `${(n / 1024).toFixed(1)} KB`;
const lines = [
  "# Packed-package consumers",
  "",
  `Generated by \`node tools/consumers.ts\` with Node.js ${process.version}, npm ${report.npm}, ${report.platform}. Every`,
  "package was packed with pnpm and installed with npm from its tarball into a copy of the example outside the workspace.",
  "",
  "## Packages",
  "",
  "| Package | Files | Tarball | Unpacked |",
  "| --- | ---: | ---: | ---: |",
  ...packages.map((p) => `| ${p.name} | ${String(p.files.length)} | ${kb(p.size)} | ${kb(p.unpacked)} |`),
  "",
  ...(browserFailure ? ["## Browser runner", "", "```text", browserFailure, "```", ""] : []),
  "## Examples",
  "",
  ...results.flatMap((r) => [
    `### ${r.name}`,
    "",
    ...r.steps.map(
      (s) =>
        `- ${s.status === "passed" ? "Passed" : s.status === "failed" ? "Failed" : "Not run"}: ${s.name}${s.detail && s.status !== "passed" ? ` (${s.detail.split("\n")[0] ?? ""})` : ""}`,
    ),
    ...(r.assets.length
      ? [
          "",
          "| Built file | Minified | gzip | Brotli |",
          "| --- | ---: | ---: | ---: |",
          ...r.assets.map((a) => `| ${a.file} | ${String(a.bytes)} | ${String(a.gzip)} | ${String(a.brotli)} |`),
        ]
      : []),
    "",
  ]),
];
const reportPath = join(REPORT_DIR, "consumers.md");
writeFileSync(reportPath, `${lines.join("\n").trimEnd()}\n`);
const failed = results.flatMap((r) => r.steps.filter((s) => s.status === "failed").map((s) => `${r.name}: ${s.name}`));
if (browserFailure) failed.push(browserFailure);
console.log(`\nReport: ${relative(ROOT, reportPath).replaceAll("\\", "/")}`);
if (failed.length) {
  console.error(`Failed:\n- ${failed.join("\n- ")}`);
  process.exit(1);
}
