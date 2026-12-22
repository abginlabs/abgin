// The toggle's motion (COMPONENT_STANDARD.md section 5.1, D-109): what the stylesheet does alone, and what @abgin/ui/toggle
// adds. A tap flips it once, a quick second tap turns the knob around without losing its speed, a drag follows the finger and
// lands where you let go, a flick decides early, and the script hands the knob back to the stylesheet when it rests.

import { expect, test, type Page } from "@playwright/test";
import { CSS, open, pageErrors } from "./helpers.ts";

const markup = (design = "standard", dir = "ltr", attributes = ""): string => `
  <div data-design="${design}" dir="${dir}" style="padding: 2rem">
    <label class="field-inline"><input class="toggle toggle-lg" id="t" type="checkbox" role="switch" switch ${attributes}><span class="field-label">Mail me</span></label>
  </div>`;

interface Knob {
  /** Inline offset of the knob from its start, in CSS px (negative in right-to-left pages). */
  x: number;
  width: number;
  height: number;
  scale: string;
  shadow: string;
}

const knob = (page: Page): Promise<Knob> =>
  page.evaluate(() => {
    const style = getComputedStyle(document.getElementById("t")!, "::before");
    return {
      x: Number.parseFloat(style.translate) || 0,
      width: Number.parseFloat(style.width),
      height: Number.parseFloat(style.height),
      scale: style.scale,
      shadow: style.boxShadow,
    };
  });

/** Where the toggle is, and how far its knob travels. */
const box = (page: Page): Promise<{ x: number; y: number; width: number; height: number; travel: number }> =>
  page.evaluate(() => {
    const r = document.getElementById("t")!.getBoundingClientRect();
    return { x: r.x, y: r.y, width: r.width, height: r.height, travel: r.width - r.height };
  });

/** Counts `input` and `change` events from now on. */
const countEvents = (page: Page): Promise<void> =>
  page.evaluate(() => {
    const w = window as unknown as { events: string[] };
    w.events = [];
    for (const type of ["input", "change"])
      document.getElementById("t")!.addEventListener(type, () => w.events.push(type));
  });
const events = (page: Page): Promise<string[]> =>
  page.evaluate(() => (window as unknown as { events: string[] }).events);

const mount = (page: Page): Promise<void> =>
  page.evaluate(async () => {
    const { toggle } = await import("@abgin/ui/toggle");
    toggle.mount(document.getElementById("t") as HTMLInputElement);
  });

/** Waits until the script has handed the knob back to the stylesheet. */
const rested = (page: Page): Promise<void> =>
  expect
    .poll(() =>
      page.evaluate(() => {
        const t = document.getElementById("t")!;
        return [t.getAttribute("data-abgin-toggle"), t.getAttribute("style")];
      }),
    )
    .toEqual([null, null]);

const nextFrame = (page: Page): Promise<void> =>
  page.evaluate(
    () =>
      new Promise<void>((done) =>
        requestAnimationFrame(() => {
          done();
        }),
      ),
  );

test.describe("without the script", () => {
  test("the knob slides to the end, and stretches toward the other end while pressed", async ({ page }) => {
    await open(page, [CSS.all], `<style>*::before { transition: none !important }</style>${markup()}`);
    const b = await box(page);
    const off = await knob(page);
    expect(off.x).toBe(0);
    expect(off.width).toBeCloseTo(off.height, 1);

    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await page.mouse.down();
    const held = await knob(page);
    expect(held.width).toBeCloseTo(off.height * 1.3, 0);
    await page.mouse.up();
    const on = await knob(page);
    expect(await page.locator("#t").isChecked()).toBe(true);
    expect(on.x).toBeCloseTo(b.travel, 0);
    expect(on.width).toBeCloseTo(on.height, 1);

    // Held while on, it grows back toward "off", and its far edge stays put.
    await page.mouse.down();
    const back = await knob(page);
    expect(back.x + back.width).toBeCloseTo(on.x + on.width, 0);
    await page.mouse.up();
  });

  test("with reduced motion the knob does not stretch", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await open(page, [CSS.all], markup());
    const b = await box(page);
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await page.mouse.down();
    const held = await knob(page);
    expect(held.width).toBeCloseTo(held.height, 1);
    await page.mouse.up();
  });
});

test.describe("with @abgin/ui/toggle", () => {
  test("a tap flips it once, and the stylesheet has the knob again when it rests", async ({ page }) => {
    const errors = pageErrors(page);
    await open(page, [CSS.all], markup());
    await mount(page);
    await countEvents(page);
    await page.locator("#t").click();
    expect(await page.locator("#t").isChecked()).toBe(true);
    await rested(page);
    expect(await events(page)).toEqual(["input", "change"]);
    expect((await knob(page)).x).toBeCloseTo((await box(page)).travel, 0);
    // A label, the keyboard, and a programmatic change still work.
    await page.locator(".field-label").click();
    expect(await page.locator("#t").isChecked()).toBe(false);
    await page.locator("#t").focus();
    await page.keyboard.press("Space");
    expect(await page.locator("#t").isChecked()).toBe(true);
    await rested(page);
    await page.evaluate(() => {
      (document.getElementById("t") as HTMLInputElement).checked = false;
    });
    await expect.poll(async () => (await knob(page)).x).toBe(0);
    expect(errors).toEqual([]);
  });

  test("flipped again mid-way, the knob keeps its speed before it turns around", async ({ page }) => {
    await open(page, [CSS.all], markup());
    await mount(page);
    const b = await box(page);
    const path = await page.evaluate(
      async ({ x, y }) => {
        const t = document.getElementById("t") as HTMLInputElement;
        const at = (): number => Number.parseFloat(getComputedStyle(t, "::before").translate) || 0;
        // The frames come one 60th of a second apart, as on an idle machine: a busy one runs them late and far apart, and
        // the knob can go out and back between two of them, so the test would miss the way it kept going.
        let now = performance.now();
        const queue = new Map<number, FrameRequestCallback>();
        let next = 0;
        performance.now = (): number => now;
        window.requestAnimationFrame = (callback: FrameRequestCallback): number => (queue.set(++next, callback), next);
        window.cancelAnimationFrame = (handle: number): void => void queue.delete(handle);
        const frame = async (): Promise<void> => {
          now += 1000 / 60;
          const due = [...queue.values()];
          queue.clear();
          for (const callback of due) callback(now);
          await Promise.resolve();
        };
        const click = (): void => {
          const init = { bubbles: true, clientX: x, clientY: y, pointerId: 1, isPrimary: true, button: 0 };
          t.dispatchEvent(new PointerEvent("pointerdown", init));
          t.dispatchEvent(new PointerEvent("pointerup", init));
          t.click();
        };
        click();
        const before: number[] = [];
        for (let i = 0; i < 4; i++) {
          await frame();
          before.push(at());
        }
        click();
        const after: number[] = [];
        for (let i = 0; i < 40; i++) {
          await frame();
          after.push(at());
        }
        return { before, after, checked: t.checked };
      },
      { x: b.x + b.width / 2, y: b.y + b.height / 2 },
    );
    const turn = path.before[path.before.length - 1] ?? 0;
    expect(path.checked).toBe(false);
    expect(turn).toBeGreaterThan(0);
    // It went on a little further before it came back: it kept its speed.
    expect(Math.max(...path.after)).toBeGreaterThan(turn + 0.5);
    // No jump anywhere.
    const steps = [turn, ...path.after].slice(1).map((x, i) => Math.abs(x - ([turn, ...path.after][i] ?? 0)));
    expect(Math.max(...steps)).toBeLessThan(b.travel / 3);
    expect(path.after[path.after.length - 1]).toBeCloseTo(0, 0);
  });

  test("dragged, the knob follows the finger, stays in the track, and lands where you let go", async ({ page }) => {
    await open(page, [CSS.all], markup());
    await mount(page);
    await countEvents(page);
    const b = await box(page);
    const y = b.y + b.height / 2;
    const start = b.x + b.height / 2;

    await page.mouse.move(start, y);
    await page.mouse.down();
    await page.mouse.move(start + b.travel * 0.4, y, { steps: 6 });
    await nextFrame(page);
    expect((await knob(page)).x).toBeGreaterThan(b.travel * 0.2);
    expect(await page.locator("#t").getAttribute("data-abgin-toggle")).toContain("dragging");
    // Far past the end it stops at the edge, give or take a little rubber band.
    await page.mouse.move(start + b.travel * 3, y, { steps: 6 });
    await nextFrame(page);
    expect((await knob(page)).x).toBeLessThan(b.travel * 1.1);
    await page.mouse.move(start + b.travel * 0.7, y, { steps: 6 });
    await page.waitForTimeout(120); // a slow release: where you let go decides
    await page.mouse.up();
    expect(await page.locator("#t").isChecked()).toBe(true);
    await rested(page);
    expect(await page.locator("#t").isChecked()).toBe(true);
    expect(await events(page)).toEqual(["input", "change"]);

    // Short of the middle on the way back: it stays on, and nothing fires.
    await page.mouse.move(b.x + b.width - b.height / 2, y);
    await page.mouse.down();
    await page.mouse.move(b.x + b.width - b.height / 2 - b.travel * 0.3, y, { steps: 6 });
    await page.waitForTimeout(120);
    await page.mouse.up();
    await rested(page);
    expect(await page.locator("#t").isChecked()).toBe(true);
    expect(await events(page)).toEqual(["input", "change"]);
  });

  test("a flick decides before the middle", async ({ page }) => {
    await open(page, [CSS.all], markup());
    await mount(page);
    // Firefox can deliver queued mouse moves hundreds of ms late, and a pause before release rightly reads as a stop.
    await page.evaluate(async () => {
      const r = document.getElementById("t")!.getBoundingClientRect();
      const y = r.y + r.height / 2;
      const start = r.x + r.height / 2;
      const travel = r.width - r.height;
      const send = (type: string, x: number, buttons: number): void => {
        const target = document.elementFromPoint(x, y)!;
        target.dispatchEvent(
          new PointerEvent(type, {
            pointerId: 1,
            pointerType: "mouse",
            isPrimary: true,
            button: 0,
            buttons,
            clientX: x,
            clientY: y,
            bubbles: true,
            composed: true,
            cancelable: true,
          }),
        );
      };
      send("pointerdown", start, 1);
      for (const share of [0.1, 0.2, 0.3, 0.4]) {
        await new Promise((done) => setTimeout(done, 8));
        send("pointermove", start + travel * share, 1);
      }
      send("pointerup", start + travel * 0.4, 0);
    });
    await rested(page);
    expect(await page.locator("#t").isChecked()).toBe(true);
  });

  test("right to left: the knob moves left, and a drag to the left turns it on", async ({ page }) => {
    await open(page, [CSS.all], markup("standard", "rtl"));
    await mount(page);
    const b = await box(page);
    const y = b.y + b.height / 2;
    const start = b.x + b.width - b.height / 2;
    await page.mouse.move(start, y);
    await page.mouse.down();
    await page.mouse.move(start - b.travel * 0.8, y, { steps: 8 });
    await page.waitForTimeout(120);
    await page.mouse.up();
    await rested(page);
    expect(await page.locator("#t").isChecked()).toBe(true);
    expect((await knob(page)).x).toBeCloseTo(-b.travel, 0);
  });

  test("with reduced motion the knob jumps, and a drag still follows the finger", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await open(page, [CSS.all], markup());
    await mount(page);
    await page.locator("#t").click();
    await rested(page);
    expect((await knob(page)).x).toBeCloseTo((await box(page)).travel, 0);
    const b = await box(page);
    const y = b.y + b.height / 2;
    const start = b.x + b.width - b.height / 2;
    await page.mouse.move(start, y);
    await page.mouse.down();
    await page.mouse.move(start - b.travel * 0.5, y, { steps: 4 });
    const held = await knob(page);
    expect(held.x).toBeLessThan(b.travel * 0.8);
    expect(held.width).toBeCloseTo(held.height, 1);
    await page.mouse.move(start - b.travel, y, { steps: 4 });
    await page.waitForTimeout(120);
    await page.mouse.up();
    await rested(page);
    expect(await page.locator("#t").isChecked()).toBe(false);
  });

  test("in glass the held knob is a lens; in standard it stays solid", async ({ page }) => {
    await open(
      page,
      [CSS.all],
      `<style>*::before { transition: none !important }</style>${markup("glass")}${markup("standard").replace('id="t"', 'id="s"')}`,
    );
    await mount(page);
    const b = await box(page);
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await page.mouse.down();
    const lens = await knob(page);
    expect(lens.shadow).not.toBe("none");
    // The toggle's lens grows past the track (--ab-toggle-lens-scale), so it shows around a thumb.
    expect(Number.parseFloat(lens.scale)).toBeCloseTo(1.4, 2);
    expect(lens.height * 1.4).toBeGreaterThan(b.height);
    await page.mouse.up();
    await rested(page);
    expect((await knob(page)).shadow).toBe("none");

    // Let go outside the toggle: the lens goes away and nothing flips, as with a native control.
    const checked = await page.locator("#t").isChecked();
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await page.mouse.down();
    await page.mouse.move(b.x + b.width / 2, b.y + b.height * 6, { steps: 4 });
    await page.mouse.up();
    await rested(page);
    expect((await knob(page)).shadow).toBe("none");
    expect(await page.locator("#t").isChecked()).toBe(checked);

    const s = await page.locator("#s").boundingBox();
    await page.mouse.move(s!.x + s!.width / 2, s!.y + s!.height / 2);
    await page.mouse.down();
    const solid = await page.evaluate(() => {
      const style = getComputedStyle(document.getElementById("s")!, "::before");
      return [style.boxShadow, style.scale];
    });
    expect(solid[0]).toBe("none");
    expect(["none", "1"]).toContain(solid[1]);
    await page.mouse.up();
  });

  test("a disabled toggle does not move, and unmounting leaves nothing behind", async ({ page }) => {
    await open(page, [CSS.all], markup("standard", "ltr", "disabled"));
    await mount(page);
    const b = await box(page);
    await page.mouse.move(b.x + b.height / 2, b.y + b.height / 2);
    await page.mouse.down();
    await page.mouse.move(b.x + b.width, b.y + b.height / 2, { steps: 6 });
    await page.mouse.up();
    expect(await page.locator("#t").isChecked()).toBe(false);
    expect(await page.locator("#t").getAttribute("data-abgin-toggle")).toBeNull();

    await page.evaluate(() => {
      (document.getElementById("t") as HTMLInputElement).disabled = false;
    });
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await page.mouse.down();
    expect(await page.locator("#t").getAttribute("data-abgin-toggle")).toContain("pressed");
    await page.evaluate(async () => {
      const { toggle } = await import("@abgin/ui/toggle");
      toggle.unmount(document.getElementById("t") as HTMLInputElement);
    });
    await page.mouse.up();
    expect(
      await page.evaluate(() => {
        const t = document.getElementById("t")!;
        return [t.getAttribute("data-abgin-toggle"), t.getAttribute("style")];
      }),
    ).toEqual([null, null]);
  });
});

test("toggle-icons marks the knob: a cross when off, a check when on, or marks of your own", async ({ page }) => {
  await open(
    page,
    [CSS.all],
    `<div style="padding: 2rem">
       <label class="field-inline"><input class="toggle toggle-icons" id="t" type="checkbox" role="switch" switch><span class="field-label">Wi-Fi</span></label>
       <label class="field-inline"><input class="toggle toggle-icons" id="m" type="checkbox" role="switch" switch checked
         style='--ab-toggle-icon-off: "☀"; --ab-toggle-icon-on: "☾"'><span class="field-label">Dark</span></label>
     </div>`,
  );
  const mark = (id: string): Promise<{ content: string; color: string; knob: string }> =>
    page.evaluate((id) => {
      const style = getComputedStyle(document.getElementById(id)!, "::before");
      return { content: style.content, color: style.color, knob: style.backgroundColor };
    }, id);
  const off = await mark("t");
  expect(off.content).toContain("✕");
  // The mark is drawn in another color than the knob, so it shows.
  expect(off.color).not.toBe(off.knob);
  await page.locator("#t").check();
  expect((await mark("t")).content).toContain("✓");
  expect((await mark("m")).content).toContain("☾");
  await page.locator("#m").uncheck();
  expect((await mark("m")).content).toContain("☀");
  // The mark is a drawing: a screen reader hears the switch and its label only.
  await expect(page.locator("#t")).toHaveAccessibleName("Wi-Fi");
});
