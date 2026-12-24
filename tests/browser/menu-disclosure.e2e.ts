import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { CSS, open } from "./helpers.ts";

const MENU_CSS = [
  "/packages/css/dist/tokens.css",
  "/packages/css/dist/base.css",
  "/packages/css/dist/components/menu.css",
];

function navigation(prefix = ""): string {
  return `
    <nav aria-label="Documentation" id="navigation">
      <ul class="${prefix}menu">
        <li><a class="${prefix}menu-item" href="#installation" id="installation-link">Installation</a></li>
        <li>
          <details id="components-group" open>
            <summary class="${prefix}menu-item" id="components-summary">Components</summary>
            <ul class="${prefix}menu">
              <li><a class="${prefix}menu-item" href="#code" id="code-link" aria-current="page">Code</a></li>
              <li>
                <details id="examples-group">
                  <summary class="${prefix}menu-item" id="examples-summary" lang="fa">نمونه‌های مستندات فارسی برای پیکربندی سفارشی و راهنمای پیشرفته</summary>
                  <ul class="${prefix}menu">
                    <li><a class="${prefix}menu-item" href="#example" id="example-link">VeryLongReferenceConfigurationIdentifier</a></li>
                  </ul>
                </details>
              </li>
            </ul>
          </details>
        </li>
        <li>
          <details id="accessibility-group">
            <summary class="${prefix}menu-item" id="accessibility-summary">Accessibility</summary>
            <ul class="${prefix}menu">
              <li><a class="${prefix}menu-item" href="#focus" id="focus-link">Focus indicators</a></li>
            </ul>
          </details>
        </li>
      </ul>
    </nav>
    <a href="#following" id="following-link">Continue reading</a>
  `;
}

async function openNativePage(page: Page): Promise<void> {
  await page.route("**/menu-disclosure-fixture.html", (route) =>
    route.fulfill({
      contentType: "text/html; charset=utf-8",
      body: `<!doctype html><html lang="en" data-theme="light"><head>
        <title>Documentation navigation</title>
        ${MENU_CSS.map((href) => `<link rel="stylesheet" href="${href}">`).join("")}
      </head><body>${navigation()}</body></html>`,
    }),
  );
  await page.goto("/menu-disclosure-fixture.html");
}

/** The two painted borders meet at the tip of the chevron. Rotate that corner as the browser does. */
function marker(summary: Locator) {
  return summary.evaluate((element) => {
    const style = getComputedStyle(element, "::after");
    const width = (value: string): number => Number.parseFloat(value) || 0;
    const x = Math.sign(width(style.borderRightWidth)) - Math.sign(width(style.borderLeftWidth));
    const y = Math.sign(width(style.borderBottomWidth)) - Math.sign(width(style.borderTopWidth));
    const angle = (width(style.rotate) * Math.PI) / 180;
    return {
      content: style.content,
      x: x * Math.cos(angle) - y * Math.sin(angle),
      y: x * Math.sin(angle) + y * Math.cos(angle),
      borderWidth: Math.max(
        width(style.borderRightWidth),
        width(style.borderLeftWidth),
        width(style.borderTopWidth),
        width(style.borderBottomWidth),
      ),
      color: style.borderBlockStartColor,
      duration: width(style.transitionDuration),
    };
  });
}

test.describe("native Menu disclosure without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("a click toggles its own group and keeps other groups open", async ({ page }) => {
    await openNativePage(page);
    const components = page.locator("#components-group");
    const examples = page.locator("#examples-group");
    const accessibility = page.locator("#accessibility-group");
    await expect(components).toHaveAttribute("open");
    await expect(examples).not.toHaveAttribute("open");
    await expect(accessibility).not.toHaveAttribute("open");
    await expect(page.locator("#example-link")).toBeHidden();
    await expect(page.locator("#focus-link")).toBeHidden();

    await page.locator("#accessibility-summary").click();
    await page.locator("#examples-summary").click();
    await expect(accessibility).toHaveAttribute("open");
    await expect(components).toHaveAttribute("open");
    await expect(examples).toHaveAttribute("open");
    await expect(page.locator("#example-link")).toBeVisible();
    await expect(page.locator("#focus-link")).toBeVisible();
    await page.locator("#components-summary").click();
    await expect(components).not.toHaveAttribute("open");
    await expect(examples).toHaveAttribute("open");
    await expect(page.locator("#example-link")).toBeHidden();
    await expect(page.locator("#focus-link")).toBeVisible();
  });

  test("Tab skips closed links and Enter and Space retain native activation", async ({ page }) => {
    await openNativePage(page);
    const nav = page.getByRole("navigation", { name: "Documentation" });
    await expect(nav.getByRole("menu")).toHaveCount(0);
    await expect(nav.getByRole("menuitem")).toHaveCount(0);
    await expect(nav.locator("[tabindex], [aria-expanded]")).toHaveCount(0);
    await expect(nav.getByRole("link")).toHaveCount(2);

    for (const id of ["installation-link", "components-summary", "code-link", "examples-summary"]) {
      await page.keyboard.press("Tab");
      await expect(page.locator(`#${id}`)).toBeFocused();
    }
    const summary = page.locator("#examples-summary");
    await expect(summary).toHaveCSS("outline-style", "solid");
    await expect(summary).not.toHaveCSS("outline-width", "0px");
    await page.keyboard.press("ArrowDown");
    await expect(summary).toBeFocused();
    await expect(page.locator("#examples-group")).not.toHaveAttribute("open");
    await page.keyboard.press("Enter");
    await expect(page.locator("#examples-group")).toHaveAttribute("open");
    await page.keyboard.press("Tab");
    await expect(page.locator("#example-link")).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    await expect(summary).toBeFocused();
    await page.keyboard.press("Space");
    await expect(page.locator("#examples-group")).not.toHaveAttribute("open");
    await page.keyboard.press("Tab");
    await expect(page.locator("#accessibility-summary")).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.locator("#following-link")).toBeFocused();
    await expect(nav.getByRole("link", { name: "Code" })).toHaveAttribute("aria-current", "page");
  });
});

test.describe("touch disclosure", () => {
  test.use({ hasTouch: true, viewport: { width: 375, height: 740 } });

  test("a tap opens a disclosure and coarse pointers have a 44 px target", async ({ page }, info) => {
    await openNativePage(page);
    const coarse = await page.evaluate(() => matchMedia("(pointer: coarse)").matches);
    test.skip(!coarse && info.project.name === "firefox", "Firefox does not emulate coarse pointers");
    expect(coarse).toBe(true);
    const summary = page.locator("#accessibility-summary");
    await summary.tap();
    await expect(page.locator("#focus-link")).toBeVisible();
    const target = await summary.boundingBox();
    expect(target?.height ?? 0).toBeGreaterThanOrEqual(44);
    expect(target?.width ?? 0).toBeGreaterThanOrEqual(44);
  });
});

test("the disclosure arrow mirrors, points down when open, and keeps the nested current-page mark", async ({
  page,
}) => {
  await open(page, [CSS.all], navigation());
  const summary = page.locator("#accessibility-summary");
  const current = page.locator("#code-link");
  const parent = page.locator("#components-summary");
  await expect(summary).toHaveCSS("display", "flex");
  expect(await current.evaluate((link) => getComputedStyle(link, "::before").borderInlineStartWidth)).toBe("3px");

  for (const direction of ["ltr", "rtl"]) {
    await page.locator("html").evaluate((root, dir) => {
      root.setAttribute("dir", dir);
    }, direction);
    const closed = await marker(summary);
    expect(closed.content).toBe('""');
    expect(closed.borderWidth).toBeGreaterThan(0);
    expect(closed.x * (direction === "ltr" ? 1 : -1)).toBeGreaterThan(0.9);
    expect(Math.abs(closed.y)).toBeLessThan(0.1);
    await summary.click();
    const expanded = await marker(summary);
    expect(expanded.y).toBeGreaterThan(0.9);
    expect(Math.abs(expanded.x)).toBeLessThan(0.1);
    await summary.click();

    const outer = await parent.boundingBox();
    const link = await current.boundingBox();
    if (!outer || !link) throw new Error("The open navigation group and its current link need layout boxes.");
    const indent = direction === "ltr" ? link.x - outer.x : outer.x + outer.width - link.x - link.width;
    expect(indent).toBeGreaterThan(4);
  }
});

test("long labels wrap in a narrow zoomed menu and markers survive forced colors and reduced motion", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await open(
    page,
    [CSS.all],
    `<style>body { zoom: 2; } #navigation { max-inline-size: 170px; }</style>${navigation()}`,
  );
  const summary = page.locator("#examples-summary");
  await page.emulateMedia({ forcedColors: "active", reducedMotion: "reduce" });
  await page.locator("html").evaluate((root) => {
    root.setAttribute("data-style", "glass");
    root.setAttribute("data-theme", "dark");
    root.setAttribute("dir", "rtl");
  });
  await summary.click();
  await expect(page.locator("#example-link")).toBeVisible();
  const sizes = await page.evaluate(() => ({
    document: document.documentElement.scrollWidth,
    viewport: window.innerWidth,
    long: document.getElementById("examples-summary")!.getBoundingClientRect().height,
    short: document.getElementById("accessibility-summary")!.getBoundingClientRect().height,
  }));
  expect(sizes.document).toBeLessThanOrEqual(sizes.viewport);
  expect(sizes.long).toBeGreaterThan(sizes.short);
  const visible = await marker(summary);
  expect(visible.borderWidth).toBeGreaterThan(0);
  expect(visible.color).not.toBe("rgba(0, 0, 0, 0)");
  expect(visible.y).toBeGreaterThan(0.9);
  expect(visible.duration).toBe(0);
});

test("a disclosure keeps custom theme colors and keyboard focus when its glass card becomes opaque", async ({
  page,
  browserName,
}) => {
  await open(
    page,
    [CSS.all],
    `<style>@layer abgin.tokens { [data-theme="brand"] {
      --ab-color-base-100: rgb(249 246 240);
      --ab-color-base-content: rgb(26 34 52);
      --ab-color-primary: rgb(95 30 140);
      --ab-color-focus: rgb(110 69 12);
    } }</style>
    <article class="card" data-theme="brand" data-style="glass" data-surface="overlay">
      <div class="card-body">${navigation()}</div>
    </article>`,
  );
  const card = page.locator(".card");
  const summary = page.locator("#components-summary");
  const current = page.locator("#code-link");
  await expect(card).toHaveCSS("backdrop-filter", /blur\(/);
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");

  if (browserName === "chromium") {
    const client = await page.context().newCDPSession(page);
    await client.send("Emulation.setEmulatedMedia", {
      features: [{ name: "prefers-reduced-transparency", value: "reduce" }],
    });
  }
  if (!(await page.evaluate(() => matchMedia("(prefers-reduced-transparency: reduce)").matches))) {
    await card.evaluate((element) => {
      element.setAttribute("data-transparency", "reduced");
    });
  }

  await expect(card).toHaveCSS("backdrop-filter", "none");
  expect(await card.evaluate((element) => window.probe.rgba(getComputedStyle(element).backgroundColor))).toEqual([
    249, 246, 240, 1,
  ]);
  await expect(summary).toBeFocused();
  await expect(summary).toHaveCSS("outline-color", "rgb(110, 69, 12)");
  expect((await marker(summary)).color).toBe("rgb(26, 34, 52)");
  expect(await current.evaluate((element) => getComputedStyle(element, "::before").borderInlineStartColor)).toBe(
    "rgb(95, 30, 140)",
  );
  await page.keyboard.press("Enter");
  await expect(current).toBeHidden();
  await expect(summary).toBeFocused();
});

test("prefixed disclosures stay scoped to the menu, including after adding and removing a group", async ({ page }) => {
  await open(
    page,
    [CSS.prefixed],
    `${navigation("ab-")}<details><summary class="ab-menu-item" id="outside-summary">Outside the menu</summary></details>`,
  );
  const summary = page.locator("#accessibility-summary");
  expect((await marker(summary)).content).toBe('""');
  expect((await marker(page.locator("#outside-summary"))).borderWidth).toBe(0);

  const group = page.locator("#navigation > ul");
  await group.evaluate((list) => {
    list.insertAdjacentHTML(
      "beforeend",
      `<li id="inserted-group"><details><summary class="ab-menu-item">Added group</summary>
        <ul class="ab-menu"><li><a class="ab-menu-item" href="#details">Added link</a></li></ul>
      </details></li>`,
    );
  });
  const inserted = page.locator("#inserted-group");
  expect((await marker(inserted.locator("summary"))).content).toBe('""');
  await inserted.locator("summary").click();
  await expect(inserted.getByRole("link", { name: "Added link" })).toBeVisible();
  await inserted.evaluate((element) => {
    element.remove();
  });
  await expect(group.getByRole("link", { name: "Added link" })).toHaveCount(0);
  await expect(page.locator("#components-group")).toHaveJSProperty("open", true);
});

test("native disclosures keep application-menu and accordion indicators independent", async ({ page }) => {
  await open(
    page,
    [CSS.all],
    `${navigation()}<ul class="menu" role="menu" aria-label="View">
      <li role="none"><button class="menu-item" role="menuitem" aria-haspopup="menu" id="submenu">Zoom</button></li>
      <li role="none"><button class="menu-item" role="menuitemcheckbox" aria-checked="true" id="checkbox">Grid</button></li>
      <li role="none"><button class="menu-item" role="menuitemradio" aria-checked="true" id="radio">Fit</button></li>
    </ul>
    <div class="accordion"><details class="accordion-item" id="accordion"><summary>Other questions</summary><p>Help</p></details></div>`,
  );
  const submenu = page.locator("#submenu");
  const before = await marker(submenu);
  const choices = () =>
    page.locator("#checkbox, #radio").evaluateAll((elements) =>
      elements.map((element) => {
        const style = getComputedStyle(element, "::before");
        return { mask: style.maskImage, clip: style.clipPath };
      }),
    );
  // The check is the shared check (shared/check.css), a picture in a mask; the dot of a radio is a circle.
  const marks = await choices();
  expect(marks[0]?.mask).toContain("url(");
  expect(marks[0]?.clip).toBe("none");
  expect(marks[1]?.clip).toContain("circle(");
  expect(marks[1]?.mask).toBe("none");
  await page.locator("#accessibility-summary").click();
  await expect(page.locator("#accessibility-group")).toHaveJSProperty("open", true);
  expect(await marker(submenu)).toEqual(before);
  expect(await choices()).toEqual(marks);
  const accordion = page.locator("#accordion");
  await accordion.locator("summary").click();
  await expect(accordion).toHaveJSProperty("open", true);
  await expect(page.locator("#accessibility-group")).toHaveJSProperty("open", true);
});

test("axe finds no WCAG violations in the native navigation region", async ({ page }) => {
  await open(page, [CSS.all], navigation());
  const result = await new AxeBuilder({ page })
    .include("#navigation")
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(result.violations).toEqual([]);
});
