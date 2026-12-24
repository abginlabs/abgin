// Spinner kinds (docs/components/spinner-kinds.md): dots, bars, pulse, orbit and morph, each a class on the one spinner
// element. They take the spinner's colors and sizes, are pictures that are never read, move only transform and
// opacity, and with reduced motion nothing travels or turns: each one only breathes. The dots hop in the direction of
// the text.

import { expect, test, type Page } from "@playwright/test";
import { CSS, open, pageErrors } from "./helpers.ts";

const SHEETS = [CSS.all, "/packages/css/dist/components/spinner-kinds.css"];
const KINDS = ["dots", "bars", "pulse", "orbit", "morph"] as const;
const ROW = (extra = ""): string =>
  `<p style="font-size: 16px; color: oklch(40% 0.1 250)">${KINDS.map(
    (kind) => `<span class="spinner spinner-${kind} ${extra}" id="${kind}" aria-hidden="true"></span>`,
  ).join(" ")}</p>`;

/** What each kind draws at a share of its loop: where its parts are and how clear, every animation paused there. */
const drawnAt = (page: Page, kind: string, share: number) =>
  page.locator(`#${kind}`).evaluate((el, at) => {
    return el.getAnimations({ subtree: true }).map((animation) => {
      const effect = animation.effect as KeyframeEffect;
      animation.pause();
      animation.currentTime = Number(effect.getComputedTiming().duration) * at;
      const s = getComputedStyle(effect.target!, effect.pseudoElement);
      return { place: [s.translate, s.rotate, s.scale, s.transform].join(" "), opacity: s.opacity };
    });
  }, share);

test("each kind moves, takes the spinner's color and size, and is never read", async ({ page }) => {
  const errors = pageErrors(page);
  await open(page, SHEETS, `${ROW()}${ROW("spinner-primary spinner-xl").replaceAll('id="', 'id="big-')}`);
  for (const kind of KINDS) {
    const [plain, big] = await Promise.all(
      [kind, `big-${kind}`].map((id) =>
        page.locator(`#${id}`).evaluate((el) => ({
          color: getComputedStyle(el).color,
          width: el.getBoundingClientRect().width,
          moving: el.getAnimations({ subtree: true }).length,
          properties: [
            ...new Set(
              el
                .getAnimations({ subtree: true })
                .flatMap((a) => (a.effect as KeyframeEffect).getKeyframes())
                .flatMap((frame) => Object.keys(frame))
                .filter((key) => !["offset", "easing", "composite", "computedOffset"].includes(key)),
            ),
          ],
        })),
      ),
    );
    expect(plain?.moving, kind).toBeGreaterThan(0);
    // The color of the text by default, and a color class gives its own.
    expect(plain?.color, kind).toBe(
      await page
        .locator("p")
        .first()
        .evaluate((p) => getComputedStyle(p).color),
    );
    expect(big?.color, kind).not.toBe(plain?.color);
    expect(big?.width ?? 0, kind).toBeGreaterThan(plain?.width ?? 0);
    for (const property of plain?.properties ?? [])
      expect(["opacity", "rotate", "scale", "transform", "translate"], `${kind} ${property}`).toContain(property);
  }
  expect(await page.locator("p").first().ariaSnapshot()).not.toMatch(/img/);
  expect(errors).toEqual([]);
});

for (const motion of ["no-preference", "reduce"] as const)
  test(`with ${motion} motion, ${motion === "reduce" ? "nothing travels or turns, each only breathes" : "each travels or turns"}`, async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: motion });
    await open(page, SHEETS, ROW());
    for (const kind of KINDS) {
      const shares = [0.05, 0.3, 0.55, 0.8];
      const frames = await Promise.all(shares.map((share) => drawnAt(page, kind, share)));
      const places = new Set(frames.map((frame) => frame.map((part) => part.place).join(" | ")));
      if (motion === "reduce") expect([...places], kind).toHaveLength(1);
      else expect(places.size, kind).toBeGreaterThan(1);
    }
  });

for (const dir of ["ltr", "rtl"] as const)
  test(`the bright dot hops in the direction of the text, ${dir}`, async ({ page }) => {
    await open(page, SHEETS, `<div dir="${dir}">${ROW()}</div>`);
    const x = async (share: number): Promise<number> => {
      await drawnAt(page, "dots", share);
      return page.locator("#dots").evaluate((el) => {
        const moving = el.getAnimations({ subtree: true })[0]?.effect as KeyframeEffect | undefined;
        const s = getComputedStyle(moving!.target!, moving!.pseudoElement);
        return Number.parseFloat(s.translate.split(" ")[0] ?? "0");
      });
    };
    // On the first dot, then the second, then the third.
    const first = await x(0.1);
    const second = await x(0.45);
    const third = await x(0.8);
    if (dir === "ltr")
      expect(first < second && second < third, `${String(first)} ${String(second)} ${String(third)}`).toBe(true);
    else expect(first > second && second > third, `${String(first)} ${String(second)} ${String(third)}`).toBe(true);
  });
