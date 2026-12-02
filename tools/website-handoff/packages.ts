import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { lstatSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readPackageArchive } from "../package-tarball.ts";
import {
  assert,
  canonicalJson,
  CORE_REPOSITORY,
  CORE_REPOSITORY_ID,
  isSafePath,
  sha256,
  WEBSITE_REPOSITORY,
  WEBSITE_REPOSITORY_ID,
} from "./contract.ts";
import { readSourceProof } from "./source-proof.ts";
import type { Approval, CandidateDocumentationApproval, PackageApproval } from "./approval.ts";
import type { PackageName } from "./contract.ts";

export interface VerifiedPackage {
  manifest: Record<string, unknown>;
  files: ReadonlyMap<string, Buffer>;
}

export interface PackageProof {
  name: PackageName;
  version: string;
  private: boolean;
  bytes: number;
  sha256: string;
  sha512: string;
  integrity: string;
  dependencies: Record<string, string>;
  peerDependencies: Record<string, string>;
  exports: Record<string, unknown>;
  distribution: { path: string; bytes: number; sha256: string }[];
}

type PackageVerification = Pick<Approval, "frameworkVersion" | "releaseStatus"> & {
  packageArtifactReference: { packages: readonly PackageApproval[] };
};
type CandidatePurpose = "official" | "rehearsal";

interface VerifiedZip {
  entries: readonly string[];
  read: (path: string, maxBytes: number) => Buffer;
  verifyRegularEntries: () => void;
}

export function readVerifiedZip<T>(path: string, digest: string, label: string, inspect: (zip: VerifiedZip) => T): T {
  const stat = lstatSync(path);
  assert(stat.isFile() && stat.size <= 64 * 1024 * 1024, `Expected a regular approved ${label} ZIP.`);
  const bytes = readFileSync(path);
  assert(sha256(bytes) === digest, `The original ${label} ZIP SHA-256 differs from approval.`);
  const folder = mkdtempSync(join(tmpdir(), "abgin-handoff-zip-"));
  const copy = join(folder, "approved.zip");
  const portable = process.platform === "win32";
  const utility = portable ? "tar.exe" : "unzip";
  const env = {
    ...process.env,
    LC_ALL: "C",
    UNZIP: undefined,
    UNZIPOPT: undefined,
    ZIPINFO: undefined,
    ZIPINFOOPT: undefined,
  };
  const command = (args: string[], maxBuffer: number) =>
    execFileSync(utility, args, { maxBuffer, env, stdio: ["ignore", "pipe", "ignore"] });
  const list = (options: string[]) =>
    command([...options, copy], 8 * 1024 * 1024)
      .toString("utf8")
      .replace(/\r?\n$/, "")
      .split(/\r?\n/);
  try {
    writeFileSync(copy, bytes, { flag: "wx" });
    const entries = list(portable ? ["-tf"] : ["-Z", "-1"]);
    return inspect({
      entries,
      read(name, maxBytes) {
        assert(isSafePath(name) && entries.includes(name), `Missing approved ZIP member ${name}.`);
        return command(portable ? ["-xOf", copy, name] : ["-p", copy, name], maxBytes);
      },
      verifyRegularEntries() {
        // ZipInfo uses seven attribute columns for DOS archives and ten for Unix archives.
        const detailed = list(portable ? ["-tvf"] : ["-Z", "-l"]).filter((line) => /^[bcdhlps?-]\S{6,9}\s/.test(line));
        assert(
          entries.length === detailed.length &&
            entries.every((name, index) => {
              const info = detailed[index];
              return info?.[0] === (name.endsWith("/") ? "d" : "-") && info.endsWith(" " + name);
            }),
          `The approved ${label} ZIP contains a nonregular entry.`,
        );
      },
    });
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

export function readCandidateArchives(
  path: string,
  approval: CandidateDocumentationApproval,
  purpose: CandidatePurpose = "official",
) {
  return readVerifiedZip(path, approval.packageArtifactReference.sha256, "candidate", (zip) => {
    const baselineName = "candidate-baseline.json";
    const proofName = "source-tree.json";
    assert(
      [baselineName, proofName].every((name) => zip.entries.filter((entry) => entry === name).length === 1),
      "The approved candidate ZIP is missing its unique baseline record or source proof.",
    );
    zip.verifyRegularEntries();
    const baseline: unknown = JSON.parse(zip.read(baselineName, 64 * 1024).toString("utf8"));
    const { frameworkVersion, packageSource } = approval;
    const approvedPackages = approval.packageArtifactReference.packages;
    const expected = {
      schemaVersion: 1,
      candidateId: `abgin-${frameworkVersion}-abginlabs-${packageSource.revision}`,
      purpose,
      frameworkVersion,
      sourceRepository: CORE_REPOSITORY,
      sourceRepositoryId: CORE_REPOSITORY_ID,
      targetRepository: WEBSITE_REPOSITORY,
      targetRepositoryId: WEBSITE_REPOSITORY_ID,
      packageSource,
      documentationSource: packageSource,
      packages: approvedPackages,
    };
    assert(
      canonicalJson(baseline) === canonicalJson(expected),
      "The candidate baseline does not match the approval, official repository identities, or required purpose.",
    );
    readSourceProof(JSON.parse(zip.read(proofName, 8 * 1024 * 1024).toString("utf8")), packageSource, packageSource);
    const archives = zip.entries.filter(
      (name) => name.startsWith("package-candidates/") && name !== "package-candidates/",
    );
    assert(
      archives.length === approvedPackages.length &&
        approvedPackages.every(({ path }) => archives.filter((entry) => entry === path).length === 1),
      "The candidate ZIP does not contain the exact coordinated package paths.",
    );
    return new Map(approvedPackages.map(({ name, path, bytes }) => [name, zip.read(path, bytes + 1024)]));
  });
}

function record(value: unknown, label: string) {
  assert(value && typeof value === "object" && !Array.isArray(value), `Invalid ${label}.`);
  return value as Record<string, unknown>;
}

function dependencies(value: unknown, label: string) {
  const entries = record(value ?? {}, label);
  assert(
    Object.values(entries).every((item) => typeof item === "string" && item.length > 0),
    `Invalid ${label} values.`,
  );
  return entries as Record<string, string>;
}

function verifyExport(target: unknown, files: ReadonlyMap<string, Buffer>, label: string) {
  if (typeof target === "string") {
    assert(target.startsWith("./"), `Nonlocal export in ${label}.`);
    const relative = target.slice(2);
    const wildcard = relative.split("*");
    assert(wildcard.length <= 2 && isSafePath(relative.replace("*", "name")), `Invalid export target in ${label}.`);
    if (wildcard.length === 1) {
      assert(files.has(relative), `Missing export file in ${label}.`);
    } else {
      const [prefix = "", suffix = ""] = wildcard;
      assert(
        [...files.keys()].some(
          (path) => path.startsWith(prefix) && path.endsWith(suffix) && path.length > prefix.length + suffix.length,
        ),
        `Missing wildcard export files in ${label}.`,
      );
    }
    return;
  }
  const choices = record(target, label);
  assert(Object.keys(choices).length > 0, `Empty export in ${label}.`);
  for (const nested of Object.values(choices)) verifyExport(nested, files, label);
}

function verifyPackage(bytes: Buffer, artifact: PackageApproval, approval: PackageVerification) {
  const { name } = artifact;
  assert(
    bytes.length === artifact.bytes && sha256(bytes) === artifact.sha256,
    `The archive size or SHA-256 differs for ${name}.`,
  );
  const hash512 = createHash("sha512").update(bytes).digest("hex");
  assert(hash512 === artifact.sha512, `The approved SHA-512 differs for ${name}.`);
  const archive = readPackageArchive(bytes, name);
  assert(archive.integrity === artifact.integrity, `The approved SRI differs for ${name}.`);
  const manifest = record(JSON.parse(archive.files.get("package.json")!.toString("utf8")), name + " package.json");
  assert(
    manifest["name"] === name && manifest["version"] === approval.frameworkVersion,
    `Wrong packed name or version for ${name}.`,
  );
  const privatePackage = approval.releaseStatus === "candidate";
  assert(
    privatePackage ? manifest["private"] === true : manifest["private"] === undefined || manifest["private"] === false,
    `Wrong publication protection state for ${name}.`,
  );
  const publishFiles = manifest["files"];
  assert(
    Array.isArray(publishFiles) && publishFiles.length > 0 && publishFiles.every(isSafePath),
    `Invalid approved file list for ${name}.`,
  );
  for (const path of archive.files.keys()) {
    assert(
      path === "package.json" ||
        publishFiles.some((allowed: string) => path === allowed || path.startsWith(allowed + "/")),
      `Unexpected archive entry ${path} in ${name}.`,
    );
  }
  assert(archive.files.has("README.md") && archive.files.has("LICENSE"), `Missing package documentation in ${name}.`);
  const deps = dependencies(manifest["dependencies"], name + " dependencies");
  const peers = dependencies(manifest["peerDependencies"], name + " peer dependencies");
  for (const [dependency, version] of Object.entries(deps)) {
    assert(
      approval.packageArtifactReference.packages.some(({ name }) => name === dependency) &&
        version === approval.frameworkVersion,
      `Uncoordinated dependency ${dependency} in ${name}.`,
    );
  }
  const exports = record(manifest["exports"], name + " exports");
  assert(Object.keys(exports).length > 0, `Missing public exports for ${name}.`);
  for (const [subpath, target] of Object.entries(exports)) {
    assert(
      subpath === "." || (subpath.startsWith("./") && isSafePath(subpath.slice(2).replace("*", "name"))),
      `Invalid exported subpath for ${name}.`,
    );
    verifyExport(target, archive.files, name + " " + subpath);
  }
  const distribution = [...archive.files]
    .filter(([path]) => path.startsWith("dist/"))
    .map(([path, data]) => ({
      path,
      bytes: data.length,
      sha256: sha256(data),
    }))
    .sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  assert(distribution.length > 0, `Missing distribution files in ${name}.`);
  const proof: PackageProof = {
    name,
    version: approval.frameworkVersion,
    private: privatePackage,
    bytes: bytes.length,
    sha256: archive.sha256,
    sha512: hash512,
    integrity: archive.integrity,
    dependencies: deps,
    peerDependencies: peers,
    exports,
    distribution,
  };
  return { proof, package: { manifest, files: archive.files } satisfies VerifiedPackage };
}

export function verifyPackageSet(archives: ReadonlyMap<PackageName, Buffer>, approval: PackageVerification) {
  assert(
    archives.size === approval.packageArtifactReference.packages.length,
    "Incomplete coordinated package archives.",
  );
  const packages = new Map<string, VerifiedPackage>();
  const proofs = approval.packageArtifactReference.packages.map((artifact) => {
    const bytes = archives.get(artifact.name);
    assert(bytes, `Missing package archive for ${artifact.name}.`);
    const verified = verifyPackage(bytes, artifact, approval);
    packages.set(artifact.name, verified.package);
    return verified.proof;
  });
  return { packages, proofs };
}

export function checkPackageSource(
  repository: string,
  approval: Pick<Approval, "frameworkVersion" | "packageSource">,
  packages: ReadonlyMap<string, VerifiedPackage>,
) {
  const git = (...args: string[]) =>
    execFileSync("git", ["--no-replace-objects", ...args], {
      cwd: repository,
      encoding: "utf8",
      maxBuffer: 8 * 1024 * 1024,
    });
  const { revision, tree } = approval.packageSource;
  assert(
    git("cat-file", "-t", revision).trim() === "commit" && git("rev-parse", revision + "^{tree}").trim() === tree,
    "The approved package revision does not match its Git tree.",
  );
  for (const [name, { manifest, files }] of packages) {
    const folder = "packages/" + basenameForPackage(name);
    const tracked = record(JSON.parse(git("show", `${revision}:${folder}/package.json`)), name + " source manifest");
    assert(
      tracked["name"] === manifest["name"] &&
        tracked["version"] === manifest["version"] &&
        (tracked["private"] === true) === (manifest["private"] === true),
      `Wrong package source identity for ${name}.`,
    );
    for (const key of ["exports", "files", "peerDependencies", "repository", "homepage", "bugs"] as const) {
      assert(canonicalJson(tracked[key]) === canonicalJson(manifest[key]), `Source ${key} differs for ${name}.`);
    }
    const deps = Object.fromEntries(
      Object.entries(dependencies(tracked["dependencies"], name + " source dependencies")).map(([dep, range]) => [
        dep,
        range === "workspace:*" ? approval.frameworkVersion : range,
      ]),
    );
    assert(
      canonicalJson(deps) === canonicalJson(manifest["dependencies"] ?? {}),
      `Source dependencies differ for ${name}.`,
    );
    const trackedSources = new Map(
      git("ls-tree", "-r", "-z", revision, "--", folder + "/src")
        .split("\0")
        .filter(Boolean)
        .map((entry) => {
          const [header = "", path = ""] = entry.split("\t");
          return [path.slice(folder.length + 1), header.split(" ")[2]];
        }),
    );
    for (const [path, data] of files) {
      if (!path.startsWith("src/")) continue;
      const blob = createHash("sha1").update(`blob ${data.length}\0`).update(data).digest("hex");
      assert(trackedSources.get(path) === blob, `Packed source differs for ${name} ${path}.`);
    }
  }
}

function basenameForPackage(name: string) {
  return name.replace(/^@abgin\//, "");
}
