// The widgets as a page shows them (docs/widgets/README.md, @abgin/widgets): all but the analog clock. Each fits its three
// sizes, shows whole rows only, says its meaning in words too, and stays readable in every style and color. The ones with
// a picture draw the number they name. The clock and the parent are in widgets.e2e.ts.

import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";
import type { Widget } from "../../packages/widgets/src/index.ts";
import { ABOUTS } from "../../packages/widgets/about/index.ts";
import { specimen, WIDGETS, type Look, type WidgetName } from "../../apps/playground/src/widget-specimens.ts";
import { CSS, open } from "./helpers.ts";
import { inStyle, STYLES, THEMES, wordContrast } from "./readable.ts";

const DIST = "/packages/widgets/dist";
const NAMES = WIDGETS.filter((name) => name !== "analog-clock");
const SHEETS = [
  // Every part of Abgin that a widget says it is made of.
  ...[...new Set(NAMES.flatMap((name) => ABOUTS[name].needs))].map(
    (name) => `/packages/css/dist/components/${name}.css`,
  ),
  `${DIST}/base.css`,
  ...["glass", "clay", "jelly", "skeuo", "neumorphism"].map((name) => `${DIST}/materials/${name}.css`),
  ...NAMES.map((name) => `${DIST}/${name}.css`),
];
const SIZES = ["s", "m", "l"] as const;
const WIDTH = { s: "10.25rem", m: "22rem", l: "22rem" } as const;
const placed = (name: WidgetName, look: Look): string =>
  `<div style="inline-size: ${WIDTH[look.size]}">${specimen(name, look)}</div>`;
const every = (look: Omit<Look, "size"> = {}): string =>
  `<main style="display: flex; flex-wrap: wrap; gap: 1rem">${NAMES.flatMap((name) => SIZES.map((size) => placed(name, { size, ...look }))).join("")}</main>`;

/** The rows a reader sees: all of a row inside the widget's own room for rows, or nothing of it. */
const rows = (widget: Locator): Promise<{ whole: number; cut: number }> =>
  widget.locator(".widget-rows").evaluate((list) => {
    const room = list.getBoundingClientRect();
    const count = { whole: 0, cut: 0 };
    for (const row of list.children) {
      const box = row.getBoundingClientRect();
      const across = Math.min(box.right, room.right) - Math.max(box.left, room.left);
      const down = Math.min(box.bottom, room.bottom) - Math.max(box.top, room.top);
      if (across < 1 || down < 1) continue;
      count[across > box.width - 1 && down > box.height - 1 ? "whole" : "cut"] += 1;
    }
    return count;
  });
/** Runs what a page would run: Abgin's own scripts, and those of the widgets that live. */
const LIVE = NAMES.filter((name) => ABOUTS[name].script?.split(" ").some((script) => script !== "autoInit"));
const run = (page: Page): Promise<void> =>
  page.evaluate(
    async ([dist, files]) => {
      const { chart } = await import("@abgin/ui/chart");
      const { calendar } = await import("@abgin/ui/calendar");
      const { countdown } = await import("@abgin/ui/countdown");
      for (const [name, behavior] of Object.entries({ chart, calendar, countdown }))
        for (const element of document.querySelectorAll<HTMLElement>(`.${name}`)) behavior.mount(element);
      const { start } = (await import(`${dist}/index.js`)) as typeof import("../../packages/widgets/src/index.ts");
      const widgets = await Promise.all(files.map((file) => import(`${dist}/${file}.js`) as Promise<object>));
      start(...widgets.flatMap((file) => Object.values(file) as Widget[]));
    },
    [DIST, LIVE] as const,
  );
const STILL = "*, ::before, ::after { transition: none !important; animation: none !important }";
const openAll = async (page: Page, html: string): Promise<void> => {
  await open(page, [CSS.all, ...SHEETS], html);
  await page.addStyleTag({ content: STILL });
  await run(page);
};

test("fit their three sizes, in both directions", async ({ page }) => {
  await openAll(page, every());
  for (const direction of ["ltr", "rtl"]) {
    await page.evaluate((dir) => {
      document.documentElement.dir = dir;
    }, direction);
    const over = await page
      .locator(".widget-body")
      .evaluateAll((all) =>
        all
          .filter((el) => el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1)
          .map((el) => el.parentElement!.className),
      );
    expect(over, direction).toEqual([]);
  }
});

test("show whole rows only, and more of them in a bigger widget", async ({ page }) => {
  await openAll(page, every());
  for (const name of [
    ...(["number", "list", "agenda", "service-status", "weather", "ranking"] as const),
    ...(["checklist", "activity", "inbox", "world-clocks", "switches"] as const),
  ]) {
    const seen: number[] = [];
    for (const size of SIZES) {
      const widget = page.locator(`.widget-${name}.widget-${size}`);
      const { whole, cut } = await rows(widget);
      expect(cut, `${name} ${size}`).toBe(0);
      seen.push(whole);
    }
    // Large has the most. Medium can have fewer than small: its rows say more.
    expect(seen[2], name).toBeGreaterThan(Math.max(seen[0]!, seen[1]!));
  }
  // Small keeps what matters most: the next event, and no row for the ones with one value.
  expect(await rows(page.locator(".widget-agenda.widget-s"))).toEqual({ whole: 1, cut: 0 });
  expect(await rows(page.locator(".widget-number.widget-s"))).toEqual({ whole: 0, cut: 0 });
  // Four of a kind in small and medium, and more in large.
  for (const [name, most] of [
    ["levels", 5],
    ["quick-actions", 6],
    ["people", 9],
  ] as const)
    for (const size of SIZES)
      expect(await rows(page.locator(`.widget-${name}.widget-${size}`)), `${name} ${size}`).toEqual({
        whole: size === "l" ? most : 4,
        cut: 0,
      });
  // Every step and every ring is named, or none is.
  for (const [name, count] of [
    ["funnel", 4],
    ["rings", 3],
  ] as const)
    for (const size of ["m", "l"])
      expect(await rows(page.locator(`.widget-${name}.widget-${size}`)), `${name} ${size}`).toEqual({
        whole: count,
        cut: 0,
      });
});

test("bring a row without room into view when the keyboard reaches it", async ({ page }) => {
  await openAll(page, placed("number", { size: "m" }));
  await page.locator(".widget-rows > li > span").evaluateAll((all) => {
    for (const name of all) name.innerHTML = `<a href="#x">${name.textContent}</a>`;
  });
  const widget = page.locator(".widget");
  const inside = (link: Locator): Promise<boolean> =>
    link.evaluate((el) => {
      const [box, room] = [el, el.closest(".widget-rows")!].map((part) => part.getBoundingClientRect());
      return box!.left >= room!.left - 1 && box!.right <= room!.right + 1 && box!.bottom <= room!.bottom + 1;
    });
  const last = widget.getByRole("link", { name: "Partners" });
  expect(await inside(last)).toBe(false);
  await last.focus();
  expect(await inside(last)).toBe(true);
});

test("the goal's ring follows the widget, or the size you give it", async ({ page }) => {
  await openAll(page, SIZES.map((size) => placed("goal", { size })).join(""));
  const width = async (size: string): Promise<number> =>
    (await page.locator(`.widget-${size} .meter`).boundingBox())!.width;
  expect(await width("m")).toBeGreaterThan(await width("s"));
  expect(await width("l")).toBeGreaterThan(await width("m"));
  await page.locator(".widget-l").evaluate((el) => {
    el.style.setProperty("--ab-goal-ring", "100px");
  });
  expect(await width("l")).toBeCloseTo(100, 0);
});

test("a chart fills its widget, and small keeps the picture alone", async ({ page }) => {
  await openAll(page, every());
  for (const name of ["trend", "bars", "heat-map"] as const) {
    const heights: number[] = [];
    for (const size of SIZES) {
      const widget = page.locator(`.widget-${name}.widget-${size}`);
      const [body, picture] = [
        (await widget.locator(".widget-body").boundingBox())!,
        (await widget.locator(".chart").boundingBox())!,
      ];
      const inset = await widget
        .locator(".widget-body")
        .evaluate((el) => parseFloat(getComputedStyle(el).paddingBottom));
      expect(picture.y + picture.height, `${name} ${size}`).toBeCloseTo(body.y + body.height - inset, 0);
      heights.push(picture.height);
      // The names and the scale: seen in medium and large, gone in small.
      const names = widget.locator(name === "heat-map" ? ".chart-name" : ".chart-scale");
      const seen = await names.first().evaluate((el) => el.checkVisibility({ opacityProperty: true }));
      expect(seen, `${name} ${size}`).toBe(size !== "s");
    }
    expect(heights[0], name).toBeGreaterThan(40);
    expect(heights[2], name).toBeGreaterThan(heights[1]!);
  }
  const legend = (size: string): Locator => page.locator(`.widget-breakdown.widget-${size} .chart-legend`);
  await expect(legend("s")).toBeHidden();
  await expect(legend("m")).toContainText("Card");
  await expect(legend("l")).toBeVisible();
});

test("a donut's names stand under its title, also when the title takes two lines", async ({ page }) => {
  await open(
    page,
    [CSS.all, ...SHEETS],
    `<div style="inline-size: 30rem">${specimen("breakdown-donut", { size: "m" })}</div>`,
  );
  const widget = page.locator(".widget");
  await widget.evaluate((el) => {
    el.style.blockSize = "11rem";
    el.querySelector(".widget-title")!.textContent =
      "How people paid for their orders in the last thirty days of this year";
    const chart = el.querySelector<HTMLElement>(".chart")!;
    chart.dataset["values"] = "0.4, 0.26, 0.14, 0.12, 0.08";
    chart.dataset["labels"] = "Card, Cash, Wallet, Voucher, Other";
  });
  await run(page);
  await expect(widget.locator(".chart-legend > *")).toHaveCount(5);
  const [title, legend, box] = await Promise.all(
    [widget.locator(".widget-title"), widget.locator(".chart-legend"), widget].map(
      async (at) => (await at.boundingBox())!,
    ),
  );
  expect(title!.height).toBeGreaterThan(30);
  expect(legend!.y).toBeGreaterThanOrEqual(title!.y + title!.height);
  expect(legend!.y + legend!.height).toBeLessThan(box!.y + box!.height - 10);
});

test("the bands of a funnel and a ranking are as wide as their share", async ({ page }) => {
  await openAll(page, placed("funnel", { size: "l" }) + placed("ranking", { size: "l" }));
  const wide = (name: string): Promise<number[]> =>
    page.locator(`.widget-${name} .widget-rows i`).evaluateAll((all) => {
      const first = all[0]!.getBoundingClientRect().width;
      return all.map((band) => band.getBoundingClientRect().width / first);
    });
  const [steps, places] = [await wide("funnel"), await wide("ranking")];
  [1, 0.62, 0.34, 0.16].forEach((share, i) => {
    expect(steps[i]).toBeCloseTo(share, 1);
  });
  [1, 0.66, 0.54, 0.37, 0.2, 0.11, 0.07].forEach((share, i) => {
    expect(places[i]).toBeCloseTo(share, 1);
  });
});

/** Whether the band of a ring has its color at a turn from the top, in degrees clockwise. */
const inked = async (page: Page, ring: Locator, degrees: number): Promise<boolean> => {
  const box = (await ring.boundingBox())!;
  const [thick, color] = await ring.evaluate((el) => {
    const probe = el.parentElement!.appendChild(document.createElement("i"));
    probe.style.cssText = "position: absolute; inline-size: var(--w); background: var(--c)";
    const own = getComputedStyle(el);
    probe.style.setProperty("--w", own.getPropertyValue("--ab-meter-thickness"));
    probe.style.setProperty("--c", own.getPropertyValue("--ab-meter-color"));
    const { width, backgroundColor } = getComputedStyle(probe);
    const paint = document.createElement("canvas").getContext("2d")!;
    paint.fillStyle = backgroundColor;
    paint.fillRect(0, 0, 1, 1);
    probe.remove();
    return [parseFloat(width), [...paint.getImageData(0, 0, 1, 1).data]] as const;
  });
  const [turn, far] = [(degrees * Math.PI) / 180, (box.width - thick) / 2];
  const clip = {
    x: Math.round(box.x + box.width / 2 + Math.sin(turn) * far),
    y: Math.round(box.y + box.height / 2 - Math.cos(turn) * far),
    width: 1,
    height: 1,
  };
  const dot = (await page.screenshot({ clip })).toString("base64");
  return page.evaluate(
    async ([png, wanted]) => {
      const picture = new Image();
      picture.src = `data:image/png;base64,${png}`;
      await picture.decode();
      const paint = document.createElement("canvas").getContext("2d")!;
      paint.drawImage(picture, 0, 0);
      const { data } = paint.getImageData(0, 0, 1, 1);
      return wanted.every((value, i) => Math.abs(value - data[i]!) < 4);
    },
    [dot, color] as const,
  );
};

test("the gauge fills to its value, on an arc that is open at its foot", async ({ page }) => {
  await openAll(page, placed("gauge", { size: "l" }));
  const ring = page.locator(".meter");
  // 0.68 of 270 degrees, from half past seven: the band ends 48.6 degrees after the top.
  for (const [degrees, filled] of [
    [-130, true],
    [0, true],
    [40, true],
    [65, false],
    [130, false],
    [180, false],
  ] as const)
    expect(await inked(page, ring, degrees), `${String(degrees)} degrees`).toBe(filled);
  await page.locator(".widget").evaluate((el) => {
    el.style.setProperty("--ab-gauge-ring", "120px");
  });
  expect((await ring.boundingBox())!.width).toBeCloseTo(120, 0);
});

test("the rings show their values, one in another, and share a color with their rows", async ({ page }) => {
  await openAll(page, placed("rings", { size: "l" }) + placed("rings", { size: "l", color: "oklch(48% 0.17 28)" }));
  for (const widget of await page.locator(".widget").all()) {
    const rings = widget.locator(".meter");
    let around = Infinity;
    for (const [i, value] of [0.82, 0.6, 0.45].entries()) {
      const { width } = (await rings.nth(i).boundingBox())!;
      expect(width).toBeLessThan(around * 0.8);
      around = width;
      expect(await inked(page, rings.nth(i), value * 360 - 12)).toBe(true);
      expect(await inked(page, rings.nth(i), value * 360 + 40)).toBe(false);
    }
    // Three colors, on a colored widget too, and each row has the one of its ring.
    const colors = await widget.evaluate((el) =>
      [...el.querySelectorAll(".widget-ring > .meter")].map((ring, i) => [
        getComputedStyle(ring).getPropertyValue("--ab-private-rings-ink"),
        getComputedStyle(el.querySelectorAll(".widget-rows > li")[i]!).getPropertyValue("--ab-private-rings-ink"),
      ]),
    );
    for (const [ring, row] of colors) expect(ring).toBe(row);
    const dots = await widget
      .locator(".widget-rows > li")
      .evaluateAll((all) => all.map((row) => getComputedStyle(row, "::before").backgroundColor));
    expect(new Set(dots).size).toBe(3);
  }
});

test("in forced colors the pictures are drawn in the system's colors", async ({ page }) => {
  await page.emulateMedia({ forcedColors: "active" });
  await openAll(
    page,
    (["funnel", "ranking", "gauge", "rings"] as const).map((name) => placed(name, { size: "l" })).join(""),
  );
  const seen = await page.evaluate(() => {
    const system = (color: string): string => {
      const probe = document.body.appendChild(document.createElement("i"));
      probe.style.cssText = `forced-color-adjust: none; color: ${color}`;
      return getComputedStyle(probe).color;
    };
    const look = (selector: string): CSSStyleDeclaration => getComputedStyle(document.querySelector(selector)!);
    return {
      band: look(".widget-funnel .widget-rows i").backgroundColor === system("CanvasText"),
      bar: look(".widget-ranking .widget-rows i").borderTopWidth !== "0px",
      gauge: look(".widget-gauge .meter").getPropertyValue("--ab-meter-color").trim(),
    };
  });
  expect(seen).toEqual({ band: true, bar: true, gauge: "Highlight" });
});

test("the weather takes the color of the sky, and yours wins", async ({ page }) => {
  const sky = (more: string): string => placed("weather", { size: "s", attributes: `data-theme="tint" ${more}` });
  await openAll(
    page,
    sky('data-sky="night"') +
      sky('data-sky="snow"') +
      sky('data-sky="night" style="--ab-widget-color: oklch(60% 0.2 20)"'),
  );
  const colors = await page
    .locator(".widget")
    .evaluateAll((all) => all.map((el) => getComputedStyle(el).getPropertyValue("--ab-widget-color")));
  expect(new Set(colors).size).toBe(3);
  expect(colors[2]).toMatch(/\.2 20\)$/);
});

test("your own color for a badge wins on a colored widget", async ({ page }) => {
  await openAll(
    page,
    `<style>.mine { color: oklch(20% 0 0); background-color: oklch(95% 0 0) }</style>${placed("number", { size: "m", color: "oklch(52% 0.18 262)" })}`,
  );
  const badge = page.locator(".badge");
  const look = (): Promise<string[]> =>
    badge.evaluate((el) => [getComputedStyle(el).color, getComputedStyle(el).backgroundColor]);
  const ours = await look();
  await badge.evaluate((el) => {
    el.classList.add("mine");
  });
  expect(await look()).toEqual(["oklch(0.2 0 0)", "oklch(0.95 0 0)"]);
  expect(ours).not.toContain("oklch(0.2 0 0)");
});

test("the sun's horizon ends where the words do, and a city stands clear of the corners of its sky", async ({
  page,
}) => {
  // Before noon in Tehran, so the sun is up.
  await page.clock.setFixedTime(new Date("2026-12-24T07:30:00Z"));
  for (const style of STYLES) {
    const both = SIZES.map((size) => placed("sun-moon", { size }) + placed("world-clocks", { size })).join("");
    await inStyle(page, style, "light", SHEETS, `<div style="inline-size: 22rem">${both}</div>`);
    await run(page);
    const off = await page.locator(".widget-sun-moon").evaluateAll((all) =>
      all.map((widget) => {
        const side = (selector: string, end: "left" | "right"): number =>
          widget.querySelector(selector)!.getBoundingClientRect()[end];
        const body = widget.querySelector(".widget-body")!.getBoundingClientRect();
        const room = side(".widget-title", "left") - body.left;
        const medium = widget.classList.contains("widget-m");
        const start = medium ? room : side(".widget-way", "left") - body.left;
        return Math.max(Math.abs(start - room), Math.abs(body.right - side(".widget-way", "right") - room));
      }),
    );
    expect(Math.max(...off), style).toBeLessThanOrEqual(1);
    const clocks = await page.locator(".widget-world-clocks li:first-child").evaluateAll((all) =>
      all.map((city) => {
        const time = city.querySelector("time")!;
        // The widest time there is.
        time.innerHTML = "12:46<small>PM</small>";
        const room = city.querySelector("b")!.getBoundingClientRect().left - city.getBoundingClientRect().left;
        return { room, cut: time.scrollWidth > time.clientWidth };
      }),
    );
    for (const { room, cut } of clocks) {
      expect(room, style).toBeGreaterThanOrEqual(12);
      expect(cut, style).toBe(false);
    }
  }
});

test("nothing stands past the padding, in any style and size", async ({ page }) => {
  // These draw up to the edge: a picture, the strip of the memo, the steps of the podium that stand on the foot, and
  // the blocks, whose words stand on the line of the title.
  const toTheEdge = ["story", "memo", "ranking-podium", "breakdown-blocks"];
  const names = NAMES.filter((name) => !toTheEdge.includes(name));
  const all = names.flatMap((name) => SIZES.map((size) => placed(name, { size }))).join("");
  for (const style of STYLES) {
    await inStyle(
      page,
      style,
      "light",
      SHEETS,
      `<main style="display: flex; flex-wrap: wrap; gap: 1rem">${all}</main>`,
    );
    await page.addStyleTag({ content: STILL });
    await run(page);
    const past = await page.locator(".widget-body").evaluateAll((bodies) =>
      bodies.flatMap((body) => {
        const { bottom, top } = body.getBoundingClientRect();
        const { paddingBottom, paddingTop } = getComputedStyle(body);
        return [...body.children]
          .filter((part) => getComputedStyle(part).position !== "absolute" && part.checkVisibility())
          .map((part) => part.getBoundingClientRect())
          .filter((part) => part.width > 1)
          .map((part) =>
            Math.max(part.bottom - (bottom - parseFloat(paddingBottom)), top + parseFloat(paddingTop) - part.top),
          )
          .filter((over) => over > 1)
          .map((over) => `${body.parentElement!.className} ${over.toFixed(1)}`);
      }),
    );
    expect(past, style).toEqual([]);
  }
});

test("a wide font cuts no number, no time and no action", async ({ page }) => {
  const names = ["number", "trend", "bars", "funnel", "ranking", "world-clocks", "quick-actions", "alert"];
  const all = NAMES.filter((name) => names.includes(name) || ABOUTS[name].design)
    .flatMap((name) => SIZES.map((size) => placed(name, { size })))
    .join("");
  for (const style of STYLES) {
    await inStyle(page, style, "light", SHEETS, `<div style="display: flex; flex-wrap: wrap; gap: 1rem">${all}</div>`);
    await page.addStyleTag({ content: STILL });
    await run(page);
    // As wide as in DejaVu Sans, the font of many a Linux machine, whatever fonts are here.
    await page.locator(".widget *").evaluateAll((parts) => {
      const pen = document.createElement("canvas").getContext("2d")!;
      const words = "New order $12,480";
      pen.font = `700 100px ${getComputedStyle(document.body).fontFamily}`;
      const more = Math.max(0, 10.76 - pen.measureText(words).width / 100) / words.length;
      const own = parts.map((part) => getComputedStyle(part));
      const spacing = own.map((css) => (parseFloat(css.letterSpacing) || 0) + parseFloat(css.fontSize) * more);
      parts.forEach((part, i) => {
        (part as HTMLElement).style.letterSpacing = `${String(spacing[i])}px`;
      });
    });
    const cut = await page
      .locator(".widget :is(.widget-value, .widget-rows b, time, .tile-label, .btn)")
      .evaluateAll((parts) =>
        parts.flatMap((part) => {
          const list = part.closest(".widget-rows")?.getBoundingClientRect();
          const place = part.getBoundingClientRect();
          // A row without room is out of the list, and a name that only a screen reader reads is one pixel wide.
          if (list && (place.left >= list.right || place.top >= list.bottom)) return [];
          if (place.width < 2 || !part.textContent.trim()) return [];
          if (part.matches(".widget-world-clocks b")) return [];
          // The first and the last number of the small stairs have the room of the two between them, which don't show.
          if (part.matches(".widget-s.widget-funnel-stairs b")) return [];
          const range = document.createRange();
          range.selectNodeContents(part);
          const words = range.getBoundingClientRect();
          const body = part.closest(".widget-body")!;
          const room = body.getBoundingClientRect().right - parseFloat(getComputedStyle(body).paddingRight);
          const holder = part.parentElement!;
          const around = holder.getBoundingClientRect();
          // A tile has a color: its name keeps clear of the edge.
          const inset = part.matches(".tile-label") ? 3 : parseFloat(getComputedStyle(holder).paddingRight);
          const end = 1 + (part.matches(".widget-value") ? room : Math.min(room, around.right - inset));
          // The space after the last letter is not a part of it.
          const right = words.right - (parseFloat(getComputedStyle(part).letterSpacing) || 0);
          return right > end || words.bottom > around.bottom + 1
            ? [`${part.closest(".widget")!.className.slice(12)}: ${part.textContent.trim()}`]
            : [];
        }),
      );
    expect.soft(cut, style).toEqual([]);
  }
});

test("show their shape while they load", async ({ page }) => {
  await openAll(page, every({ attributes: 'data-state="loading" aria-busy="true"' }));
  // No word but the title is seen.
  const words = await page.locator(".widget-body :is(p, b, time, span, small)").evaluateAll((all) =>
    all
      .filter((el) => el.children.length === 0 && el.textContent.trim() !== "" && el.checkVisibility())
      .filter((el) => {
        const { color } = getComputedStyle(el);
        const paint = document.createElement("canvas").getContext("2d")!;
        paint.fillStyle = color;
        paint.fillRect(0, 0, 1, 1);
        return paint.getImageData(0, 0, 1, 1).data[3] !== 0 && el.checkVisibility({ visibilityProperty: true });
      })
      .map((el) => el.textContent),
  );
  expect(words).toEqual([]);
  for (const title of await page.locator(".widget-title").all()) await expect(title).toBeVisible();
});

test("have no accessibility problems", async ({ page }) => {
  await openAll(page, every());
  const results = await new AxeBuilder({ page }).include("main").analyze();
  expect(results.violations.map(({ id, nodes }) => [id, nodes[0]?.html])).toEqual([]);
});

/** The page's look, and six colors around the circle, deep and light, plain and in both gradients. */
const LOOKS: readonly Look[] = [
  { size: "m" },
  ...[20, 85, 150, 210, 262, 320].map((hue, i): Look => {
    const color = `oklch(${String([52, 84, 60, 30][i % 4])}% 0.16 ${String(hue)})`;
    return { size: "m", color, turn: 60, ...(i % 3 ? { gradient: i % 3 === 1 ? "sweep" : "glow" } : {}) };
  }),
];
/** Seven or so widgets in a test, so one picture holds them all. */
const PARTS = 10;
const part = (n: number): WidgetName[] => NAMES.filter((_, i) => Math.floor((i * PARTS) / NAMES.length) === n);
for (const style of STYLES)
  for (const names of Array.from({ length: PARTS }, (_, n) => part(n)))
    for (const theme of THEMES)
      test(`read in ${style}, ${theme}, from ${names[0]!} to ${names.at(-1)!}`, async ({ page, browserName }) => {
        // The colors are the same in every engine. WebKit is slow at pictures, so it reads each way to paint once: the
        // page's look, plain, sweep and glow.
        const looks = browserName === "webkit" ? LOOKS.slice(0, 4) : LOOKS;
        // The clocks stand still, so no word is written again while it is read.
        await page.clock.setFixedTime(new Date("2026-12-24T09:30:00Z"));
        // Every widget once in its large size, each in another color.
        const cells = names.flatMap((name, n) =>
          looks.map((look, i) => placed(name, i === 1 + (n % (looks.length - 1)) ? { ...look, size: "l" } : look)),
        );
        const grid = "display: grid; grid-template-columns: repeat(4, 22rem); gap: 1rem; grid-auto-flow: dense";
        await page.setViewportSize({ width: 1500, height: 800 });
        await inStyle(page, style, theme, SHEETS, `<div style="${grid}; align-items: start">${cells.join("")}</div>`);
        await page.addStyleTag({ content: STILL });
        await run(page);
        // One picture holds them all, and no more than them.
        const height = await page.evaluate(() => Math.ceil(document.body.getBoundingClientRect().bottom + 16));
        await page.setViewportSize({ width: 1500, height });
        // A long text runs on in a column outside; a short one stands where it is read.
        await page.locator(".widget-memo .widget-text").evaluateAll((all) => {
          for (const text of all) text.textContent = "Ask Mina about the prices.";
        });
        // Between two flaps of the counter stands no digit, and the fold is a thin line over them.
        await page.addStyleTag({
          content: `.widget-number-counter .widget-value::before { mask: none !important }
            .widget-number-counter .widget-value::after { content: none !important }`,
        });
        // The words that are seen: a row that found no room is out of the widget's rows.
        await page.locator(".widget").evaluateAll((all, count) => {
          all.forEach((widget, i) => {
            for (const el of widget.querySelectorAll<HTMLElement>(
              "h3, p, li, b, i, time, span, small, strong, button",
            )) {
              const box = el.getBoundingClientRect();
              const room = (el.closest(".widget-rows") ?? widget).getBoundingClientRect();
              const seen = box.right < room.right + 1 && box.left > room.left - 1 && box.bottom < room.bottom + 1;
              // The number of a mark is for a screen reader, in a box of one pixel, which may be turned.
              // A title that only a screen reader says covers the widget for its link, with its words far outside.
              const outside = parseFloat(getComputedStyle(el).textIndent) < -500;
              const shown =
                box.width > 1.5 && !outside && el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
              if (el.children.length || !el.textContent.trim() || !shown || !seen) continue;
              el.dataset["name"] =
                `${String(widget.classList.item(widget.classList.length - 1))} ${String(i % count)} ${el.textContent}`;
            }
          });
        }, looks.length);
        // An icon says something too: a tick, a cross, a door.
        await page.locator(".widget svg:not(.chart *)").evaluateAll((all, count) => {
          for (const icon of all) {
            const widget = icon.closest(".widget")!;
            const turn = [...document.querySelectorAll(".widget")].indexOf(widget) % count;
            const room = (icon.closest(".widget-rows") ?? widget).getBoundingClientRect();
            const box = icon.getBoundingClientRect();
            if (box.width < 1 || box.bottom > room.bottom + 1 || box.right > room.right + 1) continue;
            if (!icon.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
            (icon as SVGElement).dataset["name"] =
              `icon of ${String(widget.classList.item(widget.classList.length - 1))} ${String(turn)}`;
          }
        }, looks.length);
        const contrast = await wordContrast(page, ".widget [data-name]");
        const words = Object.keys(contrast).filter((name) => !name.startsWith("icon of "));
        expect(words.length).toBeGreaterThan(looks.length * 14);
        // The numbers beside a chart are among them.
        if (names.includes("bars")) expect(words).toContain("widget-bars 1 500");
        expect(
          Object.entries(contrast)
            .filter(([name, ratio]) => ratio < (name.startsWith("icon of ") ? 3 : 4.5))
            .map((e) => e.join(" ")),
        ).toEqual([]);
      });
