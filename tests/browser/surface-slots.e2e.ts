// Surface slots (D-113, DESIGN_TOKENS.md "Surface slots"): a design language paints components by setting
// --ab-surface-<role>-* on the root, and every component of the role follows. Standard sets none, which the pixel
// tests cover. Here the slots are set to marker values and read back from the computed styles. The shadow slot holds
// layers that go in front of the component's own shadow (without it, components put a clear layer there); the focus
// halo goes in front of both.

import { expect, test } from "@playwright/test";
import { CSS, open } from "./helpers.ts";

const FILL = "rgb(1, 2, 3)";
const EDGE = "rgb(4, 5, 6)";
const SHADOW = "rgb(7, 8, 9) 0px 0px 0px 3px";
const PRESSED = "rgb(10, 11, 12) 0px 0px 0px 5px inset";

/** The standard stylesheet, and the stylesheet of a component that isn't in it. */
const sheets = (component?: string): string[] =>
  component ? [CSS.standard, `/packages/css/dist/components/${component}.css`] : [CSS.standard];

/** The slots of a role, set to the marker values above (as a style attribute). */
const SLOTS = (role: string, pressed = false): string =>
  `--ab-surface-${role}-fill: ${FILL}; --ab-surface-${role}-edge: ${EDGE}; --ab-surface-${role}-shadow: 0 0 0 3px rgb(7, 8, 9);` +
  (pressed ? ` --ab-surface-${role}-shadow-pressed: inset 0 0 0 5px rgb(10, 11, 12);` : "");

/** Markup, the element to read, and the parts of the slot it takes (a tooltip's fill is inverted, a button's is its color). */
const CASES: { role: string; html: string; reads: ("fill" | "edge" | "shadow")[]; css?: string }[] = [
  {
    role: "overlay",
    html: `<div class="popover" popover="manual" id="x">Popover</div>`,
    reads: ["fill", "edge", "shadow"],
  },
  {
    role: "overlay",
    html: `<div class="dropdown-menu" popover="manual" id="x">Menu</div>`,
    reads: ["fill", "edge", "shadow"],
  },
  { role: "overlay", html: `<div class="tooltip" popover="manual" id="x">Tip</div>`, reads: ["shadow"] },
  { role: "overlay", html: `<div class="modal-box" id="x">Dialog</div>`, reads: ["fill", "edge", "shadow"] },
  {
    role: "overlay",
    html: `<div class="drawer" style="position: static" id="x">Drawer</div>`,
    reads: ["fill", "edge", "shadow"],
  },
  { role: "overlay", html: `<div class="sheet" id="x">Sheet</div>`, reads: ["fill", "shadow"], css: "sheet" },
  { role: "overlay", html: `<div class="toast" id="x">Saved</div>`, reads: ["fill", "edge", "shadow"] },
  { role: "bar", html: `<nav class="navbar" id="x">Bar</nav>`, reads: ["fill", "edge", "shadow"] },
  { role: "bar", html: `<div class="toolbar" id="x">Bar</div>`, reads: ["fill", "edge", "shadow"] },
  {
    role: "bar",
    html: `<nav class="tabbar" id="x"><a class="tabbar-item" href="#a">A</a></nav>`,
    reads: ["fill", "edge", "shadow"],
    css: "tabbar",
  },
  { role: "bar", html: `<nav class="sidebar" id="x">Side</nav>`, reads: ["fill", "edge"], css: "sidebar" },
  { role: "control", html: `<button type="button" class="btn" id="x">Save</button>`, reads: ["shadow"] },
  {
    role: "control",
    html: `<header class="appbar"><button type="button" class="appbar-button" id="x">Done</button></header>`,
    reads: ["fill"],
    css: "appbar",
  },
  { role: "container", html: `<div class="card" id="x">Card</div>`, reads: ["fill", "edge", "shadow"] },
];

for (const c of CASES) {
  const name = /class="([a-z-]+)/.exec(c.html)?.[1] ?? "";
  test(`${name} reads the ${c.role} slots`, async ({ page }) => {
    await open(page, sheets(c.css), `<div style="${SLOTS(c.role)}">${c.html}</div>`);
    const style = await page.locator("#x").evaluate((el) => {
      const s = getComputedStyle(el);
      return { fill: s.backgroundColor, edge: s.borderBlockStartColor, shadow: s.boxShadow };
    });
    if (c.reads.includes("fill")) expect(style.fill, "fill").toBe(FILL);
    if (c.reads.includes("edge")) expect(style.edge, "edge").toBe(EDGE);
    // In front of the component's own shadow, which stays.
    if (c.reads.includes("shadow")) expect(style.shadow.startsWith(`${SHADOW}, `), style.shadow).toBe(true);
  });
}

test("a flat surface stays flat: no shadow of its own, none from the pack", async ({ page }) => {
  await open(page, sheets("sidebar"), `<div style="${SLOTS("bar")}"><nav class="sidebar" id="x">Side</nav></div>`);
  expect(await page.locator("#x").evaluate((el) => getComputedStyle(el).boxShadow)).toBe("none");
});

test("a tinted card keeps its color line over the edge slot", async ({ page }) => {
  await open(
    page,
    [CSS.standard],
    `<div style="${SLOTS("container")}"><div class="card card-primary" id="x">Card</div></div>`,
  );
  expect(await page.locator("#x").evaluate((el) => getComputedStyle(el).borderBlockStartColor)).not.toBe(EDGE);
});

test("buttons in an app bar group share the group's surface and take no shadow of their own", async ({ page }) => {
  await open(
    page,
    sheets("appbar"),
    `<div style="${SLOTS("control")}"><div class="appbar-group"><button type="button" class="appbar-button" id="x">A</button></div></div>`,
  );
  expect(await page.locator("#x").evaluate((el) => getComputedStyle(el).boxShadow)).toBe("none");
});

test("the focus halo goes around a button's shadow, and around the pressed shadow while it is pressed", async ({
  page,
}) => {
  await open(
    page,
    [CSS.standard],
    `<div style="${SLOTS("control", true)}"><button type="button" class="btn" id="x">Save</button></div>`,
  );
  const button = page.locator("#x");
  // Focus from script, as from the keyboard: Safari leaves buttons out of the Tab order.
  await button.focus();
  await expect(button).toBeFocused();
  const shadow = await button.evaluate((el) => getComputedStyle(el).boxShadow);
  expect(shadow.includes(`, ${SHADOW}, `), `the halo, then the shadow: ${shadow}`).toBe(true);

  const box = await button.boundingBox();
  if (!box) throw new Error("no button box");
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  const pressed = await button.evaluate((el) => getComputedStyle(el).boxShadow);
  // Browsers differ on whether a press keeps the focus visible, so the halo is optional here.
  expect(pressed.includes(PRESSED) && !pressed.includes(SHADOW), pressed).toBe(true);
  await page.mouse.up();
});

test("an invalid field keeps its ring while it has focus", async ({ page }) => {
  await open(page, [CSS.standard], `<input class="input" id="x" aria-invalid="true" aria-label="Email">`);
  const field = page.locator("#x");
  const settled = (): Promise<unknown> =>
    page.waitForFunction(() => document.getAnimations().every((a) => a.playState === "finished"));
  const inset = async (): Promise<string> =>
    (await field.evaluate((el) => getComputedStyle(el).boxShadow))
      .split(/,(?![^(]*\))/)
      .map((s) => s.trim())
      .filter((s) => s.endsWith("inset") && !/ 0px 0px 0px 0px inset$/.test(s))
      .join();
  await settled();
  const ring = await inset();
  expect(ring).toContain("inset");
  await field.focus();
  await settled();
  expect(await inset(), "the ring stays").toBe(ring);
});
