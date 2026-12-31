// Export verification (QUALITY_STRATEGY.md "Type safety"; ARCHITECTURE.md section 9.3). For every package:
// packs it with pnpm (as a publish would, resolving workspace ranges), checks that every export target is in
// the tarball, runs publint on the tarball, and runs @arethetypeswrong/cli (ESM-only profile, D-25) on packages
// that ship JavaScript. Then it runs the commands of @abgin/create from the tarballs as npm runs them (below). Requires a
// build. Usage: pnpm run check:exports
// Writes artifacts/verification/exports.json and retains the inspected tarballs alongside it.

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, isAbsolute, join, posix, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { publint } from "publint";
import { formatMessage } from "publint/utils";
import { readPackageTarball } from "./package-tarball.ts";
import { releasePackages } from "./release-packages.ts";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const REPORT_DIR = join(ROOT, "artifacts", "verification");
const OUT = join(REPORT_DIR, "pack");
const ATTW = join(ROOT, "node_modules", "@arethetypeswrong", "cli", "dist", "index.js");

interface Manifest {
  name: string;
  version: string;
  private?: unknown;
  license: string;
  type: string;
  exports: Record<string, string | Record<string, string>>;
  imports?: Record<string, string | Record<string, string>>;
  dependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
}

interface SourceMap {
  version: number;
  file: string;
  sourceRoot?: string;
  sources: string[];
  sourcesContent?: (string | null)[];
  mappings: string;
}

const localOnly =
  /(^|\/)(?:\.(?:env|git|github|review|npmrc)(?:[./]|$)|(?:node_modules|experiments|scripts|tests?)(?:\/|$))|\.(?:pem|key|p12|pfx|tsbuildinfo)$|(?:^|\/)tsconfig[^/]*\.json$/i;
const expectedFile = /^(?:(?:dist|src)\/|(?:package\.json|README\.md|LICENSE|OFL\.txt)$)/;
/** Files a package ships beside dist/ and src/: the starters of @abgin/create, which are whole apps (D-111). */
const extraFiles: Readonly<Record<string, RegExp>> = { "@abgin/create": /^templates\// };
const secret = /(^|\/)(?:\.(?:env|git|npmrc)(?:[./]|$)|node_modules\/)|\.(?:pem|key|p12|pfx)$/i;
const absoluteSource = /^(?:[a-z][a-z0-9+.-]*:|[\\/])/i;

function checkSourceMaps(files: ReadonlyMap<string, Buffer>): { count: number; embedded: number; issues: string[] } {
  const issues: string[] = [];
  const referenced = new Set<string>();
  let embedded = 0;
  for (const [file, contents] of files) {
    if (!/\.(?:js|ts|css)$/.test(file)) continue;
    const target = /[#@]\s*sourceMappingURL=(\S+?)(?:\s*\*\/)?\s*$/.exec(contents.toString("utf8"))?.[1];
    if (!target) continue;
    const path = posix.join(posix.dirname(file), target);
    if (absoluteSource.test(target) || !files.has(path)) issues.push(`${file}: missing or remote map ${target}`);
    else referenced.add(path);
  }
  for (const [file, contents] of files) {
    if (!file.endsWith(".map")) continue;
    let map: SourceMap;
    try {
      map = JSON.parse(contents.toString("utf8")) as SourceMap;
    } catch {
      issues.push(`${file}: malformed source map JSON`);
      continue;
    }
    const generated = file.slice(0, -4);
    if (
      map.version !== 3 ||
      map.file !== posix.basename(generated) ||
      !Array.isArray(map.sources) ||
      typeof map.mappings !== "string" ||
      !referenced.has(file)
    ) {
      issues.push(`${file}: invalid source map or missing reference from ${generated}`);
      continue;
    }
    for (const [index, source] of map.sources.entries()) {
      const original = posix.join(posix.dirname(file), map.sourceRoot ?? "", source);
      const inline = typeof map.sourcesContent?.[index] === "string";
      if (inline) embedded++;
      if (absoluteSource.test(source) || absoluteSource.test(map.sourceRoot ?? "") || localOnly.test(original))
        issues.push(`${file}: disallowed source path ${source}`);
      else if (!inline && !files.has(original)) issues.push(`${file}: original ${original} is absent`);
    }
  }
  return { count: referenced.size, embedded, issues };
}

function checkStandaloneManifest(
  files: ReadonlyMap<string, Buffer>,
  name: string,
  version: string,
): { count: number; issues: string[] } {
  const manifestPath = "dist/manifest.json";
  const manifestBytes = files.get(manifestPath);
  if (!manifestBytes) return { count: 0, issues: [`${manifestPath} is missing`] };
  const manifest = JSON.parse(manifestBytes.toString("utf8")) as {
    name: string;
    version: string;
    files: { path: string; bytes: number; sha256: string }[];
    chunks: { modules: string[] }[];
  };
  const issues: string[] = [];
  if (manifest.name !== name || manifest.version !== version) issues.push(`${manifestPath}: incorrect identity`);
  const unlisted = new Set([...files.keys()].filter((file) => file.startsWith("dist/") && file !== manifestPath));
  for (const entry of manifest.files) {
    const path = `dist/${entry.path}`;
    const contents = files.get(path);
    if (!unlisted.delete(path) || !contents) issues.push(`${manifestPath}: missing or duplicate archive file ${path}`);
    else if (entry.bytes !== contents.length || entry.sha256 !== createHash("sha256").update(contents).digest("hex"))
      issues.push(`${manifestPath}: integrity mismatch for ${path}`);
  }
  for (const path of unlisted) issues.push(`${manifestPath}: archive file ${path} is unlisted`);
  if (
    manifest.chunks.some((chunk) => chunk.modules.some((module) => module.startsWith("rolldown:"))) &&
    !files.has("dist/THIRD-PARTY-NOTICES.txt")
  )
    issues.push("Third-party notice for the bundled Rolldown runtime is missing");
  return { count: manifest.files.length, issues };
}

function pack(dir: string): string {
  // pnpm sets npm_execpath to itself: a native executable (pnpm 12) or a JavaScript entry (older releases).
  const pnpm = process.env["npm_execpath"];
  const args = ["pack", "--pack-destination", OUT];
  const output =
    pnpm && /pnpm/i.test(pnpm)
      ? /\.(c?js|mjs)$/.test(pnpm)
        ? execFileSync(process.execPath, [pnpm, ...args], { cwd: dir, encoding: "utf8" })
        : execFileSync(pnpm, args, { cwd: dir, encoding: "utf8" })
      : execFileSync("pnpm", args, { cwd: dir, encoding: "utf8", shell: true });
  const tgz = output
    .trim()
    .split(/\r?\n/)
    .reverse()
    .find((line) => line.trim().endsWith(".tgz"));
  if (!tgz) throw new Error(`pnpm pack printed no tarball for ${dir}:\n${output}`);
  return isAbsolute(tgz.trim()) ? tgz.trim() : join(OUT, tgz.trim());
}

const directories = readdirSync(join(ROOT, "packages"), { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map(({ name }) => name)
  .sort();
const expectedDirectories = releasePackages.map(({ directory }) => directory).sort();
if (directories.join(", ") !== expectedDirectories.join(", "))
  throw new Error(`Expected release packages ${expectedDirectories.join(", ")}, found ${directories.join(", ")}`);

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
const failures: string[] = [];
const report: Record<string, unknown>[] = [];
const tarballs = new Map<string, string>();

for (const { directory, name } of releasePackages) {
  const pkgDir = join(ROOT, "packages", directory);
  const workspaceManifest = JSON.parse(readFileSync(join(pkgDir, "package.json"), "utf8")) as Manifest;
  if (workspaceManifest.name !== name)
    failures.push(`${directory}: expected release package ${name}, found ${workspaceManifest.name}`);
  const tarball = pack(pkgDir);
  const { bytes, files, sha256, integrity } = readPackageTarball(tarball);
  const manifest = JSON.parse(files.get("package.json")!.toString("utf8")) as Manifest;
  tarballs.set(manifest.name, tarball);
  if (manifest.name !== workspaceManifest.name || manifest.version !== workspaceManifest.version)
    failures.push(`${workspaceManifest.name}: packed name or version differs from the workspace manifest`);
  if (
    (manifest.private !== undefined && manifest.private !== false) ||
    (workspaceManifest.private !== undefined && workspaceManifest.private !== false)
  )
    failures.push(`${manifest.name}: a release package must allow public publication`);
  if (manifest.license !== "MIT" || !files.has("LICENSE") || !files.has("README.md") || manifest.type !== "module")
    failures.push(`${manifest.name}: required ESM, license, or README metadata is missing`);
  const unexpected = [...files.keys()].filter((file) =>
    extraFiles[manifest.name]?.test(file) ? secret.test(file) : !expectedFile.test(file) || localOnly.test(file),
  );
  if (unexpected.length) failures.push(`${manifest.name}: unexpected archive files: ${unexpected.join(", ")}`);

  const runtime = { ...manifest.dependencies, ...manifest.peerDependencies, ...manifest.optionalDependencies };
  for (const [name, specifier] of Object.entries(runtime))
    if (/^(?:workspace:|catalog:|file:|link:)/.test(specifier))
      failures.push(`${manifest.name}: packed runtime dependency ${name} has unresolved local range ${specifier}`);
  const maps = checkSourceMaps(files);
  for (const issue of maps.issues) failures.push(`${manifest.name}: ${issue}`);
  const standalone = directory === "abgin" ? checkStandaloneManifest(files, name, manifest.version) : undefined;
  for (const issue of standalone?.issues ?? []) failures.push(`${manifest.name}: ${issue}`);

  const missing: string[] = [];
  for (const [key, target] of Object.entries({ ...manifest.exports, ...manifest.imports })) {
    for (const path of typeof target === "string" ? [target] : Object.values(target)) {
      const relative = path.replace(/^\.\//, "");
      const pattern = new RegExp(`^${relative.replace(/[.]/g, "\\.").replace("*", ".+")}$`);
      if (![...files.keys()].some((f) => pattern.test(f))) missing.push(`${key} -> ${path}`);
    }
  }
  if (missing.length) failures.push(`${manifest.name}: export targets missing from the tarball: ${missing.join(", ")}`);

  // With a tarball, publint reads the files from it; the package root inside npm tarballs is "package".
  const lint = await publint({
    pkgDir: "package",
    pack: { tarball: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) },
    level: "suggestion",
  });
  const messages = lint.messages.map((m) => ({
    type: m.type,
    code: m.code,
    text: formatMessage(m, { ...manifest }) ?? m.code,
  }));
  for (const m of messages)
    if (m.type !== "suggestion") failures.push(`${manifest.name}: publint ${m.type}: ${m.text}`);

  let types: unknown = "not applicable (no JavaScript entry points)";
  // Stylesheets and JSON data have no types: only the JavaScript entry points are checked.
  const scripts = Object.entries(manifest.exports).flatMap(([key, t]) => {
    if (typeof t === "string" || !("types" in t)) return [];
    if (!key.includes("*")) return [key];
    // A path with a star stands for every module in its folder.
    const [before = "", after = ""] = t["types"].replace("./", "").split("*");
    return [...files.keys()]
      .filter((file) => file.startsWith(before) && file.endsWith(after))
      .map((file) => file.slice(before.length, -after.length))
      .filter((name) => name !== "index" && !name.includes("/") && files.has(`${before}${name}.js`))
      .map((name) => key.replace("*", name));
  });
  const hasJs = scripts.length > 0;
  if (hasJs) {
    // attw applies the profile to its exit status; its JSON lists every problem, including those of
    // resolution modes the profile ignores (node10 and node16-cjs for ESM-only packages, D-25).
    const IGNORED = new Set(["node10", "node16-cjs"]);
    let raw: string;
    let status = 0;
    try {
      raw = execFileSync(
        process.execPath,
        [ATTW, tarball, "--format", "json", "--profile", "esm-only", "--entrypoints", ...scripts],
        // The report has a few lines for every entry point; Node's default of 1 MiB cuts it off.
        { encoding: "utf8", maxBuffer: 32 * 1024 * 1024 },
      );
    } catch (error) {
      raw = (error as { stdout?: string }).stdout ?? "";
      status = (error as { status?: number }).status ?? 1;
    }
    const parsed = JSON.parse(raw) as {
      problems?: Record<string, { kind: string; entrypoint?: string; resolutionKind?: string }[]>;
    };
    const all = Object.values(parsed.problems ?? {}).flat();
    const relevant = all.filter((p) => !p.resolutionKind || !IGNORED.has(p.resolutionKind));
    types = { profile: "esm-only", exitStatus: status, relevant, ignoredByProfile: all.length - relevant.length };
    if (status !== 0 || relevant.length) {
      failures.push(
        `${manifest.name}: arethetypeswrong (esm-only) exit ${status}, ${relevant.length} problem(s): ${JSON.stringify(relevant).slice(0, 400)}`,
      );
    }
  }
  report.push({
    name: manifest.name,
    version: manifest.version,
    private: manifest.private,
    license: manifest.license,
    runtime,
    tarball: basename(tarball),
    location: relative(ROOT, tarball).replaceAll("\\", "/"),
    sha256,
    integrity,
    bytes: bytes.length,
    files: [...files.keys()].sort(),
    sourceMaps: maps,
    standaloneManifest: standalone,
    exports: Object.keys(manifest.exports),
    imports: Object.keys(manifest.imports ?? {}),
    missing,
    publint: messages,
    types,
  });
  console.log(
    `${manifest.name}: ${files.size} files packed, ${Object.keys(manifest.exports).length} exports, ${maps.count} maps, publint ${messages.length ? messages.map((m) => m.type).join(", ") : "clean"}${hasJs ? ", types checked" : ""}`,
  );
}

/**
 * `npm create @abgin` runs `npm exec @abgin/create`: npm takes the package's only command, or else the one named like
 * the package without its scope, `create`; with two others and no `create` it stops ("could not determine executable to
 * run"), as 0.4.0 did. Here npm installs the packed @abgin/create and @abgin/css into a folder outside the workspace,
 * without the network, and runs the package as `npm create` does, and the theme command by its name.
 */
function checkCommands(): void {
  const create = tarballs.get("@abgin/create");
  const css = tarballs.get("@abgin/css");
  if (!create || !css) return;
  const dir = mkdtempSync(join(tmpdir(), "abgin-create-"));
  // Without the npm_ settings pnpm passes to the scripts it runs, so npm acts as it does for a person.
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^npm_/i.test(key)));
  const npm = (args: string[]): string =>
    execFileSync(
      "npm",
      args.map((arg) => JSON.stringify(arg)),
      {
        cwd: dir,
        encoding: "utf8",
        env,
        shell: true,
        stdio: ["ignore", "pipe", "pipe"],
      },
    );
  try {
    writeFileSync(join(dir, "package.json"), `${JSON.stringify({ name: "commands", private: true })}\n`);
    npm(["install", "--offline", "--no-audit", "--no-fund", "--loglevel=error", css, create]);
    const runs: [string, string[], string][] = [
      ["npm create @abgin", ["exec", "--no", "--", "@abgin/create", "--help"], "Make a new Abgin app."],
      [
        "abgin-theme",
        ["exec", "--no", "--package", "@abgin/create", "--", "abgin-theme", "--help"],
        "Turn an Abgin theme file into CSS",
      ],
    ];
    for (const [what, args, expected] of runs) {
      let output: string;
      try {
        output = npm(args);
      } catch (error) {
        const { stdout = "", stderr = "" } = error as { stdout?: string; stderr?: string };
        output = `${stdout}${stderr}`;
      }
      if (output.includes(expected)) console.log(`@abgin/create: ${what} runs from the tarball`);
      else failures.push(`@abgin/create: ${what} does not run from the tarball:\n${output.trim()}`);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
checkCommands();

const reportPath = join(REPORT_DIR, "exports.json");
writeFileSync(reportPath, `${JSON.stringify({ schema: "abgin-exports/2", packages: report, failures }, null, 2)}\n`);
console.log(`Report: ${relative(ROOT, reportPath).replaceAll("\\", "/")}`);
if (failures.length) {
  console.error(`Export check failed:\n- ${failures.join("\n- ")}`);
  process.exit(1);
}
console.log("All exports resolve; publint and arethetypeswrong report no problems.");
