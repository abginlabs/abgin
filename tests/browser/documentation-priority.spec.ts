import { expect, test } from "@playwright/test";

test("the documented Tooltip opens for pointer and keyboard and preserves trigger focus", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/overlays.html");
  const trigger = page.getByRole("checkbox", { name: "Include draft notes" });
  const tooltip = page.locator("#draft-tip");
  await expect(trigger).toHaveAccessibleDescription("Draft notes are included in the exported review.");
  await expect(tooltip).toBeHidden();
  await trigger.hover();
  await expect(tooltip).toBeVisible();
  const durations = await tooltip.evaluate((element) => getComputedStyle(element).transitionDuration.split(","));
  expect(durations.every((duration) => Number.parseFloat(duration) === 0)).toBe(true);
  await page.mouse.move(1, 1);
  await expect(tooltip).toBeHidden();

  await trigger.press("Shift+Tab");
  await page.keyboard.press("Tab");
  await expect(trigger).toBeFocused();
  await expect(tooltip).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(tooltip).toBeHidden();
  await expect(trigger).toBeFocused();
  await page.keyboard.press("Space");
  await expect(trigger).toBeChecked();
});

test("the enhanced Drawer confines modal focus, dismisses a Tooltip first, and returns focus", async ({ page }) => {
  await page.goto("/overlays.html");
  const open = page.getByRole("button", { name: "Open review notes" });
  const close = page.getByRole("button", { name: "Close review notes" });
  const filters = page.getByRole("button", { name: "Open review filters" });
  const drawer = page.getByRole("dialog", { name: "Review notes" });
  await open.press("Enter");
  await expect(drawer).toBeVisible();
  await expect(close).toBeFocused();
  await page.locator('button[popovertarget="review-filters"]:not([popovertargetaction])').evaluate((element) => {
    element.focus();
  });
  await expect(close).toBeFocused();

  await page.keyboard.press("Shift+Tab");
  const initials = page.getByRole("checkbox", { name: "Include reviewer initials" });
  const tooltip = page.locator("#reviewer-tip");
  await expect(initials).toBeFocused();
  await expect(tooltip).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(tooltip).toBeHidden();
  await expect(drawer).toBeVisible();
  await expect(initials).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(drawer).toBeHidden();
  await expect(open).toBeFocused();

  await filters.click();
  await expect(filters).toHaveAttribute("aria-expanded", "true");
  const nonmodal = page.getByRole("group", { name: "Review filters" });
  await expect(nonmodal).toBeVisible();
  await expect(nonmodal.getByRole("checkbox", { name: "Show resolved notes" })).toBeVisible();
  await open.evaluate((element) => {
    element.focus();
  });
  await expect(open).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(nonmodal).toBeHidden();
  await expect(filters).toHaveAttribute("aria-expanded", "false");
});

test("the native Drawer and Tooltip description remain usable without JavaScript", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL: baseURL!, javaScriptEnabled: false });
  try {
    const page = await context.newPage();
    await page.goto("/overlays.html");
    const trigger = page.getByRole("checkbox", { name: "Include draft notes" });
    await expect(trigger).toHaveAccessibleDescription("Draft notes are included in the exported review.");
    await trigger.focus();
    await expect(page.locator("#draft-tip")).toBeHidden();
    await trigger.press("Space");
    await expect(trigger).toBeChecked();

    await page.getByRole("button", { name: "Open review filters" }).press("Enter");
    const filters = page.getByRole("group", { name: "Review filters" });
    await expect(filters).toBeVisible();
    await filters.getByRole("button", { name: "Close review filters" }).press("Enter");
    await expect(filters).toBeHidden();

    const supportsCommands = await page.evaluate(() => "commandForElement" in HTMLButtonElement.prototype);
    if (supportsCommands) {
      const open = page.getByRole("button", { name: "Open review notes" });
      await open.press("Enter");
      const notes = page.getByRole("dialog", { name: "Review notes" });
      await expect(notes).toBeVisible();
      await notes.getByRole("button", { name: "Close review notes" }).press("Enter");
      await expect(notes).toBeHidden();
      await expect(open).toBeFocused();
    }
  } finally {
    await context.close();
  }
});

test("the narrow modal Drawer sits at the inline start in both LTR and RTL", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/overlays.html");
  const open = page.getByRole("button", { name: "Open review notes" });
  const drawer = page.getByRole("dialog", { name: "Review notes" });
  for (const dir of ["ltr", "rtl"] as const) {
    await page.evaluate((direction) => {
      document.documentElement.dir = direction;
    }, dir);
    await open.click();
    await expect(drawer).toBeVisible();
    const box = await drawer.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.width).toBeLessThan(320);
    expect(dir === "ltr" ? box!.x : box!.x + box!.width).toBeCloseTo(dir === "ltr" ? 0 : 320, 0);
    await drawer.getByRole("button", { name: "Close review notes" }).click();
    await expect(open).toBeFocused();
  }
});

test("emulated touch holds the Tooltip trigger and a separate touch dismisses it", async ({
  browserName,
  page,
  context,
}) => {
  test.skip(browserName !== "chromium", "CDP sends native-emulated touch input on Chromium");
  const session = await context.newCDPSession(page);
  try {
    await page.setViewportSize({ width: 390, height: 760 });
    await session.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 1 });
    await page.goto("/overlays.html");
    const trigger = page.getByRole("checkbox", { name: "Include draft notes" });
    const tooltip = page.locator("#draft-tip");
    const box = (await trigger.boundingBox())!;
    const point = { x: box.x + box.width / 2, y: box.y + box.height / 2, id: 1 };
    await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [point] });
    await expect(tooltip).toBeVisible();
    await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await expect(tooltip).toBeVisible();
    await session.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x: 2, y: 2, id: 2 }],
    });
    await expect(tooltip).toBeHidden();
    await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  } finally {
    await session.detach();
  }
});
