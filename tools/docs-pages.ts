// The pages of the documentation (docs/pages), and the version each one is written for.
//
// A page names the version it is written for in `since`, and serves every later version until it changes. The website
// keeps the pages it has, and takes only what is newer from each release. So `since` has to be right, and nobody
// should have to think of it: this tool compares every page with the last release and writes it.
//
//   node tools/docs-pages.ts write            after a change: sets `since`, and writes docs/pages/index.json
//   node tools/docs-pages.ts check            fails when `write` would change something
//   node tools/docs-pages.ts build <folder>   writes every page as data, for the website
//   node tools/docs-pages.ts notes <version>  prints the changelog of a version, for its release on GitHub
//
// The changelog of the website comes with the pages, from docs/pages/releases (tools/page-releases.ts).
//
// It needs nothing but Node.js, so the website can run it in a fresh checkout.

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import type { Page } from "../docs/pages/kit/page.ts";
import type { Release as Notes } from "../docs/pages/kit/release.ts";
import { iconsIn } from "../docs/pages/kit/read.ts";
import {
  addedIn,
  codeOf,
  comingIn,
  pageOf,
  type PageMap,
  readReleases,
  releaseData,
  releaseText,
  withDate,
  withoutLine,
} from "./page-releases.ts";

const root = fileURLToPath(new URL("../", import.meta.url));
export const folder = join(root, "docs", "pages");
export const releasesFolder = join(folder, "releases");
const indexPath = "docs/pages/index.json";

/** A page that is newer than the last release says so with this word, until a release gives it a number. */
export const next = "next";

export interface Index {
  /** Changes when the website has to learn something new to read the pages. */
  format: 1;
  /** `first` is the version that brought the page, and `since` the one it is written for now. */
  pages: Record<string, { since: string; hash: string; first?: string }>;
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

/** The version that brought a page. A release from before this was noted had only pages that were new in `since`. */
export function firstOf(id: string, since: string, last?: Release, written?: Index) {
  const before = last?.index?.pages[id];
  const first = before ? (before.first ?? before.since) : last?.index ? since : (written?.pages[id]?.first ?? since);
  if (first !== next) return first;
  return before ? last.version : since;
}

const git = (...options: string[]) =>
  execFileSync("git", options, {
    cwd: root,
    encoding: "utf8",
    maxBuffer: 2 ** 26,
    stdio: ["ignore", "pipe", "ignore"],
  });

/** The tags of this repository tell which release was the last one, and what its pages were. */
function lastRelease(): Release {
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

const writtenIndex = () =>
  existsSync(join(root, indexPath)) ? (JSON.parse(readFileSync(join(root, indexPath), "utf8")) as Index) : undefined;

/** The number of the coming release, once its changelog has one. A page that changes after that gets it at once. */
function numbered(last?: Release) {
  if (!last) return undefined;
  const names = readdirSync(releasesFolder).map((name) => name.replace(/\.ts$/, ""));
  return names.find((name) => release.test(name) && newer(name, last.version));
}

function makeIndex(files: readonly PageFile[], last?: Release): Index {
  const written = writtenIndex();
  const number = numbered(last);
  const pages = files.map(({ id, page, demo }) => {
    const hash = hashOf({ page, demo });
    const told = sinceOf(id, { since: page.since, hash }, last);
    const since = told === next && number ? number : told;
    return [id, { since, hash, first: firstOf(id, since, last, written) }] as const;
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

/** The components that changed since the last release, by the name of their page. */
function changedPages({ version }: Release, ids: ReadonlySet<string>, partOf: PageMap["partOf"]) {
  const tag = `v${version}`;
  const paths = git("diff", "--name-only", "--diff-filter=M", tag, "--", "packages").split("\n").filter(Boolean);
  return paths.flatMap((path) => {
    const id = pageOf(path, ids, partOf);
    if (!id || codeOf(git("show", `${tag}:${path}`)) === codeOf(readFileSync(join(root, path), "utf8"))) return [];
    return [id];
  });
}

const readMap = () => JSON.parse(readFileSync(join(folder, "map.json"), "utf8")) as PageMap;

/** The new pages of a version. */
const newIn = ({ pages }: Index, version: string) =>
  new Set(Object.keys(pages).filter((id) => pages[id]!.first === version));

/** What changed since the last release and has no line in the changelog yet. */
async function missingLines(index: Index, last: Release) {
  const releases = await readReleases(releasesFolder);
  const coming = [...releases.keys()].find((name) => name === next || newer(name, last.version));
  const ids = new Set(Object.keys(index.pages));
  const added = new Set([...newIn(index, next), ...(coming ? newIn(index, coming) : [])]);
  const missing = withoutLine(changedPages(last, ids, readMap().partOf), releases.get(coming ?? next), added);
  return { missing, file: `docs/pages/releases/${coming ?? next}.ts` };
}

/** The changelog of the coming version gets its number and its day. */
function stampNotes(version: string) {
  const coming = comingIn(releasesFolder);
  const path = join(releasesFolder, `${version}.ts`);
  if (!coming) {
    assert(existsSync(path), `Write docs/pages/releases/next.ts first. It says what ${version} brings.`);
    return [];
  }
  assert(!existsSync(path), `docs/pages/releases has both next.ts and ${version}.ts. Put their lines together.`);
  writeFileSync(coming.path, withDate(coming.source, new Date().toISOString().slice(0, 10)));
  renameSync(coming.path, path);
  return [nameOf(path)];
}

/** Gives every new or changed page, and the changelog, the number of the release that brings them. Called by `release:version`. */
export async function stampPages(version: string) {
  if (!release.test(version)) return [];
  const notes = stampNotes(version);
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
  if (wanted.size === 0) return notes;
  wanted.set(join(root, indexPath), asJson(makeIndex(stamped)));
  for (const [path, text] of wanted) writeFileSync(path, text);
  return [...notes, ...[...wanted.keys()].map(nameOf)];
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

const dataOf = (version: string, notes: Notes, index: Index) =>
  releaseData(notes, addedIn(newIn(index, version), readMap()));

/** The changelog of a version, with links into the documents of its tag. */
async function printNotes(version: string) {
  const notes = (await readReleases(releasesFolder)).get(version);
  assert(notes, `There is no docs/pages/releases/${version}.ts.`);
  const files = await readPages();
  const pages = new Map(files.map(({ id, page }) => [id, page]));
  const tag = version === next ? "main" : `v${version}`;
  const text = releaseText(
    dataOf(version, notes, makeIndex(files)),
    (id) => pages.get(id)?.title ?? id,
    (id) => `https://github.com/abginlabs/abgin/blob/${tag}/${pages.get(id)?.source ?? `docs/components/${id}.md`}`,
  );
  console.log(text);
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
  mkdirSync(join(target, "changelog"), { recursive: true });
  for (const [name, notes] of await readReleases(releasesFolder))
    writeFileSync(join(target, "changelog", `${name}.json`), asJson(dataOf(name, notes, index)));
  writeFileSync(join(target, "index.json"), asJson({ version, ...index }));
  console.log(`${String(files.length)} pages of Abgin ${version} are in ${target}.`);
}

async function run([action, target, ...extra]: string[]) {
  if (action === "build" && target && extra.length === 0) return build(target);
  if (action === "notes" && target && extra.length === 0) return printNotes(target);
  assert(
    (action === "write" || action === "check") && !target,
    "Usage: node tools/docs-pages.ts write | check | build <folder> | notes <version>",
  );
  const files = await readPages();
  const last = lastRelease();
  const index = makeIndex(files, last);
  const wanted = changes(files, index);
  const { missing, file } = await missingLines(index, last);
  const names = [...wanted.keys()].map(nameOf).join("\n  ");
  if (action === "write") {
    for (const [path, text] of wanted) writeFileSync(path, text);
    console.log(wanted.size ? `Updated:\n  ${names}` : `All ${String(files.length)} pages are up to date.`);
  } else if (wanted.size) {
    console.error(`Run \`pnpm run docs:pages\` and commit what it changes in:\n  ${names}`);
    process.exitCode = 1;
  } else console.log(`All ${String(files.length)} pages name the right version.`);
  if (missing.length === 0) return;
  console.error(
    `These changed since ${last.version}, and the changelog doesn't say how: ${missing.join(", ")}.\n` +
      `Give each one a line in ${file}, or name it under \`quiet\` when it needs none.`,
  );
  if (action === "check") process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await run(process.argv.slice(2));
