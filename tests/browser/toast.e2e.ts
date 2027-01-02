// Toasts and automatic mounting (Phase 11) in real browsers: announcements, the queue, timers, focus, dialogs, direction, pages
// that are replaced, and that only what a page needs is loaded.

import { expect, test, type Page } from "@playwright/test";
import type { Scope } from "@abgin/core/lifecycle";
import type { Toast, Toaster, ToasterOptions, ToastOptions } from "@abgin/ui/toast";
import { CSS, pageErrors } from "./helpers.ts";
import { active, isOpen, overlayPage, rect } from "./overlay-helpers.ts";

declare global {
  interface Window {
    toaster: Toaster;
    toasts: Toast[];
    scope: Scope;
  }
}

async function toasterPage(
  page: Page,
  body = "",
  options: Omit<ToasterOptions, "container" | "document"> = {},
  motion = false,
): Promise<void> {
  await overlayPage(page, [CSS.all], `<button type="button" id="before">b</button>${body}`, { motion });
  await page.evaluate(async (options) => {
    const { createToaster } = await import("@abgin/ui/toast");
    const { createScope } = await import("@abgin/core/lifecycle");
    window.scope = createScope();
    window.toaster = createToaster(window.scope, options);
    window.toasts = [];
  }, options);
}
const show = (page: Page, options: Omit<ToastOptions, "onClose" | "action"> | string): Promise<void> =>
  page.evaluate((options) => {
    window.toasts.push(window.toaster.show(options));
  }, options);
const texts = (page: Page): Promise<string[]> =>
  page
    .locator(".toast")
    .allInnerTexts()
    .then((all) => all.map((t) => t.replace(/\s+/g, " ").trim()));
const counts = (page: Page): Promise<[number, number]> =>
  page.evaluate(() => [window.toaster.shown, window.toaster.waiting]);

test.describe("toast", () => {
  test("a message is read once, politely, in a region that exists before it; errors interrupt; focus does not move", async ({
    page,
  }) => {
    const errors = pageErrors(page);
    await toasterPage(page);
    await page.evaluate(() => {
      const record = (n: Node): void => {
        if (n instanceof HTMLElement && n.classList.contains("toast"))
          window.log.push(
            `${n.parentElement?.getAttribute("aria-live") ?? "none"}: ${n.querySelector("p")?.textContent ?? ""}`,
          );
      };
      new MutationObserver((records) => {
        for (const r of records) r.addedNodes.forEach(record);
      }).observe(document.body, { childList: true, subtree: true });
    });
    await page.locator("#before").focus();
    // The region is there, and empty, before the first message.
    const first = await page.evaluate(() => {
      window.toasts.push(window.toaster.show("Saved"));
      const region = document.querySelector(".toast-region");
      return [region?.querySelectorAll("[aria-live]").length ?? 0, region?.querySelectorAll(".toast").length ?? 0];
    });
    expect(first).toEqual([2, 0]);
    await expect(page.locator(".toast")).toHaveCount(1);
    await show(page, { message: "Failed", color: "error", title: "Upload" });
    await expect(page.locator(".toast")).toHaveCount(2);
    expect(await active(page)).toBe("before");
    expect(await page.evaluate(() => window.log)).toEqual(["polite: Saved", "assertive: Failed"]);
    await expect(page.getByRole("region", { name: "Notifications" })).toBeVisible();
    // No second announcement by a role, and no button on one that goes by itself.
    expect(await page.locator(".toast[role], .toast [role]").count()).toBe(0);
    await expect(page.locator(".toast button")).toHaveCount(0);
    expect(await page.locator(".toast").nth(1).getAttribute("class")).toContain("toast-error");
    expect(errors).toEqual([]);
  });

  test("every kind has a mark and a boundary that do not depend on its color", async ({ page }) => {
    await toasterPage(page, "", { max: 5 });
    for (const color of ["neutral", "info", "success", "warning", "error"] as const)
      await show(page, { message: color, color, duration: Infinity });
    await expect(page.locator(".toast")).toHaveCount(5);
    const marks = await page.evaluate(() =>
      [...document.querySelectorAll(".toast")].map((t) => getComputedStyle(t, "::before").content),
    );
    expect(new Set(marks).size).toBe(5);
  });

  test("at most as many as allowed; the others wait for their turn, in order", async ({ page }) => {
    await toasterPage(page, "", { max: 2 });
    for (const n of [1, 2, 3, 4]) await show(page, { message: `m${String(n)}`, duration: Infinity });
    await expect(page.locator(".toast")).toHaveCount(2);
    expect(await counts(page)).toEqual([2, 2]);
    await page.getByRole("button", { name: "Dismiss" }).first().click();
    await expect.poll(() => texts(page)).toEqual(["m2 ×", "m3 ×"]);
    // Closing one that waits removes it.
    await page.evaluate(() => {
      window.toasts[3]?.close();
    });
    expect(await counts(page)).toEqual([2, 0]);
    await page.evaluate(() => {
      window.toaster.clear();
    });
    await expect(page.locator(".toast-region")).toHaveCount(0);
    expect(await page.evaluate(() => window.toasts.map((t) => t.closed))).toEqual([true, true, true, true]);
  });

  test("it goes by itself, waits while someone reads it, and stays when it has to", async ({ page }) => {
    await toasterPage(page);
    await show(page, { message: "short", duration: 500 });
    await expect(page.locator(".toast")).toHaveCount(1);
    await expect(page.locator(".toast")).toHaveCount(0, { timeout: 3000 });
    // Hover holds all.
    await show(page, { message: "held", duration: 400 });
    await expect(page.locator(".toast")).toHaveCount(1);
    await page.locator(".toast").hover();
    await page.waitForTimeout(900);
    expect(await page.locator(".toast").count()).toBe(1);
    await page.mouse.move(5, 5);
    await expect(page.locator(".toast")).toHaveCount(0, { timeout: 3000 });
    // So does focus.
    await show(page, { message: "focused", duration: 400, dismissLabel: "Close" });
    await page.getByRole("button", { name: "Close" }).focus();
    await page.waitForTimeout(900);
    expect(await page.locator(".toast").count()).toBe(1);
    await page.locator("#before").focus();
    await expect(page.locator(".toast")).toHaveCount(0, { timeout: 3000 });
    await show(page, { message: "stays", duration: Infinity, dismissLabel: null });
    await expect(page.locator(".toast")).toHaveCount(1);
    await page.waitForTimeout(600);
    // What stays can be closed, whatever was asked for.
    await page.getByRole("button", { name: "Dismiss" }).click();
    await expect(page.locator(".toast")).toHaveCount(0);
  });

  test("a line shows the time it has left, and stops while someone reads it", async ({ page }) => {
    await toasterPage(page, "", {}, true);
    await show(page, { message: "held", duration: 1500 });
    const line = page.locator(".toast-time");
    await expect(line).toHaveCSS("animation-play-state", "running");
    await page.locator(".toast").hover();
    await expect(line).toHaveCSS("animation-play-state", "paused");
    await page.mouse.move(5, 5);
    await expect(line).toHaveCSS("animation-play-state", "running");
    await expect(page.locator(".toast")).toHaveCount(0, { timeout: 4000 });
    // One that stays has no clock.
    await show(page, { message: "stays", duration: Infinity });
    await expect(page.locator(".toast")).toHaveCount(1);
    await expect(line).toHaveCount(0);
  });

  test("an action keeps it until it is used, and may keep it open", async ({ page }) => {
    await toasterPage(page);
    await page.evaluate(() => {
      window.toaster.show({
        message: "Deleted",
        action: {
          label: "Undo",
          onClick: () => {
            window.log.push("undo");
            return window.log.length > 1;
          },
        },
        onClose: () => window.log.push("closed"),
      });
    });
    await page.getByRole("button", { name: "Undo" }).click();
    expect(await page.locator(".toast").count()).toBe(1);
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(page.locator(".toast")).toHaveCount(0);
    expect(await page.evaluate(() => window.log)).toEqual(["undo", "undo", "closed"]);
  });

  test("keyboard: its buttons are reached with Tab, Escape closes it, and focus goes to the next toast or back", async ({
    page,
  }) => {
    await toasterPage(page);
    await show(page, { message: "one", duration: Infinity });
    await show(page, { message: "two", duration: Infinity });
    await expect(page.locator(".toast")).toHaveCount(2);
    await page.locator("#before").focus();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: "Dismiss" }).first()).toBeFocused();
    await page.keyboard.press("Enter");
    await expect.poll(() => texts(page)).toEqual(["two ×"]);
    await expect(page.getByRole("button", { name: "Dismiss" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(page.locator(".toast")).toHaveCount(0);
    expect(await active(page)).toBe("before");
  });

  test("positions are logical, at 320 px inside the viewport, above everything else, and never in the way", async ({
    page,
  }) => {
    for (const width of [320, 1024]) {
      await page.setViewportSize({ width, height: 600 });
      for (const [placement, dir] of [
        ["block-end end", "ltr"],
        ["block-end end", "rtl"],
        ["block-start start", "rtl"],
        ["block-end center", "ltr"],
      ] as const) {
        await toasterPage(page, "", { placement });
        await page.evaluate((dir) => {
          document.documentElement.dir = dir;
        }, dir);
        await show(page, { message: "A message پیام ".repeat(8), duration: Infinity, color: "info" });
        await expect(page.locator(".toast")).toHaveCount(1);
        const r = await rect(page, ".toast");
        const label = `${String(width)} ${placement} ${dir} ${JSON.stringify(r)}`;
        expect(r.left, label).toBeGreaterThanOrEqual(0);
        expect(r.right, label).toBeLessThanOrEqual(width);
        const [block, inline] = placement.split(" ");
        if (block === "block-end") expect(600 - r.bottom, label).toBeLessThan(40);
        else expect(r.top, label).toBeLessThan(40);
        if (width > 600) {
          const left = (inline === "start") !== (dir === "rtl");
          if (inline === "center") expect(Math.abs(r.left - (width - r.right)), label).toBeLessThan(2);
          else if (left) expect(r.left, label).toBeLessThan(40);
          else expect(width - r.right, label).toBeLessThan(40);
        }
      }
    }
    // The region itself takes no pointer.
    expect(await page.locator(".toast-region").evaluate((el) => getComputedStyle(el).pointerEvents)).toBe("none");
  });

  test("the page's own styles for its sections don't pull it out of the corner, however long the page is", async ({
    page,
  }) => {
    const long = `<style>
        section { position: relative; min-block-size: 200vh; margin: 40px; }
        body > * { position: relative; }
      </style><section></section><section id="long"></section>`;
    await toasterPage(page, long);
    await page.locator("#long").evaluate((el) => {
      el.scrollIntoView({ block: "end" });
    });
    await show(page, { message: "Saved", duration: Infinity });
    await expect(page.locator(".toast")).toHaveCount(1);
    const r = await rect(page, ".toast");
    const { width, height } = await page.evaluate(() => ({ width: innerWidth, height: innerHeight }));
    expect(height - r.bottom).toBeLessThan(40);
    expect(height - r.bottom).toBeGreaterThan(0);
    expect(width - r.right).toBeLessThan(40);
  });

  test("a message in another language takes the direction of its own text", async ({ page }) => {
    await toasterPage(page, "", { max: 3 });
    await show(page, { message: "پرونده ذخیره شد", duration: Infinity });
    await show(page, { message: "File saved", duration: Infinity });
    await expect(page.locator(".toast")).toHaveCount(2);
    expect(
      await page.evaluate(() => [...document.querySelectorAll(".toast")].map((t) => getComputedStyle(t).direction)),
    ).toEqual(["rtl", "ltr"]);
  });

  test("with a modal dialog: it is shown above the dialog, can be used, and stays when the dialog closes", async ({
    page,
  }) => {
    await toasterPage(
      page,
      `<dialog class="modal" id="m" aria-label="Dialog"><div class="modal-box"><button type="button" class="btn" id="in">in</button></div></dialog>`,
    );
    await show(page, { message: "before", duration: Infinity });
    await expect(page.locator(".toast")).toHaveCount(1);
    await page.evaluate(() => {
      (document.getElementById("m") as HTMLDialogElement).showModal();
    });
    await show(page, { message: "during", duration: Infinity });
    await expect(page.locator(".toast")).toHaveCount(2);
    const usable = async (): Promise<boolean[]> =>
      page.evaluate(() =>
        [...document.querySelectorAll(".toast button")].map((b) => {
          const r = b.getBoundingClientRect();
          return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === b && !b.closest("[inert]");
        }),
      );
    await expect.poll(usable).toEqual([true, true]);
    await page.getByRole("button", { name: "Dismiss" }).last().click();
    await expect.poll(() => texts(page)).toEqual(["before ×"]);
    expect(await isOpen(page, "m")).toBe(true);
    await page.locator("#in").focus();
    await page.keyboard.press("Escape");
    expect(await isOpen(page, "m")).toBe(false);
    await expect.poll(usable).toEqual([true]);
    expect(await page.locator("#m .toast-region").count()).toBe(0);
  });

  test("a page that replaces its content, and disposal, leave nothing behind", async ({ page }) => {
    const errors = pageErrors(page);
    await toasterPage(page);
    const idle = await page.evaluate(() => window.live());
    await show(page, { message: "one", duration: Infinity });
    await expect(page.locator(".toast")).toHaveCount(1);
    await page.evaluate(() => {
      document.body.innerHTML = `<p>Another page</p>`;
    });
    await show(page, { message: "two", duration: Infinity });
    await expect.poll(async () => (await texts(page)).at(-1)).toBe("two ×");
    await page.evaluate(() => {
      window.toaster.clear();
    });
    await expect(page.locator(".toast-region")).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => window.live())).toEqual(idle);
    // Disposed while messages are shown and wait, and while the first is on its way.
    for (const wait of [0, 300]) {
      await page.evaluate(async (wait) => {
        const { createToaster } = await import("@abgin/ui/toast");
        const { createScope } = await import("@abgin/core/lifecycle");
        const scope = createScope();
        const toaster = createToaster(scope);
        for (let i = 0; i < 6; i++) toaster.show({ message: String(i), duration: 400 });
        await new Promise((r) => setTimeout(r, wait));
        scope.dispose();
        toaster.show("after");
      }, wait);
      await page.waitForTimeout(700);
      expect(await page.locator(".toast, .toast-region").count()).toBe(0);
    }
    await page.evaluate(() => {
      window.scope.dispose();
    });
    expect((await page.evaluate(() => window.live())).listeners).toBeLessThan(idle.listeners);
    expect(errors).toEqual([]);
  });

  test("it enters with motion, and at once with reduced motion", async ({ page }) => {
    for (const reduced of [false, true]) {
      await page.emulateMedia({ reducedMotion: reduced ? "reduce" : "no-preference" });
      await toasterPage(page, "", {}, true);
      const values = await page.evaluate(async () => {
        window.toaster.show({ message: "m", duration: Infinity });
        const seen: string[] = [];
        for (let i = 0; i < 60 && seen.length < 5; i++) {
          await new Promise(requestAnimationFrame);
          const t = document.querySelector(".toast");
          if (t) seen.push(`${getComputedStyle(t).opacity} ${getComputedStyle(t).translate}`);
        }
        return seen;
      });
      expect(new Set(values).size > 1, `${String(reduced)} ${values.join()}`).toBe(!reduced);
    }
  });

  test("a container gives its theme, design, and direction; without it the body does", async ({ page }) => {
    await overlayPage(page, [CSS.all], `<div id="part" data-theme="dark" data-style="glass" dir="rtl"></div>`);
    const look = (): Promise<string[]> =>
      page.evaluate(() => {
        const t = document.querySelector(".toast")!;
        return [
          getComputedStyle(document.querySelector(".toast-region")!).direction,
          String(getComputedStyle(t).backdropFilter !== "none"),
          t.closest("#part") ? "part" : "body",
        ];
      });
    await page.evaluate(async () => {
      const { createToaster } = await import("@abgin/ui/toast");
      const { createScope } = await import("@abgin/core/lifecycle");
      window.toaster = createToaster(createScope(), { container: document.getElementById("part")! });
      window.toaster.show({ message: "one", duration: Infinity });
    });
    await expect(page.locator(".toast")).toHaveCount(1);
    expect(await look()).toEqual(["rtl", "true", "part"]);
    await page.evaluate(() => {
      document.getElementById("part")!.remove();
      window.toaster.show({ message: "two", duration: Infinity });
    });
    await expect(page.locator(".toast").first()).toBeVisible();
    expect((await look())[2]).toBe("body");
  });

  test("text is text: markup in a message is not interpreted", async ({ page }) => {
    await toasterPage(page);
    await show(page, { message: "<img src=x onerror=alert(1)>", title: "<b>t</b>", duration: Infinity });
    await expect(page.locator(".toast")).toContainText("<img src=x");
    expect(await page.locator(".toast img, .toast b").count()).toBe(0);
  });
});

test.describe("automatic mounting", () => {
  const requested = (page: Page): string[] => {
    const list: string[] = [];
    page.on("request", (r) => {
      const name = /\/packages\/ui\/dist\/([a-z]+)\.js$/.exec(new URL(r.url()).pathname)?.[1];
      if (name) list.push(name);
    });
    return list;
  };
  const start = (page: Page): Promise<void> =>
    page.evaluate(async () => {
      const { autoInit } = await import("@abgin/ui/auto");
      const { createScope } = await import("@abgin/core/lifecycle");
      window.scope = createScope();
      await autoInit(window.scope).ready;
    });
  const TABS = `<div class="tabs" id="tabs"><div class="tabs-list" role="tablist" aria-label="x"><button type="button" class="tab" role="tab" id="t1" aria-controls="p1" aria-selected="true">1</button><button type="button" class="tab" role="tab" id="t2" aria-controls="p2" aria-selected="false">2</button></div><div role="tabpanel" id="p1">1</div><div role="tabpanel" id="p2">2</div></div>`;

  test("loads what the page has, when it has it, and nothing else", async ({ page }) => {
    const list = requested(page);
    await overlayPage(page, [CSS.all], `<main id="app"><button class="btn">b</button></main>`);
    await start(page);
    expect(list.filter((n) => n !== "auto")).toEqual([]);
    await page.evaluate((html) => {
      document.getElementById("app")!.innerHTML = html;
    }, TABS);
    await expect(page.locator(".tabs-indicator")).toHaveCount(1);
    expect(list).toContain("tabs");
    for (const name of ["modal", "dialog", "toast", "dropdown", "popover", "tooltip", "toolbar", "overlay", "position"])
      expect(list, name).not.toContain(name);
    await page.evaluate(() => {
      document
        .getElementById("app")!
        .insertAdjacentHTML(
          "beforeend",
          `<button type="button" id="o" popovertarget="p">o</button><div class="popover" popover id="p">x</div>`,
        );
    });
    await page.locator("#o").click();
    await expect(page.locator("#o")).toHaveAttribute("aria-expanded", "true");
    expect(list).toContain("popover");
    expect(list).not.toContain("menu");
    expect(list.filter((n) => n === "tabs")).toHaveLength(1);
  });

  test("components that come and go are mounted once and released; disposal releases everything", async ({ page }) => {
    const errors = pageErrors(page);
    await overlayPage(page, [CSS.all], `<main id="app"></main>`);
    await start(page);
    const idle = await page.evaluate(() => window.live());
    for (let i = 0; i < 6; i++) {
      await page.evaluate((html) => {
        document.getElementById("app")!.innerHTML = html;
      }, TABS);
      await expect(page.locator(".tabs-indicator")).toHaveCount(1);
      await page.locator("#t2").click();
      await expect(page.locator("#p2")).toBeVisible();
      // Moved, not replaced: still mounted.
      await page.evaluate(() => {
        const app = document.getElementById("app")!;
        app.append(document.getElementById("tabs")!);
      });
      await page.locator("#t1").click();
      await expect(page.locator("#p1")).toBeVisible();
      await page.evaluate(() => {
        document.getElementById("app")!.replaceChildren();
      });
      await expect.poll(() => page.evaluate(() => window.live())).toEqual(idle);
    }
    await page.evaluate((html) => {
      document.getElementById("app")!.innerHTML = html;
    }, TABS);
    await expect(page.locator(".tabs-indicator")).toHaveCount(1);
    await page.evaluate(() => {
      window.scope.dispose();
    });
    expect((await page.evaluate(() => window.live())).observers).toBe(0);
    expect(await page.locator(".tabs-indicator").count()).toBe(0);
    expect(errors).toEqual([]);
  });

  test("a scope that is disposed while a module is loaded mounts nothing", async ({ page }) => {
    const errors = pageErrors(page);
    await overlayPage(page, [CSS.all], TABS);
    await page.evaluate(async () => {
      const { autoInit } = await import("@abgin/ui/auto");
      const { createScope } = await import("@abgin/core/lifecycle");
      const scope = createScope();
      const { ready } = autoInit(scope);
      scope.dispose();
      await ready;
    });
    await page.waitForTimeout(100);
    expect(await page.locator(".tabs-indicator").count()).toBe(0);
    expect((await page.evaluate(() => window.live())).observers).toBe(0);
    expect(errors).toEqual([]);
  });

  test("follows the prefix", async ({ page }) => {
    await overlayPage(
      page,
      [CSS.prefixed],
      TABS.replace(
        /class="([^"]+)"/g,
        (_, names: string) =>
          `class="${names
            .split(" ")
            .map((n) => `ab-${n}`)
            .join(" ")}"`,
      ),
    );
    await start(page);
    await expect(page.locator(".ab-tabs-indicator")).toHaveCount(1);
    await page.locator("#t2").click();
    await expect(page.locator("#p2")).toBeVisible();
  });
});
