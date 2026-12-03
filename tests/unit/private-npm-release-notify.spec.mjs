import { describe, expect, it, vi } from "vitest";
import { sendWebsitePublication } from "../../tools/website-handoff/npm-release-notify.mjs";

const payload = { schemaVersion: 1, runId: 1024, runAttempt: 2, sha256: "1".repeat(64), receiptJson: "{}\n" };

describe("public npm release dispatch", () => {
  it("retries transient outcomes with the same exact receipt on the fixed Website route", async () => {
    const fetcher = vi
      .fn()
      .mockRejectedValueOnce(new Error("network error"))
      .mockResolvedValueOnce(new Response(null, { status: 429, headers: { "Retry-After": "3" } }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    const pause = vi.fn();
    await sendWebsitePublication(payload, "scoped-token", fetcher, pause);
    expect(pause.mock.calls).toEqual([[2000], [3000]]);
    for (const [url, options] of fetcher.mock.calls) {
      expect(url).toBe("https://api.github.com/repos/abginlabs/website/dispatches");
      expect(options).toMatchObject({ method: "POST", redirect: "manual", credentials: "omit" });
      expect(JSON.parse(options.body)).toEqual({ event_type: "abgin-npm-release", client_payload: payload });
    }
  });

  it("bounds 5xx retry attempts and fails immediately on a rejected request", async () => {
    const down = vi.fn(async () => new Response(null, { status: 503 }));
    const pause = vi.fn();
    await expect(sendWebsitePublication(payload, "scoped-token", down, pause)).rejects.toThrow("HTTP 503");
    expect(down).toHaveBeenCalledTimes(3);
    expect(pause.mock.calls).toEqual([[2000], [4000]]);
    const denied = vi.fn(async () => new Response(null, { status: 403 }));
    await expect(sendWebsitePublication(payload, "scoped-token", denied, pause)).rejects.toThrow("HTTP 403");
    expect(denied).toHaveBeenCalledTimes(1);
  });
});
