import { describe, expect, it, vi } from "vitest";
import { PACKAGE_NAMES } from "../../tools/website-handoff/contract.ts";
import { verifyPublishedRelease, verifyReleaseChangelog } from "../../tools/website-handoff/release.ts";
import { syntheticRelease } from "../fixtures/website-handoff-release.ts";

describe("synthetic release handoff", () => {
  it.each(["stable", "prerelease"] as const)("verifies all six %s packages in publication order", async (status) => {
    const fixture = syntheticRelease(status);
    const observed = vi.spyOn(fixture.reader, "readNpmPackument");
    const verified = await verifyPublishedRelease(fixture.request, fixture.approval, fixture.reader);
    expect(verified.metadata).toMatchObject({
      status,
      tag: "v" + fixture.request.frameworkVersion,
      distTag: status === "stable" ? "latest" : "next",
    });
    expect(observed.mock.calls.map(([name]) => name)).toEqual(PACKAGE_NAMES);
    expect([...verified.packageArchives.keys()]).toEqual(PACKAGE_NAMES);
    expect(verified.registryEvidence.map(({ sha256 }) => sha256)).toEqual(
      fixture.approval.packages.map(({ sha256 }) => sha256),
    );
    expect(() => {
      verifyReleaseChangelog(
        fixture.changelog,
        fixture.request.frameworkVersion,
        status,
        verified.metadata.publishedAt,
      );
    }).not.toThrow();
    expect(await verifyPublishedRelease(fixture.request, fixture.approval, fixture.reader)).toEqual(verified);
  });

  it("fails before any reads when the caller tries to approve its own request", async () => {
    const fixture = syntheticRelease();
    const read = vi.spyOn(fixture.reader, "readGitHubRelease");
    const untrusted = { ...fixture.approval, approved: true };
    await expect(verifyPublishedRelease(untrusted, undefined, fixture.reader)).rejects.toThrow("separate G5");
    await expect(
      verifyPublishedRelease(
        fixture.request,
        { ...fixture.approval, g5Reference: fixture.request.approvalReference },
        fixture.reader,
      ),
    ).rejects.toThrow("G5 evidence");
    expect(read).not.toHaveBeenCalled();
  });

  it("binds the request to the independently approved commit and tree identities", async () => {
    const fixture = syntheticRelease();
    await expect(
      verifyPublishedRelease(
        { ...fixture.request, documentationSourceTree: "0".repeat(40) },
        fixture.approval,
        fixture.reader,
      ),
    ).rejects.toThrow("documentationSourceTree differs");
  });

  it("rejects a release under another repository, a draft and inconsistent status", async () => {
    const fixture = syntheticRelease();
    const run = () => verifyPublishedRelease(fixture.request, fixture.approval, fixture.reader);
    const html = fixture.release.html_url;
    fixture.release.html_url = html.replace("abginlabs/", "other/");
    await expect(run()).rejects.toThrow("approved repository");
    fixture.release.html_url = html;
    fixture.release.draft = true;
    await expect(run()).rejects.toThrow("draft");
    fixture.release.draft = false;
    fixture.release.prerelease = true;
    await expect(run()).rejects.toThrow("release status");
  });

  it("rejects a legacy repository as a current publication source", async () => {
    const fixture = syntheticRelease();
    const read = vi.spyOn(fixture.reader, "readGitHubRelease");
    await expect(
      verifyPublishedRelease(
        fixture.request,
        { ...fixture.approval, sourceRepository: "mrezdev/abgin" },
        fixture.reader,
      ),
    ).rejects.toThrow("authorized repository");
    expect(read).not.toHaveBeenCalled();
  });

  it("rejects a missing release, a lightweight tag and a mismatched annotated tag", async () => {
    const fixture = syntheticRelease();
    const run = () => verifyPublishedRelease(fixture.request, fixture.approval, fixture.reader);
    const read = vi.spyOn(fixture.reader, "readGitHubRelease").mockResolvedValueOnce(undefined);
    await expect(run()).rejects.toThrow("published GitHub release");
    read.mockRestore();
    fixture.ref.object.type = "commit";
    await expect(run()).rejects.toThrow("approved annotated tag");
    fixture.ref.object.type = "tag";
    fixture.annotatedTag.object.sha = "f".repeat(40);
    await expect(run()).rejects.toThrow("package commit could not be verified");
  });

  it("rejects an unsigned annotated tag", async () => {
    const fixture = syntheticRelease();
    fixture.annotatedTag.verification = { ...fixture.annotatedTag.verification, verified: false, reason: "unsigned" };
    await expect(verifyPublishedRelease(fixture.request, fixture.approval, fixture.reader)).rejects.toThrow(
      "tag signature",
    );
  });

  it("rejects an incomplete coordinated set before crypto or publication checks", async () => {
    const fixture = syntheticRelease();
    const read = vi.spyOn(fixture.reader, "readGitHubRelease");
    await expect(
      verifyPublishedRelease(
        fixture.request,
        { ...fixture.approval, packages: fixture.approval.packages.slice(0, -1) },
        fixture.reader,
      ),
    ).rejects.toThrow("six coordinated package");
    expect(read).not.toHaveBeenCalled();
    fixture.packuments.delete("abgin");
    await expect(verifyPublishedRelease(fixture.request, fixture.approval, fixture.reader)).rejects.toThrow(
      "public npm package abgin",
    );
  });

  it("rejects a package version missing from npm and promotion inconsistent with status", async () => {
    const fixture = syntheticRelease("prerelease");
    const run = () => verifyPublishedRelease(fixture.request, fixture.approval, fixture.reader);
    const record = fixture.packuments.get("@abgin/core")!;
    const version = fixture.request.frameworkVersion;
    record["dist-tags"].latest = version;
    await expect(run()).rejects.toThrow("next promotion");
    record["dist-tags"].latest = "99.87.653";
    record.versions = {};
    await expect(run()).rejects.toThrow("published @abgin/core@");
  });

  it("rejects an npm digest mismatch or modified archive before checking provenance", async () => {
    const fixture = syntheticRelease();
    const run = () => verifyPublishedRelease(fixture.request, fixture.approval, fixture.reader);
    const verify = vi.spyOn(fixture.reader, "verifyNpmProvenance");
    const { dist } = fixture.packuments.get("@abgin/core")!.versions[fixture.request.frameworkVersion]!;
    const integrity = dist.integrity;
    dist.integrity = "sha512-ZmFrZQ==";
    await expect(run()).rejects.toThrow("Registry integrity differs");
    dist.integrity = integrity;
    fixture.downloads.set(dist.tarball, Buffer.from("modified synthetic archive"));
    await expect(run()).rejects.toThrow("Registry tarball bytes differ");
    expect(verify).not.toHaveBeenCalled();
  });

  it("never fetches a registry URL supplied by an inconsistent version record", async () => {
    const fixture = syntheticRelease();
    const download = vi.spyOn(fixture.reader, "readNpmTarball");
    const { dist } = fixture.packuments.get("@abgin/core")!.versions[fixture.request.frameworkVersion]!;
    dist.tarball = dist.tarball.replace("registry.npmjs.org", "example.invalid");
    await expect(verifyPublishedRelease(fixture.request, fixture.approval, fixture.reader)).rejects.toThrow(
      "approved package URL",
    );
    expect(download).not.toHaveBeenCalled();
  });

  it("rejects a missing, invalid or incorrectly bound provenance record", async () => {
    const fixture = syntheticRelease();
    const run = () => verifyPublishedRelease(fixture.request, fixture.approval, fixture.reader);
    const required = vi.spyOn(fixture.reader, "verifyNpmProvenance");
    required.mockRejectedValueOnce(new Error("npm signature verification failed"));
    await expect(run()).rejects.toThrow("signature verification failed");
    required.mockResolvedValueOnce(undefined);
    await expect(run()).rejects.toThrow("verified npm provenance");
    required.mockImplementationOnce((subject) =>
      Promise.resolve({
        ...subject,
        sourceCommit: "f".repeat(40),
        attestationSha256: "f".repeat(64),
      }),
    );
    await expect(run()).rejects.toThrow("Verified npm provenance differs");
    required.mockImplementationOnce((subject) => Promise.resolve({ ...subject, attestationSha256: "bad" }));
    await expect(run()).rejects.toThrow("Missing verified attestation identity");
  });

  it("rejects an interruption on the final package and safely verifies the same set on retry", async () => {
    const fixture = syntheticRelease();
    const archiveUrl = fixture.packuments.get("abgin")!.versions[fixture.request.frameworkVersion]!.dist.tarball;
    const bytes = fixture.downloads.get(archiveUrl)!;
    fixture.downloads.delete(archiveUrl);
    await expect(verifyPublishedRelease(fixture.request, fixture.approval, fixture.reader)).rejects.toThrow(
      "unavailable",
    );
    fixture.downloads.set(archiveUrl, bytes);
    expect((await verifyPublishedRelease(fixture.request, fixture.approval, fixture.reader)).packageArchives.size).toBe(
      6,
    );
  });

  it("checks a matching authored section and rejects candidate, dates, duplicates and fenced headings", () => {
    const fixture = syntheticRelease();
    const run = (markdown: string) => {
      verifyReleaseChangelog(markdown, fixture.request.frameworkVersion, "stable", fixture.release.published_at);
    };
    expect(() => {
      run(fixture.changelog);
    }).not.toThrow();
    expect(() => {
      run(fixture.changelog.replace(" - 2024-01-08", " candidate"));
    }).toThrow("conflicts");
    expect(() => {
      run(fixture.changelog.replace(" - 2024-01-08", " - 2024-01-09"));
    }).toThrow("conflicts");
    expect(() => {
      run(fixture.changelog.repeat(2));
    }).toThrow("one verified");
    expect(() => {
      run("~~~md\n" + fixture.changelog + "\n~~~");
    }).toThrow("one verified");
    expect(() => {
      run("<!--\n" + fixture.changelog + "\n-->");
    }).toThrow("one verified");
  });
});
