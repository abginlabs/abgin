// Glass letters with refraction (D-112). Over a declared source, the Optical engine draws display text in the shape of
// its own letters: a layer inside the text, covered only where the letters are, whose edges bend the picture inward
// and whose flat middle leaves it as it is. The letters stay real text. Firefox cannot cut a backdrop to the letters,
// so its display text keeps the CSS look and the engine leaves it alone. Vertical text keeps the CSS look too.

import { expect, test, type Page } from "@playwright/test";
import { glassPage } from "./glass-helpers.ts";
import { CSS } from "./helpers.ts";

const DIST = "/packages/css/dist";
const SHEETS = [CSS.all, `${DIST}/components/display-text.css`, `/packages/styles/dist/glass/display-text.css`];

/** A striped picture marked as the backdrop, with display text over it in a glass region. */
const STAGE = (text: string, style = ""): string => `
  <div id="stage" style="position: relative; width: 600px; height: 300px">
    <img id="src" data-backdrop-source alt="" style="position: absolute; inset: 0; width: 600px; height: 300px">
    <div data-style="glass" style="position: absolute; left: 40px; top: 40px">
      <h1 class="display-text display-text-xl" id="t" style="margin: 0; ${style}">${text}</h1>
    </div>
  </div>`;

/** Whether this browser cuts a backdrop to the shape of text (Chromium and Safari, not Firefox). */
const cuts = (page: Page): Promise<boolean> =>
  page.evaluate(
    () =>
      globalThis.CSS.supports("-webkit-mask-clip", "text") &&
      (globalThis.CSS.supports("backdrop-filter", "blur(1px)") ||
        globalThis.CSS.supports("-webkit-backdrop-filter", "blur(1px)")),
  );

interface Started {
  path: string | undefined;
  reason: string | undefined;
  role: string | undefined;
  layers: number;
  hidden: string | null;
  text: string;
}

/** Paints the picture, starts the engine with the WebGL backend (`output` for tests), and waits for the letters. */
async function start(page: Page, output: "material" | "backdrop" | "displacement" = "material"): Promise<Started> {
  return page.evaluate(async (output) => {
    const h = await import("glass-harness");
    const img = document.getElementById("src") as HTMLImageElement;
    const loaded = new Promise((resolve) => {
      img.addEventListener("load", resolve, { once: true });
    });
    img.src = await h.painted(600, 300, (c) => {
      for (let x = 0; x < 600; x += 16) {
        c.fillStyle = `hsl(${(x / 600) * 360}, 80%, 50%)`;
        c.fillRect(x, 0, 8, 300);
      }
    });
    await loaded;
    const { startGlass } = await import("@abgin/glass");
    const { descriptor, state } = await h.webgl({ output });
    const controller = await startGlass({ surfaces: await h.manifest(), backend: descriptor, gracePeriod: 300 });
    const el = document.getElementById("t")!;
    await h.waitFor(() => controller.inspect(el)?.pathReason !== "pending", 6000).catch(() => {});
    await h.waitFor(() => controller.inspect(el)?.path === "layer", 4000).catch(() => {});
    await h.frames(3);
    const info = controller.inspect(el);
    const layer = el.querySelector(":scope > canvas[data-abgin-layer]");
    Object.assign(globalThis, { glassText: { controller, state } });
    return {
      path: info?.path,
      reason: info?.pathReason,
      role: info?.role,
      layers: el.querySelectorAll("[data-abgin-layer]").length,
      hidden: layer?.getAttribute("aria-hidden") ?? null,
      text: el.textContent,
    };
  }, output);
}

/** The layer's alpha along the row through the middle of the text, and its RGBA at a few points (fractions). */
function rowAndPoints(page: Page, points: readonly (readonly [number, number])[]) {
  return page.evaluate((points) => {
    const layer = document.querySelector<HTMLCanvasElement>("#t > canvas[data-abgin-layer]")!;
    const { data, width, height } = layer.getContext("2d")!.getImageData(0, 0, layer.width, layer.height);
    const y = Math.round(height * 0.55);
    const row = Array.from({ length: width }, (_, x) => data[(y * width + x) * 4 + 3] ?? 0);
    const at = ([fx, fy]: readonly [number, number]) => {
      const i = (Math.round(fy * (height - 1)) * width + Math.round(fx * (width - 1))) * 4;
      return [data[i], data[i + 1], data[i + 2], data[i + 3]];
    };
    return { width, height, y, row, points: points.map(at) };
  }, points);
}

test("over a picture, the letters become glass in their own shape: drawn only where the letters are", async ({
  page,
}) => {
  await glassPage(page, STAGE("I"), SHEETS);
  test.skip(!(await cuts(page)), "This browser cannot cut a backdrop to text; the next test covers it.");
  const r = await start(page);
  expect(r).toEqual({ path: "layer", reason: "layer", role: "text", layers: 1, hidden: "true", text: "I" });
  // An "I" is a bar in the middle of its box: covered there, clear at its sides and above its top.
  const { points } = await rowAndPoints(page, [
    [0.5, 0.55],
    [0.04, 0.55],
    [0.96, 0.55],
    [0.5, 0.02],
  ]);
  expect(points[0]?.[3]).toBe(255);
  expect(points.slice(1).map((p) => p[3])).toEqual([0, 0, 0]);
  const stats = await page.evaluate(() => {
    const { state } = (globalThis as unknown as { glassText: { state: { backend: { stats(): object } } } }).glassText;
    return state.backend.stats() as { fields: number; fieldUploads: number; errors: string[] };
  });
  expect(stats).toMatchObject({ fields: 1, fieldUploads: 1, errors: [] });
});

test("the edges of a stroke bend the picture inward, and its middle shows it as it is", async ({ page }) => {
  await glassPage(page, STAGE("I"), SHEETS);
  test.skip(!(await cuts(page)), "This browser cannot cut a backdrop to text.");
  expect((await start(page, "displacement")).path).toBe("layer");
  // Find the stroke on the middle row, then read the encoded shift (0.5: none) near each edge and in the middle.
  const { row, width } = await rowAndPoints(page, []);
  const left = row.findIndex((a) => a === 255);
  const right = width - 1 - [...row].reverse().findIndex((a) => a === 255);
  expect(right - left).toBeGreaterThan(8);
  const shift = (x: number) =>
    page.evaluate(
      ([x]) => {
        const layer = document.querySelector<HTMLCanvasElement>("#t > canvas[data-abgin-layer]")!;
        const y = Math.round(layer.height * 0.55);
        const [r, g] = layer.getContext("2d")!.getImageData(x!, y, 1, 1).data;
        return [(r ?? 0) / 255 - 0.5, (g ?? 0) / 255 - 0.5];
      },
      [x],
    );
  const quarter = Math.round((right - left) / 4);
  const nearLeft = await shift(left + Math.max(1, Math.round(quarter / 2)));
  const nearRight = await shift(right - Math.max(1, Math.round(quarter / 2)));
  const middle = await shift(Math.round((left + right) / 2));
  // Inward: to the right at the left edge, to the left at the right edge; a vertical edge moves nothing up or down.
  expect(nearLeft[0]).toBeGreaterThan(0.02);
  expect(nearRight[0]).toBeLessThan(-0.02);
  expect(Math.abs(nearLeft[1] ?? 1)).toBeLessThan(0.02);
  expect(Math.abs(middle[0] ?? 1)).toBeLessThan(Math.abs(nearLeft[0] ?? 0));
});

test("new letters are drawn in their new shape, without uploading the picture again", async ({ page }) => {
  await glassPage(page, STAGE("I"), SHEETS);
  test.skip(!(await cuts(page)), "This browser cannot cut a backdrop to text.");
  expect((await start(page)).path).toBe("layer");
  const r = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { controller, state } = (
      globalThis as unknown as {
        glassText: {
          controller: { inspect(e: Element): { path: string } | null };
          state: { backend: { stats(): { uploads: number; fieldUploads: number } } };
        };
      }
    ).glassText;
    const before = state.backend.stats();
    const el = document.getElementById("t")!;
    el.lastChild!.textContent = "II";
    await h.waitFor(() => state.backend.stats().fieldUploads > before.fieldUploads, 4000);
    await h.frames(3);
    const layer = el.querySelector<HTMLCanvasElement>(":scope > canvas[data-abgin-layer]")!;
    const after = state.backend.stats();
    return {
      path: controller.inspect(el)?.path,
      fields: after.fieldUploads - before.fieldUploads,
      uploads: after.uploads - before.uploads,
      width: layer.width,
      text: el.textContent,
    };
  });
  expect(r).toMatchObject({ path: "layer", fields: 1, uploads: 0, text: "II" });
  // Two bars now: the middle of the row is the gap between them.
  const { row } = await rowAndPoints(page, []);
  const runs = row.reduce((n, a, i) => n + (a === 255 && (row[i - 1] ?? 0) !== 255 ? 1 : 0), 0);
  expect(runs).toBe(2);
});

test("vertical text, and browsers that cannot cut a backdrop to text, keep the CSS look", async ({ page }) => {
  await glassPage(page, STAGE("I", "writing-mode: vertical-rl"), SHEETS);
  const cut = await cuts(page);
  const r = await start(page);
  expect(r.layers).toBe(0);
  expect(r.path).toBe("css");
  // Firefox: the CSS material is not a backdrop at all, so there is nothing for the engine to draw.
  expect(r.reason).toBe(cut ? "text-unsupported" : "css-material-inactive");
  expect(r.text).toBe("I");
});
