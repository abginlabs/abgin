import { deepStrictEqual } from "node:assert";
import { createHash } from "node:crypto";
import { lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, posix, resolve } from "node:path";
import { transform } from "lightningcss";
import ts from "typescript";
import { validateDocumentationInventory, type Inventory } from "../documentation-inventory.ts";
import { captureMaintenanceProof, checkScope, readScopeTree, type MaintenanceEntry } from "./maintenance-scope.ts";
import {
  extractApprovedInstallation,
  verifyPublicDocumentation,
  type ApprovedPackages,
  type ReleaseStatus,
} from "./source-compatibility.ts";
import {
  captureSourceProof,
  gitObjectId,
  gitReader,
  readGitObjects,
  readSourceProof,
  sourceBlob,
  verifyGitIdentity,
  type SourceIdentity,
} from "./source-proof.ts";

export type { ApprovedPackages, ReleaseStatus } from "./source-compatibility.ts";
export type { SourceIdentity, SourceProof } from "./source-proof.ts";

interface SourceInputs {
  packageSource: SourceIdentity;
  documentation: SourceIdentity;
  frameworkVersion: string;
  releaseStatus: ReleaseStatus;
  approvedPackages: ApprovedPackages;
}

type ExportInputs = SourceInputs & { repository: string } & (
    | {
        mode: "documentation";
        previousDocumentation: SourceIdentity;
        changedPaths: readonly string[];
        maintenance?: readonly MaintenanceEntry[];
      }
    | { mode: "release" | "baseline" }
  );

const publicSources = new Set([
  "CHANGELOG.md",
  "docs/INSTALLATION.md",
  "docs/BACKGROUND.md",
  "docs/PROSE.md",
  "docs/public-api.json",
  ...["abgin", "core", "css", "glass", "tailwind", "ui"].map((name) => `packages/${name}/README.md`),
]);
const guidePath = /^docs\/components\/(?:README|[a-z][a-z0-9-]*)\.md$/;
const examplesRoot = "examples/documentation/";
const exampleInventory = examplesRoot + "examples.json";
const specimenPath =
  /^(?:[a-z][a-z0-9-]*\.html|src\/(?:catalog\/)?[a-z][a-z0-9-]*\.(?:css|js|ts)|assets\/[a-z][a-z0-9-]*\.(?:png|webp|jpg|svg))$/;
const quickPath = /^quick-start\/(?:[a-z][a-z0-9-]*\/)*[a-z][a-z0-9-]*\.(?:html|css|js|ts|png|webp|jpg|svg)$/;
const quickManifest = "quick-start/package.json";
const quickPages = ["quick-start/index.html", "quick-start/enhanced.html"];

export function isPublicSource(path: string) {
  if (publicSources.has(path) || guidePath.test(path)) return true;
  if (!path.startsWith(examplesRoot)) return false;
  const example = path.slice(examplesRoot.length);
  return (
    specimenPath.test(example) || quickPath.test(example) || example === "examples.json" || example === quickManifest
  );
}

export function verifyDocumentationScope(
  repository: string,
  packageSource: SourceIdentity,
  previousDocumentation: SourceIdentity,
  documentation: SourceIdentity,
  approvedPaths: readonly string[],
  maintenance: readonly MaintenanceEntry[] = [],
) {
  const git = gitReader(repository);
  for (const identity of [packageSource, previousDocumentation, documentation]) verifyGitIdentity(git, identity);
  for (const [earlier, later] of [
    [packageSource, previousDocumentation],
    [previousDocumentation, documentation],
  ] as const) {
    try {
      git(["merge-base", "--is-ancestor", earlier.revision, later.revision]);
    } catch (cause) {
      throw new Error(
        "The new documentation revision must descend from the approved documentation revision and package source.",
        { cause },
      );
    }
  }
  return checkScope(
    {
      package: readScopeTree(git, packageSource.tree),
      previous: readScopeTree(git, previousDocumentation.tree),
      proposed: readScopeTree(git, documentation.tree),
    },
    packageSource,
    approvedPaths,
    isPublicSource,
    maintenance,
    captureMaintenanceProof(git, maintenance),
  );
}

export function verifyPortableDocumentationScope(inputs: {
  packageSource: SourceIdentity;
  previousDocumentation: SourceIdentity;
  documentation: SourceIdentity;
  changedPaths: readonly string[];
  previousProof: unknown;
  proof: unknown;
  previousChangelog?: Buffer | null;
  changelog?: Buffer | null;
  maintenance?: readonly MaintenanceEntry[];
  maintenanceProof?: unknown;
}) {
  const prior = readSourceProof(inputs.previousProof, inputs.packageSource, inputs.previousDocumentation);
  const current = readSourceProof(inputs.proof, inputs.packageSource, inputs.documentation);
  const packageFiles = prior.packageSource.files();
  const previousFiles = prior.documentation.files();
  const proposedFiles = current.documentation.files();
  const scope = checkScope(
    { package: packageFiles, previous: previousFiles, proposed: proposedFiles },
    inputs.packageSource,
    inputs.changedPaths,
    isPublicSource,
    inputs.maintenance,
    inputs.maintenanceProof,
  );
  if (scope.previousToProposed.includes("CHANGELOG.md")) {
    const bytes = [inputs.previousChangelog, inputs.changelog];
    const objects = [previousFiles.get("CHANGELOG.md"), proposedFiles.get("CHANGELOG.md")];
    const releaseSections = bytes.map((contents, index) => {
      const object = objects[index];
      if (
        !Buffer.isBuffer(contents) ||
        object?.mode !== "100644" ||
        gitObjectId("blob", contents) !== object.gitObject
      ) {
        throw new Error("The Changelog change requires both approved Git blobs.");
      }
      const sections = contents.toString("utf8").split(/(?=^## [^\r\n]+$)/m);
      const isUnreleased = (part: string) => /^## Unreleased\r?\n/.test(part);
      const releases = sections.filter((part) => !isUnreleased(part));
      if (sections.length !== releases.length + 1) {
        throw new Error("The documentation Changelog must preserve one Unreleased section.");
      }
      return { releases, unreleasedPosition: sections.findIndex(isUnreleased) };
    });
    deepStrictEqual(
      releaseSections[1],
      releaseSections[0],
      "A documentation-only handoff may only change the Unreleased Changelog section",
    );
  } else if (inputs.previousChangelog || inputs.changelog) {
    throw new Error("Unexpected Changelog change proof for an unchanged Changelog.");
  }
  return scope;
}

interface FileIdentity {
  path: string;
  gitObject: string;
  bytes: number;
  sha256: string;
}

function filesystemFiles(directory: string, path = ""): string[] {
  const folder = join(directory, path);
  if (!lstatSync(folder).isDirectory()) throw new Error("A portable source directory must be a regular directory.");
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const name = path ? path + "/" + entry.name : entry.name;
    if (entry.isDirectory()) return filesystemFiles(directory, name);
    if (!entry.isFile() || !isPublicSource(name)) throw new Error(`Unapproved portable source path ${name}.`);
    return [name];
  });
}

function record(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

function hasFields(value: unknown, required: string[], optional: string[] = []) {
  return (
    record(value) &&
    required.every((key) => Object.hasOwn(value, key)) &&
    Object.keys(value).every((key) => required.includes(key) || optional.includes(key))
  );
}

function validateInventoryShape(inventory: Inventory) {
  if (
    !hasFields(inventory, ["version", "examples"]) ||
    inventory.version !== 1 ||
    !Array.isArray(inventory.examples) ||
    !inventory.examples.length
  ) {
    throw new Error("Invalid canonical example inventory.");
  }
  for (const item of inventory.examples) {
    if (
      !hasFields(item, ["id", "page", "sources", "components"], ["features"]) ||
      typeof item.id !== "string" ||
      typeof item.page !== "string" ||
      !/^[a-z][a-z0-9-]*\.html$/.test(item.page) ||
      item.page === "index.html" ||
      !Array.isArray(item.sources) ||
      item.sources.some((path) => typeof path !== "string" || !specimenPath.test(path)) ||
      !record(item.components) ||
      !Object.keys(item.components).length ||
      (Object.hasOwn(item, "features") &&
        (!record(item.features) || !Object.values(item.features).every((value) => typeof value === "string")))
    ) {
      throw new Error("Invalid canonical example record or source path.");
    }
    for (const specimen of Object.values(item.components)) {
      if (!hasFields(specimen, ["anchor", "interaction"]) || !/^[a-z][a-z0-9-]*$/.test(specimen.anchor)) {
        throw new Error("Invalid canonical component anchor.");
      }
    }
  }
}

function htmlAssets(source: string, path: string) {
  if (/<(?:iframe|object|embed|base|style)\b|\s(?:on[a-z]+|srcset|srcdoc|formaction|ping|poster)\s*=/i.test(source)) {
    throw new Error(`Unsupported embedded content in canonical example ${path}.`);
  }
  for (const [, attributes, body] of source.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)) {
    if (body!.trim() || !/\ssrc\s*=/.test(attributes!)) {
      throw new Error(`Expected a declared script dependency in canonical example ${path}.`);
    }
  }
  const resources: string[] = [];
  for (const [tag, name, attributes] of source.matchAll(/<([a-z][a-z0-9-]*)\b((?:"[^"]*"|'[^']*'|[^"'>])*?)>/gi)) {
    for (const [, attribute, double, single, unquoted] of attributes!.matchAll(
      /(?:^|\s)(src|href)\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>"']+))/gi,
    )) {
      if (name?.toLowerCase() === "a" && attribute?.toLowerCase() === "href") continue;
      if (name?.toLowerCase() === "script" && !/\stype\s*=\s*(?:"module"|'module')/.test(tag)) {
        throw new Error(`Expected a module script in canonical example ${path}.`);
      }
      resources.push(double ?? single ?? unquoted!);
    }
  }
  return resources;
}

type PublicSymbols = ReadonlyMap<string, ReadonlySet<string>>;

function assetImports(path: string, text: string, publicSymbols: PublicSymbols) {
  if (path.endsWith(".html")) return htmlAssets(text, path);
  if (path.endsWith(".css")) {
    const { dependencies } = transform({ filename: path, code: Buffer.from(text), analyzeDependencies: true });
    return (dependencies ?? []).flatMap((entry) =>
      entry.type === "import" || entry.type === "url" ? [entry.url] : [],
    );
  }
  if (!/\.(?:js|ts)$/.test(path)) return [];
  const result: string[] = [];
  function visit(node: ts.Node) {
    let ref: ts.Expression | undefined;
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) ref = node.moduleSpecifier;
    if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
      ref = node.arguments[0];
      if (!ref) throw new Error(`Empty dynamic import in ${path}.`);
    }
    if (ref) {
      if (!ts.isStringLiteralLike(ref)) throw new Error(`Nonliteral import in ${path}.`);
      const symbols = publicSymbols.get(ref.text);
      if (symbols && ts.isImportDeclaration(node) && node.importClause) {
        const named = node.importClause.namedBindings;
        const names = [
          ...(node.importClause.name ? ["default"] : []),
          ...(named && ts.isNamedImports(named)
            ? named.elements.map(({ propertyName, name }) => (propertyName ?? name).text)
            : []),
        ];
        for (const name of names) {
          if (!symbols.has(name))
            throw new Error(`The example ${path} imports unsupported API ${name} from ${ref.text}.`);
        }
      }
      result.push(ref.text);
    }
    ts.forEachChild(node, visit);
  }
  visit(ts.createSourceFile(path, text, ts.ScriptTarget.Latest));
  return result;
}

export function validateCanonicalExamples(
  read: (path: string) => Buffer,
  work: string,
  installedManifest: string,
  { frameworkVersion, releaseStatus }: Pick<SourceInputs, "frameworkVersion" | "releaseStatus">,
  publicSymbols: PublicSymbols,
  publicClasses: ReadonlySet<string>,
) {
  const inventory = JSON.parse(read(exampleInventory).toString("utf8")) as Inventory;
  validateInventoryShape(inventory);
  const require = createRequire(installedManifest);
  const examples = join(work, "examples");
  const materialized = new Map<string, Buffer>();
  const file = (path: string) => {
    let bytes = materialized.get(path);
    if (!bytes) {
      bytes = read(examplesRoot + path);
      materialized.set(path, bytes);
      const location = join(examples, path);
      mkdirSync(dirname(location), { recursive: true });
      writeFileSync(location, bytes, { flag: "wx" });
    }
    return bytes;
  };
  function inspect(entries: string[], allowed: (path: string) => boolean) {
    const visited = new Set<string>();
    const imports = new Set<string>();
    for (const entry of entries) visit(entry);
    function visit(path: string) {
      if (!allowed(path)) throw new Error(`Undeclared canonical example dependency ${path}.`);
      if (visited.has(path)) return;
      visited.add(path);
      for (const specifier of assetImports(path, file(path).toString("utf8"), publicSymbols)) {
        if (/^(?:@abgin\/(?:abgin|core|css|glass|ui|tailwind)|abgin)(?:\/[a-z0-9][a-z0-9./-]*)?$/.test(specifier)) {
          require.resolve(specifier);
          imports.add(specifier);
          continue;
        }
        if (!/^\.\.?\//.test(specifier) || /[\\%?#&]/.test(specifier)) {
          throw new Error(`Unsupported canonical example dependency ${specifier} in ${path}.`);
        }
        visit(posix.join(posix.dirname(path), specifier));
      }
    }
    return { sources: [...visited].sort(), imports: [...imports].sort() };
  }
  const catalogSources = new Set(["index.html"]);
  for (const { page, sources } of inventory.examples) {
    catalogSources.add(page);
    for (const path of sources) catalogSources.add(path);
  }
  for (const path of catalogSources) file(path);
  const catalog = inspect(["index.html"], (path) => catalogSources.has(path));
  const verified = validateDocumentationInventory(inventory, installedManifest, examples, (path, text) =>
    assetImports(path, text, publicSymbols),
  );
  const quickStart = inspect(
    quickPages,
    (path) => quickPath.test(path) && (!path.endsWith(".html") || quickPages.includes(path)),
  );
  const quickClasses = new Set(publicClasses);
  for (const style of quickStart.sources.filter((path) => path.endsWith(".css"))) {
    for (const [, name] of file(style)
      .toString("utf8")
      .matchAll(/\.([a-z][a-z0-9-]*)\b/g))
      quickClasses.add(name!);
  }
  for (const page of quickPages) {
    for (const [, first, second] of file(page)
      .toString("utf8")
      .matchAll(/\sclass=(?:"([^"]+)"|'([^']+)')/gi)) {
      for (const name of (first ?? second!).trim().split(/\s+/)) {
        if (name && !quickClasses.has(name))
          throw new Error(`The Quick Start example ${page} uses an unsupported class ${name}.`);
      }
    }
  }
  const manifest: unknown = JSON.parse(file(quickManifest).toString("utf8"));
  if (
    !record(manifest) ||
    !hasFields(manifest, ["name", "private", "type", "scripts", "dependencies", "devDependencies"])
  ) {
    throw new Error("Invalid Quick Start package manifest.");
  }
  const scripts = manifest["scripts"];
  const dependencies = manifest["dependencies"];
  const devDependencies = manifest["devDependencies"];
  if (
    manifest["private"] !== true ||
    manifest["type"] !== "module" ||
    !record(scripts) ||
    !hasFields(scripts, ["dev", "build"]) ||
    typeof scripts["dev"] !== "string" ||
    !/^vite --host 127\.0\.0\.1 --port [1-9]\d{0,4} --strictPort$/.test(scripts["dev"]) ||
    scripts["build"] !== "vite build" ||
    !record(dependencies) ||
    !hasFields(dependencies, ["@abgin/abgin"]) ||
    (dependencies["@abgin/abgin"] !== `file:./package-candidates/abgin-abgin-${frameworkVersion}.tgz` &&
      !(releaseStatus !== "candidate" && dependencies["@abgin/abgin"] === frameworkVersion)) ||
    !record(devDependencies) ||
    !hasFields(devDependencies, ["vite"]) ||
    typeof devDependencies["vite"] !== "string" ||
    !/^\d+\.\d+\.\d+$/.test(devDependencies["vite"])
  ) {
    throw new Error("The Quick Start manifest is incompatible with the accepted framework package.");
  }
  for (const path of [...catalogSources, ...quickPages]) {
    if (!path.endsWith(".html")) continue;
    const html = file(path).toString("utf8");
    const anchors = [...html.matchAll(/\sid=(?:"([^"]+)"|'([^']+)')/g)].map(([, a, b]) => a ?? b);
    if (new Set(anchors).size !== anchors.length) throw new Error(`Duplicate anchor in canonical example ${path}.`);
    for (const [, first, second] of html.matchAll(/<a\b[^>]*?\shref=(?:"([^"]+)"|'([^']+)')/gi)) {
      const route = (first ?? second!).split("#");
      const target = route[0] ? posix.join(posix.dirname(path), route[0]) : path;
      const fragment = route[1];
      if (
        (route[0] && !/^\.\//.test(route[0])) ||
        (!catalogSources.has(target) && !quickPages.includes(target)) ||
        (fragment &&
          ![
            ...file(target)
              .toString("utf8")
              .matchAll(/\sid=(?:"([^"]+)"|'([^']+)')/g),
          ].some(([, a, b]) => (a ?? b) === fragment))
      ) {
        throw new Error(`Invalid canonical example link ${first ?? second} in ${path}.`);
      }
    }
  }
  return { ...verified, catalog, quickStart: { ...quickStart, sources: [...quickStart.sources, quickManifest] } };
}

function verifySources(inputs: SourceInputs, proof: unknown, load: (path: string, id: string) => Buffer) {
  const lookup = readSourceProof(proof, inputs.packageSource, inputs.documentation);
  const files = new Map<string, { bytes: Buffer; identity: FileIdentity }>();
  function read(path: string) {
    if (!isPublicSource(path)) throw new Error(`Unapproved documentation source path ${path}.`);
    const existing = files.get(path);
    if (existing) return existing.bytes;
    const entry = lookup.documentation.find(path);
    if (entry?.mode !== "100644") throw new Error(`Missing approved regular Git blob ${path}.`);
    const bytes = load(path, entry.gitObject);
    if (gitObjectId("blob", bytes) !== entry.gitObject)
      throw new Error(`Source bytes differ from the approved Git blob for ${path}.`);
    files.set(path, {
      bytes,
      identity: {
        path,
        gitObject: entry.gitObject,
        bytes: bytes.length,
        sha256: createHash("sha256").update(bytes).digest("hex"),
      },
    });
    return bytes;
  }
  for (const path of publicSources) read(path);
  if (
    lookup.documentation.find("docs/public-api.json")?.gitObject !==
    lookup.packageSource.find("docs/public-api.json")?.gitObject
  ) {
    throw new Error("Documentation public API differs from the approved package revision.");
  }

  const work = mkdtempSync(join(tmpdir(), "abgin-handoff-docs-"));
  try {
    const installedManifest = extractApprovedInstallation(
      work,
      inputs.approvedPackages,
      inputs.frameworkVersion,
      inputs.releaseStatus,
    );
    const { symbols, classNames, ...publicApi } = verifyPublicDocumentation(
      read,
      installedManifest,
      inputs.approvedPackages,
    );
    const componentTree = lookup.documentation.find("docs/components");
    const exampleTree = lookup.documentation.find("examples/documentation");
    if (componentTree?.mode !== "40000" || exampleTree?.mode !== "40000") {
      throw new Error("The approved documentation is missing its component or example tree.");
    }
    deepStrictEqual(
      [...lookup.documentation.list(componentTree.gitObject)!.keys()].sort(),
      ["README.md", ...publicApi.components.map((name) => name + ".md")].sort(),
      "The component source tree differs from the accepted package catalog",
    );
    const examples = validateCanonicalExamples(read, work, installedManifest, inputs, symbols, classNames);
    const allFiles = [...files.keys()].sort().map((path) => files.get(path)!.identity);
    const documentationSourceObjects = Object.fromEntries<{ gitObject: string; kind: "blob" | "tree" }>([
      ...allFiles.map(({ path, gitObject }) => [path, { gitObject, kind: "blob" }] as const),
      ["docs/components/", { gitObject: componentTree.gitObject, kind: "tree" }],
      ["examples/documentation/", { gitObject: exampleTree.gitObject, kind: "tree" }],
    ]);
    return {
      files,
      inventory: {
        version: 1,
        files: allFiles,
        changelog: files.get("CHANGELOG.md")!.identity,
        exampleInventory: files.get(exampleInventory)!.identity,
        examples,
        publicApi,
        documentationSourceObjects,
      },
    };
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

export function exportDocumentation(inputs: ExportInputs, destination: string) {
  const compatibility =
    inputs.mode === "documentation"
      ? verifyDocumentationScope(
          inputs.repository,
          inputs.packageSource,
          inputs.previousDocumentation,
          inputs.documentation,
          inputs.changedPaths,
          inputs.maintenance,
        )
      : null;
  const git = gitReader(inputs.repository);
  const maintenanceProof = inputs.mode === "documentation" ? captureMaintenanceProof(git, inputs.maintenance) : null;
  const proof = captureSourceProof(git, inputs.packageSource, inputs.documentation);
  const previousProof =
    inputs.mode === "documentation"
      ? captureSourceProof(git, inputs.packageSource, inputs.previousDocumentation)
      : null;
  const proposed = readSourceProof(proof, inputs.packageSource, inputs.documentation).documentation;
  const blobIds = new Set(
    [...proposed.files()]
      .filter(([path, { mode }]) => isPublicSource(path) && mode === "100644")
      .map(([, { gitObject }]) => gitObject),
  );
  const blobs = readGitObjects(git, "blob", blobIds);
  const { inventory, files } = verifySources(inputs, proof, (_path, id) => {
    const bytes = blobs.get(id);
    if (!bytes) throw new Error(`Missing approved Git source ${id}.`);
    return bytes;
  });
  let previousChangelog: Buffer | null = null;
  if (inputs.mode === "documentation" && compatibility && previousProof) {
    const previousFiles = readSourceProof(
      previousProof,
      inputs.packageSource,
      inputs.previousDocumentation,
    ).documentation;
    if (compatibility.previousToProposed.includes("CHANGELOG.md")) {
      const prior = previousFiles.find("CHANGELOG.md");
      if (prior?.mode !== "100644") throw new Error("The previous documentation Changelog is unavailable.");
      previousChangelog = sourceBlob(git, prior.gitObject);
    }
    deepStrictEqual(
      verifyPortableDocumentationScope({
        ...inputs,
        proof,
        previousProof,
        previousChangelog,
        changelog: previousChangelog ? files.get("CHANGELOG.md")!.bytes : null,
        maintenanceProof,
      }),
      compatibility,
      "The portable documentation scope differs from the verified Git change scope",
    );
    for (const path of inputs.changedPaths.filter((path) => !files.has(path))) {
      if (!path.startsWith(examplesRoot) || !previousFiles.find(path) || proposed.find(path)) {
        throw new Error(`The changed path ${path} is outside the exported documentation source inventory.`);
      }
    }
  }
  const directory = resolve(destination);
  mkdirSync(directory);
  for (const [path, { bytes }] of files) {
    const target = join(directory, path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, bytes, { flag: "wx" });
  }
  return {
    proof,
    previousProof,
    previousChangelog,
    maintenanceProof,
    inventory,
    documentationSourceObjects: inventory.documentationSourceObjects,
    compatibility,
  };
}

export function verifyDocumentation(
  inputs: SourceInputs & { proof: unknown; inventory: unknown },
  sourceDirectory: string,
) {
  const files = new Set(filesystemFiles(sourceDirectory));
  const expected = verifySources(inputs, inputs.proof, (path) => {
    if (!files.delete(path)) throw new Error(`Missing portable documentation source ${path}.`);
    return readFileSync(join(sourceDirectory, path));
  }).inventory;
  if (files.size) throw new Error(`Unexpected portable documentation sources: ${[...files].join(", ")}.`);
  deepStrictEqual(
    inputs.inventory,
    expected,
    "The portable documentation source inventory differs from the approved source",
  );
  return expected;
}
