import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { stampPages } from "./docs-pages.ts";
import { releasePackages } from "./release-packages.ts";
import { versionPattern } from "./website-handoff/contract.ts";

const root = fileURLToPath(new URL("../", import.meta.url));
const releaseNames = new Set<string>(releasePackages.map(({ name }) => name));
const dependencyFields = ["dependencies", "devDependencies", "optionalDependencies", "peerDependencies"];

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function readManifest(path: string) {
  const source = readFileSync(path, "utf8");
  const manifest: unknown = JSON.parse(source);
  assert(isRecord(manifest), `${path} must contain a package manifest.`);
  return { path, source, manifest };
}

function updateExamplePins(manifest: Record<string, unknown>, version: string, path: string) {
  let changed = false;
  for (const field of dependencyFields) {
    const dependencies = manifest[field];
    if (dependencies === undefined) continue;
    assert(isRecord(dependencies), `${path} has an invalid ${field} field.`);
    for (const [name, pin] of Object.entries(dependencies)) {
      if (!releaseNames.has(name)) continue;
      assert(typeof pin === "string", `${path} has an invalid dependency specifier for ${name}.`);
      if (!versionPattern.test(pin.replace(/^v/, "")) || pin === version) continue;
      dependencies[name] = version;
      changed = true;
    }
  }
  return changed;
}

function updatedContents({ source, manifest }: ReturnType<typeof readManifest>) {
  const indent = /^[ \t]+(?=")/m.exec(source)?.[0] ?? "";
  const newline = source.includes("\r\n") ? "\r\n" : "\n";
  const ending = /\r?\n$/.exec(source)?.[0] ?? "";
  return JSON.stringify(manifest, null, indent).replaceAll("\n", newline) + ending;
}

function updateInstallationPins(source: string, version: string) {
  const publicPins = [/(?<=https:\/\/cdn\.jsdelivr\.net\/npm\/@abgin\/abgin@)[^/\s]+(?=\/dist\/css\/standard\.css")/g];
  let contents = source;
  for (const pattern of publicPins) {
    const matches = [...contents.matchAll(pattern)];
    assert(
      matches.length === 1 && versionPattern.test(matches[0]![0]),
      "Invalid public version pin in docs/INSTALLATION.md.",
    );
    contents = contents.replaceAll(pattern, version);
  }
  return contents;
}

/** What the MCP registry shows about @abgin/mcp says the version twice: its own, and that of the package on npm. */
function updateRegistryListing(source: string, version: string) {
  const pattern = /(?<="version": ")[^"]+(?=")/g;
  const matches = [...source.matchAll(pattern)];
  assert(
    matches.length === 2 && matches.every(([pin]) => versionPattern.test(pin)),
    "Invalid version in packages/mcp/server.json.",
  );
  return source.replaceAll(pattern, version);
}

const [argument, ...extra] = process.argv.slice(2);
assert(argument && extra.length === 0, "Usage: node tools/set-release-version.ts <version>");
const version = argument.replace(/^v/, "");
assert(versionPattern.test(version), `Invalid release version: ${argument}`);

const changes = [];
for (const { directory, name } of releasePackages) {
  const update = readManifest(join(root, "packages", directory, "package.json"));
  assert.equal(update.manifest["name"], name, `Unexpected release package in ${update.path}.`);
  const current = update.manifest["version"];
  assert(typeof current === "string" && versionPattern.test(current), `Invalid package version in ${update.path}.`);
  if (current === version) continue;
  update.manifest["version"] = version;
  changes.push(update);
}

const examples = join(root, "examples");
const directories = readdirSync(examples, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map(({ name }) => name)
  .sort();
const exampleManifests = [
  ...directories.map((directory) => join(examples, directory, "package.json")).filter((path) => existsSync(path)),
  join(examples, "documentation", "quick-start", "package.json"),
];
for (const path of exampleManifests) {
  const update = readManifest(path);
  if (updateExamplePins(update.manifest, version, path)) changes.push(update);
}

// Validate and prepare every change before writing any file.
const writes = changes.map((update) => ({ path: update.path, contents: updatedContents(update) }));
const guidePath = join(root, "docs", "INSTALLATION.md");
const guide = readFileSync(guidePath, "utf8");
const updatedGuide = updateInstallationPins(guide, version);
const listingPath = join(root, "packages", "mcp", "server.json");
const listing = readFileSync(listingPath, "utf8");
const updatedListing = updateRegistryListing(listing, version);
for (const { path, contents } of writes) writeFileSync(path, contents);
console.log(`Abgin release version ${version}: updated ${writes.length} manifests.`);
if (guide !== updatedGuide) {
  writeFileSync(guidePath, updatedGuide);
  console.log("Updated the public installation guide pins.");
}
if (listing !== updatedListing) {
  writeFileSync(listingPath, updatedListing);
  console.log("Updated the listing for the MCP registry.");
}
const stamped = await stampPages(version);
if (stamped.length) console.log(`Gave ${version} to the new and changed pages:\n  ${stamped.join("\n  ")}`);
