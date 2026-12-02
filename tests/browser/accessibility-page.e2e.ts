// The accessibility page (apps/playground/accessibility.html, Phase 08) with one markup in three appearances: standard, the
// CSS-only glass `lite` tier, and GPU glass. Automated checks cover a part of WCAG 2.2; they are no conformance claim.
// What needs a person or assistive technology is in docs/spec/ACCESSIBILITY.md.

import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { pageErrors } from "./helpers.ts";

// These tests load the GPU and take screenshots: one worker per browser.
test.describe.configure({ mode: "default", timeout: 120_000 });

const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
type Appearance = "standard" | "lite" | "glass";
interface Config {
  readonly appearance?: Appearance;
  readonly direction?: "ltr" | "rtl";
  readonly theme?: "auto" | "light" | "dark";
  readonly motion?: "auto" | "reduced";
  readonly transparency?: "auto" | "reduced";
}

/** Keyboard selection: Playwright's Firefox crashes the page when axe runs after a mouse click on a radio. */
async function select(page: Page, name: string, value: string): Promise<void> {
  const radio = page.locator(`input[name="${name}"][value="${value}"]`);
  await radio.focus();
  await page.keyboard.press("Space");
  await expect(radio).toBeChecked();
}

async function configurePage(page: Page, config: Config): Promise<void> {
  for (const [name, value] of Object.entries(config) as [string, string][]) await select(page, name, value);
  await page.evaluate(() => {
    (document.activeElement as HTMLElement | null)?.blur();
    window.scrollTo(0, 0);
  });
  await settled(page);
}

/** Transitions ended, and in the GPU appearance the first surfaces are drawn. */
async function settled(page: Page): Promise<void> {
  await page.waitForFunction(() =>
    document.getAnimations().every((a) => a.playState !== "running" || !("transitionProperty" in a)),
  );
  const gpu = await page.evaluate(() => {
    const root = document.documentElement;
    return (
      root.dataset["appearance"] === "glass" &&
      root.dataset["quality"] !== "lite" &&
      root.dataset["transparency"] !== "reduced" &&
      !matchMedia("(forced-colors: active)").matches &&
      !matchMedia("(prefers-contrast: more)").matches
    );
  });
  if (gpu) {
    await page.locator("#primary").scrollIntoViewIfNeeded();
    await expect(page.locator("#primary > canvas")).toHaveCount(1, { timeout: 15_000 });
  } else await expect(page.locator("canvas")).toHaveCount(0, { timeout: 15_000 });
}

async function openPage(page: Page, config: Config = {}): Promise<void> {
  await page.goto("/apps/playground/dist/accessibility.html?software");
  await page.locator("html[data-ready]").waitFor({ state: "attached" });
  await configurePage(page, config);
}

async function audit(page: Page, label: string, disabled: string[] = []): Promise<void> {
  const result = await new AxeBuilder({ page }).withTags(TAGS).disableRules(disabled).analyze();
  test.info().annotations.push({
    type: "axe",
    description: `${label}: ${result.passes.length} rules passed, ${result.incomplete.length} incomplete (${result.incomplete.map((r) => r.id).join(", ") || "none"})`,
  });
  expect(
    result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`),
    label,
  ).toEqual([]);
}

const AUDITS: readonly [string, Config][] = [
  ["standard light ltr", { theme: "light" }],
  ["standard dark rtl", { theme: "dark", direction: "rtl" }],
  ["lite light rtl", { appearance: "lite", theme: "light", direction: "rtl" }],
  ["lite dark ltr", { appearance: "lite", theme: "dark" }],
  ["gpu light ltr", { appearance: "glass", theme: "light" }],
  ["gpu dark rtl", { appearance: "glass", theme: "dark", direction: "rtl" }],
  ["gpu reduced motion", { appearance: "glass", theme: "light", motion: "reduced" }],
  ["reduced transparency", { appearance: "glass", theme: "light", transparency: "reduced" }],
];
for (const [label, config] of AUDITS) {
  test(`no axe violations: ${label}`, async ({ page }) => {
    await openPage(page, config);
    await audit(page, label);
  });
}

test("no axe violations: increased contrast and forced colors", async ({ page }) => {
  await page.emulateMedia({ contrast: "more" });
  await openPage(page, { appearance: "glass", theme: "light" });
  await audit(page, "contrast more");
  await page.emulateMedia({ contrast: "no-preference", forcedColors: "active" });
  await settled(page);
  // axe reads Chromium's `-webkit-text-fill-color`, which keeps the authored color in forced colors although the system
  // color is painted. The painted contrast is measured in the forced colors test below.
  await audit(page, "forced colors", ["color-contrast"]);
});

test("accessibility tree: the same in every appearance and direction; GPU layers are not in it", async ({ page }) => {
  const errors = pageErrors(page);
  const sections = ["states", "fa", "ar", "en"].map((name) => `[data-sample="${name}"]`);
  const parts = [...sections, "#toolbar", "#form", "#dynamic"];
  const tree = async () => {
    const out: Record<string, string> = {};
    for (const part of parts) out[part] = await page.locator(part).ariaSnapshot();
    return out;
  };
  await openPage(page, { theme: "light" });
  const standard = await tree();
  const out: Record<string, Awaited<ReturnType<typeof tree>>> = {};
  for (const [label, config] of [
    ["lite", { appearance: "lite" }],
    ["glass", { appearance: "glass" }],
    ["glass rtl", { direction: "rtl" }],
  ] as const) {
    await configurePage(page, config);
    out[label] = await tree();
  }
  const layers = await page.evaluate(() =>
    [...document.querySelectorAll("canvas")].map((c) => ({
      hidden: c.getAttribute("aria-hidden"),
      tabIndex: c.tabIndex,
      pointer: getComputedStyle(c).pointerEvents,
      focused: (() => {
        c.focus();
        return document.activeElement === c;
      })(),
    })),
  );
  expect(standard['[data-sample="states"]']).toContain('button "Save changes"');
  expect(standard['[data-sample="states"]']).toMatch(/button "Bold" \[pressed\]/);
  expect(standard['[data-sample="states"]']).toMatch(/button "Disabled" \[disabled\]/);
  expect(standard['[data-sample="states"]']).toContain('button "Next"');
  expect(standard['[data-sample="states"]']).toContain('link "Go to languages"');
  expect(standard['[data-sample="fa"]']).toContain('button "ذخیره تغییرات"');
  expect(standard['[data-sample="ar"]']).toContain('button "حفظ التغييرات"');
  for (const [label, t] of Object.entries(out)) expect(t, label).toEqual(standard);
  expect(layers.length).toBeGreaterThan(5);
  for (const layer of layers) expect(layer).toEqual({ hidden: "true", tabIndex: -1, pointer: "none", focused: false });
  expect(errors).toEqual([]);
});

const id = (page: Page) => page.evaluate(() => document.activeElement?.id ?? "");

for (const appearance of ["standard", "lite", "glass"] as const) {
  test(`keyboard (${appearance}): skip link, Tab order, native activation exactly once, dialog, form, and no focus loss`, async ({
    page,
  }) => {
    const errors = pageErrors(page);
    await openPage(page, { appearance, theme: "light" });
    await page.evaluate(() => {
      const log: string[] = [];
      (window as unknown as { log: string[] }).log = log;
      document.addEventListener("click", (e) => log.push((e.target as Element).closest("[id]")?.id ?? ""), true);
      document.addEventListener("focusout", (e) => {
        if (e.relatedTarget === null) log.push(`lost ${(e.target as Element).id}`);
      });
    });
    const log = () => page.evaluate(() => (window as unknown as { log: string[] }).log.splice(0));
    // The skip link is the first stop, becomes visible, and moves focus to the content.
    await page.evaluate(() => {
      document.body.tabIndex = -1;
      document.body.focus();
      document.body.removeAttribute("tabindex");
    });
    await page.keyboard.press("Tab");
    const skip = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement;
      return { cls: el.className, clip: getComputedStyle(el).clipPath };
    });
    expect(skip).toEqual({ cls: "skip-link", clip: "none" });
    await page.keyboard.press("Enter");
    expect(await id(page)).toBe("main");
    const hidden = await page.locator(".skip-link").evaluate((el) => getComputedStyle(el).clipPath);
    expect(hidden).toBe("inset(50%)");
    await log();
    // Tab order of the reference controls is the document order; disabled controls are skipped, unavailable ones not.
    const order = [];
    for (let i = 0; i < 7; i++) {
      await page.keyboard.press("Tab");
      order.push(await id(page));
    }
    expect(order).toEqual(["primary", "neutral", "pressed", "unpressed", "unavailable", "icon", "link"]);
    for (let i = 0; i < 3; i++) await page.keyboard.press("Shift+Tab");
    expect(await id(page)).toBe("unpressed");
    // One activation per key press, by Enter and by Space, also when the key is held or repeated.
    await page.keyboard.press("Space");
    expect(await page.locator("#unpressed").getAttribute("aria-pressed")).toBe("true");
    await page.keyboard.press("Enter");
    expect(await page.locator("#unpressed").getAttribute("aria-pressed")).toBe("false");
    await page.keyboard.down("Space");
    await page.waitForTimeout(150);
    await page.keyboard.up("Space");
    expect(await page.locator("#unpressed").getAttribute("aria-pressed")).toBe("true");
    expect(await log()).toEqual(["unpressed", "unpressed", "unpressed"]);
    // From pointer to keyboard and back, and programmatic activation.
    await page.locator("#primary").click();
    await page.keyboard.press("Enter");
    await page.locator("#primary").evaluate((el: HTMLElement) => {
      el.click();
    });
    expect(await log()).toEqual(["primary", "primary", "primary"]);
    // Escape cancels a key press on a button in progress? Native buttons: releasing elsewhere does.
    await page.keyboard.down("Space");
    await page.keyboard.press("Tab");
    await page.keyboard.up("Space");
    expect(await id(page)).toBe("neutral");
    expect((await log()).filter((l) => l === "primary")).toEqual([]);
    // The toolbar is one Tab stop.
    await page.locator("#toolbar .btn").first().focus();
    await page.keyboard.press("ArrowRight");
    expect(await page.evaluate(() => document.activeElement?.textContent)).toBe("Italic");
    await page.keyboard.press("Space");
    expect(await page.evaluate(() => document.activeElement?.getAttribute("aria-pressed"))).toBe("true");
    await page.keyboard.press("Tab");
    expect(await id(page)).toBe("dialog-open");
    // Native dialog: focus goes in, Escape closes, focus returns.
    await page.keyboard.press("Enter");
    expect(await page.evaluate(() => document.activeElement?.closest("dialog")?.id)).toBe("dialog");
    await page.keyboard.press("Escape");
    expect(await id(page)).toBe("dialog-open");
    // Forms keep their native behavior.
    await page.locator("#name").focus();
    await page.keyboard.type("Sara");
    await page.keyboard.press("Enter");
    await expect(page.locator("#sent")).toHaveText("Sent");
    await log();
    // Focus stays through a change of appearance, theme, direction, and preferences.
    await page.locator("#below").focus();
    const kept = await page.evaluate(async () => {
      const root = document.documentElement;
      const changes: [string, string][] = [
        ["data-appearance", "standard"],
        ["data-appearance", "glass"],
        ["data-theme", "dark"],
        ["dir", "rtl"],
        ["data-transparency", "reduced"],
        ["data-transparency", "auto"],
        ["data-motion", "reduced"],
        ["dir", "ltr"],
      ];
      const lost: string[] = [];
      for (const [name, value] of changes) {
        root.setAttribute(name, value);
        for (let i = 0; i < 12; i++) await new Promise((resolve) => requestAnimationFrame(resolve));
        if (document.activeElement?.id !== "below") lost.push(`${name}=${value}`);
      }
      return lost;
    });
    expect(kept).toEqual([]);
    expect((await log()).filter((l) => l.startsWith("lost"))).toEqual([]);
    expect(errors).toEqual([]);
  });
}

/** Pixels around an element that differ between two screenshots, per side, and their largest channel difference. */
async function ringPixels(page: Page, target: Locator): Promise<{ changed: number; perimeter: number }> {
  const box = (await target.boundingBox())!;
  const clip = { x: box.x - 8, y: box.y - 8, width: box.width + 16, height: box.height + 16 };
  await page.evaluate(() => {
    (document.activeElement as HTMLElement | null)?.blur();
  });
  await page.waitForTimeout(350);
  const without = (await page.screenshot({ clip })).toString("base64");
  // Keyboard modality, so `:focus-visible` matches.
  await page.keyboard.press("Shift");
  await target.focus();
  await page.waitForTimeout(350);
  const withRing = (await page.screenshot({ clip })).toString("base64");
  return page.evaluate(
    async ({ a, b, inner }) => {
      const read = async (png: string) => {
        const img = new Image();
        img.src = `data:image/png;base64,${png}`;
        await img.decode();
        const c = new OffscreenCanvas(img.width, img.height);
        const x = c.getContext("2d")!;
        x.drawImage(img, 0, 0);
        return { w: img.width, h: img.height, d: x.getImageData(0, 0, img.width, img.height).data };
      };
      const [p, q] = await Promise.all([read(a), read(b)]);
      let changed = 0;
      for (let y = 0; y < p.h; y++)
        for (let x = 0; x < p.w; x++) {
          // Only outside the element: a hover or focus light inside it is no indicator.
          if (x >= 7 && x < inner.w + 9 && y >= 7 && y < inner.h + 9) continue;
          const k = (y * p.w + x) * 4;
          if (Math.max(...[0, 1, 2].map((i) => Math.abs(p.d[k + i]! - q.d[k + i]!))) > 40) changed++;
        }
      return { changed, perimeter: 2 * (inner.w + inner.h) };
    },
    { a: without, b: withRing, inner: { w: Math.round(box.width), h: Math.round(box.height) } },
  );
}

test("focus indicators are visible in every appearance, direction, and preference, and only for keyboard focus", async ({
  page,
}) => {
  const errors = pageErrors(page);
  await page.setViewportSize({ width: 1024, height: 900 });
  await openPage(page, { theme: "light" });
  const out: Record<string, Awaited<ReturnType<typeof ringPixels>>> = {};
  const look = async (label: string) => {
    for (const target of ["#primary", "#pressed", "#unavailable", "#link"])
      out[`${label} ${target}`] = await ringPixels(page, page.locator(target));
  };
  await look("standard");
  await configurePage(page, { appearance: "lite" });
  await look("lite");
  await configurePage(page, { appearance: "glass" });
  await look("glass");
  await configurePage(page, { theme: "dark", direction: "rtl" });
  await look("glass dark rtl");
  await page.emulateMedia({ forcedColors: "active" });
  await settled(page);
  await look("forced colors");
  await page.locator("#primary").focus();
  const forced = await page.locator("#primary").evaluate((el) => {
    const s = getComputedStyle(el);
    return [s.outlineStyle, s.outlineWidth];
  });
  await page.emulateMedia({ forcedColors: "none" });
  // A mouse click shows no ring on a button.
  await settled(page);
  await page.locator("#neutral").click();
  const mouse = await page.locator("#neutral").evaluate((el) => [el.matches(":focus"), el.matches(":focus-visible")]);
  test.info().annotations.push({ type: "focus-ring", description: JSON.stringify(out) });
  for (const [label, v] of Object.entries(out))
    // At least a 1 px line all around (WCAG 2.4.13 asks for a 2 px perimeter; the ring is 2 px plus the halo).
    expect(v.changed, label).toBeGreaterThan(v.perimeter);
  expect(forced).toEqual(["solid", "2px"]);
  expect(mouse).toEqual([true, false]);
  expect(errors).toEqual([]);
});

test("forced colors: states stay distinguishable without fills, shadows, or opacity", async ({ page }) => {
  await page.emulateMedia({ forcedColors: "active" });
  await openPage(page, { appearance: "glass" });
  const states = await page.evaluate(() => {
    const probe = (color: string): string => {
      const el = document.createElement("i");
      el.style.color = color;
      document.body.append(el);
      const value = getComputedStyle(el).color;
      el.remove();
      return value;
    };
    const read = (target: string) => {
      const el = document.getElementById(target)!;
      const s = getComputedStyle(el);
      const after = getComputedStyle(el, "::after");
      return {
        color: s.color,
        border: s.borderTopColor,
        width: s.borderTopWidth,
        opacity: s.opacity,
        filter: s.backdropFilter,
        ring: after.content === "none" ? null : [after.borderTopStyle, after.borderTopWidth, after.borderTopColor],
      };
    };
    return {
      system: { gray: probe("GrayText"), highlight: probe("Highlight"), text: probe("ButtonText") },
      neutral: read("neutral"),
      pressed: read("pressed"),
      unpressed: read("unpressed"),
      disabled: read("disabled"),
      unavailable: read("unavailable"),
      layers: document.querySelectorAll("canvas").length,
    };
  });
  // The contrast of the painted label: the darkest against the lightest pixel inside the button.
  const painted: Record<string, number> = {};
  for (const target of ["primary", "neutral", "pressed", "unavailable", "link"]) {
    const box = (await page.locator(`#${target}`).boundingBox())!;
    const png = await page.screenshot({
      clip: { x: box.x + 5, y: box.y + 5, width: box.width - 10, height: box.height - 10 },
    });
    painted[target] = await page.evaluate(async (png) => {
      const img = new Image();
      img.src = `data:image/png;base64,${png}`;
      await img.decode();
      const c = new OffscreenCanvas(img.width, img.height);
      const x = c.getContext("2d")!;
      x.drawImage(img, 0, 0);
      const { data } = x.getImageData(0, 0, img.width, img.height);
      let low = Infinity;
      let high = -Infinity;
      const channel = (v: number) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
      for (let i = 0; i < data.length; i += 4) {
        const l = 0.2126 * channel(data[i]!) + 0.7152 * channel(data[i + 1]!) + 0.0722 * channel(data[i + 2]!);
        low = Math.min(low, l);
        high = Math.max(high, l);
      }
      return (high + 0.05) / (low + 0.05);
    }, png.toString("base64"));
  }
  test.info().annotations.push({ type: "forced-colors", description: JSON.stringify({ states, painted }) });
  for (const target of ["primary", "neutral", "pressed", "link"])
    expect(painted[target], target).toBeGreaterThanOrEqual(4.5);
  expect(states.neutral).toMatchObject({ border: states.system.text, opacity: "1", ring: null });
  expect(Number.parseFloat(states.neutral.width)).toBeGreaterThan(0);
  expect(states.neutral.filter === "none" || states.neutral.filter === "").toBe(true);
  expect(states.pressed.ring).toEqual(["solid", "2px", states.system.highlight]);
  expect(states.unpressed.ring).toBeNull();
  for (const state of [states.disabled, states.unavailable])
    expect(state).toMatchObject({ color: states.system.gray, border: states.system.gray, opacity: "1" });
  expect(states.layers).toBe(0);
});

const WIDTHS = [320, 375, 768, 1024, 1440];

/** Layout problems of the page now: overflow, clipped labels, controls outside the viewport, and small targets. */
const problems = (page: Page, target: number) =>
  page.evaluate((target) => {
    const list: string[] = [];
    const width = document.documentElement.clientWidth;
    if (document.documentElement.scrollWidth > width)
      list.push(`overflow ${document.documentElement.scrollWidth - width}`);
    for (const el of document.querySelectorAll<HTMLElement>(
      ".btn, a, select, summary, input:not([type='radio'], [type='checkbox'])",
    )) {
      if (el.matches(".skip-link") || !el.checkVisibility({ visibilityProperty: true })) continue;
      const r = el.getBoundingClientRect();
      const name = el.id || el.textContent.slice(0, 16);
      if (r.left < -0.5 || r.right > width + 0.5)
        list.push(`${name} outside ${Math.round(r.left)}..${Math.round(r.right)}`);
      if (el.matches(".btn")) {
        // A rounding pixel of line boxes is no clipping.
        if (el.scrollWidth > el.clientWidth + 2 || el.scrollHeight > el.clientHeight + 2)
          list.push(`${name} clipped ${el.scrollWidth - el.clientWidth} ${el.scrollHeight - el.clientHeight}`);
        if (r.width < target - 0.5 || r.height < target - 0.5) list.push(`${name} small ${r.width} x ${r.height}`);
        const layer = el.querySelector<HTMLCanvasElement>(":scope > canvas");
        if (layer && layer.style.visibility !== "hidden") {
          const c = layer.getBoundingClientRect();
          if (Math.max(Math.abs(c.left - r.left), Math.abs(c.top - r.top), Math.abs(c.width - r.width)) > 0.5)
            list.push(`${name} layer off`);
        }
      } else if (r.width < 24 || r.height < 24) {
        // Inline links are exempt (WCAG 2.5.8); this page has none outside buttons.
        list.push(`${name} small ${Math.round(r.width)} x ${Math.round(r.height)}`);
      }
    }
    for (const el of document.querySelectorAll<HTMLElement>(".controls label")) {
      const r = el.getBoundingClientRect();
      if (r.height < target - 0.5 || r.width < target - 0.5) list.push(`label ${el.textContent} small ${r.height}`);
    }
    return list;
  }, target);

test("reflow: no horizontal scrolling, clipped label, or small target from 320 to 1440 px, in both directions and appearances", async ({
  page,
}, info) => {
  const errors = pageErrors(page);
  const out: Record<string, string[]> = {};
  const chromium = info.project.name === "chromium";
  await page.setViewportSize({ width: 1440, height: 900 });
  await openPage(page, { theme: "light" });
  for (const appearance of ["standard", "glass"] as const)
    for (const direction of ["ltr", "rtl"] as const) {
      await page.setViewportSize({ width: 1440, height: 900 });
      await configurePage(page, { appearance, direction });
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: 900 });
        await settled(page);
        await page.waitForTimeout(250);
        out[`${appearance} ${direction} ${width}`] = await problems(page, 24);
        if (chromium && (width === 320 || width === 768 || width === 1440))
          await page.screenshot({
            path: info.outputPath(`responsive-${width}-${appearance}-${direction}.png`),
            fullPage: width !== 1440,
          });
      }
    }
  test.info().annotations.push({ type: "reflow", description: JSON.stringify(out) });
  for (const [label, list] of Object.entries(out)) expect(list, label).toEqual([]);
  expect(errors).toEqual([]);
});

test("text resized to 200%, text spacing (WCAG 1.4.12), and landscape phones lose nothing", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await openPage(page, { appearance: "glass", theme: "light" });
  const out: Record<string, string[]> = {};
  for (const [width, height] of [
    [1280, 800],
    [640, 400],
    [320, 640],
    [812, 375],
  ] as const) {
    await page.setViewportSize({ width, height });
    out[`spacing ${width}`] = await (async () => {
      await page.evaluate(() => {
        const style = Object.assign(document.createElement("style"), {
          id: "spacing",
          textContent:
            "* { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important } p { margin-block-end: 2em !important }",
        });
        document.head.append(style);
      });
      await page.waitForTimeout(250);
      const list = await problems(page, 24);
      await page.evaluate(() => {
        document.getElementById("spacing")!.remove();
      });
      return list;
    })();
    await page.evaluate(() => {
      document.documentElement.style.fontSize = "200%";
    });
    await page.waitForTimeout(250);
    out[`text 200% ${width}`] = await problems(page, 24);
    await page.evaluate(() => {
      document.documentElement.style.fontSize = "";
    });
  }
  test.info().annotations.push({ type: "text-resize", description: JSON.stringify(out) });
  for (const [label, list] of Object.entries(out)) expect(list, label).toEqual([]);
});

test.describe("touch", () => {
  test.use({ hasTouch: true, viewport: { width: 375, height: 740 } });

  test("coarse pointers: 44 px targets, one native click per tap, scrolling over controls", async ({ page }, info) => {
    const errors = pageErrors(page);
    // Firefox does not emulate `pointer: coarse`; the target size of fine pointers (24 px) applies there.
    await openPage(page, { theme: "light" });
    const coarse = await page.evaluate(() => matchMedia("(pointer: coarse)").matches);
    const out: Record<string, unknown> = { coarse };
    for (const appearance of ["standard", "glass"] as const) {
      await configurePage(page, { appearance });
      const list = await problems(page, coarse ? 44 : 24);
      await page.evaluate(() => {
        const log: string[] = [];
        (window as unknown as { log: string[] }).log = log;
        document.getElementById("main")!.addEventListener("click", (e) => {
          log.push((e.target as Element).closest("[id]")!.id);
        });
      });
      await page.locator("#primary").tap();
      await page.locator("#unpressed").tap();
      await page.locator("#scaled").tap();
      await page.locator("#drag").tap();
      out[appearance] = {
        problems: list,
        log: await page.evaluate(() => (window as unknown as { log: string[] }).log.splice(0)),
        touchAction: await page.locator("#primary").evaluate((el) => getComputedStyle(el).touchAction),
      };
    }
    test.info().annotations.push({ type: "touch", description: JSON.stringify(out) });
    for (const appearance of ["standard", "glass"])
      expect(out[appearance], appearance).toEqual({
        problems: [],
        log: ["primary", "unpressed", "scaled", "drag"],
        touchAction: "auto",
      });
    if (info.project.name !== "firefox") expect(coarse).toBe(true);
    expect(errors).toEqual([]);
  });
});

test("text can be selected over and around glass, and drags stay opt-in", async ({ page }) => {
  await openPage(page, { appearance: "glass", theme: "light" });
  const selected = await page.evaluate(() => {
    const selection = getSelection()!;
    selection.selectAllChildren(document.querySelector('[data-sample="states"]')!.closest("section")!);
    const text = selection.toString();
    selection.removeAllRanges();
    return text;
  });
  expect(selected).toContain("Reference control and its states");
  expect(selected).toContain("Unavailable buttons stay focusable");
  const paragraph = (await page.locator("#unavailable-why").boundingBox())!;
  await page.mouse.move(paragraph.x + 2, paragraph.y + paragraph.height / 2);
  await page.mouse.down();
  await page.mouse.move(paragraph.x + 160, paragraph.y + paragraph.height / 2, { steps: 5 });
  await page.mouse.up();
  expect((await page.evaluate(() => getSelection()!.toString())).length).toBeGreaterThan(8);
  const box = (await page.locator("#neutral").boundingBox())!;
  await page.mouse.move(box.x + 20, box.y + 15);
  await page.mouse.down();
  await page.mouse.move(box.x + 90, box.y + 15, { steps: 5 });
  const after = (await page.locator("#neutral").boundingBox())!;
  await page.mouse.up();
  expect(after).toEqual(box);
});

test("direction: mirrored layout and glyphs, physical drags, and mixed text in its own order", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 900 });
  await openPage(page, { appearance: "glass", theme: "light" });
  const read = () =>
    page.evaluate(() => {
      const left = (id: string) => document.getElementById(id)!.getBoundingClientRect().left;
      const svg = document.querySelector<SVGElement>("#icon svg")!;
      const range = document.createRange();
      const texts = (root: Element): number[] => {
        // The first and last character of the label, in reading order.
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        const nodes: Text[] = [];
        while (walker.nextNode())
          if (/\S/.test(walker.currentNode.nodeValue ?? "")) nodes.push(walker.currentNode as Text);
        const first = nodes[0]!;
        const last = nodes.at(-1)!;
        range.setStart(first, first.data.search(/\S/));
        range.setEnd(first, first.data.search(/\S/) + 1);
        const a = range.getBoundingClientRect().left;
        range.setStart(last, last.data.trimEnd().length - 1);
        range.setEnd(last, last.data.trimEnd().length);
        return [Math.round(a), Math.round(range.getBoundingClientRect().left)];
      };
      const [faFirst, faLast] = texts(document.querySelector('[data-sample="fa"] .btn-primary')!);
      const [enFirst, enLast] = texts(document.querySelector('[data-sample="en"] .btn-primary')!);
      return {
        order: left("primary") < left("neutral"),
        glyph: getComputedStyle(svg).scale,
        sign: getComputedStyle(document.documentElement).getPropertyValue("--ab-direction-sign").trim(),
        fa: faFirst! > faLast!,
        en: enFirst! < enLast!,
        skip: document.querySelector(".skip-link")!.getBoundingClientRect().left < 100,
        align: getComputedStyle(document.getElementById("auto-text")!).direction,
      };
    });
  const ltr = await read();
  await configurePage(page, { direction: "rtl" });
  const rtl = await read();
  // dir="auto" follows content that changes.
  await page.evaluate(() => {
    document.getElementById("auto-text")!.textContent = "این بند با dir=auto جهت خود را از متن می‌گیرد.";
  });
  const auto = await read();
  test.info().annotations.push({ type: "direction", description: JSON.stringify({ ltr, rtl, auto }) });
  expect(ltr).toEqual({ order: true, glyph: "1", sign: "1", fa: true, en: true, skip: true, align: "ltr" });
  // The Persian and English samples keep their own direction whatever the page's is.
  expect(rtl).toEqual({ order: false, glyph: "-1 1", sign: "-1", fa: true, en: true, skip: false, align: "ltr" });
  expect(auto.align).toBe("rtl");
});

test("the resizable frame and dynamic content keep every layer aligned", async ({ page }) => {
  const errors = pageErrors(page);
  await page.setViewportSize({ width: 1024, height: 900 });
  await openPage(page, { appearance: "glass", theme: "light" });
  const out: Record<string, string[]> = {};
  const columns = () =>
    page.locator("#adaptive").evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(" ").length);
  const counts: number[] = [];
  for (const width of [900, 620, 380, 200, 900]) {
    await page.locator("#frame-width").fill(String(width));
    await page.waitForTimeout(250);
    out[`frame ${width}`] = await problems(page, 24);
    counts.push(await columns());
  }
  await page.locator("#below").scrollIntoViewIfNeeded();
  for (const [name, action] of [
    ["add", "#add"],
    ["add again", "#add"],
    ["more", "#more"],
    ["remove", "#remove"],
    ["less", "#more"],
  ] as const) {
    await page.locator(action).click();
    await page.waitForTimeout(250);
    out[name] = await problems(page, 24);
  }
  test.info().annotations.push({ type: "responsive-frame", description: JSON.stringify({ out, counts }) });
  for (const [label, list] of Object.entries(out)) expect(list, label).toEqual([]);
  expect(counts).toEqual([3, 1, 1, 1, 3]);
  expect(await page.locator("#more").getAttribute("aria-expanded")).toBe("false");
  expect(errors).toEqual([]);
});

test("standard and lite load no engine; the engine loads with GPU glass only", async ({ page }) => {
  const scripts: string[] = [];
  page.on("request", (request) => {
    if (request.resourceType() === "script") scripts.push(new URL(request.url()).pathname);
  });
  await openPage(page, { theme: "light" });
  const engine = () => scripts.filter((s) => /engine|webgl-backend/.test(s)).length;
  expect(engine()).toBe(0);
  await configurePage(page, { appearance: "lite" });
  await page.waitForTimeout(500);
  expect(engine()).toBe(0);
  await configurePage(page, { appearance: "glass" });
  expect(engine()).toBeGreaterThan(0);
});
