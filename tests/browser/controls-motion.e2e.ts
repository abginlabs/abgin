// How the small controls answer a press (COMPONENT_STANDARD.md section 5.1): a checkbox or radio gives a little under the
// finger and springs back, its mark springs in, and in glass the range thumb turns into the same lens as the toggle's knob
// while you drag it. The selection of a segmented control or a tab bar stretches toward the item you pick, and in glass
// turns into a lens while it moves or while you hold it. Reduced motion keeps everything still; the colors still change.

import { expect, test, type Page } from "@playwright/test";
import { CSS, open } from "./helpers.ts";

const page = (appearance: string): string => `
  <style>*, *::before, *::after { transition: none !important }</style>
  <div data-appearance="${appearance}" style="padding: 2rem; display: grid; gap: 2rem; justify-items: start">
    <input class="checkbox" id="c" type="checkbox" aria-label="c">
    <input class="radio" id="o" type="radio" aria-label="o">
    <input class="range" id="r" type="range" value="50" aria-label="r" style="inline-size: 20rem">
  </div>`;

/** Presses the middle of an element and reads what the callback reads while it is held. */
async function held<T>(p: Page, id: string, read: () => Promise<T>): Promise<T> {
  const box = (await p.locator(`#${id}`).boundingBox())!;
  await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await p.mouse.down();
  const value = await read();
  await p.mouse.up();
  await p.mouse.move(0, 0);
  return value;
}

const scaleOf = (p: Page, id: string): Promise<string> =>
  p.evaluate((id) => getComputedStyle(document.getElementById(id)!).scale, id);

/** The lens filter the held thumb uses: empty or invalid in standard. */
const lensFilter = (p: Page): Promise<string> =>
  p.evaluate(() => getComputedStyle(document.getElementById("r")!).getPropertyValue("--ab-private-lens-filter").trim());

/** The size the thumb is drawn at, in px. The thumb is a shadow part, so its size token is resolved on a probe. */
const thumbSize = (p: Page): Promise<number> =>
  p.evaluate(() => {
    const r = document.getElementById("r")!;
    const probe = document.createElement("i");
    probe.style.cssText = "position: absolute; display: block";
    r.parentElement!.append(probe);
    probe.style.inlineSize = getComputedStyle(r).getPropertyValue("--ab-private-range-thumb");
    const width = Number.parseFloat(getComputedStyle(probe).width);
    probe.remove();
    return width;
  });

for (const appearance of ["standard", "glass"] as const)
  test(`checkbox and radio give under a press and spring back (${appearance})`, async ({ page: p }) => {
    await open(p, [CSS.all], page(appearance));
    for (const id of ["c", "o"]) {
      expect(["none", "1"]).toContain(await scaleOf(p, id));
      expect(Number(await held(p, id, () => scaleOf(p, id)))).toBeCloseTo(0.9, 2);
      expect(["none", "1"]).toContain(await scaleOf(p, id));
    }
  });

test("with reduced motion the box doesn't move, but still checks", async ({ page: p }) => {
  await p.emulateMedia({ reducedMotion: "reduce" });
  await open(p, [CSS.all], page("standard"));
  expect(Number(await held(p, "c", () => scaleOf(p, "c")))).toBe(1);
  expect(await p.locator("#c").isChecked()).toBe(true);
});

test("in glass the range thumb turns into a lens while you drag it; standard keeps its thumb", async ({ page: p }) => {
  await open(p, [CSS.all], page("glass"));
  const rest = await thumbSize(p);
  const lens = await held(p, "r", async () => ({ size: await thumbSize(p), filter: await lensFilter(p) }));
  const input = (await p.locator("#r").boundingBox())!;
  // It grows, but never past the input, which clips it.
  expect(lens.size).toBeGreaterThan(rest);
  expect(lens.size).toBeLessThanOrEqual(input.height + 0.5);
  expect(lens.filter).toContain("saturate");
  expect(await thumbSize(p)).toBeCloseTo(rest, 1);

  await open(p, [CSS.all], page("standard"));
  const standard = await thumbSize(p);
  expect(await held(p, "r", () => thumbSize(p))).toBeCloseTo(standard, 1);
});

const DIST = "/packages/css/dist";
const SELECTION = [
  `${DIST}/components/segmented.css`,
  `${DIST}/glass/segmented.css`,
  `${DIST}/components/tabbar.css`,
  `${DIST}/glass/tabbar.css`,
];
const ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="6" fill="currentColor"/></svg>';
const selection = (appearance: string, still = true): string => `
  ${still ? "<style>*, *::before, *::after { transition: none !important }</style>" : ""}
  <div data-appearance="${appearance}" style="padding: 2rem; display: grid; gap: 2rem">
    <fieldset class="segmented" id="s" style="inline-size: 24rem"><legend class="visually-hidden">View</legend>
      <label class="segmented-item" id="day"><input type="radio" name="s" checked>Day</label>
      <label class="segmented-item"><input type="radio" name="s">Week</label>
      <label class="segmented-item" id="month"><input type="radio" name="s">Month</label>
      <label class="segmented-item"><input type="radio" name="s">Year</label></fieldset>
    <div class="tabbar-dock" style="inline-size: 24rem"><nav class="tabbar" id="t" aria-label="Tabs">
      <a class="tabbar-item" id="home" href="#t" aria-current="page">${ICON}<span class="tabbar-label">Home</span></a>
      <a class="tabbar-item" href="#t">${ICON}<span class="tabbar-label">Library</span></a>
      <a class="tabbar-item" href="#t">${ICON}<span class="tabbar-label">Search</span></a></nav></div>
  </div>`;

/** The selection of a segmented control or tab bar, as drawn. */
const mark = (p: Page, id: string) =>
  p.evaluate((id) => {
    const style = getComputedStyle(document.getElementById(id)!, "::before");
    return { width: Number.parseFloat(style.width), scale: style.scale, shadow: style.boxShadow };
  }, id);

/** A rim is drawn: the lens edge has a color you can see. */
const rimmed = (shadow: string): boolean => !/^oklch\(0 0 none \/ 0\)/.test(shadow) && shadow !== "none";

for (const appearance of ["standard", "glass"] as const)
  test(`the selection stretches toward the segment you pick and settles on it (${appearance})`, async ({ page: p }) => {
    await open(p, [CSS.all, ...SELECTION], selection(appearance, false));
    const rest = await mark(p, "s");
    await p.locator("#month").click();
    // Hold the transitions part way, while the leading edge is ahead of the trailing one.
    const moving = await p.evaluate(() => {
      const edges = document
        .getAnimations()
        .filter((a) => /segmented-(lead|tail|held)/.test((a as CSSTransition).transitionProperty));
      for (const a of edges) {
        a.pause();
        a.currentTime = 60;
      }
      return edges.length;
    });
    expect(moving).toBe(2);
    const middle = await mark(p, "s");
    expect(middle.width).toBeGreaterThan(rest.width * 1.3);
    if (appearance === "glass") {
      expect(middle.scale).not.toBe("1");
      expect(rimmed(middle.shadow)).toBe(true);
    } else {
      expect(middle.scale).toBe("1");
    }
    await p.evaluate(() => {
      for (const a of document.getAnimations()) a.finish();
    });
    const end = await mark(p, "s");
    expect(end.width).toBeCloseTo(rest.width, 1);
    expect(end.scale).toBe("1");
    // Both edges rest on Month, the third segment.
    expect(
      await p.evaluate(() =>
        ["lead", "tail"].map((edge) =>
          getComputedStyle(document.getElementById("s")!, "::before").getPropertyValue(
            `--ab-private-segmented-${edge}`,
          ),
        ),
      ),
    ).toEqual(["2", "2"]);
  });

test("holding the checked segment presses its thumb in; in glass it grows into a lens instead", async ({ page: p }) => {
  await open(p, [CSS.all, ...SELECTION], selection("standard"));
  expect(Number(await held(p, "day", async () => (await mark(p, "s")).scale))).toBeCloseTo(0.95, 2);
  expect((await mark(p, "s")).scale).toBe("1");

  await open(p, [CSS.all, ...SELECTION], selection("glass"));
  const lens = await held(p, "day", () => mark(p, "s"));
  expect(lens.scale).toBe("1.15 1.3");
  expect(rimmed(lens.shadow)).toBe(true);
  const after = await mark(p, "s");
  expect(after.scale).toBe("1");
  expect(rimmed(after.shadow)).toBe(false);
});

test("in glass, holding the current tab lifts its lens out of the bar; standard keeps it", async ({ page: p }) => {
  await open(p, [CSS.all, ...SELECTION], selection("glass"));
  const lens = await held(p, "home", () => mark(p, "t"));
  expect(lens.scale).toBe("1.1 1.2");
  expect(rimmed(lens.shadow)).toBe(true);
  expect((await mark(p, "t")).scale).toBe("1");

  await open(p, [CSS.all, ...SELECTION], selection("standard"));
  expect((await held(p, "home", () => mark(p, "t"))).scale).toBe("1");
});

test("with reduced motion the selection jumps to the new segment and never grows", async ({ page: p }) => {
  await p.emulateMedia({ reducedMotion: "reduce" });
  await open(p, [CSS.all, ...SELECTION], selection("glass", false));
  const rest = await mark(p, "s");
  await p.locator("#month").click();
  const now = await mark(p, "s");
  expect(now.width).toBeCloseTo(rest.width, 1);
  expect(now.scale).toBe("1");
  expect(await held(p, "month", async () => (await mark(p, "s")).scale)).toBe("1");
});
