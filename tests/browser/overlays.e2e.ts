// Dropdowns, popovers, and tooltips (Phase 11) in real browsers: keyboard, focus, dismissal, nesting, placement with the
// browser's anchors and with the script, direction, and changes of the document while something is open.

import { expect, test, type Page } from "@playwright/test";
import { CSS, pageErrors } from "./helpers.ts";
import {
  active,
  isOpen,
  mountRoot,
  NO_ANCHORS,
  overlayPage,
  rect,
  unmountRoot,
  withoutAnchors,
  type Rect,
} from "./overlay-helpers.ts";

const MENU = `
  <button type="button" id="before">before</button>
  <div class="dropdown">
    <button type="button" class="btn" popovertarget="file" aria-haspopup="menu" id="open">File</button>
    <div class="dropdown-menu" popover id="file" role="menu" aria-label="File">
      <ul class="menu" role="none">
        <li role="none"><button type="button" class="menu-item" role="menuitem" id="new">New</button></li>
        <li role="none"><button type="button" class="menu-item" role="menuitem" id="print" aria-disabled="true">Print</button></li>
        <li role="none"><button type="button" class="menu-item" role="menuitem" id="recent" popovertarget="recents" aria-haspopup="menu">Open recent</button>
          <div class="dropdown-menu" popover id="recents" role="menu" aria-label="Open recent"><ul class="menu" role="none">
            <li role="none"><button type="button" class="menu-item" role="menuitem" id="r1">One.txt</button></li>
            <li role="none"><button type="button" class="menu-item" role="menuitem" id="r2">Two.txt</button></li></ul></div></li>
        <li role="separator"></li>
        <li role="none"><button type="button" class="menu-item" role="menuitemcheckbox" aria-checked="false" id="wrap">Word wrap</button></li>
        <li role="none" ><div role="group" aria-label="Density"><button type="button" class="menu-item" role="menuitemradio" aria-checked="true" id="dense">Dense</button>
          <button type="button" class="menu-item" role="menuitemradio" aria-checked="false" id="loose">Loose</button></div></li>
        <li role="none"><a class="menu-item" role="menuitem" href="#quit" id="quit">Quit</a></li>
      </ul>
    </div>
  </div>
  <button type="button" id="after">after</button>
  <p style="margin-block-start: 420px" id="text">Text</p>`;

const record = (page: Page): Promise<void> =>
  page.evaluate(() => {
    document.addEventListener("click", (e) => {
      const item = (e.target as Element).closest(".menu-item");
      if (item) window.log.push(item.id);
    });
  });
const log = (page: Page): Promise<string[]> => page.evaluate(() => window.log);
const press = async (page: Page, ...keys: string[]): Promise<string> => {
  for (const key of keys) await page.keyboard.press(key);
  return active(page);
};

test.describe("dropdown", () => {
  test("a menu button: Enter, Space, and arrow keys open the menu with focus in it; Escape and Tab leave it", async ({
    page,
  }) => {
    const errors = pageErrors(page);
    await overlayPage(page, [CSS.all], MENU);
    await mountRoot(page, "dropdown");
    await page.locator("#open").focus();
    for (const [key, focus] of [
      ["Enter", "new"],
      ["Space", "new"],
      ["ArrowDown", "new"],
      ["ArrowUp", "quit"],
    ] as const) {
      await page.keyboard.press(key);
      await expect.poll(() => active(page), key).toBe(focus);
      await expect(page.locator("#open")).toHaveAttribute("aria-expanded", "true");
      await page.keyboard.press("Escape");
      expect(await isOpen(page, "file")).toBe(false);
      await expect.poll(() => active(page)).toBe("open");
      await expect(page.locator("#open")).toHaveAttribute("aria-expanded", "false");
    }
    // Tab leaves the menu, and goes on from the button.
    await press(page, "Enter");
    await expect.poll(() => active(page)).toBe("new");
    await press(page, "Tab");
    expect(await isOpen(page, "file")).toBe(false);
    expect(await active(page)).toBe("after");
    await expect(page.getByRole("button", { name: "File" })).toHaveAttribute("aria-haspopup", "menu");
    // Opened with the pointer, the keys of its button go into it.
    await page.locator("#open").click();
    await expect.poll(() => active(page)).toBe("new");
    await page.locator("#open").focus();
    expect(await isOpen(page, "file")).toBe(true);
    expect(await press(page, "ArrowUp")).toBe("quit");
    expect(errors).toEqual([]);
  });

  test("keys in the menu: arrows wrap, Home, End, typeahead, and disabled items that can be found but not used", async ({
    page,
  }) => {
    await overlayPage(page, [CSS.all], MENU);
    await mountRoot(page, "dropdown");
    await record(page);
    await page.locator("#open").click();
    await expect.poll(() => active(page)).toBe("new");
    expect(await press(page, "ArrowDown")).toBe("print");
    await press(page, "Enter");
    await page.locator("#print").click({ force: true });
    expect(await log(page)).toEqual([]);
    expect(await isOpen(page, "file")).toBe(true);
    expect(await press(page, "ArrowDown")).toBe("recent");
    expect(await press(page, "ArrowDown")).toBe("wrap");
    expect(await press(page, "End")).toBe("quit");
    expect(await press(page, "ArrowDown")).toBe("new");
    expect(await press(page, "ArrowUp")).toBe("quit");
    expect(await press(page, "Home")).toBe("new");
    expect(await press(page, "w")).toBe("wrap");
    await page.waitForTimeout(600);
    expect(await press(page, "o", "p")).toBe("recent");
    // One Tab stop: whatever was moved to.
    expect(
      await page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>("#file .menu-item")]
          .filter((e) => e.tabIndex === 0 && !e.closest("#recents"))
          .map((e) => e.id),
      ),
    ).toEqual(["recent"]);
  });

  test("items: an action closes the menu and runs once; choices keep their state", async ({ page }) => {
    await overlayPage(page, [CSS.all], MENU);
    await mountRoot(page, "dropdown");
    await record(page);
    const use = async (id: string): Promise<void> => {
      await page.locator("#open").click();
      await page.locator(`#${id}`).click();
      expect(await isOpen(page, "file")).toBe(false);
    };
    await use("new");
    await expect.poll(() => active(page)).toBe("open");
    await use("wrap");
    await expect(page.locator("#wrap")).toHaveAttribute("aria-checked", "true");
    await use("wrap");
    await expect(page.locator("#wrap")).toHaveAttribute("aria-checked", "false");
    await use("loose");
    await expect(page.locator("#loose")).toHaveAttribute("aria-checked", "true");
    await expect(page.locator("#dense")).toHaveAttribute("aria-checked", "false");
    await page.locator("#open").click();
    await expect.poll(() => active(page)).toBe("new");
    await press(page, "End", "Enter");
    expect(new URL(page.url()).hash).toBe("#quit");
    expect(await log(page)).toEqual(["new", "wrap", "wrap", "loose", "quit"]);
  });

  for (const dir of ["ltr", "rtl"] as const)
    test(`a submenu opens towards the end of the line and closes towards the start (${dir})`, async ({ page }) => {
      await overlayPage(page, [CSS.all], `<div dir="${dir}" style="margin-inline: 200px">${MENU}</div>`);
      await mountRoot(page, "dropdown");
      await record(page);
      const [forward, back] = dir === "ltr" ? ["ArrowRight", "ArrowLeft"] : ["ArrowLeft", "ArrowRight"];
      await page.locator("#open").click();
      await expect(page.locator("#new")).toBeFocused();
      await press(page, "End", "Home", "ArrowDown", "ArrowDown");
      expect(await active(page)).toBe("recent");
      await page.keyboard.press(back);
      expect(await isOpen(page, "file")).toBe(true);
      await page.keyboard.press(forward);
      await expect.poll(() => active(page)).toBe("r1");
      await expect(page.locator("#recent")).toHaveAttribute("aria-expanded", "true");
      const item = await rect(page, "#recent");
      const sub = await rect(page, "#recents");
      if (dir === "ltr") expect(sub.left).toBeGreaterThanOrEqual(item.right - 4);
      else expect(sub.right).toBeLessThanOrEqual(item.left + 4);
      expect(Math.abs(sub.top - item.top)).toBeLessThan(16);
      expect(await press(page, "ArrowDown", "ArrowDown")).toBe("r1");
      await page.keyboard.press(back);
      await expect.poll(() => active(page)).toBe("recent");
      expect(await isOpen(page, "recents")).toBe(false);
      expect(await isOpen(page, "file")).toBe(true);
      // Escape closes one menu, an item all of them.
      await page.keyboard.press(forward);
      await expect.poll(() => active(page)).toBe("r1");
      await page.keyboard.press("Escape");
      expect([await isOpen(page, "recents"), await isOpen(page, "file")]).toEqual([false, true]);
      await page.keyboard.press(forward);
      await expect.poll(() => active(page)).toBe("r1");
      await press(page, "ArrowDown", "Enter");
      expect([await isOpen(page, "recents"), await isOpen(page, "file")]).toEqual([false, false]);
      expect(await log(page)).toEqual(["r2"]);
      await expect.poll(() => active(page)).toBe("open");
    });

  test("a press outside closes all menus; a disabled button opens none", async ({ page }) => {
    await overlayPage(page, [CSS.all], MENU);
    await mountRoot(page, "dropdown");
    await page.locator("#open").click();
    await page.locator("#recent").click();
    await expect.poll(() => isOpen(page, "recents")).toBe(true);
    await page.locator("#text").click();
    expect([await isOpen(page, "recents"), await isOpen(page, "file")]).toEqual([false, false]);
    await page.evaluate(() => {
      (document.getElementById("open") as HTMLButtonElement).disabled = true;
    });
    await page.locator("#open").click({ force: true });
    expect(await isOpen(page, "file")).toBe(false);
  });

  test("ordinary content is no menu: focus stays on the button, Tab goes through it, and clicks do not close it", async ({
    page,
  }) => {
    await overlayPage(
      page,
      [CSS.all],
      `<div class="dropdown"><button type="button" class="btn" popovertarget="p" id="open">Filter</button><div class="dropdown-menu" popover id="p"><label><input class="checkbox" type="checkbox" id="c1"> One</label><button type="button" class="btn" id="apply">Apply</button></div></div><button type="button" id="after">x</button>`,
    );
    await mountRoot(page, "dropdown");
    await page.locator("#open").focus();
    await press(page, "Enter");
    expect(await isOpen(page, "p")).toBe(true);
    expect(await active(page)).toBe("open");
    expect(await press(page, "Tab")).toBe("c1");
    expect(await press(page, "Space", "Tab")).toBe("apply");
    expect(await isOpen(page, "p")).toBe(true);
    await page.keyboard.press("Escape");
    expect(await active(page)).toBe("open");
    // ArrowDown belongs to menus.
    await press(page, "ArrowDown");
    expect(await isOpen(page, "p")).toBe(false);
  });

  test("the list may be the panel itself, as in the component standard", async ({ page }) => {
    await overlayPage(
      page,
      [CSS.all],
      `<div class="dropdown"><button class="btn" popovertarget="file-menu" aria-haspopup="menu" id="open">File</button>
        <ul class="dropdown-menu menu" id="file-menu" popover role="menu"><li role="none"><button class="menu-item" role="menuitem" id="n">New</button></li><li role="none"><button class="menu-item" role="menuitem" id="o">Open</button></li></ul></div>`,
    );
    await mountRoot(page, "dropdown");
    await page.locator("#open").click();
    await expect.poll(() => active(page)).toBe("n");
    const button = await rect(page, "#open");
    const panel = await rect(page, "#file-menu");
    expect(Math.round(panel.top - button.bottom)).toBe(6);
    expect(Math.round(panel.left - button.left)).toBe(0);
    expect(panel.right - panel.left).toBeGreaterThanOrEqual(160);
    expect(await press(page, "ArrowDown", "Enter")).toBe("open");
    expect(await isOpen(page, "file-menu")).toBe(false);
  });

  test("without the script the menu opens, closes, and can be used with Tab", async ({ page }) => {
    await overlayPage(page, [CSS.standard], MENU);
    await page.locator("#open").focus();
    await press(page, "Enter", "Tab");
    expect(await isOpen(page, "file")).toBe(true);
    expect(await active(page)).toBe("new");
    await press(page, "Escape");
    expect(await isOpen(page, "file")).toBe(false);
  });
});

const PANEL = (placement = "", attributes = ""): string =>
  `<button type="button" class="btn" popovertarget="p" id="open" style="position: absolute; left: 400px; top: 300px; width: 120px; height: 40px">Open</button>
   <div class="popover" popover id="p" ${placement ? `data-placement="${placement}"` : ""} ${attributes} style="inline-size: 200px; block-size: 90px"><button type="button" id="in">in</button></div>
   <p id="text" style="position: absolute; top: 640px">Text</p>`;

test.describe("popover", () => {
  test("button, Escape, press outside, focus return, and the expanded state", async ({ page }) => {
    const errors = pageErrors(page);
    await overlayPage(page, [CSS.all], PANEL());
    await mountRoot(page, "popover");
    await page.locator("#open").focus();
    await press(page, "Enter");
    await expect(page.locator("#open")).toHaveAttribute("aria-expanded", "true");
    expect(await press(page, "Tab")).toBe("in");
    await press(page, "Escape");
    expect(await isOpen(page, "p")).toBe(false);
    expect(await active(page)).toBe("open");
    await expect(page.locator("#open")).toHaveAttribute("aria-expanded", "false");
    await page.locator("#open").click();
    await page.locator("#text").click();
    expect(await isOpen(page, "p")).toBe(false);
    expect(errors).toEqual([]);
  });

  test("nested popovers: Escape closes one, a press in the outer one the inner one, a press outside both", async ({
    page,
  }) => {
    await overlayPage(
      page,
      [CSS.all],
      `<button type="button" id="open" popovertarget="a">a</button><div class="popover" popover id="a"><button type="button" id="ib" popovertarget="b">b</button><p id="pa">A</p>
        <div class="popover" popover id="b" data-placement="inline-end"><p>B</p></div></div><p id="text" style="position: absolute; top: 500px">Text</p>`,
    );
    await mountRoot(page, "popover");
    const both = async (): Promise<boolean[]> => [await isOpen(page, "a"), await isOpen(page, "b")];
    await page.locator("#open").click();
    await page.locator("#ib").click();
    expect(await both()).toEqual([true, true]);
    await expect(page.locator("#ib")).toHaveAttribute("aria-expanded", "true");
    await page.keyboard.press("Escape");
    expect(await both()).toEqual([true, false]);
    await page.locator("#ib").click();
    await page.locator("#pa").click();
    expect(await both()).toEqual([true, false]);
    await page.locator("#ib").click();
    await page.locator("#text").click();
    expect(await both()).toEqual([false, false]);
  });

  for (const way of ["anchors", "script"] as const)
    test(`content of any size stays in the viewport and can be reached, at 320 px and in both directions (${way})`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 320, height: 400 });
      const words = "پایان متن و end of text ".repeat(60);
      for (const dir of ["ltr", "rtl"])
        for (const side of ["block-end", "block-start", "inline-end", "inline-start"]) {
          await overlayPage(
            page,
            [CSS.all],
            `${way === "script" ? NO_ANCHORS : ""}<div dir="${dir}" style="padding-block: 150px"><button type="button" class="btn" popovertarget="p" id="open">Open</button>
            <div class="popover" popover id="p" data-placement="${side}"><p>${words}</p><button type="button" id="last">Last</button></div></div>`,
          );
          if (way === "script") await withoutAnchors(page);
          await mountRoot(page, "popover");
          const opener = page.locator("#open");
          await opener.click();
          // Wait for the native toggle and the mounted placement before measuring or scrolling the panel.
          await expect(opener).toHaveAttribute("aria-expanded", "true");
          const r = await rect(page, "#p");
          const label = `${dir} ${side} ${JSON.stringify(r)}`;
          expect(r.left, label).toBeGreaterThanOrEqual(0);
          expect(r.right, label).toBeLessThanOrEqual(320);
          expect(r.top, label).toBeGreaterThanOrEqual(0);
          expect(r.bottom, label).toBeLessThanOrEqual(400);
          const last = page.locator("#last");
          await last.focus();
          await expect(last).toBeFocused();
          // Compare against the live scrollport after focus, including repositioning by the fallback.
          await expect
            .poll(async () => (await rect(page, "#last")).bottom - (await rect(page, "#p")).bottom, { message: label })
            .toBeLessThanOrEqual(1);
        }
    });
});

test.describe("placement", () => {
  const SIDES = ["block-start", "block-end", "inline-start", "inline-end"] as const;
  const ALIGNS = ["start", "center", "end"] as const;

  /** Where the panel is: its side of the button, the gap, and which edges line up, in logical terms. */
  const describePlace = (a: Rect, p: Rect, rtl: boolean): { side: string; gap: number; align: string } => {
    const gaps = { top: a.top - p.bottom, bottom: p.top - a.bottom, left: a.left - p.right, right: p.left - a.right };
    const [physical, gap] = Object.entries(gaps).reduce((best, entry) => (entry[1] > best[1] ? entry : best));
    const block = physical === "top" || physical === "bottom";
    const side = block
      ? physical === "top"
        ? "block-start"
        : "block-end"
      : (physical === "left") !== rtl
        ? "inline-start"
        : "inline-end";
    const [s, e] = block ? [p.left - a.left, p.right - a.right] : [p.top - a.top, p.bottom - a.bottom];
    const at = Math.abs(s + e) < 1.5 ? "center" : Math.abs(s) < 1.5 ? "first" : Math.abs(e) < 1.5 ? "last" : "none";
    const align = at === "center" || at === "none" ? at : (at === "first") !== (block && rtl) ? "start" : "end";
    return { side, gap: Math.round(gap), align };
  };

  for (const way of ["anchors", "script"] as const)
    for (const dir of ["ltr", "rtl"] as const)
      test(`every side and alignment (${way}, ${dir})`, async ({ page }) => {
        await page.setViewportSize({ width: 1000, height: 720 });
        await overlayPage(page, [CSS.all], `${way === "script" ? NO_ANCHORS : ""}<div dir="${dir}">${PANEL()}</div>`);
        if (way === "script") await withoutAnchors(page);
        await mountRoot(page, "popover");
        const opener = page.locator("#open");
        const placement = async (): Promise<{ side: string; gap: number; align: string }> =>
          describePlace(await rect(page, "#open"), await rect(page, "#p"), dir === "rtl");
        for (const side of SIDES)
          for (const align of ALIGNS) {
            await page.evaluate((value) => {
              document.getElementById("p")!.setAttribute("data-placement", value);
            }, `${side} ${align}`);
            await opener.click();
            await expect(opener).toHaveAttribute("aria-expanded", "true");
            await expect.poll(placement, { message: `${side} ${align}` }).toEqual({ side, gap: 6, align });
            await page.keyboard.press("Escape");
            await expect(opener).toHaveAttribute("aria-expanded", "false");
          }
        // The default of a popover: below, centered.
        await page.evaluate(() => {
          document.getElementById("p")!.removeAttribute("data-placement");
        });
        await opener.click();
        await expect(opener).toHaveAttribute("aria-expanded", "true");
        await expect.poll(placement).toEqual({
          side: "block-end",
          gap: 6,
          align: "center",
        });
        // A direction change while it is open.
        if (way === "anchors" || dir === "ltr") {
          await page.keyboard.press("Escape");
          await expect(opener).toHaveAttribute("aria-expanded", "false");
          await page.evaluate(() => {
            document.getElementById("p")!.setAttribute("data-placement", "inline-end start");
          });
          await opener.click();
          await expect(opener).toHaveAttribute("aria-expanded", "true");
          await page.evaluate(
            (next) => {
              document.querySelector("[dir]")!.setAttribute("dir", next);
            },
            dir === "ltr" ? "rtl" : "ltr",
          );
          await expect
            .poll(async () => describePlace(await rect(page, "#open"), await rect(page, "#p"), dir !== "rtl").side)
            .toBe("inline-end");
        }
      });

  for (const way of ["anchors", "script"] as const)
    test(`it flips at the edges and follows scrolling, resizing, and size changes (${way})`, async ({ page }) => {
      await page.setViewportSize({ width: 1000, height: 720 });
      await overlayPage(
        page,
        [CSS.all],
        `${way === "script" ? NO_ANCHORS : ""}${PANEL("block-end start")}<div style="block-size: 2000px"></div>`,
      );
      if (way === "script") await withoutAnchors(page);
      await mountRoot(page, "popover");
      const move = (left: number, top: number): Promise<void> =>
        page.evaluate(
          ([left, top]) => {
            const s = document.getElementById("open")!.style;
            s.left = `${String(left)}px`;
            s.top = `${String(top)}px`;
          },
          [left, top] as const,
        );
      const now = async (): Promise<{ side: string; gap: number; align: string }> =>
        describePlace(await rect(page, "#open"), await rect(page, "#p"), false);
      const opener = page.locator("#open");
      const expectAt = async (left: number, top: number, side: string, align: string): Promise<void> => {
        await move(left, top);
        await opener.click();
        await expect(opener).toHaveAttribute("aria-expanded", "true");
        await expect.poll(now).toMatchObject({ side, align });
        await page.keyboard.press("Escape");
        await expect(opener).toHaveAttribute("aria-expanded", "false");
      };
      await expectAt(400, 660, "block-start", "start");
      await expectAt(860, 300, "block-end", "end");
      await expectAt(860, 660, "block-start", "end");

      await move(400, 300);
      await opener.click();
      await expect(opener).toHaveAttribute("aria-expanded", "true");
      await page.mouse.move(100, 100);
      await page.evaluate(() => {
        scrollTo(0, 120);
      });
      await expect.poll(async () => (await now()).gap).toBe(6);
      expect((await rect(page, "#open")).top).toBe(180);
      await page.evaluate(() => {
        document.getElementById("open")!.style.height = "80px";
      });
      await expect.poll(async () => now()).toEqual({ side: "block-end", gap: 6, align: "start" });
      await page.setViewportSize({ width: 560, height: 720 });
      await expect.poll(async () => (await rect(page, "#p")).right).toBeLessThanOrEqual(560);
      expect((await now()).gap).toBe(6);
    });

  test("the prefix holds for the script, too", async ({ page }) => {
    await overlayPage(
      page,
      [CSS.prefixed],
      `${NO_ANCHORS}${PANEL("block-start end").replace('class="popover"', 'class="ab-popover"').replace("data-placement", "data-ab-placement")}`,
    );
    await withoutAnchors(page);
    await mountRoot(page, "popover");
    await page.locator("#open").click();
    // The script places the panel in the frame after the click, so wait for it.
    await expect
      .poll(async () => describePlace(await rect(page, "#open"), await rect(page, "#p"), false))
      .toEqual({ side: "block-start", gap: 6, align: "end" });
  });

  test("the script leaves no styles on a panel that closed", async ({ page }) => {
    await overlayPage(page, [CSS.all], `${NO_ANCHORS}${PANEL()}`);
    await withoutAnchors(page);
    const style = (): Promise<string> => page.evaluate(() => document.getElementById("p")!.style.cssText);
    const before = await style();
    await mountRoot(page, "popover");
    await page.locator("#open").click();
    await expect.poll(style).toContain("position: fixed");
    await page.keyboard.press("Escape");
    await expect.poll(style).toBe(before);
  });
});

test.describe("it grows out of its button", () => {
  /**
   * The point the panel grows from, and its size, in px. It is measured from where the panel is drawn at half its size,
   * because Firefox reports a wrong computed `transform-origin` (0 0) while a fallback position is in use, though it draws
   * the right one.
   */
  const growth = (page: Page): Promise<{ x: number; y: number; width: number; height: number }> =>
    page.evaluate(() => {
      const p = document.getElementById("p")!;
      const { transition, scale } = p.style;
      p.style.transition = "none";
      p.style.scale = "1";
      const whole = p.getBoundingClientRect();
      p.style.scale = "0.5";
      const half = p.getBoundingClientRect();
      p.style.scale = scale;
      // Settle the old scale before the transition comes back, so that it does not animate back.
      p.getBoundingClientRect();
      p.style.transition = transition;
      return {
        x: Math.round(2 * (half.left - whole.left)),
        y: Math.round(2 * (half.top - whole.top)),
        width: p.offsetWidth,
        height: p.offsetHeight,
      };
    });

  for (const dir of ["ltr", "rtl"] as const)
    test(`without the script, from the side it is placed on and the edge it is aligned with (${dir})`, async ({
      page,
    }) => {
      await overlayPage(page, [CSS.all], `<div dir="${dir}">${PANEL()}</div>`);
      const rtl = dir === "rtl";
      // [placement, x and y as fractions of the panel, in left-to-right terms]
      const cases: [string, number, number][] = [
        ["", 0.5, 0],
        ["block-end start", 0, 0],
        ["block-end end", 1, 0],
        ["block-start end", 1, 1],
        ["block-start center", 0.5, 1],
        ["inline-end center", 0, 0.5],
        ["inline-start start", 1, 0],
      ];
      for (const [placement, fx, fy] of cases) {
        await page.evaluate((value) => {
          const p = document.getElementById("p")!;
          if (value) p.setAttribute("data-placement", value);
          else p.removeAttribute("data-placement");
        }, placement);
        await page.locator("#open").click();
        expect(await isOpen(page, "p")).toBe(true);
        const g = await growth(page);
        expect({ x: g.x, y: g.y }, placement || "default").toEqual({
          x: Math.round((rtl ? 1 - fx : fx) * g.width),
          y: Math.round(fy * g.height),
        });
        await page.keyboard.press("Escape");
      }
    });

  for (const way of ["anchors", "script"] as const)
    test(`with the script, from the middle of its button, also when it was flipped (${way})`, async ({ page }) => {
      await page.setViewportSize({ width: 1000, height: 720 });
      await overlayPage(page, [CSS.all], `${way === "script" ? NO_ANCHORS : ""}${PANEL("block-end start")}`);
      if (way === "script") await withoutAnchors(page);
      await mountRoot(page, "popover");
      const style = (): Promise<string> => page.evaluate(() => document.getElementById("p")!.style.cssText);
      const before = await style();
      for (const top of [300, 660]) {
        await page.evaluate((top) => {
          document.getElementById("open")!.style.top = `${String(top)}px`;
        }, top);
        await page.locator("#open").click();
        await expect(page.locator("#open")).toHaveAttribute("aria-expanded", "true");
        const a = await rect(page, "#open");
        const p = await rect(page, "#p");
        // Below it grows from its top edge, flipped above from its bottom edge; across, from the middle of the button.
        expect(p.top > a.top, `button at ${String(top)}`).toBe(top === 300);
        const g = await growth(page);
        expect(g, `button at ${String(top)}`).toEqual({
          x: Math.round((a.left + a.right) / 2 - p.left),
          y: top === 300 ? 0 : g.height,
          width: g.width,
          height: g.height,
        });
        await page.keyboard.press("Escape");
        await expect(page.locator("#open")).toHaveAttribute("aria-expanded", "false");
        await expect.poll(style).toBe(before);
      }
    });

  test("styles of the author's own stay: an own origin wins, and nothing else is taken away", async ({ page }) => {
    await overlayPage(page, [CSS.all], PANEL());
    await mountRoot(page, "popover");
    const style = (): Promise<string> => page.evaluate(() => document.getElementById("p")!.style.cssText);
    await page.evaluate(() => {
      document.getElementById("p")!.style.maxBlockSize = "80px";
    });
    const before = await style();
    await page.locator("#open").click();
    await expect(page.locator("#open")).toHaveAttribute("aria-expanded", "true");
    expect(await style()).toContain("transform-origin");
    expect(await style()).toContain("max-block-size: 80px");
    await page.keyboard.press("Escape");
    await expect.poll(style).toBe(before);

    await page.evaluate(() => {
      document.getElementById("p")!.style.transformOrigin = "10px 20px";
    });
    const own = await style();
    await page.locator("#open").click();
    await expect(page.locator("#open")).toHaveAttribute("aria-expanded", "true");
    expect(await style()).toBe(own);
    await page.keyboard.press("Escape");
    await expect.poll(style).toBe(own);
  });

  test("from half its size on the smooth spring, back the same way faster, and not at all with reduced motion", async ({
    page,
  }) => {
    await overlayPage(page, [CSS.all], PANEL("block-end start"), { motion: true });
    await mountRoot(page, "popover");
    /** The panel at the start of its scale transition, and the timing of that transition. */
    const atStart = (): Promise<{ width: number; top: number; duration: number; easing: string } | null> =>
      page.evaluate(() => {
        const p = document.getElementById("p")!;
        const scale = p
          .getAnimations()
          .find((a): a is CSSTransition => a instanceof CSSTransition && a.transitionProperty === "scale");
        if (!scale) return null;
        scale.pause();
        scale.currentTime = 0;
        const r = p.getBoundingClientRect();
        const timing = scale.effect!.getComputedTiming();
        const out = {
          width: Math.round(r.width),
          top: Math.round(r.top),
          duration: Number(timing.duration),
          easing: timing.easing ?? "",
        };
        scale.finish();
        return out;
      });
    await page.locator("#open").click();
    const opening = await atStart();
    const open = await rect(page, "#p");
    expect(opening).not.toBeNull();
    expect(opening!.width).toBe(Math.round((open.right - open.left) / 2));
    // It grows from its edge at the button, which stays where it is.
    expect(opening!.top).toBe(Math.round(open.top));
    expect(opening!.duration).toBeGreaterThan(600);
    expect(opening!.easing).toContain("linear(");

    await page.keyboard.press("Escape");
    const closing = await page.evaluate(() => {
      const scale = document
        .getElementById("p")!
        .getAnimations()
        .find((a): a is CSSTransition => a instanceof CSSTransition && a.transitionProperty === "scale");
      return scale ? Number(scale.effect!.getComputedTiming().duration) : null;
    });
    // A closing popover can stay on top only where the browser knows `overlay`. Elsewhere (Firefox) it goes at once.
    if (await page.evaluate(() => window.CSS.supports("overlay", "auto"))) {
      expect(closing).not.toBeNull();
      expect(closing!).toBeLessThan(200);
    } else expect(closing).toBeNull();
    await expect.poll(() => isOpen(page, "p")).toBe(false);

    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.locator("#open").click();
    expect(await atStart()).toBeNull();
    expect(await page.evaluate(() => getComputedStyle(document.getElementById("p")!).scale)).toMatch(/^(none|1)$/);
  });
});

test.describe("changes of the document while something is open", () => {
  for (const way of ["anchors", "script"] as const)
    test(`the button is replaced: the panel stays, belongs to the new one, and returns focus there (${way})`, async ({
      page,
    }) => {
      await overlayPage(
        page,
        [CSS.all],
        `${way === "script" ? NO_ANCHORS : ""}<div id="host">${PANEL("block-end start")}</div>`,
      );
      if (way === "script") await withoutAnchors(page);
      await mountRoot(page, "popover");
      const opener = page.locator("#open");
      const inside = page.locator("#in");
      await opener.focus();
      await opener.click();
      await expect(opener).toHaveAttribute("aria-expanded", "true");
      await inside.focus();
      await expect(inside).toBeFocused();
      await page.evaluate(() => {
        const old = document.getElementById("open")!;
        const copy = old.cloneNode(true) as HTMLElement;
        copy.removeAttribute("aria-expanded");
        copy.style.left = "100px";
        old.replaceWith(copy);
      });
      await expect.poll(async () => Math.round((await rect(page, "#p")).left)).toBe(100);
      expect(await isOpen(page, "p")).toBe(true);
      await expect(opener).toHaveAttribute("aria-expanded", "true");
      await page.keyboard.press("Escape");
      expect(await isOpen(page, "p")).toBe(false);
      await expect.poll(() => active(page)).toBe("open");
      await expect(opener).toHaveAttribute("aria-expanded", "false");
      await expect
        .poll(() => page.evaluate(() => document.getElementById("p")!.style.getPropertyValue("position-anchor")))
        .toBe("");
      // It opens from the new one again.
      await opener.click();
      await expect(opener).toHaveAttribute("aria-expanded", "true");
      await expect.poll(async () => Math.round((await rect(page, "#p")).left)).toBe(100);
    });

  test("the button is removed: the panel closes, and focus does not stay on nothing", async ({ page }) => {
    await overlayPage(
      page,
      [CSS.all],
      `<main id="main" tabindex="-1"><div id="part">${PANEL()}</div><button type="button" id="other">o</button></main>`,
    );
    await mountRoot(page, "popover");
    const opener = page.locator("#open");
    const inside = page.locator("#in");
    await opener.click();
    await expect(opener).toHaveAttribute("aria-expanded", "true");
    await inside.focus();
    await expect(inside).toBeFocused();
    await page.evaluate(() => {
      document.getElementById("open")!.remove();
    });
    await expect.poll(() => isOpen(page, "p")).toBe(false);
    await expect.poll(() => active(page)).toBe("main");
  });

  test("the panel is removed: focus returns to the button, and nothing is observed any more", async ({ page }) => {
    await overlayPage(page, [CSS.all], PANEL());
    await mountRoot(page, "popover");
    const idle = await page.evaluate(() => window.live());
    expect(idle.observers).toBe(0);
    await page.locator("#open").click();
    await expect.poll(() => page.evaluate(() => window.live().observers)).toBeGreaterThan(0);
    await page.locator("#in").focus();
    await page.evaluate(() => {
      document.getElementById("p")!.remove();
    });
    await expect.poll(() => active(page)).toBe("open");
    expect(await page.evaluate(() => window.live())).toEqual(idle);
    await expect(page.locator("#open")).toHaveAttribute("aria-expanded", "false");
  });

  test("a focus the user moved elsewhere is not taken back", async ({ page }) => {
    await overlayPage(page, [CSS.all], `${PANEL()}<button type="button" id="other">o</button>`);
    await mountRoot(page, "popover");
    await page.locator("#open").click();
    await page.locator("#other").focus();
    await page.evaluate(() => {
      document.getElementById("p")!.remove();
    });
    await page.waitForTimeout(50);
    expect(await active(page)).toBe("other");
  });

  test("panels that are inserted later work, and a page that is replaced leaves nothing behind", async ({ page }) => {
    const errors = pageErrors(page);
    await overlayPage(page, [CSS.all], `<div id="app"></div>`);
    await mountRoot(page, "popover", "dropdown", "tooltip", "modal", "drawer");
    const idle = await page.evaluate(() => window.live());
    for (let i = 0; i < 5; i++) {
      await page.evaluate(
        (html) => {
          document.getElementById("app")!.innerHTML = html;
        },
        i % 2 ? PANEL() : MENU,
      );
      await page.locator("#open").click();
      await expect.poll(() => isOpen(page, i % 2 ? "p" : "file")).toBe(true);
      // Navigation while it is open.
      await page.evaluate(() => {
        document.getElementById("app")!.replaceChildren();
      });
      await expect.poll(() => page.evaluate(() => window.live())).toEqual(idle);
    }
    expect(errors).toEqual([]);
  });

  test("a panel that closes with a transition may be removed, reopened, or unmounted in the middle of it", async ({
    page,
  }) => {
    const errors = pageErrors(page);
    await overlayPage(page, [CSS.all], PANEL(), { motion: true });
    await mountRoot(page, "popover");
    const idle = await page.evaluate(() => window.live());
    for (let i = 0; i < 4; i++) {
      await page.locator("#open").click();
      await page.keyboard.press("Escape");
      await page.evaluate(() => new Promise(requestAnimationFrame));
      await page.locator("#open").click();
      expect(await isOpen(page, "p")).toBe(true);
      await page.keyboard.press("Escape");
    }
    await page.evaluate(() => {
      (document.getElementById("open") as HTMLElement).click();
    });
    await page.evaluate(() => {
      const p = document.getElementById("p")!;
      p.hidePopover();
      p.remove();
    });
    await expect.poll(() => page.evaluate(() => window.live())).toEqual(idle);
    await unmountRoot(page, "popover");
    expect((await page.evaluate(() => window.live())).observers).toBe(0);
    expect(errors).toEqual([]);
  });

  test("theme, design, and direction change under an open menu: it stays open, focus stays, styles follow", async ({
    page,
  }) => {
    await overlayPage(page, [CSS.all], MENU);
    await mountRoot(page, "dropdown");
    await page.locator("#open").click();
    await expect(page.locator("#new")).toBeFocused();
    expect(await press(page, "ArrowDown")).toBe("print");
    const look = (): Promise<string> =>
      page.evaluate(() => {
        const s = getComputedStyle(document.getElementById("file")!);
        return [s.backgroundColor, s.backdropFilter !== "none", s.direction].join(" ");
      });
    const seen = [await look()];
    for (const [name, value] of [
      ["data-theme", "dark"],
      ["data-design", "glass"],
      ["dir", "rtl"],
    ] as const) {
      await page.evaluate(
        ([name, value]) => {
          document.documentElement.setAttribute(name, value);
        },
        [name, value] as const,
      );
      seen.push(await look());
      expect(await isOpen(page, "file")).toBe(true);
      expect(await active(page)).toBe("print");
    }
    expect(new Set(seen).size).toBe(4);
    // The keys follow the direction, too.
    await press(page, "ArrowDown", "ArrowLeft");
    await expect.poll(() => active(page)).toBe("r1");
  });

  test("mounting and unmounting many times leaves no listener and no observer", async ({ page }) => {
    await overlayPage(
      page,
      [CSS.all],
      MENU + PANEL().replaceAll('id="open"', 'id="open2"').replaceAll('id="text"', ""),
    );
    const before = await page.evaluate(() => window.live());
    const all = ["popover", "dropdown", "tooltip", "modal", "drawer"] as const;
    for (let i = 0; i < 25; i++) {
      await mountRoot(page, ...all);
      if (i % 5 === 0) await page.locator("#open").click();
      await unmountRoot(page, ...all);
      if (i % 5 === 0) await page.keyboard.press("Escape");
    }
    await expect.poll(() => page.evaluate(() => window.live())).toEqual(before);
  });

  test("a menu that is open already when the script is loaded gets its keys, and loses them when it is unmounted", async ({
    page,
  }) => {
    await overlayPage(page, [CSS.all], MENU);
    await page.locator("#open").click();
    await mountRoot(page, "dropdown");
    await expect.poll(() => active(page)).toBe("new");
    expect(await press(page, "ArrowDown")).toBe("print");
    await unmountRoot(page, "dropdown");
    expect(await isOpen(page, "file")).toBe(true);
    expect(await press(page, "ArrowDown")).toBe("print");
  });

  test("a shadow root is a root like a document", async ({ page }) => {
    await overlayPage(page, [], `<div id="host"></div>`);
    const result = await page.evaluate(async (html) => {
      const { dropdown } = await import("@abgin/ui/dropdown");
      const root = document.getElementById("host")!.attachShadow({ mode: "open" });
      root.innerHTML = html;
      dropdown.mount(root);
      (root.getElementById("open") as HTMLElement).click();
      await new Promise(requestAnimationFrame);
      const focused = root.activeElement?.id;
      const expanded = root.getElementById("open")!.getAttribute("aria-expanded");
      dropdown.unmount(root);
      return [focused, expanded];
    }, MENU);
    expect(result).toEqual(["new", "true"]);
  });
});

const TIPS = `
  <button type="button" class="btn" id="save" aria-describedby="tip" style="margin: 120px 200px">Save</button>
  <button type="button" class="btn" id="open" aria-describedby="tip2">Open</button>
  <span class="tooltip" role="tooltip" popover="manual" id="tip">Saves the document</span>
  <span class="tooltip" role="tooltip" popover="manual" id="tip2">Opens a document</span>`;

test.describe("tooltip", () => {
  test("hover shows it after a delay, above its control; leaving hides it; it can be hovered itself", async ({
    page,
  }) => {
    await overlayPage(page, [CSS.all], TIPS.replace('id="tip"', 'id="tip" data-delay="500"'));
    await mountRoot(page, "tooltip");
    await page.mouse.move(5, 5);
    await page.locator("#save").hover();
    await page.waitForTimeout(150);
    expect(await isOpen(page, "tip")).toBe(false);
    await expect.poll(() => isOpen(page, "tip")).toBe(true);
    const control = await rect(page, "#save");
    const tip = await rect(page, "#tip");
    expect(control.top - tip.bottom).toBeGreaterThan(0);
    // The arrow stands in between: 6 px of arrow and the tight gap.
    expect(control.top - tip.bottom).toBeLessThanOrEqual(12.5);
    expect(Math.abs((control.left + control.right) / 2 - (tip.left + tip.right) / 2)).toBeLessThan(1.5);
    await page.mouse.move((tip.left + tip.right) / 2, (tip.top + tip.bottom) / 2, { steps: 4 });
    await page.waitForTimeout(400);
    expect(await isOpen(page, "tip")).toBe(true);
    await page.mouse.move(5, 5);
    await expect.poll(() => isOpen(page, "tip")).toBe(false);
  });

  test("keyboard focus shows it at once, blur and Escape hide it, and it never takes focus", async ({ page }) => {
    await overlayPage(page, [CSS.all], TIPS);
    await mountRoot(page, "tooltip");
    await page.keyboard.press("Tab");
    expect(await active(page)).toBe("save");
    expect(await isOpen(page, "tip")).toBe(true);
    await page.keyboard.press("Tab");
    expect(await active(page)).toBe("open");
    expect([await isOpen(page, "tip"), await isOpen(page, "tip2")]).toEqual([false, true]);
    await page.keyboard.press("Escape");
    expect(await isOpen(page, "tip2")).toBe(false);
    expect(await active(page)).toBe("open");
    // It describes its control whether it is shown or not.
    await expect(page.locator("#save")).toHaveAccessibleDescription("Saves the document");
    await expect(page.locator("#open")).toHaveAccessibleDescription("Opens a document");
  });

  test("a click uses the control and hides its tooltip; focus by the pointer shows none", async ({ page }) => {
    await overlayPage(page, [CSS.all], TIPS);
    await mountRoot(page, "tooltip");
    await page.locator("#save").hover();
    await expect.poll(() => isOpen(page, "tip")).toBe(true);
    await page.mouse.down();
    expect(await isOpen(page, "tip")).toBe(false);
    await page.mouse.up();
    await page.waitForTimeout(200);
    expect(await isOpen(page, "tip")).toBe(false);
  });

  test("the delay is configurable, and the next tooltip needs none", async ({ page }) => {
    await overlayPage(page, [CSS.all], TIPS.replace('id="tip2"', 'id="tip2" data-delay="2000"'));
    await mountRoot(page, "tooltip");
    await page.mouse.move(5, 5);
    await page.locator("#save").hover();
    await expect.poll(() => isOpen(page, "tip"), { timeout: 400 }).toBe(true);
    const control = await rect(page, "#open");
    await page.mouse.move((control.left + control.right) / 2, (control.top + control.bottom) / 2);
    await expect.poll(() => isOpen(page, "tip2"), { timeout: 400 }).toBe(true);
    expect(await isOpen(page, "tip")).toBe(false);
  });

  test("one tooltip at a time, in the viewport at 320 px, in both directions and beside its control", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 400 });
    for (const dir of ["ltr", "rtl"]) {
      await overlayPage(
        page,
        [CSS.all],
        `<div dir="${dir}"><button type="button" class="btn" id="a" aria-describedby="t">A</button><span class="tooltip" role="tooltip" popover="manual" id="t">${"Ein langer Text über diese Schaltfläche ".repeat(4)}</span>
         <button type="button" class="btn" id="b" aria-describedby="u" style="margin: 200px 120px">B</button><span class="tooltip" role="tooltip" popover="manual" id="u" data-placement="inline-end">متن کوتاه</span></div>`,
      );
      await mountRoot(page, "tooltip");
      await page.keyboard.press("Tab");
      for (const [id, control] of [
        ["t", "a"],
        ["u", "b"],
      ] as const) {
        await expect.poll(() => isOpen(page, id), `${dir} ${id} ${control}`).toBe(true);
        const r = await rect(page, `#${id}`);
        const label = `${dir} ${id} ${JSON.stringify(r)}`;
        expect(r.left, label).toBeGreaterThanOrEqual(0);
        expect(r.right, label).toBeLessThanOrEqual(320);
        expect(r.top, label).toBeGreaterThanOrEqual(0);
        expect(await page.evaluate(() => document.querySelectorAll(".tooltip:popover-open").length)).toBe(1);
        await page.keyboard.press("Tab");
      }
    }
  });

  test("it goes with its control, and Escape in a dialog hides it before the dialog closes", async ({ page }) => {
    await overlayPage(
      page,
      [CSS.all],
      `<dialog class="modal" id="m"><div class="modal-box"><h2 class="modal-title">Title</h2><button type="button" class="btn" id="b" aria-describedby="t">B</button><span class="tooltip" role="tooltip" popover="manual" id="t">Text</span></div></dialog>`,
    );
    await mountRoot(page, "tooltip", "modal");
    await page.evaluate(() => {
      (document.getElementById("m") as HTMLDialogElement).showModal();
    });
    await page.keyboard.press("Tab");
    await page.keyboard.press("Shift+Tab");
    await page.locator("#b").focus();
    await expect.poll(() => isOpen(page, "t")).toBe(true);
    await page.keyboard.press("Escape");
    expect([await isOpen(page, "t"), await isOpen(page, "m")]).toEqual([false, true]);
    await page.keyboard.press("Escape");
    expect(await isOpen(page, "m")).toBe(false);

    await overlayPage(page, [CSS.all], TIPS);
    await mountRoot(page, "tooltip");
    const idle = await page.evaluate(() => window.live());
    await page.keyboard.press("Tab");
    expect(await isOpen(page, "tip")).toBe(true);
    await page.evaluate(() => {
      document.getElementById("save")!.remove();
    });
    await expect.poll(() => isOpen(page, "tip")).toBe(false);
    expect(await page.evaluate(() => window.live())).toEqual(idle);
    // Its control is hidden while the delay runs.
    await page.locator("#open").hover();
    await page.evaluate(() => {
      document.getElementById("open")!.remove();
    });
    await page.waitForTimeout(700);
    expect(await isOpen(page, "tip2")).toBe(false);
  });

  test("content that can be focused is reported: it belongs in a popover", async ({ page }) => {
    const warnings: string[] = [];
    page.on("console", (m) => {
      if (m.type() === "warning") warnings.push(m.text());
    });
    await overlayPage(page, [CSS.all], TIPS.replace("Saves the document", `Saves <a href="#x">more</a>`));
    await mountRoot(page, "tooltip");
    await page.keyboard.press("Tab");
    await expect.poll(() => warnings.join()).toContain("popover");
  });

  test.describe("touch", () => {
    test.use({ hasTouch: true });
    test("holding shows it, a tap only uses the control, and another touch hides it", async ({ page }) => {
      await overlayPage(page, [CSS.all], TIPS);
      await mountRoot(page, "tooltip");
      const touch = (type: string, id: string): Promise<void> =>
        page.evaluate(
          ([type, id]) => {
            document
              .getElementById(id)!
              .dispatchEvent(
                new PointerEvent(type, { bubbles: true, pointerType: "touch", pointerId: 5, isPrimary: true }),
              );
          },
          [type, id] as const,
        );
      await touch("pointerdown", "save");
      await page.waitForTimeout(100);
      await touch("pointerup", "save");
      await page.waitForTimeout(700);
      expect(await isOpen(page, "tip")).toBe(false);
      await touch("pointerdown", "save");
      await expect.poll(() => isOpen(page, "tip")).toBe(true);
      await touch("pointerup", "save");
      await page.waitForTimeout(200);
      expect(await isOpen(page, "tip")).toBe(true);
      await touch("pointerdown", "open");
      expect(await isOpen(page, "tip")).toBe(false);
      await touch("pointercancel", "open");
    });
  });
});
