import { mkdtempSync, rmdirSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { packagePath, parseApproval } from "../../tools/website-handoff/approval.ts";
import type { PublishedDocumentationApproval } from "../../tools/website-handoff/approval.ts";
import {
  canonicalJson,
  CORE_REPOSITORY,
  jsonBytes,
  sha256,
  WEBSITE_REPOSITORY,
} from "../../tools/website-handoff/contract.ts";
import { verifyPublishedRelease } from "../../tools/website-handoff/release.ts";
import { readRetainedPublication } from "../../tools/website-handoff/retained-publication.ts";
import { syntheticRelease } from "../fixtures/website-handoff-release.ts";
import { fixtureRetainedEntries, fixtureZip } from "../fixtures/website-handoff-retained.ts";

const scratch: { dir: string; path: string }[] = [];

afterEach(() => {
  for (const { dir, path } of scratch.splice(0)) {
    unlinkSync(path);
    rmdirSync(dir);
  }
});

function openZip(entries: Parameters<typeof fixtureZip>[0]) {
  const dir = mkdtempSync(join(tmpdir(), "abgin-test-retained-"));
  const path = join(dir, "retained.zip");
  const bytes = fixtureZip(entries);
  writeFileSync(path, bytes);
  scratch.push({ dir, path });
  return { path, sha256: sha256(bytes) };
}

async function fixture(status: "stable" | "prerelease" = "stable", legacy = false) {
  const input = syntheticRelease(status);
  const original = await verifyPublishedRelease(input.request, input.approval, input.reader);
  const sourceRepository = legacy ? "mrezdev/abgin" : CORE_REPOSITORY;
  const targetRepository = legacy ? "mrezdev/abgin-website" : WEBSITE_REPOSITORY;
  const release = {
    ...original.metadata,
    url: `https://github.com/${sourceRepository}/releases/tag/${original.metadata.tag}`,
  };
  const frameworkVersion = input.request.frameworkVersion;
  const packageSource = { revision: input.request.packageRevision, tree: input.request.packageSourceTree };
  const documentation = { revision: input.request.documentationRevision, tree: input.request.documentationSourceTree };
  const packageArtifactReference = {
    kind: "npm-exact",
    sha256: null,
    packages: original.registryEvidence.map((item) => ({
      name: item.name,
      path: packagePath(item.name, frameworkVersion),
      bytes: item.archiveBytes,
      sha256: item.sha256,
      sha512: item.sha512,
      integrity: item.integrity,
    })),
  } as const;
  const identity = {
    schemaVersion: 1,
    mode: "release",
    sourceRepository,
    targetRepository,
    frameworkVersion,
    releaseStatus: status,
    intendedVersionContext: frameworkVersion,
    packageSource,
    documentation: { previous: null, proposed: documentation, changedPaths: ["CHANGELOG.md"] },
    packageArtifactReference,
    release,
  };
  const releaseEvidence = jsonBytes({
    metadata: release,
    registryEvidence: original.registryEvidence.map((item) => ({
      ...item,
      sourceRepository,
      path: packagePath(item.name, frameworkVersion),
      bytes: item.archiveBytes,
    })),
  });
  const archiveEntries = new Map(
    packageArtifactReference.packages.map(({ name, path }) => [path, original.packageArchives.get(name)!]),
  );
  const files = [["release-evidence.json", releaseEvidence] as const, ...archiveEntries].map(([path, bytes]) => ({
    path,
    bytes: bytes.length,
    sha256: sha256(bytes),
  }));
  const manifest = {
    ...identity,
    handoffId: sha256(canonicalJson(identity)),
    approval: { id: "original-synthetic-release", digest: "f".repeat(64), reference: input.approval.approvalReference },
    files,
  };
  const context = status === "stable" ? "stable-synthetic-99" : "prerelease-synthetic-99";
  const docApproval = {
    schemaVersion: 2,
    mode: "documentation",
    sourceRepository: CORE_REPOSITORY,
    targetRepository: WEBSITE_REPOSITORY,
    approvalReference: "synthetic-documentation-review",
    frameworkVersion,
    releaseStatus: status,
    intendedVersionContext: context,
    packageSource,
    documentation: {
      previous: documentation,
      proposed: { revision: "a".repeat(40), tree: "b".repeat(40) },
      changedPaths: ["docs/INSTALLATION.md"],
      maintenance: [],
    },
    packageArtifactReference,
  };
  const bundle = (options?: { binding?: string; evidence?: Buffer; originalManifest?: Buffer }) =>
    fixtureRetainedEntries(
      options?.binding ?? context,
      options?.originalManifest ?? jsonBytes(manifest),
      options?.evidence ?? releaseEvidence,
      archiveEntries,
    );
  function authorize(digest: string, changes: Record<string, unknown> = {}) {
    const approval = parseApproval({ ...docApproval, originalPublication: { sha256: digest }, ...changes });
    if (approval.mode !== "documentation" || approval.releaseStatus === "candidate")
      throw new Error("Missing published documentation approval.");
    return approval satisfies PublishedDocumentationApproval;
  }
  return { input, original, manifest, archiveEntries, bundle, authorize, packageArtifactReference };
}

describe("retained release documentation", () => {
  it.each(["stable", "prerelease"] as const)(
    "reuses the exact %s publication after its registry tag advances",
    async (status) => {
      const { input, original, manifest, bundle, authorize } = await fixture(status);
      const retained = openZip(bundle());
      const approval = authorize(retained.sha256);
      const channel = status === "stable" ? "latest" : "next";
      for (const packument of input.packuments.values()) packument["dist-tags"][channel] = "99.87.655";
      await expect(verifyPublishedRelease(input.request, input.approval, input.reader)).rejects.toThrow(/promotion/);
      const loaded = readRetainedPublication(retained.path, approval, retained.sha256);
      expect(loaded.archives).toEqual(original.packageArchives);
      expect(loaded.publication).toEqual({
        handoffId: manifest.handoffId,
        contextId: approval.intendedVersionContext,
        manifestDigest: sha256(jsonBytes(manifest)),
        documentation: manifest.documentation.proposed,
        release: original.metadata,
      });
    },
  );

  it("reads legacy release evidence only under a separate approved archive digest", async () => {
    const { manifest, bundle, authorize } = await fixture("stable", true);
    const retained = openZip(bundle());
    const approval = authorize(retained.sha256);
    const verified = readRetainedPublication(retained.path, approval, retained.sha256);
    expect(verified.publication.release.url).toBe(manifest.release.url);
    expect(approval.sourceRepository).toBe(CORE_REPOSITORY);
    expect(() => authorize(retained.sha256, { sourceRepository: manifest.sourceRepository })).toThrow(
      /unauthorized repository/,
    );
  });

  it("requires a detached publication trust root and checks the actual ZIP bytes", async () => {
    const { bundle, authorize } = await fixture();
    const retained = openZip(bundle());
    const approved = authorize(retained.sha256);
    expect(() => readRetainedPublication(retained.path, approved, undefined)).toThrow(/independently configured/i);
    expect(() => readRetainedPublication(retained.path, approved, "0".repeat(64))).toThrow(/trusted digest/i);
    const unrelated = openZip(bundle({ binding: "different-context" }));
    expect(() => readRetainedPublication(unrelated.path, approved, retained.sha256)).toThrow(/ZIP SHA-256 differs/i);
  });

  it("rejects a different existing context and an unapproved framework version", async () => {
    const { bundle, authorize, packageArtifactReference } = await fixture();
    const retained = openZip(bundle());
    const wrongContext = authorize(retained.sha256, { intendedVersionContext: "unregistered-website-context" });
    expect(() => readRetainedPublication(retained.path, wrongContext, retained.sha256)).toThrow(
      /intended Website context/i,
    );
    const wrongVersion = authorize(retained.sha256, {
      frameworkVersion: "99.87.655",
      packageArtifactReference: {
        ...packageArtifactReference,
        packages: packageArtifactReference.packages.map((pkg) => ({
          ...pkg,
          path: packagePath(pkg.name, "99.87.655"),
        })),
      },
    });
    expect(() => readRetainedPublication(retained.path, wrongVersion, retained.sha256)).toThrow(/exact six archives/i);
  });

  it("rejects missing, modified, duplicated and linked entries", async () => {
    const { bundle, authorize } = await fixture();
    const entries = bundle();
    const evidence = entries.find(({ path }) => path === "release-evidence.json")!;
    const archive = entries.find(({ path }) => path.includes("abgin-core-"))!;
    const cases = [
      [entries.filter(({ path }) => evidence.path !== path), /exact six archives/i],
      [entries.filter(({ path }) => archive.path !== path), /exact six archives/i],
      [[...entries, archive], /exact six archives/i],
      [
        entries.map((entry) => (entry === archive ? { ...entry, bytes: Buffer.from("modified") } : entry)),
        /differs from the original release manifest/i,
      ],
      [entries.map((entry) => (entry === evidence ? { ...entry, mode: 0o120777 } : entry)), /nonregular entry/i],
    ] as const;
    for (const [contents, reason] of cases) {
      const retained = openZip(contents);
      expect(() => readRetainedPublication(retained.path, authorize(retained.sha256), retained.sha256)).toThrow(reason);
    }
  });

  it("rejects fabricated evidence even when its outer ZIP and inner file digest agree", async () => {
    const { manifest, bundle, authorize } = await fixture();
    const forged = jsonBytes({ metadata: manifest.release, registryEvidence: [], approved: true });
    const consistentFiles = manifest.files.map((file) =>
      file.path === "release-evidence.json" ? { path: file.path, bytes: forged.length, sha256: sha256(forged) } : file,
    );
    const retained = openZip(
      bundle({ evidence: forged, originalManifest: jsonBytes({ ...manifest, files: consistentFiles }) }),
    );
    expect(() => readRetainedPublication(retained.path, authorize(retained.sha256), retained.sha256)).toThrow(
      /retained release verification evidence/i,
    );
  });
});
