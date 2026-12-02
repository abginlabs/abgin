import { expect, test } from "@playwright/test";

declare global {
  interface Window {
    documentationClipboard: { writes: string[]; denied: boolean };
  }
}

test("Code copies the final source exactly and reports a denied write", async ({ page }) => {
  await page.addInitScript(() => {
    const clipboard = { writes: [] as string[], denied: false };
    window.documentationClipboard = clipboard;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText(text: string): Promise<void> {
          clipboard.writes.push(text);
          return clipboard.denied
            ? Promise.reject(new DOMException("Clipboard denied", "NotAllowedError"))
            : Promise.resolve();
        },
      },
    });
  });
  await page.goto("/code.html");
  const source = page.locator("#canonical-source");
  const canonical = await source.textContent();
  expect(canonical).toContain('\n\nconfigure({\n  appearance: "glass",\n  theme: "auto",\n});\n');
  expect(canonical?.endsWith("\n")).toBe(true);
  await expect(page.locator("#annotated-lines .code-line-removed")).toContainText('appearance: "standard"');
  await expect(page.locator("#annotated-lines .code-line-added")).toContainText('appearance: "glass"');

  const copy = page.getByRole("button", { name: "Copy source" });
  await copy.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("status")).toHaveText("Copied.");
  await expect(copy).toBeFocused();
  expect(await page.evaluate(() => window.documentationClipboard.writes)).toEqual([canonical]);

  await page.evaluate(() => (window.documentationClipboard.denied = true));
  await page.keyboard.press("Space");
  await expect(page.getByRole("status")).toHaveText("Couldn't copy. Select the text and copy it manually.");
  await expect(copy).toBeFocused();
  await expect(source).toBeVisible();
  expect(await page.evaluate(() => window.documentationClipboard.writes)).toEqual([canonical, canonical]);
});

test("narrow Code remains selectable without JavaScript and Kbd keeps its direction", async ({ browser, baseURL }) => {
  const context = await browser.newContext({
    baseURL: baseURL!,
    javaScriptEnabled: false,
    viewport: { width: 320, height: 800 },
  });
  try {
    const page = await context.newPage();
    await page.goto("/code.html");
    await expect(page.getByRole("button", { name: "Copy source" })).toBeHidden();
    const source = page.locator("#canonical-source");
    await expect(source).toBeVisible();
    const scrollport = page.locator("pre[aria-labelledby=source-title]");
    await scrollport.focus();
    await expect(scrollport).toBeFocused();
    expect(await scrollport.evaluate((element) => element.scrollWidth > element.clientWidth)).toBe(true);
    await page.keyboard.press("ArrowRight");
    await expect.poll(() => scrollport.evaluate((element) => element.scrollLeft)).toBeGreaterThan(0);

    const selection = await source.evaluate((element) => {
      const selection = getSelection()!;
      selection.selectAllChildren(element);
      return { displayed: selection.toString(), domText: selection.getRangeAt(0).toString() };
    });
    const canonical = await source.textContent();
    expect(selection.domText).toBe(canonical);
    // Native selection may use platform line endings and omit the terminal newline.
    expect(selection.displayed.replace(/\r\n/g, "\n").replace(/\n$/, "")).toBe(canonical?.replace(/\n$/, ""));
    const mixed = page.locator("#kbd [dir=rtl] .kbd-group");
    await expect(mixed).toHaveAttribute("dir", "ltr");
    await expect(mixed).toHaveCSS("direction", "ltr");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  } finally {
    await context.close();
  }
});
