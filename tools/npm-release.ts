import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  canonicalNpmTarball,
  createWebsitePublicationPayload,
  npmRegistry as registry,
  publicationReceiptFile,
  stableReleaseIdentity,
} from "./npm-release-receipt.ts";
import { createPatience, NotYet } from "./patience.ts";
import { readPackageTarball } from "./package-tarball.ts";
import { releasePackages } from "./release-packages.ts";
import {
  CORE_REPOSITORY,
  CORE_REPOSITORY_ID,
  jsonBytes,
  readJson,
  versionPattern,
} from "./website-handoff/contract.ts";

const root = fileURLToPath(new URL("../", import.meta.url));
const verification = join(root, "artifacts", "verification");
const packDirectory = join(verification, "pack");
const planPath = join(packDirectory, "npm-release.json");
/** npm often serves a new version minutes after it took it. All waits share this time, which the hour of the job can hold. */
const patienceMinutes = 45;
const patiently = createPatience(patienceMinutes);

interface Manifest {
  name: string;
  version: string;
  private?: boolean;
}

interface Archive {
  name: string;
  tarball: string;
  sha256: string;
  integrity: string;
}

interface RegistryVersion {
  name?: string;
  version?: string;
  dist?: { integrity?: string; tarball?: string };
}

function releaseContext() {
  const tag = process.env["ABGIN_RELEASE_TAG"];
  assert(tag && tag.startsWith("v"), "A GitHub release tag of the form v<version> is required.");
  const version = tag.slice(1);
  assert(versionPattern.test(version), `Invalid release tag: ${tag}`);
  const prerelease = version.includes("-");
  const declaredPrerelease = process.env["ABGIN_RELEASE_PRERELEASE"];
  if (declaredPrerelease !== undefined) {
    assert.equal(declaredPrerelease, String(prerelease), "GitHub release status differs from its version.");
  }
  const revision = execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim();
  if (process.env["GITHUB_ACTIONS"] === "true") {
    assert.equal(process.env["GITHUB_SHA"], revision, "The checkout differs from the GitHub release revision.");
    assert.equal(process.env["GITHUB_REF"], `refs/tags/${tag}`, "The job did not start from the release tag.");
  }
  const archives: Archive[] = releasePackages.map(({ directory, name }) => {
    const manifest = readJson(join(root, "packages", directory, "package.json")) as Manifest;
    const expected = { name, version };
    assert.deepEqual({ name: manifest.name, version: manifest.version }, expected);
    assert(!manifest.private, `${name} is private.`);
    const tarball = `${name.slice(1).replace("/", "-")}-${version}.tgz`;
    const { files, sha256, integrity } = readPackageTarball(join(packDirectory, tarball));
    const packed = JSON.parse(files.get("package.json")!.toString("utf8")) as Manifest;
    assert.deepEqual({ name: packed.name, version: packed.version }, expected);
    assert(!packed.private, `${tarball} is private.`);
    return { name, tarball, sha256, integrity };
  });
  return { schema: 1, tag, version, revision, prerelease, archives };
}

function prepare() {
  const plan = releaseContext();
  const report = readJson(join(verification, "exports.json")) as {
    schema: string;
    packages: (Archive & Manifest)[];
    failures: string[];
  };
  assert.equal(report.schema, "abgin-exports/2");
  assert.deepEqual(report.failures, []);
  assert.equal(report.packages.length, plan.archives.length);
  for (const archive of plan.archives) {
    const checked = report.packages.find(({ name }) => name === archive.name);
    assert(checked, `${archive.name} is missing from the export check report.`);
    const { name, tarball, sha256, integrity } = checked;
    assert.equal(checked.version, plan.version);
    assert.deepEqual({ name, tarball, sha256, integrity }, archive);
  }
  writeFileSync(planPath, `${JSON.stringify(plan, null, 2)}\n`);
  console.log(`Prepared ${plan.archives.length} verified npm archives for ${plan.tag}.`);
}

async function registryJson<T>(path: string): Promise<T | undefined> {
  const response = await fetch(new URL(path, registry), {
    headers: { "Cache-Control": "no-cache" },
    redirect: "error",
    signal: AbortSignal.timeout(15_000),
  });
  if (response.status === 404) return undefined;
  if (!response.ok) throw new Error(`npm registry returned HTTP ${response.status} for ${path}.`);
  return (await response.json()) as T;
}

function registryVersion(name: string, version: string) {
  return registryJson<RegistryVersion>(`${name.replace("/", "%2f")}/${version}`);
}

function registryTags(name: string) {
  return registryJson<{ latest?: string }>(`-/package/${name.replace("/", "%2f")}/dist-tags`);
}

function npm(args: string[], cwd = root) {
  execFileSync("npm", [...args, `--registry=${registry}`], { cwd, stdio: "inherit" });
}

async function waitForRegistry<T>(read: () => Promise<T | undefined>, label: string) {
  return patiently(label, async () => {
    const result = await read();
    if (result === undefined) throw new NotYet("npm does not serve it yet.");
    return result;
  });
}

async function checkPublished(archive: Archive, version: string) {
  // npm can accept a publish before the new version is available to consumers.
  const specifier = `${archive.name}@${version}`;
  console.log(`Waiting for npm to serve ${specifier}.`);
  const metadata = await waitForRegistry(() => registryVersion(archive.name, version), specifier);
  assert.equal(metadata.dist?.integrity, archive.integrity, `Registry integrity differs for ${specifier}.`);
}

async function ensureLatestCanAdvance(archives: Archive[], version: string) {
  const requested = version.split(".").map(BigInt);
  for (const { name } of archives) {
    const tags = await registryTags(name);
    const latest = tags?.latest;
    if (!latest || !versionPattern.test(latest)) continue;
    const current = latest.split("-", 1)[0]!.split(".").map(BigInt);
    const difference = current.findIndex((part, index) => part !== requested[index]);
    assert(
      difference === -1 || current[difference]! < requested[difference]!,
      `${name}@${latest} is already newer than ${version}.`,
    );
  }
}

function checkRegistryInstall(archives: Archive[], version: string) {
  const directory = mkdtempSync(join(tmpdir(), "abgin-release-"));
  try {
    npm(
      [
        "install",
        "--ignore-scripts",
        "--no-audit",
        "--no-fund",
        "--prefer-online",
        "--save-exact",
        ...archives.map(({ name }) => `${name}@${version}`),
      ],
      directory,
    );
    const lock = readJson(join(directory, "package-lock.json")) as {
      packages: Record<string, { version: string; integrity: string }>;
    };
    for (const { name, integrity } of archives) {
      const installed = lock.packages[`node_modules/${name}`];
      assert.equal(installed?.version, version, `Smoke install resolved an unexpected version of ${name}.`);
      assert.equal(installed.integrity, integrity, `Smoke install resolved unexpected bytes for ${name}.`);
    }
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

async function writeStablePublicationReceipt(archives: Archive[], identity: ReturnType<typeof stableReleaseIdentity>) {
  const { version } = identity;
  const packages = await Promise.all(
    archives.map(async ({ name, integrity }) => {
      const tarball = canonicalNpmTarball(name, version);
      return waitForRegistry(async () => {
        const [metadata, tags] = await Promise.all([registryVersion(name, version), registryTags(name)]);
        if (!metadata || tags?.latest !== version) return undefined;
        assert(metadata.name === name && metadata.version === version, `Registry identity differs for ${name}.`);
        assert(
          metadata.dist?.integrity === integrity && metadata.dist.tarball === tarball,
          `Registry bytes or tarball URL differ for ${name}.`,
        );
        return { name, version, latest: tags.latest, integrity, tarball };
      }, `${name}@${version} as latest`);
    }),
  );
  const tree = execFileSync("git", ["rev-parse", "HEAD^{tree}"], { cwd: root, encoding: "utf8" }).trim();
  const bytes = jsonBytes({ ...identity, tree, packages });
  createWebsitePublicationPayload(bytes, identity);
  writeFileSync(join(verification, publicationReceiptFile), bytes, { flag: "wx" });
  console.log(`Recorded verified stable registry publication for ${identity.tag}.`);
}

async function publish() {
  assert(
    process.env["GITHUB_ACTIONS"] === "true" &&
      process.env["GITHUB_REPOSITORY"] === CORE_REPOSITORY &&
      process.env["GITHUB_REPOSITORY_ID"] === String(CORE_REPOSITORY_ID) &&
      process.env["GITHUB_EVENT_NAME"] === "release",
    "Publication requires the abginlabs/abgin GitHub release workflow.",
  );
  const plan = releaseContext();
  assert.deepEqual(readJson(planPath), plan, "The downloaded archives differ from the build job.");
  const { archives, version, prerelease } = plan;
  const stable = prerelease ? undefined : stableReleaseIdentity();
  if (stable) await ensureLatestCanAdvance(archives, version);
  const pending: Archive[] = [];
  for (const archive of archives) {
    const existing = await registryVersion(archive.name, version);
    if (existing) {
      assert.equal(
        existing.dist?.integrity,
        archive.integrity,
        `${archive.name}@${version} already has different bytes.`,
      );
      console.log(`Verified existing ${archive.name}@${version}; continuing release.`);
    } else {
      pending.push(archive);
    }
  }
  for (const archive of pending) {
    npm(["publish", join(packDirectory, archive.tarball), "--access", "public", "--tag", "next"]);
    await checkPublished(archive, version);
  }
  // npm can serve a version to one reader and not yet to the next, so an install or a tag may need another try.
  await patiently("Test install", () => {
    checkRegistryInstall(archives, version);
  });
  if (stable) {
    await ensureLatestCanAdvance(archives, version);
    for (const { name } of archives) {
      await patiently(`${name} as latest`, () => {
        npm(["dist-tag", "add", `${name}@${version}`, "latest"]);
      });
    }
    await writeStablePublicationReceipt(archives, stable);
  }
}

const command = process.argv[2];
if (command === "prepare") prepare();
else if (command === "publish") await publish();
else throw new Error("Usage: node tools/npm-release.ts prepare|publish");
