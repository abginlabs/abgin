// The theme file in Node: buildTheme() from a path or an object, and the abgin-theme command, as built.

import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { buildTheme, readyThemes, ThemeFileError } from "../src/theme.ts";

const BIN = join(dirname(fileURLToPath(import.meta.url)), "..", "dist", "theme-cli.js");

describe("a theme file in Node", () => {
  it("knows the ready-made themes of @abgin/css", () => {
    expect(Object.keys(readyThemes())).toHaveLength(19);
    expect(readyThemes()["zarin"]?.name).toBe("zarin");
  });

  it("builds a theme file from its path, and says what is wrong in one", () => {
    const dir = mkdtempSync(join(tmpdir(), "abgin-theme-"));
    const good = join(dir, "brand.theme.json");
    writeFileSync(
      good,
      JSON.stringify({ name: "brand", extends: "zarin", light: { accent: "oklch(63.042% 0.10131 183.03)" } }),
    );
    expect(buildTheme(good)).toMatch(/^\/\* brand: data-theme="brand", "brand-light" and "brand-dark"/);
    const bad = join(dir, "bad.theme.json");
    writeFileSync(bad, JSON.stringify({ name: "Brand", light: { primary: "blu" } }));
    expect(() => buildTheme(bad)).toThrow(ThemeFileError);
    expect(() => buildTheme(bad)).toThrow(
      /bad\.theme\.json has 2 problems:\n- name: .*\n- light\.primary: "blu" is not a color/,
    );
    writeFileSync(bad, "{ name: ");
    expect(() => buildTheme(bad)).toThrow(/is not JSON/);
    expect(() => buildTheme(join(dir, "missing.theme.json"))).toThrow(/can't be read/);
    expect(() => buildTheme({ name: "a", extends: "nope" })).toThrow(/extends: "nope" is not a theme here/);
  });

  it("is a command", () => {
    const dir = mkdtempSync(join(tmpdir(), "abgin-theme-"));
    const file = join(dir, "brand.theme.json");
    writeFileSync(file, JSON.stringify({ name: "brand", light: { primary: "oklch(48.046% 0.18931 261.92)" } }));
    const run = (...args: string[]) => spawnSync(process.execPath, [BIN, ...args], { encoding: "utf8" });
    expect(run(file, "--check").stdout).toContain("good");
    expect(run(file, "-o", join(dir, "brand.css")).status).toBe(0);
    expect(readFileSync(join(dir, "brand.css"), "utf8")).toContain('[data-theme="brand-dark"]');
    expect(run("--help").stdout).toContain("abgin-theme <file.theme.json>");
    expect(run().status).toBe(1);
    writeFileSync(file, JSON.stringify({ name: "brand", depth: 9, extends: "zarin" }));
    const failed = run(file);
    expect([failed.status, failed.stderr]).toEqual([1, expect.stringContaining("depth: 9 is out of range")]);
    // Colors in and out as hex or rgb(): a color past sRGB is noted on stderr, the CSS stays clean on stdout.
    writeFileSync(
      file,
      JSON.stringify({ name: "brand", light: { primary: "#0a84ff", accent: "oklch(70% 0.35 145)" } }),
    );
    const hex = run(file, "--format", "hex");
    expect(hex.status).toBe(0);
    expect(hex.stdout).toContain("--ab-color-primary: #0a84ff;");
    expect(hex.stdout).not.toMatch(/oklch\((?!from)/);
    expect(hex.stderr).toMatch(/--ab-color-accent: oklch\(70% 0\.35 145\) is outside sRGB; written as #/);
    expect(run(file, "--format", "rgb").stdout).toContain("--ab-color-primary: rgb(10 132 255);");
    expect(run(file).stdout).not.toMatch(/#0a84ff|rgb\(/);
    const wrong = run(file, "--format", "cmyk");
    expect([wrong.status, wrong.stderr]).toEqual([1, expect.stringContaining('--format "cmyk" is not a form')]);
  });
});
