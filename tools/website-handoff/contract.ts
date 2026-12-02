import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

export const CORE_REPOSITORY = "abginlabs/abgin";
export const CORE_REPOSITORY_ID = 1480513076;
export const WEBSITE_REPOSITORY = "abginlabs/website";
export const WEBSITE_REPOSITORY_ID = 1480514377;
export const PACKAGE_NAMES = [
  "@abgin/core",
  "@abgin/css",
  "@abgin/ui",
  "@abgin/glass",
  "@abgin/tailwind",
  "abgin",
] as const;
export type PackageName = (typeof PACKAGE_NAMES)[number];
export type Mode = "documentation" | "release";
export type ReleaseStatus = "candidate" | "stable" | "prerelease";
export interface SourceIdentity {
  revision: string;
  tree: string;
}

export const gitHash = /^[a-f0-9]{40}$/;
export const sha256Pattern = /^[a-f0-9]{64}$/;
export const sha512Pattern = /^[a-f0-9]{128}$/;
export const approvalId = /^[a-z0-9]+(?:[.-][a-z0-9]+)*$/;
export const websiteContextId = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
export const reviewReference = /^[a-zA-Z0-9][a-zA-Z0-9._:/-]{1,179}$/;
export const versionPattern =
  /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*))*)?$/;

export function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

export function sha256(bytes: Buffer | string) {
  return createHash("sha256").update(bytes).digest("hex");
}

export function field(value: unknown, pattern: RegExp, label: string): string {
  assert(typeof value === "string" && pattern.test(value), `Invalid ${label}.`);
  return value;
}

export function exactObject(value: unknown, fields: readonly string[], label: string) {
  assert(value !== null && typeof value === "object" && !Array.isArray(value), `Invalid ${label}.`);
  const record = value as Record<string, unknown>;
  assert(
    Object.keys(record).length === fields.length && fields.every((key) => Object.hasOwn(record, key)),
    `Unexpected or missing fields in ${label}.`,
  );
  return record;
}

export function isSafePath(path: unknown): path is string {
  return (
    typeof path === "string" &&
    path.length <= 240 &&
    path
      .split("/")
      .every(
        (part) =>
          /^[\w+-][\w+.-]*$/.test(part) &&
          !part.endsWith(".") &&
          !/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(part),
      )
  );
}

export function sourceIdentity(value: unknown, label: string): SourceIdentity {
  const record = exactObject(value, ["revision", "tree"], label);
  return {
    revision: field(record["revision"], gitHash, label + " revision"),
    tree: field(record["tree"], gitHash, label + " tree"),
  };
}

export function readJson(path: string): unknown {
  return JSON.parse(readFileSync(path, "utf8")) as unknown;
}

export function canonicalJson(value: unknown): string {
  return JSON.stringify(value, (_key, item: unknown) => {
    if (item === null || typeof item !== "object" || Array.isArray(item)) return item;
    return Object.fromEntries(
      Object.entries(item).sort(([first], [second]) => (first < second ? -1 : first > second ? 1 : 0)),
    );
  });
}

export function jsonBytes(value: unknown) {
  return Buffer.from(JSON.stringify(value, null, 2) + "\n");
}
