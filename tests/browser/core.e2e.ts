// `@abgin/core` in real browsers, loaded from the built package output through an import map: `resolve()`
// agrees with what CSS applies (including shadow DOM and prefixes), `configure()` writes attributes CSS
// reacts to, `readPrefix()` reads the CSS prefix, and lifecycle scopes release real listeners and observers.

import { expect, test } from "@playwright/test";
import { CSS, open } from "./helpers.ts";

for (const prefix of ["", "ab-"]) {
  test(`resolve() agrees with CSS for theme, appearance, and preferences (${prefix || "no prefix"})`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await open(page, [prefix ? CSS.prefixed : CSS.all]);
    const mismatches = await page.evaluate(async (prefix) => {
      const { resolve, readPrefix } = await import("@abgin/core/config");
      const p = readPrefix();
      const a = (d: string) => `data-${p}${d}`;
      const themes = [null, "light", "dark", "auto", "brand"];
      const appearances = [null, "standard", "glass", "unknown"];
      const failures: string[] = [];
      if (p !== prefix) failures.push(`readPrefix() returned "${p}"`);
      for (const outerTheme of themes) {
        for (const innerTheme of themes) {
          for (const outerAppearance of appearances) {
            for (const innerAppearance of appearances) {
              const outer = document.createElement("div");
              const inner = document.createElement("div");
              if (outerTheme) outer.setAttribute(a("theme"), outerTheme);
              if (innerTheme) inner.setAttribute(a("theme"), innerTheme);
              if (outerAppearance) outer.setAttribute(a("appearance"), outerAppearance);
              if (innerAppearance) inner.setAttribute(a("appearance"), innerAppearance);
              outer.append(inner);
              document.body.append(outer);
              const r = resolve(inner, { prefix: p });
              const style = getComputedStyle(inner);
              const glass = style.getPropertyValue("--ab-private-glass").trim();
              // A custom theme without CSS inherits the parent's scheme; resolve() reports colorScheme null.
              const cssScheme = style.colorScheme;
              const schemeOk = r.colorScheme === null || r.colorScheme === cssScheme;
              const appearanceOk = (r.appearance === "glass") === (glass === "1");
              if (!schemeOk || !appearanceOk) {
                failures.push(
                  `${String(outerTheme)}/${String(innerTheme)} ${String(outerAppearance)}/${String(innerAppearance)}: ` +
                    `resolve=${r.appearance},${String(r.colorScheme)} css=${glass},${cssScheme}`,
                );
              }
              outer.remove();
            }
          }
        }
      }
      return failures;
    }, prefix);
    expect(mismatches).toEqual([]);
  });
}

test("readPrefix() is empty without Abgin CSS", async ({ page }) => {
  await open(page, []);
  expect(await page.evaluate(async () => (await import("@abgin/core/config")).readPrefix())).toBe("");
});

test("resolve() continues through shadow roots as CSS inheritance does", async ({ page }) => {
  await open(page, [CSS.all], '<div id="host" data-theme="dark" data-appearance="glass" dir="rtl"></div>');
  const result = await page.evaluate(async () => {
    const { resolve } = await import("@abgin/core/config");
    const host = document.getElementById("host")!;
    const root = host.attachShadow({ mode: "open" });
    const inner = document.createElement("span");
    root.append(inner);
    const r = resolve(inner);
    const style = getComputedStyle(inner);
    return {
      resolved: [r.colorScheme, r.appearance, r.direction],
      css: [style.colorScheme, style.getPropertyValue("--ab-private-glass").trim(), style.direction],
    };
  });
  expect(result).toEqual({ resolved: ["dark", "glass", "rtl"], css: ["dark", "1", "rtl"] });
});

test("configure() writes attributes that CSS applies, removes them with null, and rejects invalid values", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "light" });
  await open(page, [CSS.all], '<button type="button" class="btn btn-primary" id="b">Save changes</button>');
  const result = await page.evaluate(async () => {
    const { configure, resolve } = await import("@abgin/core/config");
    const html = document.documentElement;
    const el = document.getElementById("b")!;
    const state = () => ({
      scheme: getComputedStyle(el).colorScheme,
      backdrop: getComputedStyle(el).backdropFilter,
      resolved: resolve(el),
    });
    configure({ theme: "dark", appearance: "glass", material: "frosted", motion: "reduced" });
    const set = {
      ...state(),
      attrs: html
        .getAttributeNames()
        .filter((n) => n.startsWith("data-"))
        .sort(),
    };
    configure({ theme: null, appearance: null, material: null, motion: null });
    const cleared = { ...state(), attrs: html.getAttributeNames().filter((n) => n.startsWith("data-")) };
    const errors: string[] = [];
    for (const bad of [{ appearance: "liquid" }, { theme: "Dark" }, { direction: "up" }, { quality: "max" }]) {
      try {
        configure(bad as never);
      } catch (error) {
        errors.push((error as Error).name);
      }
    }
    return { set, cleared, errors };
  });
  expect(result.set.scheme).toBe("dark");
  expect(result.set.backdrop).toMatch(/blur\(/);
  expect(result.set.resolved).toMatchObject({
    theme: "dark",
    appearance: "glass",
    material: "frosted",
    reducedMotion: true,
  });
  expect(result.set.attrs).toEqual(["data-appearance", "data-material", "data-motion", "data-ready", "data-theme"]);
  expect(result.cleared.scheme).toBe("light");
  expect(result.cleared.backdrop).toBe("none");
  expect(result.cleared.resolved).toMatchObject({
    theme: "auto",
    appearance: "standard",
    material: "regular",
    reducedMotion: false,
  });
  expect(result.cleared.attrs).toEqual(["data-ready"]);
  expect(result.errors).toEqual(["TypeError", "TypeError", "TypeError", "TypeError"]);
});

test("preferences: resolve() and CSS follow emulated reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page, [CSS.all], '<div id="a"></div><div data-motion="auto"><div id="b"></div></div>');
  const result = await page.evaluate(async () => {
    const { resolve } = await import("@abgin/core/config");
    return ["a", "b"].map((id) => {
      const el = document.getElementById(id)!;
      return [resolve(el).reducedMotion, getComputedStyle(el).getPropertyValue("--ab-motion-scale").trim()];
    });
  });
  expect(result).toEqual([
    [true, "0"],
    [true, "0"],
  ]);
});

test("a disposed scope releases real listeners and observers, and late async results are discarded", async ({
  page,
}) => {
  await open(page, [], '<button type="button" id="b">A</button><div id="watched"></div>');
  const result = await page.evaluate(async () => {
    const { createScope, isDisposedError } = await import("@abgin/core/lifecycle");
    const button = document.getElementById("b")!;
    const watched = document.getElementById("watched")!;
    const scope = createScope();
    let clicks = 0;
    let mutations = 0;
    let resizes = 0;
    scope.listen(button, "click", () => clicks++);
    scope.track(new MutationObserver(() => mutations++)).observe(watched, { childList: true });
    scope.track(new ResizeObserver(() => resizes++)).observe(watched);
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    button.click();
    watched.append(document.createElement("i"));
    await Promise.resolve();
    const before = { clicks, mutations, resizesSeen: resizes > 0 };
    let released = 0;
    let late: unknown;
    const pending = scope
      .settle(
        new Promise<{ stop(): void }>((r) =>
          setTimeout(() => {
            r({ stop: () => released++ });
          }, 20),
        ),
        {
          discard: (engine) => {
            engine.stop();
          },
        },
      )
      .catch((error: unknown) => (late = isDisposedError(error)));
    scope.dispose();
    const resizesAtDispose = resizes;
    button.click();
    watched.append(document.createElement("i"));
    watched.style.width = "120px";
    await pending;
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    return {
      before,
      after: { clicks, mutations, resizes: resizes - resizesAtDispose },
      disposed: scope.disposed,
      aborted: scope.signal.aborted,
      late,
      released,
    };
  });
  expect(result).toEqual({
    before: { clicks: 1, mutations: 1, resizesSeen: true },
    after: { clicks: 1, mutations: 1, resizes: 0 },
    disposed: true,
    aborted: true,
    late: true,
    released: 1,
  });
});

test("behaviors mount once per element and prune() releases elements removed by a navigation", async ({ page }) => {
  await open(
    page,
    [],
    '<main id="app"><button type="button" class="tab">A</button><button type="button" class="tab">B</button></main>',
  );
  const result = await page.evaluate(async () => {
    const { defineBehavior } = await import("@abgin/ui/behavior");
    let setups = 0;
    let clicks = 0;
    let live = 0;
    const behavior = defineBehavior({
      name: "demo",
      setup(element, scope) {
        setups++;
        live++;
        scope.listen(element, "click", () => clicks++);
        scope.onDispose(() => live--);
      },
    });
    const first = [...document.querySelectorAll<HTMLElement>(".tab")];
    for (const el of first) {
      behavior.mount(el);
      behavior.mount(el);
    }
    const afterMount = { setups, live };
    // A client-side navigation replaces the content without unmounting the old elements.
    document.getElementById("app")!.innerHTML = '<button type="button" class="tab">C</button>';
    for (const el of document.querySelectorAll<HTMLElement>(".tab")) behavior.mount(el);
    const pruned = behavior.prune();
    for (const el of first) el.click();
    const detachedClicks = clicks;
    behavior.dispose();
    behavior.mount(document.querySelector<HTMLElement>(".tab")!);
    return {
      afterMount,
      pruned,
      live,
      detachedClicks,
      mountedAfterDispose: behavior.isMounted(document.querySelector<HTMLElement>(".tab")!),
    };
  });
  expect(result).toEqual({
    afterMount: { setups: 2, live: 2 },
    pruned: 2,
    live: 0,
    detachedClicks: 0,
    mountedAfterDispose: false,
  });
});
