import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { assert, canonicalJson, isSafePath, jsonBytes, readJson, sha256 } from "./contract.ts";
import { checkPackageSource, readCandidateArchives, verifyPackageSet } from "./packages.ts";
import { readRetainedPublication, verifyRetainedPredecessor } from "./retained-publication.ts";
import { verifyPublishedRelease, verifyReleaseChangelog } from "./release.ts";
import {
  exportDocumentation,
  verifyDocumentation,
  verifyDocumentationScope,
  verifyPortableDocumentationScope,
} from "./source.ts";
import type { ReleaseApproval, TrustedApproval } from "./approval.ts";
import type { ReleaseEvidenceReader, ReleaseRequest, VerifiedRelease } from "./release.ts";

const manifestName = "website-handoff.json";
const checksumName = "SHA256SUMS.txt";
const evidenceName = "release-evidence.json";
const previousProofName = "previous-source-tree.json";
const previousChangelogName = "previous-changelog.md";
const maintenanceProofName = "maintenance-proof.json";
const maxArtifactBytes = 96 * 1024 * 1024;
const maxFiles = 2048;
const documentFiles = ["package-hashes.json", "source-inventory.json", "source-tree.json", "verification-summary.json"];

interface VerificationOptions {
  approval: TrustedApproval;
  candidate?: string;
  candidatePurpose?: "rehearsal";
  retained?: string;
  publicationDigest?: string;
  releaseReader?: ReleaseEvidenceReader;
}

interface PreparationOptions extends VerificationOptions {
  repository: string;
  destination: string;
}

interface FileDigest {
  path: string;
  bytes: number;
  sha256: string;
}

function packageRequest(record: ReleaseApproval): ReleaseRequest {
  return {
    frameworkVersion: record.frameworkVersion,
    status: record.releaseStatus,
    approvalReference: record.approvalReference,
    packageRevision: record.packageSource.revision,
    packageSourceTree: record.packageSource.tree,
    documentationRevision: record.documentation.proposed.revision,
    documentationSourceTree: record.documentation.proposed.tree,
  };
}

async function loadPackages({
  approval: { record },
  candidate,
  candidatePurpose,
  retained,
  publicationDigest,
  releaseReader,
}: VerificationOptions) {
  if (record.mode === "documentation") {
    if (record.releaseStatus === "candidate") {
      assert(candidate && !retained, "Supply only the original approved candidate ZIP.");
      const archives = readCandidateArchives(candidate, record, candidatePurpose);
      return { archives, release: null, publication: null, ...verifyPackageSet(archives, record) };
    }
    assert(retained && !candidate, "Supply only the approved retained publication ZIP.");
    const { archives, publication } = readRetainedPublication(retained, record, publicationDigest);
    return {
      archives,
      release: null,
      publication: { artifactSha256: record.originalPublication.sha256, ...publication },
      ...verifyPackageSet(archives, record),
    };
  }
  assert(releaseReader, "Release handoffs require a separately authorized publication evidence reader.");
  assert(!candidate && !retained, "A release handoff requires the exact newly published package set.");
  const request = packageRequest(record);
  const release = await verifyPublishedRelease(
    request,
    {
      ...request,
      ...record.publication,
      sourceRepository: record.sourceRepository,
      packages: record.packageArtifactReference.packages,
    },
    releaseReader,
  );
  const archives = release.packageArchives;
  return { archives, release, publication: null, ...verifyPackageSet(archives, record) };
}

function fileDigests(root: string) {
  assert(lstatSync(root).isDirectory(), "Expected an unpacked handoff directory.");
  const entries = readdirSync(root, { recursive: true, withFileTypes: true });
  assert(entries.length <= maxFiles, "Handoff contains too many entries.");
  let total = 0;
  const files: FileDigest[] = [];
  for (const entry of entries) {
    const fullPath = join(entry.parentPath, entry.name);
    const path = relative(root, fullPath).replaceAll("\\", "/");
    assert(isSafePath(path) && !entry.isSymbolicLink(), "Invalid handoff path.");
    if (entry.isDirectory()) continue;
    assert(entry.isFile(), "Unrecognized handoff entry.");
    const { size } = lstatSync(fullPath);
    total += size;
    assert(total <= maxArtifactBytes, "Handoff exceeds the reviewed size limit.");
    const data = readFileSync(fullPath);
    files.push({ path, bytes: data.length, sha256: sha256(data) });
  }
  const casefolded = new Set(files.map(({ path }) => path.toLowerCase()));
  assert(casefolded.size === files.length, "Handoff contains duplicate file paths.");
  return files.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
}

function buildManifest(
  approval: TrustedApproval,
  verified: Awaited<ReturnType<typeof loadPackages>>,
  files: FileDigest[],
) {
  const { record } = approval;
  const identity = {
    schemaVersion: record.schemaVersion,
    mode: record.mode,
    sourceRepository: record.sourceRepository,
    targetRepository: record.targetRepository,
    frameworkVersion: record.frameworkVersion,
    releaseStatus: record.releaseStatus,
    intendedVersionContext: record.intendedVersionContext,
    packageSource: record.packageSource,
    documentation: record.documentation,
    packageArtifactReference: record.packageArtifactReference,
    release: verified.release?.metadata ?? null,
    ...(record.schemaVersion === 2 ? { publication: verified.publication } : {}),
  };
  return {
    ...identity,
    handoffId: sha256(canonicalJson(identity)),
    approval: { id: approval.id, digest: approval.digest, reference: record.approvalReference },
    files,
  };
}

function sums(files: FileDigest[]) {
  return files
    .filter(({ path }) => path !== checksumName)
    .map(({ path, sha256 }) => sha256 + "  " + path + "\n")
    .join("");
}

function requireSame(actual: unknown, expected: unknown, label: string) {
  assert(canonicalJson(actual) === canonicalJson(expected), `${label} differs from independently verified inputs.`);
}

function verifySummary(
  mode: string,
  sourceFiles: number,
  packages: number,
  release: VerifiedRelease | null,
  compatibility: ReturnType<typeof verifyPortableDocumentationScope> | null,
) {
  return {
    schemaVersion: 1,
    mode,
    sourceFiles,
    coordinatedPackages: packages,
    compatibility,
    publicationEvidence: release?.metadata.status ?? null,
  };
}

function verifyDirectory(root: string, approval: TrustedApproval, verified: Awaited<ReturnType<typeof loadPackages>>) {
  const { record } = approval;
  const digests = fileDigests(root);
  const filePaths = digests.map(({ path }) => path);
  const content = digests.filter(({ path }) => path !== manifestName && path !== checksumName);
  const expected = buildManifest(approval, verified, content);
  requireSame(readJson(join(root, manifestName)), expected, "The handoff manifest");
  assert(
    readFileSync(join(root, checksumName), "utf8") === sums(digests),
    "The artifact checksum list is incomplete or differs.",
  );
  const proof = readJson(join(root, "source-tree.json"));
  const changelogChanged =
    record.mode === "documentation" && record.documentation.changedPaths.includes("CHANGELOG.md");
  const rootManifestProof =
    record.mode === "documentation" && record.documentation.maintenance?.some(({ path }) => path === "package.json");
  const compatibility =
    record.mode === "documentation"
      ? verifyPortableDocumentationScope({
          packageSource: record.packageSource,
          previousDocumentation: record.documentation.previous,
          documentation: record.documentation.proposed,
          changedPaths: record.documentation.changedPaths,
          previousProof: readJson(join(root, previousProofName)),
          proof,
          ...(record.documentation.maintenance ? { maintenance: record.documentation.maintenance } : {}),
          ...(rootManifestProof ? { maintenanceProof: readJson(join(root, maintenanceProofName)) } : {}),
          ...(changelogChanged
            ? {
                previousChangelog: readFileSync(join(root, previousChangelogName)),
                changelog: readFileSync(join(root, "source", "CHANGELOG.md")),
              }
            : {}),
        })
      : null;
  const sourceFiles = verifyDocumentation(
    {
      proof,
      inventory: readJson(join(root, "source-inventory.json")),
      packageSource: record.packageSource,
      documentation: record.documentation.proposed,
      approvedPackages: verified.packages,
      frameworkVersion: record.frameworkVersion,
      releaseStatus: record.releaseStatus,
    },
    join(root, "source"),
  );
  const packagePaths = verified.release ? record.packageArtifactReference.packages.map(({ path }) => path) : [];
  const expectedPaths = new Set([
    manifestName,
    checksumName,
    ...documentFiles,
    ...packagePaths,
    ...sourceFiles.files.map(({ path }) => "source/" + path),
  ]);
  if (record.mode === "documentation") expectedPaths.add(previousProofName);
  if (changelogChanged) expectedPaths.add(previousChangelogName);
  if (rootManifestProof) expectedPaths.add(maintenanceProofName);
  if (verified.release) expectedPaths.add(evidenceName);
  assert(
    filePaths.length === expectedPaths.size && filePaths.every((path) => expectedPaths.has(path)),
    "Handoff contains missing or unexpected files.",
  );
  requireSame(readJson(join(root, "package-hashes.json")), verified.proofs, "Package verification");
  requireSame(
    readJson(join(root, "verification-summary.json")),
    verifySummary(record.mode, sourceFiles.files.length, verified.proofs.length, verified.release, compatibility),
    "The verification summary",
  );
  if (verified.release) {
    requireSame(
      readJson(join(root, evidenceName)),
      {
        metadata: verified.release.metadata,
        registryEvidence: verified.release.registryEvidence,
      },
      "Release verification",
    );
    for (const { path, sha256: approvedSha } of record.packageArtifactReference.packages) {
      assert(
        digests.find((entry) => entry.path === path)?.sha256 === approvedSha,
        `The published archive ${path} differs.`,
      );
    }
    verifyReleaseChangelog(
      readFileSync(join(root, "source", "CHANGELOG.md"), "utf8"),
      record.frameworkVersion,
      verified.release.metadata.status,
      verified.release.metadata.publishedAt,
    );
  }
  return { manifest: expected, manifestDigest: sha256(readFileSync(join(root, manifestName))) };
}

export async function verifyHandoff(artifact: string, options: VerificationOptions) {
  return verifyDirectory(resolve(artifact), options.approval, await loadPackages(options));
}

export async function prepareHandoff(options: PreparationOptions) {
  const { approval, repository } = options;
  const { record } = approval;
  const verified = await loadPackages(options);
  checkPackageSource(repository, record, verified.packages);
  if (record.mode === "documentation" && verified.publication) {
    verifyRetainedPredecessor(
      repository,
      record.packageSource,
      verified.publication.documentation,
      record.documentation.previous,
    );
  }
  const root = resolve(options.destination);
  if (existsSync(root)) {
    if (record.mode === "documentation") {
      verifyDocumentationScope(
        repository,
        record.packageSource,
        record.documentation.previous,
        record.documentation.proposed,
        record.documentation.changedPaths,
        record.documentation.maintenance,
      );
    }
    return { ...verifyDirectory(root, approval, verified), reused: true };
  }
  const staging = mkdtempSync(join(dirname(root), ".abgin-handoff-"));
  try {
    const doc = exportDocumentation(
      {
        repository,
        packageSource: record.packageSource,
        documentation: record.documentation.proposed,
        approvedPackages: verified.packages,
        frameworkVersion: record.frameworkVersion,
        releaseStatus: record.releaseStatus,
        ...(record.mode === "documentation"
          ? {
              mode: "documentation" as const,
              previousDocumentation: record.documentation.previous,
              changedPaths: record.documentation.changedPaths,
              ...(record.documentation.maintenance ? { maintenance: record.documentation.maintenance } : {}),
            }
          : { mode: "release" as const }),
      },
      join(staging, "source"),
    );
    const write = (name: string, value: unknown) => {
      writeFileSync(join(staging, name), jsonBytes(value), { flag: "wx" });
    };
    write("source-inventory.json", doc.inventory);
    write("source-tree.json", doc.proof);
    if (doc.previousProof) write(previousProofName, doc.previousProof);
    if (doc.maintenanceProof) write(maintenanceProofName, doc.maintenanceProof);
    if (doc.previousChangelog)
      writeFileSync(join(staging, previousChangelogName), doc.previousChangelog, { flag: "wx" });
    write("package-hashes.json", verified.proofs);
    write(
      "verification-summary.json",
      verifySummary(
        record.mode,
        doc.inventory.files.length,
        verified.proofs.length,
        verified.release,
        doc.compatibility,
      ),
    );
    if (verified.release) {
      write(evidenceName, { metadata: verified.release.metadata, registryEvidence: verified.release.registryEvidence });
      mkdirSync(join(staging, "package-candidates"));
      for (const { name, path } of record.packageArtifactReference.packages) {
        const bytes = verified.archives.get(name);
        assert(bytes, `Missing published archive ${name}.`);
        writeFileSync(join(staging, path), bytes, { flag: "wx" });
      }
    }
    write(manifestName, buildManifest(approval, verified, fileDigests(staging)));
    writeFileSync(join(staging, checksumName), sums(fileDigests(staging)), { flag: "wx" });
    const verifiedOutput = verifyDirectory(staging, approval, verified);
    try {
      renameSync(staging, root);
    } catch (error) {
      if (!existsSync(root)) throw error;
      return { ...verifyDirectory(root, approval, verified), reused: true };
    }
    return { ...verifiedOutput, reused: false };
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
}
