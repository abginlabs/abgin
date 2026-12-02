import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { pageErrors } from "./helpers.ts";

// These CSS-only compositions do not need the headed software-WebGL display shared by Linux workers.
test.use({ headless: true });

async function openCompositions(page: Page): Promise<void> {
  await page.goto("/apps/playground/dist/compositions.html");
  await expect(page.locator("html")).toHaveAttribute("data-ready", "true");
}

async function expectNoPageOverflow(page: Page): Promise<void> {
  const { scrollWidth, clientWidth } = await page.locator("html").evaluate((element) => ({
    scrollWidth: element.scrollWidth,
    clientWidth: element.clientWidth,
  }));
  expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
}

test("static Alert callouts, lists, and nested Code stay readable in a Prose card", async ({ page }) => {
  const errors = pageErrors(page);
  await page.setViewportSize({ width: 320, height: 800 });
  await openCompositions(page);
  await page.addScriptTag({ url: "/tests/browser/fixtures/probe.js" });
  await page.evaluate(() => {
    document.documentElement.style.fontSize = "200%";
  });

  const card = page.locator("#reading-card");
  await expect(page.getByRole("region", { name: "Reading surface" })).toHaveCSS(
    "background-image",
    /^linear-gradient\(/,
  );
  const callouts = card.locator(".alert");
  await expect(card.getByRole("listitem")).toHaveCount(2);
  await expect(card.getByRole("figure")).toHaveAccessibleName("Install the package");
  await expect(card.locator("figure pre > code")).toHaveText("pnpm add abgin");
  await expect(callouts.locator("h4")).toHaveText(["Selective imports", "Optional styles", "Ready to try"]);
  await expect(callouts.locator("p > code.code-inline")).toHaveCount(2);
  await expect(card.locator('[role="alert"], [aria-live]')).toHaveCount(0);
  const link = card.getByRole("link", { name: "reference table" });
  await expect(link).toHaveCSS("text-decoration-line", "underline");
  await link.focus();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  await expect(link).toBeFocused();
  await expect(link).toHaveCSS("outline-style", "solid");

  for (const [theme, appearance] of [
    ["light", "standard"],
    ["dark", "standard"],
    ["light", "glass"],
    ["dark", "glass"],
  ] as const) {
    await page.getByLabel("Theme").selectOption(theme);
    await page.getByLabel("Appearance").selectOption(appearance);
    const contrast = await card.evaluate((element) => {
      const probe = window.probe;
      const cardBackground = probe.rgba(getComputedStyle(element).backgroundColor);
      return [...element.querySelectorAll(".alert h4, .alert p, .alert a, .alert .code-inline")].map((node) => {
        const style = getComputedStyle(node);
        const nodeBackground = probe.rgba(style.backgroundColor);
        const alertBackground = probe.rgba(getComputedStyle(node.closest(".alert")!).backgroundColor);
        const background =
          nodeBackground[3] > 0 ? nodeBackground : alertBackground[3] > 0 ? alertBackground : cardBackground;
        return probe.ratio(probe.rgba(style.color), background);
      });
    });
    expect(Math.min(...contrast), `${theme} ${appearance} callout contrast`).toBeGreaterThanOrEqual(4.5);
    await expectNoPageOverflow(page);
  }
  await expect(page.locator("canvas, [data-abgin-layer]")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("the API reference is a native table in Prose with locally scrollable narrow columns", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await openCompositions(page);
  const region = page.getByRole("region", { name: "Scrollable API reference" });
  const table = region.getByRole("table", { name: "Component classes, tokens, and functions" });
  await expect(table).toHaveCSS("display", "table");
  await expect(table.getByRole("columnheader")).toHaveText(["Name", "Default or options", "Description"]);
  await expect(table.getByRole("rowheader").locator("code")).toHaveText([
    "menu-sm",
    "--ab-background-position",
    "select(tab: HTMLElement): boolean",
    "--ab-material-legibility-floor-soft",
  ]);
  expect(await region.evaluate((element) => element.scrollWidth > element.clientWidth)).toBe(true);
  await expectNoPageOverflow(page);
  await page.getByRole("link", { name: "preview and source" }).focus();
  await page.keyboard.press("Tab");
  await expect(region).toBeFocused();
  await expect(region).toHaveCSS("outline-style", "solid");
  await expect(region).toBeInViewport();
  // Render the focus-induced page scroll before sending a key to the table's own scrollport.
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            resolve();
          });
        });
      }),
  );
  await page.keyboard.press("ArrowRight");
  await expect.poll(() => region.evaluate((element) => element.scrollLeft)).toBeGreaterThan(0);

  await page.getByLabel("Direction").selectOption("rtl");
  await expect(table).toHaveCSS("direction", "rtl");
  await expect(table.getByRole("rowheader").first().locator("code")).toHaveCSS("direction", "ltr");
  await expectNoPageOverflow(page);
});

for (const direction of ["ltr", "rtl"]) {
  test(`Preview and Code tabs preserve the preview and support copy by keyboard in ${direction}`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: {
          writeText(text: string): Promise<void> {
            document.documentElement.dataset["copiedExample"] = text;
            return Promise.resolve();
          },
        },
      });
    });
    await openCompositions(page);
    await page.getByLabel("Direction").selectOption(direction);
    const preview = page.getByRole("tab", { name: "Preview" });
    const code = page.getByRole("tab", { name: "Code" });
    await expect(preview).toHaveAttribute("aria-selected", "true");
    await expect(page.getByRole("tabpanel", { name: "Preview" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Copy HTML example" })).toHaveCount(0);

    const differences = await page.locator("#preview-card").evaluate((card) => {
      const comparison = card.cloneNode(true) as HTMLElement;
      comparison.removeAttribute("id");
      for (const node of comparison.querySelectorAll("[id]")) node.removeAttribute("id");
      card.closest(".prose")?.after(comparison);
      const differences = ["h3", "p", "a"].flatMap((selector) => {
        const actual = getComputedStyle(card.querySelector(selector)!);
        const expected = getComputedStyle(comparison.querySelector(selector)!);
        return ["font-size", "line-height", "color", "text-decoration-line", "margin-block-start", "margin-block-end"]
          .filter((name) => actual.getPropertyValue(name) !== expected.getPropertyValue(name))
          .map((name) => `${selector} ${name}`);
      });
      comparison.remove();
      return differences;
    });
    expect(differences).toEqual([]);

    await preview.focus();
    await page.keyboard.press(direction === "ltr" ? "ArrowRight" : "ArrowLeft");
    await expect(code).toBeFocused();
    await expect(code).toHaveAttribute("aria-selected", "true");
    await expect(page.getByRole("link", { name: "View fields" })).toHaveCount(0);
    const panel = page.getByRole("tabpanel", { name: "Code" });
    const copy = panel.getByRole("button", { name: "Copy HTML example" });
    const reset = panel.getByRole("button", { name: "Reset example" });
    const source = panel.getByRole("region", { name: "Build report markup HTML" });
    await expect(source).toHaveCSS("direction", "ltr");
    expect(await source.evaluate((element) => element.scrollWidth > element.clientWidth)).toBe(true);
    await expectNoPageOverflow(page);
    await expect(reset).toBeDisabled();
    await expect(panel.locator("button svg[aria-hidden=true][focusable=false]")).toHaveCount(2);
    await page.keyboard.press("Tab");
    await expect(copy).toBeFocused();
    await expect(copy).toHaveCSS("outline-style", "solid");
    await expect(copy).toHaveAccessibleDescription("Copies the example markup to the clipboard");
    const tooltip = page.getByRole("tooltip");
    await expect(tooltip).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(tooltip).toBeHidden();
    await page.keyboard.press("Enter");
    await expect(panel.getByRole("status")).toHaveText("Copied.");
    await expect(page.locator("html")).toHaveAttribute(
      "data-copied-example",
      (await source.locator("code").textContent()) ?? "",
    );
    await expect(copy).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(source).toBeFocused();
    await page.keyboard.press("ArrowRight");
    await expect.poll(() => source.evaluate((element) => element.scrollLeft)).toBeGreaterThan(0);
  });

  test(`native disclosure remains keyboard accessible inside the inline-start drawer in ${direction}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await openCompositions(page);
    await page.getByLabel("Direction").selectOption(direction);
    const open = page.getByRole("button", { name: "Open navigation drawer" });
    const drawer = page.getByRole("dialog", { name: "Documentation navigation" });
    const summary = drawer.locator("summary");
    const link = page.getByRole("link", { name: "Reference fields" });
    await expect(drawer).toHaveCount(0);
    await expect(link).toHaveCount(0);

    await open.focus();
    await page.keyboard.press("Enter");
    await expect(drawer).toBeVisible();
    await expect(drawer).toHaveCSS("direction", direction);
    await expect(drawer.getByRole("button", { name: "Close navigation" })).toBeFocused();
    await expect
      .poll(() =>
        drawer.evaluate((element) => {
          const rect = element.getBoundingClientRect();
          return getComputedStyle(element).direction === "rtl"
            ? Math.abs(window.innerWidth - rect.right)
            : Math.abs(rect.left);
        }),
      )
      .toBeLessThan(1);
    await expect(summary).toHaveText("Drawer examples");
    await expect(link).toHaveCount(0);
    await page.keyboard.press("Tab");
    await expect(summary).toBeFocused();
    await page.keyboard.press("Space");
    await expect(drawer.locator("details")).toHaveAttribute("open");
    await expect(link).toBeVisible();
    await expect(link).toHaveAttribute("aria-current", "page");
    await page.keyboard.press("Tab");
    await expect(link).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(drawer).toHaveCount(0);
    await expect(link).toHaveCount(0);
    await expect(open).toBeFocused();
  });
}

test("the composition fixture passes an accessibility audit in Standard Light and dark CSS Glass", async ({ page }) => {
  await openCompositions(page);
  for (const [theme, appearance, direction] of [
    ["light", "standard", "ltr"],
    ["dark", "glass", "rtl"],
  ] as const) {
    await page.locator("html").evaluate(
      (element, [theme, appearance, direction]) => {
        element.dataset["theme"] = theme;
        element.dataset["appearance"] = appearance;
        element.setAttribute("dir", direction);
      },
      [theme, appearance, direction] as const,
    );
    // Audit the colors of the selected appearance once its transitions finish.
    await page.waitForFunction(() =>
      document
        .getAnimations()
        .every(
          (animation) =>
            !("transitionProperty" in animation) || (!animation.pending && animation.playState !== "running"),
        ),
    );
    const result = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    expect(result.violations).toEqual([]);
  }
});

for (const reducedMotion of ["no-preference", "reduce"] as const) {
  test(`composition text stays readable during palette changes with motion set to ${reducedMotion}`, async ({
    page,
  }, info) => {
    const opticalRequests: string[] = [];
    page.on("request", (request) => {
      const path = new URL(request.url()).pathname;
      if (/(?:\/packages\/glass\/|\/(?:engine|webgl-backend|motion-scene)[-.])/.test(path)) opticalRequests.push(path);
    });
    await page.emulateMedia({ reducedMotion });
    await openCompositions(page);
    await page.addScriptTag({ url: "/tests/browser/fixtures/probe.js" });
    const samples = await page.evaluate(async () => {
      const root = document.documentElement;
      const probe = window.probe;
      const targets = ["#tab-source", "#preview-card .btn-primary", 'select[name="theme"]'].map((selector) => {
        const element = document.querySelector(selector)!;
        const layers: Element[] = [];
        for (let layer: Element | null = element; layer; layer = layer.parentElement) layers.unshift(layer);
        return { selector, element, layers };
      });
      const [standardLight, standardDark, glassLight, glassDark] = [
        ["light", "standard"],
        ["dark", "standard"],
        ["light", "glass"],
        ["dark", "glass"],
      ] as const;
      const switches = [
        [standardLight, standardDark],
        [standardDark, standardLight],
        [glassLight, glassDark],
        [glassDark, glassLight],
        [standardLight, glassDark],
        [glassDark, standardLight],
        [standardLight, glassLight],
        [glassLight, standardLight],
        [standardDark, glassDark],
        [glassDark, standardDark],
      ] as const;
      const setPalette = ([theme, appearance]: (typeof switches)[number][number]) => {
        root.dataset["theme"] = theme;
        root.dataset["appearance"] = appearance;
      };
      const read = (phase: string) => ({
        phase,
        time: performance.now(),
        text: targets.map(({ selector, element, layers }) => {
          const style = getComputedStyle(element);
          // These text locations are over uniform fills. The select's gradients draw only its arrow.
          const fills = layers.map((layer) => getComputedStyle(layer).backgroundColor);
          const background = fills.reduce((under, fill) => probe.over(probe.rgba(fill), under), [255, 255, 255]);
          const foreground = probe.over(probe.rgba(style.color), background);
          return {
            selector,
            color: style.color,
            fills,
            foreground,
            background,
            ratio: probe.ratio(foreground, background),
            transitionProperty: style.transitionProperty,
            transitionDuration: style.transitionDuration,
          };
        }),
      });
      const transitions = () =>
        document.getAnimations().filter((animation): animation is CSSTransition => {
          if (!(animation instanceof CSSTransition) || !(animation.effect instanceof KeyframeEffect)) return false;
          const { target } = animation.effect;
          return (
            targets.some(({ layers }) => layers.some((layer) => layer === target)) &&
            ["color", "background-color"].includes(animation.transitionProperty)
          );
        });
      const nextFrame = () => new Promise<number>((resolve) => requestAnimationFrame(resolve));
      const settle = () => Promise.allSettled(transitions().map(({ finished }) => finished));
      const results = [];
      for (const [from, to] of switches) {
        setPalette(from);
        await settle();
        const frames = [read("initial")];
        setPalette(to);
        frames.push(read("start"));
        const running = transitions();
        const paletteTransitions = running.map(({ transitionProperty, effect }) => ({
          property: transitionProperty,
          duration: Number(effect?.getComputedTiming().duration),
        }));
        for (const animation of running) animation.pause();
        if (running.length) {
          for (const progress of [0, 0.125, 0.25, 0.5, 0.75, 0.99]) {
            for (const [index, animation] of running.entries()) {
              animation.currentTime = paletteTransitions[index]!.duration * progress;
            }
            frames.push(read(`progress ${progress}`));
          }
        }
        for (const animation of running) animation.finish();
        frames.push(read("final"));
        results.push({ from, to, paletteTransitions, frames });
      }

      setPalette(standardLight);
      await settle();
      await nextFrame();
      const live = [read("live initial")];
      setPalette(glassDark);
      live.push(read("live start"));
      for (let frame = 1; frame <= 8; frame++) {
        await nextFrame();
        live.push(read(`live frame ${frame}`));
      }
      await settle();
      live.push(read("live final"));
      return { results, live };
    });

    await info.attach("palette-contrast", {
      body: JSON.stringify({ reducedMotion, opticalRequests, ...samples }),
      contentType: "application/json",
    });
    expect(opticalRequests).toEqual([]);
    const checkReadability = (frames: typeof samples.live, context: string) => {
      for (const { phase, text } of frames) {
        for (const { selector, ratio } of text) {
          expect.soft(ratio, `${context}, ${phase}, ${selector}`).toBeGreaterThanOrEqual(4.5);
        }
      }
    };
    for (const { from, to, paletteTransitions, frames } of samples.results) {
      const context = `${from.join(" ")} to ${to.join(" ")}`;
      checkReadability(frames, context);
      expect.soft(paletteTransitions, context).toEqual([]);
    }
    checkReadability(samples.live, "live Standard Light to CSS Glass Dark");
  });
}

test("the Code tab and primary example link retain their hover transitions", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await openCompositions(page);
  expect(await page.evaluate(() => matchMedia("(hover: hover)").matches), "desktop hover media capability").toBe(true);
  for (const target of [page.getByRole("tab", { name: "Code" }), page.getByRole("link", { name: "View fields" })]) {
    // Settling the scroll before entering the control keeps the pointer change separate from layout.
    await target.scrollIntoViewIfNeeded();
    await page.mouse.move(0, 0);
    await expect.poll(() => target.evaluate((element) => element.matches(":hover"))).toBe(false);
    await target.evaluate((element) => {
      // Resolve the unhovered computed style before the browser batches the next style update.
      getComputedStyle(element).getPropertyValue("color");
      element.addEventListener("transitionrun", (event) => {
        if (
          event instanceof TransitionEvent &&
          event.target === element &&
          ["color", "background-color", "--ab-private-state-mix"].includes(event.propertyName)
        ) {
          element.setAttribute("data-hover-transition", "running");
        }
      });
    });
    await target.hover();
    await expect.poll(() => target.evaluate((element) => element.matches(":hover"))).toBe(true);
    await expect(target).toHaveAttribute("data-hover-transition", "running");
  }
});

test.describe("touch icon actions", () => {
  test.use({ hasTouch: true, viewport: { width: 375, height: 740 } });

  test("square and circle buttons have 44 px targets", async ({ page }, info) => {
    await openCompositions(page);
    const coarse = await page.evaluate(() => matchMedia("(pointer: coarse)").matches);
    test.skip(!coarse && info.project.name === "firefox", "Firefox does not emulate coarse pointers");
    expect(coarse).toBe(true);
    await page.getByRole("tab", { name: "Code" }).tap();
    for (const name of ["Copy HTML example", "Reset example"]) {
      const box = await page.getByRole("button", { name }).boundingBox();
      expect(box?.width ?? 0).toBeGreaterThanOrEqual(44);
      expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
    }
  });
});
