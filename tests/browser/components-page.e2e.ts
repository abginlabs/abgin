// Core components page (apps/playground/components.html): every component can be chosen, every family of its modifiers changes
// the preview, the markup shown is the markup that is drawn, behaviors work in it, and the glass design uses the engine only
// when it is asked for. The page is also an application of the components: its own controls are tested here.

import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { pageErrors } from "./helpers.ts";

const PAGE = "/apps/playground/dist/components.html";
const names = (
  JSON.parse(readFileSync(new URL("../../packages/css/dist/components.json", import.meta.url), "utf8")) as {
    components: { name: string; base: string }[];
  }
).components;

async function openPage(page: Page, query = ""): Promise<string[]> {
  const errors = pageErrors(page);
  await page.goto(`${PAGE}${query}`);
  await page.locator("html[data-ready]").waitFor({ state: "attached" });
  return errors;
}

test("every component of the registry can be chosen; its markup, notes, and variants are shown", async ({ page }) => {
  const errors = await openPage(page);
  await expect(page.locator("#component option")).toHaveCount(names.length);
  for (const { name, base } of names) {
    await page.selectOption("#component", name);
    await expect(page.locator(`#specimen .${base}`).first()).toBeAttached();
    await expect(page.locator("#markup")).toContainText(`class="${base}`);
    await expect(page.locator("#notes")).not.toBeEmpty();
    expect(await page.locator("#gallery .gallery-row").count(), name).toBeGreaterThan(0);
    // The markup shown is the markup drawn, but for what a behavior adds.
    const same = await page.evaluate(() => {
      const template = document.createElement("template");
      template.innerHTML = document.getElementById("markup")?.textContent ?? "";
      const clean = (root: ParentNode): string =>
        [...root.querySelectorAll("*:not(.tabs-indicator)")]
          .map((el) => `${el.localName}.${el.getAttribute("class") ?? ""}`)
          .join(",");
      return clean(template.content) === clean(document.getElementById("specimen") as HTMLElement);
    });
    expect(same, name).toBe(true);
    expect(page.url()).toContain(`#${name}`);
  }
  expect(errors).toEqual([]);
});

test("color, variant, size, shape, and state change the preview and its markup", async ({ page }) => {
  await openPage(page, "#button");
  const button = page.locator("#specimen .btn");
  await page.selectOption("#color", "error");
  await page.selectOption("#variant", "outline");
  await page.selectOption("#size", "lg");
  await page.selectOption("#shape", "pill");
  await page.getByRole("checkbox", { name: "btn-wide" }).check();
  await expect(button).toHaveClass("btn btn-error btn-outline btn-lg btn-pill btn-wide");
  await page.selectOption("#state", "disabled");
  await expect(button).toBeDisabled();
  await expect(page.locator("#markup")).toHaveText(
    `<button type="button" class="btn btn-error btn-outline btn-lg btn-pill btn-wide" disabled>Error</button>`,
  );
  // Families the component does not have are not offered: a divider has colors, and nothing else.
  await page.selectOption("#component", "divider");
  await expect(page.locator(`[data-family="color"]`)).toBeVisible();
  for (const family of ["variant", "size", "shape", "state", "placement"])
    await expect(page.locator(`[data-family="${family}"]`)).toBeHidden();
  await page.selectOption("#component", "checkbox");
  await page.selectOption("#state", "indeterminate");
  expect(await page.locator("#specimen input").evaluate((el: HTMLInputElement) => el.indeterminate)).toBe(true);
});

test("design, theme, direction, and material configure the preview only", async ({ page }) => {
  const requests: string[] = [];
  page.on("request", (r) => requests.push(new URL(r.url()).pathname));
  await openPage(page, "#button");
  expect(await page.locator("canvas").count()).toBe(0);
  expect(requests.filter((p) => /engine|webgl-backend/.test(p))).toEqual([]);
  const fill = (): Promise<string> =>
    page.locator("#specimen .btn").evaluate((el) => getComputedStyle(el).backgroundColor);
  const panel = (): Promise<string> => page.locator("#controls").evaluate((el) => getComputedStyle(el).backgroundColor);
  const before = [await fill(), await panel()];
  await page.selectOption("#theme", "dark");
  await page.selectOption("#direction", "rtl");
  await page.selectOption("#design", "lite");
  expect(
    await page
      .locator("#specimen .btn")
      .evaluate((el) => [getComputedStyle(el).direction, getComputedStyle(el).backdropFilter !== "none"]),
  ).toEqual(["rtl", true]);
  expect(await fill()).not.toBe(before[0]);
  expect(await panel()).toBe(before[1]);
  await page.selectOption("#material", "frosted");
  await expect(page.locator("#preview")).toHaveAttribute("data-material", "frosted");
  // CSS glass needs no engine either.
  expect(requests.filter((p) => /engine|webgl-backend/.test(p))).toEqual([]);
  await page.selectOption("#theme", "brand");
  await page.selectOption("#color", "primary");
  expect(await page.locator("#specimen .btn").evaluate((el) => getComputedStyle(el).borderTopLeftRadius)).toBe("16px");
});

test("the glass design is drawn by the engine, the backend is shown, and Standard releases it", async ({ page }) => {
  const errors = await openPage(page, "?software#card");
  await page.selectOption("#state", "glass surface");
  await page.selectOption("#design", "glass");
  await expect(page.locator("#engine")).toContainText("webgl2 (ready)", { timeout: 15_000 });
  await expect(page.locator("#engine")).toContainText("overlay: layer", { timeout: 15_000 });
  await page.selectOption("#component", "button");
  await expect(page.locator("#engine")).toContainText("control: layer", { timeout: 15_000 });
  await page.selectOption("#design", "standard");
  await expect(page.locator("[data-abgin-layer]")).toHaveCount(0);
  await expect(page.locator("#engine")).toContainText("idle", { timeout: 15_000 });
  expect(errors).toEqual([]);
});

test("behaviors work in the preview: menus, dialogs, tabs, tooltips, and toasts, with their placement and configuration", async ({
  page,
}) => {
  const errors = await openPage(page, "#dropdown");
  // The page also shows a tooltip-open, which stays open beside its button.
  const open = (): Promise<string> =>
    page.evaluate(() =>
      [...document.querySelectorAll(":popover-open:not(.tooltip-open), dialog[open]")].map((el) => el.id).join(),
    );
  await page.selectOption("#placement", "block-start end");
  await page.locator("#specimen .btn").focus();
  await page.keyboard.press("ArrowDown");
  await expect.poll(() => page.evaluate(() => document.activeElement?.textContent)).toBe("New");
  await expect(page.locator("#engine")).toContainText("demo-menu");
  // Where it is once it has grown out of its button.
  await expect
    .poll(() =>
      page.evaluate(() => {
        const button = document.querySelector("#specimen .btn")!.getBoundingClientRect();
        const panel = document.getElementById("demo-menu")!.getBoundingClientRect();
        return panel.bottom <= button.top && Math.abs(panel.right - button.right) < 1.5;
      }),
    )
    .toBe(true);
  await page.keyboard.press("Escape");
  await page.selectOption("#direction", "rtl");
  await page.selectOption("#state", "submenu");
  await page.locator("#specimen .btn").focus();
  await page.keyboard.press("ArrowDown");
  await expect.poll(open).toBe("demo-menu");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowLeft");
  await expect.poll(open).toBe("demo-menu,demo-recent");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");

  await page.selectOption("#component", "modal");
  await page.locator("#specimen .btn").first().click();
  await expect.poll(open).toBe("demo-modal");
  await page.keyboard.press("Escape");
  await expect.poll(open).toBe("");
  await page.selectOption("#component", "drawer");
  await page.selectOption("#state", "not modal");
  await page.locator("#specimen .btn").first().click();
  await expect.poll(open).toBe("demo-drawer");
  await page.keyboard.press("Escape");
  await page.selectOption("#component", "tabs");
  await page.locator("#demo-tab1").click();
  await expect(page.locator("#demo-panel1")).toBeVisible();
  await expect(page.locator("#engine")).toContainText("abgin:select");
  await page.selectOption("#component", "tooltip");
  // The behavior is loaded when the first tooltip is shown on the page: a pointer that rested meanwhile moves again.
  await expect(async () => {
    await page.mouse.move(2, 2);
    await page.locator("#specimen .btn").hover();
    await expect.poll(open, { timeout: 2000 }).toBe("demo-tip");
  }).toPass();
  await page.mouse.move(2, 2);
  await page.selectOption("#component", "toast");
  await page.selectOption("#color", "success");
  await page.selectOption("#placement", "block-start start");
  await page.selectOption("#design", "lite");
  await page.locator("#toast").click();
  const toast = page.locator(".toast-region .toast");
  await expect(toast).toHaveClass("toast toast-success");
  expect(await toast.evaluate((el) => getComputedStyle(el).backdropFilter)).toContain("blur");
  expect(errors).toEqual([]);
});

test("the markup can be copied", async ({ page, context, browserName }) => {
  if (browserName === "chromium") await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await openPage(page, "#badge");
  await page.selectOption("#color", "success");
  await page.locator("#copy").click();
  await expect(page.locator("#copied")).not.toBeEmpty();
  if (browserName === "chromium")
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
      `<span class="badge badge-success">Success</span>`,
    );
});

test("the page works with the keyboard", async ({ page }) => {
  await openPage(page, "#button");
  await page.keyboard.press("Tab");
  await expect(page.locator(".skip-link")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "application demo" })).toBeFocused();
  await page.keyboard.press("Tab");
  // Firefox makes the panel itself a tab stop while it scrolls.
  if (await page.locator("#controls").evaluate((el) => el === document.activeElement)) await page.keyboard.press("Tab");
  await expect(page.locator("#component")).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(page.locator("#notes")).not.toBeEmpty();
  expect(await page.locator("#component").inputValue()).not.toBe("button");
});

for (const [name, theme, scheme] of [
  ["button", "light", "light"],
  ["field", "dark", "dark"],
  ["table", "light", "dark"],
  ["tabs", "dark", "light"],
  ["dropdown", "light", "light"],
  ["navbar", "dark", "dark"],
  ["toast", "light", "light"],
] as const)
  test(`no axe violations: ${name}, ${theme} preview on a ${scheme} page`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await openPage(page, `#${name}`);
    await page.selectOption("#theme", theme);
    // Toasts fade in when they are first drawn.
    await expect
      .poll(() => page.evaluate(() => document.getAnimations().filter((x) => x instanceof CSSTransition).length))
      .toBe(0);
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target.join(" ")}`))).toEqual([]);
  });

for (const width of [320, 375, 768, 1024, 1440])
  test(`no overflow at ${String(width)} px for any component`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await openPage(page);
    const wide: string[] = [];
    for (const { name } of names) {
      await page.selectOption("#component", name);
      for (const direction of ["ltr", "rtl"]) {
        await page.selectOption("#direction", direction);
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        );
        if (overflow > 0) wide.push(`${name} ${direction} ${String(overflow)}`);
      }
    }
    expect(wide).toEqual([]);
  });
