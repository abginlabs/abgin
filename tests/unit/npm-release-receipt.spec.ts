import { describe, expect, it } from "vitest";
import {
  canonicalNpmTarball,
  createWebsitePublicationPayload,
  stableReleaseIdentity,
} from "../../tools/npm-release-receipt.ts";
import { releasePackages } from "../../tools/release-packages.ts";
import { jsonBytes, sha256 } from "../../tools/website-handoff/contract.ts";

const version = "0.1.3";
const tag = `v${version}`;
const commit = "1".repeat(40);
const repo = { id: 1480513076, full_name: "abginlabs/abgin", private: false };
const env = {
  GITHUB_ACTIONS: "true",
  GITHUB_EVENT_NAME: "release",
  GITHUB_REPOSITORY: repo.full_name,
  GITHUB_REPOSITORY_ID: String(repo.id),
  GITHUB_REF: `refs/tags/${tag}`,
  GITHUB_WORKFLOW_REF: `${repo.full_name}/.github/workflows/npm-release.yml@refs/tags/${tag}`,
  GITHUB_SHA: commit,
  GITHUB_WORKFLOW_SHA: commit,
  GITHUB_RUN_ID: "1024",
  GITHUB_RUN_ATTEMPT: "2",
};
const event = {
  action: "published",
  repository: repo,
  release: { id: 200, tag_name: tag, draft: false, prerelease: false, published_at: "2026-12-03T19:30:53Z" },
};

function fixture() {
  const identity = stableReleaseIdentity(env, event);
  const receipt = {
    ...identity,
    tree: "2".repeat(40),
    packages: releasePackages.map(({ name }) => ({
      name,
      version,
      latest: version,
      integrity: `sha512-${Buffer.alloc(64, 1).toString("base64")}`,
      tarball: canonicalNpmTarball(name, version),
    })),
  };
  return { identity, receipt };
}

describe("stable npm release receipt", () => {
  it("preserves the exact receipt bytes and binds them to the official publishing attempt", () => {
    const { identity, receipt } = fixture();
    const bytes = jsonBytes(receipt);
    expect(createWebsitePublicationPayload(bytes, identity)).toEqual({
      schemaVersion: 1,
      runId: 1024,
      runAttempt: 2,
      sha256: sha256(bytes),
      receiptJson: bytes.toString("utf8"),
    });
    expect(identity.run).toEqual({ id: 1024, attempt: 2, workflowId: 439709868, conclusion: "success" });
    expect(receipt.packages).toHaveLength(releasePackages.length);
  });

  it("rejects prereleases, unrelated repositories and workflow revisions before notification", () => {
    expect(() => stableReleaseIdentity(env, { ...event, release: { ...event.release, prerelease: true } })).toThrow();
    expect(() => stableReleaseIdentity({ ...env, GITHUB_REPOSITORY_ID: "1" }, event)).toThrow();
    expect(() => stableReleaseIdentity({ ...env, GITHUB_WORKFLOW_SHA: "3".repeat(40) }, event)).toThrow();
  });

  it("preserves a previous publishing attempt on notification-only retry and rejects other runs", () => {
    const { identity, receipt } = fixture();
    const bytes = jsonBytes(receipt);
    expect(
      createWebsitePublicationPayload(bytes, { ...identity, run: { ...identity.run, attempt: 3 } }).runAttempt,
    ).toBe(2);
    expect(() => createWebsitePublicationPayload(bytes, { ...identity, run: { ...identity.run, attempt: 1 } })).toThrow(
      "differs from this release run",
    );
    expect(() => createWebsitePublicationPayload(bytes, { ...identity, run: { ...identity.run, id: 1025 } })).toThrow(
      "differs from this release run",
    );
  });

  it("rejects receipt bytes that cannot be relayed verbatim", () => {
    const { identity, receipt } = fixture();
    const bytes = jsonBytes(receipt);
    expect(() =>
      createWebsitePublicationPayload(Buffer.from(bytes.toString().replaceAll("\n", "\r\n")), identity),
    ).toThrow("LF endings");
    expect(() => createWebsitePublicationPayload(Buffer.alloc(16_385), identity)).toThrow("size limit");
  });

  it("rejects partial, diverted or unpromoted package evidence", () => {
    const { identity, receipt } = fixture();
    const [first, ...others] = receipt.packages;
    expect(() => createWebsitePublicationPayload(jsonBytes({ ...receipt, packages: others }), identity)).toThrow(
      "Incomplete publication receipt",
    );
    for (const replacement of [
      { latest: "0.1.2" },
      { tarball: "https://example.com/package.tgz" },
      { integrity: "wrong" },
    ]) {
      expect(() =>
        createWebsitePublicationPayload(
          jsonBytes({ ...receipt, packages: [{ ...first, ...replacement }, ...others] }),
          identity,
        ),
      ).toThrow();
    }
  });
});
