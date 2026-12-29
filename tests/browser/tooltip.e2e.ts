// Tooltip (docs/components/tooltip.md): placed on any side of its control and aligned along it, flipped and shifted to
// stay on screen, with an arrow that points at the middle of its control wherever it ended up. It shows at once unless a
// delay is asked for, stays open with tooltip-open, and opens in the way of each style. The behaviors it has had longer
// (focus, Escape, touch, one at a time) are in overlays.e2e.ts.

import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { CSS } from "./helpers.ts";
import { isOpen, mountRoot, overlayPage, rect } from "./overlay-helpers.ts";

const TIP = (placement = "", attributes = "", style = "margin: 160px 240px", cls = "tooltip"): string => `
  <button type="button" class="btn" id="c" aria-describedby="t" style="${style}">Save</button>
  <span class="${cls}" role="tooltip" popover="manual" id="t"${placement ? ` data-placement="${placement}"` : ""} ${attributes}>Saves the document</span>
  <button type="button" class="btn" id="d" aria-describedby="u">Open</button>
  <span class="tooltip" role="tooltip" popover="manual" id="u">Opens a document</span>`;

/** Where the arrow ended up: its side, and where its point is in the page. */
const arrow = (page: Page, id = "t"): Promise<{ side: string; x: number; y: number }> =>
  page.evaluate((id) => {
    const tip = document.getElementById(id)!;
    const box = tip.getBoundingClientRect();
    const at = Number.parseFloat(tip.style.getPropertyValue("--ab-private-tooltip-arrow-at"));
    const side = tip.getAttribute("data-side") ?? "";
    const across = side === "top" || side === "bottom";
    return { side, x: across ? box.left + at : box.left, y: across ? box.top : box.top + at };
  }, id);
/** Whether the arrow has settled: the same side and the same point in two reads a frame apart, with its place set. While
    it opens, the tooltip is aimed once more on each frame, and one frame may still show where it stood before it was
    placed beside its control. */
const settled = (page: Page, id = "t"): Promise<boolean> =>
  page.evaluate(async (id) => {
    const tip = document.getElementById(id)!;
    const read = (): string => {
      const box = tip.getBoundingClientRect();
      const at = Number.parseFloat(tip.style.getPropertyValue("--ab-private-tooltip-arrow-at"));
      return at > 0
        ? `${tip.getAttribute("data-side") ?? ""} ${String(at)} ${String(box.left)} ${String(box.top)}`
        : "";
    };
    const before = read();
    await new Promise((done) => requestAnimationFrame(done));
    return before !== "" && read() === before;
  }, id);
const middle = async (page: Page, selector: string): Promise<{ x: number; y: number }> => {
  const r = await rect(page, selector);
  return { x: (r.left + r.right) / 2, y: (r.top + r.bottom) / 2 };
};
/** Keyboard focus on the first control of a fresh page, which shows its tooltip. */
const focus = (page: Page): Promise<void> => page.keyboard.press("Tab");

for (const dir of ["ltr", "rtl"] as const)
  test(`every side and alignment, ${dir}: beside its control, with the arrow at its middle`, async ({ page }) => {
    const sides = { "block-start": "top", "block-end": "bottom", "inline-start": dir === "ltr" ? "left" : "right" };
    const all = { ...sides, "inline-end": dir === "ltr" ? "right" : "left" };
    for (const [side, physical] of Object.entries(all))
      for (const align of ["start", "center", "end"]) {
        await overlayPage(page, [CSS.all], `<div dir="${dir}">${TIP(`${side} ${align}`)}</div>`);
        await mountRoot(page, "tooltip");
        await focus(page);
        const label = `${dir} ${side} ${align}`;
        await expect.poll(() => isOpen(page, "t"), label).toBe(true);
        await expect.poll(async () => (await arrow(page)).side, label).toBe(physical);
        await expect.poll(() => settled(page), label).toBe(true);
        const control = await rect(page, "#c");
        const tip = await rect(page, "#t");
        // The arrow and the tight gap between the box and its control.
        const gap = {
          top: control.top - tip.bottom,
          bottom: tip.top - control.bottom,
          left: control.left - tip.right,
          right: tip.left - control.right,
        }[physical]!;
        expect(gap, label).toBeGreaterThanOrEqual(8);
        expect(gap, label).toBeLessThanOrEqual(12.5);
        const point = await arrow(page);
        const c = await middle(page, "#c");
        // At the middle of its control; aligned to an end of a larger control, as near it as the corners let it.
        const across = physical === "top" || physical === "bottom";
        const off = across ? Math.abs(point.x - c.x) : Math.abs(point.y - c.y);
        const [from, to] = across ? [control.left, control.right] : [control.top, control.bottom];
        const at = across ? point.x : point.y;
        if (align === "center") expect(off, label).toBeLessThan(1.5);
        else
          expect(at > from + 4 && at < to - 4, `${label} ${String(at)} in ${String(from)} to ${String(to)}`).toBe(true);
      }
  });

test("with no room it flips to the other side, and near an edge it shifts while the arrow keeps pointing", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 500 });
  await overlayPage(
    page,
    [CSS.all],
    TIP("", "", "position: fixed; inset: 4px auto auto 4px").replace(
      "Saves the document",
      "Saves the document to the folder it came from",
    ),
  );
  await mountRoot(page, "tooltip");
  await focus(page);
  await expect.poll(async () => (await arrow(page)).side).toBe("bottom");
  const tip = await rect(page, "#t");
  expect(tip.left).toBeGreaterThanOrEqual(0);
  const c = await middle(page, "#c");
  expect(Math.abs((await arrow(page)).x - c.x)).toBeLessThan(1.5);
});

test("it shows at once; a delay can be asked for on one tooltip or in CSS, and the next one needs none", async ({
  page,
}) => {
  await overlayPage(page, [CSS.all], TIP());
  await mountRoot(page, "tooltip");
  await page.mouse.move(5, 5);
  await page.locator("#c").hover();
  await expect.poll(() => isOpen(page, "t"), { timeout: 150 }).toBe(true);

  for (const [what, body] of [
    ["data-delay", TIP("", 'data-delay="400"')],
    ["--ab-tooltip-delay", `<style>:root { --ab-tooltip-delay: 0.4s }</style>${TIP()}`],
  ] as const) {
    await overlayPage(page, [CSS.all], body);
    await mountRoot(page, "tooltip");
    await page.mouse.move(5, 5);
    await page.locator("#c").hover();
    await page.waitForTimeout(200);
    expect(await isOpen(page, "t"), what).toBe(false);
    await expect.poll(() => isOpen(page, "t"), what).toBe(true);
    // Shown, so the next one shows at once.
    await page.locator("#d").hover();
    await expect.poll(() => isOpen(page, "u"), { message: what, timeout: 150 }).toBe(true);
  }
});

test("leaving, it stays for its close delay, long enough to reach it; data-close-delay and the token set it", async ({
  page,
}) => {
  for (const [what, body, stays] of [
    ["default", TIP(), 0],
    ["data-close-delay", TIP("", 'data-close-delay="600"'), 400],
    ["--ab-tooltip-close-delay", `<style>:root { --ab-tooltip-close-delay: 600ms }</style>${TIP()}`, 400],
  ] as const) {
    await overlayPage(page, [CSS.all], body);
    await mountRoot(page, "tooltip");
    await page.locator("#c").hover();
    await expect.poll(() => isOpen(page, "t")).toBe(true);
    await page.mouse.move(5, 5);
    if (stays) {
      await page.waitForTimeout(stays);
      expect(await isOpen(page, "t"), what).toBe(true);
    }
    await expect.poll(() => isOpen(page, "t"), what).toBe(false);
  }
});

test("tooltip-open keeps it shown: on load without moving, several at once, through Escape and clicks", async ({
  page,
}) => {
  await overlayPage(
    page,
    [CSS.all],
    TIP("", "", undefined, "tooltip tooltip-open") +
      `<button type="button" class="btn" id="e" aria-describedby="v">More</button>
       <span class="tooltip tooltip-open" role="tooltip" popover="manual" id="v" data-placement="block-end">More options</span>`,
    { motion: true },
  );
  await mountRoot(page, "tooltip");
  expect([await isOpen(page, "t"), await isOpen(page, "v")]).toEqual([true, true]);
  // It was there as the page loaded: nothing ran.
  expect(await page.evaluate(() => document.getElementById("t")!.getAnimations().length)).toBe(0);
  await page.keyboard.press("Escape");
  await page.locator("#d").hover();
  await expect.poll(() => isOpen(page, "u")).toBe(true);
  await page.mouse.down();
  await page.mouse.up();
  expect([await isOpen(page, "t"), await isOpen(page, "v")]).toEqual([true, true]);
  // Taken away, it hides; given again, it opens, this time with its motion.
  await page.evaluate(() => {
    document.getElementById("t")!.classList.remove("tooltip-open");
  });
  await expect.poll(() => isOpen(page, "t")).toBe(false);
  await page.evaluate(() => {
    document.getElementById("t")!.classList.add("tooltip-open");
  });
  await expect.poll(() => isOpen(page, "t")).toBe(true);
  expect(await page.evaluate(() => document.getElementById("t")!.hasAttribute("data-still"))).toBe(false);
});

for (const design of ["standard", "neumorphism", "clay", "jelly", "skeuo"] as const)
  test(`${design}: it opens out of its arrow, closes quicker, and a color class colors it`, async ({ page }) => {
    const sheets = design === "standard" ? [CSS.all] : [CSS.all, `/packages/styles/dist/${design}.css`];
    await overlayPage(
      page,
      sheets,
      `<div data-style="${design}">${TIP()}<span class="tooltip tooltip-primary" id="p" popover="manual" role="tooltip">Primary</span></div>`,
      { motion: true },
    );
    await mountRoot(page, "tooltip");
    await focus(page);
    await expect.poll(() => isOpen(page, "t")).toBe(true);
    // The longest of its transitions, as it opens and as it closes.
    const longest = (): Promise<number> =>
      page.evaluate(() =>
        Math.max(
          ...getComputedStyle(document.getElementById("t")!)
            .transitionDuration.split(",")
            .map((each) => Number.parseFloat(each) * (each.trim().endsWith("ms") ? 1 : 1000)),
        ),
      );
    const opening = await longest();
    expect(opening).toBeGreaterThan(0);
    // It grows out of the point of its arrow, at the middle of its control: measured once it has opened.
    await page.waitForFunction(() => document.getElementById("t")!.getAnimations().length === 0);
    const origin = await page.evaluate(() => {
      const tip = document.getElementById("t")!;
      const [x = 0] = getComputedStyle(tip).transformOrigin.split(" ").map(Number.parseFloat);
      const control = document.getElementById("c")!.getBoundingClientRect();
      return tip.getBoundingClientRect().left + x - (control.left + control.right) / 2;
    });
    expect(Math.abs(origin)).toBeLessThan(2);
    await page.keyboard.press("Escape");
    expect(await longest()).toBeLessThan(opening);
    const fills = await page.evaluate(() =>
      ["t", "p"].map((id) => getComputedStyle(document.getElementById(id)!).backgroundColor),
    );
    expect(fills[1]).not.toBe(fills[0]);
  });

test("with reduced motion it is just there, in every style", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const design of ["standard", "jelly", "skeuo"]) {
    const sheets = design === "standard" ? [CSS.all] : [CSS.all, `/packages/styles/dist/${design}.css`];
    await overlayPage(page, sheets, `<div data-style="${design}">${TIP()}</div>`, { motion: true });
    await mountRoot(page, "tooltip");
    await focus(page);
    expect(await isOpen(page, "t"), design).toBe(true);
    const times = await page.evaluate(() =>
      getComputedStyle(document.getElementById("t")!).transitionDuration.split(",").map(Number.parseFloat),
    );
    expect(Math.max(...times), design).toBe(0);
  }
});

test("no axe violations with tooltips shown", async ({ page }) => {
  await overlayPage(page, [CSS.all], `<main>${TIP("", "", undefined, "tooltip tooltip-open")}</main>`);
  await mountRoot(page, "tooltip");
  await expect.poll(() => isOpen(page, "t")).toBe(true);
  const result = await new AxeBuilder({ page }).include("main").analyze();
  expect(result.violations.map((v) => v.id)).toEqual([]);
});

test("the name of an icon button is no step of its own: one Escape closes the dialog around it", async ({ page }) => {
  await overlayPage(
    page,
    [CSS.all],
    `<dialog class="modal" id="m" aria-label="Notes"><div class="modal-box"><button type="button" class="btn btn-square" aria-label="Pin the note"></button></div></dialog>`,
  );
  await mountRoot(page, "tooltip");
  await page.locator("#m").evaluate((el) => {
    (el as HTMLDialogElement).showModal();
  });
  await page.getByRole("button", { name: "Pin the note" }).hover();
  await expect(page.locator(".tooltip:popover-open")).toHaveText("Pin the note");
  await page.keyboard.press("Escape");
  await expect(page.locator("#m")).toBeHidden();
});
