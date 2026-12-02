import { createHash } from "node:crypto";
import { mkdtempSync, rmdirSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { afterEach, describe, expect, it } from "vitest";
import {
  approveBytes,
  packagePath,
  parseApproval,
  retainedPublicationDigest,
} from "../../tools/website-handoff/approval.ts";
import type { CandidateDocumentationApproval } from "../../tools/website-handoff/approval.ts";
import {
  CORE_REPOSITORY,
  CORE_REPOSITORY_ID,
  PACKAGE_NAMES,
  WEBSITE_REPOSITORY,
  WEBSITE_REPOSITORY_ID,
  jsonBytes,
  sha256,
} from "../../tools/website-handoff/contract.ts";
import type { PackageName } from "../../tools/website-handoff/contract.ts";
import { readCandidateArchives, verifyPackageSet } from "../../tools/website-handoff/packages.ts";
import { gitObjectId } from "../../tools/website-handoff/source-proof.ts";
import { fixtureZip } from "../fixtures/website-handoff-retained.ts";

type TarEntry = [string, Buffer | string, string?];

function pack(entries: TarEntry[]) {
  const chunks = entries.flatMap(([path, value, type = "0"]) => {
    const data = Buffer.from(value);
    const header = Buffer.alloc(512);
    header.write(path, 0, 100, "utf8");
    header.write("0000644", 100, "ascii");
    header.write(data.length.toString(8).padStart(11, "0"), 124, "ascii");
    header.fill(32, 148, 156);
    header.write(type, 156, "ascii");
    header.write("ustar", 257, "ascii");
    header.write(
      header
        .reduce((sum, byte) => sum + byte, 0)
        .toString(8)
        .padStart(6, "0"),
      148,
      "ascii",
    );
    return [header, data, Buffer.alloc((512 - (data.length % 512)) % 512)];
  });
  return gzipSync(Buffer.concat([...chunks, Buffer.alloc(1024)]));
}

function packageBytes(name: string, patch: Record<string, unknown> = {}, extra: TarEntry[] = []) {
  return pack([
    [
      "package/package.json",
      jsonBytes({
        name,
        version: "0.1.0",
        private: true,
        files: ["dist", "README.md", "LICENSE"],
        exports: { ".": "./dist/index.js" },
        ...patch,
      }),
    ],
    ["package/README.md", "Fixture"],
    ["package/LICENSE", "Fixture"],
    ["package/dist/index.js", "export {};"],
    ...extra,
  ]);
}

function fixture(override?: Buffer) {
  const version = "0.1.0";
  const archives = new Map(
    PACKAGE_NAMES.map((name) => [name, name === "@abgin/core" && override ? override : packageBytes(name)]),
  );
  const packages = PACKAGE_NAMES.map((name) => {
    const buffer = archives.get(name)!;
    const hash512 = createHash("sha512").update(buffer).digest();
    return {
      name,
      path: packagePath(name, version),
      bytes: buffer.length,
      sha256: sha256(buffer),
      sha512: hash512.toString("hex"),
      integrity: "sha512-" + hash512.toString("base64"),
    };
  });
  const identity = { revision: "a".repeat(40), tree: "b".repeat(40) };
  const approval: CandidateDocumentationApproval = {
    schemaVersion: 1,
    mode: "documentation",
    sourceRepository: CORE_REPOSITORY,
    targetRepository: WEBSITE_REPOSITORY,
    approvalReference: "synthetic/independent-record",
    frameworkVersion: version,
    releaseStatus: "candidate",
    intendedVersionContext: "candidate",
    packageSource: identity,
    documentation: { previous: identity, proposed: identity, changedPaths: [] },
    packageArtifactReference: { kind: "candidate-zip", sha256: "c".repeat(64), packages },
  };
  return { approval, archives };
}

const scratch: { folder: string; path: string }[] = [];

afterEach(() => {
  for (const { folder, path } of scratch.splice(0)) {
    unlinkSync(path);
    rmdirSync(folder);
  }
});

function candidate({
  omitBaseline = false,
  patch = {},
  forgeProof = false,
  mixArchives = false,
}: {
  omitBaseline?: boolean;
  patch?: Record<string, unknown>;
  forgeProof?: boolean;
  mixArchives?: boolean;
} = {}) {
  const { approval, archives } = fixture();
  const tree = gitObjectId("tree", Buffer.alloc(0));
  const commit = Buffer.from(
    `tree ${tree}\nauthor Test <test@example.invalid> 0 +0000\ncommitter Test <test@example.invalid> 0 +0000\n\nFixture\n`,
  );
  const revision = gitObjectId("commit", commit);
  approval.packageSource = { revision, tree };
  approval.documentation = { previous: approval.packageSource, proposed: approval.packageSource, changedPaths: [] };
  const baseline = {
    schemaVersion: 1,
    candidateId: "abgin-0.1.0-abginlabs-" + revision,
    purpose: "official",
    frameworkVersion: approval.frameworkVersion,
    sourceRepository: CORE_REPOSITORY,
    sourceRepositoryId: CORE_REPOSITORY_ID,
    targetRepository: WEBSITE_REPOSITORY,
    targetRepositoryId: WEBSITE_REPOSITORY_ID,
    packageSource: approval.packageSource,
    documentationSource: approval.packageSource,
    packages: approval.packageArtifactReference.packages,
    ...patch,
  };
  const proof = {
    version: 2,
    commits: { [revision]: (forgeProof ? Buffer.from("incorrect Git object") : commit).toString("base64") },
    trees: { [tree]: "" },
  };
  const bytes = fixtureZip([
    ...(omitBaseline ? [] : [{ path: "candidate-baseline.json", bytes: jsonBytes(baseline) }]),
    { path: "source-tree.json", bytes: jsonBytes(proof) },
    ...approval.packageArtifactReference.packages.map(({ name, path }) => ({
      path,
      bytes:
        mixArchives && name === "@abgin/core"
          ? packageBytes(name, { repository: { url: "https://github.com/mrezdev/abgin" } })
          : archives.get(name)!,
    })),
  ]);
  approval.packageArtifactReference.sha256 = sha256(bytes);
  const folder = mkdtempSync(join(tmpdir(), "abgin-test-candidate-"));
  const path = join(folder, "candidate.zip");
  writeFileSync(path, bytes);
  scratch.push({ folder, path });
  return { path, approval, archives };
}

describe("Website handoff approval records", () => {
  it("uses the external digest and rejects a self-declared approval", () => {
    const { approval } = fixture();
    const bytes = jsonBytes(approval);
    expect(approveBytes("fixture", bytes, sha256(bytes)).record).toEqual(approval);
    expect(() => approveBytes("fixture", bytes, undefined)).toThrow(/independently configured approval digest/);
    const newcomer = jsonBytes({ ...approval, approved: true, trustedDigest: sha256(bytes) });
    expect(() => approveBytes("fixture", newcomer, sha256(bytes))).toThrow(/does not match the trusted digest/);
    expect(() => parseApproval({ ...approval, approved: true })).toThrow(/Unexpected or missing fields/);
  });

  it.each([
    [{ schemaVersion: 3 }, /Unsupported review record schema/],
    [{ mode: "automatic" }, /Unsupported handoff mode/],
    [{ targetRepository: "mrezdev/anything" }, /unauthorized repository/],
    [{ sourceRepository: "mrezdev/abgin", targetRepository: "mrezdev/abgin-website" }, /unauthorized repository/],
    [{ packageSource: { revision: "main", tree: "b".repeat(40) } }, /Invalid package source revision/],
    [{ releaseStatus: "stable" }, /Inconsistent private candidate context/],
  ])("rejects mismatched review identities %#", (patch, pattern) => {
    expect(() => parseApproval({ ...fixture().approval, ...patch })).toThrow(pattern);
  });

  it("binds a published documentation approval to two separate trusted records", () => {
    const { approval } = fixture();
    const originalPublication = { sha256: "d".repeat(64) };
    const published = {
      ...approval,
      schemaVersion: 2,
      releaseStatus: "stable",
      intendedVersionContext: "stable-0-1-0",
      documentation: { ...approval.documentation, maintenance: [] },
      packageArtifactReference: { ...approval.packageArtifactReference, kind: "npm-exact", sha256: null },
      originalPublication,
    };
    const bytes = jsonBytes(published);
    const { record } = approveBytes("synthetic-stable-update", bytes, sha256(bytes));
    if (record.mode !== "documentation" || record.releaseStatus !== "stable") {
      throw new Error("Expected approved stable documentation.");
    }
    expect(retainedPublicationDigest(record, originalPublication.sha256)).toBe(originalPublication.sha256);
    expect(() => retainedPublicationDigest(record, undefined)).toThrow(/independently configured publication digest/);
    expect(() => retainedPublicationDigest(record, "e".repeat(64))).toThrow(/does not match the trusted digest/);
    expect(() => parseApproval({ ...published, intendedVersionContext: "candidate" })).toThrow(
      /Inconsistent existing published documentation context/,
    );
    expect(() =>
      parseApproval({ ...published, documentation: { ...published.documentation, previous: null } }),
    ).toThrow(/Invalid previous documentation/);
    const modified = jsonBytes({ ...published, intendedVersionContext: "other-context" });
    expect(() => approveBytes("synthetic-stable-update", modified, sha256(bytes))).toThrow(
      /does not match the trusted digest/,
    );
  });

  it("requires the version 2 documentation scope and keeps publication proof out of candidate approvals", () => {
    const { approval } = fixture();
    expect(() => parseApproval({ ...approval, schemaVersion: 2 })).toThrow(/fields in documentation scope/);
    expect(() =>
      parseApproval({
        ...approval,
        schemaVersion: 2,
        documentation: { ...approval.documentation, maintenance: [] },
        originalPublication: { sha256: "e".repeat(64) },
      }),
    ).toThrow(/fields in review record/);
  });

  it("rejects an invalid package SHA-256, SHA-512, path and SRI", () => {
    for (const [field, value] of [
      ["sha256", "0"],
      ["sha512", "0"],
      ["integrity", "false"],
      ["path", "../file.tgz"],
    ] as const) {
      const { approval } = fixture();
      const [first, ...others] = approval.packageArtifactReference.packages;
      const record = {
        ...approval,
        packageArtifactReference: {
          ...approval.packageArtifactReference,
          packages: [{ ...first, [field]: value }, ...others],
        },
      };
      expect(() => parseApproval(record)).toThrow(/Invalid/);
    }
  });
});

describe("verified candidate baselines", () => {
  it("binds the correct official identity and Git objects to the approved package set", () => {
    const { path, approval, archives } = candidate();
    expect(readCandidateArchives(path, approval)).toEqual(archives);
  });

  it("allows explicit local rehearsal while the normal entry rejects it", () => {
    const { path, approval, archives } = candidate({ patch: { purpose: "rehearsal" } });
    expect(() => readCandidateArchives(path, approval)).toThrow(/required purpose/);
    expect(readCandidateArchives(path, approval, "rehearsal")).toEqual(archives);
  });

  it.each([
    { sourceRepository: "other/abgin" },
    { sourceRepositoryId: 1 },
    { targetRepository: "abginlabs/artifacts" },
    { targetRepositoryId: 1 },
    { candidateId: "different-0.1.0-candidate" },
    { packageSource: { revision: "a".repeat(40), tree: "b".repeat(40) } },
    { documentationSource: { revision: "a".repeat(40), tree: "b".repeat(40) } },
  ])("rejects a contradictory baseline %# even under the expected ZIP digest", (patch) => {
    const { path, approval } = candidate({ patch });
    expect(() => readCandidateArchives(path, approval)).toThrow(/candidate baseline does not match/);
  });

  it("rejects an unsealed input and a forged portable Git object", () => {
    const unsealed = candidate({ omitBaseline: true });
    expect(() => readCandidateArchives(unsealed.path, unsealed.approval)).toThrow(/missing its unique baseline/);
    const forged = candidate({ forgeProof: true });
    expect(() => readCandidateArchives(forged.path, forged.approval)).toThrow(/Portable Git commit bytes differ/);
  });

  it("rejects archive mixing under the same retained SemVer", () => {
    const { path, approval } = candidate({ mixArchives: true });
    const mixed = readCandidateArchives(path, approval);
    expect(() => verifyPackageSet(mixed, approval)).toThrow(/archive size or SHA-256 differs/);
  });
});

describe("Website handoff package verification", () => {
  it("verifies the six archives and distribution bytes in publication order", () => {
    const { archives, approval } = fixture();
    const { proofs } = verifyPackageSet(archives, approval);
    expect(proofs.map(({ name }) => name)).toEqual(PACKAGE_NAMES);
    expect(proofs[0]?.distribution).toEqual([{ path: "dist/index.js", bytes: 10, sha256: sha256("export {};") }]);
  });

  it("rejects a missing archive and a changed byte with the original approval", () => {
    const { approval, archives } = fixture();
    const partial = new Map(archives);
    partial.delete("@abgin/ui");
    expect(() => verifyPackageSet(partial, approval)).toThrow(/Incomplete coordinated/);
    const tampered = Buffer.from(archives.get("@abgin/core")!);
    tampered[tampered.length - 1] = 4;
    const corrupt = new Map<PackageName, Buffer>(archives);
    corrupt.set("@abgin/core", tampered);
    expect(() => verifyPackageSet(corrupt, approval)).toThrow(/archive size or SHA-256 differs/);
  });

  it.each([
    [packageBytes("not-core"), /Wrong packed name or version/],
    [packageBytes("@abgin/core", { version: "0.5.0" }), /Wrong packed name or version/],
    [packageBytes("@abgin/core", { private: false }), /publication protection state/],
    [packageBytes("@abgin/core", {}, [["package/unexpected.js", ""]]), /Unexpected archive entry/],
    [packageBytes("@abgin/core", {}, [["package/../outside", ""]]), /Unsupported or duplicate tar entry/],
    [packageBytes("@abgin/core", {}, [["/absolute", ""]]), /Unsupported or duplicate tar entry/],
    [packageBytes("@abgin/core", {}, [["package/dist/index.js", ""]]), /Unsupported or duplicate tar entry/],
    [packageBytes("@abgin/core", {}, [["package/dist/linked.js", "", "2"]]), /Unsupported or duplicate tar entry/],
  ])("rejects malformed or contradictory package data %#", (bytes, pattern) => {
    const { archives, approval } = fixture(bytes);
    expect(() => verifyPackageSet(archives, approval)).toThrow(pattern);
  });
});
