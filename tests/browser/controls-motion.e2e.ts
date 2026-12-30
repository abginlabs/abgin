// How the small controls answer a press (COMPONENT_STANDARD.md section 5.1): a checkbox or radio gives a little under the
// finger and springs back, its mark springs in, and in glass the range thumb turns into the same lens as the toggle's knob
// while you drag it. The selection of a segmented control or a tab bar stretches toward the item you pick, and in glass
// turns into a lens while it moves or while you hold it. Reduced motion keeps everything still; the colors still change.

import { expect, test, type Page } from "@playwright/test";
import { CSS, open } from "./helpers.ts";

const page = (design: string): string => `
  <style>*, *::before, *::after { transition: none !important }</style>
  <div data-style="${design}" style="padding: 2rem; display: grid; gap: 2rem; justify-items: start">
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

for (const design of ["standard", "glass"] as const)
  test(`checkbox and radio give under a press and spring back (${design})`, async ({ page: p }) => {
    await open(p, [CSS.all], page(design));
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
  const lens = await held(p, "r", async () => {
    // On a busy computer WebKit draws the press a moment after the mouse went down.
    await expect.poll(() => thumbSize(p), "it grows").toBeGreaterThan(rest);
    return { size: await thumbSize(p), filter: await lensFilter(p) };
  });
  const input = (await p.locator("#r").boundingBox())!;
  // It grows, but never past the input, which clips it.
  expect(lens.size).toBeLessThanOrEqual(input.height + 0.5);
  expect(lens.filter).toContain("saturate");
  await expect.poll(() => thumbSize(p), "and gets its size back").toBeCloseTo(rest, 1);

  await open(p, [CSS.all], page("standard"));
  const standard = await thumbSize(p);
  expect(await held(p, "r", () => thumbSize(p))).toBeCloseTo(standard, 1);
});

const DIST = "/packages/css/dist";
const SELECTION = [
  `${DIST}/components/segmented.css`,
  `/packages/styles/dist/glass/segmented.css`,
  `${DIST}/components/tabbar.css`,
  `/packages/styles/dist/glass/tabbar.css`,
];
const ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="6" fill="currentColor"/></svg>';
const selection = (design: string, still = true): string => `
  ${still ? "<style>*, *::before, *::after { transition: none !important }</style>" : ""}
  <div data-style="${design}" style="padding: 2rem; display: grid; gap: 2rem">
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

/** A rim is drawn: the lens edge has a color you can see. A color with no alpha is none, however the browser writes
    its hue (Chrome now writes oklch(0 0 0 / 0) where it wrote oklch(0 0 none / 0)). */
const rimmed = (shadow: string): boolean => !/^oklch\([^/)]* \/ 0\)/.test(shadow) && shadow !== "none";

for (const design of ["standard", "glass"] as const)
  test(`the selection stretches toward the segment you pick and settles on it (${design})`, async ({ page: p }) => {
    await open(p, [CSS.all, ...SELECTION], selection(design, false));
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
    if (design === "glass") {
      expect(middle.scale).not.toBe("1");
      expect(rimmed(middle.shadow)).toBe(true);
    } else {
      expect(middle.scale).toBe("1");
    }
    // Let them run to the end. (Safari ignores finish() on a paused transition of a custom property, and starts the edge
    // again when it plays on.)
    await p.evaluate(() => {
      for (const a of document.getAnimations()) a.play();
    });
    await p.waitForFunction(() => document.getAnimations().length === 0);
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

const tabsPage = (orientation: string, design = "standard"): string => `
  <div data-style="${design}" style="padding: 2rem; inline-size: 36rem">
    <div class="tabs tabs-soft" id="tabs">
      <div class="tabs-list" role="tablist" aria-label="Account" aria-orientation="${orientation}">
        <button type="button" class="tab" role="tab" id="t1" aria-controls="p1" aria-selected="true">Profile</button>
        <button type="button" class="tab" role="tab" id="t2" aria-controls="p2" aria-selected="false">Security</button>
        <button type="button" class="tab" role="tab" id="t3" aria-controls="p3" aria-selected="false">Team</button>
      </div>
      <div class="tabs-panel" role="tabpanel" id="p1">One</div>
      <div class="tabs-panel" role="tabpanel" id="p2" hidden>Two</div>
      <div class="tabs-panel" role="tabpanel" id="p3" hidden>Three</div>
    </div>
  </div>`;

/** The mark and a tab, along the list. */
const along = (p: Page, id: string, vertical: boolean) =>
  p.evaluate(
    ([id, vertical]) => {
      const box = (element: Element) => {
        const r = element.getBoundingClientRect();
        return vertical ? { start: r.top, end: r.bottom } : { start: r.left, end: r.right };
      };
      return { mark: box(document.querySelector(".tabs-indicator")!), tab: box(document.getElementById(id)!) };
    },
    [id, vertical] as const,
  );

test("a tab you press and let go gives way, and the mark still rests on all of it", async ({ page: p }) => {
  await open(p, [CSS.all], tabsPage("horizontal"));
  await p.evaluate(async () => {
    const { tabs } = await import("@abgin/ui/tabs");
    tabs.mount(document.getElementById("tabs")!);
  });
  const scale = () => p.locator("#t3").evaluate((t) => getComputedStyle(t).scale);
  await p.locator("#t3").hover();
  await p.mouse.down();
  // Pressed all the way: the click that selects the tab comes while it is still small.
  await expect.poll(scale).toBe("0.96");
  await p.mouse.up();
  await expect(p.locator("#t3")).toHaveAttribute("aria-selected", "true");
  await expect.poll(scale).toMatch(/^(none|1)$/);
  await expect
    .poll(async () => {
      const { mark, tab } = await along(p, "t3", false);
      return Math.max(Math.abs(mark.start - tab.start), Math.abs(mark.end - tab.end));
    })
    .toBeLessThan(0.6);
});

for (const orientation of ["horizontal", "vertical"] as const)
  test(`the tabs mark stretches toward the tab you pick, both ways, and settles on it (${orientation})`, async ({
    page: p,
  }) => {
    const vertical = orientation === "vertical";
    await open(p, [CSS.all], tabsPage(orientation));
    await p.evaluate(async () => {
      const { tabs } = await import("@abgin/ui/tabs");
      tabs.mount(document.getElementById("tabs")!);
    });
    /** Clicks a tab and stops the mark on its way there. In the task of the click: a busy machine would let it arrive. */
    const pick = async (id: string, ms: number): Promise<number> => {
      await p.evaluate((ms) => {
        const stop = (): void => {
          const edges = document
            .getAnimations()
            .filter((a) => a instanceof CSSTransition && a.transitionProperty.startsWith("--ab-private-tabs-"));
          for (const a of edges) {
            a.pause();
            a.currentTime = ms;
          }
          document.body.dataset["edges"] = String(edges.length);
        };
        document.addEventListener("click", stop, { once: true });
      }, ms);
      await p.locator(`#${id}`).click();
      return p.evaluate(() => Number(document.body.dataset["edges"]));
    };
    const finish = () =>
      p.evaluate(() => {
        for (const a of document.getAnimations()) a.finish();
      });

    // Forward: the far edge leads and the near edge stays behind for a moment, so the mark is longer than either tab it
    // goes between, by more than a fifth of the way it travels. Measured on the tabs, so the machine's font doesn't decide.
    const [first, last] = await p.evaluate(
      (vertical) =>
        ["t1", "t3"].map((id) => {
          const r = document.getElementById(id)!.getBoundingClientRect();
          return vertical ? { start: r.top, size: r.height } : { start: r.left, size: r.width };
        }),
      vertical,
    );
    const stretched = Math.max(first!.size, last!.size) + 0.22 * (last!.start - first!.start);
    expect(await pick("t3", 100)).toBe(4);
    let now = await along(p, "t3", vertical);
    expect(now.mark.end - now.mark.start).toBeGreaterThan(stretched);
    expect(now.mark.end).toBeLessThanOrEqual(now.tab.end + 8);
    await finish();
    now = await along(p, "t3", vertical);
    expect(Math.abs(now.mark.start - now.tab.start)).toBeLessThan(0.6);
    expect(Math.abs(now.mark.end - now.tab.end)).toBeLessThan(0.6);

    // Back: now the near edge leads, and the mark stretches the other way.
    expect(await pick("t1", 100)).toBe(4);
    now = await along(p, "t1", vertical);
    expect(now.mark.end - now.mark.start).toBeGreaterThan(stretched);
    expect(now.mark.start).toBeGreaterThanOrEqual(now.tab.start - 8);
    await finish();
    now = await along(p, "t1", vertical);
    expect(Math.abs(now.mark.start - now.tab.start)).toBeLessThan(0.6);
    expect(Math.abs(now.mark.end - now.tab.end)).toBeLessThan(0.6);
  });

test("a tab gives a little under a press and springs back", async ({ page: p }) => {
  await open(
    p,
    [CSS.all],
    `<style>*, *::before, *::after { transition: none !important }</style>${tabsPage("horizontal")}`,
  );
  expect(Number(await held(p, "t2", () => scaleOf(p, "t2")))).toBeCloseTo(0.96, 2);
  expect(["none", "1"]).toContain(await scaleOf(p, "t2"));
});

const buttons = (design: string, theme = "light"): string => `
  <style>*, *::before, *::after { transition: none !important }</style>
  <div data-style="${design}" data-theme="${theme}" style="padding: 2rem; display: flex; gap: 1rem">
    <button class="btn" id="n">Share</button>
    <button class="btn btn-primary" id="b">Save</button>
    <button class="btn btn-ghost" id="g">Cancel</button>
    <div class="toolbar" style="display: flex"><button class="btn" id="i">In a bar</button></div>
  </div>`;
const look = (p: Page, id: string) =>
  p.evaluate((id) => {
    const style = getComputedStyle(document.getElementById(id)!);
    return { scale: new DOMMatrix(style.transform).a, glow: style.backgroundImage, fill: style.backgroundColor };
  }, id);
/** Lightness of a computed oklch() or oklab() color, from 0 to 1. */
const lightness = (color: string): number => Number(/^ok(?:lch|lab)\(([\d.]+)/.exec(color)?.[1] ?? Number.NaN);

test("every button gives way under a press; in glass, one with its own glass also lights up", async ({ page: p }) => {
  await open(p, [CSS.all], buttons("standard"));
  for (const id of ["n", "b", "g", "i"]) {
    const press = await held(p, id, () => look(p, id));
    expect(press.scale, id).toBeCloseTo(0.97, 3);
    expect(press.glow, id).toBe("none");
  }

  await open(p, [CSS.all], buttons("glass"));
  for (const id of ["n", "b"]) {
    const press = await held(p, id, () => look(p, id));
    expect(press.scale, id).toBeCloseTo(0.97, 3);
    expect(press.glow, id).toContain("radial-gradient");
  }
  // Ghost buttons and buttons in a glass bar have no glass of their own: no light.
  for (const id of ["g", "i"])
    expect((await held(p, id, () => look(p, id))).glow, id).toMatch(/^none$|oklab\(0 0 0 \/ 0\)/);
  // The press doesn't darken the glass past its hover state, so the light reads; a Standard press does.
  await p.locator("#n").hover();
  const hover = await look(p, "n");
  const press = await held(p, "n", () => look(p, "n"));
  expect(lightness(press.fill)).toBeCloseTo(lightness(hover.fill), 3);
  await open(p, [CSS.all], buttons("standard"));
  await p.locator("#n").hover();
  const flat = await look(p, "n");
  expect(lightness((await held(p, "n", () => look(p, "n"))).fill)).toBeLessThan(lightness(flat.fill));
});

for (const design of ["standard", "skeuo"])
  test(`the mark of a tab bar counts links and buttons together (${design})`, async ({ page: p }) => {
    const tabs = ["a", "button", "a", "button"].map(
      (tag, i) => `<${tag} class="tabbar-item"${i === 3 ? ' aria-current="page"' : ""}><span>Tab</span></${tag}>`,
    );
    const html = `<style>*, *::before { transition: none !important }</style>
    <div class="tabbar-dock" data-style="${design}"><nav class="tabbar" id="t">${tabs.join("")}</nav></div>`;
    await open(p, [CSS.all, ...SELECTION, "/packages/styles/dist/skeuo.css"], html);
    const { mark, moved, wide } = await p.locator("#t").evaluate((bar) => {
      const { width, translate } = getComputedStyle(bar, "::before");
      const wide = [...bar.children].map((tab) => tab.getBoundingClientRect().width);
      return { mark: Number.parseFloat(width), moved: translate, wide };
    });
    // Every tab is as wide as the mark, which has moved on by three tabs. A button brings no box of its own.
    for (const each of wide) expect(each).toBeCloseTo(mark, 1);
    expect(moved).toMatch(/^300%/);
  });
