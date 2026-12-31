// @abgin/mcp: it finds the right page, gives its markup, and its check is right about bad pages and quiet about good
// ones. Needs the package built (pnpm run build), which writes dist/knowledge.json.

import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import { checkAnswer, checkSources, type Finding } from "../src/check.ts";
import { findPages } from "../src/find.ts";
import type { Knowledge } from "../src/knowledge.ts";
import { lookAnswer, looks } from "../src/looks.ts";
import { readFile, readProject } from "../src/project.ts";
import { pageAnswer, startAnswer } from "../src/server.ts";

const PACKAGE = join(dirname(fileURLToPath(import.meta.url)), "..");
const knowledge = JSON.parse(readFileSync(join(PACKAGE, "dist", "knowledge.json"), "utf8")) as Knowledge;
const WORK = mkdtempSync(join(tmpdir(), "abgin-mcp-"));
afterAll(() => {
  rmSync(WORK, { recursive: true, force: true });
});

const check = (text: string, name = "page.html"): readonly Finding[] =>
  checkSources(knowledge, [{ name, text }]).findings;
const texts = (text: string, name?: string): string =>
  check(text, name)
    .map((finding) => finding.text)
    .join("\n");

describe("find and read", () => {
  it.each([
    ["pick a date", "date-field"],
    ["bar at the bottom of a phone", "tabbar"],
    ["confirm before deleting", "modal"],
    ["search with suggestions", "combobox"],
    ["FAQ", "accordion"],
    ["photo gallery", "gallery"],
    ["use with laravel", "setup-laravel"],
    ["weather widget", "widget-weather"],
  ])("finds a page for “%s”", (wish, id) => {
    expect(findPages(knowledge, wish, 3).map((page) => page.id)).toContain(id);
  });

  it("gives a page by its name, by a class and by the short name of a widget", () => {
    expect(pageAnswer(knowledge, "button")).toContain('<button class="btn btn-primary">');
    expect(pageAnswer(knowledge, "btn-soft")).toMatch(/^# Button/);
    expect(pageAnswer(knowledge, "Gauge")).toMatch(/^# /);
    expect(pageAnswer(knowledge, "nothing-like-this")).toBeUndefined();
  });

  it("leaves no marks of the website in a page", () => {
    for (const { id, text } of knowledge.pages) expect(text, id).not.toMatch(/\[\[|\{\{[a-z-]+\}\}|[\ue000-\ue002]/);
  });

  it("knows every style and theme, and refuses others", () => {
    for (const { name } of looks) expect(lookAnswer(knowledge, name)).not.toContain("There is no");
    expect(lookAnswer(knowledge, "clay", "zarin-dark")).toContain('<html data-style="clay" data-theme="zarin-dark">');
    expect(lookAnswer(knowledge, "wood")).toContain("There is no style");
  });
});

describe("the project", () => {
  it("is read from its files, and nothing outside it is", () => {
    writeFileSync(join(WORK, "package.json"), JSON.stringify({ dependencies: { vue: "3", nuxt: "4" } }));
    const css = join(WORK, "node_modules", "@abgin", "css");
    mkdirSync(css, { recursive: true });
    writeFileSync(join(css, "package.json"), JSON.stringify({ version: "0.4.0" }));
    const project = readProject(WORK);
    expect(project).toMatchObject({ guide: "setup-nuxt", version: "0.4.0" });
    expect(startAnswer(knowledge, project)).toContain("Rules for every page");
    expect(() => readFile(WORK, "../page.html")).toThrow("outside");
    expect(() => readFile(WORK, ".env")).toThrow("not a page");
  });
});

describe("check", () => {
  it("finds no mistake in the documentation", () => {
    // These show a part of the markup, or a style people make themselves.
    const known = ["input", "write-a-style"];
    for (const { id, text } of knowledge.pages) {
      if (known.includes(id)) continue;
      for (const [, , code = ""] of text.matchAll(/```(html|css)\n([\s\S]*?)\n```/g))
        expect(
          check(code).filter(({ kind }) => kind === "mistake"),
          id,
        ).toEqual([]);
    }
  });

  it("names what doesn't exist, and what was meant", () => {
    const found = texts(`<div class="card" data-style="claymorphism"><h2 class="card-header">Hi</h2>
      <button class="btn btn-danger md:btn-large" style="color: var(--ab-primary-color)">Delete</button></div>`);
    for (const name of ["card-title", "btn-error", "btn-lg", "--ab-color-primary"])
      expect(found).toContain(`Did you mean \`${name}\``);
    expect(found).toContain("no style `claymorphism`");
  });

  it("reads JSX, Vue and Blade, and leaves alone what a template decides", () => {
    expect(texts('<a className={cx("btn", big ? "btn-huge" : "btn-sm", `btn-${color}`)}>Go</a>', "a.tsx")).toBe(
      "`btn-huge` doesn’t exist. Did you mean `btn-xl`?",
    );
    expect(texts(`<button :class="['btn', { 'btn-lrg': big }]">{{ label }}</button>`, "a.vue")).toContain("btn-lg");
    expect(texts(`<button @class(['btn', 'btn-primry' => $on])>{{ $label }}</button>`, "a.blade.php")).toContain(
      "btn-primary",
    );
    expect(texts(`<button class="btn btn-{{ $color }}" {{ $attributes }}></button>`, "a.blade.php")).toBe("");
    expect(texts("const list = useState<string>([]); const less = a < b;", "a.tsx")).toBe("");
  });

  it("wants one main action in an area, and counts a choice once", () => {
    const two = '<button class="btn btn-primary">Save</button><button class="btn btn-success">Send</button>';
    expect(texts(`<form>${two}</form>`)).toContain("2 filled buttons");
    expect(texts(two)).toBe("");
    expect(texts(`<form>${two.replace("btn-success", "btn-success btn-soft")}</form>`)).toBe("");
    expect(
      texts(`<form>${two.replace('<button class="btn btn-success', '<button v-else class="btn btn-success')}</form>`),
    ).toBe("");
  });

  it("wants names for buttons, fields and pictures", () => {
    expect(check('<button class="btn"><svg></svg></button><input class="input"><img src="a.png">')).toHaveLength(3);
    expect(
      check(`<button class="btn" aria-label="Close"><svg></svg></button><label>Name <input class="input"></label>
        <label for="a">Age</label><input id="a"><img src="a.png" alt=""><button><Label /></button>`),
    ).toEqual([]);
  });

  it("asks about colors and gaps by hand, not about the theme's and the project's own", () => {
    const page = (css: string): string => `<style>.my { ${css} }</style><p class="my card-of-mine">Hi</p>`;
    expect(texts(page("color: red; color: oklch(50% 0.1 20); padding: 12px 0"))).toMatch(
      /by hand[\s\S]*gap of its own/,
    );
    expect(
      check(`<style>.card-of-mine { --brand: oklch(50% 0.1 20); padding: var(--ab-gap-group) 0; margin: -1px auto }</style>
        <p class="card-of-mine">Hi</p>`),
    ).toEqual([]);
  });

  it("says what the page needs", () => {
    const sources = [{ name: "page.html", text: '<div class="tabs"></div><table class="table"></table>' }];
    const answer = checkAnswer(knowledge, sources, checkSources(knowledge, sources));
    expect(answer).toContain("No mistakes found.");
    expect(answer).toContain("without their script: tabs");
  });
});

describe("the listing in the MCP registry", () => {
  it("names the package as npm knows it, or the registry refuses it", () => {
    const read = (file: string): unknown => JSON.parse(readFileSync(join(PACKAGE, file), "utf8"));
    const { name, version, mcpName } = read("package.json") as Record<string, string>;
    const listing = read("server.json") as { description: string };
    expect(listing).toMatchObject({ name: mcpName, version, packages: [{ identifier: name, version }] });
    expect(listing.description.length).toBeLessThanOrEqual(100);
  });
});

describe("the server", () => {
  it.each(["2025-06-18", "2025-11-25"])("answers an assistant that speaks %s", (protocolVersion) => {
    const messages = [
      {
        id: 1,
        method: "initialize",
        params: { protocolVersion, capabilities: {}, clientInfo: { name: "t", version: "1" } },
      },
      { method: "notifications/initialized" },
      { id: 2, method: "tools/list" },
      { id: 3, method: "tools/call", params: { name: "abgin_read", arguments: { names: ["button"] } } },
    ];
    const { stdout } = spawnSync(process.execPath, [join(PACKAGE, "dist", "cli.js")], {
      cwd: WORK,
      encoding: "utf8",
      input: messages.map((message) => `${JSON.stringify({ jsonrpc: "2.0", ...message })}\n`).join(""),
    });
    const answers = stdout.trim().split("\n");
    expect(answers).toHaveLength(3);
    for (const name of ["start", "find", "read", "look", "check"]) expect(answers[1]).toContain(`abgin_${name}`);
    expect(answers[2]).toContain("# Button");
  });
});
