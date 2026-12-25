// The pages of the documentation (docs/pages), and the version each one is written for.
//
// A page names the version it is written for in `since`, and serves every later version until it changes. The website
// keeps the pages it has, and takes only what is newer from each release. So `since` has to be right, and nobody
// should have to think of it: this tool compares every page with the last release and writes it.
//
//   node tools/docs-pages.ts write            after a change: sets `since`, and writes docs/pages/index.json
//   node tools/docs-pages.ts check            fails when `write` would change something
//   node tools/docs-pages.ts build <folder>   writes every page as data, for the website
//
// It needs nothing but Node.js, so the website can run it in a fresh checkout.

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import type { Page } from "../docs/pages/kit/page.ts";
import { iconsIn } from "../docs/pages/kit/read.ts";

const root = fileURLToPath(new URL("../", import.meta.url));
export const folder = join(root, "docs", "pages");
const indexPath = "docs/pages/index.json";

/** A page that is newer than the last release says so with this word, until a release gives it a number. */
export const next = "next";

export interface Index {
  /** Changes when the website has to learn something new to read the pages. */
  format: 1;
  pages: Record<string, { since: string; hash: string }>;
}

export interface Release {
  version: string;
  /** What that release said about its pages. The releases before docs/pages existed have none. */
  index?: Index;
}

export interface PageFile {
  id: string;
  page: Page;
  /** The script of its samples, if it has one. */
  demo?: string | undefined;
}

const release = /^(\d+)\.(\d+)\.(\d+)$/;

/** Whether the first version comes after the second. Both are plain releases, such as `0.5.0`. */
export function newer(first: string, second: string) {
  const [one, two] = [first, second].map((version) => {
    const parts = release.exec(version);
    assert(parts, `${version} is not the number of a release.`);
    return parts.slice(1).map(Number);
  }) as [number[], number[]];
  const at = one.findIndex((part, index) => part !== two[index]);
  return at >= 0 && one[at]! > two[at]!;
}

const demoFile = (id: string) => join(folder, `${id}.demo.ts`);

/** Every page, in the order of the alphabet. */
export async function readPages(): Promise<PageFile[]> {
  const ids = readdirSync(folder)
    .filter((name) => name.endsWith(".ts") && !name.endsWith(".demo.ts"))
    .map((name) => name.slice(0, -".ts".length))
    .sort();
  return Promise.all(
    ids.map(async (id) => {
      const { page } = (await import(pathToFileURL(join(folder, `${id}.ts`)).href)) as { page?: Page };
      assert(page, `docs/pages/${id}.ts has no \`page\`.`);
      return { id, page, demo: existsSync(demoFile(id)) ? readFileSync(demoFile(id), "utf8") : undefined };
    }),
  );
}

/** Two pages with the same hash say the same. The version is left out, or a page would change by getting its number. */
export function hashOf({ page, demo = "" }: Omit<PageFile, "id">) {
  return createHash("sha256")
    .update(JSON.stringify({ ...page, since: undefined }))
    .update("\0")
    .update(demo.replaceAll("\r\n", "\n"))
    .digest("hex")
    .slice(0, 16);
}

/** The version a page has to name, seen from the last release. */
export function sinceOf(id: string, { since, hash }: Index["pages"][string], last?: Release) {
  // Before the first release with pages there is nothing to compare with.
  if (!last?.index) return since;
  const before = last.index.pages[id];
  if (before?.hash === hash) return before.since === next ? last.version : before.since;
  return since === next || newer(since, last.version) ? since : next;
}

/** The tags of this repository tell which release was the last one, and what its pages were. */
function lastRelease(): Release | undefined {
  const git = (...options: string[]) =>
    execFileSync("git", options, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  const [version] = git("tag", "--list", "v*")
    .split("\n")
    .map((tag) => tag.trim().slice(1))
    .filter((version) => release.test(version))
    .sort((a, b) => (newer(a, b) ? -1 : 1));
  if (!version) throw new Error("There is no tag of a release here. Get them with `git fetch --tags`.");
  if (!git("ls-tree", "--name-only", `v${version}`, indexPath).trim()) return { version };
  return { version, index: JSON.parse(git("show", `v${version}:${indexPath}`)) as Index };
}

const sinceLine = /^ {2}since: "([^"]*)",$/m;

/** The same file with another version in it. */
export function withSince(source: string, since: string) {
  assert(sinceLine.test(source), 'A page needs a line `  since: "next",`.');
  return source.replace(sinceLine, `  since: ${JSON.stringify(since)},`);
}

function makeIndex(files: readonly PageFile[], last?: Release): Index {
  const pages = files.map(({ id, page, demo }) => {
    const hash = hashOf({ page, demo });
    return [id, { since: sinceOf(id, { since: page.since, hash }, last), hash }] as const;
  });
  return { format: 1, pages: Object.fromEntries(pages) };
}

const asJson = (value: unknown) => JSON.stringify(value, null, 2) + "\n";

/** What `write` would change. Empty when everything is right. */
function changes(files: readonly PageFile[], index: Index) {
  const wanted = new Map<string, string>();
  for (const { id, page } of files) {
    const since = index.pages[id]!.since;
    const path = join(folder, `${id}.ts`);
    if (page.since !== since) wanted.set(path, withSince(readFileSync(path, "utf8"), since));
  }
  const path = join(root, indexPath);
  const text = asJson(index);
  if (!existsSync(path) || readFileSync(path, "utf8").replaceAll("\r\n", "\n") !== text) wanted.set(path, text);
  return wanted;
}

const nameOf = (path: string) => path.slice(root.length).replaceAll("\\", "/");

/** Gives every new or changed page the number of the release that brings it. Called by `release:version`. */
export async function stampPages(version: string) {
  if (!release.test(version)) return [];
  const files = await readPages();
  const stamped = files.map((file) =>
    file.page.since === next ? { ...file, page: { ...file.page, since: version } } : file,
  );
  const wanted = new Map(
    stamped
      .filter((file, index) => file !== files[index])
      .map(({ id }) => {
        const path = join(folder, `${id}.ts`);
        return [path, withSince(readFileSync(path, "utf8"), version)];
      }),
  );
  if (wanted.size === 0) return [];
  wanted.set(join(root, indexPath), asJson(makeIndex(stamped)));
  for (const [path, text] of wanted) writeFileSync(path, text);
  return [...wanted.keys()].map(nameOf);
}

/** The icons a page draws, so the page needs nothing else to be read. */
function iconsOf(page: Page) {
  const icons = JSON.parse(readFileSync(join(folder, "kit", "icons.json"), "utf8")) as Record<string, string>;
  return Object.fromEntries(
    [...iconsIn(JSON.stringify(page))].sort().map((name) => {
      assert(icons[name], `There is no icon ${name} in docs/pages/kit/icons.json.`);
      return [name, icons[name]];
    }),
  );
}

/** Every page as data. A page without a number yet keeps saying `next`, so nobody takes it for a released one. */
async function build(target: string) {
  const { version } = JSON.parse(readFileSync(join(root, "packages", "css", "package.json"), "utf8")) as {
    version: string;
  };
  const files = await readPages();
  const index = makeIndex(files);
  mkdirSync(target, { recursive: true });
  for (const { id, page, demo } of files) {
    writeFileSync(join(target, `${id}.json`), asJson({ ...page, icons: iconsOf(page) }));
    if (demo !== undefined) writeFileSync(join(target, `${id}.demo.js`), stripTypeScriptTypes(demo));
  }
  cpSync(join(folder, "pictures"), join(target, "pictures"), { recursive: true });
  cpSync(join(folder, "map.json"), join(target, "map.json"));
  writeFileSync(join(target, "index.json"), asJson({ version, ...index }));
  console.log(`${String(files.length)} pages of Abgin ${version} are in ${target}.`);
}

async function run([action, target, ...extra]: string[]) {
  if (action === "build" && target && extra.length === 0) return build(target);
  assert(
    (action === "write" || action === "check") && !target,
    "Usage: node tools/docs-pages.ts write | check | build <folder>",
  );
  const files = await readPages();
  const wanted = changes(files, makeIndex(files, lastRelease()));
  const names = [...wanted.keys()].map(nameOf).join("\n  ");
  if (action === "write") {
    for (const [path, text] of wanted) writeFileSync(path, text);
    console.log(wanted.size ? `Updated:\n  ${names}` : `All ${String(files.length)} pages are up to date.`);
  } else if (wanted.size) {
    console.error(`Run \`pnpm run docs:pages\` and commit what it changes in:\n  ${names}`);
    process.exitCode = 1;
  } else console.log(`All ${String(files.length)} pages name the right version.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await run(process.argv.slice(2));
