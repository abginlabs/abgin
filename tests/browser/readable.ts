// Words that stay readable in every style (COMPONENT_STANDARD.md section 2.1, AGENTS.md rule 3). A style can paint
// light and shade over a fill, right behind the letters, which the colors of the CSS alone can't show. So the words
// are read from a picture of the page with the words hidden: the lowest contrast of their color against the pixels
// where the letters are.

import type { Page } from "@playwright/test";
import { CSS, open } from "./helpers.ts";

/** The six styles: Standard and Glass are in abgin.css, the other four in @abgin/styles. */
export const STYLES = ["standard", "glass", "neumorphism", "clay", "jelly", "skeuo"] as const;
export const THEMES = ["light", "dark"] as const;

/** Opens the markup in a style and a theme, with the component's own stylesheets. Nothing is still fading. */
export async function inStyle(
  page: Page,
  style: (typeof STYLES)[number],
  theme: (typeof THEMES)[number],
  sheets: readonly string[],
  html: string,
): Promise<void> {
  const own = style === "standard" || style === "glass" ? [] : [`/packages/styles/dist/${style}.css`];
  await open(page, [CSS.all, ...sheets, ...own]);
  await page.evaluate(
    ([look, scheme, markup]) => {
      document.documentElement.dataset["style"] = look;
      document.documentElement.dataset["theme"] = scheme;
      document.body.innerHTML = markup;
      // What fades in is done; a loop, such as the dots of someone typing, goes on.
      for (const animation of document.getAnimations())
        if (animation.effect?.getComputedTiming().endTime !== Infinity) animation.finish();
    },
    [style, theme, html] as const,
  );
}

/**
 * The lowest contrast of the words of each element `selector` finds, against what is behind them. An element with no
 * text of its own, such as a digit drawn by `::before`, is read inside its own box. Named by the element's `data-name`,
 * else by its text.
 */
export async function wordContrast(page: Page, selector: string): Promise<Record<string, number>> {
  const words = await page.locator(selector).evaluateAll((elements) =>
    elements.map((el, i) => {
      const range = document.createRange();
      range.selectNodeContents(el);
      const text = el.textContent.trim();
      const written = range.getBoundingClientRect();
      // WebKit finds no box for a text that starts with a `::first-letter`: then the element's own box is read.
      const box = text && el.childElementCount === 0 && written.width > 0 ? written : el.getBoundingClientRect();
      const paint = document.createElement("canvas").getContext("2d")!;
      paint.fillStyle = getComputedStyle(el).color;
      paint.fillRect(0, 0, 1, 1);
      // The height of the small letters: above and below them a line of text is empty. In pixels of the picture.
      const at = [box.x, box.y + box.height * 0.3, box.width, box.height * 0.45].map((v) =>
        Math.round(v * devicePixelRatio),
      );
      const name = (el as HTMLElement).dataset["name"] ?? (text || `#${String(i)}`);
      return { name, color: [...paint.getImageData(0, 0, 1, 1).data], at };
    }),
  );
  const hide = await page.addStyleTag({
    content: `${selector}, ${selector} * { color: transparent !important; text-shadow: none !important; transition: none !important }`,
  });
  const picture = (await page.screenshot({ animations: "disabled" })).toString("base64");
  await hide.evaluate((style) => {
    (style as ChildNode).remove();
  });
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
      const light = (rgb: number[]): number => {
        const [r, g, b] = rgb.map((v) => (v <= 10.31475 ? v / 3294.6 : ((v / 255 + 0.055) / 1.055) ** 2.4));
        return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
      };
      const result: Record<string, number> = {};
      for (const { name, color, at } of list) {
        const pixels = paint.getImageData(at[0]!, at[1]!, Math.max(1, at[2]!), Math.max(1, at[3]!)).data;
        let lowest = 21;
        for (let i = 0; i < pixels.length; i += 4) {
          const behind = [pixels[i]!, pixels[i + 1]!, pixels[i + 2]!];
          const alpha = color[3]! / 255;
          const word = light(behind.map((v, c) => color[c]! * alpha + v * (1 - alpha)));
          const back = light(behind);
          lowest = Math.min(lowest, (Math.max(word, back) + 0.05) / (Math.min(word, back) + 0.05));
        }
        result[name] = Math.min(result[name] ?? 21, Math.round(lowest * 100) / 100);
      }
      return result;
    },
    [picture, words] as const,
  );
}
