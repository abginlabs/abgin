// Buttons, more inside them (docs/components/button-extra.md) and feedback while work runs (docs/components/button.md):
// a second line, a count, a dot, a key hint, a mark for a new tab, a dashed line, a label that folds away in a narrow bar
// and is then shown as a tooltip, and @abgin/ui/button, which shows busy, done, failed and progress at the button's size
// and lets a form be sent once.

import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { CSS, pageErrors } from "./helpers.ts";
import { mountRoot, overlayPage, rect } from "./overlay-helpers.ts";

const EXTRA = "/packages/css/dist/components/button-extra.css";
// What the parts are drawn by (button-extra.json, requires): the dot is an indicator, the key a kbd.
const NEEDS = ["/packages/css/dist/components/indicator.css", "/packages/css/dist/components/kbd.css"];

declare global {
  interface Window {
    sent: number;
  }
}

const PARTS = `
  <div style="padding: 48px; display: flex; flex-wrap: wrap; gap: 16px; align-items: start">
    <button type="button" class="btn btn-primary" id="two"><span class="btn-label">Download<span class="btn-sub">macOS, 42 MB</span></span></button>
    <button type="button" class="btn" id="one">Download</button>
    <button type="button" class="btn" id="count">Inbox<span class="btn-count">12</span></button>
    <button type="button" class="btn btn-square" id="dot" aria-label="Messages, new ones"><svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20"></svg><span class="indicator-item btn-dot"></span></button>
    <button type="button" class="btn" id="kbd" aria-keyshortcuts="Control+K">Search<kbd class="kbd btn-kbd">Ctrl K</kbd></button>
    <a class="btn btn-external" id="out" href="https://example.com/" target="_blank">Read the docs</a>
    <button type="button" class="btn btn-outline btn-dash" id="dash">Add a column</button>
    <button type="button" class="btn btn-soft btn-primary btn-dash" id="dash-color">New board</button>
  </div>`;

const BAR = (width: string): string => `
  <div role="toolbar" aria-label="Message" style="container-type: inline-size; inline-size: ${width}; display: flex; gap: 8px; margin: 80px">
    <button type="button" class="btn btn-fold" id="fold"><svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20"></svg><span class="btn-label">Archive</span></button>
    <button type="button" class="btn btn-square" id="icon" aria-label="Share"><svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20"></svg></button>
  </div>`;

const FORM = `
  <form data-busy-on-submit id="f" style="margin: 40px">
    <button type="submit" class="btn btn-primary" id="save">Save changes</button>
  </form>`;

const ui = (page: Page, run: string): Promise<unknown> =>
  page.evaluate(async (run) => {
    const feedback = await import("@abgin/ui/button");
    const save = document.getElementById("save")!;
    // eslint-disable-next-line @typescript-eslint/no-implied-eval -- the step to run comes from the test itself
    const step = new Function("ui", "save", run) as (ui: unknown, save: HTMLElement) => unknown;
    return step(feedback, save);
  }, run);

test("the parts sit in the button: a second line, a count, a dot on the corner, a key, and a dashed line", async ({
  page,
}) => {
  const errors = pageErrors(page);
  await overlayPage(page, [CSS.all, ...NEEDS, EXTRA], PARTS);
  // Two lines start on one edge, and the second is smaller and lighter.
  const lines = await page.evaluate(() => {
    const label = document.querySelector("#two .btn-label")!;
    const sub = document.querySelector<HTMLElement>("#two .btn-sub")!;
    const range = document.createRange();
    range.selectNodeContents(label.firstChild!);
    return {
      first: range.getBoundingClientRect().left,
      second: sub.getBoundingClientRect().left,
      below: sub.getBoundingClientRect().top >= range.getBoundingClientRect().bottom - 1,
      smaller: parseFloat(getComputedStyle(sub).fontSize) < parseFloat(getComputedStyle(label).fontSize),
      weight: getComputedStyle(sub).fontWeight,
    };
  });
  expect(Math.abs(lines.first - lines.second)).toBeLessThanOrEqual(1);
  expect(lines.below).toBe(true);
  expect(lines.smaller).toBe(true);
  expect(lines.weight).toBe("400");
  // The count is a capsule after the label.
  const count = await page.locator("#count .btn-count").evaluate((e) => ({
    radius: parseFloat(getComputedStyle(e).borderTopLeftRadius),
    height: e.getBoundingClientRect().height,
  }));
  expect(count.radius).toBeGreaterThanOrEqual(count.height / 2 - 1);
  // The dot sits inside the top end corner, the gap-tight away from both edges.
  const button = await rect(page, "#dot");
  const dot = await rect(page, "#dot .btn-dot");
  expect(dot.top - button.top).toBeGreaterThan(0);
  expect(dot.top - button.top).toBeLessThan(8);
  expect(button.right - dot.right).toBeGreaterThan(0);
  expect(button.right - dot.right).toBeLessThan(8);
  // The key goes to the end, in a monospaced face.
  expect(await page.locator("#kbd .btn-kbd").evaluate((e) => getComputedStyle(e).fontFamily)).toMatch(/mono/i);
  // A dashed line: in the label's color on a button with a color, and the strong line of the page on one without.
  const dash = (id: string): Promise<{ style: string; line: string; text: string }> =>
    page.locator(id).evaluate((e) => {
      const s = getComputedStyle(e);
      return { style: s.borderTopStyle, line: s.borderTopColor, text: s.color };
    });
  expect((await dash("#dash")).style).toBe("dashed");
  const colored = await dash("#dash-color");
  expect(colored.style).toBe("dashed");
  expect(colored.line).toBe(colored.text);
  expect(errors).toEqual([]);
});

test("the dot sits on the top left corner right to left, and the new-tab arrow turns", async ({ page }) => {
  await overlayPage(page, [CSS.all, ...NEEDS, EXTRA], `<div dir="rtl">${PARTS}</div>`);
  const button = await rect(page, "#dot");
  const dot = await rect(page, "#dot .btn-dot");
  expect(dot.left - button.left).toBeGreaterThan(0);
  expect(dot.left - button.left).toBeLessThan(8);
  const turn = (id: string): Promise<string> => page.locator(id).evaluate((e) => getComputedStyle(e, "::after").scale);
  expect(await turn("#out")).toBe("-1 1");
});

test("a link to a new tab says so, and the dot and the key hint keep the button's name", async ({ page }) => {
  await overlayPage(page, [CSS.all, ...NEEDS, EXTRA], PARTS);
  await expect(page.getByRole("link", { name: /Read the docs.*opens in a new tab/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "Messages, new ones" })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Search/ })).toHaveAttribute("aria-keyshortcuts", "Control+K");
});

test("a key hint goes on a touch screen", async ({ browser }) => {
  const context = await browser.newContext({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 800 } });
  const page = await context.newPage();
  // A phone with no mouse: WebKit and Chromium report a coarse pointer for it; Firefox has no such phone.
  await overlayPage(page, [CSS.all, ...NEEDS, EXTRA], PARTS);
  const coarse = await page.evaluate(() => matchMedia("(pointer: coarse) and (not (any-pointer: fine))").matches);
  test.skip(!coarse, "This browser has no phone to be");
  await expect(page.locator("#kbd .btn-kbd")).toBeHidden();
  await context.close();
});

test("in a narrow bar the label folds away, the button turns square, and its name shows as a tooltip", async ({
  page,
}) => {
  const errors = pageErrors(page);
  await overlayPage(page, [CSS.all, ...NEEDS, EXTRA], BAR("40rem"));
  await mountRoot(page, "tooltip");
  const wide = await rect(page, "#fold");
  expect(wide.right - wide.left).toBeGreaterThan(wide.bottom - wide.top + 20);
  await page.locator("[role=toolbar]").evaluate((bar) => {
    bar.style.inlineSize = "12rem";
  });
  await expect
    .poll(async () => {
      const r = await rect(page, "#fold");
      return Math.round(r.right - r.left - (r.bottom - r.top));
    })
    .toBe(0);
  // Folded from sight only: the button keeps its name.
  await expect(page.getByRole("button", { name: "Archive" })).toBeVisible();
  // Its name and the name of an icon-only button show on hover and on focus, in one tooltip for all.
  await page.hover("#fold");
  const tip = page.locator(".tooltip:popover-open");
  await expect(tip).toHaveText("Archive");
  await expect(tip).toHaveAttribute("aria-hidden", "true");
  await page.mouse.move(0, 0);
  await expect(tip).toHaveCount(0);
  await page.focus("#icon");
  await expect(page.locator(".tooltip:popover-open")).toHaveText("Share");
  await page.keyboard.press("Escape");
  await expect(page.locator(".tooltip:popover-open")).toHaveCount(0);
  await expect(page.locator(".tooltip")).toHaveCount(1);
  expect(errors).toEqual([]);
});

test("a label with room shows no tooltip", async ({ page }) => {
  await overlayPage(page, [CSS.all, ...NEEDS, EXTRA], BAR("40rem"));
  await mountRoot(page, "tooltip");
  await page.hover("#fold");
  await page.waitForTimeout(300);
  await expect(page.locator(".tooltip:popover-open")).toHaveCount(0);
});

test("busy keeps the button's width and shows a spinner in the middle; done and failed come back to the label", async ({
  page,
}) => {
  const errors = pageErrors(page);
  await overlayPage(page, [CSS.all, ...NEEDS, EXTRA], FORM, { motion: true });
  const before = await rect(page, "#save");
  await ui(page, "ui.busy(save)");
  const save = page.locator("#save");
  await expect(save).toHaveAttribute("aria-busy", "true");
  await expect(save).toHaveAttribute("data-feedback", "busy");
  const busy = await rect(page, "#save");
  expect(busy.right - busy.left).toBeCloseTo(before.right - before.left, 0);
  expect(busy.bottom - busy.top).toBeCloseTo(before.bottom - before.top, 0);
  // The label keeps its room and goes out of sight; the spinner is in the middle.
  const look = await save.evaluate((e) => {
    const box = e.getBoundingClientRect();
    const spin = getComputedStyle(e, "::before");
    return {
      ink: getComputedStyle(e).webkitTextFillColor,
      width: parseFloat(spin.inlineSize),
      position: spin.position,
      middle: box.width / 2,
    };
  });
  expect(look.ink).toBe("rgba(0, 0, 0, 0)");
  expect(look.position).toBe("absolute");
  expect(look.width).toBeGreaterThan(0);
  // Done: a tick, no longer busy, and after the hold the label again.
  await ui(page, "ui.done(save, { hold: 300 })");
  await expect(save).toHaveAttribute("data-feedback", "done");
  await expect(save).not.toHaveAttribute("aria-busy");
  expect(await save.evaluate((e) => getComputedStyle(e, "::before").rotate)).toBe("45deg");
  await expect(save).not.toHaveAttribute("data-feedback");
  const after = await rect(page, "#save");
  expect(after.right - after.left).toBeCloseTo(before.right - before.left, 0);
  // Failed: a cross, and a shake.
  await ui(page, "ui.failed(save, { hold: 300 })");
  await expect(save).toHaveAttribute("data-feedback", "failed");
  expect(await save.evaluate((e) => getComputedStyle(e).animationName)).toBe("ab-btn-nudge");
  await expect(save).not.toHaveAttribute("data-feedback");
  expect(errors).toEqual([]);
});

test("busy with a promise shows done when it keeps it, failed when it breaks it, and hands on what it gives", async ({
  page,
}) => {
  await overlayPage(page, [CSS.all, ...NEEDS, EXTRA], FORM);
  const save = page.locator("#save");
  expect(await ui(page, "return ui.busy(save, Promise.resolve(7), { hold: 5000 })")).toBe(7);
  await expect(save).toHaveAttribute("data-feedback", "done");
  expect(
    await ui(page, "return ui.busy(save, Promise.reject(new Error('no')), { hold: 5000 }).catch((e) => e.message)"),
  ).toBe("no");
  await expect(save).toHaveAttribute("data-feedback", "failed");
  await ui(page, "ui.idle(save)");
  await expect(save).not.toHaveAttribute("data-feedback");
});

for (const dir of ["ltr", "rtl"] as const)
  test(`progress fills from the start, ${dir}, and is busy until it is full`, async ({ page }) => {
    await overlayPage(page, [CSS.all, ...NEEDS, EXTRA], `<div dir="${dir}">${FORM}</div>`);
    const save = page.locator("#save");
    await ui(page, "ui.progress(save, 0.4)");
    await expect(save).toHaveAttribute("aria-busy", "true");
    const fill = await save.evaluate((e) => {
      const after = getComputedStyle(e, "::after");
      return { scale: after.scale, origin: parseFloat(after.transformOrigin), width: e.clientWidth };
    });
    expect(fill.scale).toBe("0.4 1");
    expect(fill.origin).toBeCloseTo(dir === "ltr" ? 0 : fill.width, 0);
    // No spinner: the fill says it is working, and the label stays.
    expect(await save.evaluate((e) => getComputedStyle(e, "::before").display)).toBe("none");
    await ui(page, "ui.progress(save, 2)");
    expect(await save.evaluate((e) => getComputedStyle(e, "::after").scale)).toBe("1");
    await expect(save).not.toHaveAttribute("aria-busy");
    await ui(page, "ui.progress(save, null)");
    await expect(save).not.toHaveAttribute("data-progress");
  });

test("a form with data-busy-on-submit is sent once: a second press waits until the app says how it went", async ({
  page,
}) => {
  const errors = pageErrors(page);
  await overlayPage(page, [CSS.all, ...NEEDS, EXTRA], FORM);
  await page.evaluate(async () => {
    window.sent = 0;
    document.getElementById("f")!.addEventListener("submit", (e) => {
      e.preventDefault();
      window.sent++;
    });
    const { autoInit } = await import("@abgin/ui/auto");
    const { createScope } = await import("@abgin/core/lifecycle");
    await autoInit(createScope()).ready;
  });
  const save = page.locator("#save");
  await save.click();
  await expect(save).toHaveAttribute("data-feedback", "busy");
  await save.click();
  await page.keyboard.press("Enter");
  expect(await page.evaluate(() => window.sent)).toBe(1);
  await ui(page, "ui.idle(save)");
  await save.click();
  expect(await page.evaluate(() => window.sent)).toBe(2);
  // From the keyboard too, and busy keeps focus and stays in the Tab order: it is only waiting.
  await ui(page, "ui.idle(save)");
  await save.focus();
  await page.keyboard.press("Enter");
  expect(await page.evaluate(() => window.sent)).toBe(3);
  await expect(save).toHaveAttribute("data-feedback", "busy");
  await expect(save).toBeFocused();
  await expect(save).not.toHaveAttribute("aria-disabled");
  expect(errors).toEqual([]);
});

test("with reduced motion the tick and the cross are just there, and nothing shakes", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await overlayPage(page, [CSS.all, ...NEEDS, EXTRA], FORM + PARTS, { motion: true });
  await ui(page, "ui.failed(save, { hold: 5000 })");
  const moves = await page.evaluate(() => {
    const save = document.getElementById("save")!;
    return {
      shake: parseFloat(getComputedStyle(save).animationDuration),
      mark: parseFloat(getComputedStyle(save, "::before").transitionDuration),
      dot: parseFloat(getComputedStyle(document.querySelector(".btn-dot")!).transitionDuration),
    };
  });
  expect(moves).toEqual({ shake: 0, mark: 0, dot: 0 });
});

test("the parts and the feedback pass the automated accessibility checks", async ({ page }) => {
  await overlayPage(page, [CSS.all, ...NEEDS, EXTRA], `<main>${PARTS}${BAR("12rem")}${FORM}</main>`);
  await ui(page, "ui.busy(save)");
  const results = await new AxeBuilder({ page }).include("main").analyze();
  expect(results.violations).toEqual([]);
});

// ---- Part 3: the split button ----

const SPLIT = `
  <div style="margin: 48px">
    <div class="dropdown">
      <div class="join btn-split" role="group" aria-label="Save">
        <button type="button" class="btn btn-primary join-item" id="main">Save</button>
        <button type="button" class="btn btn-primary join-item btn-split-toggle" id="more" popovertarget="ways" aria-haspopup="menu" aria-label="More ways to save"><svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16"></svg></button>
      </div>
      <div class="dropdown-menu" popover id="ways" role="menu" aria-label="More ways to save" data-placement="block-end end">
        <ul class="menu" role="none">
          <li role="none"><button type="button" class="menu-item" role="menuitem">Save as draft</button></li>
          <li role="none"><button type="button" class="menu-item" role="menuitem">Save a copy</button></li>
        </ul>
      </div>
    </div>
  </div>`;

/** Where an element is, and its size. */
interface Box {
  left: number;
  right: number;
  top: number;
  width: number;
  height: number;
}
const box = (page: Page, selector: string): Promise<Box> =>
  page.locator(selector).evaluate((e) => {
    const { left, right, top, width, height } = e.getBoundingClientRect();
    return { left, right, top, width, height };
  });

const turn = (page: Page): Promise<string> => page.locator("#more > svg").evaluate((e) => getComputedStyle(e).rotate);

test("a split button: one action and a narrow arrow, of one height, that opens its menu and turns over while open", async ({
  page,
}) => {
  const errors = pageErrors(page);
  await overlayPage(page, [CSS.all, ...NEEDS, EXTRA], SPLIT);
  await mountRoot(page, "dropdown");
  const main = await box(page, "#main");
  const more = await box(page, "#more");
  expect(more.height).toBeCloseTo(main.height, 0);
  expect(more.width).toBeLessThan(main.width);
  expect(more.width).toBeGreaterThanOrEqual(24);
  expect(more.left).toBeCloseTo(main.right, 0);
  expect(await turn(page)).toBe("none");
  await page.locator("#more").click();
  await expect(page.locator("#ways")).toBeVisible();
  await expect(page.locator("#more")).toHaveAttribute("aria-expanded", "true");
  expect(await turn(page)).toBe("180deg");
  // It rests pressed while open.
  expect(
    await page.locator("#more").evaluate((e) => getComputedStyle(e).getPropertyValue("--ab-private-state-mix")),
  ).not.toBe("0%");
  await page.keyboard.press("Escape");
  await expect(page.locator("#ways")).toBeHidden();
  expect(await turn(page)).toBe("none");
  expect(errors).toEqual([]);
});

test("without the script, the open menu itself turns the arrow over", async ({ page }) => {
  await overlayPage(page, [CSS.all, ...NEEDS, EXTRA], SPLIT);
  await page.locator("#ways").evaluate((e: HTMLElement) => {
    e.showPopover();
  });
  expect(await turn(page)).toBe("180deg");
});

// ---- Part 4: careful actions ----

const SAY = (name: string, extra = ""): string =>
  `<span class="btn-say"><span>${name}</span>${extra}<span data-say="done" aria-hidden="true">Deleted</span></span>`;
const CAREFUL = `
  <div style="margin: 48px; display: flex; gap: 16px; align-items: center">
    <button type="button" class="btn btn-error btn-hold" id="hold" data-hold="400">${SAY(
      "Hold to delete",
      '<span data-say="holding" aria-hidden="true">Keep holding…</span><span data-say="armed" aria-hidden="true">Press again to delete</span>',
    )}</button>
    <button type="button" class="btn btn-error btn-circle btn-hold" id="ring" data-hold="400" aria-label="Empty the bin"><svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20"></svg></button>
    <button type="button" class="btn btn-soft btn-error" id="twice" data-press-twice>${SAY(
      "Remove member",
      '<span data-say="armed" aria-hidden="true">Sure? Press again</span>',
    )}</button>
  </div>
  <code id="link">abgin.dev/i/7Kq2</code>
  <button type="button" class="btn btn-outline btn-copy" id="copy" data-copy-from="link"><svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20"></svg><span class="btn-say"><span>Copy link</span><span data-say="done" aria-hidden="true">Copied</span><span data-say="failed" aria-hidden="true">Couldn’t copy</span></span></button>`;

declare global {
  interface Window {
    confirmed: string[];
  }
}

/** The page with the careful actions, the button script mounted, and every abgin:confirm counted. */
async function careful(page: Page, dir: "ltr" | "rtl" = "ltr", motion = false): Promise<void> {
  await overlayPage(page, [CSS.all, ...NEEDS, EXTRA], `<main dir="${dir}">${CAREFUL}</main>`, { motion });
  await page.evaluate(async () => {
    window.confirmed = [];
    document.addEventListener("abgin:confirm", (e) => window.confirmed.push((e.target as HTMLElement).id));
    const { button } = await import("@abgin/ui/button");
    button.mount(document);
  });
}

const saying = (page: Page, id: string): Promise<string | null> => page.locator(`#${id}`).getAttribute("data-saying");
const shown = (page: Page, id: string): Promise<string[]> =>
  page
    .locator(`#${id} .btn-say > *`)
    .evaluateAll((all) => all.filter((e) => getComputedStyle(e).opacity === "1").map((e) => e.textContent));

test("held to the end, a hold button fills, says so, sends abgin:confirm once, and comes back", async ({ page }) => {
  const errors = pageErrors(page);
  await careful(page);
  const width = (): Promise<number> => page.locator("#hold").evaluate((e: HTMLElement) => e.offsetWidth);
  const before = await width();
  const where = await box(page, "#hold");
  await page.mouse.move(where.left + 20, where.top + where.height / 2);
  await page.mouse.down();
  await expect.poll(() => saying(page, "hold")).toBe("holding");
  expect(await shown(page, "hold")).toEqual(["Keep holding…"]);
  await expect.poll(() => saying(page, "hold")).toBe("done");
  await page.mouse.up();
  expect(await page.evaluate(() => window.confirmed)).toEqual(["hold"]);
  expect(await shown(page, "hold")).toEqual(["Deleted"]);
  // The words change in one place: the button keeps its width (it only gives way under the finger while full).
  expect(await width()).toBe(before);
  // The click that ends the hold is part of it, not a second press.
  await expect.poll(() => saying(page, "hold"), { timeout: 4000 }).toBeNull();
  expect(await page.evaluate(() => window.confirmed)).toEqual(["hold"]);
  await expect.poll(() => page.locator("#hold").evaluate((e) => e.style.getPropertyValue("--ab-btn-hold"))).toBe("0");
  expect(errors).toEqual([]);
});

test("let go early, it drains back and asks for a second press, which confirms; unanswered, it stops asking", async ({
  page,
}) => {
  await careful(page);
  const hold = page.locator("#hold");
  await page.mouse.move((await box(page, "#hold")).left + 30, (await box(page, "#hold")).top + 10);
  await page.mouse.down();
  await page.waitForTimeout(150);
  await page.mouse.up();
  await expect.poll(() => saying(page, "hold")).toBe("armed");
  expect(await shown(page, "hold")).toEqual(["Press again to delete"]);
  await expect.poll(() => hold.evaluate((e) => e.style.getPropertyValue("--ab-btn-hold"))).toBe("0");
  await hold.click();
  await expect.poll(() => saying(page, "hold")).toBe("done");
  expect(await page.evaluate(() => window.confirmed)).toEqual(["hold"]);
  // Asked again and left alone: after the wait it shows its name again, and confirms nothing.
  await expect.poll(() => saying(page, "hold"), { timeout: 4000 }).toBeNull();
  await page.locator("#twice").click();
  await expect.poll(() => saying(page, "twice")).toBe("armed");
  await expect.poll(() => saying(page, "twice"), { timeout: 5000 }).toBeNull();
  expect(await page.evaluate(() => window.confirmed)).toEqual(["hold"]);
});

test("from the keyboard: Space held to the end confirms, and Enter pressed twice does too", async ({ page }) => {
  await careful(page);
  await page.locator("#hold").focus();
  await page.keyboard.down(" ");
  await expect.poll(() => saying(page, "hold")).toBe("done");
  await page.keyboard.up(" ");
  expect(await page.evaluate(() => window.confirmed)).toEqual(["hold"]);
  await expect.poll(() => saying(page, "hold"), { timeout: 4000 }).toBeNull();
  await page.keyboard.press("Enter");
  await expect.poll(() => saying(page, "hold")).toBe("armed");
  await page.keyboard.press("Enter");
  await expect.poll(() => saying(page, "hold")).toBe("done");
  expect(await page.evaluate(() => window.confirmed)).toEqual(["hold", "hold"]);
  await expect(page.locator("#hold")).toBeFocused();
});

test("press twice: the first press asks, with a line that runs out, the second confirms", async ({ page }) => {
  await careful(page, "ltr", true);
  const twice = page.locator("#twice");
  const width = (await box(page, "#twice")).width;
  await twice.click();
  expect(await saying(page, "twice")).toBe("armed");
  await expect.poll(() => shown(page, "twice")).toEqual(["Sure? Press again"]);
  expect(await twice.evaluate((e) => getComputedStyle(e, "::after").animationName)).toBe("ab-btn-wait");
  expect((await box(page, "#twice")).width).toBeCloseTo(width, 0);
  await twice.click();
  expect(await saying(page, "twice")).toBe("done");
  expect(await page.evaluate(() => window.confirmed)).toEqual(["twice"]);
});

for (const dir of ["ltr", "rtl"] as const)
  test(`the hold fill grows from the start, ${dir}, as the progress fill does`, async ({ page }) => {
    await careful(page, dir);
    const clip = await page.locator("#hold").evaluate((e) => {
      e.style.setProperty("--ab-btn-hold", "0.4");
      return getComputedStyle(e, "::before").clipPath;
    });
    expect(clip).toBe(dir === "ltr" ? "inset(0px 60% 0px 0%)" : "inset(0px 0% 0px 60%)");
    // Without words, a ring around the button fills instead.
    const ring = await page.locator("#ring").evaluate((e) => {
      e.style.setProperty("--ab-btn-hold", "0.4");
      const s = getComputedStyle(e, "::before");
      return { mask: s.maskImage, clip: s.clipPath, wider: e.getBoundingClientRect().width };
    });
    expect(ring.mask).toContain("conic-gradient");
    expect(ring.clip).toBe("none");
  });

test("a copy button shows a tick and Copied for a moment, or a shake when it can't copy", async ({ page }) => {
  await careful(page);
  await page.evaluate(async () => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: () => Promise.resolve() },
    });
    const { mountClipboard } = await import("@abgin/ui/clipboard");
    const { createScope } = await import("@abgin/core/lifecycle");
    mountClipboard(document, createScope());
  });
  const copy = page.locator("#copy");
  await copy.click();
  await expect.poll(() => saying(page, "copy")).toBe("done");
  expect(await shown(page, "copy")).toEqual(["Copied"]);
  const tick = await copy.evaluate((e) => ({
    mark: getComputedStyle(e, "::before").content,
    icon: getComputedStyle(e.querySelector("svg")!).display,
  }));
  expect(tick).toEqual({ mark: '""', icon: "none" });
  await expect.poll(() => saying(page, "copy"), { timeout: 3000 }).toBeNull();
  await page.evaluate(() => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: () => Promise.reject(new Error("denied")) },
    });
  });
  await copy.click();
  await expect.poll(() => saying(page, "copy")).toBe("failed");
  expect(await shown(page, "copy")).toEqual(["Couldn’t copy"]);
});

test("the auto loader loads the button script for hold and press-twice buttons", async ({ page }) => {
  await overlayPage(page, [CSS.all, ...NEEDS, EXTRA], `<main>${CAREFUL}</main>`);
  await page.evaluate(async () => {
    const { autoInit } = await import("@abgin/ui/auto");
    const { createScope } = await import("@abgin/core/lifecycle");
    await autoInit(createScope()).ready;
  });
  await page.locator("#twice").click();
  await expect.poll(() => saying(page, "twice")).toBe("armed");
});

test("with reduced motion a hold still fills, but nothing gives way, rings out or travels", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await careful(page, "ltr", true);
  const held = await page.locator("#hold").evaluate((e) => {
    e.style.setProperty("--ab-btn-hold", "0.5");
    e.setAttribute("data-saying", "holding");
    return {
      transform: getComputedStyle(e).transform,
      clip: getComputedStyle(e, "::before").clipPath,
      words: getComputedStyle(e.querySelector(".btn-say > *")!).translate,
    };
  });
  expect(held.transform).toBe("matrix(1, 0, 0, 1, 0, 0)");
  expect(held.clip).toBe("inset(0px 50% 0px 0%)");
  const done = await page.locator("#hold").evaluate((e) => {
    e.setAttribute("data-saying", "done");
    return parseFloat(getComputedStyle(e, "::after").animationDuration);
  });
  expect(done).toBe(0);
});

test("the split button and the careful actions pass the automated accessibility checks, at rest and asking", async ({
  page,
}) => {
  await careful(page);
  await page.locator("main").evaluate((main, split) => {
    main.insertAdjacentHTML("beforeend", split);
  }, SPLIT);
  await page.locator("#twice").click();
  await page.locator("#hold").evaluate((e) => {
    e.setAttribute("data-saying", "holding");
    e.style.setProperty("--ab-btn-hold", "0.5");
  });
  const results = await new AxeBuilder({ page }).include("main").analyze();
  expect(results.violations).toEqual([]);
});
