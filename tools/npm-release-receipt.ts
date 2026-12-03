import assert from "node:assert/strict";
import { releasePackages } from "./release-packages.ts";
import {
  CORE_REPOSITORY,
  CORE_REPOSITORY_ID,
  canonicalJson,
  exactObject,
  field,
  gitHash,
  readJson,
  sha256,
  versionPattern,
} from "./website-handoff/contract.ts";

const workflow = ".github/workflows/npm-release.yml";
const workflowId = 439709868;
const maximumReceiptBytes = 16_384;
const timestamp = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/;
const integrityPattern = /^sha512-[A-Za-z0-9+/]{86}==$/;

export const npmRegistry = "https://registry.npmjs.org/";
export const publicationReceiptFile = "registry-publication.json";

function positiveInteger(value: unknown, label: string) {
  assert(typeof value === "number" && Number.isSafeInteger(value) && value > 0, `Invalid ${label}.`);
  return value;
}

function releaseEvent(env: NodeJS.ProcessEnv) {
  const path = env["GITHUB_EVENT_PATH"];
  assert(path, "The GitHub release event is required.");
  return readJson(path);
}

export function stableReleaseIdentity(env = process.env, event: unknown = releaseEvent(env)) {
  const source = event as
    | {
        action?: unknown;
        repository?: { id?: unknown; full_name?: unknown; private?: unknown };
        release?: { id?: unknown; tag_name?: unknown; draft?: unknown; prerelease?: unknown; published_at?: unknown };
      }
    | null
    | undefined;
  const release = source?.release;
  assert(
    env["GITHUB_ACTIONS"] === "true" &&
      env["GITHUB_EVENT_NAME"] === "release" &&
      env["GITHUB_REPOSITORY"] === CORE_REPOSITORY &&
      env["GITHUB_REPOSITORY_ID"] === String(CORE_REPOSITORY_ID) &&
      source?.action === "published" &&
      source.repository?.id === CORE_REPOSITORY_ID &&
      source.repository.full_name === CORE_REPOSITORY &&
      source.repository.private === false &&
      release?.draft === false &&
      release.prerelease === false,
    "A stable publication receipt requires the official published GitHub Release event.",
  );
  const tag = field(release.tag_name, /^v[^-]+$/, "stable release tag");
  const version = field(tag.slice(1), versionPattern, "stable release version");
  const commit = field(env["GITHUB_SHA"], gitHash, "release commit");
  assert.equal(env["GITHUB_REF"], `refs/tags/${tag}`, "The workflow is on a different release tag.");
  assert.equal(env["GITHUB_WORKFLOW_REF"], `${CORE_REPOSITORY}/${workflow}@refs/tags/${tag}`);
  assert.equal(env["GITHUB_WORKFLOW_SHA"], commit, "The workflow is on a different release commit.");
  const id = positiveInteger(Number(field(env["GITHUB_RUN_ID"], /^[1-9]\d*$/, "run ID")), "run ID");
  const attempt = positiveInteger(Number(field(env["GITHUB_RUN_ATTEMPT"], /^[1-9]\d*$/, "run attempt")), "run attempt");
  const publishedAt = field(release.published_at, timestamp, "release publication date");
  assert(Number.isFinite(Date.parse(publishedAt)), "Invalid release publication date.");
  return {
    schemaVersion: 1,
    repository: CORE_REPOSITORY,
    repositoryId: CORE_REPOSITORY_ID,
    tag,
    version,
    commit,
    releaseId: positiveInteger(release.id, "GitHub Release ID"),
    publishedAt,
    run: { id, attempt, workflowId, conclusion: "success" as const },
  };
}

export function canonicalNpmTarball(name: string, version: string) {
  return `${npmRegistry}${name}/-/${name.split("/").at(-1)}-${version}.tgz`;
}

export function createWebsitePublicationPayload(bytes: Buffer, expected: ReturnType<typeof stableReleaseIdentity>) {
  assert(bytes.length > 0 && bytes.length <= maximumReceiptBytes, "The publication receipt exceeds its size limit.");
  const receiptJson = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  assert(
    !receiptJson.includes("\r") && receiptJson.endsWith("\n") && Buffer.from(receiptJson).equals(bytes),
    "The publication receipt must use exact UTF-8 bytes and LF endings.",
  );
  let parsed: unknown;
  try {
    parsed = JSON.parse(receiptJson) as unknown;
  } catch {
    throw new Error("The publication receipt contains invalid JSON.");
  }
  const { tree, packages, ...identity } = exactObject(
    parsed,
    [...Object.keys(expected), "tree", "packages"],
    "publication receipt",
  );
  const run = exactObject(identity["run"], Object.keys(expected.run), "publication receipt run");
  const runAttempt = positiveInteger(run["attempt"], "publication receipt run attempt");
  assert(
    runAttempt <= expected.run.attempt &&
      canonicalJson(identity) === canonicalJson({ ...expected, run: { ...expected.run, attempt: runAttempt } }),
    "The publication receipt differs from this release run.",
  );
  field(tree, gitHash, "release tree");
  assert(Array.isArray(packages) && packages.length === releasePackages.length, "Incomplete publication receipt.");
  for (const [index, { name }] of releasePackages.entries()) {
    const item = exactObject(
      packages[index],
      ["name", "version", "latest", "integrity", "tarball"],
      "published package",
    );
    assert(
      item["name"] === name &&
        item["version"] === expected.version &&
        item["latest"] === expected.version &&
        item["tarball"] === canonicalNpmTarball(name, expected.version),
      `The publication receipt differs for ${name}.`,
    );
    field(item["integrity"], integrityPattern, "published package integrity");
  }
  return {
    schemaVersion: 1,
    runId: expected.run.id,
    runAttempt,
    sha256: sha256(bytes),
    receiptJson,
  };
}
