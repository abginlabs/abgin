// Things that belong together move together (COMPONENT_STANDARD.md section 5.1, rule 9): the group functions of
// `@abgin/core/motion`, and the items of a menu that opens.

import { expect, test, type Page } from "@playwright/test";
import { CSS, open } from "./helpers.ts";

const LIST = `<ul class="list" id="rows">${["a", "b", "c", "d", "e"]
  .map((id) => `<li id="${id}"><button type="button" class="list-item">Row ${id}</button></li>`)
  .join("")}</ul>`;

interface Moves {
  /** Each item that moved: when it started and ended, in milliseconds, and where from or to. */
  readonly [id: string]: { readonly delay: number; readonly end: number; readonly frames: readonly string[] };
}
interface Left {
  /** What ran right after the start, and which rows could not be used then. */
  readonly leaving: Moves;
  readonly inert: readonly string[];
  /** The rows that stay, and what ran right after the others were gone. */
  readonly rows: readonly string[];
  readonly after: Moves;
}

/** Lets rows leave. Everything is read in the page, in the same step, since the motion is over in a moment. */
const leave = (page: Page, ids: string): Promise<Left> =>
  page.evaluate(async (ids) => {
    const { leaveTogether } = await import("@abgin/core/motion");
    const moves = (): Moves =>
      Object.fromEntries(
        document.getAnimations().flatMap((animation) => {
          const effect = animation.effect as KeyframeEffect;
          if (animation instanceof CSSTransition || !effect.target?.id) return [];
          const timing = effect.getComputedTiming();
          const frames = effect.getKeyframes().map((frame) => String(frame["translate"] ?? ""));
          return [[effect.target.id, { delay: timing.delay ?? 0, end: Number(timing.endTime), frames }]];
        }),
      );
    const done = leaveTogether(document.querySelectorAll<HTMLElement>(ids));
    const leaving = moves();
    const inert = [...document.querySelectorAll("#rows > [inert]")].map((item) => item.id);
    await done;
    return {
      leaving,
      inert,
      rows: [...document.querySelectorAll("#rows > li")].map((item) => item.id),
      after: moves(),
    };
  }, ids);
const rows = (page: Page): Promise<string[]> =>
  page.locator("#rows > li").evaluateAll((items) => items.map((item) => item.id));

for (const dir of ["ltr", "rtl"] as const) {
  test(`rows leave to the end side one after another, and the rest close the gap (${dir})`, async ({ page }) => {
    await open(page, [CSS.all], LIST);
    await page.evaluate((dir) => {
      document.documentElement.dir = dir;
    }, dir);
    const { leaving: running, inert, rows: stay, after } = await leave(page, "#a, #c, #d");
    expect(Object.keys(running)).toEqual(["a", "c", "d"]);
    expect([running["a"]!.delay, running["c"]!.delay, running["d"]!.delay]).toEqual([0, 30, 60]);
    for (const one of Object.values(running)) {
      expect(one.end).toBeLessThanOrEqual(320);
      expect(one.frames.at(-1)).toMatch(dir === "ltr" ? /^32px/ : /^-32px/);
    }
    // On its way out a row can't be used.
    expect(inert).toEqual(["a", "c", "d"]);
    expect(stay).toEqual(["b", "e"]);
    // What stays glides up from where it was.
    expect(Object.keys(after)).toEqual(["b", "e"]);
    expect(Number.parseFloat(after["b"]!.frames[0]!.split(" ")[1]!)).toBeGreaterThan(20);
  });
}

test("a long group is still done within the longest duration", async ({ page }) => {
  await open(page, [CSS.all], LIST);
  const ends = await page.evaluate(async () => {
    const { enterTogether } = await import("@abgin/core/motion");
    const list = document.getElementById("rows")!;
    const fresh = Array.from({ length: 40 }, () => document.createElement("li"));
    list.append(...fresh);
    const done = enterTogether(fresh);
    const ends = fresh.map((item) => Number(item.getAnimations()[0]?.effect?.getComputedTiming().endTime));
    await done;
    return ends;
  });
  expect(Math.max(...ends)).toBeLessThanOrEqual(321);
  expect(ends[1]).toBeGreaterThan(ends[0]!);
});

test("an application that owns the rows removes them itself, and a row it keeps is itself again", async ({ page }) => {
  await open(page, [CSS.all], LIST);
  await page.evaluate(async () => {
    const { leaveTogether } = await import("@abgin/core/motion");
    const items = document.querySelectorAll<HTMLElement>("#a, #b");
    await leaveTogether(items, {
      side: "inline-start",
      remove: () => {
        document.getElementById("a")?.remove();
      },
    });
  });
  expect(await rows(page)).toEqual(["b", "c", "d", "e"]);
  await expect(page.locator("#b")).not.toHaveAttribute("inert");
  await expect(page.locator("#b")).toHaveCSS("opacity", "1");
});

test("with reduced motion rows fade at once and nothing glides", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page, [CSS.all], LIST);
  const { leaving, rows: stay, after } = await leave(page, "#a, #c");
  expect(Object.keys(leaving)).toEqual(["a", "c"]);
  for (const one of Object.values(leaving)) {
    expect(one.delay).toBe(0);
    expect(one.end).toBe(80);
    expect(one.frames.at(-1)).toMatch(/^0px/);
  }
  expect(stay).toEqual(["b", "d", "e"]);
  expect(after).toEqual({});
});

test("the items of a menu come in one after another, and at once with reduced motion", async ({ page }) => {
  const menu = `<div class="dropdown-menu" popover id="menu"><ul class="menu">${Array.from(
    { length: 7 },
    (_, i) => `<li><button type="button" class="menu-item">Item ${String(i)}</button></li>`,
  ).join("")}</ul></div>`;
  await open(page, [CSS.all], menu);
  const times = (): Promise<{ delay: number; end: number }[]> =>
    page.evaluate(() => {
      document.getElementById("menu")!.showPopover();
      return [...document.querySelectorAll("#menu li")].flatMap((item) => {
        const timing = item.getAnimations()[0]?.effect?.getComputedTiming();
        return timing ? [{ delay: Math.round(timing.delay ?? 0), end: Math.round(Number(timing.endTime)) }] : [];
      });
    });
  const running = await times();
  expect(running.map((one) => one.delay)).toEqual([0, 30, 60, 90, 120, 120, 120]);
  for (const one of running) expect(one.end).toBeLessThanOrEqual(320);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page, [CSS.all], menu);
  expect(await times()).toEqual([]);
});
