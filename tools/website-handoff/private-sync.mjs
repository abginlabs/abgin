import { deepStrictEqual, equal, ok } from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { lstatSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { approveBytes, readApproval } from "./approval.ts";
import { candidateZip } from "./candidate-zip.ts";
import { canonicalJson, gitHash, sha256 } from "./contract.ts";
import { mintInstallationToken } from "./github-app-auth.mjs";
import {
  describePrivateArtifact,
  readPrivateArtifact,
  storePrivateArtifact,
  validateArtifactReference,
} from "./private-artifacts.mjs";
import {
  createPrivateDispatchRequest,
  readProtectedDispatch,
  sendPrivateDispatch,
  validatePrivateDispatchPayload,
  verifyPrivateHandoffRun,
} from "./private-dispatch.mjs";
import { readZipDirectory, readZipEntry } from "./zip.mjs";

const root = fileURLToPath(new URL("../../", import.meta.url));
const records = join(root, "docs/website-handoff/approvals");
const core = "abginlabs/abgin";
const coreId = 1480513076;
const limit = 96 * 1024 * 1024;
const enabled = () => {
  ok(
    process.env.ABGIN_SYNC_ENABLED === "true",
    "Synchronization is disabled. Configure the protected activation switch first.",
  );
};
const keys = {
  artifactRead: "ABGIN_ARTIFACT_READER_PRIVATE_KEY",
  coreRead: "ABGIN_ARTIFACT_READER_PRIVATE_KEY",
  artifactWrite: "ABGIN_ARTIFACT_WRITER_PRIVATE_KEY",
  dispatch: "ABGIN_DISPATCHER_PRIVATE_KEY",
};

function readInput(bytes, label, maximum = 65_536) {
  ok(typeof bytes === "string" && bytes.length > 0 && bytes.length <= maximum, label + " is required.");
  try {
    return JSON.parse(bytes);
  } catch {
    throw new Error(label + " must be valid JSON.");
  }
}

function file(path, maxBytes) {
  const stat = lstatSync(path);
  ok(stat.isFile() && stat.nlink === 1 && stat.size <= maxBytes, "Expected a bounded regular input file.");
  return readFileSync(path);
}

function git(...args) {
  const systemNames = /^(?:PATH|PATHEXT|SYSTEMROOT|WINDIR|TMP|TEMP|TMPDIR|LANG|LC_ALL|HOME|USERPROFILE)$/i;
  const system = Object.fromEntries(Object.entries(process.env).filter(([name]) => systemNames.test(name)));
  return execFileSync("git", ["--no-replace-objects", ...args], {
    cwd: root,
    env: { ...system, GIT_NO_LAZY_FETCH: "1", GIT_TERMINAL_PROMPT: "0" },
    stdio: ["ignore", "pipe", "ignore"],
    maxBuffer: 8 * 1024 * 1024,
  });
}

async function token(purpose) {
  const { token } = await mintInstallationToken({ purpose, privateKey: process.env[keys[purpose]] });
  return token;
}

function manifestFromZip(bytes) {
  const entries = readZipDirectory(bytes, limit);
  const manifest = entries.get("website-handoff.json");
  ok(manifest, "The retained handoff is missing its manifest.");
  return Buffer.from(readZipEntry(manifest));
}

function verifyManifest(manifestBytes, approval, contextId) {
  const manifest = readInput(manifestBytes.toString("utf8"), "Handoff manifest", 512 * 1024);
  const { record } = approval;
  ok(record.mode === "documentation", "Only documentation handoffs can use private synchronization.");
  equal(manifest.approval?.id, approval.id, "The handoff approval ID differs.");
  equal(manifest.approval?.digest, approval.digest, "The handoff approval digest differs.");
  equal(manifest.approval?.reference, record.approvalReference, "The handoff review reference differs.");
  equal(contextId, record.intendedVersionContext, "The private asset context differs from approval.");
  for (const field of [
    "schemaVersion",
    "mode",
    "sourceRepository",
    "targetRepository",
    "frameworkVersion",
    "releaseStatus",
    "intendedVersionContext",
    "packageSource",
    "documentation",
    "packageArtifactReference",
  ]) {
    equal(
      canonicalJson(manifest[field]),
      canonicalJson(record[field]),
      "The handoff differs from approval at " + field + ".",
    );
  }
  const identity = Object.fromEntries(
    Object.entries(manifest).filter(([field]) => !["handoffId", "approval", "files"].includes(field)),
  );
  equal(manifest.handoffId, sha256(canonicalJson(identity)), "The handoff ID differs from the manifest identity.");
  return manifest;
}

export async function inspectPrivateHandoff({ reference, coreToken, artifactToken, readApprovalBytes, fetcher }) {
  const ref = validateArtifactReference(reference);
  const provenance = await verifyPrivateHandoffRun(ref, coreToken, fetcher);
  const bytes = await readPrivateArtifact({ token: artifactToken, reference: ref, fetcher });
  const manifestBytes = manifestFromZip(bytes);
  const manifest = readInput(manifestBytes.toString("utf8"), "Handoff manifest", 512 * 1024);
  const approvalId = manifest.approval?.id;
  ok(
    typeof approvalId === "string" && /^[a-z0-9]+(?:[.-][a-z0-9]+)*$/.test(approvalId) && approvalId.length <= 96,
    "The handoff approval ID is invalid.",
  );
  const approvalBytes = await readApprovalBytes(provenance.workflowRevision, approvalId);
  const approval = approveBytes(approvalId, approvalBytes, manifest.approval?.digest);
  verifyManifest(manifestBytes, approval, ref.contextId);
  const payload = validatePrivateDispatchPayload({
    schemaVersion: 2,
    handoffId: manifest.handoffId,
    mode: manifest.mode,
    provenance: { ...provenance, approvalId, approvalSha256: approval.digest },
    manifestDigest: sha256(manifestBytes),
    artifactReference: ref,
    frameworkVersion: manifest.frameworkVersion,
    packageRevision: manifest.packageSource.revision,
    documentationRevision: manifest.documentation.proposed.revision,
  });
  return { payload, approvalBytes, approval };
}

function committedApproval(revision, id) {
  ok(gitHash.test(revision), "The Core workflow revision is invalid.");
  try {
    return git("cat-file", "blob", `${revision}:docs/website-handoff/approvals/${id}.json`);
  } catch {
    throw new Error("The Core approval is absent at the verified workflow revision. Fetch the reviewed Core history.");
  }
}

function reviewFile(directory, name, bytes) {
  writeFileSync(join(directory, name), bytes, { flag: "wx", mode: 0o600 });
}

async function prepareInput(options) {
  const { record } = readApproval(records, options.approval, process.env.ABGIN_HANDOFF_APPROVAL_SHA256);
  ok(record.mode === "documentation", "Hosted release synchronization is disabled.");
  const candidate = record.releaseStatus === "candidate";
  const reference = validateArtifactReference(
    readInput(process.env.ABGIN_HANDOFF_INPUT_REFERENCE_JSON, "Private package input"),
  );
  const expectedDigest = candidate ? record.packageArtifactReference.sha256 : record.originalPublication.sha256;
  ok(
    reference.kind === (candidate ? "candidate" : "retained-publication") &&
      reference.contextId === record.intendedVersionContext &&
      reference.sha256 === expectedDigest,
    "The private package input does not match the reviewed context and digest.",
  );
  const bytes = await readPrivateArtifact({ reference, token: await token("artifactRead") });
  writeFileSync(options.out, bytes, { flag: "wx", mode: 0o600 });
  console.log(candidate ? "candidate" : "retained");
}

async function storeHandoff(options) {
  enabled();
  const folder = resolve(options.directory);
  ok(lstatSync(folder).isDirectory(), "The verified handoff directory is missing.");
  const manifestBytes = file(join(folder, "website-handoff.json"), 512 * 1024);
  equal(sha256(manifestBytes), options["manifest-digest"], "The manifest changed after handoff verification.");
  const approval = readApproval(records, options.approval, process.env.ABGIN_HANDOFF_APPROVAL_SHA256);
  const manifest = verifyManifest(manifestBytes, approval, approval.record.intendedVersionContext);
  const files = new Map();
  let total = 0;
  for (const entry of readdirSync(folder, { recursive: true, withFileTypes: true })) {
    if (entry.isDirectory()) continue;
    const path = join(entry.parentPath, entry.name);
    ok(entry.isFile(), "The verified handoff contains a nonregular entry.");
    const bytes = file(path, limit);
    total += bytes.length;
    ok(total <= limit, "The verified handoff exceeds the storage size limit.");
    files.set(relative(folder, path).replaceAll("\\", "/"), bytes);
  }
  equal(files.size, manifest.files.length + 2, "The handoff file set changed after verification.");
  for (const entry of manifest.files) {
    const bytes = files.get(entry.path);
    ok(
      bytes && bytes.length === entry.bytes && sha256(bytes) === entry.sha256,
      "A handoff file changed after verification.",
    );
  }
  const checksums = [...files.keys()]
    .filter((path) => path !== "SHA256SUMS.txt")
    .sort()
    .map((path) => sha256(files.get(path)) + "  " + path + "\n")
    .join("");
  equal(files.get("SHA256SUMS.txt")?.toString("utf8"), checksums, "The handoff checksums changed after verification.");
  const bytes = candidateZip(files);
  const reference = await storePrivateArtifact({
    token: await token("artifactWrite"),
    releaseId: Number(process.env.ABGIN_ARTIFACTS_RELEASE_ID),
    scope: {
      kind: "handoff",
      sourceRepository: core,
      sourceRepositoryId: coreId,
      runId: process.env.GITHUB_RUN_ID,
      runAttempt: Number(process.env.GITHUB_RUN_ATTEMPT),
      contextId: approval.record.intendedVersionContext,
    },
    bytes,
  });
  writeFileSync(options.out, JSON.stringify(reference), { flag: "wx", mode: 0o600 });
  // IDs let the reviewer select the asset. The artifact and any signed download URL remain private.
  console.log(`Retained the verified handoff in private storage asset ${reference.assetId}.`);
}

async function assembleReview(options) {
  const artifactToken = await token("artifactRead");
  const reference = await describePrivateArtifact({
    token: artifactToken,
    releaseId: Number(options.release),
    assetId: Number(options.asset),
  });
  const { payload, approvalBytes, approval } = await inspectPrivateHandoff({
    reference,
    artifactToken,
    coreToken: await token("coreRead"),
    readApprovalBytes: committedApproval,
  });
  mkdirSync(options.out, { mode: 0o700 });
  const payloadJson = JSON.stringify(payload);
  const record = approval.record;
  const trustJson = JSON.stringify({
    schemaVersion: 2,
    payload,
    ...(record.releaseStatus === "candidate" ? {} : { publicationSha256: record.originalPublication.sha256 }),
  });
  reviewFile(options.out, "dispatch.json", payloadJson);
  reviewFile(options.out, "website-trust.json", trustJson);
  reviewFile(options.out, "approval.json", approvalBytes);
  reviewFile(
    options.out,
    "REVIEW.md",
    [
      "# Private handoff review",
      "",
      `Core workflow attempt ${payload.provenance.sourceRunId}/${payload.provenance.sourceRunAttempt} succeeded.`,
      `Reviewed workflow revision \`${payload.provenance.workflowRevision}\`.`,
      `Approval \`${approval.id}\` has SHA-256 \`${approval.digest}\`.`,
      `Private asset ${reference.assetId} has ${reference.bytes} bytes and SHA-256 \`${reference.sha256}\`.`,
      `Documentation moves from \`${record.documentation.previous.revision}\` to \`${record.documentation.proposed.revision}\`.`,
      "",
      `Dispatch SHA-256 \`${sha256(payloadJson)}\`.`,
      `Website trust SHA-256 \`${sha256(trustJson)}\`.`,
      "",
      "Compare these inputs with the independently reviewed source and context before enabling notification or Website verification.",
      "",
    ].join("\n"),
  );
  console.log("Prepared dispatch and Website trust inputs for independent review.");
}

async function notify() {
  enabled();
  const payload = readProtectedDispatch(
    process.env.ABGIN_HANDOFF_DISPATCH_JSON,
    process.env.ABGIN_HANDOFF_DISPATCH_SHA256,
  );
  const observed = await inspectPrivateHandoff({
    reference: payload.artifactReference,
    artifactToken: await token("artifactRead"),
    coreToken: await token("coreRead"),
    readApprovalBytes: committedApproval,
  });
  deepStrictEqual(observed.payload, payload, "The protected dispatch differs from the authenticated Core preparation.");
  await sendPrivateDispatch(payload, await token("dispatch"));
  console.log("GitHub accepted the verified Website handoff notification.");
}

async function uploadCandidate(options) {
  enabled();
  const bytes = file(options.archive, 64 * 1024 * 1024);
  const metadata = readInput(file(options.review, 65536).toString("utf8"), "Candidate review");
  const baseline = readInput(
    Buffer.from(readZipEntry(readZipDirectory(bytes, limit).get("candidate-baseline.json"))).toString("utf8"),
    "Candidate baseline",
  );
  equal(baseline.purpose, "official", "Only a sealed official candidate can be stored for activation.");
  equal(baseline.sourceRepository, core);
  equal(baseline.sourceRepositoryId, coreId);
  deepStrictEqual(metadata.baseline, baseline);
  equal(metadata.archive?.sha256, options.sha256, "The candidate review has a different approved digest.");
  equal(sha256(bytes), options.sha256, "The candidate archive differs from the reviewed digest.");
  equal(metadata.intendedWebsiteContext?.id, "candidate");
  const reference = await storePrivateArtifact({
    token: await token("artifactWrite"),
    releaseId: Number(options.release),
    bytes,
    scope: {
      kind: "candidate",
      sourceRepository: core,
      sourceRepositoryId: coreId,
      runId: null,
      runAttempt: null,
      contextId: "candidate",
    },
  });
  writeFileSync(options.out, JSON.stringify(reference), { flag: "wx", mode: 0o600 });
  console.log("Stored the reviewed candidate with its exact digest.");
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    const [command, ...args] = process.argv.slice(2);
    const { values } = parseArgs({
      args,
      options: Object.fromEntries(
        [
          "approval",
          "out",
          "directory",
          "manifest-digest",
          "release",
          "asset",
          "archive",
          "review",
          "sha256",
          "payload",
        ].map((name) => [name, { type: "string" }]),
      ),
    });
    switch (command) {
      case "prepare-input":
        ok(values.approval && values.out, "Provide --approval and --out.");
        await prepareInput(values);
        break;
      case "store-handoff":
        ok(
          values.approval && values.directory && values["manifest-digest"] && values.out,
          "Provide --approval, --directory, --manifest-digest and --out.",
        );
        await storeHandoff(values);
        break;
      case "review-handoff":
        ok(values.release && values.asset && values.out, "Provide --release, --asset and --out.");
        await assembleReview(values);
        break;
      case "upload-candidate":
        ok(
          values.archive && values.review && values.sha256 && values.release && values.out,
          "Provide --archive, --review, --sha256, --release and --out.",
        );
        await uploadCandidate(values);
        break;
      case "notify":
        await notify();
        break;
      case "dry-run":
        ok(values.payload, "Provide --payload.");
        console.log(
          JSON.stringify(
            {
              delivered: false,
              ...createPrivateDispatchRequest(
                readInput(file(values.payload, 16384).toString("utf8"), "Dispatch input"),
              ),
            },
            null,
            2,
          ),
        );
        break;
      default:
        throw new Error("Select prepare-input, store-handoff, review-handoff, upload-candidate, notify or dry-run.");
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Private synchronization failed.");
    process.exitCode = 1;
  }
}
