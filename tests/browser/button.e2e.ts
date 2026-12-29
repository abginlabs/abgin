// Button and chip (docs/components/button.md, chip.md): the end bead, and the color of hover. The bead is a round
// badge that holds the trailing icon and hugs the round end of a pill, in both directions. Hover mixes the text color
// into the fill in oklab, so the fill keeps the hue of its color: in oklch a pale color took the hue of the text.

import { expect, test, type Page } from "@playwright/test";
import { CSS, open, pageErrors } from "./helpers.ts";

const SHEETS = [CSS.all, "/packages/css/dist/components/chip.css"];
const ARROW = `<svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>`;
const COLORS = ["primary", "secondary", "accent", "info", "success", "warning", "error"];

/** The hue of a color, in degrees, from its oklab a and b (Chrome calls the hue of a pale color "none" in oklch). */
const hueOf = (page: Page, color: string): Promise<number> =>
  page.evaluate((c) => {
    const probe = document.createElement("i");
    probe.style.color = `oklab(from ${c} l a b)`;
    document.body.append(probe);
    const [, a = "", b = ""] = /oklab\(\S+ (\S+) ([^\s)]+)/.exec(getComputedStyle(probe).color) ?? [];
    probe.remove();
    return ((Math.atan2(Number(b), Number(a)) * 180) / Math.PI + 360) % 360;
  }, color);
/** A color as the page computes it, to compare two colors written in different ways. */
const computed = (page: Page, color: string): Promise<string> =>
  page.evaluate((c) => {
    const probe = document.createElement("i");
    probe.style.color = c;
    document.body.append(probe);
    const value = getComputedStyle(probe).color;
    probe.remove();
    return value;
  }, color);
const turn = (a: number, b: number): number => Math.abs(((a - b + 540) % 360) - 180);

test.describe("end bead", () => {
  for (const dir of ["ltr", "rtl"])
    test(`a round badge at the end of a pill, close to its round end, ${dir}`, async ({ page }) => {
      const errors = pageErrors(page);
      await open(
        page,
        SHEETS,
        `<div dir="${dir}" style="padding:20px"><a class="btn btn-primary" href="#next" id="b">Continue lesson<span class="btn-bead" aria-hidden="true" id="bead">${ARROW}</span></a></div>`,
      );
      const m = await page.locator("#b").evaluate((button) => {
        const bead = button.querySelector(".btn-bead") as HTMLElement;
        const b = button.getBoundingClientRect();
        const d = bead.getBoundingClientRect();
        const s = getComputedStyle(button);
        return {
          bead: [d.width, d.height] as const,
          height: b.height,
          space: (() => {
            const probe = document.createElement("i");
            probe.style.cssText = "position:absolute;inline-size:var(--ab-space)";
            button.append(probe);
            const width = probe.getBoundingClientRect().width;
            probe.remove();
            return width;
          })(),
          border: Number.parseFloat(s.borderTopWidth),
          end: getComputedStyle(button).direction === "rtl" ? d.left - b.left : b.right - d.right,
          start: getComputedStyle(button).direction === "rtl" ? b.right - d.right : d.left - b.left,
          middle: [d.top + d.height / 2, b.top + b.height / 2] as const,
        };
      });
      expect(m.bead[0]).toBeCloseTo(m.bead[1], 1);
      expect(m.bead[0]).toBeCloseTo(m.height - 2 * m.space, 0);
      // It sits at the end, a space and a half from the edge, and is centered.
      expect(m.end).toBeCloseTo(1.5 * m.space + m.border, 0);
      expect(m.start).toBeGreaterThan(m.bead[0]);
      expect(m.middle[0]).toBeCloseTo(m.middle[1], 0);
      await expect(page.getByRole("link", { name: "Continue lesson" })).toBeVisible();
      expect(errors).toEqual([]);
    });

  test("a faint circle of the text color in every look, and the spinner takes its place while busy", async ({
    page,
  }) => {
    await open(
      page,
      SHEETS,
      `<button type="button" class="btn btn-primary" id="solid">Go<span class="btn-bead" aria-hidden="true">${ARROW}</span></button>
       <button type="button" class="btn btn-primary btn-outline" id="outline">Go<span class="btn-bead" aria-hidden="true">${ARROW}</span></button>
       <button type="button" class="btn btn-primary" aria-busy="true" id="busy">Go<span class="btn-bead" aria-hidden="true">${ARROW}</span></button>`,
    );
    for (const id of ["solid", "outline"]) {
      const [fill, text] = await page
        .locator(`#${id}`)
        .evaluate((button) => [
          getComputedStyle(button.querySelector(".btn-bead") as Element).backgroundColor,
          getComputedStyle(button).color,
        ]);
      expect(await computed(page, fill), id).toBe(
        await computed(page, `color-mix(in oklab, ${text} 16%, transparent)`),
      );
    }
    await expect(page.locator("#busy .btn-bead")).toHaveCSS("opacity", "0");
  });
});

/**
 * Hovers each element of `ids` and checks its fill keeps the hue of its color. The text mixed in may pull it a few
 * degrees, but the fill stays much nearer its own hue than the text's: mixed in oklch, a pale fill took the text's.
 */
async function keepsHue(page: Page, ids: readonly string[]): Promise<void> {
  for (const color of ids) {
    const own = await hueOf(page, `var(--ab-color-${color})`);
    await page.locator(`#${color}`).hover();
    const [fill, text] = await page
      .locator(`#${color}`)
      .evaluate((el) => [getComputedStyle(el).backgroundColor, getComputedStyle(el).color]);
    const hue = await hueOf(page, fill);
    expect(turn(hue, own), `${color}: ${fill}`).toBeLessThan(12);
    const ink = await page.evaluate((c) => {
      const probe = document.createElement("i");
      probe.style.color = `oklch(from ${c} l c h)`;
      document.body.append(probe);
      const chroma = Number(/oklch\(\S+ (\S+)/.exec(getComputedStyle(probe).color)?.[1]);
      probe.remove();
      return chroma;
    }, text);
    // Where the text has a hue of its own, far from the color's, the fill stays nearer the color's.
    const inkHue = await hueOf(page, text);
    if (ink > 0.03 && turn(inkHue, own) > 20)
      expect(turn(hue, own), `${color}: nearer its own hue than its text's`).toBeLessThan(turn(hue, inkHue));
  }
}

test.describe("hover", () => {
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
  });

  for (const look of ["", "btn-soft", "btn-outline", "btn-ghost"])
    test(`keeps the hue of the button's color: ${look || "solid"}`, async ({ page }) => {
      await open(
        page,
        SHEETS,
        COLORS.map((c) => `<button type="button" class="btn ${look} btn-${c}" id="${c}">${c}</button>`).join(""),
      );
      await keepsHue(page, COLORS);
    });

  test("a pale fill only darkens on hover: it takes on none of the color of the text", async ({ page }) => {
    // A pale yellow under deep blue text. Mixed in oklch, the hover shade turned it toward the blue: its hue moved and
    // it grew more colorful than it was. Mixed in oklab it only darkens, toward gray.
    const pale = "oklch(0.97 0.015 90)";
    const ink = "oklch(0.35 0.12 265)";
    await open(
      page,
      SHEETS,
      `<button type="button" class="btn" id="button" style="--ab-btn-bg:${pale};--ab-btn-fg:${ink}">Save</button>
       <button type="button" class="chip" id="chip" style="--ab-chip-fill:${pale};--ab-color-base-content:${ink}">Unread</button>`,
    );
    const chroma = (id: string): Promise<number> =>
      page.locator(`#${id}`).evaluate((el) => {
        const probe = document.createElement("i");
        probe.style.color = `oklch(from ${getComputedStyle(el).backgroundColor} l c h)`;
        document.body.append(probe);
        const c = Number(/oklch\(\S+ (\S+)/.exec(getComputedStyle(probe).color)?.[1]);
        probe.remove();
        return c;
      });
    for (const id of ["button", "chip"]) {
      const rest = await chroma(id);
      expect(rest, `${id} at rest`).toBeCloseTo(0.015, 3);
      await page.locator(`#${id}`).hover();
      expect(await chroma(id), `${id} on hover`).toBeLessThanOrEqual(rest);
    }
  });

  test("keeps the hue of a chip's color", async ({ page }) => {
    await open(
      page,
      SHEETS,
      COLORS.map(
        (c) => `<button type="button" class="chip chip-${c}" aria-pressed="true" id="${c}">${c}</button>`,
      ).join(""),
    );
    await keepsHue(page, COLORS);
  });
});

test("a press at the very edge of a wide button counts, though the button shrinks under it", async ({ page }) => {
  await open(
    page,
    [CSS.standard],
    `<button type="button" class="btn" style="inline-size: 400px; margin: 40px">Save</button>`,
  );
  const button = page.locator(".btn");
  await button.evaluate((el) => {
    el.addEventListener("click", () => {
      el.dataset["pressed"] = "";
    });
  });
  const box = (await button.boundingBox())!;
  await page.mouse.move(box.x + 1.5, box.y + box.height / 2);
  await page.mouse.down();
  await expect.poll(async () => (await button.boundingBox())!.width).toBeLessThan(396);
  await page.mouse.up();
  await expect(button).toHaveAttribute("data-pressed");
});
