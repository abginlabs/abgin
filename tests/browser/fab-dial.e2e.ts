// Speed dial (docs/components/fab.md, "A speed dial"): the floating button opens a fab-dial popover of a few more
// actions in a column above it, lined up on its outer edge, the first one nearest. The browser opens and closes it, also
// with Escape and a tap outside; the actions rise one after another within 320 ms, and the plus turns into a cross. No
// script. The words of the actions stay readable in every style.

import { expect, test, type Page } from "@playwright/test";
import { CSS, open, pageErrors } from "./helpers.ts";
import { inStyle, STYLES, THEMES, wordContrast } from "./readable.ts";

const FAB = "/packages/css/dist/components/fab.css";
const ACTIONS = ["Photo", "Note", "File", "Link"];
const DIAL = (extra = "", attributes = ""): string => `<main ${attributes}><h1>Notes</h1>
  <button type="button" class="btn btn-primary btn-circle btn-xl fab ${extra}" id="fab" popovertarget="create" aria-label="Create">
    <span class="fab-icon" aria-hidden="true">+</span>
  </button>
  <div class="fab-dial" popover id="create" role="group" aria-label="Create">
    ${ACTIONS.map((a) => `<button type="button" class="btn fab-action" popovertarget="create" popovertargetaction="hide"><span>${a}</span></button>`).join("")}
  </div></main>`;

const settle = (page: Page): Promise<void> =>
  page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished)).then(() => undefined));
const openDial = async (page: Page): Promise<void> => {
  await page.locator("#fab").click();
  await expect(page.locator("#create")).toBeVisible();
  await page.waitForTimeout(400);
};
const boxes = (page: Page) =>
  page.locator(".fab-action").evaluateAll((actions) =>
    actions.map((a) => {
      const box = a.getBoundingClientRect();
      return { top: box.top, bottom: box.bottom, left: box.left, right: box.right, height: box.height };
    }),
  );

test.use({ viewport: { width: 390, height: 700 } });

test.describe("speed dial", () => {
  test("opens a column of actions above the button, on its outer edge, the first one nearest", async ({ page }) => {
    const errors = pageErrors(page);
    await open(page, [CSS.all, FAB], DIAL());
    await settle(page);
    await expect(page.locator("#create")).toBeHidden();
    await openDial(page);
    const fab = (await page.locator("#fab").boundingBox())!;
    const actions = await boxes(page);
    // Above the button, a group's gap apart, and lined up on its right edge.
    expect(actions[0]!.bottom).toBeLessThan(fab.y);
    for (const a of actions) expect(a.right).toBeCloseTo(fab.x + fab.width, 0);
    // The first is nearest the button, the next one above it.
    for (let i = 1; i < actions.length; i++) expect(actions[i]!.bottom).toBeLessThan(actions[i - 1]!.top);
    // Two actions side by side have the same height.
    expect(new Set(actions.map((a) => Math.round(a.height))).size).toBe(1);
    expect(errors).toEqual([]);
  });

  test("Escape and a tap outside close it, and the button gets the focus back", async ({ page, browserName }) => {
    await open(page, [CSS.all, FAB], DIAL());
    await settle(page);
    // Safari doesn't focus a button you click, and gives the focus back only to a button that had it: there it opens
    // from the keyboard.
    if (browserName === "webkit") {
      await page.locator("#fab").focus();
      await page.keyboard.press("Enter");
      await expect(page.locator("#create")).toBeVisible();
    } else await openDial(page);
    await page.keyboard.press("Escape");
    await expect(page.locator("#create")).toBeHidden();
    await expect(page.locator("#fab")).toBeFocused();
    await openDial(page);
    await page.mouse.click(40, 80);
    await expect(page.locator("#create")).toBeHidden();
  });

  test("by keyboard: Enter opens it, and Tab goes from the button into the actions", async ({ page }) => {
    await open(page, [CSS.all, FAB], DIAL());
    await settle(page);
    await page.locator("#fab").focus();
    await page.keyboard.press("Enter");
    await expect(page.locator("#create")).toBeVisible();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: "Photo" })).toBeFocused();
  });

  test("a screen reader hears the button collapsed or expanded, and the actions as a named group", async ({
    page,
    browserName,
  }) => {
    await open(page, [CSS.all, FAB], DIAL());
    await settle(page);
    const button = page.getByRole("button", { name: "Create" });
    // The browser tells collapsed or expanded from popovertarget, which must name the dial.
    expect(await button.evaluate((b) => (b as HTMLButtonElement).popoverTargetElement?.id)).toBe("create");
    /** Expanded, as the browser's accessibility tree has it (Chromium tells it to the test). */
    const expanded = async (): Promise<unknown> => {
      const cdp = await page.context().newCDPSession(page);
      const { nodes } = (await cdp.send("Accessibility.getFullAXTree")) as {
        nodes: {
          name?: { value?: string };
          role?: { value?: string };
          properties?: { name: string; value: { value: unknown } }[];
        }[];
      };
      const node = nodes.find((n) => n.role?.value === "button" && n.name?.value === "Create");
      return node?.properties?.find((p) => p.name === "expanded")?.value.value;
    };
    if (browserName === "chromium") expect(await expanded()).toBe(false);
    await button.click();
    if (browserName === "chromium") expect(await expanded()).toBe(true);
    await expect(page.getByRole("group", { name: "Create" })).toBeVisible();
    await expect(page.getByRole("group", { name: "Create" }).getByRole("button")).toHaveCount(ACTIONS.length);
  });

  test("the plus turns into a cross while it is open, the other way from right to left", async ({ page }) => {
    const turn = async (attributes: string): Promise<number> => {
      await open(page, [CSS.all, FAB], DIAL("", attributes));
      await settle(page);
      await openDial(page);
      // Read where the turn ends, not where it is after a fixed wait: a slow machine is still on its way there.
      return page.locator(".fab-icon").evaluate(async (icon) => {
        await Promise.all(icon.getAnimations().map((animation) => animation.finished.catch(() => undefined)));
        const m = new DOMMatrix(getComputedStyle(icon).transform);
        return Math.round((Math.atan2(m.b, m.a) * 180) / Math.PI);
      });
    };
    expect(await turn("")).toBe(45);
    expect(await turn('dir="rtl"')).toBe(-45);
  });

  test("from right to left, and with fab-start, the dial lines up on the button's outer edge", async ({ page }) => {
    for (const [extra, attributes] of [
      ["", 'dir="rtl"'],
      ["fab-start", ""],
    ] as const) {
      await open(page, [CSS.all, FAB], DIAL(extra, attributes));
      await settle(page);
      await openDial(page);
      const fab = (await page.locator("#fab").boundingBox())!;
      expect(fab.x).toBeCloseTo(20, 0);
      for (const a of await boxes(page)) expect(a.left).toBeCloseTo(fab.x, 0);
    }
  });

  test("the actions come one after another, the nearest first, all within 320 ms", async ({ page }) => {
    await open(page, [CSS.all, FAB], DIAL());
    const timing = await page.locator(".fab-action").evaluateAll((actions) =>
      actions.map((a) => {
        const css = getComputedStyle(a);
        const seconds = (value: string): number[] => value.split(",").map((v) => parseFloat(v) * 1000);
        return { delay: seconds(css.transitionDelay)[0]!, longest: Math.max(...seconds(css.transitionDuration)) };
      }),
    );
    for (let i = 1; i < timing.length; i++) expect(timing[i]!.delay).toBeGreaterThan(timing[i - 1]!.delay);
    const last = timing.at(-1)!;
    expect(last.delay + last.longest).toBeLessThanOrEqual(320);
  });

  test("with reduced motion it opens at once, its icon already turned", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await open(page, [CSS.all, FAB], DIAL());
    await settle(page);
    await page.locator("#fab").click();
    const now = await page.evaluate(() => ({
      actions: [...document.querySelectorAll(".fab-action")].map((a) => {
        const css = getComputedStyle(a);
        return [parseFloat(css.transitionDelay), parseFloat(css.transitionDuration), css.opacity];
      }),
      icon: getComputedStyle(document.querySelector(".fab-icon")!).transitionDuration,
    }));
    for (const [delay, duration, opacity] of now.actions) expect([delay, duration, opacity]).toEqual([0, 0, "1"]);
    expect(parseFloat(now.icon)).toBe(0);
  });

  for (const style of STYLES)
    for (const theme of THEMES)
      test(`the words of the actions stay readable, ${style}, ${theme}`, async ({ page }) => {
        await inStyle(page, style, theme, [FAB], DIAL());
        await page.locator("#fab").click();
        await settle(page);
        const contrast = await wordContrast(page, ".fab-action > span");
        for (const [name, ratio] of Object.entries(contrast)) expect(ratio, name).toBeGreaterThanOrEqual(4.5);
      });
});

// A press in the middle of the button opens the dial, and a second press there closes it, whatever stands there while
// it is open: the button itself, a fab-close or the main action as a fab-main, in each of the five openings. Each
// action, and the main action, runs and closes the dial (popovertargetaction="hide"); the focus goes back to the button.
test.describe("a second press closes it", () => {
  // Waits for what moves to stop. Safari cancels a transition that a later one takes over, which ends its promise with an
  // error: that one has stopped too.
  const still = (page: Page): Promise<void> =>
    page.evaluate(() => Promise.allSettled(document.getAnimations().map((a) => a.finished)).then(() => undefined));
  const OPENINGS = ["", "fab-quarter", "fab-half", "fab-row", "fab-morph"] as const;
  const MIDDLE = {
    none: "",
    close: `<button type="button" class="btn btn-primary btn-circle btn-xl fab fab-close" popovertarget="create" popovertargetaction="hide" aria-label="Close"><span class="fab-icon" aria-hidden="true">+</span></button>`,
    main: `<button type="button" class="btn btn-secondary btn-circle btn-xl fab fab-main" popovertarget="create" popovertargetaction="hide" aria-label="Ask" onclick="document.body.dataset.ran = (document.body.dataset.ran ?? '') + 'Ask '"><span class="fab-icon" aria-hidden="true">*</span></button>`,
  } as const;
  const OPENED = (opening: string, middle: keyof typeof MIDDLE): string => `<main><h1>Notes</h1>
  <button type="button" class="btn btn-primary btn-circle btn-xl fab ${opening}" id="fab" popovertarget="create" aria-label="Create">
    <span class="fab-icon" aria-hidden="true">+</span>
  </button>
  <div class="fab-dial" popover id="create" role="group" aria-label="Create">${MIDDLE[middle]}
    ${ACTIONS.map((a) => `<button type="button" class="btn btn-circle btn-lg fab-action" popovertarget="create" popovertargetaction="hide" onclick="document.body.dataset.ran = (document.body.dataset.ran ?? '') + '${a} '"><span class="fab-label">${a}</span></button>`).join("")}
  </div></main>`;
  const OPENINGS_CSS = "/packages/css/dist/components/fab-openings.css";
  const middleOf = async (page: Page): Promise<{ x: number; y: number }> => {
    const box = (await page.locator("#fab").boundingBox())!;
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  };

  for (const opening of OPENINGS)
    for (const middle of Object.keys(MIDDLE) as (keyof typeof MIDDLE)[])
      test(`${opening || "column"}, ${middle} in the middle`, async ({ page }) => {
        const errors = pageErrors(page);
        await open(page, [CSS.all, FAB, OPENINGS_CSS], OPENED(opening, middle));
        await still(page);
        const dial = page.locator("#create");
        const { x, y } = await middleOf(page);
        // Open, let it settle, close: twice, so it opens again after it was closed.
        for (let round = 0; round < 2; round++) {
          await page.mouse.click(x, y);
          await expect(dial).toBeVisible();
          await still(page);
          await page.mouse.click(x, y);
          await expect(dial).toBeHidden();
        }
        // A second press while it is still opening closes it too. It comes as soon as the button in the middle of the
        // dial, or the opener when there is none, is what lies under the pointer, checked every frame: a fixed wait
        // could press the opener on a slow machine, before the dial's middle came over it.
        await page.mouse.click(x, y);
        await page.waitForFunction(
          ([px, py, own]) => {
            const under = document.elementFromPoint(px, py);
            return Boolean(under?.closest(own ? "#create .fab-main, #create .fab-close" : "#fab"));
          },
          [x, y, middle !== "none"] as const,
          { polling: "raf" },
        );
        await page.mouse.click(x, y);
        await expect(dial).toBeHidden();
        await still(page);
        // The main action runs as it closes the dial; nothing else does.
        expect(await page.evaluate(() => document.body.dataset["ran"] ?? "")).toBe(
          middle === "main" ? "Ask Ask Ask " : "",
        );
        expect(errors).toEqual([]);
      });

  for (const opening of OPENINGS)
    test(`${opening || "column"}: an action runs and closes the dial, by pointer and by keyboard`, async ({
      page,
      browserName,
    }) => {
      await open(page, [CSS.all, FAB, OPENINGS_CSS], OPENED(opening, "none"));
      await still(page);
      const dial = page.locator("#create");
      const { x, y } = await middleOf(page);
      await page.mouse.click(x, y);
      await still(page);
      const event = (await page.locator(".fab-action").nth(1).boundingBox())!;
      await page.mouse.click(event.x + event.width / 2, event.y + event.height / 2);
      await expect(dial).toBeHidden();
      // By keyboard: Enter opens it, Tab reaches the first action, Enter runs it, and the focus is back on the button.
      await page.locator("#fab").focus();
      await page.keyboard.press("Enter");
      await expect(dial).toBeVisible();
      await page.keyboard.press("Tab");
      await page.keyboard.press("Enter");
      await expect(dial).toBeHidden();
      // Safari gives the focus back only to a button that had it, which is this one, from the keyboard.
      await expect(page.locator("#fab")).toBeFocused();
      expect(await page.evaluate(() => document.body.dataset["ran"])).toBe("Note Photo ");
      expect(browserName).toBeTruthy();
    });

  test("an action that closes the dial is not heard as expanded or collapsed itself", async ({ page, browserName }) => {
    test.skip(browserName !== "chromium", "Chromium tells its accessibility tree to the test");
    await open(page, [CSS.all, FAB, OPENINGS_CSS], OPENED("", "main"));
    await still(page);
    await page.locator("#fab").click();
    await still(page);
    const cdp = await page.context().newCDPSession(page);
    const { nodes } = (await cdp.send("Accessibility.getFullAXTree")) as {
      nodes: { name?: { value?: string }; properties?: { name: string; value: { value: unknown } }[] }[];
    };
    const states = ["Ask", ...ACTIONS].map(
      (name) =>
        nodes.find((n) => n.name?.value === name)?.properties?.find((p) => p.name === "expanded")?.value.value ??
        "none",
    );
    expect(states).toEqual(["none", "none", "none", "none", "none"]);
  });

  // Where each opening puts the actions (docs/components/fab-openings.md), from left to right and from right to left.
  const around = async (page: Page) =>
    page.evaluate(() => {
      const mid = (r: DOMRect) => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
      const fab = document.getElementById("fab")!.getBoundingClientRect();
      const dial = document.getElementById("create")!.getBoundingClientRect();
      return {
        fab: { ...mid(fab), left: fab.left, right: fab.right, top: fab.top, bottom: fab.bottom },
        dial: { left: dial.left, right: dial.right, top: dial.top, bottom: dial.bottom },
        actions: [...document.querySelectorAll(".fab-action")].map((a) => mid(a.getBoundingClientRect())),
        labels: [...document.querySelectorAll(".fab-label")].map((l) => getComputedStyle(l).visibility),
        middle: [...document.querySelectorAll(".fab-close, .fab-main")].map((m) => mid(m.getBoundingClientRect())),
        width: innerWidth,
      };
    });
  for (const dir of ["ltr", "rtl"] as const)
    test(`each opening puts the actions in its own place, ${dir}`, async ({ page }) => {
      for (const opening of OPENINGS) {
        await open(
          page,
          [CSS.all, FAB, OPENINGS_CSS],
          OPENED(opening, "close").replace("<main>", `<main dir="${dir}">`),
        );
        await page.locator("html").evaluate((html, d) => {
          html.setAttribute("dir", d);
        }, dir);
        await still(page);
        await page.locator("#fab").click();
        await still(page);
        const at = await around(page);
        const label = `${opening || "column"} ${dir} ${JSON.stringify(at.actions)}`;
        // Toward the page: to the left of a button on the right, to the right of one on the left.
        const inward = (x: number) => (dir === "ltr" ? x <= at.fab.x + 1 : x >= at.fab.x - 1);
        const distance = at.actions.map((a) => Math.hypot(a.x - at.fab.x, a.y - at.fab.y));
        if (opening === "") {
          // A column above the button, the first one nearest.
          for (const a of at.actions) expect(Math.abs(a.x - at.fab.x), label).toBeLessThanOrEqual(1);
          expect(
            [...distance].sort((p, q) => p - q),
            label,
          ).toEqual(distance);
          // Each with its words as a tag beside it.
          expect(at.labels, label).toEqual(ACTIONS.map(() => "visible"));
        } else if (opening === "fab-quarter" || opening === "fab-half") {
          // On a circle around the button: all as far from its middle, and none below it.
          for (const d of distance) expect(Math.abs(d - (distance[0] ?? 0)), label).toBeLessThanOrEqual(2);
          for (const a of at.actions) expect(a.y, label).toBeLessThanOrEqual(at.fab.y + 1);
          if (opening === "fab-quarter") for (const a of at.actions) expect(inward(a.x), label).toBe(true);
          else {
            // A half circle: the button in the middle of the bottom edge, actions on both sides of it.
            expect(Math.abs(at.fab.x - at.width / 2), label).toBeLessThanOrEqual(1);
            expect(
              at.actions.some((a) => a.x < at.fab.x - 4) && at.actions.some((a) => a.x > at.fab.x + 4),
              label,
            ).toBe(true);
          }
        } else if (opening === "fab-row") {
          // In a row beside the button, toward the page, the first one nearest.
          for (const a of at.actions) expect(Math.abs(a.y - at.fab.y), label).toBeLessThanOrEqual(1);
          for (const a of at.actions) expect(inward(a.x), label).toBe(true);
          expect(
            [...distance].sort((p, q) => p - q),
            label,
          ).toEqual(distance);
        } else {
          // The button grows into a panel: the panel takes its corner, and holds every action.
          const corner = dir === "ltr" ? at.dial.right - at.fab.right : at.fab.left - at.dial.left;
          expect(Math.abs(corner), label).toBeLessThanOrEqual(1);
          expect(Math.abs(at.dial.bottom - at.fab.bottom), label).toBeLessThanOrEqual(1);
          for (const a of at.actions) {
            expect(
              a.x >= at.dial.left && a.x <= at.dial.right && a.y >= at.dial.top && a.y <= at.dial.bottom,
              label,
            ).toBe(true);
          }
        }
        // A close button takes the button's place while the dial is open, whatever the opening.
        expect(at.middle.length, label).toBe(1);
        if (opening !== "fab-morph") {
          expect(Math.abs((at.middle[0]?.x ?? 0) - at.fab.x), label).toBeLessThanOrEqual(1);
          expect(Math.abs((at.middle[0]?.y ?? 0) - at.fab.y), label).toBeLessThanOrEqual(1);
        }
      }
    });
});
