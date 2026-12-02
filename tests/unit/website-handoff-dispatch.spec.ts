import { describe, expect, it, vi } from "vitest";
import { CORE_REPOSITORY, WEBSITE_REPOSITORY } from "../../tools/website-handoff/contract.ts";
import { buildDispatchPayload, createDispatchRequest, rehearseDispatch } from "../../tools/website-handoff/dispatch.ts";

const payload = Object.freeze({
  schemaVersion: 1,
  handoffId: "a".repeat(64),
  mode: "documentation",
  sourceRepository: CORE_REPOSITORY,
  sourceRunId: "1000",
  manifestDigest: "b".repeat(64),
  artifactReference: { id: "2000", sha256: "c".repeat(64) },
  frameworkVersion: "0.1.0",
  packageRevision: "d".repeat(40),
  documentationRevision: "e".repeat(40),
});

describe("Website handoff dispatch", () => {
  it("constructs a stable credential-free dry run for the approved destination", () => {
    const fetch = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("network blocked"));
    try {
      const request = createDispatchRequest(payload);
      expect(request).toEqual(createDispatchRequest(payload));
      expect(request.method).toBe("POST");
      expect(request.url).toBe("https://api.github.com/repos/abginlabs/website/dispatches");
      expect(request.body).toEqual({ event_type: "abgin-website-handoff", client_payload: payload });
      expect(request.headers).not.toHaveProperty("Authorization");
      expect(fetch).not.toHaveBeenCalled();
    } finally {
      fetch.mockRestore();
    }
  });

  it("preserves an explicit future prerelease mode without inferring it from the version", () => {
    const frameworkVersion = "0.2.0-beta.1";
    for (const mode of ["documentation", "release"]) {
      const { client_payload } = createDispatchRequest({ ...payload, frameworkVersion, mode }).body;
      expect(client_payload.mode).toBe(mode);
      expect(client_payload.frameworkVersion).toBe(frameworkVersion);
    }
  });

  it("projects the verified manifest and rejects a different destination", () => {
    const manifest = {
      schemaVersion: payload.schemaVersion,
      handoffId: payload.handoffId,
      mode: payload.mode,
      sourceRepository: payload.sourceRepository,
      targetRepository: WEBSITE_REPOSITORY,
      frameworkVersion: payload.frameworkVersion,
      packageSource: { revision: payload.packageRevision },
      documentation: { proposed: { revision: payload.documentationRevision } },
      approval: { reference: "A verified record remains in the artifact." },
    };
    const artifact = { ...payload.artifactReference, sourceRunId: payload.sourceRunId };
    expect(buildDispatchPayload(manifest, payload.manifestDigest, artifact)).toEqual(payload);
    expect(() =>
      buildDispatchPayload({ ...manifest, targetRepository: "other/abgin-website" }, payload.manifestDigest, artifact),
    ).toThrow("destination");
  });

  it("uses the v1 envelope for a v2 documentation manifest", () => {
    const manifest = {
      schemaVersion: 2,
      handoffId: payload.handoffId,
      mode: payload.mode,
      sourceRepository: payload.sourceRepository,
      targetRepository: WEBSITE_REPOSITORY,
      frameworkVersion: "0.2.0-beta.1",
      packageSource: { revision: payload.packageRevision },
      documentation: { proposed: { revision: payload.documentationRevision }, maintenance: [] },
    };
    const artifact = { ...payload.artifactReference, sourceRunId: payload.sourceRunId };
    const event = buildDispatchPayload(manifest, payload.manifestDigest, artifact);
    expect(event).toEqual({ ...payload, frameworkVersion: manifest.frameworkVersion });
    expect(createDispatchRequest(event).body.event_type).toBe("abgin-website-handoff");
    expect(() => buildDispatchPayload({ ...manifest, schemaVersion: 3 }, payload.manifestDigest, artifact)).toThrow(
      "Unsupported handoff manifest schema version.",
    );
  });

  it.each([
    ["unsupported schema", { schemaVersion: 2 }],
    ["unsupported mode", { mode: "main" }],
    ["wrong source", { sourceRepository: "other/abgin" }],
    ["legacy source", { sourceRepository: "mrezdev/abgin" }],
    ["injected destination", { targetRepository: "other/site" }],
    ["untrusted URL", { artifactReference: { url: "https://example.invalid/artifact" } }],
    ["unsigned manifest", { manifestDigest: "a" }],
    ["invalid source ID", { sourceRunId: "0" }],
    ["numeric artifact ID", { artifactReference: { ...payload.artifactReference, id: 5 } }],
    ["noncanonical hash", { handoffId: "A".repeat(64) }],
    ["malformed revision", { packageRevision: "latest" }],
    ["multiline commit", { documentationRevision: "e".repeat(40) + "\n" }],
    ["invalid prerelease", { frameworkVersion: "0.2.0-beta.01" }],
    ["unexpected command", { command: "$(id)" }],
    ["caller-declared approval", { approved: true }],
  ])("rejects %s", (_description, change) => {
    expect(() => createDispatchRequest({ ...payload, ...change })).toThrow();
  });

  it("rehearses the expected mock response once", async () => {
    const transport = vi.fn().mockResolvedValue(204);
    await expect(rehearseDispatch(payload, transport)).resolves.toEqual({
      status: 204,
      transport: "mock",
      delivered: false,
    });
    expect(transport).toHaveBeenCalledExactlyOnceWith(createDispatchRequest(payload));
  });

  it("propagates mock transport failures and keeps invalid requests out of the transport", async () => {
    const transport = vi.fn().mockResolvedValue(503);
    await expect(rehearseDispatch({ ...payload, mode: "push" }, transport)).rejects.toThrow("mode");
    expect(transport).not.toHaveBeenCalled();
    await expect(rehearseDispatch(payload, transport)).rejects.toThrow("HTTP 503");
    transport.mockRejectedValueOnce(new Error("mock transport detail"));
    await expect(rehearseDispatch(payload, transport)).rejects.toThrow("The mock dispatch transport failed.");
    expect(transport).toHaveBeenCalledTimes(2);
  });
});
