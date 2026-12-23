// The component playground (examples/documentation/playground.html). Every component shows in its frame and passes the
// automated accessibility checks in every look: Standard and Glass, light and dark, left to right and right to left,
// and in each of its states. The switches change the preview and the code together, the code is right for React and
// Vue, a token changes the component, and the playground fits into a docs page. The global setup builds it against the
// packages in this repository.

import AxeBuilder from "@axe-core/playwright";
import { expect, test, type FrameLocator, type Page } from "@playwright/test";
import registry from "../../packages/css/dist/components.json" with { type: "json" };
import { pageErrors } from "./helpers.ts";

const PAGE = "/tests/browser/.generated/playground.html";
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

test.use({ reducedMotion: "reduce" });

async function open(page: Page, query: string): Promise<string[]> {
  const errors = pageErrors(page);
  await page.goto(`${PAGE}?${query}`);
  await page.locator("html[data-ready]").waitFor({ state: "attached" });
  return errors;
}
const stage = (page: Page): FrameLocator => page.frameLocator("#frame iframe");
/** Picks the chip, segment, or tab that holds the input with this name and value. A click on its label can wait for
 * long in a busy WebKit while a segmented thumb still glides, so the radio is clicked from the page: the same change
 * event, without the wait. */
const press = (page: Page, name: string, value: string) =>
  page
    .locator(`input[name="${name}"][value="${value}"]`)
    .first()
    .evaluate((input: HTMLInputElement) => {
      input.click();
    });
const code = (page: Page) => page.locator("#snippet");
/** Waits until the markup in the frame is the markup the code shows. */
const rendered = (page: Page) => page.locator("html[data-ready]").waitFor({ state: "attached" });

async function violations(page: Page): Promise<string[]> {
  const result = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  // The owner's choice (2026-12-22, and for this page 2026-12-23), as in combobox-choose.e2e.ts: Chrome ignores
  // autocomplete="off" for saved addresses, so the fields the combobox types in get "abgin-off", which axe calls invalid.
  // Only that rule, and only on those fields, is let through.
  const own = (node: { html: string }): boolean => node.html.includes('autocomplete="abgin-off"');
  return result.violations
    .map((v) => ({ ...v, nodes: v.id === "autocomplete-valid" ? v.nodes.filter((n) => !own(n)) : v.nodes }))
    .filter((v) => v.nodes.length)
    .map(({ id, nodes }) => `${id}: ${nodes.map((n) => n.target.join(" ")).join(", ")}`);
}

const LOOKS = [
  { look: "standard", theme: "light", dir: "ltr" },
  { look: "standard", theme: "dark", dir: "rtl" },
  { look: "glass", theme: "light", dir: "rtl" },
  { look: "glass", theme: "dark", dir: "ltr" },
  { look: "standard", theme: "light", dir: "rtl" },
  { look: "standard", theme: "dark", dir: "ltr" },
  { look: "glass", theme: "light", dir: "ltr" },
  { look: "glass", theme: "dark", dir: "rtl" },
];

for (const component of registry.components) {
  test(`${component.name}: shows in the frame and passes the accessibility checks in every look`, async ({
    page,
    browserName,
  }) => {
    // Up to eight looks and every state, each with an accessibility check: too close to the usual limit on a busy run.
    test.slow();
    const errors = await open(page, `component=${component.name}`);
    await expect(stage(page).locator(`[class~="${component.base}"]`).first()).toBeAttached();
    await expect(page.locator("#title")).not.toHaveText("Playground");
    // The frame is as tall as the preview needs: nothing scrolls inside it.
    await expect
      .poll(() =>
        stage(page)
          .locator("html")
          .evaluate((html) => html.scrollHeight - html.clientHeight),
      )
      .toBeLessThanOrEqual(0);
    // Chromium checks all eight looks; the other engines check one look of each kind.
    const looks = browserName === "chromium" ? LOOKS : LOOKS.slice(0, 4);
    for (const look of looks) {
      for (const [name, value] of Object.entries(look)) await press(page, name, value);
      const html = stage(page).locator("html");
      await expect(html).toHaveAttribute("data-style", look.look);
      await expect(html).toHaveAttribute("data-theme", look.theme);
      await expect(html).toHaveAttribute("dir", look.dir);
      expect(await violations(page), JSON.stringify(look)).toEqual([]);
    }
    // Each state, in the first look.
    for (const [name, value] of Object.entries(LOOKS[0]!)) await press(page, name, value);
    const states = await page
      .locator('#options input[name="state"]')
      .evaluateAll((inputs) => inputs.map((input) => (input as HTMLInputElement).value).filter(Boolean));
    for (const state of states) {
      await press(page, "state", state);
      await rendered(page);
      expect(await violations(page), state).toEqual([]);
    }
    expect(errors).toEqual([]);
  });
}

test("a color, a size, and a state change the preview and the code together", async ({ page }) => {
  const errors = await open(page, "component=chip");
  const chip = stage(page).locator("label.chip").first();
  await expect(chip).toHaveClass("chip");
  await press(page, "color", "success");
  await press(page, "size", "lg");
  await press(page, "variant", "soft");
  await expect(chip).toHaveClass("chip chip-success chip-lg chip-soft");
  await expect(code(page)).toContainText('<label class="chip chip-success chip-lg chip-soft">');
  // The default color is primary, so choosing it again needs no class.
  await press(page, "color", "primary");
  await expect(chip).toHaveClass("chip chip-lg chip-soft");
  await press(page, "state", "disabled");
  await expect(stage(page).locator("label.chip input").first()).toBeDisabled();
  await expect(code(page)).toContainText('value="unread" checked disabled />');
  expect(errors).toEqual([]);
});

test("the markup a component starts with keeps its classes until you change them", async ({ page }) => {
  await open(page, "component=alert");
  await expect(page.locator('#options input[name="color"][value="success"]')).toBeChecked();
  await expect(stage(page).locator(".alert")).toHaveClass("alert alert-success");
  await press(page, "color", "none");
  await expect(stage(page).locator(".alert")).toHaveClass("alert");
  await press(page, "variant", "outline");
  await expect(stage(page).locator(".alert")).toHaveClass("alert alert-outline");
});

test("options and states add the classes and attributes a page would use", async ({ page }) => {
  await open(page, "component=button");
  await press(page, "shape", "pill");
  await press(page, "options", "wide");
  await press(page, "state", "busy");
  const button = stage(page).locator(".btn");
  await expect(button).toHaveClass("btn btn-primary btn-pill btn-wide");
  await expect(button).toHaveAttribute("aria-busy", "true");
  await press(page, "options", "wide");
  await expect(button).toHaveClass("btn btn-primary btn-pill");
});

test("the code is written for plain HTML, React, and Vue", async ({ page }) => {
  await open(page, "component=toggle");
  await press(page, "state", "checked");
  await expect(code(page)).toHaveText(
    [
      '<label class="field-inline">',
      '  <input class="toggle" type="checkbox" role="switch" switch name="mail" checked />',
      '  <span class="field-label">Mail me</span>',
      "</label>",
      "",
    ].join("\n"),
  );
  await press(page, "code", "react");
  await expect(code(page)).toHaveText(
    [
      "export function ToggleExample() {",
      "  return (",
      '    <label className="field-inline">',
      '      <input className="toggle" type="checkbox" role="switch" switch="" name="mail" defaultChecked />',
      '      <span className="field-label">Mail me</span>',
      "    </label>",
      "  );",
      "}",
      "",
    ].join("\n"),
  );
  await press(page, "code", "vue");
  await expect(code(page)).toHaveText(
    [
      "<template>",
      '  <label class="field-inline">',
      '    <input class="toggle" type="checkbox" role="switch" switch name="mail" checked />',
      '    <span class="field-label">Mail me</span>',
      "  </label>",
      "</template>",
      "",
    ].join("\n"),
  );
  // Labels, icons, and several elements at the top.
  await page.locator("#component").selectOption("field");
  await rendered(page);
  await press(page, "code", "react");
  await expect(code(page)).toContainText('<label className="field-label" htmlFor="email">Email</label>');
  await page.locator("#component").selectOption("empty-state");
  await rendered(page);
  await expect(code(page)).toContainText('<svg className="empty-state-icon" viewBox="0 0 24 24" fill="none"');
  await expect(code(page)).toContainText('strokeWidth="1.5"');
  await page.locator("#component").selectOption("chip");
  await rendered(page);
  await expect(code(page)).toContainText("    <>\n      <fieldset");
});

test("lines inside <pre> stay as they are in every kind of code", async ({ page }) => {
  await open(page, "component=code");
  await expect(code(page)).toContainText('pnpm add abgin</span>\n<span class="code-line">pnpm dev');
  await press(page, "code", "vue");
  await expect(code(page)).toContainText('pnpm add abgin</span>\n<span class="code-line">pnpm dev');
  await press(page, "code", "react");
  await expect(code(page)).toContainText('pnpm add abgin</span>{"\\n"}<span className="code-line">pnpm dev');
});

test("every token of the component is listed, and a value you type changes it", async ({ page }) => {
  const errors = await open(page, "component=chip");
  const rows = page.locator("#token-rows tr");
  await expect(rows.locator("th")).toHaveText([
    "--ab-chip-face",
    "--ab-chip-soft-face",
    "--ab-chip-soft-depth",
    "--ab-chip-motion",
    "--ab-chip-color",
    "--ab-chip-content",
    "--ab-chip-fill",
    "--ab-chip-border",
    "--ab-chip-height",
    "--ab-chip-padding",
    "--ab-chip-font-size",
    "--ab-chip-target",
    "--ab-chip-icon",
    "--ab-chip-radius",
    "--ab-chip-origin",
    "--ab-chip-depth",
    "--ab-chip-weight",
    "--ab-chip-ink-shadow",
    "--ab-chip-translate",
    "--ab-chip-transform",
  ]);
  // A token without a value of its own shows the value it falls back to.
  await expect(rows.filter({ hasText: "--ab-chip-radius" }).locator("td").first()).toHaveText("var(--ab-radius-pill)");
  const chip = stage(page).locator("label.chip").first();
  await page.getByLabel("--ab-chip-radius").fill("4px");
  await expect(chip).toHaveCSS("border-top-left-radius", "4px");
  await press(page, "code", "css");
  await expect(code(page)).toHaveText(".chip,\n.chip * {\n  --ab-chip-radius: 4px;\n}\n");
  await page.locator("#reset").click();
  await expect(page.getByLabel("--ab-chip-radius")).toHaveValue("");
  await expect(chip).not.toHaveCSS("border-top-left-radius", "4px");
  await expect(code(page)).toContainText("Nothing to add");
  expect(errors).toEqual([]);
});

test("the look, the theme, the direction, and the width apply to the frame and the address", async ({ page }) => {
  await open(page, "component=segmented");
  const frame = page.locator("#frame iframe");
  const html = stage(page).locator("html");
  await press(page, "look", "glass");
  await expect(html).toHaveAttribute("data-style", "glass");
  await press(page, "theme", "dark");
  await expect(html).toHaveAttribute("data-theme", "dark");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await press(page, "dir", "rtl");
  await expect(html).toHaveAttribute("dir", "rtl");
  await expect(page).toHaveURL(/\?component=segmented&look=glass&theme=dark&dir=rtl$/);
  await press(page, "width", "phone");
  await expect.poll(async () => (await frame.boundingBox())?.width).toBe(390);
  await press(page, "width", "wide");
  await expect.poll(async () => (await frame.boundingBox())?.width).toBeGreaterThan(390);
  await expect(page).toHaveURL(/&width=wide$/);
});

test("a component made for phones starts on a phone-wide screen", async ({ page }) => {
  await open(page, "component=tabbar");
  await expect(page.locator('#view input[name="width"][value="phone"]')).toBeChecked();
  await expect.poll(async () => (await page.locator("#frame iframe").boundingBox())?.width).toBe(390);
  await expect(stage(page).locator(".tabbar-dock")).toBeVisible();
  await expect(page.locator("#hint")).toHaveText("Scroll down to shrink the bar, and up to bring it back.");
});

test("the switches start where the address says", async ({ page }) => {
  await open(page, "component=card&look=glass&theme=dark&dir=rtl&width=phone");
  const html = stage(page).locator("html");
  await expect(html).toHaveAttribute("data-style", "glass");
  await expect(html).toHaveAttribute("data-theme", "dark");
  await expect(html).toHaveAttribute("dir", "rtl");
  for (const value of ["glass", "dark", "rtl", "phone"])
    await expect(page.locator(`#view input[value="${value}"]`)).toBeChecked();
});

test("picking another component opens it, and the address follows", async ({ page }) => {
  await open(page, "component=chip");
  await page.locator("#component").selectOption("calendar");
  await expect(page).toHaveURL(/\?component=calendar$/);
  await expect(page.locator("#title")).toHaveText("Calendar");
  await expect(stage(page).locator(".calendar-day").first()).toBeVisible();
  await expect(page.locator("#setup")).toContainText("It needs JavaScript");
  await expect(page.locator("#setup")).toContainText("@abgin/css/components/calendar.css");
});

test("inside a docs page it hides its own title and picker and tells the page how tall it is", async ({ page }) => {
  await page.addInitScript(() => {
    (window as unknown as { heights: number[] }).heights = [];
    addEventListener("message", (event: MessageEvent<{ abginPlayground?: { height: number } }>) => {
      const height = event.data.abginPlayground?.height;
      if (height) (window as unknown as { heights: number[] }).heights.push(height);
    });
  });
  await open(page, "component=button&embed");
  await expect(page.locator("#pick")).toBeHidden();
  await expect(page.locator("#title")).toHaveClass(/visually-hidden/);
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { heights: number[] }).heights.at(-1) ?? 0))
    .toBeGreaterThan(400);
});

test("Copy puts the code on the clipboard", async ({ page, context, browserName }) => {
  test.skip(browserName !== "chromium", "Only Chromium lets a test read the clipboard.");
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await open(page, "component=badge");
  await page.getByRole("button", { name: "Copy" }).click();
  await expect(page.locator("#copied")).toHaveText("Copied.");
  // Windows hands the text back with its own line endings.
  expect((await page.evaluate(() => navigator.clipboard.readText())).replace(/\r\n/g, "\n")).toBe(
    '<span class="badge badge-success">Paid</span>\n',
  );
});
