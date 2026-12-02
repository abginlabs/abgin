// Customization in real browsers: token overrides on a subtree and on one component, unlayered application
// CSS winning over the framework layers, and a custom theme defined in application CSS.

import { expect, test } from "@playwright/test";
import { CSS, near, open } from "./helpers.ts";

const GREEN = "oklch(60% 0.15 145)";

test("token overrides apply per subtree and per component in both appearances", async ({ page }) => {
  await open(
    page,
    [CSS.all],
    `<div data-theme="light">
       <button type="button" class="btn btn-primary" id="default">A</button>
       <div style="--ab-color-primary: ${GREEN}"><button type="button" class="btn btn-primary" id="subtree">A</button></div>
       <button type="button" class="btn btn-primary" id="component" style="--ab-btn-color: ${GREEN}">A</button>
       <div data-appearance="glass" style="--ab-color-primary: ${GREEN}"><button type="button" class="btn btn-primary" id="glass">A</button></div>
       <button type="button" class="btn" id="radius" style="--ab-btn-radius: 0px">A</button>
     </div>`,
  );
  const result = await page.evaluate((green) => {
    const color = (id: string) => window.probe.rgba(getComputedStyle(document.getElementById(id)!).backgroundColor);
    return {
      green: window.probe.rgba(green),
      default: color("default"),
      subtree: color("subtree"),
      component: color("component"),
      glass: color("glass"),
      radius: getComputedStyle(document.getElementById("radius")!).borderStartStartRadius,
    };
  }, GREEN);
  expect(near(result.subtree, result.green)).toBe(true);
  expect(near(result.component, result.green)).toBe(true);
  expect(near(result.default, result.green)).toBe(false);
  // Glass keeps the overridden hue as a translucent tint (alpha from the legibility floor).
  expect(near(result.glass.slice(0, 3), result.green.slice(0, 3), 2)).toBe(true);
  expect(result.glass[3]).toBeLessThan(1);
  expect(result.radius).toBe("0px");
});

// Application CSS is in place before the button renders: adding it later would start the button's
// background-color transition, and the test would read an intermediate color.
test("unlayered application CSS overrides framework rules regardless of specificity", async ({ page }) => {
  await open(
    page,
    [CSS.all],
    '<style>button { background-color: rgb(1, 2, 3); }</style><button type="button" class="btn btn-primary" id="b">A</button>',
  );
  const bg = await page.evaluate(() => getComputedStyle(document.getElementById("b")!).backgroundColor);
  expect(bg).toBe("rgb(1, 2, 3)");
});

test("a custom theme in application CSS applies at any depth and resolve() reports it by name", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await open(
    page,
    [CSS.all],
    `<style>@layer abgin.tokens { [data-theme="brand"] { color-scheme: dark; --ab-color-primary: ${GREEN}; --ab-color-focus: rgb(255, 200, 0); } }</style>
     <div data-theme="dark"><div data-theme="brand" id="brand"><button type="button" class="btn btn-primary" id="b">A</button>
       <div data-theme="light" id="light-in-brand"></div></div></div>`,
  );
  const result = await page.evaluate(async (green) => {
    const { resolve } = await import("@abgin/core/config");
    const brand = document.getElementById("brand")!;
    const style = getComputedStyle(brand);
    return {
      resolved: [resolve(brand).theme, resolve(brand).colorScheme],
      scheme: style.colorScheme,
      primary: window.probe.rgba(getComputedStyle(document.getElementById("b")!).backgroundColor),
      green: window.probe.rgba(green),
      focus: window.probe.rgba(style.getPropertyValue("--ab-focus-color")),
      nested: getComputedStyle(document.getElementById("light-in-brand")!).colorScheme,
    };
  }, GREEN);
  expect(result.resolved).toEqual(["brand", null]);
  expect(result.scheme).toBe("dark");
  expect(near(result.primary, result.green)).toBe(true);
  // Derived tokens follow the custom theme (they are redeclared on every [data-theme] element).
  expect(result.focus).toEqual([255, 200, 0, 1]);
  expect(result.nested).toBe("light");
});
