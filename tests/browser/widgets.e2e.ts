// Widgets (docs/widgets/README.md, @abgin/widgets): the parent and the analog clock. The clock shows the time of its
// zone in the language of the page, all widgets share one timer that rests when nothing is seen, a widget that comes
// later starts by itself, one that leaves cleans up, and the words stay readable in every style, color and gradient.
// The widgets without a script are in widgets-static.e2e.ts.

import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";
import type { AnalogClock } from "@abgin/widgets/analog-clock";
import type { Widget } from "@abgin/widgets";
import { CSS, open, pageErrors } from "./helpers.ts";
import { inStyle, STYLES, THEMES, wordContrast } from "./readable.ts";

const DIST = "/packages/widgets/dist";
const MATERIALS = ["glass", "clay", "jelly", "skeuo", "neumorphism"].map((name) => `${DIST}/materials/${name}.css`);
const SHEETS = [`${DIST}/base.css`, ...MATERIALS, `${DIST}/analog-clock.css`];
const NOW = new Date("2027-03-01T10:08:20Z");

interface Options {
  readonly attributes?: string;
  readonly classes?: string;
  readonly width?: string;
  readonly second?: boolean;
}
const CLOCK = ({ attributes = "", classes = "widget-m", width = "24rem", second = true }: Options = {}): string =>
  `<div style="inline-size: ${width}"><article class="card widget ${classes} widget-analog-clock" data-surface="bar" ${attributes}>
    <div class="widget-body">
      <h3 class="widget-title">Tehran</h3>
      <div class="widget-dial" role="img" aria-label="Clock">
        <i class="widget-hand widget-hand-hour"></i>
        <i class="widget-hand widget-hand-minute"></i>
        ${second ? '<i class="widget-hand widget-hand-second"></i>' : ""}
      </div>
      <p class="widget-value widget-from-m"></p>
      <p class="widget-note widget-from-m"></p>
    </div>
  </article></div>`;

/** Starts the clocks, and waits until the browser has told them which of them are on the screen: a widget ticks only
    while it is seen, and a test that turns the clock on before that finds it standing still. */
const run = (page: Page): Promise<void> =>
  page.evaluate(async () => {
    const { start } = await import("@abgin/widgets");
    const { analogClock } = await import("@abgin/widgets/analog-clock");
    start(analogClock);
    // An observer made after theirs hears of the screen after them.
    await new Promise<void>((seen) => {
      const last = new IntersectionObserver(() => {
        last.disconnect();
        seen();
      });
      last.observe(document.body);
    });
  });
/** Where a hand points, in degrees from twelve. */
const angle = (hand: Locator): Promise<number> =>
  hand.evaluate((el) => {
    for (const animation of el.getAnimations()) animation.finish();
    return Math.round((parseFloat(getComputedStyle(el).rotate) % 360) * 10) / 10;
  });
const hands = async (clock: Locator): Promise<number[]> => [
  await angle(clock.locator(".widget-hand-hour")),
  await angle(clock.locator(".widget-hand-minute")),
  await angle(clock.locator(".widget-hand-second")),
];
/** The seconds of the day the clock shows. */
const shown = (clock: Locator): Promise<number> =>
  clock.locator(".widget-dial").evaluate((el) => Number(el.style.getPropertyValue("--ab-clock-time")));

test.describe("analog clock", () => {
  test.beforeEach(async ({ page }) => {
    await page.clock.install({ time: NOW.getTime() - 60_000 });
    await page.clock.pauseAt(NOW);
  });

  test("turns its hands to the time of its zone, and goes on every second", async ({ page }) => {
    const errors = pageErrors(page);
    await open(page, [CSS.all, ...SHEETS], CLOCK({ attributes: 'data-time-zone="Asia/Tehran"' }));
    const clock = page.locator(".widget");
    // Without the script it rests at ten past ten.
    expect(await hands(clock)).toEqual([305, 60, 0]);
    await run(page);
    // 13:38:20 in Tehran.
    expect(await hands(clock)).toEqual([49.2, 230, 120]);
    await expect(clock.locator(".widget-value")).toHaveText("1:38PM");
    await expect(clock.locator(".widget-note")).toHaveText("Monday, Mar 1");
    await expect(clock.locator(".widget-dial")).toHaveAttribute("aria-label", /^1:38\sPM$/);
    await page.clock.runFor(1010);
    expect((await hands(clock))[2]).toBe(126);
    await page.clock.runFor(39_000);
    await expect(clock.locator(".widget-value")).toHaveText("1:39PM");
    expect(errors).toEqual([]);
  });

  test("keeps turning forward past midnight, and marks the night", async ({ page }) => {
    await page.clock.pauseAt(new Date("2027-03-01T23:59:58Z"));
    await open(page, [CSS.all, ...SHEETS], CLOCK({ attributes: 'data-time-zone="UTC"' }));
    await run(page);
    const clock = page.locator(".widget");
    expect(await shown(clock)).toBe(86_398);
    await expect(clock).toHaveAttribute("data-night", "");
    await page.clock.runFor(3010);
    expect(await shown(clock)).toBe(86_401);
    await expect(clock.locator(".widget-note")).toHaveText("Tuesday, Mar 2");
    await page.clock.fastForward("08:00:00");
    await expect(clock).not.toHaveAttribute("data-night");
  });

  test("writes its numbers in the language of the page, and begins again when an option changes", async ({ page }) => {
    await open(page, [CSS.all, ...SHEETS], CLOCK({ attributes: 'lang="fa" data-time-zone="UTC" data-face="numbers"' }));
    await run(page);
    const clock = page.locator(".widget");
    const numbers = clock.locator(".widget-dial-numbers b");
    await expect(numbers).toHaveText(["۱", "۲", "۳", "۴", "۵", "۶", "۷", "۸", "۹", "۱۰", "۱۱", "۱۲"]);
    await expect(clock.locator(".widget-value")).toHaveText("۱۰:۰۸");
    await clock.evaluate((el) => {
      el.dataset["face"] = "roman";
      el.dataset["timeZone"] = "Asia/Tokyo";
    });
    await expect(numbers).toHaveText(["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"]);
    await expect(clock.locator(".widget-value")).toHaveText("۱۹:۰۸");
  });

  test("moves once a minute without a second hand", async ({ page }) => {
    await open(page, [CSS.all, ...SHEETS], CLOCK({ attributes: 'data-time-zone="UTC"', second: false }));
    await run(page);
    const clock = page.locator(".widget");
    const before = await shown(clock);
    await page.clock.runFor(30_000);
    expect(await shown(clock)).toBe(before);
    await page.clock.runFor(11_000);
    expect(await shown(clock)).toBe(10 * 3600 + 9 * 60);
  });

  test("does not move its hands with reduced motion, it sets them", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await open(page, [CSS.all, ...SHEETS], CLOCK());
    await run(page);
    await page.clock.runFor(2020);
    const hand = page.locator(".widget-hand-second");
    expect(await hand.evaluate((el) => getComputedStyle(el).transitionDuration)).toBe("0s");
  });

  test("fits every size, and shows more in a bigger one", async ({ page }) => {
    const box = (id: string, size: string): string =>
      `<div id="${id}" style="${size}">${CLOCK({ classes: "", width: "100%" })}</div>`;
    await open(
      page,
      [CSS.all, ...SHEETS],
      `<style>#s > div, #m > div, #l > div { block-size: 100% }</style>` +
        box("s", "inline-size: 10rem; block-size: 10rem") +
        box("m", "inline-size: 20rem; block-size: 10rem") +
        box("l", "inline-size: 20rem; block-size: 20rem"),
    );
    await run(page);
    for (const id of ["s", "m", "l"]) {
      const body = page.locator(`#${id} .widget-body`);
      expect(
        await body.evaluate((el) => [el.scrollWidth - el.clientWidth, el.scrollHeight - el.clientHeight]),
        id,
      ).toEqual([0, 0]);
      const dial = (await page.locator(`#${id} .widget-dial`).boundingBox())!;
      expect(Math.abs(dial.width - dial.height), id).toBeLessThan(0.5);
      await expect(page.locator(`#${id} .widget-value`)).toBeVisible({ visible: id !== "s" });
    }
    // Axe waits on timers of its own.
    await page.clock.resume();
    const results = await new AxeBuilder({ page }).include("#s").include("#m").include("#l").analyze();
    expect(results.violations.map(({ id }) => id)).toEqual([]);
  });
});

test.describe("the parent of every widget", () => {
  test.beforeEach(async ({ page }) => {
    await page.clock.install({ time: NOW.getTime() - 60_000 });
    await page.clock.pauseAt(NOW);
  });

  test("starts a widget that comes later, and stops one that leaves", async ({ page }) => {
    await open(page, [CSS.all, ...SHEETS], `<main></main>`);
    await run(page);
    const html = CLOCK({ attributes: 'data-time-zone="UTC" data-face="numbers"' });
    await page.locator("main").evaluate((el, markup) => {
      el.innerHTML = markup;
    }, html);
    const clock = page.locator(".widget");
    await expect(clock.locator(".widget-value")).toHaveText("10:08AM");
    // No longer this widget, and then again: nothing is left behind, nothing is doubled.
    await clock.evaluate((el) => {
      el.classList.remove("widget-analog-clock");
    });
    await expect(clock.locator(".widget-dial-numbers")).toHaveCount(0);
    await clock.evaluate((el) => {
      el.classList.add("widget-analog-clock");
    });
    await expect(clock.locator(".widget-dial-numbers")).toHaveCount(1);
    const after = await page.evaluate(async () => {
      const dial = document.querySelector<HTMLElement>(".widget-dial")!;
      document.querySelector("main")!.replaceChildren();
      await Promise.resolve();
      return dial.querySelectorAll(".widget-dial-numbers").length;
    });
    expect(after).toBe(0);
  });

  test("shares one timer, and rests when no widget is seen", async ({ page }) => {
    await open(page, [CSS.all, ...SHEETS], CLOCK().repeat(3) + `<div style="block-size: 300vh"></div>${CLOCK()}`);
    await page.evaluate(() => {
      const real = window.setTimeout.bind(window);
      const count = { timers: 0 };
      Object.assign(window, { count });
      window.setTimeout = ((...a: Parameters<typeof real>) => {
        count.timers += 1;
        return real(...a);
      }) as typeof real;
    });
    const timers = (): Promise<number> =>
      page.evaluate(() => {
        const { count } = window as unknown as { count: { timers: number } };
        const { timers: seen } = count;
        count.timers = 0;
        return seen;
      });
    await run(page);
    const far = page.locator(".widget").last();
    const start = await shown(far);
    // The first look of the browser at what is on the screen.
    await expect.poll(timers).toBe(0);
    await page.clock.runFor(3010);
    expect(await timers()).toBe(3);
    // Out of sight: it stands still, and is right again as soon as it is seen.
    expect(await shown(far)).toBe(start);
    await far.scrollIntoViewIfNeeded();
    await expect.poll(() => shown(far)).toBe(start + 3);
    await page.evaluate(() => {
      document.body.replaceChildren();
    });
    await timers();
    await page.clock.runFor(5000);
    expect(await timers()).toBe(0);
  });

  test("runs a widget of an app's own, and a changed copy in place of ours", async ({ page }) => {
    await open(
      page,
      [CSS.all, ...SHEETS],
      CLOCK({ attributes: 'id="fixed"' }) +
        CLOCK({ attributes: 'id="wrong" data-time-zone="Nowhere/Land"' }) +
        CLOCK({ attributes: 'id="ours" data-time-zone="UTC"' }) +
        `<p class="widget-seconds"></p>`,
    );
    await page.evaluate(async () => {
      const { start } = await import("@abgin/widgets");
      const { analogClock } = await import("@abgin/widgets/analog-clock");
      // Read in the page: from outside, Firefox shows a logged error as an object without its words.
      const errors: string[] = [];
      console.error = (...words: unknown[]) => errors.push(words.map(String).join(" "));
      const fixed: AnalogClock = { ...analogClock, match: "#fixed", now: () => new Date(2027, 0, 1, 15, 0, 0) };
      const seconds: Widget = {
        name: "seconds",
        setup(element, { every }) {
          every("second", (date) => {
            element.textContent = String(date.getSeconds());
          });
        },
      };
      Object.assign(window, { errors, stop: start(analogClock, fixed, seconds) });
    });
    expect(await shown(page.locator("#fixed"))).toBe(15 * 3600);
    await expect(page.locator(".widget-seconds")).toHaveText("20");
    // A zone that doesn't exist is told, and stops no other widget.
    const errors = await page.evaluate(() => (window as unknown as { errors: string[] }).errors);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain("Nowhere/Land");
    expect(await shown(page.locator("#ours"))).toBe(10 * 3600 + 8 * 60 + 20);
    await page.clock.runFor(1010);
    await expect(page.locator(".widget-seconds")).toHaveText("21");
    await page.evaluate(() => {
      (window as unknown as { stop: () => void }).stop();
    });
    await page.clock.runFor(3000);
    await expect(page.locator(".widget-seconds")).toHaveText("21");
  });

  test("makes a colored widget of the material of the nearest style", async ({ page }) => {
    const tint = `<article class="card widget widget-s" data-theme="tint" style="inline-size: 10rem"><div class="widget-body"></div></article>`;
    const region = (style: string, inside: string): string => `<div data-style="${style}">${inside}</div>`;
    await open(
      page,
      [CSS.all, ...SHEETS],
      tint +
        region("jelly", tint + region("clay", tint + region("jelly", tint)) + region("standard", tint)) +
        tint.replace("data-theme", 'data-style="skeuo" data-theme'),
    );
    const room = await page
      .locator(".widget")
      .evaluateAll((all) => all.map((el) => getComputedStyle(el).getPropertyValue("--ab-widget-room")));
    expect(room).toEqual(["", ".066", ".105", ".066", "", ".09"]);
  });

  test("a link in the title opens the whole widget, and a button in it keeps its own press", async ({ page }) => {
    await open(
      page,
      SHEETS,
      `<div style="inline-size: 24rem"><article class="card widget widget-l" data-surface="bar"><div class="widget-body">
        <h3 class="widget-title"><a href="#story">A calmer desk</a></h3>
        <p class="widget-note">Ten minutes</p>
        <div><button class="btn">Save</button> <a class="link" href="#author">Mina</a></div>
      </div></article></div>`,
    );
    const at = (selector: string): Promise<string> =>
      page.locator(selector).evaluate((el) => {
        const { left, top, width, height } = el.getBoundingClientRect();
        const hit = document.elementFromPoint(left + width / 2, top + height / 2);
        return hit?.closest("a, button")?.textContent ?? "";
      });
    expect(await at(".widget-note")).toBe("A calmer desk");
    expect(await at(".btn")).toBe("Save");
    expect(await at(".link")).toBe("Mina");
  });

  test("shows the shape of the content while it loads, and one message when there is none", async ({ page }) => {
    await open(page, [CSS.all, ...SHEETS], CLOCK({ attributes: 'data-state="loading" aria-busy="true"' }));
    await run(page);
    const widget = page.locator(".widget");
    await expect(widget.locator(".widget-title")).toBeVisible();
    await expect(widget.locator(".widget-hand-hour")).toBeHidden();
    expect(await widget.locator(".widget-value").evaluate((el) => getComputedStyle(el).animationName)).toBe(
      "ab-skeleton",
    );
    await widget.evaluate((el) => {
      el.querySelector(".widget-body")!.insertAdjacentHTML(
        "beforeend",
        `<div class="widget-message" data-for="error">No clock</div>`,
      );
      el.dataset["state"] = "error";
    });
    await expect(widget.locator(".widget-message")).toBeVisible();
    await expect(widget.locator(".widget-value")).toBeHidden();
    // The title on top, the message at the foot, both at the start of the line.
    const [frame, title, message] = await Promise.all(
      [widget, widget.locator(".widget-title"), widget.locator(".widget-message")].map(
        async (part) => (await part.boundingBox())!,
      ),
    );
    expect(Math.abs(title!.x - message!.x)).toBeLessThan(1);
    expect(title!.y - frame!.y).toBeLessThan(frame!.height / 4);
    expect(frame!.y + frame!.height - message!.y - message!.height).toBeLessThan(frame!.height / 4);
  });
});

test.describe("words on a widget", () => {
  /** The page's look, the whole circle of hues in four depths, and both gradients. */
  const looks = [
    CLOCK({ classes: "widget-m", width: "20rem" }),
    ...[
      [50, 0.2],
      [30, 0.1],
      [84, 0.15],
      [94, 0.04],
    ].flatMap(([l, c], depth) =>
      Array.from({ length: 6 }, (_, i) => {
        const hue = i * 60 + depth * 15;
        const gradient = ["", "widget-sweep", "widget-glow"][(i + depth) % 3];
        return CLOCK({
          classes: `widget-m ${gradient}`,
          width: "20rem",
          attributes: `data-theme="tint" style="--ab-widget-color: oklch(${l}% ${c} ${hue}); --ab-widget-turn: ${i % 2 ? 70 : -70}"`,
        });
      }),
    ),
  ];
  for (const style of STYLES)
    for (const theme of THEMES)
      test(`read in ${style}, ${theme}`, async ({ page }) => {
        await page.setViewportSize({ width: 1280, height: 1900 });
        await inStyle(
          page,
          style,
          theme,
          SHEETS,
          `<div style="display: grid; grid-template-columns: repeat(3, 20rem); gap: 1.5rem; padding: 2rem">${looks.join("")}</div>`,
        );
        await run(page);
        await page.locator(".widget").evaluateAll((all) => {
          all.forEach((widget, i) => {
            for (const part of ["title", "value", "note"])
              widget.querySelector<HTMLElement>(`.widget-${part}`)!.dataset["name"] = `${String(i)} ${part}`;
          });
        });
        const contrast = await wordContrast(page, ".widget-title, .widget-value, .widget-note");
        expect(Object.keys(contrast)).toHaveLength(looks.length * 3);
        expect(Object.entries(contrast).filter(([, ratio]) => ratio < 4.5)).toEqual([]);
      });
});
