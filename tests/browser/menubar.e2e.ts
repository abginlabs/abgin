// Menu bar (docs/components/menubar.md): one Tab stop, and while a menu is open the pointer and the arrow keys go on to
// the next one, in both directions of reading.

import { expect, test, type Page } from "@playwright/test";
import { CSS, open, pageErrors } from "./helpers.ts";

const SHEETS = [
  CSS.standard,
  ...["menubar", "menu", "dropdown"].map((name) => `/packages/css/dist/components/${name}.css`),
];
const item = (text: string, more = 'role="menuitem"'): string =>
  `<li role="none"><button type="button" class="menu-item" ${more}>${text}</button></li>`;
const menu = (id: string, text: string, items: string): string =>
  `<button type="button" class="btn btn-ghost" role="menuitem" aria-haspopup="menu" popovertarget="${id}">${text}</button>
   <ul class="dropdown-menu menu" popover id="${id}" role="menu" aria-label="${text}">${items}</ul>`;
const BAR = `<div class="menubar" role="menubar" aria-label="Notes">${menu(
  "file",
  "File",
  `${item("New")}<li role="none"><button type="button" class="menu-item" role="menuitem" aria-haspopup="menu" popovertarget="recent">Recent</button>
   <ul class="dropdown-menu menu" popover id="recent" role="menu" aria-label="Recent">${item("Garden")}</ul></li>`,
)}${menu("edit", "Edit", item("Undo"))}${menu("view", "View", item("Side bar", 'role="menuitemcheckbox" aria-checked="true"'))}</div>`;

async function show(page: Page, dir = "ltr"): Promise<void> {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page, SHEETS, BAR);
  await page.evaluate(async (dir) => {
    document.documentElement.dir = dir;
    const { dropdown } = await import("@abgin/ui/dropdown");
    const { menubar } = await import("@abgin/ui/menubar");
    dropdown.mount(document);
    menubar.mount(document.querySelector<HTMLElement>(".menubar")!);
  }, dir);
}
/** The open menus from the outside in, and where the focus is. */
const now = (page: Page): Promise<string> =>
  page.evaluate(
    () =>
      `${[...document.querySelectorAll(":popover-open")].map((el) => el.id).join("+")} ${document.activeElement?.textContent.trim().split("\n")[0] ?? ""}`,
  );

test("the pointer goes from menu to menu, and Escape gives the focus back to the last one", async ({ page }) => {
  const errors = pageErrors(page);
  await show(page);
  const button = (name: string) => page.getByRole("menuitem", { name, exact: true });
  await button("View").hover();
  await expect(page.locator(":popover-open"), "nothing opens before a press").toHaveCount(0);
  await button("File").click();
  await expect(page.locator("#file")).toBeVisible();
  await button("View").hover();
  await expect(page.locator("#view")).toBeVisible();
  await expect(page.locator(":popover-open")).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect.poll(() => now(page)).toBe(" View");
  await expect(page.locator(".menubar")).not.toHaveAttribute("data-menubar-moving");
  expect(errors).toEqual([]);
});

for (const [dir, on, back] of [
  ["ltr", "ArrowRight", "ArrowLeft"],
  ["rtl", "ArrowLeft", "ArrowRight"],
] as const)
  test(`the keys, ${dir}: one Tab stop, along the bar, into a menu and a submenu, and on to the next`, async ({
    page,
  }) => {
    await show(page, dir);
    await expect(page.locator('.menubar > [tabindex="0"]')).toHaveCount(1);
    await page.locator(".menubar > button").first().focus();
    for (const [key, state] of [
      [on, " Edit"],
      [back, " File"],
      ["ArrowDown", "file New"],
      ["ArrowDown", "file Recent"],
      [on, "file+recent Garden"],
      [back, "file Recent"],
      ["ArrowUp", "file New"],
      [on, "edit Undo"],
      [on, "view Side bar"],
      [on, "file New"],
      ["Escape", " File"],
    ] as const) {
      await page.keyboard.press(key);
      await expect.poll(() => now(page), key).toBe(state);
    }
  });

test("an app can keep the check of an item as it is", async ({ page }) => {
  await show(page);
  const check = page.locator('[role="menuitemcheckbox"]');
  const press = async (): Promise<void> => {
    await page.getByRole("menuitem", { name: "View", exact: true }).click();
    await check.click();
  };
  await press();
  await expect(check).toHaveAttribute("aria-checked", "false");
  await check.evaluate((item) => {
    item.addEventListener("abgin:check", (event) => {
      event.preventDefault();
      item.id = `asked-${String((event as CustomEvent<{ checked: boolean }>).detail.checked)}`;
    });
  });
  await press();
  await expect(check).toHaveAttribute("id", "asked-true");
  await expect(check).toHaveAttribute("aria-checked", "false");
});
