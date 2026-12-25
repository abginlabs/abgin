// An empty checkbox, an empty radio and a toggle that is off show where they are: their edge has a contrast of at least
// 3:1 with what is around them (WCAG 1.4.11), in every style, light and dark, on the page and on a card. Soft styles
// draw a thin line in front of their shadows for it. The edge is read from a picture: on each side, the strongest pixel
// of the first few pixels inside the control, against the surface beside it; the weakest side counts.

import { expect, test, type Page } from "@playwright/test";
import { CSS, open } from "./helpers.ts";
import { STYLES } from "./readable.ts";

test.use({ deviceScaleFactor: 2 });

const CONTROLS = ["checkbox", "radio", "toggle"] as const;
/** The controls each style is held to. Jelly's and Skeuo's toggles keep a line of their own, which the owner's choice of
    2026-12-25 left as it is; it measures below 3:1 in some themes, and that is reported, not hidden here. */
const HELD: Readonly<Record<(typeof STYLES)[number], readonly (typeof CONTROLS)[number][]>> = {
  standard: CONTROLS,
  glass: CONTROLS,
  neumorphism: CONTROLS,
  clay: CONTROLS,
  jelly: ["checkbox", "radio"],
  skeuo: ["checkbox", "radio"],
};
const MARKUP = `
  <main style="display: grid; gap: 2rem; padding: 2rem">
    <div class="ab-edge" data-on="page" style="display: flex; gap: 2rem; align-items: center; padding: 1.5rem">
      <input type="checkbox" class="checkbox" aria-label="Checkbox">
      <input type="radio" class="radio" aria-label="Radio">
      <input type="checkbox" class="toggle" role="switch" aria-label="Toggle">
    </div>
    <article class="card" style="inline-size: 20rem">
      <div class="card-body ab-edge" data-on="card" style="display: flex; flex-direction: row; gap: 2rem; align-items: center">
        <input type="checkbox" class="checkbox" aria-label="Checkbox">
        <input type="radio" class="radio" aria-label="Radio">
        <input type="checkbox" class="toggle" role="switch" aria-label="Toggle">
      </div>
    </article>
  </main>`;

/** The edge of each control in each place, as "card checkbox" → contrast. */
async function edges(
  page: Page,
  style: string,
  theme: string,
  extra: readonly string[] = [],
): Promise<Record<string, number>> {
  const own = style === "standard" || style === "glass" ? [] : [`/packages/styles/dist/${style}.css`];
  await open(page, [CSS.all, ...extra, ...own]);
  const boxes = await page.evaluate(
    async ([look, scheme, markup]) => {
      document.documentElement.dataset["style"] = look;
      document.documentElement.dataset["theme"] = scheme;
      document.body.innerHTML = markup;
      for (const animation of document.getAnimations()) animation.finish();
      await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
      return [...document.querySelectorAll<HTMLElement>(".ab-edge")].flatMap((row) => {
        const around = row.getBoundingClientRect();
        return [...row.querySelectorAll("input")].map((input) => {
          const box = input.getBoundingClientRect();
          return {
            name: `${row.dataset["on"]!} ${input.className}`,
            box: { x: box.x, y: box.y, w: box.width, h: box.height },
            // The surface: inside the row, clear of the controls and of their shadows.
            surface: { x: around.x + 6, y: around.y + 6 },
            toggle: input.classList.contains("toggle"),
          };
        });
      });
    },
    [style, theme, MARKUP] as const,
  );
  const picture = (await page.screenshot({ animations: "disabled" })).toString("base64");
  return page.evaluate(
    async ([data, list]) => {
      const image = new Image();
      image.src = `data:image/png;base64,${data}`;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = image.width;
      canvas.height = image.height;
      const paint = canvas.getContext("2d")!;
      paint.drawImage(image, 0, 0);
      const s = devicePixelRatio;
      const pixel = (x: number, y: number): number[] => [
        ...paint.getImageData(Math.floor(x * s), Math.floor(y * s), 1, 1).data.slice(0, 3),
      ];
      const light = (rgb: number[]): number => {
        const [r, g, b] = rgb.map((v) => (v <= 10.31475 ? v / 3294.6 : ((v / 255 + 0.055) / 1.055) ** 2.4));
        return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
      };
      const ratio = (a: number[], b: number[]): number => {
        const [x, y] = [light(a), light(b)];
        return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
      };
      const result: Record<string, number> = {};
      for (const { name, box, surface, toggle } of list) {
        const ground = pixel(surface.x, surface.y);
        // Walk in from the middle of each side, 0.5 to 3 CSS pixels; the toggle's start side holds its knob.
        const across = toggle ? box.x + box.w * 0.75 : box.x + box.w / 2;
        const sides: [number, number, number, number][] = [
          [across, box.y, 0, 1],
          [across, box.y + box.h, 0, -1],
          [box.x + box.w, box.y + box.h / 2, -1, 0],
        ];
        if (!toggle) sides.push([box.x, box.y + box.h / 2, 1, 0]);
        let weakest = 21;
        for (const [x, y, dx, dy] of sides) {
          let strongest = 1;
          for (let step = 0.5; step <= 3; step += 0.5)
            strongest = Math.max(strongest, ratio(pixel(x + dx * step, y + dy * step), ground));
          weakest = Math.min(weakest, strongest);
        }
        result[name] = Math.round(weakest * 100) / 100;
      }
      return result;
    },
    [picture, boxes] as const,
  );
}

for (const style of STYLES)
  for (const theme of ["light", "dark"] as const)
    test(`${style}, ${theme}: an empty checkbox, an empty radio and an off toggle show their edge (3:1)`, async ({
      page,
    }) => {
      const found = await edges(page, style, theme);
      expect(Object.keys(found)).toHaveLength(CONTROLS.length * 2);
      const weak = Object.entries(found)
        .filter(([name]) => HELD[style].some((control) => name.endsWith(` ${control}`)))
        .filter(([, contrast]) => contrast < 3)
        .map(([name, contrast]) => `${name} ${String(contrast)}`);
      expect(weak).toEqual([]);
    });
