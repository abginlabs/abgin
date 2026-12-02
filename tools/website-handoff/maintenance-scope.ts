import { deepStrictEqual } from "node:assert";
import { assert, canonicalJson, exactObject, field, gitHash, isSafePath, type SourceIdentity } from "./contract.ts";
import { gitObjectId, readGitObjects, type GitReader } from "./source-proof.ts";

interface GitFileIdentity {
  gitObject: string;
  mode: string;
}

export interface MaintenanceEntry {
  path: string;
  package: GitFileIdentity | null;
  previous: GitFileIdentity | null;
  proposed: GitFileIdentity | null;
}

type Files = ReadonlyMap<string, GitFileIdentity>;
type Trees = { package: Files; previous: Files; proposed: Files };

// These paths are eligible for exact review. Each authorization still binds all three Git entries.
const maintainerFiles = new Set([
  "package.json",
  "README.md",
  "CONTRIBUTING.md",
  "examples/README.md",
  "docs/RELEASING.md",
  ".github/workflows/ci.yml",
  ".github/workflows/website-handoff.yml",
  "playwright.config.ts",
  "playwright.documentation.config.ts",
  // Test maintenance for the hosted browser suite. The approval binds all three Git entries.
  "tests/browser/dialogs.e2e.ts",
  "tests/browser/doc-compositions.e2e.ts",
  "tests/browser/glass-background.e2e.ts",
  "tests/browser/glass-corners.e2e.ts",
  "tests/browser/glass-layout-measure.e2e.ts",
  "tests/browser/glass-layout.e2e.ts",
  "tests/browser/glass-material.e2e.ts",
  "tests/browser/glass-motion.e2e.ts",
  "tests/browser/glass-ownership.e2e.ts",
  "tests/browser/glass-performance.e2e.ts",
  "tests/browser/glass-preferences.e2e.ts",
  "tests/browser/glass-shapes-measure.e2e.ts",
  "tests/browser/glass-shapes.e2e.ts",
  "tests/browser/glass-transforms.e2e.ts",
  "tests/browser/global-setup.ts",
  "tests/browser/overlays.e2e.ts",
  "examples/documentation/README.md",
  "examples/documentation/catalog.config.mjs",
  "examples/documentation/catalog.tsconfig.json",
  "tests/unit/documentation-inventory.spec.ts",
  "tools/documentation-consumer.ts",
  "tools/documentation-inventory.ts",
  "tools/package-tarball.ts",
]);

const maintainerPaths = [
  /^docs\/website-handoff\/(?:[\w-]+\/)*[\w.-]+\.(?:md|json)$/,
  /^tools\/website-handoff\/[\w-]+\.(?:ts|mjs)$/,
  /^tests\/unit\/website-handoff-[\w-]+\.spec\.ts$/,
  /^tests\/fixtures\/website-handoff-[\w-]+\.ts$/,
  /^tests\/browser\/documentation-(?:catalog|code|optical|priority|tasks)\.spec\.ts$/,
];

export function isSafeRepositoryPath(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length <= 240 &&
    isSafePath(value.startsWith(".github/") ? value.slice(".github/".length) : value)
  );
}

function isMaintainerPath(path: string) {
  return (
    isSafeRepositoryPath(path) && (maintainerFiles.has(path) || maintainerPaths.some((pattern) => pattern.test(path)))
  );
}

function regularMode(mode: string) {
  return mode === "100644" || mode === "100755";
}

function parseEntry(value: unknown, path: string) {
  if (value === null) return null;
  const entry = exactObject(value, ["gitObject", "mode"], "maintenance Git entry");
  const mode = entry["mode"];
  assert(typeof mode === "string" && regularMode(mode), `Invalid maintenance file mode at ${path}.`);
  return { gitObject: field(entry["gitObject"], gitHash, "maintenance Git object"), mode };
}

export function parseMaintenance(value: unknown): MaintenanceEntry[] {
  assert(Array.isArray(value), "Reviewed maintenance must be an array.");
  const used = new Set<string>();
  const rows = value.map((item) => {
    const record = exactObject(item, ["path", "package", "previous", "proposed"], "reviewed maintenance entry");
    const path = record["path"];
    assert(isSafeRepositoryPath(path) && isMaintainerPath(path), "Invalid or forbidden reviewed maintenance path.");
    assert(!used.has(path.toLowerCase()), `Duplicate reviewed maintenance path ${path}.`);
    used.add(path.toLowerCase());
    return {
      path,
      package: parseEntry(record["package"], path),
      previous: parseEntry(record["previous"], path),
      proposed: parseEntry(record["proposed"], path),
    };
  });
  return rows.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
}

// Exact object pairs reviewed with the initial Website-ready documentation revision (4801cc9).
// They apply only to the corresponding package source and may be carried forward unchanged.
const reviewedPackage = "df47cf4d8c3b712479cf9a8bb80e629a9dfeaef5";
const readinessObjects = new Map<string, [string | null, string]>([
  ["CONTRIBUTING.md", ["8a41135a8c05bac66ce94e3f195007a3560427e8", "5a8e3c7ba3b1c854431eb775d12bb765e4113d1e"]],
  ["README.md", ["7eff6a45b7d3b40b97cc21af76a43b8c49341f63", "0b9696112845639b597d40f9dc53be3f688d5571"]],
  ["docs/website-handoff/documentation-consumption-guide.md", [null, "62669b637711ad8b7bb95f410ef960ad4db7f225"]],
  ["docs/website-handoff/documentation-source-inventory.md", [null, "9bb843890ef53f3d1e6bb86ceaebc52d33069632"]],
  ["docs/website-handoff/package-candidates.md", [null, "dde39e3c5119901a3395edd8f01fd6655a06d9a1"]],
  [
    "docs/website-handoff/website-repo-contracts/ARCHITECTURE_CONTRACT.md",
    [null, "f9a62c40134eecd56b1b6b1a5887f97bfb42e221"],
  ],
  [
    "docs/website-handoff/website-repo-contracts/CONTENT_CONTRACT.md",
    [null, "40e623386ff9e6ba5c68c7e4f336491df7870b9c"],
  ],
  [
    "docs/website-handoff/website-repo-contracts/DESIGN_CONTRACT.md",
    [null, "c9cd875012b091057040f104eb700c0554f7dd2d"],
  ],
  ["docs/website-handoff/website-repo-contracts/SCOPE_CONTRACT.md", [null, "43c132ac39ffd9518d4dc864bf865d2ed2d18326"]],
  ["examples/README.md", ["885609550fc7ab2396029cdd86f25abe09a15d0e", "681351cb14a1fc901b639fef847d8db33185cc9c"]],
  ["examples/documentation/README.md", [null, "6ba993b0ee64a406924ea48cc3bfb922f2184c81"]],
  ["examples/documentation/catalog.config.mjs", [null, "85554f886428accaf535e1283c47b3b5ad96f89a"]],
  ["examples/documentation/catalog.tsconfig.json", [null, "16bcaafa42c0b026a9470ecdf59e64757b424cff"]],
  ["playwright.documentation.config.ts", [null, "683d7aa3c4be46dae790c14b1659c1593be054bb"]],
  ["tests/browser/documentation-catalog.spec.ts", [null, "67e1e42c7c8989e15f361e52cca8762a6cdb3a42"]],
  ["tests/browser/documentation-code.spec.ts", [null, "e798f9fb3388c087deadeec092977a09cafcb25f"]],
  ["tests/browser/documentation-optical.spec.ts", [null, "548eb0c99431154d258132f1931ed8a4ead98c6b"]],
  ["tests/browser/documentation-priority.spec.ts", [null, "5512c05287db4d1ff286fbda280272c64a79988a"]],
  ["tests/browser/documentation-tasks.spec.ts", [null, "88da1400ac87a171a40b3773cc4d9ac93f6c5806"]],
  ["tests/unit/documentation-inventory.spec.ts", [null, "e2ad56f5acee98e5e9e6b97e4af9edd8cc4a40f5"]],
  ["tools/documentation-consumer.ts", [null, "47200c5ba3365cf4246bb23306e83df5a2d9e955"]],
  ["tools/documentation-inventory.ts", [null, "62301d71b3e59e1a63306e2eae0f2872468a8450"]],
]);

function exactBlob(blob: GitFileIdentity | null, id: string | null) {
  return id === null ? blob === null : blob?.mode === "100644" && blob.gitObject === id;
}

function carriedReadiness(entry: MaintenanceEntry, source: SourceIdentity) {
  const ids = source.revision === reviewedPackage && readinessObjects.get(entry.path);
  return (
    ids && exactBlob(entry.package, ids[0]) && exactBlob(entry.previous, ids[1]) && exactBlob(entry.proposed, ids[1])
  );
}

function sameEntry(a: GitFileIdentity | null, b: GitFileIdentity | null) {
  return a?.gitObject === b?.gitObject && a?.mode === b?.mode;
}

function checkWindowsAliases(paths: Iterable<string>) {
  const prefixes = new Map<string, string>();
  for (const path of paths) {
    let prefix = "";
    for (const part of path.split("/")) {
      prefix += "/" + part;
      const folded = prefix.toLowerCase();
      const previous = prefixes.get(folded);
      assert(!previous || previous === prefix, `Case-insensitive Git path collision at ${path}.`);
      prefixes.set(folded, prefix);
    }
  }
}

function readPackageConfig(bytes: Buffer) {
  const value = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)) as unknown;
  assert(value && typeof value === "object" && !Array.isArray(value), "Invalid reviewed root package.json.");
  const { scripts, ...config } = value as Record<string, unknown>;
  assert(scripts && typeof scripts === "object" && !Array.isArray(scripts), "Invalid reviewed root package scripts.");
  const remaining = Object.entries(scripts).filter(([name, command]) => {
    if (!/^handoff:[a-z][a-z0-9-]*$/.test(name)) return true;
    assert(
      typeof command === "string" &&
        /^node tools\/website-handoff\/[a-z][a-z0-9-]*\.(?:ts|mjs)(?: [a-z][a-z0-9-]*)*$/.test(command),
      `Unexpected command for root package script ${name}.`,
    );
    return false;
  });
  return canonicalJson({ ...config, scripts: Object.fromEntries(remaining) });
}

function guardRootPackage(entry: MaintenanceEntry, evidence: unknown) {
  const root = [entry.package, entry.previous, entry.proposed];
  assert(
    root.every((blob) => blob?.mode === "100644"),
    "Maintenance cannot add, remove, or change the mode of root package.json.",
  );
  const ids = [...new Set(root.map((blob) => blob!.gitObject))];
  const proof = exactObject(evidence, ids, "root package maintenance proof");
  const configs = ids.map((id) => {
    const encoded = proof[id];
    assert(typeof encoded === "string" && encoded.length <= 96 * 1024, "Invalid root package maintenance proof.");
    const bytes = Buffer.from(encoded, "base64");
    assert(
      bytes.toString("base64") === encoded && gitObjectId("blob", bytes) === id,
      "Root package proof does not match the reviewed Git blob.",
    );
    return readPackageConfig(bytes);
  });
  assert(
    configs.every((config) => config === configs[0]),
    "Reviewed root package maintenance can only modify handoff scripts.",
  );
}

// Phase 14.07-A added guidance to the release procedure while preserving the original G5 rules.
// The known guidance text can be picked up as exact maintenance. Other edits require a release review.
const originalReleaseProcedure = "9f5cefe54c476b1d68a109610a3919591503d225";
const handoffReleaseProcedure = "ed443761ef8648c5acc9ae0e12f047e355260a05";

function guardReleasePolicy(entry: MaintenanceEntry) {
  assert(
    exactBlob(entry.package, originalReleaseProcedure) &&
      [entry.previous, entry.proposed].every(
        (blob) => exactBlob(blob, originalReleaseProcedure) || exactBlob(blob, handoffReleaseProcedure),
      ),
    "Reviewed documentation maintenance cannot change the release policy.",
  );
}

export function readScopeTree(git: GitReader, id: string): Map<string, GitFileIdentity> {
  const output = git(["ls-tree", "-r", "-z", id]);
  const lines = new TextDecoder("utf-8", { fatal: true }).decode(output).split("\0");
  assert(lines.pop() === "", "Invalid local Git tree listing.");
  return new Map(
    lines.map((line) => {
      const match = /^(\d+) (?:blob|commit) ([a-f0-9]{40})\t([\s\S]+)$/.exec(line);
      assert(match, "Invalid local Git tree listing entry.");
      return [match[3]!, { mode: match[1]!, gitObject: match[2]! }];
    }),
  );
}

export function captureMaintenanceProof(git: GitReader, evidence: readonly MaintenanceEntry[] = []) {
  const entry = evidence.find(({ path }) => path === "package.json");
  if (!entry) return null;
  const ids = new Set([entry.package, entry.previous, entry.proposed].flatMap((blob) => blob?.gitObject ?? []));
  return Object.fromEntries([...readGitObjects(git, "blob", ids)].map(([id, bytes]) => [id, bytes.toString("base64")]));
}

export function checkScope(
  trees: Trees,
  packageSource: SourceIdentity,
  approvedPaths: readonly string[],
  isPublicSource: (path: string) => boolean,
  maintenance: readonly MaintenanceEntry[] = [],
  maintenanceProof?: unknown,
) {
  const approvedMaintenance = new Map(parseMaintenance(maintenance).map((entry) => [entry.path, entry]));
  const paths = new Set([...trees.package.keys(), ...trees.previous.keys(), ...trees.proposed.keys()]);
  checkWindowsAliases(paths);
  const packageToPrevious: string[] = [];
  const previousToProposed: string[] = [];
  const packageToProposed: string[] = [];
  const publicChanges: string[] = [];
  for (const path of [...paths].sort()) {
    const entry: MaintenanceEntry = {
      path,
      package: trees.package.get(path) ?? null,
      previous: trees.previous.get(path) ?? null,
      proposed: trees.proposed.get(path) ?? null,
    };
    const past = !sameEntry(entry.package, entry.previous);
    const current = !sameEntry(entry.previous, entry.proposed);
    if (!past && !current) continue;
    assert(
      [entry.package, entry.previous, entry.proposed].every((blob) => !blob || regularMode(blob.mode)),
      `Documentation scope cannot change a symlink or submodule at ${path}.`,
    );
    if (past) packageToPrevious.push(path);
    if (current) previousToProposed.push(path);
    if (!sameEntry(entry.package, entry.proposed)) packageToProposed.push(path);
    if (isPublicSource(path)) {
      if (path === "docs/public-api.json") {
        throw new Error("A documentation-only handoff cannot change the approved public API inventory.");
      }
      if (current) publicChanges.push(path);
      continue;
    }
    if (carriedReadiness(entry, packageSource)) continue;
    const approved = approvedMaintenance.get(path);
    assert(
      approved,
      current
        ? `The documentation-only revision cannot change ${path} without exact maintenance approval.`
        : `The approved documentation ancestry changes files outside its recorded scope at ${path}.`,
    );
    deepStrictEqual(entry, approved, `Reviewed maintenance differs from the actual Git entries at ${path}`);
    approvedMaintenance.delete(path);
    if (path === "package.json") guardRootPackage(entry, maintenanceProof);
    if (path === "docs/RELEASING.md") guardReleasePolicy(entry);
  }
  assert(approvedMaintenance.size === 0, "Reviewed maintenance contains paths outside the actual maintenance scope.");
  assert(
    maintenance.some(({ path }) => path === "package.json") || maintenanceProof == null,
    "Unexpected root package maintenance proof.",
  );
  deepStrictEqual(
    publicChanges,
    [...approvedPaths].sort(),
    "The changed documentation paths differ from the approval record",
  );
  return { packageToPrevious, previousToProposed, packageToProposed };
}
