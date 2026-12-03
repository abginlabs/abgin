import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { pathToFileURL } from "node:url";
import {
  createWebsitePublicationPayload,
  publicationReceiptFile,
  stableReleaseIdentity,
} from "../npm-release-receipt.ts";
import { WEBSITE_REPOSITORY } from "./contract.ts";
import { mintInstallationToken } from "./github-app-auth.mjs";
import { boundedRequest, discardResponse, githubApi, githubHeaders } from "./github-rest.mjs";

export async function sendWebsitePublication(payload, token, fetcher = fetch, pause = wait) {
  const url = `${githubApi}/repos/${WEBSITE_REPOSITORY}/dispatches`;
  const options = {
    method: "POST",
    headers: { ...githubHeaders(token), "Content-Type": "application/json" },
    body: JSON.stringify({ event_type: "abgin-npm-release", client_payload: payload }),
  };
  // Reuse the exact receipt on transient delivery errors. Website deduplicates the release identity.
  for (let attempt = 0; attempt < 3; attempt++) {
    const response = await boundedRequest(fetcher, url, options);
    const status = response?.status;
    const retryAfter = response?.headers.get("retry-after");
    await discardResponse(response);
    if (status === 204) return;
    if (status !== undefined && status !== 429 && status < 500) {
      throw new Error(`GitHub rejected the Website publication dispatch (HTTP ${status}).`);
    }
    const seconds = retryAfter ? Number(retryAfter) : 2 ** (attempt + 1);
    if (attempt === 2 || !Number.isSafeInteger(seconds) || seconds < 0 || seconds > 30) {
      const outcome = status === undefined ? "network error" : `HTTP ${status}`;
      throw new Error(
        `Website publication dispatch was not confirmed (${outcome}). Check the Website run before retrying.`,
      );
    }
    await pause(seconds * 1000);
  }
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const identity = stableReleaseIdentity();
  const receipt = readFileSync(new URL(`../../artifacts/verification/${publicationReceiptFile}`, import.meta.url));
  const payload = createWebsitePublicationPayload(receipt, identity);
  const { token } = await mintInstallationToken({
    purpose: "dispatch",
    privateKey: process.env.ABGIN_DISPATCHER_PRIVATE_KEY,
  });
  await sendWebsitePublication(payload, token);
  console.log(`GitHub accepted the Website publication dispatch for ${identity.tag}.`);
}
