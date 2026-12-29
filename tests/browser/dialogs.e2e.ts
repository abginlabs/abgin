// Modals and drawers (Phase 11) in real browsers: modality, focus, Escape, dismissal, nesting, the page behind, direction,
// small viewports, and removal while open. The behaviors are optional, so most of it is tested without them, too.

import { expect, test, type Page } from "@playwright/test";
import { CSS, pageErrors } from "./helpers.ts";
import { active, isOpen, mountRoot, overlayPage, rect, unmountRoot } from "./overlay-helpers.ts";

const MODAL = (attributes = "", content = ""): string => `
  <main id="main"><button type="button" class="btn" command="show-modal" commandfor="m" id="open">Delete</button>
    <button type="button" id="behind">behind</button><div style="block-size: 3000px; background: linear-gradient(red, blue)"></div></main>
  <dialog class="modal" id="m" aria-labelledby="title" aria-describedby="text" ${attributes}>
    <form class="modal-box" method="dialog">
      <h2 class="modal-title" id="title">Delete this file?</h2><p id="text">This cannot be undone.</p>${content}
      <div class="modal-actions"><button class="btn btn-ghost" value="cancel" id="cancel">Cancel</button><button class="btn btn-error" value="delete" id="ok">Delete</button></div>
    </form>
  </dialog>`;
const press = async (page: Page, ...keys: string[]): Promise<string> => {
  for (const key of keys) await page.keyboard.press(key);
  return active(page);
};
const returnValue = (page: Page): Promise<string> =>
  page.evaluate(() => (document.getElementById("m") as HTMLDialogElement).returnValue);
const pageState = (page: Page): Promise<{ overflow: string; style: string | null; width: number }> =>
  page.evaluate(() => ({
    overflow: getComputedStyle(document.documentElement).overflowY,
    style: document.documentElement.getAttribute("style"),
    width: document.querySelector("main")!.getBoundingClientRect().width,
  }));

for (const behavior of [true, false])
  test.describe(behavior ? "modal" : "modal without its script", () => {
    test("opens from a button with focus inside, keeps it there, and returns it; Escape cancels", async ({ page }) => {
      const errors = pageErrors(page);
      await overlayPage(page, [CSS.all], MODAL());
      if (behavior) await mountRoot(page, "modal");
      await page.locator("#open").focus();
      await press(page, "Enter");
      await expect.poll(() => isOpen(page, "m")).toBe(true);
      await expect(page.getByRole("dialog", { name: "Delete this file?" })).toHaveAccessibleDescription(
        "This cannot be undone.",
      );
      expect(["cancel", "m"]).toContain(await active(page));
      // Tab never reaches the page; the browser may offer its own controls in between.
      const seen = new Set<string>();
      for (let i = 0; i < 8; i++) seen.add(await press(page, "Tab"));
      expect([...seen].filter((id) => ["open", "behind", "main"].includes(id))).toEqual([]);
      expect(seen.has("ok")).toBe(true);
      // Nothing behind it can be reached with the pointer.
      expect(
        await page.evaluate(() => {
          const r = document.getElementById("behind")!.getBoundingClientRect();
          return document.elementFromPoint(r.left + 2, r.top + 2)?.id;
        }),
      ).not.toBe("behind");
      await press(page, "Escape");
      expect(await isOpen(page, "m")).toBe(false);
      expect(await active(page)).toBe("open");
      expect(errors).toEqual([]);
    });

    test("a form answers with its value, and the page does not scroll behind it or change its width", async ({
      page,
    }) => {
      await overlayPage(page, [CSS.all], MODAL());
      if (behavior) await mountRoot(page, "modal");
      const before = await pageState(page);
      await page.locator("#open").click();
      const during = await pageState(page);
      expect(during.overflow).toBe("hidden");
      // Without the script the room of a scrollbar is kept whether there is one or not.
      const bar = await page.evaluate(() => innerWidth > document.documentElement.clientWidth);
      if (behavior || bar) expect(during.width).toBe(before.width);
      await page.mouse.move(400, 300);
      await page.mouse.wheel(0, 600);
      await page.waitForTimeout(150);
      expect(await page.evaluate(() => scrollY)).toBe(0);
      await page.locator("#ok").click();
      expect(await returnValue(page)).toBe("delete");
      await expect.poll(() => pageState(page)).toEqual(before);
      await page.mouse.wheel(0, 600);
      await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(100);
    });

    test("a press outside closes it only if it asks for that", async ({ page }) => {
      for (const [attributes, open] of [
        ["", true],
        ['closedby="any"', false],
      ] as const) {
        await overlayPage(page, [CSS.all], MODAL(attributes));
        if (behavior) await mountRoot(page, "modal");
        await page.locator("#open").click();
        await expect.poll(() => isOpen(page, "m")).toBe(true);
        await page.locator("#text").click();
        expect(await isOpen(page, "m")).toBe(true);
        // A selection that ends outside is no press outside.
        const box = await rect(page, "#text");
        await page.mouse.move(box.left + 5, box.top + 5);
        await page.mouse.down();
        await page.mouse.move(5, 5, { steps: 3 });
        await page.mouse.up();
        expect(await isOpen(page, "m"), attributes).toBe(true);
        await page.mouse.click(8, 8);
        expect(await isOpen(page, "m"), attributes).toBe(open);
      }
    });

    test("dialogs stack: Escape closes one, focus goes back step by step", async ({ page }) => {
      await overlayPage(
        page,
        [CSS.all],
        MODAL(
          "",
          `<button type="button" class="btn" command="show-modal" commandfor="n" id="more">More</button>
           <dialog class="modal modal-sm" id="n" aria-label="Second"><div class="modal-box"><button type="button" class="btn" command="close" commandfor="n" id="close">Close</button></div></dialog>`,
        ),
      );
      if (behavior) await mountRoot(page, "modal");
      await page.locator("#open").click();
      await page.locator("#more").click();
      await expect.poll(() => isOpen(page, "n")).toBe(true);
      expect((await pageState(page)).overflow).toBe("hidden");
      await press(page, "Escape");
      expect([await isOpen(page, "n"), await isOpen(page, "m")]).toEqual([false, true]);
      expect(await active(page)).toBe("more");
      expect((await pageState(page)).overflow).toBe("hidden");
      await press(page, "Enter");
      await page.locator("#close").click();
      expect([await isOpen(page, "n"), await isOpen(page, "m")]).toEqual([false, true]);
      await press(page, "Escape");
      expect(await isOpen(page, "m")).toBe(false);
      expect(await active(page)).toBe("open");
      expect((await pageState(page)).overflow).not.toBe("hidden");
    });

    test("removed while it is open: the page scrolls again and focus is not lost", async ({ page }) => {
      await overlayPage(page, [CSS.all], MODAL());
      if (behavior) await mountRoot(page, "modal");
      const before = await pageState(page);
      const opener = page.locator("#open");
      const confirm = page.locator("#ok");
      const idleObservers = await page.evaluate(() => window.live().observers);
      await opener.focus();
      await opener.click();
      await expect(page.locator("#m")).toHaveJSProperty("open", true);
      // Removing an open modal exercises cleanup only after its session starts observing it.
      if (behavior)
        await expect.poll(() => page.evaluate(() => window.live().observers)).toBeGreaterThan(idleObservers);
      await confirm.focus();
      await expect(confirm).toBeFocused();
      await page.evaluate(() => {
        document.getElementById("m")!.remove();
      });
      await expect.poll(() => pageState(page)).toEqual(before);
      if (behavior) await expect.poll(() => active(page)).toBe("open");
      await page.mouse.wheel(0, 600);
      await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(100);
    });
  });

test.describe("modal details", () => {
  test("closedby=none keeps Escape out", async ({ page }) => {
    await overlayPage(page, [CSS.all], MODAL('closedby="none"'));
    await mountRoot(page, "modal");
    await page.locator("#open").click();
    await press(page, "Escape");
    expect(await isOpen(page, "m")).toBe(true);
    await page.locator("#cancel").click();
    expect(await isOpen(page, "m")).toBe(false);
  });

  test("where the browser lacks invoker commands and closedby, the script has them", async ({ page }) => {
    await overlayPage(
      page,
      [CSS.all],
      MODAL(
        'closedby="any"',
        `<button type="button" class="btn" command="request-close" commandfor="m" id="rc" value="x">x</button>`,
      ),
    );
    const calls = await page.evaluate(async () => {
      // What the platform does itself cannot be switched off; what the script calls can be seen.
      delete (HTMLButtonElement.prototype as Partial<HTMLButtonElement>).commandForElement;
      delete (HTMLDialogElement.prototype as Partial<HTMLDialogElement & { closedBy: unknown }>).closedBy;
      const log: string[] = [];
      for (const name of ["showModal", "close", "requestClose"] as const) {
        const original = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, name)?.value as (
          this: HTMLDialogElement,
          value?: string,
        ) => void;
        HTMLDialogElement.prototype[name] = function (this: HTMLDialogElement, value?: string) {
          log.push(`${name}${value ? ` ${value}` : ""}`);
          original.call(this, value);
        };
      }
      const { modal } = await import("@abgin/ui/modal");
      modal.mount(document);
      const m = document.getElementById("m") as HTMLDialogElement;
      const outside = (type: string, x: number, y: number): void => {
        m.dispatchEvent(new PointerEvent(type, { bubbles: true, clientX: x, clientY: y, pointerType: "mouse" }));
      };
      const at = (el: Element): [number, number] => {
        const r = el.getBoundingClientRect();
        return [r.left + 4, r.top + 4];
      };
      document.getElementById("open")!.click();
      log.push(`open ${String(m.open)}`);
      // Starts inside: no press outside.
      document
        .getElementById("text")!
        .dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, clientX: at(m)[0], clientY: at(m)[1] }));
      outside("click", 2, 2);
      log.push(`open ${String(m.open)}`);
      outside("pointerdown", 2, 2);
      outside("click", 2, 2);
      log.push(`open ${String(m.open)}`);
      m.showModal();
      document.getElementById("rc")!.click();
      log.push(`open ${String(m.open)}`);
      return log;
    });
    expect(calls).toEqual([
      "showModal",
      "open true",
      "open true",
      "requestClose",
      "open false",
      "showModal",
      "requestClose x",
      "open false",
    ]);
  });

  test("a guard may keep it open: the cancel event is asked first", async ({ page }) => {
    await overlayPage(page, [CSS.all], MODAL('closedby="any"'));
    await mountRoot(page, "modal");
    await page.evaluate(() => {
      document.getElementById("m")!.addEventListener("cancel", (e) => {
        window.log.push("cancel");
        if (window.log.length === 1) e.preventDefault();
      });
    });
    await page.locator("#open").click();
    await press(page, "Escape");
    expect(await isOpen(page, "m")).toBe(true);
    await page.mouse.click(8, 8);
    expect(await isOpen(page, "m")).toBe(false);
    expect(await page.evaluate(() => window.log)).toEqual(["cancel", "cancel"]);
  });

  test("menus and popovers work inside it, close with it, and do not come back with it", async ({ page }) => {
    await overlayPage(
      page,
      [CSS.all],
      MODAL(
        "",
        `<button type="button" class="btn" popovertarget="p" id="po">Info</button><div class="popover" popover id="p"><button type="button" id="in">in</button></div>
         <div class="dropdown"><button type="button" class="btn" popovertarget="d" id="do">Menu</button><div class="dropdown-menu" popover role="menu" id="d"><ul class="menu" role="none"><li role="none"><button type="button" class="menu-item" role="menuitem" id="i1">One</button></li></ul></div></div>`,
      ),
    );
    await mountRoot(page, "modal", "popover", "dropdown");
    await page.locator("#open").click();
    await page.locator("#do").click();
    await expect.poll(() => active(page)).toBe("i1");
    await press(page, "Escape");
    expect([await isOpen(page, "d"), await isOpen(page, "m")]).toEqual([false, true]);
    await expect.poll(() => active(page)).toBe("do");
    await page.locator("#po").click();
    expect(await isOpen(page, "p")).toBe(true);
    // Escape closes the popover first; the dialog is asked by the next one.
    await press(page, "Escape");
    expect([await isOpen(page, "p"), await isOpen(page, "m")]).toEqual([false, true]);
    await page.locator("#po").click();
    await page.evaluate(() => {
      (document.getElementById("m") as HTMLDialogElement).close();
    });
    expect(await isOpen(page, "p")).toBe(false);
    await page.locator("#open").click();
    expect([await isOpen(page, "m"), await isOpen(page, "p")]).toEqual([true, false]);
  });

  test("fits small viewports: the box scrolls, its actions can be reached, at 320 x 300 and with large text", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 300 });
    for (const [dir, size] of [
      ["ltr", "100%"],
      ["rtl", "100%"],
      ["ltr", "200%"],
    ] as const) {
      await overlayPage(
        page,
        [CSS.all],
        `<div dir="${dir}">${MODAL("", `<p>${"متن طولانی and a long text ".repeat(40)}</p><p>${"Donaudampfschifffahrtsgesellschaft".repeat(3)}</p>`)}</div>`,
      );
      await page.evaluate((size) => {
        document.documentElement.style.fontSize = size;
      }, size);
      await page.locator("#open").click();
      const box = await rect(page, ".modal-box");
      const label = `${dir} ${size} ${JSON.stringify(box)}`;
      expect(box.left, label).toBeGreaterThanOrEqual(0);
      expect(box.right, label).toBeLessThanOrEqual(320);
      expect(box.top, label).toBeGreaterThanOrEqual(0);
      expect(box.bottom, label).toBeLessThanOrEqual(300);
      expect(await page.locator(".modal-box").evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
      await page.locator("#ok").focus();
      const ok = await rect(page, "#ok");
      expect(ok.bottom, label).toBeLessThanOrEqual(300);
      expect(ok.top, label).toBeGreaterThanOrEqual(0);
    }
  });

  test("with motion it fades in and out; with reduced motion nothing moves", async ({ page }) => {
    for (const reduced of [false, true]) {
      await page.emulateMedia({ reducedMotion: reduced ? "reduce" : "no-preference" });
      await overlayPage(page, [CSS.all], MODAL(), { motion: true });
      await mountRoot(page, "modal");
      const values = await page.evaluate(async () => {
        const m = document.getElementById("m") as HTMLDialogElement;
        const seen: string[] = [];
        document.getElementById("open")!.click();
        for (let i = 0; i < 5; i++) {
          await new Promise(requestAnimationFrame);
          const s = getComputedStyle(m);
          seen.push(`${s.opacity} ${s.translate}`);
        }
        return seen;
      });
      expect(new Set(values).size > 1, `${String(reduced)}: ${values.join()}`).toBe(!reduced);
      await press(page, "Escape");
      expect(await isOpen(page, "m")).toBe(false);
      await expect.poll(() => page.locator("#m").evaluate((el) => getComputedStyle(el).display)).toBe("none");
      // Reopened while it fades out.
      await page.locator("#open").click();
      await press(page, "Escape");
      await page.locator("#open").click();
      await expect.poll(() => page.locator("#m").evaluate((el) => getComputedStyle(el).opacity)).toBe("1");
      await press(page, "Escape");
    }
  });

  test("sizes, and unmounting while it is open: the browser's dialog stays a dialog", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 800 });
    await overlayPage(page, [CSS.all], MODAL());
    await mountRoot(page, "modal");
    const widths: number[] = [];
    for (const size of ["xs", "sm", "md", "lg", "xl"]) {
      await page.evaluate((size) => {
        document.getElementById("m")!.className = `modal modal-${size}`;
      }, size);
      await page.locator("#open").click();
      widths.push((await rect(page, ".modal-box")).right - (await rect(page, ".modal-box")).left);
      await press(page, "Escape");
    }
    expect(widths).toEqual([320, 384, 512, 768, 1024]);
    const idle = await page.evaluate(() => window.live());
    await page.locator("#open").click();
    await unmountRoot(page, "modal");
    expect(await isOpen(page, "m")).toBe(true);
    expect((await page.evaluate(() => window.live())).observers).toBe(0);
    expect((await page.evaluate(() => window.live())).listeners).toBeLessThan(idle.listeners);
    expect(await page.evaluate(() => document.documentElement.getAttribute("style"))).toBe(null);
    await press(page, "Escape");
    expect(await isOpen(page, "m")).toBe(false);
  });
});

const DRAWER = (attributes: string, cls = ""): string => `
  <button type="button" class="btn" command="show-modal" commandfor="d" id="open">Menu</button><button type="button" id="other">other</button>
  <dialog class="drawer ${cls}" id="d" aria-label="Navigation" ${attributes}><button type="button" class="btn" command="close" commandfor="d" id="close">Close</button>
    <nav aria-label="Main"><ul class="menu"><li><a class="menu-item" href="#a" id="a">A</a></li></ul></nav></dialog><div style="block-size: 2000px"></div>`;
const PANEL = (cls = ""): string => `
  <button type="button" class="btn" popovertarget="d" id="open" style="margin-inline-start: 30rem">Filters</button><button type="button" id="other">other</button>
  <div class="drawer ${cls}" popover id="d" role="group" aria-label="Filters"><button type="button" class="btn" popovertarget="d" popovertargetaction="hide" id="close">Close</button></div><div style="block-size: 2000px"></div>`;

test.describe("modal sizes and a body that scrolls", () => {
  const box = (page: Page) =>
    page.locator("#m .modal-box").evaluate((element) => {
      const r = element.getBoundingClientRect();
      return {
        left: r.left,
        top: r.top,
        right: r.right,
        bottom: r.bottom,
        radius: getComputedStyle(element).borderTopLeftRadius,
      };
    });

  test("modal-full covers the screen everywhere, modal-full-phone only on a phone", async ({ page }) => {
    for (const [width, height] of [
      [1280, 800],
      [375, 812],
    ] as const) {
      await page.setViewportSize({ width, height });
      for (const cls of ["modal-full", "modal-full-phone"]) {
        await overlayPage(page, [CSS.all], MODAL().replace('class="modal"', `class="modal ${cls}"`));
        // With its script, the room of the page's scroll bar is kept as padding, so the box covers that too.
        await mountRoot(page, "modal");
        await page.locator("#open").click();
        await expect.poll(() => isOpen(page, "m")).toBe(true);
        const r = await box(page);
        const label = `${cls} ${String(width)} ${JSON.stringify(r)}`;
        if (cls === "modal-full" || width <= 480) {
          expect([r.left, r.top, Math.round(r.right), Math.round(r.bottom)], label).toEqual([0, 0, width, height]);
          expect(r.radius, label).toBe("0px");
        } else {
          expect(r.right - r.left, label).toBeLessThan(width - 100);
          expect(r.bottom - r.top, label).toBeLessThan(height - 100);
          expect(Number.parseFloat(r.radius), label).toBeGreaterThan(0);
        }
      }
    }
  });

  test("a modal-body scrolls between the title and the actions, which stay where they are", async ({ page }) => {
    await page.setViewportSize({ width: 800, height: 500 });
    const long = Array.from({ length: 30 }, (_, i) => `<p>Line ${String(i)} of what the file holds.</p>`).join("");
    await overlayPage(
      page,
      [CSS.all],
      MODAL("", "").replace(
        '<p id="text">This cannot be undone.</p>',
        `<div class="modal-body" id="body"><p id="text">This cannot be undone.</p>${long}</div>`,
      ),
    );
    await page.locator("#open").click();
    await expect.poll(() => isOpen(page, "m")).toBe(true);
    const where = () =>
      page.evaluate(() => {
        const at = (id: string) => document.getElementById(id)!.getBoundingClientRect().top;
        const body = document.getElementById("body")!;
        const b = document.querySelector("#m .modal-box")!.getBoundingClientRect();
        return {
          title: at("title"),
          ok: at("ok"),
          scrolls: body.scrollHeight > body.clientHeight,
          box: [b.top, b.bottom],
        };
      });
    const before = await where();
    expect(before.scrolls).toBe(true);
    // The box stays inside the window.
    expect(before.box[0]).toBeGreaterThanOrEqual(0);
    expect(before.box[1]).toBeLessThanOrEqual(500);
    await page.locator("#body").evaluate((body) => {
      body.scrollTop = 400;
    });
    const after = await where();
    expect([after.title, after.ok]).toEqual([before.title, before.ok]);
    expect(await page.locator("#body").evaluate((body) => body.scrollTop)).toBeGreaterThan(0);
    // The page behind did not scroll with it.
    expect(await page.evaluate(() => scrollY)).toBe(0);
  });
});

test.describe("drawer", () => {
  test("opens at the start or the end of the line, at the top or at the bottom, in both directions, without leaving the viewport", async ({
    page,
  }) => {
    for (const width of [320, 1024]) {
      await page.setViewportSize({ width, height: 600 });
      for (const [cls, dir, side] of [
        ["", "ltr", "left"],
        ["", "rtl", "right"],
        ["drawer-end", "ltr", "right"],
        ["drawer-end", "rtl", "left"],
        ["drawer-block-end", "rtl", "bottom"],
        ["drawer-block-start", "ltr", "top"],
      ] as const) {
        await overlayPage(page, [CSS.all], `<div dir="${dir}">${DRAWER("", cls)}</div>`);
        await mountRoot(page, "drawer");
        await page.locator("#open").click();
        const r = await rect(page, "#d");
        const label = `${String(width)} ${cls} ${dir} ${JSON.stringify(r)}`;
        expect(r.left, label).toBeGreaterThanOrEqual(0);
        expect(r.right, label).toBeLessThanOrEqual(width);
        if (side === "left") expect([r.left, r.top, r.bottom], label).toEqual([0, 0, 600]);
        if (side === "right") expect([r.right, r.top, r.bottom], label).toEqual([width, 0, 600]);
        if (side === "bottom") expect([r.left, r.right, r.bottom], label).toEqual([0, width, 600]);
        if (side === "top") expect([r.left, r.right, r.top], label).toEqual([0, width, 0]);
        // There is always something left to press outside.
        if (side === "bottom") expect(r.top, label).toBeGreaterThanOrEqual(40);
        else if (side === "top") expect(r.bottom, label).toBeLessThanOrEqual(600 - 40);
        else expect(r.right - r.left, label).toBeLessThanOrEqual(width - 40);
      }
    }
  });

  test("modal: focus inside, Escape, return, a press outside if it asks for it, and no scrolling behind", async ({
    page,
  }) => {
    await overlayPage(page, [CSS.all], DRAWER('closedby="any"'));
    await mountRoot(page, "drawer");
    await page.locator("#open").focus();
    await press(page, "Enter");
    await expect.poll(() => isOpen(page, "d")).toBe(true);
    const seen = new Set<string>();
    for (let i = 0; i < 6; i++) seen.add(await press(page, "Tab"));
    expect(seen.has("other")).toBe(false);
    expect(seen.has("a")).toBe(true);
    await page.mouse.move(700, 300);
    await page.mouse.wheel(0, 500);
    await page.waitForTimeout(100);
    expect(await page.evaluate(() => scrollY)).toBe(0);
    await press(page, "Escape");
    expect(await isOpen(page, "d")).toBe(false);
    expect(await active(page)).toBe("open");
    await page.locator("#open").click();
    await page.mouse.click(1000, 300);
    expect(await isOpen(page, "d")).toBe(false);
    await page.locator("#open").click();
    await page.locator("#close").click();
    expect(await isOpen(page, "d")).toBe(false);
  });

  test("not modal: the page stays usable, focus may leave it, and Escape or a press outside closes it", async ({
    page,
  }) => {
    await overlayPage(page, [CSS.all], PANEL("drawer-end"));
    await mountRoot(page, "drawer");
    await page.locator("#open").click();
    await expect(page.locator("#open")).toHaveAttribute("aria-expanded", "true");
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).overflowY)).not.toBe("hidden");
    await page.mouse.move(300, 300);
    await page.mouse.wheel(0, 300);
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(0);
    expect(await isOpen(page, "d")).toBe(true);
    await page.evaluate(() => {
      scrollTo(0, 0);
    });
    await page.locator("#close").focus();
    await press(page, "Escape");
    expect(await isOpen(page, "d")).toBe(false);
    expect(await active(page)).toBe("open");
    await expect(page.locator("#open")).toHaveAttribute("aria-expanded", "false");
    await page.locator("#open").click();
    await page.locator("#other").click();
    expect(await isOpen(page, "d")).toBe(false);
  });

  test("popover=manual stays until it is closed, and a direction change while it is open moves it", async ({
    page,
  }) => {
    await overlayPage(page, [CSS.all], PANEL().replace("popover id", 'popover="manual" id'));
    await mountRoot(page, "drawer");
    await page.locator("#open").click();
    await page.locator("#other").click();
    await press(page, "Escape");
    expect(await isOpen(page, "d")).toBe(true);
    expect((await rect(page, "#d")).left).toBe(0);
    await page.evaluate(() => {
      document.documentElement.dir = "rtl";
    });
    expect((await rect(page, "#d")).right).toBe(await page.evaluate(() => document.documentElement.clientWidth));
    expect(await isOpen(page, "d")).toBe(true);
    await page.locator("#close").click();
    expect(await isOpen(page, "d")).toBe(false);
  });

  test("slides in from its edge, in both directions, and does not with reduced motion", async ({ page }) => {
    for (const [dir, cls, sign] of [
      ["ltr", "", -1],
      ["rtl", "", 1],
      ["ltr", "drawer-end", 1],
      ["rtl", "drawer-end", -1],
    ] as const)
      for (const reduced of [false, true]) {
        await page.emulateMedia({ reducedMotion: reduced ? "reduce" : "no-preference" });
        await overlayPage(page, [CSS.all], `<div dir="${dir}">${DRAWER("", cls)}</div>`, { motion: true });
        const offsets = await page.evaluate(async () => {
          const d = document.getElementById("d") as HTMLDialogElement;
          const seen: number[] = [];
          d.showModal();
          for (let i = 0; i < 4; i++) {
            await new Promise(requestAnimationFrame);
            seen.push(
              new DOMMatrix(getComputedStyle(d).transform).e + Number.parseFloat(getComputedStyle(d).translate) || 0,
            );
          }
          return seen;
        });
        const label = `${dir} ${cls} reduced: ${String(reduced)} ${offsets.join()}`;
        if (reduced)
          expect(
            offsets.every((o) => Math.abs(o) < 0.5),
            label,
          ).toBe(true);
        else
          expect(
            offsets.some((o) => Math.sign(o) === sign && Math.abs(o) > 5),
            label,
          ).toBe(true);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), label).toBe(true);
      }
  });
});

const ALERT = (answers: string): string => `
  <button type="button" class="btn" command="show-modal" commandfor="a" id="open">Delete</button>
  <dialog class="modal modal-alert" id="a" role="alertdialog" aria-labelledby="a-title" aria-describedby="a-text">
    <form class="modal-box" method="dialog">
      <h2 class="modal-title" id="a-title">Delete this photo?</h2>
      <p id="a-text">It will be deleted from all your devices.</p>
      <div class="modal-actions">${answers}</div>
    </form>
  </dialog>`;
const CANCEL = '<button class="btn btn-soft" value="cancel" id="cancel" autofocus>Cancel</button>';
const showAlert = (page: Page): Promise<void> =>
  page.evaluate(() => {
    (document.getElementById("a") as HTMLDialogElement).showModal();
  });

test.describe("alert", () => {
  test("a narrow, round box whose two answers are capsules side by side, in both directions", async ({ page }) => {
    for (const dir of ["ltr", "rtl"] as const) {
      await overlayPage(
        page,
        [CSS.all],
        `<div dir="${dir}">${ALERT(`${CANCEL}<button class="btn btn-error" value="delete" id="ok">Delete</button>`)}</div>`,
      );
      await showAlert(page);
      await expect(page.getByRole("alertdialog", { name: "Delete this photo?" })).toHaveAccessibleDescription(
        "It will be deleted from all your devices.",
      );
      expect(await active(page)).toBe("cancel");
      const box = await rect(page, "#a .modal-box");
      expect(box.right - box.left, dir).toBeCloseTo(300, 0);
      expect(await page.locator("#a .modal-box").evaluate((b) => getComputedStyle(b).textAlign)).toBe("start");
      const [cancel, ok] = [await rect(page, "#cancel"), await rect(page, "#ok")];
      expect(cancel.top, dir).toBe(ok.top);
      expect(Math.abs(cancel.right - cancel.left - (ok.right - ok.left)), dir).toBeLessThan(1);
      expect(dir === "ltr" ? cancel.left < ok.left : cancel.left > ok.left, dir).toBe(true);
      const button = await page.locator("#ok").evaluate((b) => ({
        radius: Number.parseFloat(getComputedStyle(b).borderTopLeftRadius),
        height: (b as HTMLElement).offsetHeight,
      }));
      expect(button.radius).toBeGreaterThanOrEqual(button.height / 2);
      expect(button.height).toBeGreaterThanOrEqual(48);
      await page.keyboard.press("Escape");
      expect(await isOpen(page, "a")).toBe(false);
    }
  });

  test("three answers go one above the other, and a long label takes a line of its own", async ({ page }) => {
    await overlayPage(
      page,
      [CSS.all],
      ALERT(
        `<button class="btn btn-primary" value="save" id="one">Save</button><button class="btn btn-error" value="discard" id="two">Discard</button>${CANCEL}`,
      ),
    );
    await showAlert(page);
    const [one, two, three] = [await rect(page, "#one"), await rect(page, "#two"), await rect(page, "#cancel")];
    expect(one.top).toBeLessThan(two.top);
    expect(two.top).toBeLessThan(three.top);
    expect(one.left).toBe(three.left);
    expect(one.right).toBe(three.right);

    await overlayPage(
      page,
      [CSS.all],
      ALERT(`${CANCEL}<button class="btn btn-primary" value="keep" id="ok">Keep a copy on this phone only</button>`),
    );
    await showAlert(page);
    const [cancel, ok] = [await rect(page, "#cancel"), await rect(page, "#ok")];
    expect(ok.top).toBeGreaterThan(cancel.top);
    expect(
      await page.evaluate(
        () => document.getElementById("ok")!.scrollWidth <= document.getElementById("ok")!.clientWidth,
      ),
    ).toBe(true);
  });

  test("pops in from a little larger instead of rising, and appears at once with reduced motion", async ({ page }) => {
    for (const reduced of [false, true]) {
      await page.emulateMedia({ reducedMotion: reduced ? "reduce" : "no-preference" });
      await overlayPage(page, [CSS.all], ALERT(CANCEL), { motion: true });
      const frames = await page.evaluate(async () => {
        const d = document.getElementById("a") as HTMLDialogElement;
        const seen: { scale: number; rise: number }[] = [];
        d.showModal();
        for (let i = 0; i < 4; i++) {
          await new Promise(requestAnimationFrame);
          const style = getComputedStyle(d);
          seen.push({
            scale: Number.parseFloat(style.scale) || 1,
            rise: Number.parseFloat(style.translate.split(" ")[1] ?? "0") || 0,
          });
        }
        return seen;
      });
      const label = `reduced: ${String(reduced)} ${JSON.stringify(frames)}`;
      expect(
        frames.every((f) => Math.abs(f.rise) < 0.5),
        label,
      ).toBe(true);
      if (reduced)
        expect(
          frames.every((f) => Math.abs(f.scale - 1) < 0.001),
          label,
        ).toBe(true);
      else
        expect(
          frames.some((f) => f.scale > 1.01),
          label,
        ).toBe(true);
    }
  });
});

const SHEET_CSS = [CSS.all, "/packages/css/dist/components/sheet.css", "/packages/styles/dist/glass/sheet.css"];
const ACTIONS = `
  <button type="button" class="btn" command="show-modal" commandfor="s" id="open">Close</button>
  <div id="viewport" style="position: fixed; inset: 0; pointer-events: none"></div>
  <dialog class="sheet sheet-actions" id="s" aria-labelledby="s-title" closedby="any">
    <form class="sheet-body" method="dialog">
      <h2 class="sheet-title" id="s-title">Save this draft?</h2>
      <p id="s-text">You can finish it later from Drafts.</p>
      <button class="btn btn-soft btn-error" value="delete" id="delete">Delete draft</button>
      <button class="btn btn-soft btn-primary" value="save" id="save">Save draft</button>
      <button class="btn btn-soft" value="cancel" id="cancel" autofocus>Cancel</button>
    </form>
  </dialog>`;
const showSheet = (page: Page): Promise<void> =>
  page.evaluate(() => {
    (document.getElementById("s") as HTMLDialogElement).showModal();
  });

test.describe("action sheet", () => {
  test("rises within reach of the thumb, its choices capsules across it, in both directions", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    for (const dir of ["ltr", "rtl"] as const) {
      await overlayPage(page, SHEET_CSS, `<div dir="${dir}">${ACTIONS}</div>`);
      await showSheet(page);
      await expect(page.getByRole("dialog", { name: "Save this draft?" })).toBeVisible();
      expect(await active(page)).toBe("cancel");
      const sheet = await rect(page, "#s");
      // The width the sheet has to sit in: the page keeps room for a scrollbar while a sheet is open.
      const { right: width } = await rect(page, "#viewport");
      expect(sheet.left, dir).toBeCloseTo(8, 0);
      expect(width - sheet.right, dir).toBeCloseTo(8, 0);
      expect(844 - sheet.bottom, dir).toBeLessThanOrEqual(12);
      const choices = [await rect(page, "#delete"), await rect(page, "#save"), await rect(page, "#cancel")];
      // 65% of the sheet's 38px corners (DESIGN_TOKENS.md, "Room at the corners").
      const room = 24;
      for (const [i, c] of choices.entries()) {
        expect(c.left, `${dir} ${String(i)}`).toBeCloseTo(sheet.left + room, 0);
        expect(c.right, `${dir} ${String(i)}`).toBeCloseTo(sheet.right - room, 0);
        if (i > 0) expect(c.top, `${dir} ${String(i)}`).toBeGreaterThan(choices[i - 1]!.bottom);
      }
      const look = await page.locator("#save").evaluate((b) => ({
        radius: Number.parseFloat(getComputedStyle(b).borderTopLeftRadius),
        height: (b as HTMLElement).offsetHeight,
      }));
      expect(look.radius).toBeGreaterThanOrEqual(look.height / 2);
      expect(look.height).toBeGreaterThanOrEqual(48);
      const text = await page.locator("#s-text").evaluate((p) => {
        const title = getComputedStyle(document.getElementById("s-title")!);
        const style = getComputedStyle(p);
        return {
          align: [style.textAlign, title.textAlign],
          message: Number.parseFloat(style.fontSize),
          title: Number.parseFloat(title.fontSize),
          body: Number.parseFloat(getComputedStyle(document.body).fontSize),
        };
      });
      expect(text.align).toEqual(["center", "center"]);
      expect(text.message).toBe(text.title);
      expect(text.message).toBeLessThan(text.body);
    }
  });

  test("a choice closes it and says which one; Escape closes it and says nothing", async ({ page }) => {
    await overlayPage(page, SHEET_CSS, ACTIONS);
    await page.evaluate(() => {
      const sheet = document.getElementById("s")!;
      sheet.addEventListener("submit", (event) => {
        const chosen = sheet.getAttribute("data-chosen") ?? "";
        sheet.setAttribute("data-chosen", `${chosen}${(event.submitter as HTMLButtonElement).value} `);
      });
    });
    await page.locator("#open").click();
    await page.locator("#save").click();
    expect(await isOpen(page, "s")).toBe(false);
    await page.locator("#open").click();
    await page.keyboard.press("Escape");
    expect(await isOpen(page, "s")).toBe(false);
    await page.locator("#open").click();
    await page.keyboard.press("Enter");
    expect(await isOpen(page, "s")).toBe(false);
    expect(await page.locator("#s").getAttribute("data-chosen")).toBe("save cancel ");
    expect(await active(page)).toBe("open");
  });

  test("a small card in the middle of a wide screen, and glass that turns solid with less transparency", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1024, height: 768 });
    await overlayPage(page, SHEET_CSS, ACTIONS);
    await showSheet(page);
    const sheet = await rect(page, "#s");
    const { right: width } = await rect(page, "#viewport");
    expect(sheet.right - sheet.left).toBeCloseTo(320, 0);
    expect(Math.abs(sheet.left + sheet.right - width)).toBeLessThan(2);
    expect(Math.abs(sheet.top + sheet.bottom - 768)).toBeLessThan(2);

    const filter = (): Promise<string> =>
      page.locator("#s").evaluate((s) => {
        const style = getComputedStyle(s);
        return style.backdropFilter || style.getPropertyValue("-webkit-backdrop-filter");
      });
    await page.evaluate(() => {
      document.documentElement.setAttribute("data-style", "glass");
    });
    expect(await filter()).not.toBe("none");
    await page.evaluate(() => {
      document.documentElement.setAttribute("data-transparency", "reduced");
    });
    expect(await filter()).toBe("none");
  });
});

const MEDIUM = `
  <button type="button" class="btn" command="show-modal" commandfor="m2" id="open">Share</button>
  <dialog class="sheet sheet-medium" id="m2" aria-labelledby="m2-title" closedby="any">
    <span class="sheet-grabber" aria-hidden="true"></span>
    <div class="sheet-header">
      <div><button class="btn btn-soft btn-circle" type="button" command="close" commandfor="m2" id="close" aria-label="Close">x</button></div>
      <h2 id="m2-title" class="sheet-title">Share</h2>
    </div>
    <div class="sheet-body"><button type="button" class="btn" id="copy">Copy link</button></div>
  </dialog>`;

test.describe("medium sheet", () => {
  test("grows to full height and back without a drag: the grabber is a button for keys, a tap and screen readers", async ({
    page,
  }) => {
    const errors = pageErrors(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await overlayPage(page, SHEET_CSS, MEDIUM);
    await page.evaluate(async () => {
      const { sheet } = await import("@abgin/ui/sheet");
      sheet.mount(document);
    });
    const grabber = page.locator(".sheet-grabber");
    const height = async (): Promise<number> => (await rect(page, "#m2")).bottom - (await rect(page, "#m2")).top;

    await page.locator("#open").focus();
    await page.keyboard.press("Enter");
    // The browser puts the first focus where it would without the button.
    expect(await active(page)).toBe("close");
    const toggle = page.getByRole("button", { name: "Full height" });
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
    const half = await height();

    await page.keyboard.press("Shift+Tab");
    await expect(toggle).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.locator("#m2")).toHaveClass(/sheet-expanded/);
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    await expect.poll(height).toBeGreaterThan(half + 100);
    await page.keyboard.press(" ");
    await expect(page.locator("#m2")).not.toHaveClass(/sheet-expanded/);
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
    expect(await isOpen(page, "m2")).toBe(true);

    // A tap: the target reaches past the thin bar, as big as the rules ask.
    const target = await grabber.evaluate((g) => Number.parseFloat(getComputedStyle(g, "::before").height));
    expect(target).toBeGreaterThanOrEqual(24);
    await grabber.click();
    await expect(page.locator("#m2")).toHaveClass(/sheet-expanded/);

    // Closed and opened again, it starts at half height and the first focus lands where it did.
    await page.keyboard.press("Escape");
    expect(await isOpen(page, "m2")).toBe(false);
    // The grabber leaves the tab order in the dialog's close event, which the browser fires a moment after it closes.
    await expect(grabber).not.toHaveAttribute("tabindex");
    await page.locator("#open").focus();
    await page.keyboard.press("Enter");
    expect(await active(page)).toBe("close");
    await expect(page.locator("#m2")).not.toHaveClass(/sheet-expanded/);
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
    expect(errors).toEqual([]);
  });

  test("a sheet that is not medium keeps its grabber out of the way", async ({ page }) => {
    await overlayPage(page, SHEET_CSS, MEDIUM.replace("sheet sheet-medium", "sheet"));
    await page.evaluate(async () => {
      const { sheet } = await import("@abgin/ui/sheet");
      sheet.mount(document);
    });
    await page.locator("#open").click();
    await page.locator("#copy").focus();
    await expect(page.locator(".sheet-grabber")).toHaveAttribute("aria-hidden", "true");
    await expect(page.locator(".sheet-grabber")).not.toHaveAttribute("tabindex");
  });
});

test("Escape closes the modal on top, also when a dialog shown in place opened after it", async ({ page }) => {
  // Chrome sends Escape to the dialog that opened last, even a non-modal one that sits inert behind the modal; it kept
  // the key and the modal stayed open. With the script, the modal gets it.
  const errors = pageErrors(page);
  await overlayPage(
    page,
    [CSS.all],
    MODAL() +
      `<dialog class="modal" id="sample" closedby="any" style="position: static; inset: auto">
         <form class="modal-box" method="dialog"><p>A sample, shown in place</p></form>
       </dialog>`,
  );
  await mountRoot(page, "modal");
  await page.locator("#open").focus();
  await press(page, "Enter");
  await expect.poll(() => isOpen(page, "m")).toBe(true);
  // A sample behind the modal is built again, after the modal opened, with its `open` attribute: shown in place.
  await page.evaluate(() => {
    const sample = document.getElementById("sample") as HTMLDialogElement;
    const copy = sample.cloneNode(true) as HTMLDialogElement;
    copy.setAttribute("open", "");
    sample.replaceWith(copy);
  });
  expect(await isOpen(page, "sample")).toBe(true);
  await press(page, "Escape");
  await expect.poll(() => isOpen(page, "m")).toBe(false);
  expect(await isOpen(page, "sample")).toBe(true);
  expect(await active(page)).toBe("open");
  expect(errors).toEqual([]);
});

test("the page and what is fixed to the window stay in place where the scrollbar takes room", async ({
  playwright,
  browserName,
  baseURL,
}) => {
  test.skip(browserName !== "chromium", "Only Chromium can be started with scrollbars that take room.");
  const browser = await playwright.chromium.launch({ ignoreDefaultArgs: ["--hide-scrollbars"] });
  const page = await browser.newPage({ ...(baseURL ? { baseURL } : {}), viewport: { width: 900, height: 600 } });
  try {
    await overlayPage(
      page,
      [CSS.all, ...["navbar", "toolbar", "sheet"].map((name) => `/packages/css/dist/components/${name}.css`)],
      `<main style="block-size: 3000px"><p data-stays>Text</p></main>
      <nav class="navbar navbar-fixed" data-stays aria-label="Main">A</nav>
      <div class="toolbar toolbar-fixed" data-stays role="toolbar" aria-label="B"><button class="btn">B</button></div>
      ${["modal", "drawer", "sheet"].map((name) => `<dialog class="${name}" id="${name}" aria-label="${name}"><button class="btn">x</button></dialog>`).join("")}`,
    );
    await mountRoot(page, "modal", "drawer");
    await page.evaluate(async () => {
      const { sheet } = await import("@abgin/ui/sheet");
      sheet.mount(document);
    });
    expect(await page.evaluate(() => innerWidth - document.documentElement.clientWidth)).toBeGreaterThan(5);
    const places = () =>
      page.locator("[data-stays]").evaluateAll((all) =>
        all.map((el) => {
          const { left, width } = el.getBoundingClientRect();
          return [Math.round(left), Math.round(width)];
        }),
      );
    for (const dir of ["ltr", "rtl"]) {
      await page.evaluate((value) => {
        document.documentElement.dir = value;
      }, dir);
      const before = await places();
      for (const name of ["modal", "drawer", "sheet"]) {
        await page.evaluate((id) => {
          (document.getElementById(id) as HTMLDialogElement).showModal();
        }, name);
        expect(await places(), `${name}, ${dir}`).toEqual(before);
        await page.keyboard.press("Escape");
        await expect.poll(() => isOpen(page, name)).toBe(false);
      }
    }
  } finally {
    await browser.close();
  }
});
