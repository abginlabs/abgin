import { retainedPublicationDigest } from "./approval.ts";
import {
  approvalId,
  assert,
  canonicalJson,
  CORE_REPOSITORY,
  exactObject,
  field,
  gitHash,
  isSafePath,
  reviewReference,
  sha256,
  sha256Pattern,
  sourceIdentity,
  WEBSITE_REPOSITORY,
} from "./contract.ts";
import { readVerifiedZip } from "./packages.ts";
import { gitReader, verifyGitIdentity } from "./source-proof.ts";
import type { PublishedDocumentationApproval } from "./approval.ts";
import type { SourceIdentity } from "./contract.ts";
import type { VerifiedRelease } from "./release.ts";

const releaseManifestName = "website-handoff.json";
const releaseEvidenceName = "release-evidence.json";
const contextBindingName = "context-binding.json";
const legacyCoreRepository = "mrezdev/abgin";
const legacyWebsiteRepository = "mrezdev/abgin-website";
const jsonLimit = 1024 * 1024;
const workflowPath = /^\.github\/workflows\/[a-zA-Z0-9][a-zA-Z0-9._-]*\.ya?ml$/;

export interface RetainedPublication {
  contextId: string;
  manifestDigest: string;
  handoffId: string;
  documentation: SourceIdentity;
  release: VerifiedRelease["metadata"];
}

function parse(bytes: Buffer): unknown {
  return JSON.parse(bytes.toString("utf8")) as unknown;
}

function retainedReleaseMetadata(
  value: unknown,
  approval: PublishedDocumentationApproval,
  sourceRepository: string,
): VerifiedRelease["metadata"] {
  const record = exactObject(
    value,
    ["tag", "tagObject", "releaseId", "url", "publishedAt", "status", "distTag", "g5Reference"],
    "original release metadata",
  );
  const tag = "v" + approval.frameworkVersion;
  const url = `https://github.com/${sourceRepository}/releases/tag/${tag}`;
  const status = approval.releaseStatus;
  const distTag = status === "stable" ? "latest" : "next";
  const releaseId = record["releaseId"];
  const publishedAt = field(
    record["publishedAt"],
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/,
    "original publication date",
  );
  const date = new Date(publishedAt);
  assert(
    record["tag"] === tag &&
      record["url"] === url &&
      record["status"] === status &&
      record["distTag"] === distTag &&
      typeof releaseId === "number" &&
      Number.isSafeInteger(releaseId) &&
      releaseId > 0 &&
      Number.isFinite(date.valueOf()) &&
      date.toISOString() === publishedAt.replace("Z", ".000Z"),
    "The original publication metadata conflicts with the approved release context.",
  );
  return {
    tag,
    tagObject: field(record["tagObject"], gitHash, "original signed tag object"),
    releaseId,
    url,
    publishedAt,
    status,
    distTag,
    g5Reference: field(record["g5Reference"], reviewReference, "original G5 approval reference"),
  };
}

function originalManifest(bytes: Buffer, approval: PublishedDocumentationApproval) {
  const manifest = exactObject(
    parse(bytes),
    [
      "schemaVersion",
      "mode",
      "sourceRepository",
      "targetRepository",
      "frameworkVersion",
      "releaseStatus",
      "intendedVersionContext",
      "packageSource",
      "documentation",
      "packageArtifactReference",
      "release",
      "handoffId",
      "approval",
      "files",
    ],
    "original release handoff manifest",
  );
  const { handoffId: recordedId, approval: recordedApproval, files: recordedFiles, ...identity } = manifest;
  const sourceRepository = identity["sourceRepository"];
  const targetRepository = identity["targetRepository"];
  // These names describe bytes retained under a separate approved digest.
  const approvedPair =
    (sourceRepository === CORE_REPOSITORY && targetRepository === WEBSITE_REPOSITORY) ||
    (sourceRepository === legacyCoreRepository && targetRepository === legacyWebsiteRepository);
  assert(
    identity["schemaVersion"] === 1 &&
      identity["mode"] === "release" &&
      approvedPair &&
      identity["frameworkVersion"] === approval.frameworkVersion &&
      identity["releaseStatus"] === approval.releaseStatus &&
      identity["intendedVersionContext"] === approval.frameworkVersion &&
      canonicalJson(sourceIdentity(identity["packageSource"], "original package source")) ===
        canonicalJson(approval.packageSource) &&
      canonicalJson(identity["packageArtifactReference"]) === canonicalJson(approval.packageArtifactReference),
    "The original release handoff does not match the approved package version, source or artifact set.",
  );
  const handoffId = field(recordedId, sha256Pattern, "original handoff ID");
  assert(sha256(canonicalJson(identity)) === handoffId, "The original release handoff ID does not match its identity.");
  const originalApproval = exactObject(recordedApproval, ["id", "digest", "reference"], "original release approval");
  field(originalApproval["id"], approvalId, "original release approval ID");
  field(originalApproval["digest"], sha256Pattern, "original release approval digest");
  const reference = field(originalApproval["reference"], reviewReference, "original release approval reference");
  const release = retainedReleaseMetadata(identity["release"], approval, sourceRepository);
  assert(reference !== release.g5Reference, "The original release requires a separate G5 approval reference.");
  const documentation = exactObject(
    identity["documentation"],
    ["previous", "proposed", "changedPaths"],
    "original release documentation scope",
  );
  const changedPaths = documentation["changedPaths"];
  assert(
    documentation["previous"] === null &&
      Array.isArray(changedPaths) &&
      changedPaths.every(isSafePath) &&
      new Set(changedPaths).size === changedPaths.length,
    "The original release documentation scope is invalid.",
  );
  assert(Array.isArray(recordedFiles) && recordedFiles.length <= 2048, "Invalid original release file inventory.");
  const files = new Map<string, { bytes: number; sha256: string }>();
  const casefolded = new Set<string>();
  for (const raw of recordedFiles) {
    const file = exactObject(raw, ["path", "bytes", "sha256"], "original release file");
    const path = file["path"];
    const size = file["bytes"];
    assert(
      isSafePath(path) &&
        !casefolded.has(path.toLowerCase()) &&
        typeof size === "number" &&
        Number.isSafeInteger(size) &&
        size >= 0 &&
        size <= 96 * 1024 * 1024,
      "Invalid or duplicate original release file.",
    );
    casefolded.add(path.toLowerCase());
    files.set(path, { bytes: size, sha256: field(file["sha256"], sha256Pattern, "original release file SHA-256") });
  }
  return {
    handoffId,
    sourceRepository,
    documentation: sourceIdentity(documentation["proposed"], "original release documentation"),
    release,
    files,
  };
}

function verifyRetainedEvidence(
  bytes: Buffer,
  release: VerifiedRelease["metadata"],
  approval: PublishedDocumentationApproval,
  sourceRepository: string,
) {
  const data = exactObject(parse(bytes), ["metadata", "registryEvidence"], "retained release verification evidence");
  assert(
    canonicalJson(data["metadata"]) === canonicalJson(release),
    "The retained release metadata differs from the original release manifest.",
  );
  const evidence = data["registryEvidence"];
  const packages = approval.packageArtifactReference.packages;
  assert(
    Array.isArray(evidence) && evidence.length === packages.length,
    "Retained publication evidence must cover all six packages.",
  );
  let publicationWorkflow: string | undefined;
  for (const [index, pkg] of packages.entries()) {
    const item = exactObject(
      evidence[index],
      [
        "name",
        "path",
        "bytes",
        "version",
        "sha256",
        "sha512",
        "integrity",
        "sourceRepository",
        "sourceCommit",
        "publicationWorkflow",
        "archiveBytes",
        "attestationSha256",
      ],
      `original publication evidence for ${pkg.name}`,
    );
    const workflow = field(item["publicationWorkflow"], workflowPath, "original publication workflow");
    field(item["attestationSha256"], sha256Pattern, `original attestation digest for ${pkg.name}`);
    assert(
      item["name"] === pkg.name &&
        item["path"] === pkg.path &&
        item["bytes"] === pkg.bytes &&
        item["version"] === approval.frameworkVersion &&
        item["sha256"] === pkg.sha256 &&
        item["sha512"] === pkg.sha512 &&
        item["integrity"] === pkg.integrity &&
        item["sourceRepository"] === sourceRepository &&
        item["sourceCommit"] === approval.packageSource.revision &&
        item["archiveBytes"] === pkg.bytes &&
        (publicationWorkflow === undefined || publicationWorkflow === workflow),
      `Retained publication evidence differs for ${pkg.name}.`,
    );
    publicationWorkflow = workflow;
  }
}

/** Reuse the separately approved original publication without looking up mutable registry tags. */
export function readRetainedPublication(
  path: string,
  approval: PublishedDocumentationApproval,
  trustedDigest: string | undefined,
) {
  const digest = retainedPublicationDigest(approval, trustedDigest);
  return readVerifiedZip(path, digest, "retained publication", ({ entries, read, verifyRegularEntries }) => {
    const packages = approval.packageArtifactReference.packages;
    const paths = [releaseManifestName, releaseEvidenceName, contextBindingName, ...packages.map(({ path }) => path)];
    const packageFolderCount = entries.filter((entry) => entry === "package-candidates/").length;
    assert(
      packageFolderCount <= 1 &&
        entries.length === paths.length + packageFolderCount &&
        paths.every((name) => entries.filter((entry) => entry === name).length === 1),
      "The retained publication ZIP must contain the context binding, original release records and exact six archives.",
    );
    verifyRegularEntries();
    const manifestBytes = read(releaseManifestName, jsonLimit);
    const manifestDigest = sha256(manifestBytes);
    const binding = exactObject(
      parse(read(contextBindingName, 16 * 1024)),
      ["schemaVersion", "contextId", "releaseManifestSha256"],
      "retained publication context binding",
    );
    const contextId = binding["contextId"];
    assert(
      binding["schemaVersion"] === 1 &&
        contextId === approval.intendedVersionContext &&
        binding["releaseManifestSha256"] === manifestDigest,
      "The retained publication does not bind the intended Website context and original release manifest.",
    );
    const { handoffId, sourceRepository, documentation, release, files } = originalManifest(manifestBytes, approval);
    const readManifestFile = (name: string, maxBytes: number) => {
      const expected = files.get(name);
      assert(expected && expected.bytes <= maxBytes, `Missing or oversized original release file ${name}.`);
      const bytes = read(name, maxBytes);
      assert(
        bytes.length === expected.bytes && sha256(bytes) === expected.sha256,
        `Retained file ${name} differs from the original release manifest.`,
      );
      return bytes;
    };
    verifyRetainedEvidence(readManifestFile(releaseEvidenceName, jsonLimit), release, approval, sourceRepository);
    const archives = new Map(
      packages.map((pkg) => {
        const record = files.get(pkg.path);
        assert(
          record?.bytes === pkg.bytes && record.sha256 === pkg.sha256,
          `The original release manifest does not supply the approved archive for ${pkg.name}.`,
        );
        return [pkg.name, readManifestFile(pkg.path, pkg.bytes + 1024)];
      }),
    );
    return {
      archives,
      publication: { contextId, manifestDigest, handoffId, documentation, release } satisfies RetainedPublication,
    };
  });
}

export function verifyRetainedPredecessor(
  repository: string,
  packageSource: SourceIdentity,
  originalDocumentation: SourceIdentity,
  previousDocumentation: SourceIdentity,
) {
  const git = gitReader(repository);
  for (const identity of [packageSource, originalDocumentation, previousDocumentation])
    verifyGitIdentity(git, identity);
  for (const [earlier, later] of [
    [packageSource, originalDocumentation],
    [originalDocumentation, previousDocumentation],
  ] as const) {
    try {
      git(["merge-base", "--is-ancestor", earlier.revision, later.revision]);
    } catch (cause) {
      throw new Error(
        "The approved documentation predecessor must descend from the retained release documentation and package source.",
        { cause },
      );
    }
  }
}
