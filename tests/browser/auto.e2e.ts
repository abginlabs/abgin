// Automatic mounting in pages that change (Phase 12, D-99): an element that gains or loses a component class while it stays
// in the page, content that a framework morphs in place (Livewire) or replaces on navigation, a shadow root that only
// `refresh()` reaches, and repeated calls. Nothing is mounted twice, nothing stays mounted on an element that left, and no
// glass module is loaded.

import { expect, test, type Page } from "@playwright/test";
import type { Auto } from "@abgin/ui/auto";
import { CSS, pageErrors } from "./helpers.ts";
import { overlayPage } from "./overlay-helpers.ts";

declare global {
  interface Window {
    auto: Auto;
  }
}

const TABS = (cls = "tabs", id = "tabs"): string =>
  `<div class="${cls}" id="${id}"><div class="tabs-list" role="tablist" aria-label="Sections"><button type="button" class="tab" role="tab" id="${id}-1" aria-controls="${id}-p1" aria-selected="true">One</button><button type="button" class="tab" role="tab" id="${id}-2" aria-controls="${id}-p2" aria-selected="false">Two</button></div><div role="tabpanel" id="${id}-p1">First</div><div role="tabpanel" id="${id}-p2">Second</div></div>`;

/** Starts automatic mounting on the document and records the requested modules. */
async function start(page: Page, body: string): Promise<string[]> {
  const requests: string[] = [];
  page.on("request", (r) => {
    const path = new URL(r.url()).pathname;
    if (/^\/packages\/(ui|glass)\/dist\//.test(path)) requests.push(path);
  });
  await overlayPage(page, [CSS.all], `<main id="app">${body}</main>`);
  await page.evaluate(async () => {
    const { autoInit } = await import("@abgin/ui/auto");
    const { createScope } = await import("@abgin/core/lifecycle");
    window.scope = createScope();
    window.auto = autoInit(window.scope);
    await window.auto.ready;
  });
  return requests;
}

const indicators = (page: Page): Promise<number> => page.locator(".tabs-indicator").count();

test.describe("automatic mounting of changing pages", () => {
  test("a class added to an element in the page mounts it; a class removed releases it", async ({ page }) => {
    const errors = pageErrors(page);
    const requests = await start(page, TABS("panel-group"));
    const idle = await page.evaluate(() => window.live());
    expect(await indicators(page)).toBe(0);
    for (let i = 0; i < 3; i++) {
      await page.evaluate(() => {
        document.getElementById("tabs")!.classList.add("tabs");
      });
      await expect(page.locator("#tabs .tabs-indicator")).toHaveCount(1);
      await page.locator("#tabs-2").click();
      await expect(page.locator("#tabs-p2")).toBeVisible();
      await page.locator("#tabs-1").focus();
      await page.keyboard.press("ArrowRight");
      await expect(page.locator("#tabs-2")).toBeFocused();
      await page.evaluate(() => {
        document.getElementById("tabs")!.classList.remove("tabs");
      });
      await expect(page.locator(".tabs-indicator")).toHaveCount(0);
      await expect.poll(() => page.evaluate(() => window.live())).toEqual(idle);
    }
    // Other class changes of a mounted element change nothing.
    await page.evaluate(() => {
      document.getElementById("tabs")!.classList.add("tabs");
    });
    await expect(page.locator(".tabs-indicator")).toHaveCount(1);
    await page.evaluate(() => {
      document.getElementById("tabs")!.classList.add("tabs-lg", "something");
    });
    await page.waitForTimeout(50);
    expect(await indicators(page)).toBe(1);
    expect(requests.filter((r) => r.includes("/glass/"))).toEqual([]);
    expect(requests.filter((r) => r.endsWith("/tabs.js"))).toHaveLength(1);
    expect(errors).toEqual([]);
  });

  test("a behavior of the whole page starts when its class appears on an element", async ({ page }) => {
    const requests = await start(
      page,
      `<button type="button" class="btn" id="open" popovertarget="pop">Open</button><div id="pop" popover>Content</div>`,
    );
    expect(requests.filter((r) => r.endsWith("/popover.js"))).toEqual([]);
    await page.evaluate(() => {
      document.getElementById("pop")!.classList.add("popover");
    });
    await expect.poll(() => requests.filter((r) => r.endsWith("/popover.js")).length).toBe(1);
    await page.locator("#open").click();
    await expect(page.locator("#open")).toHaveAttribute("aria-expanded", "true");
  });

  test("`only` and autoMount() start the behaviors that are named, and load no others", async ({ page }) => {
    const requests = await start(page, "");
    const mounted = await page.evaluate(
      async ({ tabs }) => {
        window.scope.dispose();
        const app = document.getElementById("app")!;
        const { createScope } = await import("@abgin/core/lifecycle");
        const { autoInit } = await import("@abgin/ui/auto");
        const { autoMount } = await import("@abgin/ui/auto-mount");
        const count = async (begin: (scope: ReturnType<typeof createScope>) => Auto) => {
          app.innerHTML = `${tabs}<div class="toolbar" role="toolbar" aria-label="x"><button>a</button><button>b</button></div>`;
          const scope = createScope();
          await begin(scope).ready;
          const found = [
            app.querySelectorAll(".tabs-indicator").length,
            app.querySelectorAll('[tabindex="-1"]').length,
          ];
          scope.dispose();
          return found;
        };
        return [
          await count((scope) => autoInit(scope, document, { only: ["tabs"] })),
          await count((scope) => autoMount(scope, [["tabs", async () => (await import("@abgin/ui/tabs")).tabs]])),
        ];
      },
      { tabs: TABS() },
    );
    // The second tab is out of the Tab order, the second button of the toolbar isn't.
    expect(mounted).toEqual([
      [1, 1],
      [1, 1],
    ]);
    expect(requests.filter((path) => path.endsWith("/toolbar.js"))).toEqual([]);
  });

  test("content morphed in place (as Livewire does) keeps one mount and follows the new markup", async ({ page }) => {
    const errors = pageErrors(page);
    await start(page, TABS());
    const idle = await page.evaluate(() => window.live());
    const fresh = (html: string): void => {
      const template = document.createElement("template");
      template.innerHTML = html;
      const list = document.querySelector("#tabs .tabs-list")!;
      // A morph keeps the list and replaces what differs from the server's markup: the tabs, and the mark it never sent.
      list.replaceChildren(...template.content.querySelector(".tabs-list")!.childNodes);
    };
    for (let i = 0; i < 4; i++) {
      await page.evaluate(fresh, TABS());
      await expect(page.locator("#tabs .tabs-indicator")).toHaveCount(1);
      await page.locator("#tabs-2").click();
      await expect(page.locator("#tabs-p2")).toBeVisible();
    }
    // A change that replaces a part the behavior holds (the list itself) needs refresh().
    for (let i = 0; i < 4; i++) {
      await page.evaluate((html) => {
        const template = document.createElement("template");
        template.innerHTML = html;
        document.getElementById("tabs")!.replaceChildren(...template.content.firstElementChild!.childNodes);
      }, TABS());
      await page.evaluate(() => window.auto.refresh(document.getElementById("tabs")!));
      await expect(page.locator("#tabs .tabs-indicator")).toHaveCount(1);
      await page.locator("#tabs-2").click();
      await expect(page.locator("#tabs-p2")).toBeVisible();
      await page.locator("#tabs-2").focus();
      await page.keyboard.press("ArrowLeft");
      await expect(page.locator("#tabs-1")).toBeFocused();
    }
    await expect.poll(() => page.evaluate(() => window.live())).toEqual(idle);
    expect(errors).toEqual([]);
  });

  test("pages replaced again and again leave nothing mounted on elements that left", async ({ page }) => {
    const errors = pageErrors(page);
    await start(page, "");
    const idle = await page.evaluate(() => window.live());
    for (let i = 0; i < 8; i++) {
      await page.evaluate(
        (html) => {
          document.getElementById("app")!.innerHTML = html;
        },
        TABS("tabs", `tabs${String(i)}`) + TABS("tabs", `other${String(i)}`),
      );
      await expect(page.locator(".tabs-indicator")).toHaveCount(2);
      // A navigation that swaps the whole body, as `wire:navigate` and Turbo do.
      await page.evaluate(() => {
        const body = document.body.cloneNode(false) as HTMLElement;
        body.innerHTML = '<main id="app"></main>';
        document.documentElement.replaceChild(body, document.body);
      });
      await expect.poll(() => page.evaluate(() => window.live())).toEqual(idle);
    }
    expect(errors).toEqual([]);
  });

  test("refresh() reaches a shadow root, mounts once however often it is called, and stops with the scope", async ({
    page,
  }) => {
    await start(page, `<div id="host"></div>`);
    await page.evaluate((html) => {
      const root = document.getElementById("host")!.attachShadow({ mode: "open" });
      root.innerHTML = html;
    }, TABS());
    const inside = page.locator("#host .tabs-indicator");
    await page.waitForTimeout(50);
    expect(await inside.count()).toBe(0);
    await page.evaluate(async () => {
      const root = document.getElementById("host")!.shadowRoot!;
      await window.auto.refresh(root);
      await window.auto.refresh(root);
      await Promise.all([window.auto.refresh(root), window.auto.refresh()]);
    });
    await expect(inside).toHaveCount(1);
    await page.locator("#host #tabs-2").click();
    await expect(page.locator("#host #tabs-p2")).toBeVisible();
    await page.evaluate(async () => {
      window.scope.dispose();
      await window.auto.refresh();
    });
    await expect(inside).toHaveCount(0);
    expect((await page.evaluate(() => window.live())).observers).toBe(0);
  });
});
