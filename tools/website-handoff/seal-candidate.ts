import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { basename, dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { candidateZip } from "./candidate-zip.ts";
import {
  assert,
  CORE_REPOSITORY,
  CORE_REPOSITORY_ID,
  gitHash,
  jsonBytes,
  PACKAGE_NAMES,
  sha256,
  WEBSITE_REPOSITORY,
  WEBSITE_REPOSITORY_ID,
} from "./contract.ts";
import { checkPackageSource, readVerifiedZip, verifyPackageSet } from "./packages.ts";
import { exportDocumentation } from "./source.ts";

const root = fileURLToPath(new URL("../../", import.meta.url));
const initialCore = "a9cafbcb0bed15107628badcb3a9e30b91aa91da";
const frameworkVersion = "0.1.0";
const sourceUrl = "https://github.com/" + CORE_REPOSITORY + ".git";
const verification = "artifacts/verification";
const usage =
  "node tools/website-handoff/seal-candidate.ts --revision <full SHA> --out <new-directory> [--pnpm <executable>] [--rehearsal]";

function git(...args: string[]) {
  return execFileSync("git", ["--no-replace-objects", ...args], { cwd: root, encoding: "utf8" }).trim();
}

function recordPackages() {
  const report = JSON.parse(readFileSync(join(root, verification, "exports.json"), "utf8")) as {
    schema: string;
    failures: string[];
    packages: { name: string; tarball: string; sha256: string; integrity: string }[];
  };
  assert(
    report.schema === "abgin-exports/2" &&
      report.failures.length === 0 &&
      report.packages.length === PACKAGE_NAMES.length,
    "Candidate requires six freshly export-checked packs.",
  );
  const archives = new Map<(typeof PACKAGE_NAMES)[number], Buffer>();
  const packages = PACKAGE_NAMES.map((name) => {
    const entry = report.packages.find((record) => record.name === name);
    const filename = name.replace("@", "").replace("/", "-") + "-" + frameworkVersion + ".tgz";
    assert(entry?.tarball === filename, `Missing export-checked package ${name}.`);
    const bytes = readFileSync(join(root, verification, "pack", filename));
    const hash512 = createHash("sha512").update(bytes).digest();
    assert(
      sha256(bytes) === entry.sha256 && "sha512-" + hash512.toString("base64") === entry.integrity,
      `The packed bytes differ from the export check for ${name}.`,
    );
    archives.set(name, bytes);
    return {
      name,
      path: "package-candidates/" + filename,
      bytes: bytes.length,
      sha256: entry.sha256,
      sha512: hash512.toString("hex"),
      integrity: entry.integrity,
    };
  });
  return { packages, archives };
}

function main() {
  const { values } = parseArgs({
    options: {
      revision: { type: "string" },
      out: { type: "string" },
      pnpm: { type: "string" },
      rehearsal: { type: "boolean" },
      help: { type: "boolean" },
    },
  });
  if (values.help) {
    console.log(usage);
    return;
  }
  const revision = values.revision;
  assert(revision && gitHash.test(revision) && values.out, usage);
  const out = resolve(values.out);
  assert(!existsSync(out), "Choose a new candidate output directory.");
  assert(git("rev-parse", "HEAD") === revision, "Check out the exact reviewed Core revision.");
  assert(!git("status", "--porcelain=v1", "--untracked-files=all"), "Use a clean detached Core checkout.");
  const origin = git("remote", "get-url", "origin");
  assert(
    origin === sourceUrl ||
      origin === sourceUrl.slice(0, -4) ||
      origin === "git@github.com:" + CORE_REPOSITORY + ".git",
    "Use the official Core origin for candidate provenance.",
  );
  git("merge-base", "--is-ancestor", initialCore, revision);
  assert(revision !== initialCore, "Select a revision containing the reviewed repository migration.");
  assert(!existsSync(join(root, "artifacts")), "Use a fresh detached checkout without previous build artifacts.");
  for (const name of PACKAGE_NAMES) {
    assert(
      !existsSync(join(root, "packages", basename(name), "dist")),
      "Use a fresh detached checkout without prebuilt package distribution files.",
    );
  }

  const pnpm = values.pnpm ?? process.env["npm_execpath"] ?? "pnpm";
  const javascriptPnpm = /\.[cm]?js$/i.test(pnpm);
  const pnpmNative = javascriptPnpm ? process.execPath : pnpm;
  const pnpmArgs = javascriptPnpm ? [pnpm] : [];
  const installedVersion = execFileSync(pnpmNative, [...pnpmArgs, "--version"], { cwd: root, encoding: "utf8" }).trim();
  const { packageManager } = JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as {
    packageManager: string;
  };
  assert("pnpm@" + installedVersion === packageManager, `Use the pinned package manager ${packageManager}.`);
  for (const script of ["build", "check:boundaries", "check:exports", "check:api"]) {
    execFileSync(pnpmNative, [...pnpmArgs, "run", script], { cwd: root, stdio: "inherit" });
  }
  assert(
    git("rev-parse", "HEAD") === revision && !git("status", "--porcelain=v1", "--untracked-files=all"),
    "Tracked Core source changed while building the candidate.",
  );

  const identity = { revision, tree: git("rev-parse", "HEAD^{tree}") };
  const { archives, packages } = recordPackages();
  const artifact = {
    frameworkVersion,
    releaseStatus: "candidate" as const,
    packageSource: identity,
    packageArtifactReference: { packages },
  };
  const verified = verifyPackageSet(archives, artifact);
  checkPackageSource(root, artifact, verified.packages);
  const candidateId = `abgin-${frameworkVersion}-abginlabs-${revision}`;
  const purpose = values.rehearsal ? "rehearsal" : "official";
  const baseline = {
    schemaVersion: 1,
    candidateId,
    purpose,
    frameworkVersion,
    sourceRepository: CORE_REPOSITORY,
    sourceRepositoryId: CORE_REPOSITORY_ID,
    targetRepository: WEBSITE_REPOSITORY,
    targetRepositoryId: WEBSITE_REPOSITORY_ID,
    packageSource: identity,
    documentationSource: identity,
    packages,
  };
  mkdirSync(dirname(out), { recursive: true });
  const staging = mkdtempSync(join(dirname(out), ".abgin-candidate-"));
  try {
    const sourcePath = join(staging, "source");
    const source = exportDocumentation(
      {
        mode: "baseline",
        repository: root,
        packageSource: identity,
        documentation: identity,
        approvedPackages: verified.packages,
        frameworkVersion,
        releaseStatus: "candidate",
      },
      sourcePath,
    );
    const reference = {
      frameworkVersion,
      frameworkRef: sourceUrl + "#" + revision,
      commitSha: revision,
      sourceRepository: sourceUrl,
      sourceRepositoryId: CORE_REPOSITORY_ID,
      sourceTree: identity.tree,
      releaseStatus: "private development candidate",
      candidateId,
      packageTarballs: Object.fromEntries(packages.map(({ name, path }) => [name, path])),
      packageHashes: Object.fromEntries(
        packages.map(({ name, sha256, sha512, integrity }) => [name, { sha256, sha512, integrity }]),
      ),
      packages: Object.fromEntries(
        verified.proofs.map(
          ({ name, version, private: privatePackage, bytes, dependencies, peerDependencies, exports }) => [
            name,
            {
              version,
              sourceManifest: `packages/${basename(name)}/package.json`,
              private: privatePackage,
              bytes,
              dependencies,
              peerDependencies,
              exports,
            },
          ],
        ),
      ),
      documentationRevision: revision,
      documentationSourceTree: identity.tree,
      documentationSourceObjects: source.documentationSourceObjects,
      changelogSourcePath: "CHANGELOG.md",
      publicApiSourcePath: "docs/public-api.json",
    };
    const records = new Map<string, Buffer>([
      ["candidate-baseline.json", jsonBytes(baseline)],
      ["website-framework-reference.json", jsonBytes(reference)],
      ["source-inventory.json", jsonBytes(source.inventory)],
      ["source-tree.json", jsonBytes(source.proof)],
      ["package-hashes.json", jsonBytes(verified.proofs)],
    ]);
    for (const { name, path } of packages) records.set(path, archives.get(name)!);
    for (const file of readdirSync(sourcePath, { recursive: true, withFileTypes: true })) {
      if (!file.isFile()) continue;
      const path = join(file.parentPath, file.name);
      records.set(relative(staging, path).replaceAll("\\", "/"), readFileSync(path));
    }

    const archive = (purpose === "rehearsal" ? "rehearsal-" : "") + candidateId + ".zip";
    const zip = candidateZip(records);
    const archivePath = join(staging, archive);
    const digest = sha256(zip);
    writeFileSync(archivePath, zip, { flag: "wx" });
    readVerifiedZip(archivePath, digest, "candidate", ({ entries, read, verifyRegularEntries }) => {
      assert(entries.length === records.size, "The candidate ZIP file inventory differs.");
      verifyRegularEntries();
      for (const [path, bytes] of records) {
        assert(read(path, bytes.length + 1024).equals(bytes), `The candidate ZIP member differs: ${path}.`);
      }
    });
    const review = {
      schemaVersion: 1,
      baseline,
      archive: { file: archive, bytes: zip.length, sha256: digest },
      intendedWebsiteContext: { id: "candidate-0-1-0", releaseStatus: "candidate", frameworkVersion },
      reviewedScope: { initialOfficialCoreRevision: initialCore, candidateRevision: revision, tree: identity.tree },
      independentApproval: null,
      publicationAuthorized: false,
      verification: {
        node: process.version,
        pnpm: installedVersion,
        platform: process.platform,
        architecture: process.arch,
        checks: [
          "build",
          "check:boundaries",
          "check:exports",
          "check:api",
          "package source",
          "documentation proof",
          "ZIP readback",
        ],
      },
    };
    for (const [path, bytes] of records) {
      if (path.includes("/")) continue;
      writeFileSync(join(staging, path), bytes, { flag: "wx" });
    }
    writeFileSync(join(staging, "candidate-review.json"), jsonBytes(review), { flag: "wx" });
    rmSync(sourcePath, { recursive: true });
    assert(!existsSync(out), "Candidate output appeared during preparation.");
    renameSync(staging, out);
    console.log(
      JSON.stringify(
        { candidateId, purpose, archive: join(out, archive), sha256: digest, independentApproval: "pending" },
        null,
        2,
      ),
    );
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
}

main();
