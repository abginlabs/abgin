// Navigation components (Phase 11) in real browsers: tabs, toolbars, menus of links, navbars, breadcrumbs, and pagination.
// Keyboard, direction, changes of the document while a behavior runs, narrow pages, and what works without a script.

import { expect, test, type Page } from "@playwright/test";
import { CSS, open, pageErrors } from "./helpers.ts";

const still = `<style>*, *::before, *::after { transition: none !important; animation: none !important }</style>`;
const active = (page: Page): Promise<string> => page.evaluate(() => document.activeElement?.id ?? "");

/** Mounts a behavior of `@abgin/ui` on an element; `window.off()` unmounts it. */
async function mount(page: Page, module: "tabs" | "toolbar", selector: string): Promise<void> {
  await page.evaluate(
    async ([name, selector]) => {
      const { tabs } = await import("@abgin/ui/tabs");
      const { toolbar } = await import("@abgin/ui/toolbar");
      const behavior = name === "tabs" ? tabs : toolbar;
      const element = document.querySelector<HTMLElement>(selector)!;
      behavior.mount(element);
      (window as unknown as { off: () => void }).off = () => {
        behavior.unmount(element);
      };
    },
    [module, selector] as const,
  );
}
const unmount = (page: Page): Promise<void> =>
  page.evaluate(() => {
    (window as unknown as { off: () => void }).off();
  });

const TABS = (list = "", root = ""): string => `
  <button type="button" id="before">before</button>
  <div class="tabs" id="tabs" ${root}>
    <div class="tabs-list" role="tablist" aria-label="Account" id="list" ${list}>
      <button type="button" class="tab" role="tab" id="t1" aria-controls="p1" aria-selected="true">Profile</button>
      <button type="button" class="tab" role="tab" id="t2" aria-controls="p2" aria-selected="false">Security</button>
      <button type="button" class="tab" role="tab" id="t3" aria-controls="p3" aria-selected="false" aria-disabled="true">Billing</button>
      <button type="button" class="tab" role="tab" id="t4" aria-controls="p4" aria-selected="false" disabled>Off</button>
      <button type="button" class="tab" role="tab" id="t5" aria-controls="p5" aria-selected="false">Team</button>
    </div>
    <div class="tabs-panel" role="tabpanel" id="p1">Profile panel</div>
    <div class="tabs-panel" role="tabpanel" id="p2" hidden>Security <a href="#x" id="in2">panel</a></div>
    <div class="tabs-panel" role="tabpanel" id="p3" hidden>Billing panel</div>
    <div class="tabs-panel" role="tabpanel" id="p4" hidden>Off panel</div>
    <div class="tabs-panel" role="tabpanel" id="p5" hidden>Team panel</div>
  </div>
  <button type="button" id="after">after</button>`;

const tabState = (page: Page): Promise<{ selected: string[]; shown: string[]; stop: string[] }> =>
  page.evaluate(() => ({
    selected: [...document.querySelectorAll('[role="tab"][aria-selected="true"]')].map((e) => e.id),
    shown: [...document.querySelectorAll<HTMLElement>('[role="tabpanel"]')].filter((e) => !e.hidden).map((e) => e.id),
    stop: [...document.querySelectorAll<HTMLElement>('[role="tab"]')]
      .filter((e) => e.tabIndex === 0 && !e.matches(":disabled"))
      .map((e) => e.id),
  }));

test.describe("tabs", () => {
  test("one Tab stop, arrow keys, Home and End; selection follows focus; unavailable tabs can be found", async ({
    page,
  }) => {
    const errors = pageErrors(page);
    await open(page, [CSS.all], still + TABS());
    await mount(page, "tabs", "#tabs");
    await page.locator("#before").focus();
    await page.keyboard.press("Tab");
    expect(await active(page)).toBe("t1");
    expect(await tabState(page)).toEqual({ selected: ["t1"], shown: ["p1"], stop: ["t1"] });
    // The panel has nothing to focus: it is a Tab stop itself.
    await page.keyboard.press("Tab");
    expect(await active(page)).toBe("p1");
    await page.keyboard.press("Tab");
    expect(await active(page)).toBe("after");
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Shift+Tab");
    expect(await active(page)).toBe("t1");

    await page.keyboard.press("ArrowRight");
    expect(await active(page)).toBe("t2");
    expect(await tabState(page)).toEqual({ selected: ["t2"], shown: ["p2"], stop: ["t2"] });
    // A panel with a link is no stop of its own.
    await page.keyboard.press("Tab");
    expect(await active(page)).toBe("in2");
    await page.keyboard.press("Shift+Tab");
    // Unavailable: focus finds it, selection stays; a disabled one is skipped.
    await page.keyboard.press("ArrowRight");
    expect(await active(page)).toBe("t3");
    expect((await tabState(page)).selected).toEqual(["t2"]);
    await page.keyboard.press("Enter");
    await page.locator("#t3").click({ force: true });
    expect((await tabState(page)).selected).toEqual(["t2"]);
    await page.keyboard.press("ArrowRight");
    expect(await active(page)).toBe("t5");
    await page.keyboard.press("ArrowRight");
    expect(await active(page)).toBe("t1");
    await page.keyboard.press("End");
    expect(await active(page)).toBe("t5");
    await page.keyboard.press("Home");
    expect(await active(page)).toBe("t1");
    // The other axis belongs to the page.
    await page.keyboard.press("ArrowDown");
    expect(await active(page)).toBe("t1");
    await expect(page.getByRole("tab", { name: "Profile" })).toHaveAttribute("aria-selected", "true");
    await expect(page.getByRole("tabpanel", { name: "Profile" })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("arrow keys follow the direction, also when it changes, and the orientation of the list", async ({ page }) => {
    await open(page, [CSS.all], `${still}<div id="root" dir="rtl">${TABS()}</div>`);
    await mount(page, "tabs", "#tabs");
    await page.locator("#t1").focus();
    await page.keyboard.press("ArrowLeft");
    expect(await active(page)).toBe("t2");
    await page.evaluate(() => {
      document.getElementById("root")!.dir = "ltr";
    });
    await page.keyboard.press("ArrowLeft");
    expect(await active(page)).toBe("t1");
    await page.evaluate(() => {
      document.getElementById("list")!.setAttribute("aria-orientation", "vertical");
    });
    await page.keyboard.press("ArrowRight");
    expect(await active(page)).toBe("t1");
    await page.keyboard.press("ArrowDown");
    expect(await active(page)).toBe("t2");
  });

  test("manual activation: arrow keys move focus, Enter and Space select", async ({ page }) => {
    await open(page, [CSS.all], still + TABS("", 'data-activation="manual"'));
    await mount(page, "tabs", "#tabs");
    await page.locator("#t1").focus();
    await page.keyboard.press("ArrowRight");
    expect(await active(page)).toBe("t2");
    expect((await tabState(page)).selected).toEqual(["t1"]);
    await page.keyboard.press("Enter");
    expect(await tabState(page)).toEqual({ selected: ["t2"], shown: ["p2"], stop: ["t2"] });
    await page.keyboard.press("End");
    await page.keyboard.press("Space");
    expect((await tabState(page)).selected).toEqual(["t5"]);
  });

  test("selection from a script or a server is followed, and every selection is one event", async ({ page }) => {
    await open(page, [CSS.all], still + TABS());
    await page.evaluate(() => {
      const log: string[] = [];
      (window as unknown as { log: string[] }).log = log;
      document.getElementById("tabs")!.addEventListener("abgin:select", (e) => {
        const d = (e as CustomEvent<{ tab: Element; panel: Element | null; previous: Element | null }>).detail;
        log.push(`${d.previous?.id ?? "-"}>${d.tab.id}:${d.panel?.id ?? "-"}`);
      });
    });
    await mount(page, "tabs", "#tabs");
    const log = (): Promise<string[]> => page.evaluate(() => (window as unknown as { log: string[] }).log);
    expect(await log()).toEqual([]);
    const select = (id: string): Promise<boolean> =>
      page.evaluate(async (id) => (await import("@abgin/ui/tabs")).select(document.getElementById(id)!), id);
    expect(await select("t5")).toBe(true);
    await expect.poll(async () => tabState(page)).toEqual({ selected: ["t5"], shown: ["p5"], stop: ["t5"] });
    expect(await select("t3")).toBe(false);
    expect(await select("t4")).toBe(false);
    // A morph that brings the server's state.
    await page.evaluate(() => {
      document.getElementById("t5")!.setAttribute("aria-selected", "false");
      document.getElementById("t2")!.setAttribute("aria-selected", "true");
    });
    await expect.poll(async () => tabState(page)).toEqual({ selected: ["t2"], shown: ["p2"], stop: ["t2"] });
    await page.locator("#t1").click();
    await page.locator("#t1").click();
    expect(await log()).toEqual(["t1>t5:p5", "t5>t2:p2", "t2>t1:p1"]);
  });

  test("tabs that are inserted, removed, disabled, or replaced keep one selection and one Tab stop", async ({
    page,
  }) => {
    const errors = pageErrors(page);
    await open(page, [CSS.all], still + TABS());
    await mount(page, "tabs", "#tabs");
    const run = (code: string): Promise<unknown> => page.evaluate(code);
    // Inserted: not selected, reachable.
    await run(`document.getElementById("t1").insertAdjacentHTML("afterend",
      '<button type="button" class="tab" role="tab" id="new" aria-controls="pn" aria-selected="false">New</button>');
      document.getElementById("tabs").insertAdjacentHTML("beforeend", '<div class="tabs-panel" role="tabpanel" id="pn">New panel</div>')`);
    await expect.poll(async () => (await tabState(page)).stop).toEqual(["t1"]);
    await page.locator("#t1").focus();
    await page.keyboard.press("ArrowRight");
    expect(await active(page)).toBe("new");
    expect(await tabState(page)).toEqual({ selected: ["new"], shown: ["pn"], stop: ["new"] });
    // The selected one is removed: the next in its place.
    await run(`document.getElementById("new").remove(); document.getElementById("pn").remove()`);
    await expect.poll(async () => tabState(page)).toEqual({ selected: ["t2"], shown: ["p2"], stop: ["t2"] });
    // Disabled: what it shows stays, and another one is the Tab stop.
    await run(`document.getElementById("t2").disabled = true`);
    await expect.poll(async () => tabState(page)).toEqual({ selected: ["t2"], shown: ["p2"], stop: ["t1"] });
    // All gone, and others instead.
    await run(`document.getElementById("list").replaceChildren()`);
    await expect.poll(async () => page.locator(".tabs-indicator").count()).toBe(0);
    await run(`document.getElementById("list").innerHTML =
      '<button type="button" class="tab" role="tab" id="r1" aria-controls="p1">One</button><button type="button" class="tab" role="tab" id="r2" aria-controls="p2">Two</button>'`);
    await expect.poll(async () => tabState(page)).toEqual({ selected: ["r1"], shown: ["p1"], stop: ["r1"] });
    await expect(page.locator(".tabs-indicator")).toHaveCount(1);
    expect(errors).toEqual([]);
  });

  for (const [dir, orientation] of [
    ["ltr", "horizontal"],
    ["rtl", "horizontal"],
    ["ltr", "vertical"],
  ] as const)
    test(`the mark is where the selected tab is (${dir}, ${orientation}), also after the layout changes and inside a transform`, async ({
      page,
    }) => {
      await open(
        page,
        [CSS.all],
        `${still}<div id="root" dir="${dir}" style="inline-size: 560px">${TABS(`aria-orientation="${orientation}"`)}</div>`,
      );
      await mount(page, "tabs", "#tabs");
      const off = (): Promise<number> =>
        page.evaluate(() => {
          const mark = document.querySelector(".tabs-indicator")!.getBoundingClientRect();
          const tab = document.querySelector('[aria-selected="true"]')!.getBoundingClientRect();
          return Math.max(
            ...(["left", "right", "top", "bottom"] as const).map((side) => Math.abs(mark[side] - tab[side])),
          );
        });
      expect(await off()).toBeLessThan(0.6);
      await expect(page.locator(".tabs-indicator")).not.toHaveAttribute("data-moving");
      await page.locator("#t5").click();
      await expect(page.locator(".tabs-indicator")).toHaveAttribute("data-moving", "");
      expect(await off()).toBeLessThan(0.6);
      await page.evaluate(() => {
        document.getElementById("t1")!.textContent = "A much longer label";
      });
      await expect.poll(off).toBeLessThan(0.6);
      // Layout changes are not animated.
      await expect(page.locator(".tabs-indicator")).not.toHaveAttribute("data-moving");
      await page.evaluate(() => {
        const root = document.getElementById("root")!;
        root.dir = root.dir === "rtl" ? "ltr" : "rtl";
        root.style.fontSize = "20px";
      });
      await expect.poll(off).toBeLessThan(0.6);
      await page.evaluate(() => {
        document.getElementById("root")!.style.transform = "scale(0.5)";
        (document.getElementById("t1") as HTMLElement).click();
      });
      await expect.poll(off).toBeLessThan(0.6);
    });

  test("the mark moves with a spring, and at once with reduced motion", async ({ page }) => {
    for (const [reduced, moving] of [
      [false, true],
      [true, false],
    ] as const) {
      await page.emulateMedia({ reducedMotion: reduced ? "reduce" : "no-preference" });
      await open(page, [CSS.all], TABS());
      await mount(page, "tabs", "#tabs");
      const places = await page.evaluate(async () => {
        const mark = document.querySelector(".tabs-indicator")!;
        const seen: number[] = [];
        (document.getElementById("t5") as HTMLElement).click();
        for (let i = 0; i < 6; i++) {
          await new Promise(requestAnimationFrame);
          seen.push(Math.round(mark.getBoundingClientRect().left));
        }
        return seen;
      });
      expect(new Set(places).size > 1, `reduced: ${String(reduced)} ${places.join()}`).toBe(moving);
    }
  });

  test("a list that is too narrow scrolls to the selected tab, and the page does not", async ({ page }) => {
    for (const dir of ["ltr", "rtl"]) {
      await open(
        page,
        [CSS.all],
        `${still}<div style="block-size: 2000px"></div><div dir="${dir}" style="inline-size: 180px">${TABS()}</div>`,
      );
      await mount(page, "tabs", "#tabs");
      await page.evaluate(async () => {
        (await import("@abgin/ui/tabs")).select(document.getElementById("t5")!);
      });
      await expect
        .poll(() =>
          page.evaluate(() => {
            const list = document.getElementById("list")!.getBoundingClientRect();
            const tab = document.getElementById("t5")!.getBoundingClientRect();
            return tab.left >= list.left - 1 && tab.right <= list.right + 1;
          }),
        )
        .toBe(true);
      expect(await page.evaluate(() => scrollY)).toBe(0);
    }
  });

  test("a morph that brings the server's markup keeps one Tab stop and the mark", async ({ page }) => {
    await open(page, [CSS.all], still + TABS());
    await mount(page, "tabs", "#tabs");
    await page.evaluate(() => {
      // What a morph does with elements and attributes the server does not know.
      document.querySelector(".tabs-indicator")!.remove();
      for (const tab of document.querySelectorAll(".tab")) tab.removeAttribute("tabindex");
      document.getElementById("t2")!.firstChild!.nodeValue = "Safety";
    });
    await expect.poll(async () => tabState(page)).toEqual({ selected: ["t1"], shown: ["p1"], stop: ["t1"] });
    await expect(page.locator(".tabs-indicator")).toHaveCount(1);
    await page.locator("#t1").focus();
    await page.keyboard.press("ArrowRight");
    expect(await active(page)).toBe("t2");
  });

  test("nested tabs keep their own keys and panels", async ({ page }) => {
    const inner = `<div class="tabs" id="inner"><div class="tabs-list" role="tablist" aria-label="Inner"><button type="button" class="tab" role="tab" id="i1" aria-controls="ip1" aria-selected="true">One</button><button type="button" class="tab" role="tab" id="i2" aria-controls="ip2">Two</button></div><div role="tabpanel" id="ip1">1</div><div role="tabpanel" id="ip2">2</div></div>`;
    await open(page, [CSS.all], still + TABS().replace("Profile panel", inner));
    await mount(page, "tabs", "#inner");
    await mount(page, "tabs", "#tabs");
    await page.locator("#i1").focus();
    await page.keyboard.press("ArrowRight");
    expect(await active(page)).toBe("i2");
    expect((await tabState(page)).selected).toEqual(["t1", "i2"]);
    expect((await tabState(page)).shown).toEqual(["p1", "ip2"]);
  });

  test("without the script the selected tab and its panel are shown; mounting twice is once; unmounting leaves the markup", async ({
    page,
  }) => {
    await open(page, [CSS.all], still + TABS());
    const mark = (): Promise<string> =>
      page.evaluate(() => getComputedStyle(document.getElementById("t1")!, "::before").borderBottomWidth);
    expect(await mark()).toBe("2px");
    const markup = (): Promise<string> =>
      page.evaluate(() => document.getElementById("tabs")!.outerHTML.replace(/ aria-labelledby="t\d"/g, ""));
    const before = await markup();
    await mount(page, "tabs", "#tabs");
    await mount(page, "tabs", "#tabs");
    await expect(page.locator(".tabs-indicator")).toHaveCount(1);
    for (let i = 0; i < 20; i++) {
      await unmount(page);
      await mount(page, "tabs", "#tabs");
    }
    await unmount(page);
    expect(await markup()).toBe(before);
    expect(await mark()).toBe("2px");
    await page.locator("#t2").click();
    expect((await tabState(page)).selected).toEqual(["t1"]);
  });
});

const TOOLBAR = (attributes = ""): string => `
  <button type="button" id="before">before</button>
  <div class="toolbar" role="toolbar" aria-label="Formatting" id="bar" ${attributes}>
    <div role="group" aria-label="Style">
      <button type="button" class="btn btn-ghost" id="b1" aria-pressed="false">Bold</button>
      <button type="button" class="btn btn-ghost" id="b2" aria-pressed="false">Italic</button>
    </div>
    <div role="separator" aria-orientation="vertical"></div>
    <button type="button" class="btn" id="b3" disabled>Undo</button>
    <button type="button" class="btn" id="b4" aria-disabled="true">Redo</button>
    <button type="button" class="btn" id="b5" popovertarget="more">More</button>
    <div class="popover" popover id="more"><button type="button" id="inside">Inside</button></div>
    <input class="input" id="text" aria-label="Size" value="12" style="inline-size: 4rem">
    <a class="btn" href="#x" id="b6">Help</a>
  </div>
  <button type="button" id="after">after</button>`;

test.describe("toolbar", () => {
  test("one Tab stop, arrow keys, Home and End, in both directions and orientations", async ({ page }) => {
    const errors = pageErrors(page);
    await open(page, [CSS.all], `${still}<div id="root">${TOOLBAR()}</div>`);
    await mount(page, "toolbar", "#bar");
    await page.locator("#before").focus();
    await page.keyboard.press("Tab");
    expect(await active(page)).toBe("b1");
    await page.keyboard.press("Tab");
    expect(await active(page)).toBe("after");
    await page.keyboard.press("Shift+Tab");
    const walk = async (key: string, steps: number): Promise<string[]> => {
      const out: string[] = [];
      for (let i = 0; i < steps; i++) {
        await page.keyboard.press(key);
        out.push(await active(page));
      }
      return out;
    };
    // The disabled one is skipped, the unavailable one can be found, and what is in the popover is not part of the bar.
    expect(await walk("ArrowRight", 4)).toEqual(["b2", "b4", "b5", "text"]);
    // A text field keeps its arrow keys.
    expect(await walk("ArrowRight", 2)).toEqual(["text", "text"]);
    await page.locator("#b6").focus();
    expect(await walk("ArrowRight", 1)).toEqual(["b1"]);
    expect(await walk("End", 1)).toEqual(["b6"]);
    expect(await walk("Home", 1)).toEqual(["b1"]);
    await page.evaluate(() => {
      document.getElementById("root")!.dir = "rtl";
    });
    expect(await walk("ArrowLeft", 2)).toEqual(["b2", "b4"]);
    expect(await walk("ArrowRight", 1)).toEqual(["b2"]);
    await page.evaluate(() => {
      document.getElementById("bar")!.setAttribute("aria-orientation", "vertical");
    });
    expect(await walk("ArrowDown", 1)).toEqual(["b4"]);
    expect(await walk("ArrowLeft", 1)).toEqual(["b4"]);
    // It remembers where focus was.
    await page.locator("#before").focus();
    await page.keyboard.press("Tab");
    expect(await active(page)).toBe("b4");
    await expect(page.getByRole("toolbar", { name: "Formatting" })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("buttons that come and go keep one Tab stop, and unmounting restores every attribute", async ({ page }) => {
    await open(page, [CSS.all], still + TOOLBAR());
    const markup = (): Promise<string> => page.evaluate(() => document.getElementById("bar")!.outerHTML);
    const before = await markup();
    await mount(page, "toolbar", "#bar");
    const stops = (): Promise<string[]> =>
      page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>("#bar .btn, #bar input")]
          .filter((e) => e.tabIndex === 0 && !(e as HTMLButtonElement).disabled)
          .map((e) => e.id),
      );
    expect(await stops()).toEqual(["b1"]);
    await unmount(page);
    expect(await markup()).toBe(before);
    await mount(page, "toolbar", "#bar");
    await page.evaluate(() => {
      document.getElementById("b1")!.remove();
    });
    await expect.poll(stops).toEqual(["b2"]);
    await page.evaluate(() => {
      document.getElementById("bar")!.insertAdjacentHTML("afterbegin", `<button class="btn" id="new">New</button>`);
    });
    await expect.poll(stops).toEqual(["b2"]);
    // What is in a popover of the bar stays reachable.
    expect(await page.locator("#inside").evaluate((el) => el.tabIndex)).toBe(0);
  });

  test("it wraps in narrow pages, and a vertical one is a column", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 600 });
    await open(page, [CSS.all], `${still}${TOOLBAR()}<div style="block-size: 1rem"></div>`);
    const size = (): Promise<[number, number]> =>
      page.locator("#bar").evaluate((el) => [el.getBoundingClientRect().right, el.getBoundingClientRect().height]);
    const [right, height] = await size();
    expect(right).toBeLessThanOrEqual(320);
    expect(height).toBeGreaterThan(80);
    await page.evaluate(() => {
      document.getElementById("bar")!.setAttribute("aria-orientation", "vertical");
    });
    const lefts = await page.evaluate(() =>
      ["b1", "b2", "b4", "b6"].map((id) => Math.round(document.getElementById(id)!.getBoundingClientRect().left)),
    );
    expect(new Set(lefts).size).toBe(1);
  });
});

const NAVBAR = (cls = "", popover = true): string => `
  <nav class="navbar ${cls}" aria-label="Main" id="bar">
    <a class="navbar-brand" href="#top">Abgin</a>
    ${popover ? `<button type="button" class="btn btn-ghost navbar-toggle" popovertarget="items" id="toggle">Menu</button>` : ""}
    <ul class="navbar-items" id="items" ${popover ? "popover" : ""}>
      <li><a class="navbar-link" href="#docs" id="l1" aria-current="page">Docs</a></li>
      <li><a class="navbar-link" href="#blog" id="l2">Blog</a></li>
      <li><a class="navbar-link" href="#pricing" id="l3">Pricing</a></li>
    </ul>
    <div class="navbar-end"><button type="button" class="btn btn-primary" id="end">Sign up</button></div>
  </nav>`;

test.describe("navbar", () => {
  test("wide: the list is part of the bar, in reading order, in both directions; no script", async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 600 });
    for (const dir of ["ltr", "rtl"]) {
      await open(page, [CSS.standard], `${still}<div dir="${dir}">${NAVBAR()}</div>`);
      const x = await page.evaluate(() =>
        ["l1", "l2", "l3", "end"].map((id) => document.getElementById(id)!.getBoundingClientRect().left),
      );
      const sorted = [...x].sort((a, b) => (dir === "ltr" ? a - b : b - a));
      expect(x).toEqual(sorted);
      await expect(page.locator("#toggle")).toBeHidden();
      await expect(page.locator("#l1")).toBeVisible();
      expect(await page.locator("#bar").evaluate((el) => el.getBoundingClientRect().height)).toBeLessThan(70);
    }
    // Also as one of the buttons at the end.
    await page.evaluate(() => {
      document.querySelector(".navbar-end")!.append(document.getElementById("toggle")!);
    });
    await expect(page.locator("#toggle")).toBeHidden();
    await expect(page.getByRole("navigation", { name: "Main" }).getByRole("list")).toBeVisible();
    await expect(page.getByRole("link", { name: "Docs" })).toHaveAttribute("aria-current", "page");
  });

  for (const width of [320, 375])
    test(`${String(width)} px: a button opens the list below the bar; Escape closes it and returns focus; no script`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 600 });
      for (const dir of ["ltr", "rtl"]) {
        await open(
          page,
          [CSS.standard],
          `${still}<div dir="${dir}">${NAVBAR()}</div><main style="block-size: 900px"></main>`,
        );
        await expect(page.locator("#l1")).toBeHidden();
        await page.locator("#toggle").focus();
        await page.keyboard.press("Enter");
        await expect(page.locator("#l1")).toBeVisible();
        const box = await page.evaluate(() => {
          const r = document.getElementById("items")!.getBoundingClientRect();
          return {
            left: r.left,
            right: innerWidth - r.right,
            below: r.top - document.getElementById("bar")!.getBoundingClientRect().bottom,
            page: document.documentElement.scrollWidth <= innerWidth,
          };
        });
        expect(box.left).toBeGreaterThanOrEqual(0);
        expect(box.right).toBeGreaterThanOrEqual(0);
        expect(box.page).toBe(true);
        expect(Math.abs(box.below)).toBeLessThan(20);
        await page.keyboard.press("Tab");
        expect(await active(page)).toBe("l1");
        await page.keyboard.press("Escape");
        await expect(page.locator("#l1")).toBeHidden();
        expect(await active(page)).toBe("toggle");
        // A press outside.
        await page.locator("#toggle").click();
        await expect(page.locator("#l1")).toBeVisible();
        await page.mouse.click(width / 2, 560);
        await expect(page.locator("#l1")).toBeHidden();
      }
    });

  test("an opened list stays usable when the bar becomes wide, and is part of the bar again when it is closed", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 600 });
    await open(page, [CSS.standard], still + NAVBAR());
    await page.locator("#toggle").click();
    await page.setViewportSize({ width: 1024, height: 600 });
    await expect(page.locator("#l3")).toBeVisible();
    const covered = await page.evaluate(() => {
      const r = document.getElementById("end")!.getBoundingClientRect();
      return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.id;
    });
    expect(covered).toBe("end");
    await page.keyboard.press("Escape");
    await expect(page.locator("#l3")).toBeVisible();
    expect(await page.locator("#items").evaluate((el) => getComputedStyle(el).position)).toBe("static");
  });

  test("a list without the popover attribute wraps below the bar; a sticky bar stays, a floating one keeps its distance", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 500 });
    await open(page, [CSS.standard], still + NAVBAR("", false));
    await expect(page.locator("#l3")).toBeVisible();
    const rows = await page.evaluate(() =>
      ["end", "l1"].map((id) => document.getElementById(id)!.getBoundingClientRect().top),
    );
    expect(rows[1]).toBeGreaterThan(rows[0] ?? 0);

    await page.setViewportSize({ width: 1024, height: 500 });
    await open(
      page,
      [CSS.standard],
      `${still}${NAVBAR("navbar-sticky navbar-floating")}<main style="block-size: 2000px"></main>`,
    );
    const box = (): Promise<{ top: number; left: number; right: number }> =>
      page.locator("#bar").evaluate((el) => {
        const r = el.getBoundingClientRect();
        return { top: r.top, left: r.left, right: document.documentElement.clientWidth - r.right };
      });
    const first = await box();
    expect(first.left).toBeGreaterThan(10);
    expect(Math.abs(first.left - first.right)).toBeLessThan(1);
    await page.evaluate(() => {
      scrollTo(0, 800);
    });
    await expect.poll(async () => (await box()).top).toBeLessThan(20);
    expect((await box()).top).toBeGreaterThanOrEqual(0);
  });

  test("a size of the bar reaches its controls, and an own size wins", async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 500 });
    await open(
      page,
      [CSS.standard],
      `${still}<nav class="navbar navbar-lg" aria-label="a"><button type="button" class="btn" id="a">A</button><button type="button" class="btn btn-sm" id="b">B</button></nav>
       <div class="toolbar toolbar-sm" role="toolbar" aria-label="b"><button type="button" class="btn" id="c">C</button><button type="button" class="btn btn-lg" id="d">D</button></div>`,
    );
    const heights = await page.evaluate(() =>
      ["a", "b", "c", "d"].map((id) => document.getElementById(id)!.getBoundingClientRect().height),
    );
    expect(heights).toEqual([48, 32, 32, 48]);
  });
});

test.describe("menu", () => {
  test("website navigation is a list of links: no role, no keys of its own, and the current page marked twice", async ({
    page,
  }) => {
    await open(
      page,
      [CSS.standard],
      `${still}<nav aria-label="Section"><ul class="menu"><li><a class="menu-item" href="#a" id="a" aria-current="page">Overview</a></li>
        <li><a class="menu-item" href="#b" id="b">Settings</a><ul class="menu"><li><a class="menu-item" href="#c" id="c">Members</a></li></ul></li></ul></nav>`,
    );
    await expect(page.getByRole("menu")).toHaveCount(0);
    await expect(page.getByRole("link")).toHaveCount(3);
    await page.locator("#a").focus();
    await page.keyboard.press("ArrowDown");
    expect(await active(page)).toBe("a");
    await page.keyboard.press("Tab");
    expect(await active(page)).toBe("b");
    const marks = await page.evaluate(() =>
      ["a", "b"].map((id) => {
        const el = document.getElementById(id)!;
        return [getComputedStyle(el).fontWeight, getComputedStyle(el, "::before").borderInlineStartWidth];
      }),
    );
    expect(marks[0]?.[0]).not.toBe(marks[1]?.[0]);
    expect(marks[0]?.[1]).toBe("3px");
    // The nested list is indented along the inline axis.
    const indent = (): Promise<number> =>
      page.evaluate(
        () =>
          document.getElementById("c")!.getBoundingClientRect().left -
          document.getElementById("b")!.getBoundingClientRect().left,
      );
    expect(await indent()).toBeGreaterThan(4);
    await page.evaluate(() => {
      document.documentElement.dir = "rtl";
    });
    expect(await indent()).toBe(0);
    expect(
      await page.evaluate(
        () =>
          document.getElementById("b")!.getBoundingClientRect().right -
          document.getElementById("c")!.getBoundingClientRect().right,
      ),
    ).toBeGreaterThan(4);
  });

  test("keys of an application menu work without a dropdown, with Space on links and typeahead in any script", async ({
    page,
  }) => {
    await open(
      page,
      [CSS.standard],
      `${still}<ul class="menu" role="menu" aria-label="File" id="menu"><li role="none"><a class="menu-item" role="menuitem" href="#n" id="n" tabindex="-1">پرونده</a></li>
       <li role="none"><button type="button" class="menu-item" role="menuitem" id="o">Open</button></li><li role="none"><button type="button" class="menu-item" role="menuitem" id="p">ویرایش</button></li></ul>`,
    );
    await page.evaluate(async () => {
      const { menuNavigation } = await import("@abgin/ui/menu");
      const { createScope } = await import("@abgin/core/lifecycle");
      const clicks: string[] = [];
      (window as unknown as { clicks: string[] }).clicks = clicks;
      const menu = document.getElementById("menu")!;
      menu.addEventListener("click", (e) => clicks.push((e.target as HTMLElement).id));
      menuNavigation(menu, createScope()).focus("first");
    });
    expect(await active(page)).toBe("n");
    await page.keyboard.press("Space");
    expect(await page.evaluate(() => (window as unknown as { clicks: string[] }).clicks)).toEqual(["n"]);
    await page.keyboard.press("ArrowUp");
    expect(await active(page)).toBe("p");
    await page.evaluate(() => {
      document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key: "پ", bubbles: true }));
    });
    expect(await active(page)).toBe("n");
    // A pause starts a new search.
    await page.waitForTimeout(600);
    await page.keyboard.press("o");
    expect(await active(page)).toBe("o");
  });
});

test.describe("breadcrumbs and pagination", () => {
  test("a path is a list of links whose separators are not read, and mirrors", async ({ page }) => {
    await open(
      page,
      [CSS.standard],
      `${still}<nav class="breadcrumbs" aria-label="Breadcrumb"><ol><li><a href="#a" id="a">Home</a></li><li><a href="#b" id="b">خانه</a></li><li><a href="#c" aria-current="page" id="c">Page</a></li></ol></nav>`,
    );
    await expect(page.getByRole("navigation", { name: "Breadcrumb" }).getByRole("listitem")).toHaveCount(3);
    await expect(page.getByRole("link", { name: "Page" })).toHaveAttribute("aria-current", "page");
    expect(await page.getByRole("navigation").ariaSnapshot()).not.toMatch(/[›>»]|text: /);
    // The chevron is a picture: from right to left it is turned over, so it points the other way.
    const chevron = (): Promise<string> =>
      page.evaluate(() => getComputedStyle(document.querySelectorAll(".breadcrumbs li")[1]!, "::before").scale);
    expect(await chevron()).toBe("1");
    await page.evaluate(() => {
      document.documentElement.dir = "rtl";
    });
    expect(await chevron()).toBe("-1 1");
    const x = await page.evaluate(() =>
      ["a", "b", "c"].map((id) => document.getElementById(id)!.getBoundingClientRect().left),
    );
    expect([...x].sort((l, r) => r - l)).toEqual(x);
  });

  test("icons before the words or alone, another separator, an icon of your own, and the end side", async ({
    page,
  }) => {
    const ICON = `<svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M2 8 8 2l6 6v6H2z"/></svg>`;
    const trail = (cls: string, first: string, more = "") =>
      `<nav class="breadcrumbs ${cls}" aria-label="Breadcrumb ${cls || "chevron"}"><ol><li>${first}</li><li>${more}<a href="#d">Docs</a></li><li>${more}<a href="#p" aria-current="page">Page</a></li></ol></nav>`;
    await open(
      page,
      [CSS.standard],
      `${still}<div style="inline-size: 30rem">
        ${trail("", `<a href="#h" id="words">${ICON}<span>Home</span></a>`)}
        ${trail("breadcrumbs-slash", `<a href="#h" aria-label="Home" id="alone">${ICON}</a>`)}
        ${trail("breadcrumbs-dot", '<a href="#h">Home</a>')}
        ${trail("", '<a href="#h">Home</a>', `<span class="breadcrumbs-separator" aria-hidden="true">${ICON}</span>`)}
        ${trail("breadcrumbs-end", '<a href="#h">Home</a>')}
      </div>`,
    );
    const navs = page.locator("nav.breadcrumbs");
    // The separator each draws: the chevron, a slash, a dot, none where an icon of your own stands in its place.
    const marks = await navs.evaluateAll((all) =>
      all.map((nav) => {
        const after = getComputedStyle(nav.querySelectorAll("li")[1]!, "::before");
        return after.content === "none" ? "none" : after.maskImage;
      }),
    );
    expect(new Set(marks.slice(0, 3)).size).toBe(3);
    expect(marks[3]).toBe("none");
    expect(marks[4]).toBe(marks[0]);
    // The icon of your own is not read, and no separator is.
    expect(await navs.nth(3).ariaSnapshot()).not.toMatch(/img|text: /);
    // An icon before the words is a little taller than the letters and reads as one with them; an icon alone is named
    // by its link and has a square target.
    const words = await page.locator("#words").evaluate((a) => {
      const icon = a.querySelector("svg")!.getBoundingClientRect();
      const text = a.querySelector("span")!.getBoundingClientRect();
      return {
        icon: icon.height,
        size: Number.parseFloat(getComputedStyle(a).fontSize),
        middle: Math.abs(icon.top + icon.height / 2 - (text.top + text.height / 2)),
      };
    });
    expect(words.icon).toBeCloseTo(words.size * 1.15, 0);
    expect(words.middle).toBeLessThanOrEqual(1);
    await expect(page.getByRole("link", { name: "Home" }).nth(1)).toHaveId("alone");
    const alone = await page.locator("#alone").boundingBox();
    expect(alone?.width).toBeGreaterThanOrEqual(24);
    expect(alone?.height).toBeGreaterThanOrEqual(24);
    // A slash is written the same way from right to left, where a chevron turns.
    const turned = await navs.evaluateAll((all) =>
      all.slice(0, 2).map((nav) => {
        nav.setAttribute("dir", "rtl");
        const { scale } = getComputedStyle(nav.querySelectorAll("li")[1]!, "::before");
        nav.removeAttribute("dir");
        return scale;
      }),
    );
    expect(turned).toEqual(["-1 1", "none"]);
    // breadcrumbs-end lines the trail up on the end side, from left to right and from right to left.
    for (const dir of ["ltr", "rtl"]) {
      await page.evaluate((d) => {
        document.documentElement.dir = d;
      }, dir);
      const { nav, list } = await navs.nth(4).evaluate((n) => {
        const box = n.getBoundingClientRect();
        const items = [...n.querySelectorAll("li")].map((li) => li.getBoundingClientRect());
        return {
          nav: [box.left, box.right],
          list: [Math.min(...items.map((r) => r.left)), Math.max(...items.map((r) => r.right))],
        };
      });
      if (dir === "ltr") expect(Math.abs(nav[1]! - list[1]!), dir).toBeLessThanOrEqual(1);
      else expect(Math.abs(nav[0]! - list[0]!), dir).toBeLessThanOrEqual(1);
    }
  });

  test("a long path and many pages wrap at 320 px, and every target keeps its size", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    const crumbs = Array.from(
      { length: 9 },
      (_, i) => `<li><a href="#${String(i)}">Section number ${String(i)}</a></li>`,
    ).join("");
    const pages = Array.from(
      { length: 12 },
      (_, i) =>
        `<li><a href="#${String(i)}" aria-label="Page ${String(i + 1)}" ${i === 3 ? 'aria-current="page"' : ""}>${String(i + 1)}</a></li>`,
    ).join("");
    await open(
      page,
      [CSS.standard],
      `${still}<nav class="breadcrumbs" aria-label="Path"><ol>${crumbs}</ol></nav><nav class="pagination pagination-xs" aria-label="Pages"><ul>${pages}</ul></nav>`,
    );
    const result = await page.evaluate(() => ({
      page: document.documentElement.scrollWidth,
      small: [...document.querySelectorAll(".pagination a")].filter((a) => {
        const r = a.getBoundingClientRect();
        return r.width < 24 || r.height < 24;
      }).length,
      rows: new Set([...document.querySelectorAll(".pagination a")].map((a) => a.getBoundingClientRect().top)).size,
    }));
    expect(result.page).toBeLessThanOrEqual(320);
    expect(result.small).toBe(0);
    expect(result.rows).toBeGreaterThan(1);
  });

  test("the current page is named and marked by more than its color; an end that leads nowhere takes no focus", async ({
    page,
  }) => {
    await open(
      page,
      [CSS.standard],
      `${still}<button type="button" id="before">x</button><nav class="pagination" aria-label="Pages"><ul><li><a role="link" aria-disabled="true" id="prev">Previous</a></li>
       <li><a href="#1" aria-label="Page 1" aria-current="page" id="one">1</a></li><li><a href="#2" aria-label="Page 2" id="two">2</a></li><li><span>…</span></li>
       <li><button type="button" disabled>Next</button></li></ul></nav><button type="button" id="after">x</button>`,
    );
    await page.locator("#before").focus();
    const order: string[] = [];
    for (let i = 0; i < 3; i++) {
      await page.keyboard.press("Tab");
      order.push(await active(page));
    }
    expect(order).toEqual(["one", "two", "after"]);
    await expect(page.getByRole("link", { name: "Page 1", exact: true })).toHaveAttribute("aria-current", "page");
    await expect(page.locator("#prev")).toBeDisabled();
    const weight = await page.evaluate(() =>
      ["one", "two"].map((id) => getComputedStyle(document.getElementById(id)!).fontWeight),
    );
    expect(weight[0]).not.toBe(weight[1]);
  });
});
