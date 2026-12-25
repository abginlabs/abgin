// The styles of @abgin/styles (STYLES.md): what each one must show in the browser. A style may restyle components,
// unlike a pack (design-packs.e2e.ts), but in every style text stays readable on each surface in light and dark,
// surfaces turn opaque when people ask for less transparency and drop their backdrop in forced colors, focus stays
// visible, and a Standard or Glass region inside it, or anywhere else on the page, looks as it does without the
// style. What can be read from the files (the layer, the scope, the manifest, the size) is in
// packages/styles/tests/styles.spec.ts. Runs on the built package.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { createTheme, themeCss, type TokenData } from "../../packages/css/src/theme.ts";
import { CSS, open } from "./helpers.ts";

const ROOT = join(import.meta.dirname, "..", "..");
/** The scoped styles of @abgin/styles; Glass, built from the tokens instead, has tests of its own. */
const styles = Object.keys(
  (
    JSON.parse(readFileSync(join(ROOT, "packages", "styles", "dist", "styles.json"), "utf8")) as {
      designs: Record<string, unknown>;
    }
  ).designs,
).filter((name) => name !== "glass");
/** The theme files of @abgin/css, each with the stylesheet it comes in: a new one is checked with every style. */
const NAMED_THEMES = (
  JSON.parse(readFileSync(join(ROOT, "packages", "css", "dist", "themes.json"), "utf8")) as {
    themes: { light: string; dark: string; css: string }[];
  }
).themes.flatMap((f) => [f.light, f.dark].map((name) => ({ name, css: `/packages/css/dist/${f.css}` })));

/** The slots components read (DESIGN_TOKENS.md "Surface slots"). */
const SLOTS = [
  "overlay-fill",
  "overlay-edge",
  "overlay-shadow",
  "overlay-backdrop",
  "bar-fill",
  "bar-edge",
  "bar-shadow",
  "bar-backdrop",
  "control-fill",
  "control-shadow",
  "control-shadow-pressed",
  "container-fill",
  "container-edge",
  "container-shadow",
  "well-fill",
  "well-edge",
  "well-shadow",
].map((s) => `--ab-surface-${s}`);

/** One surface of each role. */
const SURFACES = [
  { role: "overlay", html: `<div class="popover" popover="manual" id="overlay">Saved to Photos</div>` },
  { role: "bar", html: `<nav class="navbar" id="bar">Library</nav>` },
  { role: "container", html: `<div class="card" id="container"><div class="card-body">Card</div></div>` },
  {
    role: "control",
    html: `<header class="appbar"><button type="button" class="btn btn-soft btn-pill" id="control">Done</button></header>`,
  },
  { role: "well", html: `<input class="input" id="well" value="Sara" aria-label="Name">` },
];
const APPBAR = "/packages/css/dist/components/appbar.css";
const GLASS_APPBAR = "/packages/styles/dist/glass/appbar.css";
const url = (name: string): string => `/packages/styles/dist/${name}.css`;
const markup = (design: string, inner = SURFACES.map((s) => s.html).join("")): string =>
  `<div data-style="${design}" id="region">${inner}<button type="button" class="btn btn-primary" id="button">Save</button></div>`;

/** One of the common components, and the optional ones the styles change most. */
const KIT =
  `<button type="button" class="btn btn-primary">Save</button><button type="button" class="btn">Cancel</button>` +
  `<button type="button" class="btn btn-soft btn-warning">Later</button>` +
  `<input class="input" value="Sara" aria-label="Name"><input type="checkbox" class="toggle" checked aria-label="On">` +
  `<input type="range" class="range range-primary" aria-label="Volume"><span class="badge badge-success">New</span>` +
  `<div class="card"><div class="card-body"><p class="text-muted">Card</p></div></div>` +
  `<fieldset class="segmented"><legend class="visually-hidden">View</legend>` +
  `<label class="segmented-item"><input type="radio" name="v" checked>Grid</label>` +
  `<label class="segmented-item"><input type="radio" name="v">List</label></fieldset>` +
  `<button type="button" class="tile tile-primary">Music</button><span class="chip">Tag</span>`;
const EXTRA = ["segmented", "tile", "chip"].map((c) => `/packages/css/dist/components/${c}.css`);
/** What can be seen of each element in #look, and how it moves: everything a style may change. */
const PROPERTIES = [
  "color",
  "background-color",
  "background-image",
  "border-top-color",
  "border-top-width",
  "border-top-left-radius",
  "box-shadow",
  "text-shadow",
  "font-family",
  "font-weight",
  "transform",
  "transition-duration",
  "transition-timing-function",
  "filter",
];
async function looks(page: Page, css: readonly string[], html: string, theme = ""): Promise<string[]> {
  await open(page, css);
  // The theme first, then the components, so none of them is still fading to its colors.
  if (theme) await page.addStyleTag({ content: theme });
  await page.evaluate((text) => {
    document.body.innerHTML = text;
  }, html);
  return page.locator("#look").evaluate((look, names) => {
    const all = [look, ...look.querySelectorAll("*")];
    return all.flatMap((el) =>
      [null, "::before", "::after"].map((pseudo) => {
        const s = getComputedStyle(el, pseudo);
        return `${el.tagName.toLowerCase()}.${el.getAttribute("class") ?? ""}${pseudo ?? ""} ${names.map((n) => s.getPropertyValue(n)).join(" | ")}`;
      }),
    );
  }, PROPERTIES);
}

/** A theme of someone's own, made with @abgin/css/theme: it changes every color, the shadows and the corners. */
const OWN = createTheme(
  {
    primary: "oklch(55.343% 0.17386 38.4)",
    secondary: "oklch(51.094% 0.08606 186.39)",
    accent: "oklch(52.459% 0.19895 3.96)",
    grays: "warm",
    roundness: 1.5,
  },
  JSON.parse(readFileSync(join(ROOT, "packages", "css", "dist", "tokens.json"), "utf8")) as TokenData,
);
/** Where that theme applies: in place of the built-in themes, by name, or by the system; and a built-in one inside. */
const THEMED = [
  { title: "in place of the light theme", css: themeCss(OWN), attribute: `data-theme="light"` },
  { title: "in place of the dark theme", css: themeCss(OWN), attribute: `data-theme="dark"` },
  { title: "in the system's dark mode", css: themeCss(OWN), attribute: `data-theme="auto"`, system: "dark" as const },
  { title: "by name", css: themeCss(OWN, { name: "ocean" }), attribute: `data-theme="ocean"` },
  { title: "by name, dark", css: themeCss(OWN, { name: "ocean" }), attribute: `data-theme="ocean-dark"` },
  {
    title: "by name, with the built-in dark theme inside",
    css: themeCss(OWN, { name: "ocean" }),
    around: `data-theme="ocean"`,
    attribute: `data-theme="dark"`,
  },
];

/** The small colored pieces that hold a word: a style paints light and shade on them, right behind the letters. */
const PIECES: Readonly<Record<string, string>> = {
  btn: `<button type="button" class="btn btn-COLOR">Now</button>`,
  "btn-soft": `<button type="button" class="btn btn-soft btn-COLOR">Now</button>`,
  badge: `<span class="badge badge-COLOR">Now</span>`,
  "badge-soft": `<span class="badge badge-soft badge-COLOR">Now</span>`,
  "badge-outline": `<span class="badge badge-outline badge-COLOR">Now</span>`,
  avatar: `<span class="avatar avatar-COLOR">M</span>`,
};
const COLORS = ["neutral", "primary", "secondary", "accent", "info", "success", "warning", "error"];

/**
 * The lowest contrast of the word in each `[data-piece]`, against the pixels behind it: a picture of the page with the
 * words hidden, read where the letters are. Contrast from the CSS alone can't see a highlight drawn over the color.
 */
async function wordContrast(page: Page): Promise<Record<string, number>> {
  const words = await page.locator("[data-piece]").evaluateAll((pieces) =>
    pieces.map((piece) => {
      const el = piece.firstElementChild as HTMLElement;
      const range = document.createRange();
      range.selectNodeContents(el);
      const box = range.getBoundingClientRect();
      const paint = document.createElement("canvas").getContext("2d")!;
      paint.fillStyle = getComputedStyle(el).color;
      paint.fillRect(0, 0, 1, 1);
      const color = [...paint.getImageData(0, 0, 1, 1).data];
      // The height of the small letters: above and below them a line of text is empty.
      // In pixels of the picture, which has more of them on a sharp screen.
      const at = [box.x, box.y + box.height * 0.3, box.width, box.height * 0.45].map((v) =>
        Math.round(v * devicePixelRatio),
      );
      return { name: (piece as HTMLElement).dataset["piece"]!, color, at };
    }),
  );
  await page.addStyleTag({
    content:
      "[data-piece] * { color: transparent !important; text-shadow: none !important; transition: none !important }",
  });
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
      const light = (rgb: number[]): number => {
        const [r, g, b] = rgb.map((v) => (v <= 10.31475 ? v / 3294.6 : ((v / 255 + 0.055) / 1.055) ** 2.4));
        return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
      };
      return Object.fromEntries(
        list.map(({ name, color, at }) => {
          const pixels = paint.getImageData(at[0]!, at[1]!, at[2]!, at[3]!).data;
          let lowest = 21;
          for (let i = 0; i < pixels.length; i += 4) {
            const behind = [pixels[i]!, pixels[i + 1]!, pixels[i + 2]!];
            const alpha = color[3]! / 255;
            const word = light(behind.map((v, c) => color[c]! * alpha + v * (1 - alpha)));
            const back = light(behind);
            lowest = Math.min(lowest, (Math.max(word, back) + 0.05) / (Math.min(word, back) + 0.05));
          }
          return [name, Math.round(lowest * 100) / 100];
        }),
      );
    },
    [picture, words] as const,
  );
}

/**
 * The words of the control (a button) read from a picture of it, over a black and over a white ground: some styles draw
 * a button's face as an image, which its fill color alone can't show. Gives the lowest contrast of the words against the
 * pixels behind them on each ground, and whether the face hides the ground (the same pixels on both).
 */
async function face(page: Page, id: string): Promise<{ black: number; white: number; opaque: boolean }> {
  const { color, at } = await page.locator(`#${id}`).evaluate((el) => {
    const range = document.createRange();
    range.selectNodeContents(el);
    const box = range.getBoundingClientRect();
    const paint = document.createElement("canvas").getContext("2d")!;
    paint.fillStyle = getComputedStyle(el).color;
    paint.fillRect(0, 0, 1, 1);
    // The height of the small letters: above and below them a line of text is empty.
    const at = { x: box.x, y: box.y + box.height * 0.3, width: box.width, height: box.height * 0.45 };
    return { color: [...paint.getImageData(0, 0, 1, 1).data], at };
  });
  const hide = await page.addStyleTag({
    content: `#${id}, #${id} * { color: transparent !important; text-shadow: none !important; transition: none !important }`,
  });
  const pictures: string[] = [];
  for (const ground of ["rgb(0, 0, 0)", "rgb(255, 255, 255)"]) {
    await page.locator(`#${id}`).evaluate((el, g) => {
      el.parentElement!.style.background = g;
    }, ground);
    pictures.push((await page.screenshot({ clip: at, animations: "disabled", scale: "css" })).toString("base64"));
  }
  await hide.evaluate((style) => {
    (style as ChildNode).remove();
  });
  await page.locator(`#${id}`).evaluate((el) => {
    el.parentElement!.style.background = "";
  });
  return page.evaluate(
    async ([list, word]) => {
      const read = async (data: string): Promise<Uint8ClampedArray> => {
        const image = new Image();
        image.src = `data:image/png;base64,${data}`;
        await image.decode();
        const canvas = document.createElement("canvas");
        canvas.width = image.width;
        canvas.height = image.height;
        const paint = canvas.getContext("2d")!;
        paint.drawImage(image, 0, 0);
        return paint.getImageData(0, 0, image.width, image.height).data;
      };
      const light = (rgb: number[]): number => {
        const [r, g, b] = rgb.map((v) => (v <= 10.31475 ? v / 3294.6 : ((v / 255 + 0.055) / 1.055) ** 2.4));
        return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
      };
      const lowest = (pixels: Uint8ClampedArray): number => {
        let low = 21;
        const alpha = word[3]! / 255;
        for (let i = 0; i < pixels.length; i += 4) {
          const behind = [pixels[i]!, pixels[i + 1]!, pixels[i + 2]!];
          const ink = light(behind.map((v, c) => word[c]! * alpha + v * (1 - alpha)));
          const back = light(behind);
          low = Math.min(low, (Math.max(ink, back) + 0.05) / (Math.min(ink, back) + 0.05));
        }
        return Math.round(low * 100) / 100;
      };
      const [black, white] = await Promise.all(list.map(read));
      let opaque = true;
      for (let i = 0; i < black!.length; i++) if (i % 4 !== 3 && Math.abs(black![i]! - white![i]!) > 2) opaque = false;
      return { black: lowest(black!), white: lowest(white!), opaque };
    },
    [pictures, color] as const,
  );
}

/** Computed fill and shadow of the bar (a navbar) inside `selector`. */
const bar = (page: Page, selector: string): Promise<string> =>
  page
    .locator(`${selector} > .navbar`)
    .evaluate((el) => `${getComputedStyle(el).backgroundColor} | ${getComputedStyle(el).boxShadow}`);

/**
 * The pairs of a style and a theme file whose text is still below 4.5:1, as "<style> <theme> pieces" or "surfaces".
 * Every pair reads now, so the list is empty. They are checked all the same, and nothing is added to it.
 */
const GAPS = new Set<string>([]);

// Every theme file with every style, with Standard, and with Glass's CSS material: the text on each surface and on the
// small colored pieces. Glass's other tests use the built-in themes; glass-material.e2e.ts reads its buttons over
// pictures in every theme file too.
for (const name of ["standard", ...styles, "glass"])
  test.describe(`style ${name} in the theme files`, () => {
    const own = name === "standard" ? [] : [url(name)];
    for (const theme of NAMED_THEMES) {
      test(`keeps text readable on every surface, ${theme.name}`, async ({ page }) => {
        test.fail(GAPS.has(`${name} ${theme.name} surfaces`), "a known gap: see GAPS");
        await open(page, [CSS.standard, APPBAR, ...own, theme.css], markup(name));
        await page.locator("html").evaluate((html, t) => {
          html.setAttribute("data-theme", t);
        }, theme.name);
        await page.waitForFunction(() => document.getAnimations().every((a) => a.playState === "finished"));
        for (const { role } of SURFACES) {
          const contrast =
            role === "control"
              ? await face(page, role)
              : await page.locator(`#${role}`).evaluate((el) => window.probe.textContrast(el));
          expect(Math.min(contrast.black, contrast.white), `${role} text`).toBeGreaterThanOrEqual(4.5);
        }
      });

      test(`keeps the words on small colored pieces readable, ${theme.name}`, async ({ page }) => {
        test.fail(GAPS.has(`${name} ${theme.name} pieces`), "a known gap: see GAPS");
        const pieces = Object.entries(PIECES).flatMap(([piece, html]) =>
          COLORS.map((color) => `<div data-piece="${piece} ${color}">${html.replaceAll("COLOR", color)}</div>`),
        );
        await open(page, [CSS.standard, "/packages/css/dist/components/avatar.css", ...own, theme.css]);
        await page.evaluate(
          ([html, design, t]) => {
            document.documentElement.dataset["theme"] = t;
            document.body.innerHTML = `<div data-style="${design}" style="display: grid; grid-template-columns: repeat(8, 5.5rem); gap: 1rem; padding: 1rem">${html}</div>`;
          },
          [pieces.join(""), name, theme.name] as const,
        );
        const low = Object.entries(await wordContrast(page)).filter(([, contrast]) => contrast < 4.5);
        expect(low).toEqual([]);
      });
    }
  });

for (const name of styles) {
  test.describe(`style ${name}`, () => {
    for (const theme of ["light", "dark"])
      test(`keeps text readable on every surface, ${theme}`, async ({ page }) => {
        await open(page, [CSS.standard, APPBAR, url(name)], markup(name));
        await page.locator("html").evaluate((html, t) => {
          html.setAttribute("data-theme", t);
        }, theme);
        await page.waitForFunction(() => document.getAnimations().every((a) => a.playState === "finished"));
        for (const { role } of SURFACES) {
          // Over black and over white, so whatever is behind a see-through surface, its text stays readable. A
          // control is a button, whose face may be an image: it is read from a picture.
          const contrast =
            role === "control"
              ? await face(page, role)
              : await page.locator(`#${role}`).evaluate((el) => window.probe.textContrast(el));
          expect(Math.min(contrast.black, contrast.white), `${role} text`).toBeGreaterThanOrEqual(4.5);
        }
      });

    for (const theme of ["light", "dark"])
      test(`keeps the words on small colored pieces readable, light and shade included, ${theme}`, async ({ page }) => {
        const pieces = Object.entries(PIECES).flatMap(([piece, html]) =>
          COLORS.map((color) => `<div data-piece="${piece} ${color}">${html.replaceAll("COLOR", color)}</div>`),
        );
        await open(page, [CSS.standard, "/packages/css/dist/components/avatar.css", url(name)]);
        await page.evaluate(
          ([html, design, scheme]) => {
            document.documentElement.dataset["theme"] = scheme;
            document.body.innerHTML = `<div data-style="${design}" style="display: grid; grid-template-columns: repeat(8, 5.5rem); gap: 1rem; padding: 1rem">${html}</div>`;
          },
          [pieces.join(""), name, theme] as const,
        );
        const low = Object.entries(await wordContrast(page)).filter(([, contrast]) => contrast < 4.5);
        expect(low).toEqual([]);
      });

    test("is opaque with reduced transparency, and has no backdrop in forced colors", async ({ page }) => {
      await open(page, [CSS.standard, APPBAR, url(name)], markup(name));
      await page.locator("#region").evaluate((el) => {
        el.setAttribute("data-transparency", "reduced");
      });
      await page.waitForFunction(() => document.getAnimations().every((a) => a.playState === "finished"));
      for (const { role } of SURFACES) {
        const alpha =
          role === "control"
            ? (await face(page, role)).opaque
              ? 1
              : 0
            : await page.locator(`#${role}`).evaluate((el) => window.probe.textContrast(el).alpha);
        expect(alpha, `${role} fill`).toBe(1);
      }
      await page.emulateMedia({ forcedColors: "active" });
      for (const role of ["overlay", "bar"]) {
        const filter = await page.locator(`#${role}`).evaluate((el) => getComputedStyle(el).backdropFilter);
        expect(filter, `${role} backdrop`).toBe("none");
      }
    });

    test("shows where the focus is, on a text field and a button", async ({ page }) => {
      await open(page, [CSS.standard, APPBAR, url(name)], markup(name));
      for (const id of ["well", "button"]) {
        const ring = (): Promise<string> =>
          page.locator(`#${id}`).evaluate((el) => {
            const s = getComputedStyle(el);
            return `${s.outlineStyle} ${s.outlineWidth} ${s.outlineColor} | ${s.boxShadow}`;
          });
        const before = await ring();
        await page.locator(`#${id}`).focus();
        const after = await ring();
        expect(after, `${id} changes when it has the focus`).not.toBe(before);
        expect(after.startsWith("none") && after.endsWith("| none"), `${id} has a ring`).toBe(false);
      }
    });

    // Known limit (STYLES.md): a region of another style inside a style inherits no slot, but the style's own colors
    // and its patches still reach the components in it, as a patch selects them by their place inside the style.
    test("gives no slot to a Standard or Glass region inside it, and leaves the rest of the page alone", async ({
      page,
    }) => {
      const nav = `<nav class="navbar">Library</nav>`;
      const page_ =
        `<div id="glass" data-style="glass">${nav}</div><div id="standard">${nav}</div>` +
        `<div data-style="${name}">${nav}<div id="in-standard" data-style="standard">${nav}</div>` +
        `<div id="in-glass" data-style="glass">${nav}</div></div>`;
      await open(page, [CSS.all, APPBAR, GLASS_APPBAR], page_);
      const without = { standard: await bar(page, "#standard"), glass: await bar(page, "#glass") };
      await open(page, [CSS.all, APPBAR, GLASS_APPBAR, url(name)], page_);
      for (const id of ["in-standard", "in-glass"]) {
        const slots = await page
          .locator(`#${id}`)
          .evaluate(
            (el, names) => names.map((n) => getComputedStyle(el).getPropertyValue(n).trim()).filter(Boolean),
            SLOTS,
          );
        expect(slots, `${id} inherits no slot`).toEqual([]);
      }
      expect(await bar(page, "#standard"), "Standard elsewhere").toBe(without.standard);
      expect(await bar(page, "#glass"), "Glass elsewhere").toBe(without.glass);
    });

    // A theme that starts inside the style, on a surface itself or on a wrapper, gives the surfaces in it that theme's
    // material, as a region of the style inside that theme has: the slots are worked out again where a theme starts. The
    // built-in themes and two theme files, one light and one dark, whose colors differ from the page's.
    const file = (theme: string): string[] => NAMED_THEMES.filter((t) => t.name === theme).map((t) => t.css);
    for (const [outer, inner] of [
      ["light", "dark"],
      ["dark", "light"],
      ["light", "firuzeh-light"],
      ["light", "golnar-dark"],
    ] as const)
      test(`a ${inner} theme inside a ${outer} page makes its surfaces of its own colors`, async ({ page }) => {
        const kit = (id: string, theme = ""): string =>
          `<div class="card" id="${id}-card"${theme}><div class="card-body">Card</div></div>` +
          `<nav class="navbar" id="${id}-bar"${theme}>Library</nav>` +
          `<ul class="list" id="${id}-region"${theme}><li class="list-row">Row</li></ul>` +
          `<input class="input" id="${id}-well" aria-label="Name"${theme}>` +
          `<div class="popover" popover="manual" id="${id}-overlay"${theme}>Saved</div>`;
        const at = ` data-theme="${inner}"`;
        await open(
          page,
          [CSS.all, "/packages/css/dist/components/list.css", ...file(inner), url(name)],
          `<div data-theme="${inner}"><div data-style="${name}">${kit("want")}</div></div>` +
            `<div data-theme="${outer}"><div data-style="${name}">${kit("own", at)}<div${at}>${kit("wrapped")}</div>` +
            `${kit("page")}</div></div>`,
        );
        const surface = (id: string): Promise<string> =>
          page
            .locator(`#${id}`)
            .evaluate((el) => `${getComputedStyle(el).backgroundColor} | ${getComputedStyle(el).boxShadow}`);
        for (const part of ["card", "bar", "region", "well", "overlay"]) {
          const want = await surface(`want-${part}`);
          expect(await surface(`wrapped-${part}`), `${part} in a wrapper with the theme`).toBe(want);
          expect(await surface(`own-${part}`), `${part} with the theme on it`).toBe(want);
          // The page's own theme still makes the rest.
          expect(await surface(`page-${part}`), `${part} of the page`).not.toBe(want);
        }
      });

    // A plain list runs on the page with no card behind it: no fill, no shadow, and no face of a panel either.
    test("gives a plain list no panel face", async ({ page }) => {
      await open(
        page,
        [CSS.all, "/packages/css/dist/components/list.css", url(name)],
        `<div data-style="${name}"><ul class="list list-plain" id="plain"><li class="list-row">Row</li></ul>` +
          `<ul class="list" id="panel"><li class="list-row">Row</li></ul></div>`,
      );
      const face = (id: string): Promise<string[]> =>
        page.locator(`#${id}`).evaluate((el) => {
          const s = getComputedStyle(el);
          return [s.backgroundColor, s.backgroundImage, s.boxShadow];
        });
      expect(await face("plain")).toEqual(["rgba(0, 0, 0, 0)", "none", "none"]);
      // The list that is not plain keeps its panel.
      expect(await face("panel")).not.toEqual(["rgba(0, 0, 0, 0)", "none", "none"]);
    });

    for (const theme of ["light", "dark"])
      test(`a Standard region inside it looks and moves as it does on its own, ${theme}`, async ({ page }) => {
        const alone = await looks(
          page,
          [CSS.all, ...EXTRA],
          `<div data-theme="${theme}"><div data-style="standard" id="look">${KIT}</div></div>`,
        );
        const inside = await looks(
          page,
          [CSS.all, ...EXTRA, url(name)],
          `<div data-theme="${theme}"><div data-style="${name}"><div data-style="standard" id="look">${KIT}</div></div></div>`,
        );
        expect(inside).toEqual(alone);
      });

    // The theme and the style sit on one element here, as on <html>: the style's colors take the place of the theme's
    // there, and the region inside must still find the theme's.
    for (const { title, css, around = "", attribute, system } of THEMED)
      test(`a Standard region inside it keeps a theme of your own, ${title}`, async ({ page }) => {
        if (system) await page.emulateMedia({ colorScheme: system });
        const inner = `<div data-style="standard" id="look">${KIT}</div>`;
        const wrap = (design: string): string => `<div ${around}><div ${attribute}${design}>${inner}</div></div>`;
        const alone = await looks(page, [CSS.all, ...EXTRA], wrap(""), css);
        const inside = await looks(page, [CSS.all, ...EXTRA, url(name)], wrap(` data-style="${name}"`), css);
        expect(inside).toEqual(alone);
        // The theme does change what is compared.
        if (!around) expect(alone).not.toEqual(await looks(page, [CSS.all, ...EXTRA], wrap("")));
      });
  });
}

// The engines find what they move by the class prefix the CSS declares (--ab-prefix), as the components' behaviors do:
// with the prefixed CSS (the Tailwind plugin's prefix, or the prefix transform), a count still jiggles and a piece
// pressed from the keyboard still wobbles.
for (const prefix of ["", "ab-"])
  test(`the engine moves the pieces as each style says${prefix ? ", with a class prefix" : ""}`, async ({ page }) => {
    const a = prefix ? "data-ab-style" : "data-style";
    const c = (name: string): string => prefix + name;
    await open(
      page,
      prefix
        ? [CSS.prefixed, "/tests/browser/.generated/jelly.ab.css", "/tests/browser/.generated/clay.ab.css"]
        : [CSS.all, url("jelly"), url("clay")],
      // Jelly jiggles and wobbles, Clay bounces and doesn't wobble, and a Standard region inside Jelly keeps still.
      `<div ${a}="jelly"><span class="${c("badge")}" id="jelly-badge">1</span><button class="${c("btn")}" id="jelly-press">Go</button>
        <div ${a}="standard"><span class="${c("badge")}" id="standard-badge">1</span><button class="${c("btn")}" id="standard-press">Go</button></div>
      </div>
      <div ${a}="clay"><span class="${c("badge")}" id="clay-badge">1</span><button class="${c("btn")}" id="clay-press">Go</button></div>`,
    );
    const moved = await page.evaluate(async () => {
      const { start } = await import("@abgin/styles/engine");
      const byId = (id: string): HTMLElement => document.getElementById(id) as HTMLElement;
      start();
      for (const s of ["jelly", "standard", "clay"]) byId(`${s}-badge`).textContent = "2";
      await new Promise((resolve) => setTimeout(resolve, 50));
      // A click with no pointer behind it comes from the keyboard.
      for (const s of ["jelly", "standard", "clay"]) byId(`${s}-press`).click();
      const ids = (id: string): string[] =>
        byId(id)
          .getAnimations()
          .filter((a) => a.id)
          .map((a) => a.id);
      return Object.fromEntries(
        ["jelly", "standard", "clay"].flatMap((s) => [
          [`${s} badge`, ids(`${s}-badge`)],
          [`${s} press`, ids(`${s}-press`)],
        ]),
      );
    });
    expect(moved).toEqual({
      "jelly badge": ["ab-count"],
      "jelly press": ["ab-wobble"],
      "standard badge": [],
      "standard press": [],
      "clay badge": ["ab-count"],
      "clay press": [],
    });
  });

// The light of the page is still until an app asks: moving it restyles every element, which made big pages slow.
const ANGLE = "--ab-light-angle";
for (const name of ["neumorphism", "clay", "jelly", "skeuo"])
  test(`the light of ${name} keeps still until the page asks it to move`, async ({ page }) => {
    await open(page, [CSS.all, url(name)], markup(name));
    const started = await page.evaluate(async () => {
      const { start } = await import("@abgin/styles/engine");
      const engine = start(document.getElementById("region") as HTMLElement);
      Object.assign(globalThis, { engine });
      return { profile: engine.profile, following: engine.light.following };
    });
    expect(started).toEqual({ profile: "none", following: "none" });
    await page.mouse.move(900, 40);
    await page.mouse.move(1100, 60);
    await page.waitForTimeout(150);
    expect(await page.evaluate(() => document.documentElement.getAttribute("style"))).toBeNull();
    // Asked, it turns toward the mouse at the top right, and writes nothing but its angle.
    await page.evaluate(() => {
      (globalThis as unknown as { engine: import("@abgin/styles/engine").Engine }).engine.light.follow("pointer");
    });
    await page.mouse.move(1270, 10);
    const angle = (): Promise<number> =>
      page.evaluate((token) => Number.parseFloat(document.documentElement.style.getPropertyValue(token)), ANGLE);
    await expect.poll(angle).toBeGreaterThan(20);
    expect(await page.evaluate(() => [...document.documentElement.style])).toEqual([ANGLE]);
    // And back to the top left when it is told to keep still again.
    await page.evaluate(() => {
      (globalThis as unknown as { engine: import("@abgin/styles/engine").Engine }).engine.light.follow("none");
    });
    await expect.poll(angle).toBe(-45);
  });

test("on a page where a new angle costs too much, the light takes one step when the mouse rests", async ({ page }) => {
  await open(page, [CSS.all, url("clay")], markup("clay"));
  await page.evaluate(async () => {
    const { startLight } = await import("@abgin/styles/light");
    const angles: number[] = [];
    Object.assign(globalThis, { angles });
    startLight(document.documentElement, { onChange: ({ angle }) => angles.push(angle) });
    // On this page each new angle takes 20 ms of work before the frame is drawn, as the styles of a big page do.
    new MutationObserver(() => {
      const until = performance.now() + 20;
      while (performance.now() < until);
    }).observe(document.documentElement, { attributes: true, attributeFilter: ["style"] });
  });
  const angles = (): Promise<number[]> =>
    page.evaluate(() => (globalThis as unknown as { angles: number[] }).angles.map(Math.round));
  await page.mouse.move(1270, 10);
  // The first step tells the light what a step costs; the next one waits until it can be the last.
  const toMouse = Math.round((Math.atan2(1270 / 640 - 1, 1 - 10 / 360) * 180) / Math.PI);
  await expect.poll(async () => (await angles()).at(-1)).toBe(toMouse);
  expect((await angles()).length).toBeLessThanOrEqual(3);
  const before = (await angles()).length;
  await page.mouse.move(640, 700);
  await expect.poll(async () => Math.abs((await angles()).at(-1) ?? 0)).toBeGreaterThan(178);
  expect((await angles()).length).toBe(before + 1);
});
