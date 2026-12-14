import { expect, test } from "@playwright/test";

test("the review form exposes, clears, and submits its validation state", async ({ page }) => {
  await page.goto("/data-entry.html");
  const email = page.getByRole("textbox", { name: "Work email" });
  const error = page.getByText("Enter a complete email address", { exact: false });
  await expect(email).toHaveAccessibleDescription("Use a sample address for this demonstration.");
  await expect(error).toBeHidden();
  await email.fill("not-an-email");
  await page.getByRole("button", { name: "Request review" }).click();
  await expect(email).toBeFocused();
  await expect(email).toHaveAttribute("aria-invalid", "true");
  await expect(email).toHaveAccessibleDescription(/Use a sample address.*Enter a complete email/);
  await expect(error).toBeVisible();

  await email.fill("lee@example.com");
  await expect(email).not.toHaveAttribute("aria-invalid", "true");
  await expect(email).toHaveAccessibleDescription("Use a sample address for this demonstration.");
  await expect(error).toBeHidden();
  const area = page.getByRole("combobox", { name: "Review area" });
  await area.selectOption("accessibility");
  await expect(area).toHaveValue("accessibility");
  const next = page.getByRole("radio", { name: "Next week" });
  await page.getByRole("radio", { name: "This week" }).press("ArrowDown");
  await expect(next).toBeChecked();
  await page.getByRole("slider", { name: "Preferred review length in minutes" }).press("ArrowRight");
  await expect(page.locator("#review-length")).toHaveText("45 minutes");
  const reviewers = page.getByRole("spinbutton", { name: "Reviewers" });
  await page.getByRole("button", { name: "More reviewers" }).click();
  await expect(reviewers).toHaveValue("3");
  await reviewers.press("ArrowDown");
  await expect(reviewers).toHaveValue("2");
  await page.getByRole("textbox", { name: "Notes" }).fill("Review visible focus.\nCheck the document outline.");
  const include = page.getByRole("checkbox", { name: "Include the draft" });
  await include.press("Space");
  await expect(include).toBeChecked();
  const updates = page.getByRole("switch", { name: "Send review updates" });
  await updates.press("Space");
  await expect(updates).toBeChecked();
  await page.getByRole("button", { name: "Request review" }).press("Enter");
  await expect(page.locator("#form-status")).toHaveText("Review request recorded for this demonstration.");
  await expect(page).toHaveURL(/\/data-entry\.html$/);
});

test("a narrow RTL table scrolls locally and selectable rows keep native semantics", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 760 });
  await page.goto("/data-entry.html");
  await page.evaluate(() => {
    document.documentElement.dir = "rtl";
    document.documentElement.dataset["theme"] = "dark";
    document.documentElement.dataset["appearance"] = "glass";
  });
  const region = page.getByRole("region", { name: "Scrollable reports table" });
  const table = page.getByRole("table", { name: "Release reports" });
  const row = table.getByRole("row").filter({ hasText: "Accessibility notes" });
  const control = row.getByRole("checkbox", { name: "Select accessibility notes" });
  await expect(table.getByRole("columnheader", { name: "Report" })).toBeVisible();
  await expect(row.getByRole("rowheader", { name: "Accessibility notes" })).toBeVisible();
  await control.press("Space");
  await expect(control).toBeChecked();
  await expect(row).toHaveAttribute("aria-selected", "true");
  await expect(page.locator("#selection-status")).toHaveText("1 report selected");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  await region.press("ArrowLeft");
  await expect.poll(() => region.evaluate((element) => element.scrollLeft)).toBeLessThan(0);
  await control.press("Space");
  await expect(control).not.toBeChecked();
  await expect(row).not.toHaveAttribute("aria-selected", "true");
  await expect(page.locator("#selection-status")).toHaveText("0 reports selected");
});

test("task feedback distinguishes a known total from an indeterminate scan", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.clock.install();
  await page.goto("/feedback.html");
  const check = page.getByRole("button", { name: "Check four files" });
  const scan = page.getByRole("button", { name: "Scan for files" });
  const progress = page.getByRole("progressbar", { name: "File check progress" });
  const task = page.locator("#progress");
  const spinner = page.locator("#spinner .spinner");
  await check.press("Enter");
  await expect(task).toHaveAttribute("aria-busy", "true");
  await expect(progress).toHaveAttribute("value", "0");
  await expect(spinner).toBeVisible();
  expect(
    await spinner.evaluate((element) => getComputedStyle(element).getPropertyValue("--ab-motion-scale").trim()),
  ).toBe("0");
  await page.clock.runFor(450);
  await expect(progress).toHaveAttribute("value", "1");
  await page.clock.runFor(1350);
  await expect(progress).toHaveAttribute("value", "4");
  await expect(spinner).toBeHidden();
  await expect(task).toHaveAttribute("aria-busy", "false");
  await expect(page.locator("#task-result")).toHaveText("Four files checked.");

  await scan.press("Enter");
  await expect(progress).not.toHaveAttribute("value", /.+/);
  await expect(spinner).toBeVisible();
  await page.clock.runFor(1800);
  await expect(page.locator("#task-result")).toHaveText("File scan complete.");
  await expect(spinner).toBeHidden();

  const notice = page.getByRole("button", { name: "Show completion notice" });
  await notice.press("Enter");
  await expect(notice).toBeFocused();
  const dismiss = page.getByRole("button", { name: "Dismiss completion notice" });
  await expect(dismiss).toBeVisible();
  await dismiss.click();
  await expect(dismiss).toBeHidden();
});

test("page teardown clears in-flight work in the task fixture", async ({ page }) => {
  await page.clock.install();
  await page.goto("/feedback.html");
  await page.getByRole("button", { name: "Check four files" }).click();
  const readProgress = () => page.getByRole("progressbar").getAttribute("value");
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pagehide")));
  const stoppedAt = await readProgress();
  await page.clock.runFor(2000);
  expect(await readProgress()).toBe(stoppedAt);
});
