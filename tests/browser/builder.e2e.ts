// The theme builder (apps/playground/theme.html), built as it ships. A theme starts from a template or from nothing, its
// colors, shape, fonts and fields change, the page wears it in each style and mode, Shuffle deals a new one and keeps
// what is locked, Undo and Redo walk back and forth, and "Use this theme" gives a file in Simple and Advanced that the
// rules accept and that opens again as the same look, with its colors as OKLCH, hex or RGB. All of it works from the
// keyboard, and the page never scrolls sideways on a phone.

import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { parseColor } from "../../packages/css/src/color.ts";
import { toOklch } from "../../packages/css/src/theme.ts";
import { checkThemeFile } from "../../packages/css/src/theme-file.ts";
import { pageErrors } from "./helpers.ts";

const PAGE = "/apps/playground/dist/theme.html";
const SCHEMA = JSON.parse(
  readFileSync(new URL("../../packages/css/dist/theme.schema.json", import.meta.url), "utf8"),
) as {
  properties: Record<string, unknown>;
  required?: string[];
};
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

async function open(page: Page, query = ""): Promise<string[]> {
  const errors = pageErrors(page);
  await page.goto(`${PAGE}${query}`);
  await page.locator("#tb-stage .card").first().waitFor();
  return errors;
}
/** The file "Use this theme" gives now, in the kind and the color form chosen there. */
async function file(page: Page, kind: "simple" | "advanced" = "simple"): Promise<Record<string, unknown>> {
  const dialog = page.locator("#tb-use");
  if (!(await dialog.evaluate((d: HTMLDialogElement) => d.open))) await page.locator(".tb-use-open").click();
  await page.locator("#tb-tab-json").click();
  await page.locator(`input[name="tb-use-kind"][value="${kind}"]`).check({ force: true });
  const text = (await page.locator("#tb-code-json").textContent()) ?? "";
  await page.locator(".tb-use-close").click();
  await expect(dialog).not.toHaveAttribute("open");
  return JSON.parse(text) as Record<string, unknown>;
}
/** How a few pieces of the screen look: what a theme decides about them. */
const look = (page: Page): Promise<string[]> =>
  page.locator("#tb-stage").evaluate((stage) =>
    [".btn-primary", ".card", ".badge-secondary", ".input", ".alert-success", ".card-title"].map((selector) => {
      const el = stage.querySelector(selector);
      if (!el) return `${selector} missing`;
      const s = getComputedStyle(el);
      return [selector, s.backgroundColor, s.color, s.borderTopLeftRadius, s.borderBottomWidth, s.fontFamily].join(
        " | ",
      );
    }),
  );
const primaryOf = (theme: Record<string, unknown>): unknown => (theme["light"] as Record<string, unknown>)["primary"];
/** Sets a slider as a hand would: it moves, then lets go. */
const slide = (page: Page, id: string, value: string) => page.locator(`#${id}`).fill(value);

test("starts from a template, and its colors, shape, fonts and fields change the theme and the page", async ({
  page,
}) => {
  const errors = await open(page);
  const plain = await look(page);
  await page.locator(".tb-start", { hasText: "Zarin" }).click();
  expect((await file(page))["extends"]).toBe("zarin");
  expect(await look(page)).not.toEqual(plain);

  // A color, pasted as hex: the theme keeps it as oklch().
  await page.locator("#tb-c-primary").click();
  await page.locator("#tb-pick-code").fill("#1f7a4d");
  await page.locator("#tb-pick-code").press("Tab");
  // The file writes its lightness to two places.
  const kept = parseColor(String(primaryOf(await file(page))));
  const asked = parseColor(toOklch("#1f7a4d") ?? "");
  expect(kept?.l).toBeCloseTo(asked?.l ?? 0, 3);
  expect(kept?.c).toBeCloseTo(asked?.c ?? 0, 3);
  expect(kept?.h).toBeCloseTo(asked?.h ?? 0, 1);

  const before = await look(page);
  await slide(page, "tb-corners", "1.5");
  await slide(page, "tb-size", "1.2");
  await page.locator("#tb-font-text").selectOption("serif");
  await page.locator('input[name="tb-field"][value="underline"]').check({ force: true });
  const theme = await file(page);
  expect(theme["radius"]).toEqual({ small: "0.375rem", control: "0.75rem", box: "1.5rem" });
  expect(theme["size"]).toEqual({ small: "0.3rem", control: "0.3rem", space: "0.3rem" });
  expect((theme["font"] as Record<string, unknown>)["text"]).toBe("serif");
  expect(theme["field"]).toBe("underline");
  const after = await look(page);
  const at = (rows: string[], selector: string): string[] =>
    rows.find((r) => r.startsWith(selector))?.split(" | ") ?? [];
  expect(at(after, ".card")[3], "the corners of a card").not.toBe(at(before, ".card")[3]);
  expect(at(after, ".card-title")[5], "the font of the words").not.toBe(at(before, ".card-title")[5]);
  // An underlined field has no fill: only its line shows.
  expect(at(before, ".input")[1], "a box field has a fill").not.toMatch(
    /^(transparent|rgba\(0, 0, 0, 0\)|\w+\(.* \/ 0\))$/,
  );
  expect(at(after, ".input")[1], "an underlined field has none").toMatch(
    /^(transparent|rgba\(0, 0, 0, 0\)|\w+\(.* \/ 0\))$/,
  );
  expect(errors).toEqual([]);
});

test("the page wears the theme in each style and each mode, and the address keeps them", async ({ page }) => {
  const errors = await open(page);
  const root = page.locator("#page");
  for (const style of ["glass", "neumorphism", "clay", "jelly", "skeuo", "standard"]) {
    await page.locator(`input[name="tb-style"][value="${style}"]`).check({ force: true });
    await expect(root).toHaveAttribute("data-style", style);
    if (style !== "standard") expect(new URL(page.url()).searchParams.get("style")).toBe(style);
  }
  // The sun, the moon and the screen: light, dark, then as the device is set (light here).
  const mode = page.locator("#tb-mode");
  for (const [label, theme] of [
    ["Theme: Light", "my-theme-light"],
    ["Theme: Dark", "my-theme-dark"],
    ["Theme: System", "my-theme-light"],
  ] as const) {
    await mode.click();
    await expect(mode).toHaveAttribute("aria-label", label);
    await expect(root).toHaveAttribute("data-theme", theme);
  }
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(root).toHaveAttribute("data-theme", "my-theme-dark");
  expect(await page.evaluate(() => document.documentElement.style.colorScheme)).toBe("dark");
  // Opened again from its address, it is the same page.
  await page.locator('input[name="tb-style"][value="clay"]').check({ force: true });
  await mode.click();
  const address = page.url();
  const again = await page.context().newPage();
  await again.goto(address);
  await again.locator("#tb-stage .card").first().waitFor();
  await expect(again.locator("#page")).toHaveAttribute("data-style", "clay");
  await expect(again.locator("#tb-mode")).toHaveAttribute("aria-label", "Theme: Light");
  expect(errors).toEqual([]);
});

test("Shuffle keeps what is locked, and Undo and Redo walk back and forth", async ({ page }) => {
  const errors = await open(page);
  await slide(page, "tb-corners", "1.5");
  await page.locator('[data-lock="primary"]').click();
  await page.locator('[data-lock="shape"]').click();
  await expect(page.locator('[data-lock="primary"]')).toHaveAttribute("aria-pressed", "true");
  const kept = await file(page);
  const seen = new Set<unknown>();
  for (let i = 0; i < 3; i++) {
    await page.locator("#tb-shuffle").click();
    await expect(page.locator("#tb-dealt")).toHaveText(/^Shuffled: /);
    const dealt = await file(page);
    expect(primaryOf(dealt), "the locked color").toBe(primaryOf(kept));
    expect(dealt["radius"], "the locked shape").toEqual(kept["radius"]);
    seen.add((dealt["light"] as Record<string, unknown>)["secondary"]);
  }
  expect(seen.size, "the colors not locked change").toBeGreaterThan(1);
  const last = await file(page);
  await page.locator("#tb-undo").click();
  const back = await file(page);
  expect(back).not.toEqual(last);
  await page.locator("#tb-redo").click();
  expect(await file(page)).toEqual(last);
  // Three deals back is the theme as it was before them.
  for (let i = 0; i < 3; i++) await page.locator("#tb-undo").click();
  expect(await file(page)).toEqual(kept);
  expect(errors).toEqual([]);
});

for (const kind of ["simple", "advanced"] as const)
  test(`"Use this theme", ${kind}: the rules accept the file, and it opens again as the same look`, async ({
    page,
  }) => {
    const errors = await open(page);
    await page.locator(".tb-start", { hasText: "Golab" }).click();
    await slide(page, "tb-corners", "0.5");
    await page.locator('input[name="tb-field"][value="filled"]').check({ force: true });
    await page.locator('input[name="tb-modes"][value="light"]').check({ force: true });
    const theme = await file(page, kind);
    const { $schema: schema, ...rest } = theme;
    expect(schema).toBe("./node_modules/@abgin/css/dist/theme.schema.json");
    expect(checkThemeFile(rest).problems).toEqual([]);
    for (const key of Object.keys(rest))
      expect(Object.keys(SCHEMA.properties), `${key} is in the schema`).toContain(key);
    for (const key of SCHEMA.required ?? []) expect(Object.keys(theme), `${key} is given`).toContain(key);
    if (kind === "advanced") expect(Object.keys(rest).length).toBeGreaterThan(Object.keys(await file(page)).length);
    const shown = await look(page);

    // A new start, then the file opened again.
    await page.locator(".tb-start", { hasText: "Abgineh" }).click();
    expect(await look(page)).not.toEqual(shown);
    await page.locator("#tb-file").setInputFiles({
      name: "golab.theme.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(theme)),
    });
    await expect.poll(() => look(page)).toEqual(shown);
    expect(errors).toEqual([]);
  });

test("the colors come out as OKLCH, hex or RGB, and the choice is kept", async ({ page }) => {
  const errors = await open(page);
  await page.locator(".tb-start", { hasText: "Lajevard" }).click();
  await page.locator('input[name="tb-modes"][value="both"]').check({ force: true });
  await page.locator(".tb-use-open").click();
  await page.locator("#tb-tab-json").click();
  await page.locator('input[name="tb-use-kind"][value="advanced"]').check({ force: true });
  const colorsIn = async (): Promise<string[]> => {
    const theme = JSON.parse((await page.locator("#tb-code-json").textContent()) ?? "{}") as Record<string, unknown>;
    return Object.values(theme["light"] as Record<string, unknown>).filter((v): v is string => typeof v === "string");
  };
  for (const [format, pattern] of [
    ["hex", /^#[0-9a-f]{6}([0-9a-f]{2})?$/i],
    ["rgb", /^rgb\(/],
    ["oklch", /^oklch\(/],
  ] as const) {
    await page.locator(`input[name="tb-format"][value="${format}"]`).check({ force: true });
    const values = (await colorsIn()).filter((v) => /^(#|rgb|oklch|hsl)/.test(v));
    expect(values.length, format).toBeGreaterThan(5);
    expect(
      values.filter((v) => !pattern.test(v)),
      format,
    ).toEqual([]);
  }
  await page.locator(`input[name="tb-format"][value="hex"]`).check({ force: true });
  await page.locator("#tb-tab-css").click();
  expect(await page.locator("#tb-code-css").textContent()).toMatch(/--ab-color-primary: #[0-9a-f]{6}/i);
  await page.reload();
  await page.locator("#tb-stage .card").first().waitFor();
  await expect(page.locator('input[name="tb-format"][value="hex"]')).toBeChecked();
  expect(errors).toEqual([]);
});

test("works from the keyboard: the tools, S to shuffle, Ctrl+Z, the panel's tabs and the dialog", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const errors = await open(page);
  const focused = (): Promise<string> =>
    page.evaluate(() => {
      const el = document.activeElement;
      return el?.id || (el?.getAttribute("aria-label") ?? el?.textContent.trim() ?? "");
    });
  await page.locator("#tb-name").focus();
  await page.keyboard.press("Tab");
  expect(await focused()).toBe("tb-shuffle");
  await page.keyboard.press("Enter");
  await expect(page.locator("#tb-dealt")).toHaveText(/^Shuffled: /);
  const dealt = await file(page);
  await page.locator("#tb-shuffle").focus();
  await page.keyboard.press("s");
  await expect.poll(async () => file(page)).not.toEqual(dealt);
  await page.locator("body").focus();
  await page.keyboard.press("Control+z");
  expect(await file(page)).toEqual(dealt);

  // The panel's tabs, by arrow keys: each shows its own part.
  await page.locator('input[name="tb-tab"][value="colors"]').focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.locator('input[name="tb-tab"][value="shape"]')).toBeChecked();
  await expect(page.locator('.tb-section[data-tab="shape"]')).toBeVisible();
  await expect(page.locator('.tb-section[data-tab="colors"]')).toBeHidden();

  // "Use this theme": opens on Enter, Escape closes it and gives the focus back.
  await page.locator(".tb-use-open").focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("#tb-use")).toHaveAttribute("open");
  expect(await page.evaluate(() => document.querySelector("#tb-use")?.contains(document.activeElement))).toBe(true);
  await page.keyboard.press("Escape");
  await expect(page.locator("#tb-use")).not.toHaveAttribute("open");
  expect(await page.evaluate(() => document.activeElement?.classList.contains("tb-use-open"))).toBe(true);
  expect(errors).toEqual([]);
});

test("never scrolls sideways at 390 px, in each part of the panel and with the dialog open", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const errors = await open(page);
  const sideways = (): Promise<number> =>
    page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  for (const tab of ["start", "colors", "shape", "more"]) {
    await page.locator(`input[name="tb-tab"][value="${tab}"]`).check({ force: true });
    if (tab === "colors") await page.locator("#tb-c-primary").click();
    expect(await sideways(), tab).toBeLessThanOrEqual(0);
  }
  await page.locator(".tb-use-open").click();
  for (const tab of ["css", "json", "js"]) {
    await page.locator(`#tb-tab-${tab}`).click();
    expect(await sideways(), `dialog, ${tab}`).toBeLessThanOrEqual(0);
    const box = await page.locator(".tb-use-box").boundingBox();
    expect((box?.x ?? -1) >= 0 && (box?.x ?? 0) + (box?.width ?? 0) <= 390, `dialog, ${tab}, in view`).toBe(true);
  }
  expect(errors).toEqual([]);
});

for (const mode of ["light", "dark"] as const)
  test(`has no accessibility violations, ${mode}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: mode });
    await open(page);
    const result = await new AxeBuilder({ page }).include("#page").withTags(TAGS).analyze();
    expect(
      result.violations.map(({ id, nodes }) => `${id}: ${nodes.map((n) => n.target.join(" ")).join(", ")}`),
    ).toEqual([]);
  });
