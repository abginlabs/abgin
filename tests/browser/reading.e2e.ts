import { expect, test, type Page } from "@playwright/test";
import { open, pageErrors } from "./helpers.ts";

const PAGE = "/apps/playground/dist/reading.html";
const LONG_URL =
  "https://example.test/packages/framework/setup/reference/design/advanced-configuration-and-rendering-options#choose-a-theme";
const SOURCE = ["const options = {", '  theme: "dark",', `  docs: "${LONG_URL}",`, "};", ""].join("\n");

declare global {
  interface Window {
    clipboardWrites: string[];
  }
}

async function openReading(page: Page): Promise<void> {
  await page.goto(PAGE);
  await expect(page.locator("html")).toHaveAttribute("data-ready", "true");
}

async function noPageOverflow(page: Page): Promise<void> {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(
    true,
  );
}

test("Code is semantic and long source scrolls with the keyboard inside RTL prose", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await openReading(page);
  await page.getByLabel("Direction").selectOption("rtl");
  const inline = page.locator("#reading-article p > .code-inline").first();
  const short = page.locator("#install-example pre");
  const long = page.getByRole("region", { name: "app-config.ts TypeScript" });
  await expect(inline).toHaveJSProperty("localName", "code");
  await expect(short).toHaveJSProperty("localName", "pre");
  expect(await short.getAttribute("tabindex")).toBeNull();
  await expect(long).toHaveAccessibleDescription(/removes the old theme/);
  await expect(long).toHaveCSS("direction", "ltr");
  await expect(page.locator("#reading-article")).toHaveCSS("direction", "rtl");
  await expect(page.locator("#mixed-article .code-inline")).toHaveCSS("direction", "ltr");
  await expect(page.locator("#mixed-article [lang=ar]")).toHaveCSS("direction", "rtl");
  expect(await long.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
  await noPageOverflow(page);
  await page.getByRole("button", { name: "Add copy button" }).focus();
  await page.keyboard.press("Tab");
  await expect(long).toBeFocused();
  await expect(long).toHaveCSS("outline-style", "solid");
  await page.keyboard.press("ArrowRight");
  await expect.poll(() => long.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0);
});

test("Code line decoration leaves an explicit final source and readable theme colors", async ({ page }) => {
  const errors = pageErrors(page);
  const requests: string[] = [];
  page.on("request", (request) => requests.push(new URL(request.url()).pathname));
  await page.addInitScript(() => {
    const canvas = HTMLCanvasElement.prototype;
    const getContext = Object.getOwnPropertyDescriptor(canvas, "getContext")?.value as (
      this: HTMLCanvasElement,
      id: string,
      options?: unknown,
    ) => unknown;
    canvas.getContext = function (this: HTMLCanvasElement, id: string, options?: unknown) {
      if (id.startsWith("webgl")) throw new Error("Unexpected WebGL context");
      return getContext.call(this, id, options);
    } as typeof canvas.getContext;
  });
  await openReading(page);
  await page.addScriptTag({ url: "/tests/browser/fixtures/probe.js" });
  const diff = page.locator("#config-diff");
  expect(await diff.textContent()).toBe(
    ["const options = {", '  theme: "light",', '  theme: "dark",', `  docs: "${LONG_URL}",`, "};"].join("\n"),
  );
  expect(await page.locator("#config-source").textContent()).toBe(SOURCE);
  const lines = page.locator(".code-line-highlight, .code-line-added, .code-line-removed");
  const flags = await lines.evaluateAll((elements) =>
    elements.map((el) => ["::before", "::after"].map((side) => getComputedStyle(el, side).content).join(" ")),
  );
  expect(flags).toHaveLength(3);
  expect(new Set(flags).size).toBe(3);
  expect(flags.join("")).toContain("*");
  expect(flags.join("")).toContain("+");
  expect(flags.join("")).toContain("−");
  for (const theme of ["light", "dark"]) {
    await page.getByLabel("Theme").selectOption(theme);
    const measures = async () =>
      page.locator(".code-inline, .code-block, .code-line, #config-example .code-scroll").evaluateAll((elements) =>
        elements.map((el) => {
          const contrast = window.probe.textContrast(el);
          return { opaque: contrast.alpha, minimum: Math.min(contrast.black, contrast.white) };
        }),
      );
    await page.getByLabel("Design").selectOption("standard");
    const standard = await measures();
    await page.getByLabel("Design").selectOption("glass");
    expect(await measures()).toEqual(standard);
    for (const { opaque, minimum } of standard.filter((measure) => measure.opaque > 0)) {
      expect(opaque).toBe(1);
      expect(minimum).toBeGreaterThanOrEqual(4.5);
    }
    expect(standard.some((measure) => measure.opaque === 1)).toBe(true);
  }
  expect(errors).toEqual([]);
  expect(
    requests.filter((path) => /\/assets\/(glass|engine|webgl|motion)-/i.test(path) && path.endsWith(".js")),
  ).toEqual([]);
  await expect(page.locator("canvas, [data-abgin-layer]")).toHaveCount(0);
});

test("Prose isolates nested component styles and inherited typography in a neutral excluded child", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openReading(page);
  const article = page.locator("#reading-article");
  const wide = page.locator("#wide-article");
  expect(await article.evaluate((el) => el.clientWidth)).toBeLessThan(await wide.evaluate((el) => el.clientWidth));
  await expect(page.getByRole("link", { name: "configuration example" })).toHaveCSS(
    "text-decoration-line",
    "underline",
  );
  const semantic = await wide.evaluate((el) =>
    [...el.querySelectorAll("h2, blockquote, ol, ol ul, dl, hr, figure, table, figcaption")].map(
      (node) => node.localName,
    ),
  );
  expect(semantic).toEqual(["h2", "blockquote", "ol", "ul", "dl", "hr", "figure", "table", "figcaption"]);
  await expect(page.getByRole("table", { name: "Stylesheet entry points" })).toBeVisible();

  for (const [theme, direction, design] of [
    ["light", "ltr", "standard"],
    ["dark", "rtl", "standard"],
    ["light", "rtl", "glass"],
    ["dark", "ltr", "glass"],
  ] as const) {
    await page.getByLabel("Theme").selectOption(theme);
    await page.getByLabel("Direction").selectOption(direction);
    await page.getByLabel("Design").selectOption(design);
    const mismatches = await page.locator("#excluded-preview").evaluate((sample) => {
      const outside = sample.cloneNode(true) as HTMLElement;
      outside.removeAttribute("id");
      outside.removeAttribute("class");
      sample.closest(".prose")?.after(outside);
      const nodes = (root: Element) => [
        ...root.querySelectorAll(".card, .card-body, h3, p, a, table, th, td, code, button"),
      ];
      const expected = nodes(outside);
      const properties = [
        "font-family",
        "font-size",
        "line-height",
        "font-weight",
        "color",
        "direction",
        "background-color",
        "text-decoration-line",
        "margin-block-start",
        "margin-block-end",
        "padding-inline-start",
        "border-block-end-width",
      ];
      const differences = nodes(sample).flatMap((node, index) => {
        const actualStyle = getComputedStyle(node);
        const expectedStyle = getComputedStyle(expected[index]!);
        return properties
          .filter((property) => actualStyle.getPropertyValue(property) !== expectedStyle.getPropertyValue(property))
          .map((property) => `${node.localName} ${property}`);
      });
      outside.remove();
      return differences;
    });
    expect(mismatches).toEqual([]);
  }
});

test("Prose keeps pictures inside with their shape, has sizes, and gives Persian taller lines", async ({ page }) => {
  await open(
    page,
    ["/packages/css/dist/standard.css", "/packages/css/dist/prose.css"],
    `<div style="inline-size: 400px"><article class="prose" id="normal"><p>Text</p><img id="photo" width="1600" height="800" alt="">
     <video id="film" width="1280" height="720"></video></article>
     <article class="prose prose-lg" id="large"><h2>Title</h2><p>Text</p></article>
     <article class="prose" lang="fa" dir="rtl" id="persian"><p>متن</p></article></div>`,
  );
  const size = (id: string) => page.locator(id).evaluate((el) => [el.clientWidth, el.clientHeight]);
  await page.locator("#photo").evaluate(async (img: HTMLImageElement) => {
    const canvas = Object.assign(document.createElement("canvas"), { width: 1600, height: 800 });
    img.src = canvas.toDataURL();
    await img.decode();
  });
  expect(await size("#photo")).toEqual([400, 200]);
  expect((await size("#film"))[0]).toBe(400);
  const type = (id: string) =>
    page.locator(`${id} p`).evaluate((el) => {
      const { fontSize, lineHeight } = getComputedStyle(el);
      return [parseFloat(fontSize), parseFloat(lineHeight)] as const;
    });
  const [normal, large, persian] = [await type("#normal"), await type("#large"), await type("#persian")];
  expect(large[0] / normal[0]).toBeCloseTo(1.125, 2);
  expect(persian[1] / normal[1]).toBeCloseTo(1.15, 2);
});

test("Prose reflows long links, tables, and disclosures at 200% text size and prints code legibly", async ({
  page,
}) => {
  await openReading(page);
  await page.addScriptTag({ url: "/tests/browser/fixtures/probe.js" });
  await page.setViewportSize({ width: 320, height: 800 });
  await page.evaluate(() => {
    document.documentElement.style.fontSize = "200%";
  });
  await page.getByRole("link", { name: "configuration example" }).evaluate((link, label) => {
    link.textContent = label;
  }, LONG_URL);
  await page.getByText("Source after the change", { exact: true }).click();
  await expect(page.locator("#config-source")).toBeVisible();
  await noPageOverflow(page);
  expect(await page.locator("#release-table").evaluate((el) => el.getBoundingClientRect().width)).toBeLessThan(320);
  await page.getByLabel("Theme").selectOption("dark");
  await page.emulateMedia({ media: "print" });
  await expect(page.getByLabel("Example settings")).toBeHidden();
  await expect(page.locator("#config-example pre")).toHaveCSS("white-space", "pre-wrap");
  await expect(page.locator("#config-example pre")).toHaveCSS("overflow-x", "visible");
  await expect(page.locator("#config-source")).toBeVisible();
  const text = page.locator("#reading-article > p").first();
  expect(
    await text.evaluate((el) => window.probe.luminance(window.probe.rgba(getComputedStyle(el).color))),
  ).toBeLessThan(0.1);
  await noPageOverflow(page);
});

test("Kbd is noninteractive, sizes scale, and a long chord wraps in the available direction", async ({ page }) => {
  await openReading(page);
  await page.setViewportSize({ width: 320, height: 800 });
  const article = page.locator("#mixed-article");
  const small = article.locator(".kbd-sm");
  const large = article.locator(".kbd-lg");
  await expect(small).toHaveJSProperty("localName", "kbd");
  expect(await small.getAttribute("role")).toBeNull();
  expect(await small.getAttribute("tabindex")).toBeNull();
  await expect(article.locator(".kbd-group")).toHaveCSS("direction", "ltr");
  const fontSize = (el: Element) => Number.parseFloat(getComputedStyle(el).fontSize);
  expect(await large.evaluate(fontSize)).toBeGreaterThan(await small.evaluate(fontSize));
  const group = article.locator(".kbd-group");
  const wrap = await group.evaluate((el) => {
    const row = el.parentElement!;
    row.style.inlineSize = "10rem";
    el.insertAdjacentHTML("beforeend", ' + <kbd class="kbd kbd-lg">Print Screen</kbd>');
    const keys = [...el.querySelectorAll("kbd")];
    return Math.abs(keys[0]!.getBoundingClientRect().top - keys[2]!.getBoundingClientRect().top);
  });
  expect(wrap).toBeGreaterThan(6);
  await noPageOverflow(page);

  const light = await small.evaluate((el) => getComputedStyle(el).backgroundColor);
  await page.getByLabel("Theme").selectOption("dark");
  await page.getByLabel("Design").selectOption("glass");
  expect(await small.evaluate((el) => getComputedStyle(el).backgroundColor)).not.toBe(light);
  await expect(small).toHaveCSS("backdrop-filter", "none");
});

test("forced colors keep key borders and diff marks available", async ({ page }) => {
  await page.emulateMedia({ forcedColors: "active" });
  await openReading(page);
  test.skip(!(await page.evaluate(() => matchMedia("(forced-colors: active)").matches)), "Forced colors unavailable");
  await expect(page.locator(".kbd").first()).toHaveCSS("border-top-style", "solid");
  const row = page.locator(".code-line-added");
  expect(
    await row.evaluate((el) =>
      ["::before", "::after"].some((side) => getComputedStyle(el, side).content.includes("+")),
    ),
  ).toBe(true);
});

test("Clipboard controls are scoped to copied source, support dynamic triggers, and preserve focus", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const writes: string[] = [];
    window.clipboardWrites = writes;
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText(text: string) {
          writes.push(text);
          return Promise.resolve();
        },
      },
    });
  });
  await openReading(page);
  const copy = page.getByRole("button", { name: "Copy final source" });
  await copy.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("#config-status")).toHaveText("Copied.");
  await expect(copy).toBeFocused();
  await page.getByRole("button", { name: "Try a missing source" }).click();
  await expect(page.locator("#config-status")).toContainText("Couldn't copy.");
  await page.getByRole("button", { name: "Add copy button" }).click();
  await page.getByRole("button", { name: "Copy command again" }).click();
  await expect(page.locator("#install-status")).toHaveText("Copied.");
  expect(await page.evaluate(() => window.clipboardWrites)).toEqual([SOURCE, "pnpm add abgin"]);
});

test("secure-origin copy preserves the final source in the system clipboard", async ({ context, page }, info) => {
  test.skip(
    info.project.name !== "chromium",
    "The component picker covers Edge. Playwright cannot grant Firefox clipboard reads.",
  );
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await openReading(page);
  expect(await page.evaluate(() => isSecureContext && typeof navigator.clipboard.writeText === "function")).toBe(true);
  await page.getByRole("button", { name: "Copy final source" }).click();
  await expect(page.locator("#config-status")).toHaveText("Copied.");
  expect(await page.evaluate(async () => (await navigator.clipboard.readText()).replaceAll("\r\n", "\n"))).toBe(SOURCE);
});

test("selective assets render both Code roots, Prose, and Kbd without the full bundle", async ({ page }) => {
  const root = "/packages/css/dist";
  await open(
    page,
    ["tokens.css", "base.css", "components/code.css", "components/kbd.css", "prose.css"].map(
      (path) => `${root}/${path}`,
    ),
    `<article class="prose prose-reading">
       <h1>Example</h1>
       <p>Run <code class="code-inline">pnpm install</code> and press <kbd class="kbd kbd-lg">Enter</kbd>.</p>
       <figure class="code-block"><pre class="code-scroll"><code>pnpm install</code></pre></figure>
     </article>`,
  );
  await expect(page.locator(".code-scroll")).toHaveCSS("overflow-x", "auto");
  await expect(page.locator(".code-inline")).toHaveCSS("unicode-bidi", "isolate");
  await expect(page.locator(".kbd")).toHaveCSS("border-bottom-style", "solid");
  await expect(page.locator(".prose-reading")).toHaveCSS("max-inline-size", /px$/);
});

test.describe("CSS-only reading", () => {
  test.use({ javaScriptEnabled: false });

  test("article, examples, and shortcut labels render without behavior", async ({ page }) => {
    await page.goto(PAGE);
    await expect(page.getByRole("heading", { name: "Run a local build" })).toBeVisible();
    await expect(page.locator("#install-command")).toHaveText("pnpm add abgin");
    await expect(page.locator("#mixed-article .kbd-sm")).toBeVisible();
    await expect(page.getByRole("button", { name: "Copy command" })).toHaveCount(0);
    await expect(page.locator("html[data-ready]")).toHaveCount(0);
  });
});
