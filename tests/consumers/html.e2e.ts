// examples/html as installed from the abgin tarball: a page with CSS only, and a page with the standalone module.

import { expect, test } from "@playwright/test";
import { dropdownWorks, mirrored, modalWorks, problems, requests, shot, STATIC, styled, tabsWork } from "./helpers.ts";

test("CSS only: the components are drawn and no script is loaded", async ({ page }, info) => {
  const errors = problems(page);
  const loaded = requests(page);
  await page.goto(`${STATIC}/html/index.html`);
  await styled(page, ".btn-primary");
  await styled(page, ".card");
  await shot(page, info.project.name, "html-css-only");
  expect(loaded.filter((p) => p.endsWith(".js"))).toEqual([]);
  expect(loaded).toEqual(["/html/node_modules/@abgin/abgin/dist/css/standard.css"]);
  // A popover opens the menu without a script.
  await page.locator("#account-button").click();
  expect(await page.locator("#account").evaluate((el) => el.matches(":popover-open"))).toBe(true);
  expect(errors).toEqual([]);
});

test("CSS only: Glass uses the packed stylesheet and native controls", async ({ page }) => {
  const loaded = requests(page);
  const url = `${STATIC}/html/index.html`;
  await page.route(url, async (route) => {
    const response = await route.fetch();
    const body = (await response.text())
      .replace('data-theme="auto"', 'data-theme="auto" data-design="glass"')
      .replace("/dist/css/standard.css", "/dist/css/abgin.css");
    await route.fulfill({ response, body });
  });
  await page.goto(url);
  await expect(page.locator(".navbar")).toHaveCSS("backdrop-filter", /blur\(/);
  await page.locator("#account-button").click();
  await expect(page.locator("#account:popover-open")).toHaveCount(1);
  expect(loaded).toEqual(["/html/node_modules/@abgin/abgin/dist/css/abgin.css"]);
});

test("plain JavaScript: behaviors load when the page needs them; the GPU engine does not", async ({ page }, info) => {
  const errors = problems(page);
  const loaded = requests(page);
  await page.goto(`${STATIC}/html/app.html`);
  await page.waitForFunction(() => "abginApp" in window);
  await page.evaluate(() => (window as unknown as { abginApp: { ready: Promise<void> } }).abginApp.ready);
  await tabsWork(page, "#releases", "#tab-current", "#tab-planned");
  await dropdownWorks(page, "#view-button");
  await modalWorks(page, "#open", "#publish");
  await page.locator("#notify").click();
  await expect(page.locator(".toast")).toContainText("The team was notified.");
  // Inserted content is mounted without a call.
  await page.locator("#add").click();
  await page.locator("#add").click();
  await expect(page.locator("#more .tabs-indicator")).toHaveCount(2);
  // The toast brings the small motion helpers it moves with; the motion of glass is motion-scene.
  expect(loaded.filter((p) => /glass|engine|webgl|optics|motion-scene/.test(p))).toEqual([]);
  expect(loaded[0]).toBe("/html/node_modules/@abgin/abgin/dist/css/abgin.css");
  expect(loaded.filter((p) => p.endsWith("/abgin.js"))).toHaveLength(1);
  // Direction and theme are attributes.
  await page.locator("#view-button").click();
  await page.locator('[data-value="rtl"]').click();
  await mirrored(page, "#view-button");
  await page.evaluate(() => {
    document.documentElement.dataset["design"] = "glass";
    document.documentElement.dataset["theme"] = "dark";
  });
  await shot(page, info.project.name, "html-app-glass-dark-rtl");
  expect(errors).toEqual([]);
});

test("plain JavaScript: the glass engine is loaded only when the page asks for it", async ({ page }) => {
  const loaded = requests(page);
  await page.goto(`${STATIC}/html/app.html?engine`);
  await page.waitForFunction(() => "abginApp" in window);
  await expect.poll(() => loaded.some((p) => /\/chunks\/glass-/.test(p))).toBe(true);
  // The page is standard: no glass surface needs the engine.
  await page.waitForTimeout(300);
  expect(loaded.filter((p) => /\/chunks\/(engine|webgl-backend)-/.test(p))).toEqual([]);
});

test("a separate shadow root mounts, refreshes and stops from the packed standalone module", async ({ page }) => {
  const errors = problems(page);
  const loaded = requests(page);
  await page.goto(`${STATIC}/html/index.html`);
  await page.evaluate(async (entry) => {
    const { start } = (await import(entry)) as typeof import("../../packages/abgin/src/index.ts");
    const host = document.createElement("div");
    host.id = "consumer-shadow";
    document.body.append(host);
    const root = host.attachShadow({ mode: "open" });
    const template = document.createElement("template");
    template.innerHTML = `<div id="shadow-tabs"><div role="tablist" aria-label="Shadow tabs"><button type="button" id="shadow-first" role="tab" aria-selected="true" aria-controls="shadow-panel-first">First</button><button type="button" id="shadow-second" role="tab" aria-selected="false" aria-controls="shadow-panel-second">Second</button></div><div id="shadow-panel-first" role="tabpanel">First panel</div><div id="shadow-panel-second" role="tabpanel" hidden>Second panel</div></div>`;
    root.append(template.content.cloneNode(true));
    const app = start({ root });
    await app.ready;
    const tabs = root.querySelector("#shadow-tabs")!;
    const count = (): number => root.querySelectorAll(".tabs-indicator").length;
    if (count()) throw new Error("Unclassified element was mounted");
    tabs.classList.add("tabs");
    await app.refresh(tabs);
    if (count() !== 1 || start({ root }) !== app) throw new Error("Shadow root was not mounted once");
    host.addEventListener("release-tabs", () => {
      tabs.classList.remove("tabs");
    });
    host.addEventListener("replace-tabs", () => {
      const replacement = template.content.firstElementChild!.cloneNode(true) as Element;
      replacement.classList.add("tabs");
      tabs.replaceWith(replacement);
    });
    host.addEventListener("stop-tabs", () => {
      app.stop();
      app.stop();
    });
  }, `${STATIC}/html/node_modules/@abgin/abgin/dist/abgin.js`);
  const host = page.locator("#consumer-shadow");
  const indicator = host.locator(".tabs-indicator");
  await tabsWork(page, "#shadow-tabs", "#shadow-first", "#shadow-second");
  await host.dispatchEvent("release-tabs");
  await expect(indicator).toHaveCount(0);
  await host.dispatchEvent("replace-tabs");
  await expect(indicator).toHaveCount(1);
  await tabsWork(page, "#shadow-tabs", "#shadow-first", "#shadow-second");
  await host.dispatchEvent("stop-tabs");
  await expect(indicator).toHaveCount(0);
  expect(loaded.filter((path) => /\/chunks\/(glass|engine|webgl|motion)/.test(path))).toEqual([]);
  expect(errors).toEqual([]);
});
