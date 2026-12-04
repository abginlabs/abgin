// Application demo (apps/playground/app.html): navigation and overlay components as an application uses them, built for
// production, with rows, menus, and pages that are rendered again and again. Keyboard journeys, glass, direction, and widths.

import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { pageErrors } from "./helpers.ts";

const PAGE = "/apps/playground/dist/app.html";

async function openPage(page: Page, query = ""): Promise<string[]> {
  const errors = pageErrors(page);
  await page.goto(`${PAGE}${query}`);
  await page.locator("html[data-ready]").waitFor({ state: "attached" });
  return errors;
}
const focused = (page: Page): Promise<string> =>
  page.evaluate(() => {
    const el = document.activeElement;
    return el?.id || (el?.getAttribute("aria-label") ?? el?.textContent.trim() ?? "");
  });
const settings = async (page: Page, values: Readonly<Record<string, string>>): Promise<void> => {
  await page.getByRole("button", { name: "Settings" }).click();
  for (const [id, value] of Object.entries(values)) await page.selectOption(`#${id}`, value);
  await page.getByRole("button", { name: "Done" }).click();
  await expect(page.locator("#settings")).toBeHidden();
};

test("create a project with the keyboard: dialog, validation, toast, and focus back on the button", async ({
  page,
}) => {
  const errors = await openPage(page);
  await page.locator("#new").focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("#name")).toBeFocused();
  // An empty name is not accepted.
  await page.keyboard.press("Enter");
  await expect(page.locator("#create")).toBeVisible();
  await page.keyboard.type("Roadmap نقشه راه");
  await page.keyboard.press("Enter");
  await expect(page.locator("#create")).toBeHidden();
  await expect.poll(() => focused(page)).toBe("new");
  await expect(page.locator("#rows tr").first()).toContainText("Roadmap");
  await expect(page.locator(".toast-success")).toContainText("created");
  // Cancel and Escape create nothing.
  await page.keyboard.press("Enter");
  await page.locator("#name").fill("No");
  await page.keyboard.press("Escape");
  await expect(page.locator("#rows tr").first()).toContainText("Roadmap");
  expect(errors).toEqual([]);
});

test("menus of rows that were rendered again work, delete asks first, and undo brings the row back", async ({
  page,
}) => {
  const errors = await openPage(page);
  const first = page.getByRole("button", { name: "Actions of Annual report" });
  await first.focus();
  await page.keyboard.press("ArrowDown");
  await expect.poll(() => focused(page)).toBe("Details");
  await page.keyboard.type("d");
  await expect.poll(() => focused(page)).toBe("Delete…");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog", { name: "Delete project" })).toHaveAccessibleDescription(/Annual report/);
  await expect.poll(() => focused(page)).toBe("Cancel");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Actions of Annual report" })).toHaveCount(0);
  await expect.poll(() => focused(page)).toBe("main");
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByRole("button", { name: "Actions of Annual report" })).toHaveCount(1);
  await expect(page.locator(".toast")).toHaveCount(0);
  // Archive: the row is replaced while its menu closes.
  await page.getByRole("button", { name: "Actions of Website", exact: true }).click();
  await page.getByRole("menuitem", { name: "Archive" }).click();
  await expect(page.locator("#rows tr").nth(1)).toContainText("Archived");
  await page.getByRole("button", { name: "Actions of Website", exact: true }).click();
  await expect(page.getByRole("menuitem", { name: "Activate" })).toBeVisible();
  await page.keyboard.press("Escape");
  expect(errors).toEqual([]);
});

test("pages, filter, details, tabs, and toolbar", async ({ page }) => {
  const errors = await openPage(page);
  await page.getByRole("button", { name: "Next" }).click();
  await expect.poll(() => focused(page)).toBe("Page 2");
  await expect(page.locator("#rows tr").first()).toContainText("Icon set");
  await page.locator("#open-filter").click();
  await page.getByRole("checkbox", { name: "Active" }).uncheck();
  // The popover stays open while its form is used.
  await expect(page.locator("#filter")).toBeVisible();
  await expect(page.locator("#rows tr")).toHaveCount(2);
  await page.keyboard.press("Escape");
  await expect.poll(() => focused(page)).toBe("open-filter");
  // One Tab stop; arrow keys along the toolbar.
  await page.keyboard.press("ArrowRight");
  await expect.poll(() => focused(page)).toBe("open-details");
  await page.keyboard.press("ArrowRight");
  await expect(page.locator("#export-tip")).toBeVisible();
  await expect(page.locator("#export")).toHaveAccessibleDescription("Nothing to export yet");
  await page.keyboard.press("Home");
  await expect.poll(() => focused(page)).toBe("new");
  // A drawer that is not modal: the page stays usable.
  await page.getByRole("button", { name: "Actions of Mobile app" }).click();
  await page.getByRole("menuitem", { name: "Details" }).click();
  await expect(page.locator("#details")).toContainText("Mobile app");
  await page.getByRole("tab", { name: "Activity" }).click();
  await expect(page.locator("#panel-activity")).toBeVisible();
  await expect(page.locator("#details")).toBeHidden();
  await page.keyboard.press("ArrowLeft");
  await expect(page.locator("#panel-list")).toBeVisible();
  expect(errors).toEqual([]);
});

test("loads the behaviors the page has, no engine in the standard appearance, and the engine for glass", async ({
  page,
}) => {
  const scripts: string[] = [];
  page.on("request", (r) => {
    const path = new URL(r.url()).pathname;
    if (path.endsWith(".js")) scripts.push(path.split("/").pop() ?? "");
  });
  const errors = await openPage(page, "?software");
  expect(scripts.filter((s) => /^(engine|webgl-backend|motion-scene)/.test(s))).toEqual([]);
  expect(await page.locator("canvas").count()).toBe(0);
  for (const name of ["tabs", "toolbar", "dropdown", "modal", "drawer", "popover", "tooltip"])
    expect(
      scripts.some((s) => s.startsWith(`${name}-`)),
      `${name} in ${scripts.join()}`,
    ).toBe(true);
  await settings(page, { appearance: "glass" });
  await expect(page.locator(".navbar > [data-abgin-layer]")).toHaveCount(1, { timeout: 15_000 });
  await expect.poll(() => page.locator("#tools [data-abgin-shared]").count(), { timeout: 15_000 }).toBeGreaterThan(1);
  // Overlays over the glass page work as before.
  await page.locator("#open-filter").click();
  await expect(page.locator("#filter")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Ada" }).click();
  await expect(page.locator("#account")).toBeVisible();
  await page.keyboard.press("Escape");
  await settings(page, { appearance: "standard" });
  await expect(page.locator("[data-abgin-layer]")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("direction, theme, and appearance change while overlays are open", async ({ page }) => {
  const errors = await openPage(page);
  await page.getByRole("button", { name: "Settings" }).click();
  const drawer = (): Promise<{ left: number; right: number }> =>
    page.locator("#settings").evaluate((el) => {
      const r = el.getBoundingClientRect();
      return { left: r.left, right: document.documentElement.clientWidth - r.right };
    });
  await expect.poll(async () => Math.round((await drawer()).right)).toBe(0);
  await page.selectOption("#direction", "rtl");
  await expect.poll(async () => Math.round((await drawer()).left)).toBe(0);
  await page.selectOption("#theme", "dark");
  await page.selectOption("#appearance", "lite");
  await expect(page.locator("#settings")).toBeVisible();
  expect(await page.locator("#settings").evaluate((el) => getComputedStyle(el).backdropFilter)).toContain("blur");
  await page.getByRole("button", { name: "Done" }).click();
  // Keys follow: towards the end of the line is left now.
  await page.locator("#new").focus();
  await page.keyboard.press("ArrowLeft");
  await expect.poll(() => focused(page)).toBe("open-filter");
  await page.getByRole("button", { name: "Actions of Annual report" }).click();
  const menu = (): Promise<{ direction: string; aligned: number }> =>
    page.locator('[popover]:popover-open[role="menu"]').evaluate((el) => {
      const r = el.getBoundingClientRect();
      const b = document.querySelector(`[popovertarget="${el.id}"]`)!.getBoundingClientRect();
      return { direction: getComputedStyle(el).direction, aligned: Math.abs(r.left - b.left) };
    });
  expect((await menu()).direction).toBe("rtl");
  // Once it has grown out of its button.
  await expect.poll(async () => (await menu()).aligned).toBeLessThan(2);
  expect(errors).toEqual([]);
});

for (const [appearance, theme, direction] of [
  ["standard", "light", "ltr"],
  ["lite", "dark", "rtl"],
] as const)
  test(`no axe violations: ${appearance}, ${theme}, ${direction}, closed and with a dialog, a menu, and a toast`, async ({
    page,
  }) => {
    // Four analyses of a whole page: slow where several browsers share the machine.
    test.setTimeout(90_000);
    const audit = async (): Promise<string[]> => {
      // Contrast is measured at rest: what opens fades in.
      await expect
        .poll(() => page.evaluate(() => document.getAnimations().filter((x) => x instanceof CSSTransition).length))
        .toBe(0);
      return (await new AxeBuilder({ page }).analyze()).violations.flatMap((v) =>
        v.nodes.map((n) => `${v.id}: ${n.target.join(" ")} ${n.failureSummary ?? ""}`),
      );
    };
    await openPage(page);
    await settings(page, { appearance, theme, direction });
    expect(await audit()).toEqual([]);
    await page.locator("#new").focus();
    await page.keyboard.press("Enter");
    await expect(page.locator("#name")).toBeFocused();
    await page.waitForTimeout(500);
    expect(await audit()).toEqual([]);
    await page.keyboard.type("Audit");
    await page.keyboard.press("Enter");
    await expect(page.locator(".toast")).toHaveCount(1, { timeout: 15_000 });
    expect(await audit()).toEqual([]);
    await page.getByRole("button", { name: "Actions of Audit" }).focus();
    await page.keyboard.press("Enter");
    await page.waitForTimeout(500);
    expect(await audit()).toEqual([]);
  });

for (const width of [320, 375, 768, 1024, 1440])
  test(`${String(width)} px: no overflow, the list of the navbar collapses where it has to, and every overlay fits`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 700 });
    for (const direction of ["ltr", "rtl"]) {
      await openPage(page);
      await settings(page, { direction });
      const fits = async (selector: string): Promise<void> => {
        const box = await page.locator(selector).evaluate((el) => {
          const r = el.getBoundingClientRect();
          return { left: r.left, right: r.right, top: r.top, bottom: r.bottom };
        });
        const label = `${selector} ${direction} ${JSON.stringify(box)}`;
        expect(box.left, label).toBeGreaterThanOrEqual(-0.5);
        expect(box.right, label).toBeLessThanOrEqual(width + 0.5);
        expect(box.top, label).toBeGreaterThanOrEqual(-0.5);
        expect(box.bottom, label).toBeLessThanOrEqual(700.5);
      };
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
      ).toBe(0);
      const toggle = page.locator(".navbar-toggle");
      expect(await toggle.isVisible()).toBe(width < 768);
      if (width < 768) {
        await toggle.click();
        await expect(page.locator("#sections")).toBeVisible();
        await fits("#sections");
        await page.keyboard.press("Escape");
      }
      await page.getByRole("button", { name: "Ada" }).click();
      await page.waitForTimeout(350);
      await fits("#account");
      await page.keyboard.press("Escape");
      await page.locator("#open-filter").click();
      await page.waitForTimeout(350);
      await fits("#filter");
      await page.keyboard.press("Escape");
      await page.locator("#new").click();
      await page.waitForTimeout(450);
      await fits("#create .modal-box");
      await page.keyboard.press("Escape");
    }
  });
