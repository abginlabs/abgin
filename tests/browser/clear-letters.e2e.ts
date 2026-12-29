// Legible pure glass (D-132): a neutral surface in the `clear` material has no fill floor, so its face alone cannot keep
// words legible over any backdrop. With data-glass-legible a soft shade lies behind the letters instead. These tests measure what a
// reader sees: every letter pixel against the pixels drawn right under it (the backdrop through the glass, and the
// shade), over white, black, stripes, and a bright gradient, without the engine.

import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { CSS, open } from "./helpers.ts";

const ROLES = ["primary", "secondary", "accent", "neutral", "info", "success", "warning", "error"];
const BACKDROPS = {
  white: "oklch(100% 0 0)",
  black: "oklch(0% 0 0)",
  stripes: "repeating-linear-gradient(90deg, oklch(100% 0 0) 0 4px, oklch(0% 0 0) 4px 8px)",
  gradient: "linear-gradient(90deg, oklch(90% 0.19 100), oklch(70% 0.25 330), oklch(60% 0.2 250))",
} as const;
/** A test color for finding the letters: far from every backdrop and label. */
const MARK = "oklch(70% 0.3 330)";
const still = `<style>*, *::before, *::after { transition: none !important; animation: none !important }</style>`;

interface Letters {
  id: string;
  samples: number;
  min: number;
  below: number;
}

/**
 * Renders #shot four times: as it is, without the letters' fill (the shade stays), and twice without the shade to find
 * the letters. Each element marked `data-letters` is measured over the letter pixels of its own text.
 */
async function letters(page: Page): Promise<Letters[]> {
  const shot = async (css: string): Promise<string> => {
    await page.evaluate((text) => {
      let style = document.getElementById("letters-pass");
      if (!style) {
        style = document.createElement("style");
        style.id = "letters-pass";
        document.head.append(style);
      }
      style.textContent = text;
    }, css);
    return (await page.locator("#shot").screenshot({ animations: "disabled" })).toString("base64");
  };
  const words = "[data-letters], [data-letters] *";
  // The fill of the letters only: the shade is made from the words' color, which must stay as it is.
  const plain = await shot("");
  const under = await shot(`:is(${words}) { -webkit-text-fill-color: transparent !important }`);
  const none = await shot(
    `:is(${words}) { -webkit-text-fill-color: transparent !important; text-shadow: none !important }`,
  );
  const marked = await shot(
    `:is(${words}) { -webkit-text-fill-color: ${MARK} !important; text-shadow: none !important }`,
  );
  await shot("");
  return page.evaluate(
    async ({ pngs, mark }) => {
      const decode = async (png: string): Promise<{ data: Uint8ClampedArray; width: number }> => {
        const img = new Image();
        img.src = `data:image/png;base64,${png}`;
        await img.decode();
        const canvas = Object.assign(document.createElement("canvas"), { width: img.width, height: img.height });
        const context = canvas.getContext("2d", { willReadFrequently: true })!;
        context.drawImage(img, 0, 0);
        return { data: context.getImageData(0, 0, img.width, img.height).data, width: img.width };
      };
      const [plain, under, none, marked] = await Promise.all(pngs.map(decode));
      const origin = document.getElementById("shot")!.getBoundingClientRect();
      const scale = plain!.width / origin.width;
      const markRgb = window.probe.rgba(mark);
      const out: { id: string; samples: number; min: number; below: number }[] = [];
      for (const el of document.querySelectorAll<HTMLElement>("[data-letters]")) {
        const label = window.probe.rgba(getComputedStyle(el).color);
        let samples = 0;
        let below = 0;
        let min = Infinity;
        const seen = new Set<number>();
        for (const node of el.childNodes) {
          if (node.nodeType !== 3 || !node.textContent?.trim()) continue;
          const range = document.createRange();
          range.selectNodeContents(node);
          for (const r of range.getClientRects()) {
            for (let y = Math.floor((r.top - origin.top) * scale); y < (r.bottom - origin.top) * scale; y++) {
              for (let x = Math.floor((r.left - origin.left) * scale); x < (r.right - origin.left) * scale; x++) {
                const k = (y * plain!.width + x) * 4;
                if (seen.has(k) || k < 0 || k >= plain!.data.length) continue;
                seen.add(k);
                const empty = [none!.data[k]!, none!.data[k + 1]!, none!.data[k + 2]!];
                const span = Math.hypot(...[0, 1, 2].map((i) => markRgb[i]! - empty[i]!));
                const moved = Math.hypot(...[0, 1, 2].map((i) => marked!.data[k + i]! - empty[i]!));
                // The cores of the letters: where the test color covers at least 60% of the pixel.
                if (span < 40 || moved / span < 0.6) continue;
                const behind = [under!.data[k]!, under!.data[k + 1]!, under!.data[k + 2]!];
                const ratio = window.probe.ratio(window.probe.over(label, behind), behind);
                samples++;
                min = Math.min(min, ratio);
                if (ratio < 4.5) below++;
              }
            }
          }
        }
        out.push({ id: el.dataset["letters"]!, samples, min: Math.round(min * 100) / 100, below });
      }
      return out;
    },
    { pngs: [plain, under, none, marked], mark: MARK },
  );
}

/** One stage per backdrop and theme; `content` is the markup inside each, with `@` standing for the stage's name. */
function stages(content: (stage: string) => string, themes: readonly string[] = ["light", "dark"]): string {
  return `${still}<div id="shot" style="display: flex; flex-wrap: wrap; gap: 8px; padding: 8px; width: 1500px">${themes
    .flatMap((theme) =>
      Object.entries(BACKDROPS).map(
        ([name, background]) =>
          `<div data-theme="${theme}" data-style="glass" data-material="clear" data-glass-legible style="background: ${background}; padding: 12px; display: flex; flex-wrap: wrap; gap: 8px; align-items: start; inline-size: 340px">${content(`${theme}/${name}`)}</div>`,
      ),
    )
    .join("")}</div>`;
}

const failures = (results: Letters[]): string[] =>
  results
    .filter((r) => r.below > 0)
    .map((r) => `${r.id} min ${String(r.min)} (${String(r.below)} of ${String(r.samples)})`);

test.describe("pure glass: the letters keep 4.5:1", () => {
  test.skip(
    ({ browserName }) => browserName === "firefox",
    "headless Firefox screenshots leave out the backdrop-filter output",
  );

  test("buttons: neutral and outline in every color, and the colored ones", async ({ page }) => {
    const buttons = (stage: string): string =>
      // A ghost button has no glass in any material: it is not on a surface here.
      ["", "btn-outline"]
        .flatMap((v) =>
          ["", ...ROLES].map((r) => {
            const cls = ["btn", v, r && `btn-${r}`].filter(Boolean).join(" ");
            return `<button type="button" class="${cls}" data-letters="${stage} ${cls}">Save</button>`;
          }),
        )
        .join("");
    await open(page, [CSS.all], stages(buttons));
    const results = await letters(page);
    expect(results).toHaveLength(8 * 2 * (ROLES.length + 1));
    for (const r of results) expect(r.samples, r.id).toBeGreaterThan(20);
    expect(failures(results)).toEqual([]);
  });

  test("bars and overlays: every kind of text", async ({ page }) => {
    const items = (stage: string): string =>
      `<nav class="navbar" aria-label="Main"><a class="navbar-brand" href="#x" data-letters="${stage} navbar brand">Abgin</a><ul class="navbar-items"><li><a class="navbar-link" href="#x" aria-current="page" data-letters="${stage} navbar current">Docs</a></li><li><a class="navbar-link" href="#x" data-letters="${stage} navbar link">Blog</a></li></ul></nav>
      <div class="toolbar" role="toolbar" aria-label="Tools"><button type="button" class="btn" data-letters="${stage} toolbar button">Bold</button></div>
      <div class="tabs tabs-soft"><div class="tabs-list" role="tablist" aria-label="x"><button type="button" class="tab" role="tab" aria-selected="true" data-letters="${stage} tab selected">Profile</button><button type="button" class="tab" role="tab" aria-selected="false" data-letters="${stage} tab">Billing</button></div></div>
      <div class="modal-box" style="position: static"><h2 class="modal-title" data-letters="${stage} modal title">Title</h2><p data-letters="${stage} modal text">Text</p><p class="field-hint" data-letters="${stage} modal hint">Hint</p><p class="field-error" data-letters="${stage} modal error">Error</p>${ROLES.map((r) => `<a class="link link-${r}" href="#x" data-letters="${stage} modal link-${r}">${r}</a> `).join("")}</div>
      ${["", "info", "success", "warning", "error"].map((c) => `<div class="toast${c ? ` toast-${c}` : ""}" style="position: static"><div class="toast-body"><strong data-letters="${stage} toast${c ? `-${c}` : ""} title">Title</strong><p data-letters="${stage} toast${c ? `-${c}` : ""} text">Text</p></div></div>`).join("")}`;
    await open(page, [CSS.all], stages(items));
    const results = await letters(page);
    const drawn = results.filter((r) => r.samples > 20);
    // Everything above is on screen; a part that draws no letters would hide a failure.
    expect(
      results.filter((r) => r.samples <= 20).map((r) => r.id),
      "not drawn",
    ).toEqual([]);
    expect(drawn.length).toBeGreaterThan(200);
    expect(failures(results)).toEqual([]);
  });

  test("parts that are glass of their own: keys, code, numbers, pages, steps, tiles, trees, menus, and app icons", async ({
    page,
  }) => {
    const optional = ["kbd", "code", "countdown", "file-input", "stat", "steps", "tile", "tree", "app-icon"];
    const items = (stage: string): string =>
      `<p><kbd class="kbd" data-letters="${stage} kbd">Ctrl</kbd> <code class="code-inline" data-letters="${stage} code">pnpm dev</code></p>
      <figure class="code-block" style="margin: 0"><figcaption class="code-caption" data-letters="${stage} code caption">Shell</figcaption><pre data-letters="${stage} code block">pnpm add abgin</pre></figure>
      <span class="countdown"><span class="countdown-value" data-letters="${stage} countdown">05</span></span>
      <div class="file-input-zone" data-letters="${stage} drop zone">Drop files here</div>
      <div class="stat"><div class="stat-title" data-letters="${stage} stat title">Revenue</div><div class="stat-value" data-letters="${stage} stat value">$10</div></div>
      <nav class="pagination" aria-label="Pages"><ul><li><a href="#x" aria-current="page" data-letters="${stage} page current">1</a></li><li><a href="#x" data-letters="${stage} page">2</a></li></ul></nav>
      <ol class="steps"><li data-letters="${stage} step done">Cart</li><li aria-current="step" data-letters="${stage} step now">Pay</li><li data-letters="${stage} step next">Done</li></ol>
      <a class="tile" href="#x" data-letters="${stage} tile">Music</a>
      <ul class="tree" role="tree" aria-label="Files"><li role="treeitem" aria-selected="false"><span class="tree-item" data-letters="${stage} tree">main.ts</span></li></ul>
      <ul class="menu"><li><a class="menu-item" href="#x" data-letters="${stage} menu">Settings</a></li></ul>
      ${["oklch(56% 0.19 256)", "oklch(85% 0.17 90)"].map((color, i) => `<button type="button" class="app-icon" style="--ab-app-icon-color: ${color}"><span class="app-icon-face" data-letters="${stage} app icon ${String(i)}">M</span><span class="app-icon-label" data-letters="${stage} app name ${String(i)}">Mail</span></button>`).join("")}`;
    await open(
      page,
      [
        CSS.all,
        ...optional.flatMap((name) => [
          `/packages/css/dist/components/${name}.css`,
          `/packages/styles/dist/glass/${name}.css`,
        ]),
      ],
      stages(items),
    );
    const results = await letters(page);
    expect(
      results.filter((r) => r.samples <= 20).map((r) => r.id),
      "not drawn",
    ).toEqual([]);
    expect(failures(results)).toEqual([]);
  });

  test("talk and data: chat bubbles, a data table, a screen, and soft badges", async ({ page }) => {
    test.setTimeout(120_000);
    const optional = ["chat", "data-table", "screen"];
    const items = (stage: string): string =>
      `<div class="chat"><div class="chat-group"><div class="chat-stack"><p class="chat-bubble" data-letters="${stage} bubble">Lunch?</p></div></div>
      <div class="chat-group chat-mine"><div class="chat-stack"><p class="chat-bubble" data-letters="${stage} my bubble">Yes, at one</p></div></div></div>
      <section class="data-table"><header class="data-table-bar"><h2 data-letters="${stage} table title">Orders</h2></header>
      <div><table><thead><tr><th data-letters="${stage} table head">Customer</th></tr></thead><tbody><tr><td data-letters="${stage} table cell">Contoso</td></tr></tbody></table></div></section>
      <section class="screen" style="block-size: auto"><p data-letters="${stage} screen">Inbox</p></section>
      ${["success", "warning", "error"].map((color) => `<span class="badge badge-soft badge-${color}" data-letters="${stage} soft badge ${color}">Paid</span>`).join(" ")}`;
    await open(
      page,
      [
        CSS.all,
        ...optional.flatMap((name) => [
          `/packages/css/dist/components/${name}.css`,
          `/packages/styles/dist/glass/${name}.css`,
        ]),
      ],
      stages(items),
    );
    const results = await letters(page);
    expect(
      results.filter((r) => r.samples <= 20).map((r) => r.id),
      "not drawn",
    ).toEqual([]);
    expect(failures(results)).toEqual([]);
  });

  test("the theme files: a neutral button in every theme", async ({ page }) => {
    test.setTimeout(120_000);
    const files = (
      JSON.parse(readFileSync(new URL("../../packages/css/dist/themes.json", import.meta.url), "utf8")) as {
        themes: { light: string; dark: string; css: string }[];
      }
    ).themes;
    const names = files.flatMap((f) => [f.light, f.dark]);
    await open(
      page,
      [CSS.all, ...new Set(files.map((f) => `/packages/css/dist/${f.css}`))],
      stages(
        (stage) =>
          `<button type="button" class="btn" data-letters="${stage} btn">Save</button><button type="button" class="btn btn-outline btn-primary" data-letters="${stage} btn-outline btn-primary">Save</button>`,
        names,
      ),
    );
    const results = await letters(page);
    expect(results).toHaveLength(names.length * 4 * 2);
    for (const r of results) expect(r.samples, r.id).toBeGreaterThan(20);
    expect(failures(results)).toEqual([]);
  });
});

test("pure glass is clear by default: the shade comes only with data-glass-legible", async ({ page }) => {
  const part = (attrs: string, id: string): string =>
    `<div data-style="glass" data-material="clear" ${attrs}><button type="button" class="btn" id="${id}">Save <span class="icon" id="${id}-icon"></span></button><p class="text-halo" id="${id}-page">On the photo</p><button type="button" class="btn btn-primary" id="${id}-primary">Go</button><div data-glass-legible="off"><button type="button" class="btn" id="${id}-off">Save</button></div></div>`;
  await open(page, [CSS.all], `${still}${part("", "plain")}${part("data-glass-legible", "legible")}`);
  const look = (id: string) =>
    page.evaluate((id) => {
      const el = document.getElementById(id)!;
      return {
        text: getComputedStyle(el).textShadow,
        icon: getComputedStyle(document.getElementById(`${id}-icon`) ?? el).filter,
      };
    }, id);
  const plain = await look("plain");
  expect(plain.text).toBe("none");
  expect(plain.icon).toBe("none");
  const legible = await look("legible");
  expect(legible.text).not.toBe("none");
  expect(legible.icon).toContain("drop-shadow");
  expect((await look("legible-off")).text).toBe("none");
  // Words that lie on the page itself, with the halo Glass gives them elsewhere.
  expect((await look("plain-page")).text).toBe("none");
  expect((await look("legible-page")).text).not.toBe("none");
  // A colored button is glass tinted with its color; legible, it keeps the floor of its color.
  const alpha = (id: string) =>
    page.evaluate((id) => {
      const probe = document.createElement("canvas").getContext("2d")!;
      probe.fillStyle = getComputedStyle(document.getElementById(id)!).backgroundColor;
      probe.fillRect(0, 0, 1, 1);
      return probe.getImageData(0, 0, 1, 1).data[3]! / 255;
    }, id);
  expect(await alpha("plain-primary")).toBeLessThan(0.7);
  expect(await alpha("legible-primary")).toBeGreaterThan(0.85);
});

test("legible pure glass leaves the glass letters of display text clear", async ({ page }) => {
  await open(
    page,
    [CSS.all, "/packages/css/dist/components/display-text.css", "/packages/styles/dist/glass/display-text.css"],
    `${still}<div data-style="glass" data-material="clear" data-glass-legible><h1 class="display-text" id="letters">Hormoz</h1></div>`,
  );
  const style = await page.evaluate(() => {
    const s = getComputedStyle(document.getElementById("letters")!);
    // Firefox can't cut a backdrop to the shape of letters: there the letters brighten what is behind them, with no
    // backdrop filter (display-text.e2e.ts).
    const cuts =
      window.CSS.supports("-webkit-mask-clip", "text") &&
      (window.CSS.supports("backdrop-filter", "blur(1px)") ||
        window.CSS.supports("-webkit-backdrop-filter", "blur(1px)"));
    const filter = s.backdropFilter || s.getPropertyValue("-webkit-backdrop-filter");
    return { shadow: s.textShadow, filter: cuts ? filter : "brightens instead" };
  });
  expect(style.filter).not.toBe("none");
  expect(style.shadow).toBe("none");
});
