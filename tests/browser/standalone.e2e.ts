// The standalone module of `@abgin/abgin` as built (D-100): importing it does nothing, `start()` mounts what the page
// contains and returns the same instance when called again, `stop()` releases everything, and glass code is requested only
// when `start({ glass })` asks for it.

import { expect, test, type Page } from "@playwright/test";
import packageManifest from "../../packages/abgin/package.json" with { type: "json" };
import { CSS, pageErrors } from "./helpers.ts";
import { overlayPage } from "./overlay-helpers.ts";

const MODULE = "/packages/abgin/dist/abgin.js";
const TABS = `<div class="tabs" id="tabs"><div class="tabs-list" role="tablist" aria-label="Sections"><button type="button" class="tab" role="tab" id="t1" aria-controls="p1" aria-selected="true">One</button><button type="button" class="tab" role="tab" id="t2" aria-controls="p2" aria-selected="false">Two</button></div><div role="tabpanel" id="p1">1</div><div role="tabpanel" id="p2">2</div></div>`;

interface App {
  ready: Promise<void>;
  refresh(node?: ParentNode): Promise<void>;
  toaster(): Promise<{ show(message: string): unknown }>;
  stop(): void;
}
declare global {
  interface Window {
    abgin: { start: (options?: object) => App; version: string };
    app: App;
  }
}

function chunks(page: Page): string[] {
  const list: string[] = [];
  page.on("request", (r) => {
    const path = new URL(r.url()).pathname;
    if (path.startsWith("/packages/abgin/dist/")) list.push(path.replace("/packages/abgin/dist/", ""));
  });
  return list;
}

test("importing does nothing; start() mounts once; stop() releases everything", async ({ page }) => {
  const errors = pageErrors(page);
  const requested = chunks(page);
  await overlayPage(page, [CSS.all], TABS);
  const idle = await page.evaluate(() => window.live());
  await page.evaluate(async (url) => {
    window.abgin = (await import(url)) as Window["abgin"];
  }, MODULE);
  expect(await page.evaluate(() => window.live())).toEqual(idle);
  expect(await page.locator(".tabs-indicator").count()).toBe(0);
  expect(await page.evaluate(() => window.abgin.version)).toBe(packageManifest.version);
  expect(requested).toEqual(["abgin.js"]);

  const same = await page.evaluate(async () => {
    window.app = window.abgin.start();
    await window.app.ready;
    return window.abgin.start() === window.app;
  });
  expect(same).toBe(true);
  await expect(page.locator(".tabs-indicator")).toHaveCount(1);
  await page.locator("#t2").click();
  await expect(page.locator("#p2")).toBeVisible();
  await page.evaluate(async () => {
    (await window.app.toaster()).show("Saved.");
  });
  await expect(page.locator(".toast")).toContainText("Saved.");
  // Nothing of glass. The toast brings the small motion helpers it moves with; the motion of glass is motion-scene.
  expect(requested.filter((p) => /glass|engine|webgl|optics|motion-scene/.test(p))).toEqual([]);
  expect(requested.filter((p) => p.includes("motion")).map((p) => p.replace(/-[\w-]{8}\.js$/, ""))).toEqual([
    "chunks/motion",
  ]);

  await page.evaluate(() => {
    window.app.stop();
    window.app.stop();
  });
  await expect(page.locator(".tabs-indicator")).toHaveCount(0);
  await expect(page.locator(".toast")).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => window.live())).toEqual(idle);
  // A new start after stop() starts from scratch.
  await page.evaluate(async () => {
    window.app = window.abgin.start();
    await window.app.ready;
  });
  await expect(page.locator(".tabs-indicator")).toHaveCount(1);
  expect(errors).toEqual([]);
});

test("start({ glass }) loads the glass chunk; the engine only where a glass surface needs it", async ({ page }) => {
  const requested = chunks(page);
  await overlayPage(page, [CSS.all], `<button type="button" class="btn">Standard</button>`);
  await page.evaluate(async (url) => {
    const { start } = (await import(url)) as Window["abgin"];
    window.app = start({ glass: true });
    await window.app.ready;
  }, MODULE);
  await expect.poll(() => requested.some((p) => /^chunks\/glass-/.test(p))).toBe(true);
  await page.waitForTimeout(300);
  // No element has the glass design: the loader does not import the engine.
  expect(requested.filter((p) => /^chunks\/(engine|webgl-backend|motion-scene)-/.test(p))).toEqual([]);
  await page.evaluate(() => {
    window.app.stop();
  });
});

test("start() starts a look switcher on the page, from a chunk of its own, and stop() lets go of it", async ({
  page,
}) => {
  const errors = pageErrors(page);
  await overlayPage(
    page,
    [CSS.all, "/packages/css/dist/components/look-switch.css"],
    `<form class="look-switch" aria-label="Look"><fieldset class="field"><legend class="field-label">Light or dark</legend>
      <button type="button" class="btn btn-circle" aria-pressed="false" aria-label="Dark" data-look="dark">D</button>
    </fieldset></form>`,
  );
  await page.emulateMedia({ colorScheme: "light" });
  await page.evaluate(async (url) => {
    window.abgin = (await import(url)) as Window["abgin"];
    window.app = window.abgin.start();
    await window.app.ready;
  }, MODULE);
  const dark = page.getByRole("button", { name: "Dark" });
  await expect.poll(async () => dark.click().then(() => page.locator("html").getAttribute("data-theme"))).toBe("dark");
  await page.evaluate(() => {
    window.app.stop();
  });
  await dark.click();
  expect(await page.locator("html").getAttribute("data-theme")).toBe("dark");
  expect(errors).toEqual([]);
});
