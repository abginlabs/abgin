import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  createPrivateDispatchRequest,
  readProtectedDispatch,
  sendPrivateDispatch,
  validatePrivateDispatchPayload,
  verifyPrivateHandoffRun,
} from "../../tools/website-handoff/private-dispatch.mjs";

const source = { id: 1480513076, full_name: "abginlabs/abgin" };
const coreRevision = "c".repeat(40);
const reference = {
  schemaVersion: 1,
  kind: "handoff",
  sha256: "a".repeat(64),
  bytes: 42,
  storageRepository: "abginlabs/artifacts",
  storageRepositoryId: 1480541331,
  releaseId: 35,
  assetId: 71,
  sourceRepository: source.full_name,
  sourceRepositoryId: source.id,
  runId: "12345",
  runAttempt: 2,
  contextId: "candidate",
};
const payload = {
  schemaVersion: 2,
  handoffId: "b".repeat(64),
  mode: "documentation",
  provenance: {
    sourceRepository: source.full_name,
    sourceRepositoryId: source.id,
    sourceRunId: reference.runId,
    sourceRunAttempt: reference.runAttempt,
    workflowId: 438123880,
    workflowRevision: coreRevision,
    approvalId: "button-docs",
    approvalSha256: "d".repeat(64),
  },
  manifestDigest: "e".repeat(64),
  artifactReference: reference,
  frameworkVersion: "0.1.0",
  packageRevision: "f".repeat(40),
  documentationRevision: "1".repeat(40),
};
const run = {
  id: 12345,
  run_attempt: 2,
  workflow_id: 438123880,
  path: ".github/workflows/website-handoff.yml@refs/heads/main",
  repository: source,
  head_repository: source,
  head_branch: "main",
  event: "workflow_dispatch",
  status: "completed",
  conclusion: "success",
  head_sha: coreRevision,
};

describe("private Core notification", () => {
  it("binds the reviewed bytes and uses the fixed production endpoint", async () => {
    const bytes = JSON.stringify(payload);
    const digest = createHash("sha256").update(bytes).digest("hex");
    const verified = readProtectedDispatch(bytes, digest);
    expect(verified).toEqual(payload);
    expect(() => readProtectedDispatch(bytes + "\n", digest)).toThrow(/independently configured/);
    expect(Object.keys(verified)).toHaveLength(9);
    const request = createPrivateDispatchRequest(verified);
    expect(request.url).toBe("https://api.github.com/repos/abginlabs/website/dispatches");
    await sendPrivateDispatch(verified, "test-credential", async (url, options) => {
      expect(url).toBe(request.url);
      expect(options.redirect).toBe("manual");
      expect(options.method).toBe("POST");
      expect(options.headers.Authorization).toBe("Bearer test-credential");
      expect(JSON.parse(options.body)).toEqual({
        event_type: "abgin-website-handoff",
        client_payload: payload,
      });
      return new Response(null, { status: 204 });
    });
  });

  it("authenticates the exact completed Core workflow attempt independently of the asset", async () => {
    const provenance = await verifyPrivateHandoffRun(reference, "test-reader", async (url) => {
      expect(url).toBe("https://api.github.com/repos/abginlabs/abgin/actions/runs/12345/attempts/2");
      return Response.json(run);
    });
    expect(provenance.workflowRevision).toBe(coreRevision);
    expect(provenance.sourceRunAttempt).toBe(2);
    for (const overrides of [
      { conclusion: "failure" },
      { run_attempt: 3 },
      { repository: { ...source, id: 2 } },
      { head_repository: { ...source, full_name: "unrelated/abgin" } },
      { workflow_id: 1 },
      { head_branch: "unreviewed" },
    ]) {
      await expect(
        verifyPrivateHandoffRun(reference, "test-reader", async () => Response.json({ ...run, ...overrides })),
      ).rejects.toThrow(/authorized successful/);
    }
  });

  it("rejects replaced source, run attempt, storage identity, and release dispatches", () => {
    for (const changed of [
      { ...payload, mode: "release" },
      { ...payload, provenance: { ...payload.provenance, sourceRepository: "mrezdev/abgin" } },
      { ...payload, provenance: { ...payload.provenance, sourceRunAttempt: 1 } },
      { ...payload, artifactReference: { ...reference, storageRepositoryId: 14 } },
      { ...payload, sourceRunAttempt: 2 },
    ]) {
      expect(() => validatePrivateDispatchPayload(changed)).toThrow();
    }
  });

  it("does not automatically repeat an ambiguous dispatch", async () => {
    let attempts = 0;
    await expect(
      sendPrivateDispatch(payload, "test-credential", async () => {
        attempts++;
        return new Response(null, { status: 503 });
      }),
    ).rejects.toThrow(/result is unknown/);
    expect(attempts).toBe(1);
  });
});
