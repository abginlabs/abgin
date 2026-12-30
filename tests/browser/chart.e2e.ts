// Chart (docs/components/chart.md, @abgin/ui/chart): numbers as bars, a line, one split bar, or a heat grid. The marks are
// measured against the scale beside them, in every style, so a picture never says another number than the data. Each
// mark is read aloud with its name and its number, once, and the arrow keys go from mark to mark.

import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { CSS, open, pageErrors } from "./helpers.ts";
import { inStyle, STYLES, THEMES, wordContrast } from "./readable.ts";

const SHEETS = ["/packages/css/dist/components/chart.css"];
const STILL = "*, ::before, ::after { transition: none !important; animation: none !important }";
const WEEK = "Mon, Tue, Wed, Thu, Fri, Sat, Sun";
const chart = (classes: string, values: string, attributes = ""): string =>
  `<div class="chart ${classes}" data-values="${values}" aria-label="Orders" style="inline-size: 360px" ${attributes}></div>`;
const BARS = chart("chart-bars", "240, 310, 180, 420, 390, 150, 280", `data-labels="${WEEK}"`);
const LINE = chart("chart-line", "21000, 24500, 23800, 29000, 33500", `data-labels="Jan, Feb, Mar, Apr, May"`);

const mount = (page: Page): Promise<void> =>
  page.evaluate(async () => {
    const { chart } = await import("@abgin/ui/chart");
    const { tooltip } = await import("@abgin/ui/tooltip");
    for (const element of document.querySelectorAll<HTMLElement>(".chart")) chart.mount(element);
    tooltip.mount(document);
  });
const show = async (page: Page, html: string): Promise<void> => {
  await open(page, [CSS.all, ...SHEETS], html);
  await page.addStyleTag({ content: STILL });
  await mount(page);
};

/** The heights of a bar chart, in pixels up from its foot: where each bar begins and ends, and each number of the scale. */
const heights = (page: Page): Promise<{ bars: [number, number][]; scale: [string, number][]; plot: number }> =>
  page.locator(".chart").evaluate((element) => {
    const foot = element.getBoundingClientRect().bottom;
    const bars = [...element.querySelectorAll(":scope > i")].map((mark): [number, number] => {
      const { bottom, height } = getComputedStyle(mark, "::after");
      return [parseFloat(bottom), parseFloat(bottom) + parseFloat(height)];
    });
    const scale = [...element.querySelectorAll(".chart-scale > span")].map((tick): [string, number] => [
      tick.textContent,
      foot - tick.getBoundingClientRect().bottom,
    ]);
    return { bars, scale, plot: element.getBoundingClientRect().height };
  });

for (const style of STYLES)
  test(`${style}: a bar ends where the scale says its number is`, async ({ page }) => {
    const own = ["standard", "glass"].includes(style) ? [] : [`/packages/styles/dist/${style}/chart.css`];
    await inStyle(page, style, "light", [...SHEETS, ...own], BARS);
    await page.addStyleTag({ content: STILL });
    await mount(page);
    const { bars, scale } = await heights(page);
    expect(scale.map(([text]) => text)).toEqual(["0", "100", "200", "300", "400", "500"]);
    const [zero, top] = [scale[0]![1], scale.at(-1)![1]];
    [240, 310, 180, 420, 390, 150, 280].forEach((value, i) => {
      expect(bars[i]![0]).toBeCloseTo(zero, 0);
      expect(bars[i]![1]).toBeCloseTo(zero + (value / 500) * (top - zero), 0);
    });
  });

test("bars hang from zero when their number is under it", async ({ page }) => {
  await show(page, chart("chart-bars", "2400, -900, 1800", 'data-format="currency:USD"'));
  const { bars, scale } = await heights(page);
  const at = Object.fromEntries(scale);
  expect(Object.keys(at)).toEqual(["-$1,000", "$0", "$1,000", "$2,000", "$3,000"]);
  expect(bars[0]![0]).toBeCloseTo(at["$0"]!, 0);
  expect(bars[1]![1]).toBeCloseTo(at["$0"]!, 0);
  expect(bars[1]![0]).toBeCloseTo(at["$0"]! - (at["$1,000"]! - at["$0"]!) * 0.9, 0);
  // The stronger line is the one of zero.
  await expect(page.locator(".chart-scale > [data-base]")).toHaveText("$0");
});

test("the scale has round numbers, short when they are long, and keeps the ends you give", async ({ page }) => {
  const scale = async (values: string, attributes = "", shape = "chart-bars"): Promise<string[]> => {
    await show(page, chart(shape, values, attributes));
    return page.locator(".chart-scale > span").allTextContents();
  };
  // Whole things, such as orders, are never counted in halves.
  expect(await scale("1, 2, 1")).toEqual(["0", "1", "2"]);
  expect(await scale("3, 9, 5")).toEqual(["0", "2", "4", "6", "8", "10"]);
  expect(await scale("0.12, 0.46", 'data-format="percent"')).toEqual(["0%", "10%", "20%", "30%", "40%", "50%"]);
  expect(await scale("21000, 48200", 'data-format="currency:USD"', "chart-line")).toEqual([
    "$20K",
    "$30K",
    "$40K",
    "$50K",
  ]);
  expect(await scale("12, 30", 'data-max="100"')).toEqual(["0", "25", "50", "75", "100"]);
  expect(await scale("0, 0")).toEqual(["0", "1"]);
  // A small picture has none, and neither have bars that carry their numbers.
  for (const shape of [
    "chart-bars chart-plain",
    "chart-line chart-sm",
    "chart-bars chart-xs",
    "chart-bars chart-values",
  ])
    expect(await scale("3, 9, 5", "", shape), shape).toEqual([]);
});

test("the average is a line at its height, and its word takes the place of a number close to it", async ({ page }) => {
  await show(page, chart("chart-bars", "190, 210, 200", 'data-average="Avg"'));
  const { scale } = await heights(page);
  const at = Object.fromEntries(scale);
  const line = await page
    .locator(".chart")
    .evaluate(
      (element) =>
        element.getBoundingClientRect().bottom -
        element.querySelector(".chart-average")!.getBoundingClientRect().bottom,
    );
  expect(line).toBeCloseTo(at["200"]!, 0);
  await expect(page.locator(".chart-scale > [data-quiet]")).toHaveText("200");
  await page.locator(".chart").evaluate((element) => delete element.dataset["average"]);
  await expect(page.locator(".chart-average")).toHaveCount(0);
  await expect(page.locator(".chart-scale > [data-quiet]")).toHaveCount(0);
});

test("a line goes through each number, and its marks lie on it", async ({ page }) => {
  await show(page, LINE);
  const off = await page.locator(".chart").evaluate((element) => {
    const path = element.querySelector<SVGPathElement>("svg:last-of-type path")!;
    const matrix = path.getScreenCTM()!;
    const points = Array.from({ length: 2001 }, (_, i) =>
      path.getPointAtLength((path.getTotalLength() * i) / 2000).matrixTransform(matrix),
    );
    return [...element.querySelectorAll(":scope > i")].map((mark) => {
      const box = mark.getBoundingClientRect();
      const dot = getComputedStyle(mark, "::after");
      const x = box.left + box.width / 2;
      const y = box.bottom - parseFloat(dot.bottom) - parseFloat(dot.height) / 2;
      return Math.min(...points.map((point) => Math.hypot(point.x - x, point.y - y)));
    });
  });
  expect(off).toHaveLength(5);
  for (const distance of off) expect(distance).toBeLessThan(1);
});

test("a line runs from edge to edge with --ab-chart-side", async ({ page }) => {
  const style = "inline-size: 360px; --ab-chart-side: 0px";
  const line = `<div class="chart chart-line chart-plain" data-values="4, 9, 2, 7" aria-label="Orders"`;
  await show(page, `${line} style="${style}"></div>`);
  const sides = await page.locator(".chart").evaluate((element) => {
    const box = element.getBoundingClientRect();
    // The ends of the line itself: Firefox counts half of its thickness in the box of a path.
    const path = element.querySelector<SVGPathElement>("svg:last-of-type path")!;
    const at = (length: number): number => path.getPointAtLength(length).matrixTransform(path.getScreenCTM()!).x;
    return [at(0) - box.left, box.right - at(path.getTotalLength())];
  });
  for (const side of sides) expect(Math.abs(side)).toBeLessThan(1);
});

test("a line with few numbers makes no page wider, in both directions", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 600 });
  const wide = `<div class="chart chart-line chart-sm" data-values="5, 9" aria-label="Orders"></div>`;
  await show(page, `<div dir="ltr">${wide}</div><div dir="rtl">${wide}</div>`);
  expect(
    await page.locator("html").evaluate((root) => {
      root.scrollLeft = -500;
      const left = root.scrollLeft;
      root.scrollLeft = 500;
      return [left, root.scrollLeft];
    }),
  ).toEqual([0, 0]);
});

test("a split bar gives each part its share, and its legend names them", async ({ page }) => {
  const parts = 'data-labels="Card, Cash, Other" data-format="percent"';
  await show(page, chart("chart-split chart-values", "0.5, 0.3, 0.2", parts));
  const widths = await page
    .locator(".chart > i")
    .evaluateAll((marks) => marks.map((mark) => mark.getBoundingClientRect().width));
  [180, 108, 72].forEach((width, i) => {
    // Less by the gap between two parts.
    expect(widths[i]).toBeCloseTo(width - 2, 0);
  });
  await expect(page.locator(".chart-legend > *")).toHaveText(["Card50%", "Cash30%", "Other20%"]);
  // The parts of one color are steps apart, and a part can have a color of its own. Its name has the same one.
  const colors = (): Promise<string[]> =>
    page.locator(".chart > i").evaluateAll((marks) => marks.map((mark) => getComputedStyle(mark).backgroundColor));
  const names = (): Promise<string[]> =>
    page
      .locator(".chart-legend > *")
      .evaluateAll((all) => all.map((name) => getComputedStyle(name, "::before").backgroundColor));
  const steps = await colors();
  expect(new Set(steps).size).toBe(3);
  expect(await names()).toEqual(steps);
  await page.locator(".chart").evaluate((element) => {
    element.dataset["colors"] = "oklch(60% 0.2 25), oklch(60% 0.15 150), oklch(60% 0.1 260)";
  });
  await expect.poll(async () => (await colors()).some((color) => steps.includes(color))).toBe(false);
  expect(await names()).toEqual(await colors());
  // Each part knows where it begins, for a shape that is no bar.
  const from = await page
    .locator(".chart > i")
    .evaluateAll((marks) => marks.map((mark) => Number(mark.style.getPropertyValue("--ab-chart-from"))));
  [0, 0.5, 0.8].forEach((share, i) => {
    expect(from[i]).toBeCloseTo(share, 5);
  });
  // Under its maximum the rest of the bar stays free.
  await show(page, chart("chart-split", "32, 32", 'data-max="128"'));
  expect((await page.locator(".chart > i").first().boundingBox())!.width).toBeCloseTo(360 / 4 - 2, 0);
});

test("a heat grid sets each number under its column and beside its row", async ({ page }) => {
  await show(page, chart("chart-heat", "0, 2, 4, 6, , 10", 'data-columns="9, 10, 11" data-rows="Monday, Tuesday"'));
  const middle = (selector: string): Promise<{ x: number; y: number }[]> =>
    page.locator(selector).evaluateAll((all) =>
      all.map((one) => {
        const { left, top, width, height } = one.getBoundingClientRect();
        return { x: left + width / 2, y: top + height / 2 };
      }),
    );
  const [squares, columns, rows] = [
    await middle(".chart > i"),
    await middle(".chart-name:not(.chart-name-row)"),
    await middle(".chart-name-row"),
  ];
  squares.forEach((square, i) => {
    expect(square.x).toBeCloseTo(columns[i % 3]!.x, 0);
    // The first is the empty corner over the names of the rows.
    expect(square.y).toBeCloseTo(rows[1 + Math.floor(i / 3)]!.y, 0);
  });
  // The place with no number keeps its square, and says so.
  await expect(page.getByRole("listitem")).toHaveText([
    "Monday, 90",
    "Monday, 102",
    "Monday, 114",
    "Tuesday, 96",
    "Tuesday, 10–",
    "Tuesday, 1110",
  ]);
});

/** Whole pixels, with -0 as 0: Firefox can measure a hair under 0, which rounds to -0, and toEqual tells the two apart. */
const whole = (value: number): number => Math.round(value) + 0;

test("a heat grid fills the width of its place, and its height when it has one", async ({ page }) => {
  await show(page, chart("chart-heat", "0, 2, 4, 6, 8, 10", 'data-columns="9, 10, 11" data-rows="Monday, Tuesday"'));
  const measure = (): Promise<{ start: number; end: number; foot: number; height: number }> =>
    page.locator(".chart").evaluate((grid) => {
      const [box, name, last] = [
        grid,
        grid.querySelector(".chart-name-row")!,
        grid.querySelector("i:last-of-type")!,
      ].map((one) => one.getBoundingClientRect());
      return {
        start: name!.left - box!.left,
        end: box!.right - last!.right,
        foot: box!.bottom - last!.bottom,
        height: last!.height,
      };
    });
  const { start, end, height } = await measure();
  expect([start, end].map(whole)).toEqual([0, 0]);
  // In a wide place a square gets wider, not taller than --ab-chart-square.
  expect(height).toBeCloseTo(40, 0);
  await page.locator(".chart").evaluate((grid: HTMLElement) => {
    grid.style.blockSize = "260px";
    grid.style.setProperty("--ab-chart-square", "8rem");
  });
  expect(whole((await measure()).foot)).toBe(0);
});

test("chart-days goes down a week at a time, and so do the arrow keys", async ({ page }) => {
  const days = Array.from({ length: 21 }, (_, i) => i).join(",");
  await show(page, chart("chart-heat chart-days", days, 'data-columns="Jan, , Feb" data-rows="Mon, , Wed, , Fri, , "'));
  const at = await page
    .locator(".chart > i")
    .evaluateAll((marks) => marks.map((mark) => [mark.getBoundingClientRect().x, mark.getBoundingClientRect().y]));
  expect(at[6]![0]).toBe(at[0]![0]);
  expect(at[7]![1]).toBe(at[0]![1]);
  expect(at[7]![0]).toBeGreaterThan(at[0]![0]!);
  await page.locator(".chart > i").first().focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.locator(".chart > i").nth(7)).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(page.locator(".chart > i").nth(8)).toBeFocused();
});

test("new numbers move the marks, and a place with no number is left out with its name", async ({ page }) => {
  const errors = pageErrors(page);
  await show(page, BARS);
  await page.evaluate(async () => {
    const { setChart } = await import("@abgin/ui/chart");
    setChart(document.querySelector<HTMLElement>(".chart")!, [10, 20], ["A, B", "C"]);
  });
  const marks = page.locator(".chart > i");
  await expect(marks).toHaveText(["A, B10", "C20"]);
  await marks.first().evaluate((mark) => {
    mark.id = "same";
  });
  await page.locator(".chart").evaluate((element) => {
    element.dataset["values"] = "5, , x, 8";
    element.dataset["labels"] = "one, two, three, four";
  });
  await expect(marks).toHaveText(["one5", "four8"]);
  // The mark is the same one, so it can move to its new number.
  await expect(page.locator("#same")).toHaveText("one5");
  await page.locator(".chart").evaluate((element) => {
    element.dataset["values"] = "";
  });
  await expect(marks).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("one bar can stand out, by its name or as the last one", async ({ page }) => {
  await show(page, chart("chart-bars", "4, 6, 5", 'data-labels="Mon, Tue, Wed" data-current="last"'));
  await expect(page.locator('[aria-current="true"]')).toHaveText("Wed5");
  await page.locator(".chart").evaluate((element) => {
    element.dataset["current"] = "Tue";
  });
  await expect(page.locator('[aria-current="true"]')).toHaveText("Tue6");
  // Not by color alone: its name is stronger, too.
  const weights = await page
    .locator(".chart > i > span")
    .evaluateAll((names) => names.map((name) => Number(getComputedStyle(name).fontWeight)));
  expect(weights[1]).toBeGreaterThan(weights[0]!);
});

test("with many names some are shown, none on another, and all are read", async ({ page }) => {
  const days = Array.from({ length: 30 }, (_, i) => `${String(i + 1)} November`);
  await show(page, chart("chart-line", days.map((_, i) => 20 + (i % 9)).join(), `data-labels="${days.join()}"`));
  const shown = await page.locator(".chart > i > span:not([data-quiet])").evaluateAll((names) =>
    names.map((name) => {
      const words = document.createRange();
      words.selectNodeContents(name);
      const { left, right } = words.getBoundingClientRect();
      return [left, right] as const;
    }),
  );
  expect(shown.length).toBeGreaterThan(1);
  shown.slice(1).forEach(([left], i) => {
    expect(left).toBeGreaterThan(shown[i]![1]);
  });
  await expect(page.getByRole("listitem")).toHaveCount(30);
  await expect(page.getByRole("listitem").nth(3)).toHaveText("4 November23");
});

test("more names show when the chart gets wider, and none touch in a narrow one", async ({ page }) => {
  await show(
    page,
    chart("chart-bars", Array(12).fill(5).join(), 'data-labels="Jan,Feb,Mar,Apr,May,Jun,Jul,Aug,Sep,Oct,Nov,Dec"'),
  );
  const seen = (): Promise<number> => page.locator(".chart > i > span:not([data-quiet])").count();
  const wide = (width: number): Promise<void> =>
    page.locator(".chart").evaluate((element, size) => {
      element.style.inlineSize = `${String(size)}px`;
    }, width);
  const usual = await seen();
  await wide(150);
  await expect.poll(seen).toBeLessThan(usual);
  await wide(760);
  await expect.poll(seen).toBe(12);
});

test("a small place can leave out the scale and the names", async ({ page }) => {
  await show(page, BARS);
  const element = page.locator(".chart");
  const [before, height] = [await heights(page), (await element.boundingBox())!.height];
  await element.evaluate((el) => {
    el.style.setProperty("--ab-chart-scale", "0");
    el.style.setProperty("--ab-chart-names", "0");
  });
  for (const part of [".chart-scale", ".chart > i > span"])
    expect(
      await page
        .locator(part)
        .first()
        .evaluate((el) => el.checkVisibility({ opacityProperty: true })),
    ).toBe(false);
  // The bars take the room of the names, and the screen reader still has them.
  expect((await element.boundingBox())!.height).toBe(height);
  expect((await heights(page)).bars[0]![0]).toBeLessThan(before.bars[0]![0] - 10);
  await expect(page.getByRole("listitem").first()).toHaveText("Mon240");
});

test("a mark is read with its name and number once, and the arrow keys go from mark to mark", async ({ page }) => {
  await show(page, BARS);
  await expect(page.getByRole("list", { name: "Orders" })).toBeVisible();
  await expect(page.getByRole("listitem")).toHaveCount(7);
  const mark = page.locator(".chart > i");
  // One stop for the Tab key.
  await page.keyboard.press("Tab");
  await expect(mark.first()).toBeFocused();
  await expect(page.locator(".tooltip")).toBeVisible();
  await expect(page.locator(".tooltip")).toHaveText("Mon: 240");
  await expect(mark.first()).toHaveAccessibleName("Mon: 240");
  await expect(mark.first()).toHaveAccessibleDescription("");
  expect((await new AxeBuilder({ page }).include(".chart").analyze()).violations).toEqual([]);
  await page.keyboard.press("ArrowRight");
  await expect(mark.nth(1)).toBeFocused();
  await expect(page.locator(".tooltip")).toHaveText("Tue: 310");
  await page.keyboard.press("End");
  await expect(mark.last()).toBeFocused();
  await page.keyboard.press("Home");
  await expect(mark.first()).toBeFocused();
  // The mouse gets the same words anywhere over a bar's place, not only on the bar.
  const place = (await mark.nth(5).boundingBox())!;
  await page.mouse.move(place.x + 2, place.y + 4);
  await expect(page.locator(".tooltip")).toHaveText("Sat: 150");
});

test("role=img makes it one picture with one name", async ({ page }) => {
  await show(page, BARS.replace("<div ", '<div role="img" '));
  await expect(page.getByRole("img", { name: "Orders" })).toBeVisible();
  await expect(page.locator(".chart [tabindex]")).toHaveCount(0);
  await expect(page.locator(".tooltip")).toHaveCount(0);
});

test("from right to left the first bar and the first day are on the right, and the numbers keep the digits 0 to 9", async ({
  page,
}) => {
  await show(page, `<div dir="rtl" lang="fa">${BARS}${LINE}</div>`);
  const [bars, line] = [page.locator(".chart-bars"), page.locator(".chart-line")];
  for (const one of [bars, line]) {
    const all = await one.locator("> i").evaluateAll((marks) => marks.map((mark) => mark.getBoundingClientRect().x));
    expect(all).toEqual([...all].sort((a, b) => b - a));
  }
  await expect(bars.locator(".chart-scale > span").nth(1)).toHaveText("100");
  // The scale stands at the end side.
  const box = (await bars.boundingBox())!;
  const last = (await bars.locator("> i").last().boundingBox())!;
  expect(last.x - box.x).toBeGreaterThan(20);
  await bars.locator("> i").first().focus();
  await page.keyboard.press("ArrowLeft");
  await expect(bars.locator("> i").nth(1)).toBeFocused();
});

test("without the script, bars, a split bar and a heat grid draw what the page writes", async ({ page }) => {
  await open(
    page,
    [CSS.all, ...SHEETS],
    `<div class="chart chart-bars chart-values" role="list" aria-label="Orders" style="--ab-chart-max: 420">
      <i role="listitem" style="--ab-chart-value: 210"><span>Mon</span><b>210</b></i>
      <i role="listitem" style="--ab-chart-value: 420"><span>Tue</span><b>420</b></i></div>`,
  );
  const { bars } = await heights(page);
  expect(bars[0]![1] - bars[0]![0]).toBeCloseTo((bars[1]![1] - bars[1]![0]) / 2, 0);
  await expect(page.getByText("Tue")).toBeVisible();
  await expect(page.getByText("420")).toBeVisible();
});

test("words on a chart stay readable in every style and theme", async ({ page }) => {
  for (const style of STYLES)
    for (const theme of THEMES) {
      const own = ["standard", "glass"].includes(style) ? [] : [`/packages/styles/dist/${style}/chart.css`];
      await inStyle(
        page,
        style,
        theme,
        [...SHEETS, ...own],
        `<div class="card" data-surface="bar"><div class="card-body">${BARS.replace("<div ", '<div data-average="Avg" ')}
          ${chart("chart-bars chart-values", "4, 9, 6", 'data-labels="A, B, C"')}
          ${chart("chart-split chart-values", "5, 3", 'data-labels="Card, Cash"')}</div></div>`,
      );
      await page.addStyleTag({ content: STILL });
      await mount(page);
      const words =
        ".chart-scale > span:not([data-quiet]), .chart-average, .chart-bars > i > span, .chart-bars.chart-values > i > b, .chart-legend > * > b";
      const low = Object.entries(await wordContrast(page, words)).filter(([, contrast]) => contrast < 4.5);
      expect(low, `${style}, ${theme}`).toEqual([]);
    }
});

test("in forced colors the marks are drawn in the system's text color", async ({ page }) => {
  await page.emulateMedia({ forcedColors: "active" });
  await show(page, `${BARS}${chart("chart-heat", "0, 5, 10")}`);
  const seen = await page.evaluate(() => {
    const probe = document.body.appendChild(document.createElement("i"));
    probe.style.cssText = "forced-color-adjust: none; background: CanvasText";
    return [
      getComputedStyle(document.querySelector(".chart-bars > i")!, "::after").backgroundColor,
      getComputedStyle(probe).backgroundColor,
      // The more, the bigger its middle.
      ...[...document.querySelectorAll(".chart-heat > i")].map((mark) => getComputedStyle(mark).backgroundSize),
    ];
  });
  expect(seen[0]).toBe(seen[1]);
  expect(seen.slice(2)).toEqual(["0% 0%", "50% 50%", "100% 100%"]);
});

test("the marks move to new numbers, and stand still with reduced motion", async ({ page }) => {
  await open(page, [CSS.all, ...SHEETS], BARS);
  await mount(page);
  const time = (): Promise<string> =>
    page
      .locator(".chart > i")
      .first()
      .evaluate((mark) => getComputedStyle(mark, "::after").transitionDuration);
  expect(parseFloat(await time())).toBeGreaterThan(0.1);
  await page.emulateMedia({ reducedMotion: "reduce" });
  expect(Math.max(...(await time()).split(",").map(parseFloat))).toBeLessThan(0.02);
});
