import { createHash, generateKeyPairSync, verify } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { candidateZip } from "../../tools/website-handoff/candidate-zip.ts";
import { mintInstallationToken } from "../../tools/website-handoff/github-app-auth.mjs";
import {
  describePrivateArtifact,
  readPrivateArtifact,
  storePrivateArtifact,
  validateArtifactReference,
} from "../../tools/website-handoff/private-artifacts.mjs";

const storageApi = "https://api.github.com/repos/abginlabs/artifacts";
const releaseId = 51;
const assetId = 68;
const scope = {
  kind: "handoff",
  sourceRepository: "abginlabs/abgin",
  sourceRepositoryId: 1480513076,
  runId: "12345",
  runAttempt: 2,
  contextId: "candidate",
};
const token = "local-test-token";
const bytes = candidateZip(new Map([["website-handoff.json", Buffer.from("sample")]]));
const digest = createHash("sha256").update(bytes).digest("hex");
const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

function storage({
  upload = "success",
  direct = true,
  expiredRedirects = 0,
  hostingUrl = "https://release-assets.githubusercontent.com/private?local_signature=test",
  repository = {},
} = {}) {
  const state = { assets: [], bytes, posts: 0, downloads: 0, signedRequests: 0 };
  const fetcher = vi.fn(async (location, options) => {
    expect(options.redirect).toBe("manual");
    expect(options.credentials).toBe("omit");
    expect(options.signal.aborted).toBe(false);
    if (location === hostingUrl) {
      state.signedRequests++;
      expect(Object.keys(options.headers)).toEqual(["Accept-Encoding"]);
      return state.signedRequests <= expiredRedirects ? new Response("", { status: 403 }) : new Response(state.bytes);
    }
    expect(options.headers.Authorization).toBe(`Bearer ${token}`);
    if (location === storageApi) {
      return json({
        id: 1480541331,
        full_name: "abginlabs/artifacts",
        private: true,
        visibility: "private",
        owner: { id: 361495394 },
        ...repository,
      });
    }
    if (location === `${storageApi}/releases/${releaseId}/assets?per_page=100&page=1`) {
      return json(state.assets);
    }
    if (location.startsWith("https://uploads.github.com")) {
      const url = new URL(location);
      state.posts++;
      expect(url.pathname).toBe("/repos/abginlabs/artifacts/releases/51/assets");
      expect(options.method).toBe("POST");
      expect(options.headers["Content-Type"]).toBe("application/zip");
      expect(options.headers["Content-Length"]).toBe(String(bytes.length));
      expect(options.body).toEqual(bytes);
      const asset = {
        id: assetId,
        name: url.searchParams.get("name"),
        label: url.searchParams.get("label"),
        state: upload === "placeholder" ? "starter" : "uploaded",
        url: `${storageApi}/releases/assets/${assetId}`,
        size: bytes.length,
        digest: `sha256:${digest}`,
      };
      state.assets.push(asset);
      if (upload === "interrupted") throw new Error("A lost upload response may contain a private URL.");
      return json(asset, upload === "placeholder" ? 502 : 201);
    }
    if (location === `${storageApi}/releases/assets/${assetId}`) {
      state.downloads++;
      expect(options.headers.Accept).toBe("application/octet-stream");
      return direct
        ? new Response(state.bytes)
        : new Response(null, { status: 302, headers: { location: hostingUrl } });
    }
    return new Response("", { status: 404 });
  });
  return {
    fetcher,
    state,
    store: (other = {}) => storePrivateArtifact({ token, releaseId, scope, bytes, fetcher, ...other }),
    read: (reference) => readPrivateArtifact({ token, reference, fetcher }),
    describe: (other = {}) => describePrivateArtifact({ token, releaseId, assetId, fetcher, ...other }),
  };
}

describe("private Release assets", () => {
  it("binds bytes to the private repository, exact release, asset and source workflow", async () => {
    const repository = storage();
    const reference = await repository.store();
    expect(reference).toEqual({
      schemaVersion: 1,
      ...scope,
      sha256: digest,
      bytes: bytes.length,
      storageRepository: "abginlabs/artifacts",
      storageRepositoryId: 1480541331,
      releaseId,
      assetId,
    });
    expect(repository.state.assets[0]).toMatchObject({
      name: expect.stringMatching(new RegExp(`^abgin-handoff-[a-f0-9]{64}-${digest}\\.zip$`)),
      label: "abgin-v1:handoff:1480513076:12345:2:candidate",
    });
    expect(await repository.describe()).toEqual(reference);
    expect(await repository.read(reference)).toEqual(bytes);
    expect(await repository.store()).toEqual(reference);
    expect(repository.state.posts).toBe(1);
  });

  it("supports the sealed candidate with no workflow and binds proposal and retained bytes to exact runs", async () => {
    for (const [kind, repo, repoId] of [
      ["candidate", "abginlabs/abgin", 1480513076],
      ["proposal", "abginlabs/website", 1480514377],
      ["retained-publication", "abginlabs/abgin", 1480513076],
    ]) {
      const repository = storage();
      const source = {
        ...scope,
        kind,
        sourceRepository: repo,
        sourceRepositoryId: repoId,
        ...(kind === "candidate" ? { runId: null, runAttempt: null } : {}),
      };
      const reference = await repository.store({ scope: source });
      expect(await repository.describe()).toEqual(reference);
      expect(await repository.read(reference)).toEqual(bytes);
      expect(reference).toMatchObject(source);
    }
  });

  it("recovers a lost upload response without uploading twice", async () => {
    const repository = storage({ upload: "interrupted" });
    expect((await repository.store()).assetId).toBe(assetId);
    expect(repository.state.posts).toBe(1);
  });

  it("stops at a starter placeholder without deleting or replacing it", async () => {
    const repository = storage({ upload: "placeholder" });
    await expect(repository.store()).rejects.toThrow("upload is incomplete");
    expect(repository.state.posts).toBe(1);
    expect(repository.fetcher.mock.calls.some(([, request]) => request.method === "DELETE")).toBe(false);
  });

  it("reissues an expired private redirect without forwarding a token", async () => {
    const repository = storage({ direct: false, expiredRedirects: 1 });
    const reference = await repository.store();
    expect(await repository.read(reference)).toEqual(bytes);
    expect(repository.state.signedRequests).toBe(3);
  });

  it("blocks an unexpected download host without requesting it", async () => {
    const host = "https://download.invalid/archive.zip?private-signature=test";
    const repository = storage({ direct: false, hostingUrl: host });
    await expect(repository.store()).rejects.toThrow("unsupported private asset download host");
    expect(repository.state.signedRequests).toBe(0);
    expect(repository.fetcher.mock.calls.some(([url]) => url === host)).toBe(false);
  });

  it("fails closed for missing, replaced, wrong-size and corrupted private assets", async () => {
    const repository = storage();
    const reference = await repository.store();
    await expect(repository.describe({ releaseId: 52 })).rejects.toThrow("404");
    await expect(repository.read({ ...reference, runAttempt: 3 })).rejects.toThrow("differs from the approved");
    await expect(repository.read({ ...reference, bytes: bytes.length + 1 })).rejects.toThrow(
      "differs from the approved",
    );
    await expect(repository.read({ ...reference, sha256: "f".repeat(64) })).rejects.toThrow(
      "differs from the approved",
    );
    repository.state.assets[0].id = assetId + 1;
    await expect(repository.read(reference)).rejects.toThrow("missing from its approved release");
    repository.state.assets[0].id = assetId;
    repository.state.bytes = Buffer.from(bytes);
    repository.state.bytes[40] ^= 0xff;
    await expect(repository.read(reference)).rejects.toThrow("SHA-256 differs");
  });

  it("rejects unsafe ZIPs, unknown repositories, public storage and malformed references", async () => {
    const repository = storage({ repository: { private: false, visibility: "public" } });
    await expect(repository.store({ bytes: Buffer.from("unsafe archive") })).rejects.toThrow("invalid first entry");
    await expect(repository.store({ scope: { ...scope, sourceRepositoryId: 5 } })).rejects.toThrow(
      "official repository",
    );
    await expect(repository.store({ scope: { ...scope, runId: null, runAttempt: null } })).rejects.toThrow(
      "exact source workflow",
    );
    expect(repository.fetcher).not.toHaveBeenCalled();
    await expect(repository.store()).rejects.toThrow("expected private repository");
    expect(repository.state.posts).toBe(0);
    expect(() => validateArtifactReference({ ...scope, schemaVersion: 1, storageRepositoryId: 7 })).toThrow(
      "private artifact repository",
    );
  });
});

describe("scoped GitHub App authentication", () => {
  const pair = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const privateKey = pair.privateKey.export({ type: "pkcs8", format: "pem" });
  const now = () => Date.parse("2030-01-01T10:00:00Z");
  const expiresAt = "2030-01-01T11:00:00Z";
  const scopes = [
    ["artifactRead", 6023134, 188201923, 1480541331, { contents: "read" }],
    ["coreRead", 6023134, 188201923, 1480513076, { contents: "read", actions: "read" }],
    ["artifactWrite", 6023142, 188202023, 1480541331, { contents: "write" }],
    ["dispatch", 6023146, 188202064, 1480514377, { contents: "write" }],
    ["websiteDelivery", 6023149, 188202092, 1480514377, { contents: "write", pull_requests: "write" }],
  ];

  it.each(scopes)(
    "mints only the %s credential for its reviewed scope",
    async (purpose, app, installation, repo, permissions) => {
      const fetcher = vi.fn(async (url, request) => {
        expect(url).toBe(`https://api.github.com/app/installations/${installation}/access_tokens`);
        expect(request.method).toBe("POST");
        expect(request.redirect).toBe("manual");
        const [header, claims, signature] = request.headers.Authorization.slice(7).split(".");
        expect(JSON.parse(Buffer.from(header, "base64url").toString())).toEqual({ alg: "RS256", typ: "JWT" });
        expect(JSON.parse(Buffer.from(claims, "base64url").toString())).toEqual({
          iss: String(app),
          iat: now() / 1000 - 60,
          exp: now() / 1000 + 540,
        });
        expect(
          verify("RSA-SHA256", Buffer.from(`${header}.${claims}`), pair.publicKey, Buffer.from(signature, "base64url")),
        ).toBe(true);
        expect(JSON.parse(request.body)).toEqual({ repository_ids: [repo], permissions });
        return json(
          {
            token,
            expires_at: expiresAt,
            repository_selection: "selected",
            repositories: [{ id: repo }],
            permissions: { ...permissions, metadata: "read" },
          },
          201,
        );
      });
      expect(await mintInstallationToken({ purpose, privateKey, fetcher, now })).toEqual({ token, expiresAt });
      expect(fetcher).toHaveBeenCalledTimes(1);
    },
  );

  it("fails closed on incorrect scopes, expiry and secret-bearing server errors", async () => {
    const base = { purpose: "artifactRead", privateKey, now };
    for (const extra of [
      { repositories: [{ id: 5 }] },
      { repository_selection: "all" },
      { expires_at: "2030-01-01T09:00:00Z" },
      { permissions: { contents: "read", actions: "write" } },
    ]) {
      const fetcher = async () =>
        json({ token, expires_at: expiresAt, permissions: { contents: "read" }, ...extra }, 201);
      await expect(mintInstallationToken({ ...base, fetcher })).rejects.toThrow("scope or expiry");
    }
    const fetcher = async () => new Response("mock credential in response", { status: 403 });
    await expect(mintInstallationToken({ ...base, fetcher })).rejects.toThrow(
      "The artifactRead GitHub App could not issue a scoped credential (403).",
    );
    await expect(mintInstallationToken({ ...base, privateKey: "not a PEM", fetcher })).rejects.toThrow(
      "not a supported RSA private key",
    );
  });
});
