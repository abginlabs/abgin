import { createHash } from "node:crypto";
import {
  assert,
  CORE_REPOSITORY,
  gitHash,
  PACKAGE_NAMES,
  reviewReference,
  sha256Pattern,
  sha512Pattern,
  versionPattern,
} from "./contract.ts";
import type { PackageName, ReleaseStatus as FrameworkStatus } from "./contract.ts";

type ReleaseStatus = Exclude<FrameworkStatus, "candidate">;
const github = "https://github.com/" + CORE_REPOSITORY;
const githubApi = "https://api.github.com/repos/" + CORE_REPOSITORY;
const registry = "https://registry.npmjs.org";
const workflowPath = /^\.github\/workflows\/[A-Za-z0-9][A-Za-z0-9._-]*\.ya?ml$/;

export interface ReleaseRequest {
  frameworkVersion: string;
  status: ReleaseStatus;
  packageRevision: string;
  packageSourceTree: string;
  documentationRevision: string;
  documentationSourceTree: string;
  approvalReference: string;
}

interface PackagePublication {
  name: PackageName;
  sha256: string;
  sha512: string;
  integrity: string;
}

export interface ApprovedRelease extends ReleaseRequest {
  sourceRepository: string;
  g5Reference: string;
  tagObject: string;
  publicationWorkflow: string;
  packages: readonly PackagePublication[];
}

interface ProvenanceSubject extends PackagePublication {
  version: string;
  sourceRepository: typeof CORE_REPOSITORY;
  sourceCommit: string;
  publicationWorkflow: string;
}

export interface ReleaseEvidenceReader {
  readGitHubRelease(tag: string): Promise<unknown>;
  readGitHubTagRef(tag: string): Promise<unknown>;
  readGitHubAnnotatedTag(oid: string): Promise<unknown>;
  readNpmPackument(name: PackageName): Promise<unknown>;
  readNpmTarball(url: string): Promise<Uint8Array>;
  /** Supply only claims verified by a trusted npm audit signatures and provenance adapter. */
  verifyNpmProvenance(subject: ProvenanceSubject): Promise<unknown>;
}

export interface VerifiedPackagePublication extends ProvenanceSubject {
  archiveBytes: number;
  attestationSha256: string;
}

export interface VerifiedRelease {
  metadata: {
    tag: string;
    tagObject: string;
    releaseId: number;
    url: string;
    publishedAt: string;
    status: ReleaseStatus;
    distTag: "latest" | "next";
    g5Reference: string;
  };
  packageArchives: ReadonlyMap<PackageName, Buffer>;
  registryEvidence: readonly VerifiedPackagePublication[];
}

function record(value: unknown, label: string): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`Missing or invalid ${label}.`);
  }
  return value as Record<string, unknown>;
}

function matches(value: unknown, pattern: RegExp): value is string {
  return typeof value === "string" && pattern.test(value);
}

function isSha256(value: unknown): value is string {
  return matches(value, sha256Pattern);
}

function integrityFor(sha512: string) {
  return "sha512-" + Buffer.from(sha512, "hex").toString("base64");
}

function approvalIdentities(request: ReleaseRequest, approved: ApprovedRelease) {
  assert(
    approved.sourceRepository === CORE_REPOSITORY &&
      matches(approved.g5Reference, reviewReference) &&
      approved.g5Reference !== approved.approvalReference &&
      matches(approved.approvalReference, reviewReference) &&
      matches(approved.publicationWorkflow, workflowPath) &&
      matches(approved.tagObject, gitHash),
    "Release approval lacks the authorized repository, G5 evidence, workflow or signed tag identity.",
  );
  const identityKeys = [
    "frameworkVersion",
    "status",
    "packageRevision",
    "packageSourceTree",
    "documentationRevision",
    "documentationSourceTree",
    "approvalReference",
  ] as const;
  for (const key of identityKeys) {
    assert(request[key] === approved[key], `The requested ${key} differs from release approval.`);
  }
  for (const sha of [
    request.packageRevision,
    request.packageSourceTree,
    request.documentationRevision,
    request.documentationSourceTree,
  ]) {
    assert(matches(sha, gitHash), "Release approval requires immutable commit and tree identities.");
  }
  assert(
    matches(request.frameworkVersion, versionPattern) &&
      request.status === (request.frameworkVersion.includes("-") ? "prerelease" : "stable"),
    "The framework version conflicts with the approved release status.",
  );
  const rawPackageList: unknown = approved.packages;
  assert(
    Array.isArray(rawPackageList) && rawPackageList.length === PACKAGE_NAMES.length,
    "Release approval requires all six coordinated package identities.",
  );
  return PACKAGE_NAMES.map((name, index) => {
    const pkg = approved.packages[index];
    assert(
      pkg?.name === name &&
        isSha256(pkg.sha256) &&
        matches(pkg.sha512, sha512Pattern) &&
        pkg.integrity === integrityFor(pkg.sha512),
      `Release approval has a missing, invalid or out-of-order package identity for ${name}.`,
    );
    return pkg;
  });
}

function publishedTimestamp(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(value)) return false;
  const parsed = new Date(value);
  return Number.isFinite(parsed.valueOf()) && parsed.toISOString() === value.replace("Z", ".000Z");
}

async function publishedMetadata(
  tag: string,
  approved: ApprovedRelease,
  reader: ReleaseEvidenceReader,
): Promise<VerifiedRelease["metadata"]> {
  const release = record(await reader.readGitHubRelease(tag), "published GitHub release");
  const releaseId = release["id"];
  const publishedAt = release["published_at"];
  const url = github + "/releases/tag/" + tag;
  assert(
    typeof releaseId === "number" &&
      Number.isSafeInteger(releaseId) &&
      releaseId > 0 &&
      release["url"] === `${githubApi}/releases/${releaseId}` &&
      release["html_url"] === url &&
      release["tag_name"] === tag &&
      release["draft"] === false &&
      release["prerelease"] === (approved.status === "prerelease") &&
      publishedTimestamp(publishedAt),
    "GitHub release is missing, a draft, or conflicts with the approved repository, tag or release status.",
  );

  const ref = record(await reader.readGitHubTagRef(tag), "GitHub tag reference");
  const refTarget = record(ref["object"], "GitHub tag reference object");
  const tagUrl = githubApi + "/git/tags/" + approved.tagObject;
  assert(
    ref["ref"] === "refs/tags/" + tag &&
      ref["url"] === githubApi + "/git/refs/tags/" + tag &&
      refTarget["type"] === "tag" &&
      refTarget["sha"] === approved.tagObject &&
      refTarget["url"] === tagUrl,
    "The GitHub tag reference does not identify the approved annotated tag.",
  );

  const annotated = record(await reader.readGitHubAnnotatedTag(approved.tagObject), "annotated GitHub tag");
  const annotatedTarget = record(annotated["object"], "annotated tag target");
  const signature = record(annotated["verification"], "GitHub tag signature");
  assert(
    annotated["sha"] === approved.tagObject &&
      annotated["url"] === tagUrl &&
      annotated["tag"] === tag &&
      annotatedTarget["type"] === "commit" &&
      annotatedTarget["sha"] === approved.packageRevision &&
      annotatedTarget["url"] === githubApi + "/git/commits/" + approved.packageRevision &&
      signature["verified"] === true &&
      signature["reason"] === "valid" &&
      typeof signature["signature"] === "string" &&
      signature["signature"].length > 0 &&
      typeof signature["payload"] === "string" &&
      signature["payload"].startsWith(`object ${approved.packageRevision}\ntype commit\ntag ${tag}\n`),
    "The approved annotated tag signature or package commit could not be verified.",
  );

  return {
    tag,
    tagObject: approved.tagObject,
    releaseId,
    url,
    publishedAt,
    status: approved.status,
    distTag: approved.status === "stable" ? "latest" : "next",
    g5Reference: approved.g5Reference,
  };
}

function verifyArchiveUrl(observed: unknown, expected: string, name: string) {
  assert(typeof observed === "string", `Registry tarball for ${name} is unavailable.`);
  let actual: URL;
  let path: string;
  try {
    actual = new URL(observed);
    path = decodeURIComponent(actual.pathname);
  } catch {
    throw new Error(`Registry tarball for ${name} has an invalid URL.`);
  }
  assert(
    actual.origin === registry &&
      !actual.username &&
      !actual.password &&
      !actual.search &&
      !actual.hash &&
      path === new URL(expected).pathname,
    `Registry tarball for ${name} does not match the approved package URL.`,
  );
}

async function verifyRegistryPackage(
  pkg: PackagePublication,
  approved: ApprovedRelease,
  channel: VerifiedRelease["metadata"]["distTag"],
  reader: ReleaseEvidenceReader,
): Promise<{ bytes: Buffer; evidence: VerifiedPackagePublication }> {
  const { name, integrity } = pkg;
  const version = approved.frameworkVersion;
  const packument = record(await reader.readNpmPackument(name), `public npm package ${name}`);
  const tags = record(packument["dist-tags"], `dist-tags for ${name}`);
  const versions = record(packument["versions"], `versions for ${name}`);
  const release = record(versions[version], `published ${name}@${version}`);
  const dist = record(release["dist"], `distribution for ${name}@${version}`);
  assert(
    packument["name"] === name &&
      release["name"] === name &&
      release["version"] === version &&
      release["private"] !== true &&
      tags[channel] === version &&
      (channel !== "next" || tags["latest"] !== version),
    `Registry identity or ${channel} promotion does not match the approved ${name}@${version}.`,
  );
  assert(dist["integrity"] === integrity, `Registry integrity differs for ${name}@${version}.`);
  const archiveUrl = `${registry}/${name}/-/${name.split("/").at(-1) ?? ""}-${version}.tgz`;
  verifyArchiveUrl(dist["tarball"], archiveUrl, name);

  const body = await reader.readNpmTarball(archiveUrl);
  assert(body instanceof Uint8Array && body.byteLength > 0, `Registry tarball for ${name} is unavailable.`);
  const bytes = Buffer.from(body);
  assert(
    createHash("sha256").update(bytes).digest("hex") === pkg.sha256 &&
      createHash("sha512").update(bytes).digest("hex") === pkg.sha512,
    `Registry tarball bytes differ from the approved ${name}@${version}.`,
  );

  const subject: ProvenanceSubject = {
    ...pkg,
    version,
    sourceRepository: CORE_REPOSITORY,
    sourceCommit: approved.packageRevision,
    publicationWorkflow: approved.publicationWorkflow,
  };
  const provenance = record(
    await reader.verifyNpmProvenance(Object.freeze({ ...subject })),
    `verified npm provenance for ${name}`,
  );
  const fields = [
    "name",
    "version",
    "sha256",
    "sha512",
    "integrity",
    "sourceRepository",
    "sourceCommit",
    "publicationWorkflow",
  ] as const;
  assert(
    fields.every((key) => provenance[key] === subject[key]),
    `Verified npm provenance differs for ${name}@${version}.`,
  );
  const attestationSha256 = provenance["attestationSha256"];
  assert(isSha256(attestationSha256), `Missing verified attestation identity for ${name}@${version}.`);
  return { bytes, evidence: { ...subject, archiveBytes: bytes.length, attestationSha256 } };
}

/**
 * Validate publication after G5. The caller supplies the protected approval and verification adapter
 * independently of the request. A workflow with no configured adapter must fail before this call.
 */
export async function verifyPublishedRelease(
  request: ReleaseRequest,
  approved: ApprovedRelease | undefined,
  reader: ReleaseEvidenceReader,
): Promise<VerifiedRelease> {
  if (!approved) throw new Error("Release handoff requires a separate G5 and maintainer approval record.");
  const approval = structuredClone(approved);
  const packages = approvalIdentities(request, approval);
  const metadata = await publishedMetadata("v" + approval.frameworkVersion, approval, reader);
  const packageArchives = new Map<PackageName, Buffer>();
  const registryEvidence: VerifiedPackagePublication[] = [];
  for (const pkg of packages) {
    const { bytes, evidence } = await verifyRegistryPackage(pkg, approval, metadata.distTag, reader);
    packageArchives.set(pkg.name, bytes);
    registryEvidence.push(evidence);
  }
  return { metadata, packageArchives, registryEvidence };
}

export function verifyReleaseChangelog(
  markdown: string,
  frameworkVersion: string,
  status: ReleaseStatus,
  publishedAt: string,
) {
  let fence: string | undefined;
  let enclosedComment = false;
  let matches = 0;
  for (const line of markdown.split(/\r?\n/)) {
    if (!fence && (enclosedComment || line.includes("<!--"))) {
      enclosedComment =
        line.lastIndexOf("<!--") > line.lastIndexOf("-->") || (enclosedComment && !line.includes("-->"));
      continue;
    }
    const boundary = /^ {0,3}(\x60{3,}|~{3,})(.*)$/.exec(line);
    const marker = boundary?.[1];
    if (marker) {
      if (!fence) fence = marker;
      else if (marker[0] === fence[0] && marker.length >= fence.length && boundary[2]?.trim() === "") {
        fence = undefined;
      }
      continue;
    }
    if (fence) continue;
    const heading =
      /^ {0,3}##\s+(?:\[([^\]]+)\]|(\S+))(?:\s+(candidate|prerelease|released))?(?:\s+-\s+(\S+))?(?:\s+#+)?\s*$/i.exec(
        line,
      );
    if (!heading || (heading[1] ?? heading[2]) !== frameworkVersion) continue;
    const authoredStatus = heading[3]?.toLowerCase();
    assert(
      authoredStatus !== "candidate" &&
        (!authoredStatus || authoredStatus === (status === "stable" ? "released" : "prerelease")) &&
        (!heading[4] || heading[4] === publishedAt.slice(0, 10)),
      `The authored Changelog conflicts with the verified ${frameworkVersion} release.`,
    );
    matches++;
  }
  assert(matches === 1, `The authored Changelog must include one verified ${frameworkVersion} release section.`);
}
