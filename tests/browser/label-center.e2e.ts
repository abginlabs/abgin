// Labels centered by their letters (COMPONENT_STANDARD.md 2.11, rule 7; AGENTS.md rule 11; shared/label-line.css).
// A font keeps more room above its letters than below them, so a part centered by its line box shows its label low.
// The parts trim a label of one line to its capitals and its baseline and give the room back, so the eye sees as
// much room above the capitals as below the baseline, and no part changes its size.
//
// It measures the painted letters, not the boxes: a picture of the part with its text and one without, the
// difference is the ink. Chrome and Edge snap a baseline to the pixels of the screen, so an emulated scale (which
// draws at one and scales up) shows a different picture from a real one; they run with a real scale of 2
// (--force-device-scale-factor). Firefox and WebKit draw at the scale they are given, so they take the emulated one.

import {
  chromium,
  expect,
  test,
  type Browser,
  type BrowserContext,
  type BrowserContextOptions,
  type Page,
} from "@playwright/test";
import { CSS as SHEET, pageErrors } from "./helpers.ts";

const SCALE = 2;
const STYLES = ["clay", "jelly", "neumorphism", "skeuo"] as const;
const PARTS_SHEETS = [
  "button",
  "button-extra",
  "chip",
  "tabs",
  "segmented",
  "pagination",
  "avatar",
  "calendar",
  "menu",
  "badge",
  "kbd",
  "stepper",
];
const SHEETS = [
  SHEET.all,
  ...PARTS_SHEETS.map((name) => `/packages/css/dist/components/${name}.css`),
  ...STYLES.map((style) => `/packages/styles/dist/${style}.css`),
];
const ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" stroke="currentColor" fill="none"/></svg>`;

const PARTS = `
  <style>
    body { display: flex; flex-wrap: wrap; align-items: start; gap: 24px; padding: 24px; }
    *, *::before, *::after { transition: none !important; animation: none !important; }
    /* The letters are measured, not a style's shadow under or over them. */
    [data-part], [data-part] * { text-shadow: none !important; }
    .ink-off, .ink-off * { color: transparent !important; -webkit-text-fill-color: transparent !important; }
    .sign-off::after { background: transparent !important; }
  </style>
  <button type="button" class="btn btn-xs" data-part>Save changes</button>
  <button type="button" class="btn btn-sm" data-part>Save changes</button>
  <button type="button" class="btn btn-primary" data-part>Save changes</button>
  <button type="button" class="btn btn-lg" data-part>Save changes</button>
  <button type="button" class="btn btn-xl" data-part>Save changes</button>
  <button type="button" class="btn btn-primary" data-part>${ICON}<span>Upload photos</span></button>
  <button type="button" class="btn btn-soft" data-part><span class="btn-label">Copy link</span></button>
  <button type="button" class="btn btn-error" data-part>
    <span class="btn-say"><span>Hold to delete</span><span data-say="holding">Keep holding</span></span>
  </button>
  <span class="badge" data-part>New</span>
  <span class="chip" data-part>Design</span>
  <div role="tablist" class="tabs-list"><button type="button" role="tab" class="tab" data-part>Overview</button></div>
  <fieldset class="segmented" aria-label="View">
    <label class="segmented-item" data-part><input type="radio" name="view" checked />Grid</label>
  </fieldset>
  <nav class="pagination" aria-label="Pages"><ul><li><a href="#2" data-part>2</a></li></ul></nav>
  <span class="avatar" role="img" aria-label="Sara Ahmadi" data-part>SA</span>
  <button type="button" class="calendar-day" data-part>18</button>
  <ul class="menu" role="menu"><li role="none"><button type="button" class="menu-item" role="menuitem" data-part>Archive</button></li></ul>
  <kbd class="kbd" data-part>Ctrl K</kbd>
  <button type="button" class="btn btn-circle" aria-label="Add" id="icon-only">${ICON}</button>
  <button type="button" class="btn" id="beside">Add</button>
  <div class="stepper" id="signs">
    <button type="button" class="stepper-button" aria-label="Fewer">−</button>
    <input class="stepper-input" type="number" value="2" aria-label="Count" />
    <button type="button" class="stepper-button" aria-label="More">+</button>
  </div>`;

/** A page at a scale of 2, real in Chromium and Edge, emulated in Firefox and WebKit. */
async function scaled(browser: Browser, browserName: string): Promise<{ page: Page; close: () => Promise<void> }> {
  const use = test.info().project.use;
  if (browserName === "chromium") {
    const real = await chromium.launch({
      ...(use.channel ? { channel: use.channel } : {}),
      args: [...(use.launchOptions?.args ?? []), `--force-device-scale-factor=${SCALE}`, "--window-size=1200,900"],
    });
    // The project's emulated scale is left out: the screen's own one draws the page.
    // Playwright Test gives every new context the project's options; an unset deviceScaleFactor takes its emulated
    // scale back out, which a page the size of its window (viewport: null) can't take.
    const options = {
      viewport: null,
      deviceScaleFactor: undefined,
      baseURL: use.baseURL,
    } as unknown as BrowserContextOptions;
    const context = await real.newContext(options);
    // A new window of its own loads its first blank page; the test's page comes after it, so nothing cuts it short.
    const page = await context.newPage();
    await page.waitForLoadState();
    return { page, close: () => real.close() };
  }
  const context: BrowserContext = await browser.newContext({
    viewport: { width: 1200, height: 900 },
    deviceScaleFactor: SCALE,
    ...(use.baseURL === undefined ? {} : { baseURL: use.baseURL }),
  });
  return { page: await context.newPage(), close: () => context.close() };
}

async function openParts(page: Page, style?: string): Promise<void> {
  await page.goto(`/tests/browser/fixtures/blank.html?css=${SHEETS.join(",")}`);
  await page.locator("html[data-ready]").waitFor({ state: "attached" });
  expect(await page.locator("html").getAttribute("data-css-error")).toBeNull();
  await page.evaluate(
    ({ html, style }) => {
      if (style) document.documentElement.dataset["style"] = style;
      document.body.innerHTML = html;
    },
    { html: PARTS, style },
  );
  await page.evaluate(() => document.fonts.ready);
}

interface Ink {
  name: string;
  above: number;
  below: number;
}

/** The face of a key, as its style draws it: how far its top and its bottom are inside the key, in CSS pixels. In
    Standard it is inside the borders (the thicker bottom edge is the key's lip); Clay, Jelly and Skeuo draw no edge,
    so the face is the whole key; Neumorphism draws a lip of 2px inside the key at the bottom. */
const KEY_FACE: Record<string, [number, number] | undefined> = {
  clay: [0, 0],
  jelly: [0, 0],
  skeuo: [0, 0],
  neumorphism: [0, 2],
};

/** Room above the first capital and below the baseline of each part's label, in pixels of the screen, inside the
    part's borders, or on the face a key's style draws. */
async function inkOf(page: Page, style?: string): Promise<Ink[]> {
  const count = await page.locator("[data-part]").count();
  const result: Ink[] = [];
  for (let i = 0; i < count; i++) {
    const part = page.locator("[data-part]").nth(i);
    const box = await part.evaluate((element) => {
      const rect = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
      const nodes: Text[] = [];
      for (let node = walker.nextNode(); node; node = walker.nextNode())
        if (node.textContent?.trim() && (node.parentElement?.checkVisibility() ?? false)) nodes.push(node as Text);
      const firstNode = nodes[0] as Text;
      const lastNode = nodes.at(-1) as Text;
      const start = firstNode.data.search(/\S/);
      const letter = document.createRange();
      letter.setStart(firstNode, start);
      letter.setEnd(firstNode, start + 1);
      const words = document.createRange();
      words.setStart(firstNode, start);
      words.setEnd(lastNode, lastNode.data.trimEnd().length);
      const first = letter.getBoundingClientRect();
      const all = words.getBoundingClientRect();
      return {
        name: `${element.classList.value} "${element.textContent.trim().split(/\s+/).slice(0, 3).join(" ")}"`,
        x: rect.x,
        y: rect.y,
        width: rect.width,
        height: rect.height,
        key: element.localName === "kbd",
        top: parseFloat(style.borderTopWidth),
        bottom: parseFloat(style.borderBottomWidth),
        letter: { from: first.x - rect.x, to: first.right - rect.x },
        words: { from: all.x - rect.x, to: all.right - rect.x },
      };
    });
    // A picture on whole CSS pixels, a little larger than the part: browsers round a clip of fractional pixels in
    // different ways, and the part's edges are then placed in it from where they really are.
    const left = Math.floor(box.x) - 2;
    const above = Math.floor(box.y) - 2;
    const clip = {
      x: left,
      y: above,
      width: Math.ceil(box.x + box.width) + 2 - left,
      height: Math.ceil(box.y + box.height) + 2 - above,
    };
    const picture = async (): Promise<string> =>
      (await page.screenshot({ clip, animations: "disabled", caret: "hide" })).toString("base64");
    const shown = await picture();
    await part.evaluate((element) => {
      element.classList.add("ink-off");
    });
    const hidden = await picture();
    await part.evaluate((element) => {
      element.classList.remove("ink-off");
    });
    const [faceTop, faceBottom] = (box.key && style ? KEY_FACE[style] : undefined) ?? [box.top, box.bottom];
    // The two pictures are compared in the page, which hands back only the rows found.
    const { top, end, capTop, baseline } = await page.evaluate(
      async ({ shown, hidden, css }) => {
        const read = async (data: string): Promise<{ width: number; height: number; data: Uint8ClampedArray }> => {
          const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
          const canvas = Object.assign(document.createElement("canvas"), {
            width: bitmap.width,
            height: bitmap.height,
          });
          const context = canvas.getContext("2d") as CanvasRenderingContext2D;
          context.drawImage(bitmap, 0, 0);
          return {
            width: bitmap.width,
            height: bitmap.height,
            data: context.getImageData(0, 0, bitmap.width, bitmap.height).data,
          };
        };
        const a = await read(shown);
        const b = await read(hidden);
        const per = a.width / css.width;
        const ink = (x: number, y: number): boolean => {
          const at = (y * a.width + x) * 4;
          let sum = 0;
          for (let c = 0; c < 3; c++) sum += Math.abs((a.data[at + c] ?? 0) - (b.data[at + c] ?? 0));
          return sum > 40;
        };
        const top = Math.round(css.top * per);
        const end = Math.round(css.end * per);
        const from = (x: number): number => Math.max(0, Math.floor(x * per));
        const to = (x: number): number => Math.min(a.width, Math.ceil(x * per));
        let capTop = -1;
        for (let y = top; y < end && capTop < 0; y++)
          for (let x = from(css.letter.from); x < to(css.letter.to); x++)
            if (ink(x, y)) {
              capTop = y;
              break;
            }
        // The baseline: the row most columns of the words end on (a descender ends lower, in fewer columns).
        const ends = new Map<number, number>();
        for (let x = from(css.words.from); x < to(css.words.to); x++) {
          let last = -1;
          for (let y = top; y < end; y++) if (ink(x, y)) last = y;
          if (last >= 0) ends.set(last, (ends.get(last) ?? 0) + 1);
        }
        const baseline = [...ends].sort((p, q) => q[1] - p[1])[0]?.[0] ?? -1;
        return { top, end, capTop, baseline };
      },
      {
        shown,
        hidden,
        css: {
          width: clip.width,
          top: box.y - above + faceTop,
          end: box.y + box.height - above - faceBottom,
          letter: { from: box.x - left + box.letter.from, to: box.x - left + box.letter.to },
          words: { from: box.x - left + box.words.from, to: box.x - left + box.words.to },
        },
      },
    );
    expect(capTop, `${box.name}: no ink`).toBeGreaterThanOrEqual(0);
    result.push({ name: box.name, above: capTop - top, below: end - (baseline + 1) });
  }
  return result;
}

/** How far the middle of each drawn − and + of the stepper is from the middle of its key, in CSS pixels: the picture
    of the key with its sign and without it, the difference is the sign. */
async function signsOf(page: Page): Promise<{ name: string; dx: number; dy: number }[]> {
  const result: { name: string; dx: number; dy: number }[] = [];
  const keys = page.locator("#signs .stepper-button");
  for (let i = 0; i < (await keys.count()); i++) {
    const key = keys.nth(i);
    const box = (await key.boundingBox()) as { x: number; y: number; width: number; height: number };
    const left = Math.floor(box.x) - 2;
    const above = Math.floor(box.y) - 2;
    const clip = {
      x: left,
      y: above,
      width: Math.ceil(box.x + box.width) + 2 - left,
      height: Math.ceil(box.y + box.height) + 2 - above,
    };
    const picture = async (): Promise<string> =>
      (await page.screenshot({ clip, animations: "disabled", caret: "hide" })).toString("base64");
    const shown = await picture();
    await key.evaluate((element) => {
      element.classList.add("sign-off");
    });
    const hidden = await picture();
    await key.evaluate((element) => {
      element.classList.remove("sign-off");
    });
    const ink = await page.evaluate(
      async ({ shown, hidden, width }) => {
        const read = async (data: string): Promise<{ width: number; height: number; data: Uint8ClampedArray }> => {
          const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
          const canvas = Object.assign(document.createElement("canvas"), {
            width: bitmap.width,
            height: bitmap.height,
          });
          const context = canvas.getContext("2d") as CanvasRenderingContext2D;
          context.drawImage(bitmap, 0, 0);
          return {
            width: bitmap.width,
            height: bitmap.height,
            data: context.getImageData(0, 0, bitmap.width, bitmap.height).data,
          };
        };
        const a = await read(shown);
        const b = await read(hidden);
        let top = Infinity;
        let bottom = -1;
        let start = Infinity;
        let end = -1;
        for (let y = 0; y < a.height; y++)
          for (let x = 0; x < a.width; x++) {
            const at = (y * a.width + x) * 4;
            let sum = 0;
            for (let c = 0; c < 3; c++) sum += Math.abs((a.data[at + c] ?? 0) - (b.data[at + c] ?? 0));
            if (sum > 60) {
              top = Math.min(top, y);
              bottom = Math.max(bottom, y);
              start = Math.min(start, x);
              end = Math.max(end, x);
            }
          }
        const per = a.width / width;
        return bottom < 0 ? null : { x: (start + end + 1) / 2 / per, y: (top + bottom + 1) / 2 / per };
      },
      { shown, hidden, width: clip.width },
    );
    const name = (await key.getAttribute("aria-label")) ?? String(i);
    expect(ink, `${name}: no sign`).not.toBeNull();
    if (ink)
      result.push({
        name,
        dx: ink.x - (box.x - left + box.width / 2),
        dy: ink.y - (box.y - above + box.height / 2),
      });
  }
  return result;
}

/** Every label is centered by its letters, within a pixel of the screen. A browser without text-box keeps the look
    every part had instead: nothing is trimmed, and nothing changes its display. */
async function centered(page: Page, browserName: string, style?: string): Promise<void> {
  if (!(await page.evaluate(() => CSS.supports("text-box", "trim-both cap alphabetic")))) {
    const displays = await page
      .locator(".btn-primary, .chip, .tab, .badge")
      .evaluateAll((parts) => parts.map((part) => getComputedStyle(part).display));
    expect(displays).not.toContain("inline-block");
    return;
  }
  // On Linux, Firefox and WebKit draw text through FreeType, whose hinting snaps the top of the capitals and the
  // baseline to whole pixels of the screen: a large label can land one of them off its middle, high or low, whatever
  // the CSS says. There the room may differ by two; everywhere else by one at most, as before.
  const limit = process.platform === "linux" && browserName !== "chromium" ? 2 : 1;
  const off = (await inkOf(page, style)).filter((ink) => Math.abs(ink.above - ink.below) > limit);
  expect(off, "room above the capitals and below the baseline, in pixels of the screen").toEqual([]);
}

// Each test opens its own browser at a real scale and takes two pictures of eighteen parts: more than the default
// time when every worker of the run is busy.
test.setTimeout(90_000);

test.describe("labels centered by their letters", () => {
  test("a label of one line has as much room above its capitals as below its baseline", async ({
    browser,
    browserName,
  }) => {
    const { page, close } = await scaled(browser, browserName);
    try {
      const errors = pageErrors(page);
      await openParts(page);
      await centered(page, browserName);
      expect(errors).toEqual([]);
    } finally {
      await close();
    }
  });

  test("an icon alone stays where it was, and a button with text is as tall as one with an icon", async ({
    browser,
    browserName,
  }) => {
    const { page, close } = await scaled(browser, browserName);
    try {
      await openParts(page);
      const icon = await page.locator("#icon-only").evaluate((button) => {
        const outer = button.getBoundingClientRect();
        const inner = (button.querySelector("svg") as SVGSVGElement).getBoundingClientRect();
        return {
          display: getComputedStyle(button).display,
          dx: inner.x + inner.width / 2 - (outer.x + outer.width / 2),
          dy: inner.y + inner.height / 2 - (outer.y + outer.height / 2),
          height: outer.height,
        };
      });
      expect(icon.display, "an icon alone is not trimmed: it keeps the display of its button").not.toBe("inline-block");
      expect(Math.abs(icon.dx)).toBeLessThanOrEqual(0.5);
      expect(Math.abs(icon.dy)).toBeLessThanOrEqual(0.5);
      const beside = await page.locator("#beside").evaluate((button) => button.getBoundingClientRect().height);
      expect(beside).toBeCloseTo(icon.height, 1);
    } finally {
      await close();
    }
  });

  test("the − and + of a stepper are drawn and stand in the middle of their keys, in every style", async ({
    browser,
    browserName,
  }) => {
    const { page, close } = await scaled(browser, browserName);
    try {
      for (const style of [undefined, ...STYLES]) {
        await openParts(page, style);
        const off = (await signsOf(page)).filter((sign) => Math.abs(sign.dx) > 0.5 || Math.abs(sign.dy) > 0.5);
        expect(off, `${style ?? "standard"}: the middle of a sign from the middle of its key, in CSS pixels`).toEqual(
          [],
        );
      }
    } finally {
      await close();
    }
  });

  for (const style of STYLES) {
    test(`${style}: a key's letters stand in the middle of its face, and every label is centered`, async ({
      browser,
      browserName,
    }) => {
      const { page, close } = await scaled(browser, browserName);
      try {
        await openParts(page, style);
        await centered(page, browserName, style);
      } finally {
        await close();
      }
    });
  }
});
