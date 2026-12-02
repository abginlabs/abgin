const sourceRepository = "mrezdev/abgin";
const targetRepository = "mrezdev/abgin-website";
const endpoint = `https://api.github.com/repos/${targetRepository}/dispatches`;
const eventType = "abgin-website-handoff";
const sha256 = /^[a-f0-9]{64}$/;
const gitCommit = /^[a-f0-9]{40}$/;
const githubId = /^[1-9][0-9]{0,19}$/;
const version = /^(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)(?:-[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/;
const payloadFields = [
  "schemaVersion",
  "handoffId",
  "mode",
  "sourceRepository",
  "sourceRunId",
  "manifestDigest",
  "artifactReference",
  "frameworkVersion",
  "packageRevision",
  "documentationRevision",
] as const;

function record(value: unknown, fields: readonly string[], label: string): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error(`${label} must be a JSON object.`);
  }
  const keys = Object.keys(value);
  if (keys.length !== fields.length || !fields.every((field) => Object.hasOwn(value, field))) {
    throw new Error(`${label} has missing or unexpected fields.`);
  }
  return value as Record<string, unknown>;
}

function identifier(value: unknown, pattern: RegExp, label: string) {
  if (typeof value !== "string" || value.length > 80 || !pattern.test(value) || value.trim() !== value) {
    throw new Error(`${label} is invalid.`);
  }
  return value;
}

export function validateDispatchPayload(value: unknown) {
  const payload = record(value, payloadFields, "Dispatch payload");
  if (payload["schemaVersion"] !== 1) throw new Error("Unsupported dispatch schema version.");
  const mode = payload["mode"];
  if (mode !== "documentation" && mode !== "release") {
    throw new Error("Unsupported handoff mode.");
  }
  if (payload["sourceRepository"] !== sourceRepository) {
    throw new Error("The dispatch must originate from the Abgin Core repository.");
  }
  const artifact = record(payload["artifactReference"], ["id", "sha256"], "Artifact reference");
  const frameworkVersion = identifier(payload["frameworkVersion"], version, "Framework version");
  const prerelease = frameworkVersion.slice(frameworkVersion.indexOf("-") + 1);
  if (frameworkVersion.includes("-") && prerelease.split(".").some((part) => /^0[0-9]+$/.test(part))) {
    throw new Error("Framework version is invalid.");
  }
  return {
    schemaVersion: 1 as const,
    handoffId: identifier(payload["handoffId"], sha256, "Handoff ID"),
    mode,
    sourceRepository,
    sourceRunId: identifier(payload["sourceRunId"], githubId, "Source run ID"),
    manifestDigest: identifier(payload["manifestDigest"], sha256, "Manifest digest"),
    artifactReference: {
      id: identifier(artifact["id"], githubId, "Artifact ID"),
      sha256: identifier(artifact["sha256"], sha256, "Artifact digest"),
    },
    frameworkVersion,
    packageRevision: identifier(payload["packageRevision"], gitCommit, "Package revision"),
    documentationRevision: identifier(payload["documentationRevision"], gitCommit, "Documentation revision"),
  };
}

interface DispatchManifest {
  schemaVersion: number;
  handoffId: string;
  mode: string;
  sourceRepository: string;
  targetRepository: string;
  frameworkVersion: string;
  packageSource: { revision: string };
  documentation: { proposed: { revision: string } };
}

export function buildDispatchPayload(
  manifest: DispatchManifest,
  manifestDigest: string,
  artifact: { sourceRunId: string; id: string; sha256: string },
) {
  if (manifest.targetRepository !== targetRepository) {
    throw new Error("The dispatch destination must be the Abgin Website repository.");
  }
  if (manifest.schemaVersion !== 1 && manifest.schemaVersion !== 2) {
    throw new Error("Unsupported handoff manifest schema version.");
  }
  return validateDispatchPayload({
    schemaVersion: 1,
    handoffId: manifest.handoffId,
    mode: manifest.mode,
    sourceRepository: manifest.sourceRepository,
    sourceRunId: artifact.sourceRunId,
    manifestDigest,
    artifactReference: { id: artifact.id, sha256: artifact.sha256 },
    frameworkVersion: manifest.frameworkVersion,
    packageRevision: manifest.packageSource.revision,
    documentationRevision: manifest.documentation.proposed.revision,
  });
}

export function createDispatchRequest(value: unknown) {
  return {
    method: "POST" as const,
    url: endpoint,
    headers: {
      Accept: "application/vnd.github+json",
      "Content-Type": "application/json",
      "X-GitHub-Api-Version": "2026-03-10",
    },
    body: { event_type: eventType, client_payload: validateDispatchPayload(value) },
  };
}

type MockTransport = (request: ReturnType<typeof createDispatchRequest>) => Promise<number>;

export async function rehearseDispatch(payload: unknown, mockTransport: MockTransport) {
  const request = createDispatchRequest(payload);
  let status: number;
  try {
    status = await mockTransport(request);
  } catch {
    throw new Error("The mock dispatch transport failed.");
  }
  if (status !== 204) throw new Error(`The mock dispatch returned HTTP ${status}.`);
  return { status, transport: "mock", delivered: false } as const;
}
