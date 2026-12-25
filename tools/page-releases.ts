// The changelog of the website: docs/pages/releases has one small file for each version, and `next.ts` for the one to
// come. tools/docs-pages.ts reads them with the pages, so a release brings its own lines.
//
// New pages are found here, not written. What else changed is written by hand, and this file finds the components
// that changed and have no line yet.

import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import type { Page } from "../docs/pages/kit/page.ts";
import type { Change, Release } from "../docs/pages/kit/release.ts";

export interface PageMap {
  sections: { title: string; part: string; places: (string | [id: string, title: string])[] }[];
  partOf: Record<string, string>;
}

/** The release that is still to come says so with this word, as a page does. */
const next = "next";

const words = (text = "") => text.split(" ").filter(Boolean);

/** Every file of the changelog, by the version in its name. */
export async function readReleases(folder: string): Promise<Map<string, Release>> {
  if (!existsSync(folder)) return new Map();
  const names = readdirSync(folder).filter((name) => name.endsWith(".ts"));
  return new Map(
    await Promise.all(
      names.map(async (name) => {
        const { release } = (await import(pathToFileURL(join(folder, name)).href)) as { release?: Release };
        assert(release, `docs/pages/releases/${name} has no \`release\`.`);
        return [name.slice(0, -".ts".length), release] as const;
      }),
    ),
  );
}

/** New pages in the order of the sidebar. A group that is new as a whole is one: its first page, which is about all. */
export function addedIn(ids: ReadonlySet<string>, { sections }: PageMap) {
  return sections.flatMap(({ places }) => {
    const own = places.map((place) => (typeof place === "string" ? place : place[0]));
    const [first] = places;
    const whole = typeof first === "object" && first[1] === "Overview" && own.every((id) => ids.has(id));
    return whole ? own.slice(0, 1) : own.filter((id) => ids.has(id));
  });
}

/** The changelog of one version as data, for the website. */
export function releaseData({ date, lead, ...release }: Release, added: readonly string[]) {
  const pagesOf = (changes: readonly Change[] = []) => changes.map(([pages, text]) => ({ pages: words(pages), text }));
  return {
    date,
    lead,
    added: release.added ? words(release.added) : added,
    improved: pagesOf(release.improved),
    fixed: pagesOf(release.fixed),
    renamed: release.renamed ?? [],
  };
}

/** The same text for the release on GitHub. `linkOf` is the address of a page there. */
export function releaseText(
  data: ReturnType<typeof releaseData>,
  titleOf: (id: string) => string,
  linkOf: (id: string) => string,
) {
  const link = (id: string) => `[${titleOf(id)}](${linkOf(id)})`;
  const part = (title: string, lines: readonly string[]) =>
    lines.length ? [`## ${title}\n\n${lines.map((line) => `- ${line}`).join("\n")}`] : [];
  const changes = (list: typeof data.fixed) => list.map(({ pages, text }) => `${pages.map(link).join(", ")}: ${text}`);
  return [
    data.lead,
    ...part("New", data.added.map(link)),
    ...part("Improved", changes(data.improved)),
    ...part("Fixed", changes(data.fixed)),
    ...(data.renamed.length
      ? [
          "## How to update\n\nSearch and replace:\n\n| Before | Now |\n|---|---|\n" +
            data.renamed.map(([before, now]) => `| \`${before}\` | \`${now}\` |`).join("\n"),
        ]
      : []),
  ].join("\n\n");
}

/** What a file of a package belongs to: a page, a part of a page, or nothing that has one. */
export function pageOf(path: string, pages: ReadonlySet<string>, partOf: PageMap["partOf"]) {
  const [, folder = "", file = ""] = /^packages\/([a-z]+)\/src\/(.+)\.(?:css|ts)$/.exec(path) ?? [];
  const name = file.slice(file.lastIndexOf("/") + 1);
  const known = (id: string) => [partOf[id] ?? id].find((page) => pages.has(page));
  if (folder === "move") return known("move");
  if (folder === "widgets") return known(`widget-${name}`) ?? known("widgets");
  if (folder === "css" && file.startsWith("components/")) return known(name);
  if (folder === "styles" && file.includes("/patches/")) return known(name);
  if (folder !== "ui") return undefined;
  // What people type is told on the page of the input group.
  if (/^input-(?:format|rules)/.test(name)) return known("input-group");
  // A big script comes in pieces: `date-field-panel` is a part of `date-field`.
  const pieces = name.split("-");
  return pieces.map((_, index) => known(pieces.slice(0, pieces.length - index).join("-"))).find(Boolean);
}

/** The code alone, so another comment or another line break is no change. */
export const codeOf = (source: string) =>
  source
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "")
    .replace(/\s+/g, "");

/** The changed components that no line is about. */
export function withoutLine(changed: Iterable<string>, release: Release | undefined, added: ReadonlySet<string>) {
  const { improved = [], fixed = [], quiet } = release ?? {};
  const told = new Set([...improved, ...fixed].flatMap(([pages]) => words(pages)).concat(words(quiet)));
  return [...new Set(changed)].filter((id) => !told.has(id) && !added.has(id)).sort();
}

/** What is wrong with the file of a version, in words. Empty when it is right. */
export function problemsOf({ lead, improved = [], fixed = [], quiet }: Release, pages: ReadonlyMap<string, Page>) {
  const lines = [...improved, ...fixed];
  const named = [...lines.flatMap(([names]) => words(names)), ...words(quiet)];
  return [
    ...named.filter((id) => !pages.has(id)).map((id) => `There is no page ${id}.`),
    ...lines.filter(([names]) => !words(names).length).map(([, text]) => `“${text}” names no page.`),
    ...[lead, ...lines.map(([, text]) => text)].flatMap((text) => [
      ...(/^[^\s].*\.$/.test(text) ? [] : [`“${text}” is no sentence.`]),
      ...(text.length > 90 ? [`“${text}” is longer than 90 letters.`] : []),
    ]),
  ];
}

const dateLine = /^ {2}date: "next",$/m;

/** The file of the version to come, with the day it comes out. */
export function withDate(source: string, date: string) {
  assert(dateLine.test(source), 'docs/pages/releases/next.ts needs a line `  date: "next",`.');
  return source.replace(dateLine, `  date: ${JSON.stringify(date)},`);
}

/** The file for a version, or the one that waits for a number. */
export const comingIn = (folder: string, version = next) => {
  const path = join(folder, `${version}.ts`);
  return existsSync(path) ? { path, source: readFileSync(path, "utf8") } : undefined;
};
