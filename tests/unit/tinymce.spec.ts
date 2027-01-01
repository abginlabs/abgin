import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { CONTENT_FILE, tinymceContent } from "../../tools/tinymce-content.ts";

const root = join(import.meta.dirname, "..", "..");

describe("TinyMCE in Abgin's look", () => {
  it("has the newest prose in it; `node tools/tinymce-content.ts` writes it", () => {
    expect(readFileSync(CONTENT_FILE, "utf8")).toBe(tinymceContent());
  });

  it("tells Tailwind of every class it gives", () => {
    const { created } = JSON.parse(
      readFileSync(join(root, "packages", "css", "src", "components", "textarea.json"), "utf8"),
    ) as { created: { tinymceLook: string[] } };
    const script = readFileSync(join(root, "packages", "ui", "src", "tinymce.ts"), "utf8");
    const wear = /const WEAR[^{]*\{([^}]*)\}/.exec(script)?.[1] ?? "";
    const given = [...wear.matchAll(/: "([^"]+)"/g)].flatMap(([, names = ""]) => names.split(" "));
    // The frame of the editor, and the bar of one that is right in the page.
    expect([...created.tinymceLook].sort()).toEqual([...new Set([...given, "textarea", "toolbar"])].sort());
  });
});
