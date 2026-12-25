// The Reference tables of the Move docs (docs/move/*.md) against the code of @abgin/move: every name in the first column
// is in packages/move/src, and a function, behavior, constant or type that a row places in an entry, such as
// `@abgin/move/drop`, is exported from that entry.

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = join(import.meta.dirname, "..", "..");
const docs = join(root, "docs", "move");
const src = join(root, "packages", "move", "src");
const read = (...path: string[]): string => readFileSync(join(...path), "utf8");

const code = readdirSync(src)
  .filter((file) => /\.(ts|css)$/.test(file))
  .map((file) => read(src, file))
  .join("\n");

/** An attribute's name as a script reads it from `dataset`: data-move-for is moveFor. */
const datasetName = (attribute: string): string =>
  attribute.slice("data-".length).replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase());

/** Names the code builds from a fixed start, such as `data-move-icon-${glyph}`: those starts. */
const templateStarts = [...code.matchAll(/([\w-]+-)\$\{/g)].map((match) => match[1] ?? "");

function inCode(name: string): boolean {
  if (code.includes(name)) return true;
  if (name.startsWith("data-")) {
    if (code.includes(`"${datasetName(name)}"`)) return true;
    return templateStarts.some((start) => start.length > "data-".length && name.startsWith(start));
  }
  return false;
}

/** The file of an entry: @abgin/move is index.ts, @abgin/move/drop is drop.ts. */
const entryFile = (entry: string): string => (entry === "@abgin/move" ? "index.ts" : `${entry.split("/")[2] ?? ""}.ts`);

function exportsOf(file: string): Set<string> {
  const text = read(src, file);
  const names = new Set<string>();
  for (const match of text.matchAll(/^export (?:const|function|interface|type|class) (\w+)/gm))
    names.add(match[1] ?? "");
  for (const match of text.matchAll(/^export (?:type )?\{([^}]*)\}/gm))
    for (const part of (match[1] ?? "").split(","))
      names.add(
        part
          .trim()
          .split(/\s+as\s+/)
          .at(-1)
          ?.trim() ?? "",
      );
  return names;
}

interface Row {
  readonly names: string[];
  readonly kind: string;
  readonly line: number;
}

function referenceOf(text: string): Row[] {
  const lines = text.split("\n");
  const start = lines.findIndex((line) => line === "## Reference");
  if (start < 0) return [];
  const rows: Row[] = [];
  for (let i = start + 1; i < lines.length; i++) {
    const line = lines[i] ?? "";
    if (line.startsWith("## ")) break;
    if (!line.startsWith("| `")) continue;
    const [first = "", kind = ""] = line.split(" | ");
    const names = [...first.matchAll(/`([^`]+)`/g)].map((match) => (match[1] ?? "").replace(/\(\)$/, ""));
    rows.push({ names, kind, line: i + 1 });
  }
  return rows;
}

const pages = readdirSync(docs).filter((file) => file.endsWith(".md"));

describe("the Reference tables of the Move docs", () => {
  it("are on every page that has a Reference", () => {
    const withTable = pages.filter((file) => referenceOf(read(docs, file)).length > 0);
    expect(withTable.length).toBeGreaterThanOrEqual(7);
  });

  for (const file of pages) {
    const rows = referenceOf(read(docs, file));
    if (!rows.length) continue;

    it(`${file}: every name is in the code of @abgin/move`, () => {
      const missing = rows.flatMap((row) =>
        row.names.filter((name) => !inCode(name)).map((name) => `${name} (line ${String(row.line)})`),
      );
      expect(missing).toEqual([]);
    });

    it(`${file}: what a row places in an entry, that entry exports`, () => {
      const missing: string[] = [];
      for (const row of rows) {
        const entry = /`(@abgin\/move(?:\/[a-z]+)?)`/.exec(row.kind)?.[1];
        if (!entry || !/^(Function|Behavior|Constant|Type)/.test(row.kind)) continue;
        const exported = exportsOf(entryFile(entry));
        for (const name of row.names) if (!exported.has(name)) missing.push(`${name} from ${entry}`);
      }
      expect(missing).toEqual([]);
    });
  }
});
