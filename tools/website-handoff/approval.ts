import { lstatSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  approvalId,
  assert,
  CORE_REPOSITORY,
  exactObject,
  field,
  gitHash,
  isSafePath,
  PACKAGE_NAMES,
  reviewReference,
  sha256,
  sha256Pattern,
  sha512Pattern,
  sourceIdentity,
  versionPattern,
  WEBSITE_REPOSITORY,
  websiteContextId,
} from "./contract.ts";
import { parseMaintenance } from "./maintenance-scope.ts";
import type { PackageName, SourceIdentity } from "./contract.ts";
import type { MaintenanceEntry } from "./maintenance-scope.ts";

export interface PackageApproval {
  name: PackageName;
  path: string;
  bytes: number;
  sha256: string;
  sha512: string;
  integrity: string;
}

interface BaseApproval {
  sourceRepository: typeof CORE_REPOSITORY;
  targetRepository: typeof WEBSITE_REPOSITORY;
  approvalReference: string;
  frameworkVersion: string;
  intendedVersionContext: string;
  packageSource: SourceIdentity;
}

interface DocumentationScope {
  previous: SourceIdentity;
  proposed: SourceIdentity;
  changedPaths: string[];
  maintenance?: MaintenanceEntry[];
}

export interface CandidateDocumentationApproval extends BaseApproval {
  schemaVersion: 1 | 2;
  mode: "documentation";
  releaseStatus: "candidate";
  documentation: DocumentationScope;
  packageArtifactReference: { kind: "candidate-zip"; sha256: string; packages: PackageApproval[] };
}

export interface PublishedDocumentationApproval extends BaseApproval {
  schemaVersion: 2;
  mode: "documentation";
  releaseStatus: "stable" | "prerelease";
  documentation: DocumentationScope & { maintenance: MaintenanceEntry[] };
  packageArtifactReference: { kind: "npm-exact"; sha256: null; packages: PackageApproval[] };
  originalPublication: { sha256: string };
}

export type DocumentationApproval = CandidateDocumentationApproval | PublishedDocumentationApproval;

export interface ReleaseApproval extends BaseApproval {
  schemaVersion: 1;
  mode: "release";
  releaseStatus: "stable" | "prerelease";
  documentation: { previous: null; proposed: SourceIdentity; changedPaths: string[] };
  packageArtifactReference: { kind: "npm-exact"; sha256: null; packages: PackageApproval[] };
  publication: { g5Reference: string; tagObject: string; publicationWorkflow: string };
}

export type Approval = DocumentationApproval | ReleaseApproval;
export interface TrustedApproval {
  id: string;
  digest: string;
  record: Approval;
}

export function packagePath(name: string, version: string) {
  return `package-candidates/${name.replace(/^@/, "").replace("/", "-")}-${version}.tgz`;
}

export function parseApproval(value: unknown): Approval {
  const surface = value as Record<string, unknown> | null;
  const release = surface?.["mode"] === "release";
  const schemaVersion = surface?.["schemaVersion"];
  assert(schemaVersion === 1 || (schemaVersion === 2 && !release), "Unsupported review record schema.");
  const publishedDocumentation =
    schemaVersion === 2 &&
    surface?.["mode"] === "documentation" &&
    (surface["releaseStatus"] === "stable" || surface["releaseStatus"] === "prerelease");
  const root = exactObject(
    value,
    [
      "schemaVersion",
      "mode",
      "sourceRepository",
      "targetRepository",
      "approvalReference",
      "frameworkVersion",
      "releaseStatus",
      "intendedVersionContext",
      "packageSource",
      "documentation",
      "packageArtifactReference",
      ...(release ? ["publication"] : []),
      ...(publishedDocumentation ? ["originalPublication"] : []),
    ],
    "review record",
  );
  assert(root["mode"] === "documentation" || release, "Unsupported handoff mode.");
  assert(
    root["sourceRepository"] === CORE_REPOSITORY && root["targetRepository"] === WEBSITE_REPOSITORY,
    "The review record has an unauthorized repository.",
  );

  const frameworkVersion = field(root["frameworkVersion"], versionPattern, "framework version");
  const packageSource = sourceIdentity(root["packageSource"], "package source");
  const intendedVersionContext = field(root["intendedVersionContext"], approvalId, "version context");
  const approvalReference = field(root["approvalReference"], reviewReference, "review reference");
  const doc = exactObject(
    root["documentation"],
    ["previous", "proposed", "changedPaths", ...(schemaVersion === 2 ? ["maintenance"] : [])],
    "documentation scope",
  );
  const proposed = sourceIdentity(doc["proposed"], "proposed documentation");
  const changedPaths = doc["changedPaths"];
  assert(
    Array.isArray(changedPaths) &&
      changedPaths.every(isSafePath) &&
      new Set(changedPaths.map((path) => path.toLowerCase())).size === changedPaths.length,
    "Invalid reviewed change paths.",
  );

  const artifacts = exactObject(
    root["packageArtifactReference"],
    ["kind", "sha256", "packages"],
    "package artifact reference",
  );
  const entries = artifacts["packages"];
  assert(Array.isArray(entries) && entries.length === PACKAGE_NAMES.length, "The review must bind all six packages.");
  const packages = PACKAGE_NAMES.map((name, index): PackageApproval => {
    const item = exactObject(
      entries[index],
      ["name", "path", "bytes", "sha256", "sha512", "integrity"],
      name + " archive",
    );
    const path = packagePath(name, frameworkVersion);
    assert(item["name"] === name && item["path"] === path, `Invalid package order or archive path for ${name}.`);
    const bytes = item["bytes"];
    assert(
      typeof bytes === "number" && Number.isSafeInteger(bytes) && bytes > 0 && bytes <= 32 * 1024 * 1024,
      `Invalid archive size for ${name}.`,
    );
    const hash512 = field(item["sha512"], sha512Pattern, name + " SHA-512");
    const integrity = "sha512-" + Buffer.from(hash512, "hex").toString("base64");
    assert(item["integrity"] === integrity, `Invalid SRI for ${name}.`);
    return {
      name,
      path,
      bytes,
      sha256: field(item["sha256"], sha256Pattern, name + " SHA-256"),
      sha512: hash512,
      integrity,
    };
  });
  const base: BaseApproval = {
    sourceRepository: CORE_REPOSITORY,
    targetRepository: WEBSITE_REPOSITORY,
    approvalReference,
    frameworkVersion,
    intendedVersionContext,
    packageSource,
  };
  const releaseStatus = root["releaseStatus"];
  if (release) {
    assert(
      (releaseStatus === "stable" || releaseStatus === "prerelease") &&
        frameworkVersion.includes("-") === (releaseStatus === "prerelease") &&
        intendedVersionContext === frameworkVersion &&
        artifacts["kind"] === "npm-exact" &&
        artifacts["sha256"] === null &&
        doc["previous"] === null,
      "Inconsistent approved release context.",
    );
    const publication = exactObject(
      root["publication"],
      ["g5Reference", "tagObject", "publicationWorkflow"],
      "publication approval",
    );
    return {
      ...base,
      schemaVersion: 1,
      mode: "release",
      releaseStatus,
      documentation: { previous: null, proposed, changedPaths: [...changedPaths].sort() },
      packageArtifactReference: { kind: "npm-exact", sha256: null, packages },
      publication: {
        g5Reference: field(publication["g5Reference"], reviewReference, "G5 review reference"),
        tagObject: field(publication["tagObject"], gitHash, "signed tag object"),
        publicationWorkflow: field(
          publication["publicationWorkflow"],
          /^\.github\/workflows\/[\w.-]+\.ya?ml$/,
          "publication workflow",
        ),
      },
    };
  }
  const previous = sourceIdentity(doc["previous"], "previous documentation");
  const documentation = { previous, proposed, changedPaths: [...changedPaths].sort() };
  const maintenance = schemaVersion === 2 ? parseMaintenance(doc["maintenance"]) : undefined;
  assert(
    !maintenance?.some(({ path }) =>
      changedPaths.some((changedPath) => changedPath.toLowerCase() === path.toLowerCase()),
    ),
    "A reviewed path cannot be both public documentation and maintenance.",
  );
  if (publishedDocumentation) {
    assert(
      (releaseStatus === "stable" || releaseStatus === "prerelease") &&
        frameworkVersion.includes("-") === (releaseStatus === "prerelease") &&
        websiteContextId.test(intendedVersionContext) &&
        !["candidate", "assets", "next", "quick-start"].includes(intendedVersionContext) &&
        artifacts["kind"] === "npm-exact" &&
        artifacts["sha256"] === null &&
        maintenance,
      "Inconsistent existing published documentation context.",
    );
    const original = exactObject(root["originalPublication"], ["sha256"], "original publication");
    return {
      ...base,
      schemaVersion: 2,
      mode: "documentation",
      releaseStatus,
      documentation: { ...documentation, maintenance },
      packageArtifactReference: { kind: "npm-exact", sha256: null, packages },
      originalPublication: { sha256: field(original["sha256"], sha256Pattern, "retained publication ZIP SHA-256") },
    };
  }
  assert(
    releaseStatus === "candidate" && intendedVersionContext === "candidate" && artifacts["kind"] === "candidate-zip",
    "Inconsistent private candidate context.",
  );
  return {
    ...base,
    schemaVersion,
    mode: "documentation",
    releaseStatus,
    documentation: { ...documentation, ...(maintenance ? { maintenance } : {}) },
    packageArtifactReference: {
      kind: "candidate-zip",
      sha256: field(artifacts["sha256"], sha256Pattern, "approved candidate ZIP SHA-256"),
      packages,
    },
  };
}

export function retainedPublicationDigest(approval: PublishedDocumentationApproval, trustedDigest: string | undefined) {
  const digest = field(trustedDigest, sha256Pattern, "independently configured publication digest");
  assert(digest === approval.originalPublication.sha256, "The original publication does not match the trusted digest.");
  return digest;
}

export function approveBytes(id: string, bytes: Buffer, trustedDigest: string | undefined): TrustedApproval {
  field(id, approvalId, "approval record ID");
  assert(id.length <= 96, "Approval record ID is too long.");
  const digest = field(trustedDigest, sha256Pattern, "independently configured approval digest");
  assert(bytes.length <= 64 * 1024 && sha256(bytes) === digest, "The review record does not match the trusted digest.");
  return { id, digest, record: parseApproval(JSON.parse(bytes.toString("utf8"))) };
}

export function readApproval(directory: string, id: string, trustedDigest: string | undefined) {
  field(id, approvalId, "approval record ID");
  assert(id.length <= 96, "Approval record ID is too long.");
  const path = join(directory, id + ".json");
  const stats = lstatSync(path);
  assert(stats.isFile() && stats.size <= 64 * 1024, "Expected a regular review record file.");
  return approveBytes(id, readFileSync(path), trustedDigest);
}
