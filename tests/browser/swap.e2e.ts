// Swap (docs/components/swap.md): two pieces in one place, and one turns into the other when the control they sit in
// changes. It reads aria-pressed, aria-expanded or a checkbox, needs no script, and keeps the control's size and name.
// The light and dark switch (@abgin/ui/theme-switch) is a swap-theme in a control with data-theme-switch.

import { readFileSync } from "node:fs";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { themeFileCss } from "../../packages/css/src/theme-file.ts";
import type { TokenData } from "../../packages/css/src/theme.ts";
import { CSS, open, pageErrors } from "./helpers.ts";
import { mountRoot } from "./overlay-helpers.ts";

const SHEETS = [CSS.all, "/packages/css/dist/components/swap.css", "/packages/styles/dist/glass/swap.css"];
const STYLES = ["clay", "jelly", "neumorphism", "skeuo"] as const;
const WITH_STYLES = [...SHEETS, ...STYLES.map((style) => `/packages/styles/dist/${style}.css`)];

const PIECES = `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="5"/></svg><svg viewBox="0 0 24 24"><rect x="5" y="5" width="14" height="14"/></svg>`;
const SWAP = `<span class="swap" aria-hidden="true">${PIECES}</span>`;

/** Which pieces show, once every transition is over. */
const shown = (swap: Locator): Promise<boolean[]> =>
  swap.evaluate((element) => {
    for (const animation of element.getAnimations({ subtree: true })) animation.finish();
    return [...element.children]
      .filter((child) => child.localName !== "input")
      .map((child) => getComputedStyle(child).visibility === "visible" && getComputedStyle(child).opacity === "1");
  });

/** The hidden piece's transform, and the motion of each piece, as the browser has them. */
const pose = (swap: Locator, index: number): Promise<string> =>
  swap.evaluate((element, i) => {
    for (const animation of element.getAnimations({ subtree: true })) animation.finish();
    return getComputedStyle(element.children[i] as Element).transform;
  }, index);

test.describe("swap", () => {
  test("follows aria-pressed, aria-expanded, and a checkbox, with no script", async ({ page }) => {
    const errors = pageErrors(page);
    await open(
      page,
      SHEETS,
      `<button type="button" class="btn" id="pressed" aria-pressed="false" aria-label="Play">${SWAP}</button>
       <button type="button" class="btn" id="expanded" aria-expanded="false" aria-label="Menu">${SWAP}</button>
       <label class="btn" id="checkbox"><input type="checkbox" aria-label="Sound" />${SWAP}</label>
       <details id="details"><summary class="btn" aria-label="More">${SWAP}</summary>Text</details>`,
    );
    for (const id of ["pressed", "expanded", "checkbox", "details"])
      expect(await shown(page.locator(`#${id} .swap`)), id).toEqual([true, false]);

    await page.locator("#pressed").evaluate((button) => {
      button.setAttribute("aria-pressed", "true");
    });
    await page.locator("#expanded").evaluate((button) => {
      button.setAttribute("aria-expanded", "true");
    });
    await page.getByRole("checkbox", { name: "Sound" }).click();
    await page.locator("#details summary").click();
    for (const id of ["pressed", "expanded", "checkbox", "details"])
      expect(await shown(page.locator(`#${id} .swap`)), id).toEqual([false, true]);
    expect(errors).toEqual([]);
  });

  test("keeps the control's name and size, and hides both pieces from a screen reader", async ({ page }) => {
    await open(
      page,
      SHEETS,
      `<label class="btn btn-primary" id="follow"><input type="checkbox" aria-label="Follow" />
         <span class="swap" aria-hidden="true"><span>Follow</span><span>Following</span></span></label>
       <button type="button" class="btn btn-circle" id="sound" aria-pressed="false" aria-label="Sound">${SWAP}</button>`,
    );
    const follow = page.locator("#follow");
    const before = await follow.boundingBox();
    await page.getByRole("checkbox", { name: "Follow" }).click();
    await expect(page.getByRole("checkbox", { name: "Follow" })).toBeChecked();
    await follow.locator(".swap").evaluate((swap) => {
      for (const animation of swap.getAnimations({ subtree: true })) animation.finish();
    });
    expect(await follow.boundingBox()).toEqual(before);

    await page.locator("#sound").click();
    await page.locator("#sound").evaluate((button) => {
      button.setAttribute("aria-pressed", "true");
    });
    await expect(page.getByRole("button", { name: "Sound", pressed: true })).toBeVisible();
    // The words of the pieces are no part of the name, on or off.
    await expect(page.getByRole("checkbox", { name: "Follow", exact: true })).toBeVisible();
    expect(await page.locator("#follow").evaluate((label) => label.querySelector(".swap")?.ariaHidden)).toBe("true");
  });

  test("quick presses end on the right piece, from wherever the motion was", async ({ page }) => {
    await open(page, SHEETS, `<label class="btn" id="play"><input type="checkbox" aria-label="Play" />${SWAP}</label>`);
    const checkbox = page.getByRole("checkbox", { name: "Play" });
    for (let i = 0; i < 3; i++) await checkbox.click({ delay: 0 });
    await expect(checkbox).toBeChecked();
    expect(await shown(page.locator("#play .swap"))).toEqual([false, true]);
    // A double press turns it off and on again: it ends where it was.
    await checkbox.dblclick();
    await expect(checkbox).toBeChecked();
    expect(await shown(page.locator("#play .swap"))).toEqual([false, true]);
    await checkbox.click();
    await expect(checkbox).not.toBeChecked();
    expect(await shown(page.locator("#play .swap"))).toEqual([true, false]);
  });

  test("the focus ring goes around the control when its checkbox has the focus", async ({ page }) => {
    await open(
      page,
      SHEETS,
      `<label class="btn" id="sound"><input type="checkbox" aria-label="Sound" />${SWAP}</label>`,
    );
    await page.keyboard.press("Tab");
    await expect(page.getByRole("checkbox", { name: "Sound" })).toBeFocused();
    await expect(page.locator("#sound")).toHaveCSS("outline-style", "solid");
    await page.keyboard.press("Space");
    await expect(page.getByRole("checkbox", { name: "Sound" })).toBeChecked();
  });

  test("with reduced motion nothing turns: the pieces only fade, quickly", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await open(
      page,
      WITH_STYLES,
      `<label class="btn" id="play"><input type="checkbox" aria-label="Play" />${SWAP}</label>`,
    );
    for (const style of ["standard", ...STYLES, "glass"]) {
      await page.locator("html").evaluate((root, s) => {
        root.setAttribute("data-style", s);
      }, style);
      const motion = await page.locator("#play .swap > svg").evaluateAll((pieces) =>
        pieces.map((piece) => {
          const css = getComputedStyle(piece);
          const properties = css.transitionProperty.split(", ");
          const durations = css.transitionDuration.split(", ");
          const delays = css.transitionDelay.split(", ");
          return properties.map((property, i) => [property, durations[i], delays[i]]);
        }),
      );
      for (const piece of motion)
        for (const [property, duration = "", delay = ""] of piece) {
          if (property === "transform") expect(duration, `${style}: ${property}`).toBe("0s");
          expect(Number.parseFloat(duration), `${style}: ${property}`).toBeLessThanOrEqual(0.08);
          expect(delay, `${style}: ${property}`).toBe("0s");
        }
    }
  });

  test("right to left, the pieces turn the other way round", async ({ page }) => {
    await open(
      page,
      SHEETS,
      `<span class="swap" id="ltr">${PIECES}</span><span class="swap" id="rtl" dir="rtl">${PIECES}</span>`,
    );
    const angle = (matrix: string): number => {
      const [a = 1, b = 0] = matrix
        .replace(/^matrix\(|\)$/g, "")
        .split(",")
        .map(Number);
      return Math.round((Math.atan2(b, a) * 180) / Math.PI);
    };
    const ltr = angle(await pose(page.locator("#ltr"), 1));
    const rtl = angle(await pose(page.locator("#rtl"), 1));
    expect(ltr).not.toBe(0);
    expect(rtl).toBe(-ltr);
  });

  test("each style moves it its own way, through the slots", async ({ page }) => {
    await open(
      page,
      WITH_STYLES,
      ["standard", ...STYLES]
        .map((style) => `<div data-style="${style}"><span class="swap" id="${style}">${PIECES}</span></div>`)
        .join(""),
    );
    const poses = new Map<string, string>();
    for (const style of ["standard", ...STYLES]) poses.set(style, await pose(page.locator(`#${style}`), 1));
    expect(new Set(poses.values()).size, JSON.stringify([...poses])).toBe(poses.size);
  });

  test("a swap-theme sets below its edge: the hidden pieces are clipped there", async ({ page }) => {
    await open(page, SHEETS, `<span class="swap swap-theme" id="theme">${PIECES}</span>`);
    const theme = page.locator("#theme");
    await expect(theme).toHaveCSS("overflow", "clip");
    const box = await theme.boundingBox();
    const moon = await theme
      .locator("svg")
      .nth(1)
      .evaluate((svg) => {
        for (const animation of svg.getAnimations()) animation.finish();
        return svg.getBoundingClientRect().top;
      });
    expect(moon).toBeGreaterThan((box?.y ?? 0) + (box?.height ?? 0) / 2);
  });
});

const SWITCH = `<label class="btn btn-circle" id="switch"><input type="checkbox" data-theme-switch aria-label="Dark theme" />
  <span class="swap swap-theme" aria-hidden="true">${PIECES}</span></label>`;
const mount = (page: Page, selector = "[data-theme-switch]"): Promise<void> =>
  page.evaluate(async (s) => {
    const { themeSwitch } = await import("@abgin/ui/theme-switch");
    for (const element of document.querySelectorAll<HTMLElement>(s)) themeSwitch.mount(element);
  }, selector);
const theme = (page: Page, selector = "html"): Promise<string | null> =>
  page.locator(selector).evaluate((element) => element.getAttribute("data-theme"));

test.describe("light and dark switch", () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      if (!sessionStorage.getItem("kept")) localStorage.clear();
    });
  });

  test("starts from the system setting, and follows it until you choose", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await open(page, SHEETS, SWITCH);
    await page.locator("html").evaluate((root) => {
      root.setAttribute("data-theme", "auto");
    });
    await mount(page);
    const box = page.getByRole("checkbox", { name: "Dark theme" });
    await expect(box).toBeChecked();
    await page.emulateMedia({ colorScheme: "light" });
    await expect(box).not.toBeChecked();
    expect(await theme(page)).toBe("auto");
  });

  test("remembers the choice, and the page takes it again on the next visit", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await open(page, SHEETS, SWITCH);
    await mount(page);
    await page.getByRole("checkbox", { name: "Dark theme" }).click();
    expect(await theme(page)).toBe("dark");
    expect(await page.evaluate(() => localStorage.getItem("abgin-theme"))).toBe("dark");

    await page.evaluate(() => {
      sessionStorage.setItem("kept", "1");
    });
    await open(page, SHEETS, SWITCH);
    await mount(page);
    expect(await theme(page)).toBe("dark");
    await expect(page.getByRole("checkbox", { name: "Dark theme" })).toBeChecked();
  });

  test("keeps the family of the theme, and a switch in a region switches only that region", async ({ page }) => {
    await open(
      page,
      SHEETS,
      `<div data-theme="sadaf" id="region">${SWITCH}</div>
       <button type="button" class="btn" id="page" data-theme-switch aria-pressed="false" aria-label="Dark page">x</button>`,
    );
    await page.locator("html").evaluate((root) => {
      root.setAttribute("data-theme", "light");
    });
    await mount(page);
    await page.getByRole("checkbox", { name: "Dark theme" }).click();
    expect(await theme(page, "#region")).toBe("sadaf-dark");
    expect(await theme(page)).toBe("light");
    expect(await page.evaluate(() => localStorage.getItem("abgin-theme"))).toBeNull();
    await page.getByRole("checkbox", { name: "Dark theme" }).click();
    expect(await theme(page, "#region")).toBe("sadaf-light");

    await page.getByRole("button", { name: "Dark page" }).click();
    expect(await theme(page)).toBe("dark");
    await expect(page.getByRole("button", { name: "Dark page", pressed: true })).toBeVisible();
  });

  test("switches the modes a theme file names, and hides for a theme with one mode", async ({ page }) => {
    const data = JSON.parse(
      readFileSync(new URL("../../packages/css/dist/tokens.json", import.meta.url), "utf8"),
    ) as TokenData;
    const css = [
      themeFileCss({ name: "ocean", light: { primary: "oklch(48.046% 0.18931 261.92)" } }, data),
      themeFileCss({ name: "paper", dark: false, light: { primary: "oklch(25.196% 0 0)" } }, data),
    ].join("\n");
    await page.emulateMedia({ colorScheme: "light" });
    await open(page, SHEETS, `<div data-theme="ocean" id="region">${SWITCH}</div>`);
    await page.addStyleTag({ content: css });
    await mount(page);
    const box = page.getByRole("checkbox", { name: "Dark theme" });
    await expect(box).not.toBeChecked();
    await box.click();
    expect(await theme(page, "#region")).toBe("ocean-dark");
    await box.click();
    expect(await theme(page, "#region")).toBe("ocean-light");

    await page.locator("#region").evaluate((region) => {
      region.setAttribute("data-theme", "paper");
    });
    await expect(page.locator("#switch")).toBeHidden();
    await page.locator("#region").evaluate((region) => {
      region.setAttribute("data-theme", "ocean");
    });
    await expect(page.locator("#switch")).toBeVisible();
  });

  test("on a device set to dark, the sun gives light: a theme file's own name and a ready-made theme", async ({
    page,
  }) => {
    const data = JSON.parse(
      readFileSync(new URL("../../packages/css/dist/tokens.json", import.meta.url), "utf8"),
    ) as TokenData;
    await page.emulateMedia({ colorScheme: "dark" });
    const scheme = (selector: string): Promise<string> =>
      page.locator(selector).evaluate((element) => getComputedStyle(element).colorScheme);
    // A theme file with both modes follows the device by its own name; -light holds light.
    await open(page, [...SHEETS], `<div data-theme="ocean" id="region">${SWITCH}</div>`);
    await page.addStyleTag({
      content: themeFileCss({ name: "ocean", light: { primary: "oklch(48.046% 0.18931 261.92)" } }, data),
    });
    await mount(page);
    const box = page.getByRole("checkbox", { name: "Dark theme" });
    await expect(box).toBeChecked();
    expect(await scheme("#region")).toBe("dark");
    await box.click();
    expect(await theme(page, "#region")).toBe("ocean-light");
    expect(await scheme("#region")).toBe("light");
    // A ready-made theme too: its name follows the device, -light holds light.
    await open(
      page,
      [...SHEETS, "/packages/css/dist/themes/zarin.css"],
      `<div data-theme="zarin" id="region">${SWITCH}</div>`,
    );
    await mount(page);
    await expect(box).toBeChecked();
    expect(await scheme("#region")).toBe("dark");
    await box.click();
    expect(await theme(page, "#region")).toBe("zarin-light");
    expect(await scheme("#region")).toBe("light");
    await box.click();
    expect(await theme(page, "#region")).toBe("zarin-dark");
  });

  test("sends abgin:theme after it switches", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await open(page, SHEETS, SWITCH);
    await mount(page);
    const detail = page.evaluate(
      () =>
        new Promise<unknown>((resolve) => {
          document.addEventListener(
            "abgin:theme",
            (event) => {
              const { theme, scheme, region } = (
                event as CustomEvent<{ theme: string; scheme: string; region: Element }>
              ).detail;
              resolve({ theme, scheme, region: region.localName, target: (event.target as Element).localName });
            },
            { once: true },
          );
        }),
    );
    await page.getByRole("checkbox", { name: "Dark theme" }).click();
    expect(await detail).toEqual({ theme: "dark", scheme: "dark", region: "html", target: "input" });
  });

  test("the script of the docs puts the remembered theme on the page before its first frame", async ({ page }) => {
    const docs = readFileSync(new URL("../../docs/components/swap.md", import.meta.url), "utf8");
    const snippet = /### No flash on load[\s\S]*?```html\n(<script>[\s\S]*?<\/script>)\n```/.exec(docs)?.[1];
    expect(snippet).toBeDefined();
    for (const [start, saved, expected] of [
      ["auto", "dark", "dark"],
      ["sadaf", "dark", "sadaf-dark"],
      ["sadaf-dark", "light", "sadaf-light"],
      ["dark", "nothing", "dark"],
    ] as const) {
      await page.route("**/no-flash.html", (route) =>
        route.fulfill({
          contentType: "text/html",
          body: `<!doctype html><html data-theme="${start}"><head>${snippet ?? ""}
            <script>window.firstSeen = document.documentElement.getAttribute("data-theme");</script></head>
            <body>Text</body></html>`,
        }),
      );
      await page.goto("/tests/browser/fixtures/blank.html");
      await page.evaluate((value) => {
        if (value === "nothing") localStorage.removeItem("abgin-theme");
        else localStorage.setItem("abgin-theme", value);
      }, saved);
      await page.evaluate(() => {
        sessionStorage.setItem("kept", "1");
      });
      await page.goto("/tests/browser/fixtures/no-flash.html");
      expect(await page.evaluate(() => (window as unknown as { firstSeen: string }).firstSeen), start).toBe(expected);
      await page.unroute("**/no-flash.html");
    }
  });

  // Three pieces, a sun, a moon and a screen: each press goes to the next choice, light, dark, the system's own mode.
  const THREE = (attributes = "") => `<button type="button" class="btn btn-circle btn-ghost" data-theme-switch
    aria-label="Theme" ${attributes}><span class="swap swap-theme" aria-hidden="true">${PIECES}<svg viewBox="0 0 24 24"><path d="M4 5h16v11H4z"/></svg></span></button>`;
  const choice = (page: Page) =>
    page.locator("[data-theme-switch]").evaluate((element) => ({
      choice: element.getAttribute("data-abgin-theme-choice"),
      name: element.getAttribute("aria-label"),
      pressed: element.getAttribute("aria-pressed"),
    }));

  test("with a third piece it offers light, dark and the system's own mode, and says each", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await open(page, SHEETS, THREE());
    await mount(page);
    const button = page.locator("[data-theme-switch]");
    const swap = button.locator(".swap");
    const events: string[] = [];
    await page.exposeFunction("seen", (choice: string) => events.push(choice));
    await button.evaluate((element) => {
      element.addEventListener("abgin:theme", (event) => {
        const seen = (window as unknown as { seen: (c: string) => Promise<void> }).seen;
        seen((event as CustomEvent<{ choice: string }>).detail.choice).catch(() => undefined);
      });
    });
    // Not chosen yet: it follows the system, and says so; it has no pressed state, its name says the choice.
    expect(await choice(page)).toEqual({ choice: "system", name: "Theme: System", pressed: null });
    expect(await shown(swap)).toEqual([false, false, true]);
    for (const [next, held, pieces] of [
      ["light", "light", [true, false, false]],
      ["dark", "dark", [false, true, false]],
      ["system", "auto", [false, false, true]],
    ] as const) {
      await button.click();
      const name = `Theme: ${next[0]?.toUpperCase() ?? ""}${next.slice(1)}`;
      expect(await choice(page)).toEqual({ choice: next, name, pressed: null });
      expect(await theme(page)).toBe(held);
      expect(await page.evaluate(() => localStorage.getItem("abgin-theme"))).toBe(next);
      expect(await shown(swap), next).toEqual(pieces);
      // A screen reader hears the new choice.
      await expect(page.locator("[aria-live]").filter({ hasText: name })).toHaveCount(1);
    }
    expect(events).toEqual(["light", "dark", "system"]);
    // The page shows the system's mode again, and follows it.
    await page.emulateMedia({ colorScheme: "light" });
    expect(await choice(page)).toEqual({ choice: "system", name: "Theme: System", pressed: null });
  });

  test('data-system="off" keeps two choices on a switch with three pieces: pressed is dark', async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await open(page, SHEETS, THREE('data-system="off"'));
    await mount(page);
    const button = page.locator("[data-theme-switch]");
    expect(await choice(page)).toEqual({ choice: null, name: "Theme", pressed: "false" });
    await button.click();
    expect(await choice(page)).toEqual({ choice: null, name: "Theme", pressed: "true" });
    expect(await theme(page)).toBe("dark");
    await button.click();
    expect(await theme(page)).toBe("light");
    expect(await page.evaluate(() => localStorage.getItem("abgin-theme"))).toBe("light");
  });

  test("its tooltip stays while it is pressed, and says each new choice, by mouse and by keyboard", async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await open(
      page,
      SHEETS,
      `<div style="padding: 80px"><button type="button" id="before">Before</button> ${THREE()}</div>`,
    );
    await mount(page);
    await mountRoot(page, "tooltip");
    const button = page.locator("[data-theme-switch]");
    const tip = page.locator(".tooltip:popover-open");
    await button.hover();
    await expect(tip).toHaveText("Theme: System");
    await button.click();
    await expect(tip).toHaveText("Theme: Light");
    await button.click();
    await expect(tip).toHaveText("Theme: Dark");
    await page.mouse.move(0, 0);
    await expect(tip).toHaveCount(0);
    await page.locator("#before").focus();
    await page.keyboard.press("Tab");
    await expect(tip).toHaveText("Theme: Dark");
    await page.keyboard.press("Enter");
    await expect(tip).toHaveText("Theme: System");
    // It names the button again, not twice: hidden from a screen reader, which hears the button's own name.
    expect(await tip.getAttribute("aria-hidden")).toBe("true");
  });
});
