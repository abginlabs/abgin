import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";
import { CORE_REPOSITORY, PACKAGE_NAMES } from "../../tools/website-handoff/contract.ts";
import type { ApprovedRelease, ReleaseEvidenceReader, ReleaseRequest } from "../../tools/website-handoff/release.ts";

type PackageName = (typeof PACKAGE_NAMES)[number];
const gitHub = "https://github.com/" + CORE_REPOSITORY;
const gitHubApi = "https://api.github.com/repos/" + CORE_REPOSITORY;
const npm = "https://registry.npmjs.org";
const publishedAt = "2024-01-08T12:34:56Z";
type SyntheticSource = Pick<
  ReleaseRequest,
  "packageRevision" | "packageSourceTree" | "documentationRevision" | "documentationSourceTree"
>;

function packageTarball(name: PackageName, version: string) {
  const content = Buffer.from(JSON.stringify({ name, version, private: false }));
  const header = Buffer.alloc(512);
  header.write("package/package.json", 0);
  header.write("0000644", 100);
  header.write("0000000", 108);
  header.write("0000000", 116);
  header.write(content.length.toString(8).padStart(11, "0"), 124);
  header.write("00000000000", 136);
  header.fill(0x20, 148, 156);
  header.write("0", 156);
  header.write("ustar\0" + "00", 257);
  const checksum = header
    .reduce((sum, byte) => sum + byte, 0)
    .toString(8)
    .padStart(6, "0");
  header.write(checksum + "\0 ", 148);
  const body = Buffer.alloc(Math.ceil(content.length / 512) * 512);
  content.copy(body);
  return gzipSync(Buffer.concat([header, body, Buffer.alloc(1024)]));
}

/** Controlled GitHub, npm registry and verified provenance responses. No network operations. */
export function syntheticRelease(
  status: ReleaseRequest["status"] = "stable",
  inputs: { source?: SyntheticSource; archives?: ReadonlyMap<PackageName, Buffer> } = {},
) {
  const frameworkVersion = status === "stable" ? "99.87.654" : "99.87.654-synthetic.1";
  const tag = "v" + frameworkVersion;
  const releaseId = 271828;
  const tagObject = "a".repeat(40);
  const packageRevision = inputs.source?.packageRevision ?? "b".repeat(40);
  const request: ReleaseRequest = {
    frameworkVersion,
    status,
    packageRevision,
    packageSourceTree: inputs.source?.packageSourceTree ?? "c".repeat(40),
    documentationRevision: inputs.source?.documentationRevision ?? "d".repeat(40),
    documentationSourceTree: inputs.source?.documentationSourceTree ?? "e".repeat(40),
    approvalReference: "synthetic-maintainer-record",
  };
  const archives =
    inputs.archives ?? new Map(PACKAGE_NAMES.map((name) => [name, packageTarball(name, frameworkVersion)]));
  const packages = PACKAGE_NAMES.map((name) => {
    const bytes = archives.get(name);
    if (!bytes) throw new Error("Missing synthetic tarball.");
    return {
      name,
      sha256: createHash("sha256").update(bytes).digest("hex"),
      sha512: createHash("sha512").update(bytes).digest("hex"),
      integrity: "sha512-" + createHash("sha512").update(bytes).digest("base64"),
    };
  });
  const approval: ApprovedRelease = {
    ...request,
    sourceRepository: CORE_REPOSITORY,
    g5Reference: "synthetic-g5-record",
    tagObject,
    publicationWorkflow: ".github/workflows/synthetic-release.yml",
    packages,
  };
  const release = {
    id: releaseId,
    url: `${gitHubApi}/releases/${releaseId}`,
    html_url: gitHub + "/releases/tag/" + tag,
    tag_name: tag,
    // The target_commitish on an API response can be a branch. The tag object binds the release.
    target_commitish: "synthetic-branch",
    draft: false,
    prerelease: status === "prerelease",
    published_at: publishedAt,
  };
  const ref = {
    ref: "refs/tags/" + tag,
    url: gitHubApi + "/git/refs/tags/" + tag,
    object: { type: "tag", sha: tagObject, url: gitHubApi + "/git/tags/" + tagObject },
  };
  const annotatedTag = {
    sha: tagObject,
    tag,
    url: ref.object.url,
    object: { type: "commit", sha: packageRevision, url: gitHubApi + "/git/commits/" + packageRevision },
    verification: {
      verified: true,
      reason: "valid",
      signature: "synthetic signature response",
      payload: `object ${packageRevision}\ntype commit\ntag ${tag}\n`,
    },
  };
  const downloads = new Map<string, Buffer>();
  const packuments = new Map(
    packages.map(({ name, integrity }) => {
      const tarball = `${npm}/${name}/-/${name.split("/").at(-1) ?? ""}-${frameworkVersion}.tgz`;
      const bytes = archives.get(name);
      if (!bytes) throw new Error("Missing synthetic download.");
      downloads.set(tarball, bytes);
      return [
        name,
        {
          name,
          "dist-tags": { latest: status === "stable" ? frameworkVersion : "99.87.653", next: frameworkVersion },
          versions: {
            [frameworkVersion]: { name, version: frameworkVersion, private: false, dist: { integrity, tarball } },
          },
        },
      ];
    }),
  );
  const reader: ReleaseEvidenceReader = {
    readGitHubRelease: (requested) => Promise.resolve(requested === tag ? release : undefined),
    readGitHubTagRef: (requested) => Promise.resolve(requested === tag ? ref : undefined),
    readGitHubAnnotatedTag: (requested) => Promise.resolve(requested === tagObject ? annotatedTag : undefined),
    readNpmPackument: (name) => Promise.resolve(packuments.get(name)),
    readNpmTarball: (url) => {
      const body = downloads.get(url);
      return body ? Promise.resolve(body) : Promise.reject(new Error("Synthetic tarball is unavailable."));
    },
    verifyNpmProvenance: (subject) =>
      Promise.resolve({
        ...subject,
        attestationSha256: createHash("sha256").update(`synthetic attestation for ${subject.name}`).digest("hex"),
      }),
  };
  const changelog = `# Changelog\n\n## Unreleased\n\n## [${frameworkVersion}] - 2024-01-08\n\n- Synthetic fixture.\n`;
  return { request, approval, release, ref, annotatedTag, downloads, packuments, reader, changelog };
}
