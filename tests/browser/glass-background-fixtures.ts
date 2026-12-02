import type { Page } from "@playwright/test";
import type { GlassController } from "@abgin/glass";
import type { WebGLState } from "glass-harness";
import { glassPage } from "./glass-helpers.ts";
import { CSS } from "./helpers.ts";

export const backgroundCSS = "/packages/css/dist/background.css";
export const wide = "/apps/playground/dist/background-assets/wide.png";
export const portrait = "/apps/playground/dist/background-assets/portrait.png";
export const playground = "/apps/playground/dist/background.html";

declare global {
  interface Window {
    backgroundOptics: { controller: GlassController; state: WebGLState };
  }
}

type SceneOptions = {
  media?: string;
  fit?: "contain" | "cover" | "viewport";
  layout?: string;
  content?: string;
};

export function button(id: string): string {
  return `<button id="${id}" type="button" class="btn test-control">Glass</button>`;
}

export function scene(id: string, options: SceneOptions = {}): string {
  const { media, fit = "cover", layout = "", content } = options;
  return `<section class="background background-${fit} test-scene" id="${id}" style="${layout}">
    ${media ?? `<img class="background-media" data-backdrop-source src="${wide}" alt="">`}
    <div class="background-content">${content ?? button(`${id}-control`)}</div>
  </section>`;
}

export const styles = `<style>
  .test-scenes { display: flex; flex-wrap: wrap; gap: 18px; padding: 16px; }
  .test-scene { width: 320px; height: 210px; --ab-background-position: 72% 35%; }
  .test-scene .background-content { padding: 75px 0 0 76px; min-width: 0; }
  .test-control { width: 118px; height: 56px; --ab-optics-blur: 0px; }
</style>`;

export async function openBackground(page: Page, body: string): Promise<void> {
  await glassPage(
    page,
    `${styles}<main class="test-scenes" data-appearance="glass" data-quality="ultra">${body}</main>`,
    [CSS.all, backgroundCSS],
  );
}

export async function startBackground(
  page: Page,
  output: "backdrop" | "material" = "material",
  prefix = "",
): Promise<void> {
  await page.evaluate(
    async ({ output, prefix }) => {
      const h = await import("glass-harness");
      const { startGlass } = await import("@abgin/glass");
      const { descriptor, state } = await h.webgl({ output });
      const controller = await startGlass({
        surfaces: await h.manifest(),
        backend: descriptor,
        gracePeriod: 120,
        prefix,
      });
      window.backgroundOptics = { controller, state };
    },
    { output, prefix },
  );
}

export async function inspectBackground(page: Page, id: string): Promise<import("@abgin/glass").SurfaceInfo | null> {
  return page.evaluate((id) => window.backgroundOptics.controller.inspect(document.getElementById(id)!), id);
}
