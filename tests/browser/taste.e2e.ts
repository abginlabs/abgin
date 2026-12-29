// A taste on a page (packages/taste/README.md, @abgin/taste): Nowruz on ordinary components. The rules that keep it
// polite: its pictures cover no word, dress no error, move nothing, say nothing to a screen reader and catch no click;
// one figure and one dressed button in a view; the effect stops by itself; people who ask for less motion, print or
// high contrast get what they asked for. And each part of it can be turned off alone.

import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { CSS, open, pageErrors, settled } from "./helpers.ts";
import { STYLES, THEMES, wordContrast } from "./readable.ts";

const TASTE = "/packages/taste/dist/nowruz.css";
const SHEETS = [
  CSS.all,
  ...["neumorphism", "clay", "jelly", "skeuo"].map((style) => `/packages/styles/dist/${style}.css`),
  ...[
    "empty-state",
    "hero",
    "stat",
    "countdown",
    "tile",
    "timeline",
    "rating",
    "page-control",
    "footer",
    "refresh",
    "tabbar",
  ].map((name) => `/packages/css/dist/components/${name}.css`),
  "/packages/css/dist/themes/caspian.css",
];

const card = (id: string, title: string, inside = "", classes = ""): string =>
  `<article class="card ${classes}" id="${id}"><div class="card-body"><h2 class="card-title">${title}</h2>${inside}</div></article>`;
const PAGE = `
  <style>
    body { margin: 0; }
    header, .grid { margin: 1rem 2rem; }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(16rem, 1fr)); gap: 3.5rem 1.5rem; padding-block-start: 2.5rem; }
    .hero { padding: 3rem 2rem 7rem; }
    main { padding-block-end: 3rem; }
  </style>
  <header><nav class="navbar" aria-label="Main"><a class="navbar-brand" href="#stay">Plum House</a></nav></header>
  <main>
    <section class="hero"><div class="hero-content"><h1 class="hero-title">Your room is ready</h1>
      <p class="hero-lead">Seven rooms and one long table.</p>
      <div class="hero-actions"><a class="btn btn-soft" href="#stay">See your week</a></div></div></section>
    <div class="grid">
      ${card(
        "stay",
        "The garden room",
        `<p>Three nights, breakfast at the long table.</p>
         <label for="warm">Room temperature</label><input class="range" type="range" id="warm" value="50">
         <label class="field-inline"><input class="toggle" type="checkbox" role="switch" checked><span class="field-label">Light the stove</span></label>
         <button type="button" class="btn btn-primary btn-block">Confirm</button>`,
      )}
      ${card("week", "This week", `<p>Friday to Monday.</p><button type="button" class="btn btn-primary">Change</button>`)}
      ${card("bill", "Your bill", `<p>The last payment did not go through.</p>`, "card-error")}
      ${card("nested", "Rooms", card("inner", "The attic"))}
      <div data-taste="off">${card("report", "Report", `<p>Two rooms are free.</p>`)}</div>
    </div>
    <div class="grid">
      <dl class="stat" id="numbers"><div><dt>Guests at breakfast</dt><dd>14</dd></div><div><dt>Rooms free</dt><dd>1</dd></div></dl>
      <dl class="stat stat-plain" id="bare"><div><dt>Eggs</dt><dd>23</dd></div></dl>
      <div class="countdown" id="spring" role="timer" aria-label="Spring begins in">
        <span class="countdown-unit" data-unit="days"><span class="countdown-value">84</span><span class="countdown-label">days</span></span>
        <span class="countdown-unit" data-unit="hours"><span class="countdown-value">09</span><span class="countdown-label">hours</span></span>
      </div>
      <div class="tile-group">
        <button type="button" class="tile" id="garden"><span class="tile-label">Garden</span></button>
        <button type="button" class="tile tile-error" id="leave"><span class="tile-label">Cancel</span></button>
      </div>
    </div>
    <div class="grid">
      ${card(
        "days",
        "The days",
        `<ol class="timeline"><li id="was"><p class="timeline-title">Room booked</p></li><li id="lost" class="timeline-error"><p class="timeline-title">Payment failed</p></li>
         <li id="now" aria-current="time"><p class="timeline-title">You arrive</p></li><li id="later"><p class="timeline-title">Late breakfast</p></li></ol>`,
      )}
      ${card(
        "marks",
        "Marks",
        `<fieldset class="rating"><legend>How was it?</legend>${[1, 2, 3].map((n) => `<input type="radio" name="stay" aria-label="${String(n)} stars" ${n === 2 ? "checked" : ""}>`).join("")}</fieldset>
         <meter class="rating" min="0" max="5" value="4.5" aria-label="4.5 of 5"></meter>
         <nav class="page-control" aria-label="Rooms"><a class="page-control-dot" href="#a" aria-label="Room 1" aria-current="true"></a><a class="page-control-dot" href="#b" aria-label="Room 2"></a></nav>
         ${["", "dots", "bars", "pulse", "orbit", "morph"].map((kind) => `<span class="spinner ${kind && `spinner-${kind}`}" aria-hidden="true"></span>`).join("")}
         <button type="button" class="btn btn-error" aria-busy="true"><span class="spinner" id="wrong" aria-hidden="true"></span>Cancel the stay</button>`,
      )}
    </div>
    <nav class="tabbar" aria-label="App"><a class="tabbar-item" href="#a" aria-current="page"><span class="tabbar-label">Today</span></a><a class="tabbar-item" href="#b"><span class="tabbar-label">Kitchen</span></a></nav>
  </main>
  <footer class="footer"><div class="footer-brand"><a href="#stay">Plum House</a><p>Seven rooms.</p></div></footer>
  <div class="grid" id="empty">
    ${card("letters", "Letters", `<div class="empty-state"><h3 class="empty-state-title">No letters yet</h3><p>They arrive here.</p></div>`)}
  </div>`;

interface Options {
  readonly style?: string;
  readonly theme?: string;
  readonly effect?: boolean;
  readonly taste?: "halloween" | "midsummer" | "nowruz" | "orange" | "valentine" | "winter" | "yalda";
}
/** Opens the page and puts the taste on, as an app does: with one import. */
async function wear(
  page: Page,
  { style = "standard", theme = "light", effect = false, taste = "nowruz" }: Options = {},
): Promise<void> {
  await open(page, SHEETS, PAGE);
  await page.evaluate(
    async ([look, scheme, falls, name]) => {
      const root = document.documentElement;
      root.dataset["style"] = look;
      root.dataset["theme"] = scheme;
      if (!falls) root.dataset["tasteEffect"] = "off";
      await import(`@abgin/taste/${name}`);
    },
    [style, theme, effect, taste] as const,
  );
  await expect(page.locator("#stay")).toHaveAttribute("data-taste-edge");
}
const root = (page: Page, name: string, value: string | null): Promise<void> =>
  page.evaluate(
    ([attribute, to]) => {
      if (to === null) document.documentElement.removeAttribute(attribute);
      else document.documentElement.setAttribute(attribute, to);
    },
    [name, value] as const,
  );
const primary = (page: Page): Promise<string> =>
  page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--ab-color-primary"));
/** What a free layer of a part shows: `none` when the taste doesn't use it. */
const layer = (page: Page, selector: string, which: "::before" | "::after"): Promise<string> =>
  page.locator(selector).evaluate((el, pseudo) => getComputedStyle(el, pseudo).content, which);

test("one import dresses the page: grass on the cards, one figure, one button, one garden", async ({ page }) => {
  const errors = pageErrors(page);
  await wear(page);
  const dressed = await page.locator(".card[data-taste-edge]").evaluateAll((cards) => cards.map((one) => one.id));
  expect(dressed, "no error, no card in a card, and nothing in a part that turned it off").toEqual([
    "stay",
    "week",
    "nested",
    "days",
    "marks",
    "letters",
  ]);
  await expect(page.locator("[data-taste-sitter]")).toHaveCount(1);
  await expect(page.locator("#stay")).toHaveAttribute("data-taste-sitter");
  await expect(page.locator("[data-taste-lead]")).toHaveCount(1);
  await expect(page.locator("#stay .btn-primary")).toHaveAttribute("data-taste-lead", "beside");
  await expect(page.locator(".hero")).toHaveAttribute("data-taste-scene");
  expect(await layer(page, ".navbar", "::after")).not.toBe("none");
  expect(errors).toEqual([]);
});

/** Whether the picture of a place shows on a layer of a part, or on the part itself. */
const wears = (page: Page, selector: string, place: string, which?: string): Promise<boolean> =>
  page
    .locator(selector)
    .first()
    .evaluate(
      (el, [name, pseudo]) => {
        const picture = getComputedStyle(document.documentElement).getPropertyValue(`--ab-taste-${name}`);
        const look = getComputedStyle(el, pseudo);
        const inside = (value: string): string => /svg%20.{80}/.exec(value)?.[0] ?? "none";
        return look.content !== "none" && inside(look.backgroundImage) === inside(picture);
      },
      [place, which] as const,
    );

test("every other component has its own, and nothing that warns or is still to come has one", async ({ page }) => {
  await wear(page);
  for (const part of ["#numbers", ".countdown-value", "#garden", ".tabbar", ".footer"])
    await expect(page.locator(part).first(), part).toHaveAttribute("data-taste-edge");
  for (const part of ["#bare", "#leave"]) await expect(page.locator(part), part).not.toHaveAttribute("data-taste-edge");

  for (const [part, which] of [
    ["#was", "::before"],
    ["#now", "::before"],
    ['.page-control-dot[aria-current="true"]', "::before"],
    [".rating > input", "::before"],
  ] as const)
    expect(await wears(page, part, "mark", which), part).toBe(true);
  for (const part of ["#lost", "#later", ".page-control-dot:not([aria-current])"])
    expect(await wears(page, part, "mark", "::before"), part).toBe(false);

  for (const kind of ["dots", "bars", "pulse", "orbit", "morph"])
    expect(await wears(page, `.spinner-${kind}`, "turn"), kind).toBe(true);
  expect(await wears(page, "#wrong", "turn"), "a spinner on a delete button").toBe(false);
});

for (const style of STYLES) {
  test(`nothing moves when it goes on, in ${style} and every shape`, async ({ page }) => {
    // Ten full measurements of the page, which take a busy machine a while.
    test.slow();
    await wear(page, { style });
    const places = (): Promise<string[]> =>
      page.locator("main *, header *, footer *").evaluateAll((parts) =>
        parts
          // The empty state is the exception: its picture is taller than its icon. A slider has room for a larger
          // handle inside its own line. A spinner turns.
          .filter((el) => !el.closest("#empty, .range, .spinner"))
          .map((el) => {
            const box = el.getBoundingClientRect();
            return `${el.id || el.getAttribute("class") || el.tagName} ${[box.x, box.y, box.width, box.height].map((v) => v.toFixed(1)).join(" ")}`;
          }),
      );
    for (const shape of [null, "square", "soft", "regular", "round"]) {
      await root(page, "data-shape", shape);
      await root(page, "data-taste", null);
      await expect(page.locator("#stay")).toHaveAttribute("data-taste-edge");
      const on = await places();
      await root(page, "data-taste", "off");
      await expect(page.locator("[data-taste-edge]")).toHaveCount(0);
      expect(on, shape ?? "its own shape").toEqual(await places());
    }
  });

  for (const theme of THEMES)
    test(`every word stays readable in ${style}, ${theme}`, async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 2600 });
      await wear(page, { style, theme });
      await settled(page);
      const words =
        ".navbar-brand, .hero-title, .hero-lead, .card-title, .card p, label[for], .empty-state-title, .stat dt, .stat dd, .countdown-value, .countdown-label, .tile-label, .tabbar-label, .footer a, .footer p";
      for (const [word, contrast] of Object.entries(await wordContrast(page, words)))
        expect(contrast, word).toBeGreaterThanOrEqual(4.5);
    });

  for (const theme of THEMES)
    test(`the garden leaves the words of a hero alone in ${style}, ${theme}, on a phone and from right to left`, async ({
      page,
    }) => {
      await wear(page, { style, theme });
      for (const width of [360, 760]) {
        await page.setViewportSize({ width, height: 900 });
        await root(page, "dir", width === 360 ? null : "rtl");
        // Some browsers keep a scroll bar beside the page, so the garden is as wide as what is left.
        const room = await page.evaluate(() => document.documentElement.clientWidth);
        await expect(page.locator(".hero")).toHaveAttribute("data-taste-scene", new RegExp(`^${String(room)}-`), {
          timeout: 15_000,
        });
        await settled(page);
        for (const [word, contrast] of Object.entries(await wordContrast(page, ".hero-title, .hero-lead")))
          expect(contrast, `${word} at ${String(width)}`).toBeGreaterThanOrEqual(4.5);
      }
    });
}

for (const taste of ["winter", "orange", "valentine", "midsummer", "halloween", "yalda"] as const)
  test(`${taste} leaves every word readable too, in all six styles, light and dark`, async ({ page }) => {
    test.slow();
    await page.setViewportSize({ width: 1280, height: 2600 });
    await wear(page, { taste });
    await expect(page.locator("html")).toHaveAttribute("data-theme-over", taste);
    for (const style of STYLES)
      for (const theme of THEMES) {
        await root(page, "data-style", style);
        await root(page, "data-theme", theme);
        await settled(page);
        const words = ".navbar-brand, .hero-title, .hero-lead, .card-title, .stat dt, .countdown-value, .tile-label";
        for (const [word, contrast] of Object.entries(await wordContrast(page, words)))
          expect(contrast, `${word} in ${style}, ${theme}`).toBeGreaterThanOrEqual(4.5);
      }
  });

test("a screen reader hears the same page, and every click reaches what is under the pictures", async ({ page }) => {
  await wear(page);
  const heard = await page.locator("body").ariaSnapshot();
  const axe = await new AxeBuilder({ page }).include("main").disableRules(["heading-order"]).analyze();
  expect(axe.violations).toEqual([]);
  for (const selector of ["#stay .btn-primary", ".navbar-brand", "#warm", "#stay .toggle"])
    await page.locator(selector).click({ trial: true });
  const under = await page.locator("#stay").evaluate((el) => {
    const box = el.getBoundingClientRect();
    scrollTo(0, box.y + scrollY - 200);
    const now = el.getBoundingClientRect();
    return document.elementsFromPoint(now.right - 60, now.top - 20).includes(el);
  });
  expect(under, "the fish on the card isn't part of what a pointer finds").toBe(false);
  await root(page, "data-taste", "off");
  await expect(page.locator("[data-taste-edge]")).toHaveCount(0);
  expect(await page.locator("body").ariaSnapshot()).toBe(heard);
});

test("grass needs room: none right under words, and as tall as there is room for", async ({ page }) => {
  const under = (gap: string, id: string): string =>
    `<p style="margin:0">Words</p><article class="card" id="${id}" style="margin:${gap} 0 0"><div class="card-body"><p>More</p></div></article>`;
  await open(
    page,
    SHEETS,
    `<main>${under("0", "none")}${under("12px", "some")}${under("40px", "all")}</main>
    <footer class="footer"><p>Words</p></footer>`,
  );
  await page.evaluate(async () => {
    await import("@abgin/taste/nowruz");
  });
  /** How tall it is, in tenths: a part of the drawing's name. */
  const tall = (id: string): Promise<string | undefined> =>
    page.locator(id).evaluate((el) => el.getAttribute("data-taste-edge")?.split("-")[4]);
  await expect.poll(() => tall("#all")).toBe("10");
  expect(await tall("#some")).toBe("4");
  expect(await tall("#none")).toBeUndefined();
  expect(await tall(".footer"), "a card ends right above it").toBeUndefined();
  // Empty room at the foot of the part above is room.
  await page.evaluate(() => {
    document.querySelector("main")!.style.paddingBlockEnd = "3rem";
    document.querySelector("main")!.append(document.createElement("article"));
    document.querySelector("main > article:last-child")!.className = "card";
  });
  await expect.poll(() => tall(".footer")).toBe("10");
});

test("a visitor turns it off, and it stays off on their device", async ({ page }) => {
  const parts = page.locator("[data-taste-edge], [data-taste-garland], [data-theme-over]");
  const visit = async (first = ""): Promise<void> => {
    await open(
      page,
      SHEETS,
      `${card("stay", "The garden room")}<label class="field-inline"><input class="toggle" type="checkbox" role="switch" data-taste-switch><span class="field-label">Spring</span></label><button type="button" class="btn" data-taste-switch>Spring</button>`,
    );
    await page.evaluate(async (early) => {
      if (early) (await import("@abgin/taste")).restoreTaste();
      const set = window as unknown as { heard: boolean[]; early: string | null };
      set.early = document.documentElement.getAttribute("data-taste");
      set.heard = [];
      addEventListener("abgin:taste", (event) => {
        set.heard.push((event as CustomEvent<{ on: boolean }>).detail.on);
      });
      await import("@abgin/taste/nowruz");
    }, first);
  };
  const heard = (): Promise<unknown> => page.evaluate(() => (window as unknown as { heard: boolean[] }).heard);
  const toggle = page.getByRole("switch");
  const button = page.getByRole("button");

  await visit();
  await expect(toggle).toBeChecked();
  await expect(button).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#stay")).toHaveAttribute("data-taste-edge");
  await toggle.click();
  await expect(parts).toHaveCount(0);
  await expect(button).toHaveAttribute("aria-pressed", "false");

  await visit("early");
  expect(await page.evaluate(() => (window as unknown as { early: string }).early), "before the taste").toBe("off");
  await expect(toggle).not.toBeChecked();
  await expect(parts).toHaveCount(0);
  await button.click();
  await expect(toggle).toBeChecked();
  await expect(page.locator("#stay")).toHaveAttribute("data-taste-edge");
  expect(await heard()).toEqual([true]);

  await visit();
  await expect(page.locator("#stay")).toHaveAttribute("data-taste-edge");
  // A switch that comes later knows how things are.
  await page.evaluate(() => {
    document.documentElement.dataset["taste"] = "off";
    document.body.insertAdjacentHTML("beforeend", '<button type="button" id="late" data-taste-switch>Spring</button>');
  });
  await expect(page.locator("#late")).toHaveAttribute("aria-pressed", "false");
});

test("each part can be turned off alone, before or after the import", async ({ page }) => {
  await wear(page);
  const nowruz = await primary(page);
  await expect(page.locator("html")).toHaveAttribute("data-theme-over", "nowruz");
  await page.evaluate(async () => {
    (await import("@abgin/core/config")).configure({ tasteTemplate: "off" });
  });
  await expect(page.locator("html")).not.toHaveAttribute("data-theme-over");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  const own = await primary(page);
  expect(own).not.toBe(nowruz);
  await expect(page.locator("#stay")).toHaveAttribute("data-taste-edge");

  await page.evaluate(async () => {
    (await import("@abgin/core/config")).configure({ tasteTemplate: null, taste: "off" });
  });
  await expect(
    page.locator("[data-taste-edge], [data-taste-sitter], [data-taste-lead], [data-taste-scene]"),
  ).toHaveCount(0);
  expect(await primary(page)).toBe(own);
  expect(await layer(page, ".navbar", "::after")).toBe("none");

  await open(page, SHEETS, PAGE);
  await page.evaluate(async () => {
    document.documentElement.dataset["taste"] = "off";
    await import("@abgin/taste/nowruz");
    await new Promise((done) => setTimeout(done, 100));
  });
  await expect(page.locator("[data-taste-edge], [data-theme-over], canvas")).toHaveCount(0);
});

for (const style of STYLES)
  test(`the template lies over any theme in ${style}, and gives it back`, async ({ page }) => {
    await wear(page, { style });
    const light = await primary(page);
    await root(page, "data-theme", "caspian");
    expect(await primary(page)).toBe(light);
    await root(page, "data-theme", "caspian-dark");
    const dark = await primary(page);
    expect(dark).not.toBe(light);
    await root(page, "data-theme", "dark");
    expect(await primary(page)).toBe(dark);
    await root(page, "data-theme", "auto");
    await page.emulateMedia({ colorScheme: "dark" });
    expect(await primary(page)).toBe(dark);
    await page.emulateMedia({ colorScheme: "light" });
    expect(await primary(page)).toBe(light);
    // A part with a theme of its own keeps it, and a dark part gets the dark side of the template.
    const part = (theme: string): Promise<string> =>
      page.locator("#week").evaluate((el, name) => {
        el.dataset["theme"] = name;
        return getComputedStyle(el).getPropertyValue("--ab-color-primary");
      }, theme);
    expect(await part("dark")).toBe(dark);
    const caspian = await part("caspian");
    expect([light, dark]).not.toContain(caspian);
    // So does a part that turns the template off.
    await page.locator("#week").evaluate((el) => (el.dataset["tasteTemplate"] = "off"));
    expect([light, dark]).not.toContain(await part("light"));
    await root(page, "data-theme", "caspian");
    await root(page, "data-taste-template", "off");
    await expect.poll(() => primary(page)).toBe(caspian);
  });

test("the blossom falls once, for five seconds, and only on the first page of a visit", async ({ page }) => {
  await page.clock.install();
  await wear(page, { effect: true });
  await page.clock.runFor(200);
  const canvas = page.locator("canvas");
  await expect(canvas).toHaveCount(1);
  await expect(canvas).toHaveAttribute("aria-hidden", "true");
  await page.clock.runFor(4000);
  await expect(canvas).toHaveCount(1);
  await page.clock.runFor(1200);
  await expect(canvas).toHaveCount(0);
  await expect(page.locator("[data-taste-air]")).toHaveCount(0);

  const play = (): Promise<void> =>
    page.evaluate(async () => {
      (await import("@abgin/taste/nowruz")).default.play();
    });
  await play();
  await expect(canvas).toHaveCount(1);
  await root(page, "data-taste-effect", "off");
  await expect(canvas).toHaveCount(0);
  await play();
  await expect(canvas).toHaveCount(0);

  // From one page of the site to the next.
  await page.evaluate(() => {
    const next = Object.assign(document.createElement("a"), { href: `${location.pathname}?next`, textContent: "Next" });
    document.body.replaceChildren(next);
  });
  await page.getByText("Next").click();
  await page.locator("html[data-ready]").waitFor({ state: "attached" });
  await page.evaluate(async () => {
    document.body.innerHTML = '<article class="card" style="inline-size: 20rem; block-size: 10rem"></article>';
    await import("@abgin/taste/nowruz");
  });
  await page.clock.runFor(300);
  await expect(page.locator(".card")).toHaveAttribute("data-taste-edge");
  await expect(canvas).toHaveCount(0);
});

test("a handful flies up when something succeeds, and never when it fails", async ({ page }) => {
  await open(
    page,
    SHEETS,
    `<div class="countdown" id="spring" role="timer" aria-label="Spring" style="margin: 300px"><span class="countdown-value">00</span></div>`,
  );
  await page.evaluate(async () => {
    // Nothing falls by itself on the second page of a visit.
    Object.defineProperty(document, "referrer", { value: `${location.origin}/before` });
    await import("@abgin/taste/nowruz");
  });
  const thrown = page.locator("canvas[popover]");
  const say = (color: string): Promise<void> =>
    page.evaluate((name) => {
      document.body.insertAdjacentHTML(
        "beforeend",
        `<div class="toast toast-${name}" style="position:fixed;inset:auto 20px 20px auto;inline-size:300px">Words</div>`,
      );
    }, color);
  const end = (ago: number): Promise<void> =>
    page.locator("#spring").evaluate((el, seconds) => {
      const to = new Date(Date.now() - seconds * 1000);
      el.dispatchEvent(new CustomEvent("abgin:countdown-end", { bubbles: true, detail: { to } }));
    }, ago);
  await say("error");
  await say("info");
  await end(86_400);
  await page.waitForTimeout(100);
  await expect(thrown).toHaveCount(0);

  await say("success");
  await expect(thrown).toHaveCount(1);
  await expect(thrown).toHaveAttribute("aria-hidden", "true");
  const [bits, toast] = await Promise.all([thrown.boundingBox(), page.locator(".toast-success").boundingBox()]);
  expect(bits!.y + bits!.height, "over the message, not on its words").toBeLessThanOrEqual(toast!.y + 9);
  await expect(thrown).toHaveCount(0);
  await end(0);
  await expect(thrown).toHaveCount(1);
  await root(page, "data-taste", "off");
  await expect(thrown).toHaveCount(0);
  await say("success");
  await page.waitForTimeout(100);
  await expect(thrown).toHaveCount(0);
});

for (const name of ["snow", "rain", "stars", "petals"] as const)
  test(`${name} alone falls for five seconds and changes nothing else`, async ({ page }) => {
    await page.clock.install();
    await open(page, SHEETS, `${card("stay", "The garden room")}<div style="block-size: 200vh"></div>`);
    const look = (): Promise<string> =>
      page.locator("#stay").evaluate((el) => {
        const [now, before] = [getComputedStyle(el), getComputedStyle(el, "::before")];
        return [now.backgroundColor, now.borderRadius, before.content, el.getAttributeNames().join(" ")].join("; ");
      });
    const own = await look();
    await page.evaluate(async (effect) => {
      await import(`@abgin/taste/${effect}`);
    }, name);
    await page.clock.runFor(1500);
    const canvas = page.locator("canvas");
    await expect(canvas).toHaveCount(1);
    expect(await look()).toBe(own);
    const painted = await canvas.evaluate((el) => {
      const { width, height } = el as HTMLCanvasElement;
      const { data } = (el as HTMLCanvasElement).getContext("2d")!.getImageData(0, 0, width, height);
      return data.filter((value, i) => i % 4 === 3 && value > 20).length;
    });
    expect(painted).toBeGreaterThan(100);
    await page.clock.runFor(4000);
    await expect(canvas).toHaveCount(0);
  });

test("an effect of its own falls in place of the one the set brings, until it goes", async ({ page }) => {
  const falling = await (async () => {
    await open(page, SHEETS, card("stay", "The garden room"));
    return page.evaluate(async () => {
      const nowruz = (await import("@abgin/taste/nowruz")).default;
      const { wear } = await import("@abgin/taste");
      const seen: string[] = [];
      const effect = (name: string): Parameters<typeof wear>[0] => ({
        name,
        label: name,
        kind: "effect",
        effect: { many: 1, born: () => (seen.push(name), 0), draw: () => true },
      });
      const one = wear(effect("one"));
      nowruz.play();
      wear(effect("two"));
      nowruz.play();
      const kept = document.querySelectorAll("canvas").length;
      one.remove();
      const over = document.documentElement.getAttribute("data-theme-over");
      return { seen: [...new Set(seen)], kept, over };
    });
  })();
  expect(falling).toEqual({ seen: ["one", "two"], kept: 1, over: "nowruz" });
});

test("in an app with a shell it falls on the screen people look at, not over the navigation", async ({ page }) => {
  await open(
    page,
    [CSS.standard, ...["shell", "sidebar", "screen"].map((name) => `/packages/css/dist/components/${name}.css`)],
    `<style>body { margin: 0 } .screen { min-block-size: 95vh }</style>
     <div class="shell"><aside class="shell-sidebar sidebar" id="side" popover style="inline-size: 14rem"><a class="sidebar-link" href="#one">Home</a></aside>
     <div class="shell-main"><section class="screen" id="one"><h1>One</h1></section><section class="screen" id="two"><p>Two</p></section></div></div>`,
  );
  await page.evaluate(async () => {
    await import("@abgin/taste/nowruz");
  });
  await expect(page.locator("canvas")).toHaveCount(1);
  expect(await page.locator("canvas").evaluate((el) => el.parentElement?.id)).toBe("one");
});

test("an app bar hangs its garland only where no words follow", async ({ page }) => {
  await open(
    page,
    [...SHEETS, ...["appbar", "screen"].map((name) => `/packages/css/dist/components/${name}.css`)],
    `<div style="block-size: 400px; overflow: auto" id="phone"><section class="screen"><header class="appbar" id="bar"><h1 class="appbar-title">Today</h1></header>
     <h2 class="appbar-large-title">Today</h2><div style="block-size: 900px">Words</div></section></div>`,
  );
  await page.evaluate(async () => {
    await import("@abgin/taste/nowruz");
  });
  const bar = page.locator("#bar");
  await expect(bar).toHaveAttribute("data-taste-garland", "0");
  const shown = (): Promise<string> => bar.evaluate((el) => getComputedStyle(el, "::after").opacity);
  await expect.poll(shown).toBe("0");
  await bar.evaluate((el) => {
    el.classList.add("appbar-scrolled");
  });
  await expect.poll(shown).toBe("1");
});

test("a page built with a class prefix is dressed like any other", async ({ page }) => {
  const html = PAGE.replaceAll(/class="([^"]*)"/g, (_, names: string) => {
    return `class="${names.replaceAll(/[\w-]+/g, (name) => (name === "grid" ? name : `ab-${name}`))}"`;
  });
  await open(page, [CSS.prefixed], html);
  await page.evaluate(async () => {
    document.documentElement.setAttribute("data-ab-theme", "light");
    await import("@abgin/taste/nowruz");
  });
  await expect(page.locator("#stay")).toHaveAttribute("data-taste-edge");
  await expect(page.locator("#stay")).toHaveAttribute("data-taste-sitter");
  await expect(page.locator("#bill")).not.toHaveAttribute("data-taste-edge");
  expect(await layer(page, ".ab-navbar", "::after")).not.toBe("none");
  const nowruz = await primary(page);
  await page.evaluate(async () => {
    (await import("@abgin/core/config")).configure({ taste: "off" }, { prefix: "ab-" });
  });
  await expect(page.locator("[data-taste-edge], [data-theme-over]")).toHaveCount(0);
  expect(await layer(page, ".ab-navbar", "::after")).toBe("none");
  expect(await primary(page)).not.toBe(nowruz);
});

test("a page with one style baked in has the grass of that style", async ({ page }) => {
  for (const style of ["neumorphism", "clay", "jelly", "skeuo"]) {
    await open(page, [CSS.standard, `/packages/styles/dist/${style}/fixed/base.css`], card("stay", "The garden room"));
    await page.evaluate(async () => {
      await import("@abgin/taste/nowruz");
    });
    await expect(page.locator("#stay")).toHaveAttribute("data-taste-edge", new RegExp(`-${style}-\\d$`));
  }
});

test("less motion keeps the pictures and stops the movement", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await wear(page, { effect: true });
  await expect(page.locator("canvas")).toHaveCount(0);
  // A spinner breathes, so it still says that something goes on, and it stands still.
  const [first, later] = await page.locator("#marks .spinner-dots").evaluate(async (el) => {
    const look = (): string[] => [getComputedStyle(el).rotate, getComputedStyle(el).opacity];
    const now = look();
    // It rests for a moment between two breaths, and longer on a busy computer.
    for (let i = 0; i < 30 && look()[1] === now[1]; i++) await new Promise((done) => setTimeout(done, 100));
    return [now, look()] as const;
  });
  expect(later[0]).toBe(first[0]);
  expect(later[1]).not.toBe(first[1]);
  const moving = await page.evaluate(() =>
    document
      .getAnimations()
      .filter((one) => /^ab-taste-(?!turn)/.test((one as CSSAnimation).animationName))
      .map((one) => Number(one.effect?.getComputedTiming().endTime)),
  );
  for (const time of moving) expect(time).toBeLessThan(20);
});

test("print shows no picture", async ({ page }) => {
  await wear(page);
  await page.emulateMedia({ media: "print" });
  for (const [part, which] of [
    [".navbar", "::after"],
    [".tabbar", "::after"],
    [".footer", "::before"],
    ["#stay", "::before"],
    ["#stay", "::after"],
    [".hero", "::before"],
  ] as const)
    expect(await layer(page, part, which), `${part}${which}`).toBe("none");
});

test("high contrast shows no picture", async ({ page, browserName }) => {
  test.skip(browserName === "webkit", "WebKit has no forced colors.");
  await page.emulateMedia({ forcedColors: "active" });
  await wear(page);
  expect(await layer(page, ".navbar", "::after")).toBe("none");
  expect(await layer(page, "#stay", "::after")).toBe("none");
});

test("follows the page: a card that comes, one that grows, and a taste that goes", async ({ page }) => {
  await wear(page);
  await page
    .locator(".grid")
    .first()
    .evaluate((grid) => {
      grid.insertAdjacentHTML(
        "beforeend",
        '<article class="card" id="late"><div class="card-body"><p>New</p></div></article>',
      );
    });
  const late = page.locator("#late");
  await expect(late).toHaveAttribute("data-taste-edge");
  await late.evaluate((el) => {
    el.style.inlineSize = "200px";
  });
  await expect(late).toHaveAttribute("data-taste-edge", /^200-/);
  await page.evaluate(async () => {
    (await import("@abgin/taste/nowruz")).default.remove();
  });
  await expect(page.locator("[data-taste-edge], [data-taste-scene], [data-theme-over]")).toHaveCount(0);
  expect(await page.evaluate(() => document.adoptedStyleSheets.length)).toBe(0);
});

test("a page with the stylesheet in its own CSS wears it before the script, and only once", async ({ page }) => {
  await open(page, [...SHEETS, TASTE], PAGE);
  await root(page, "data-theme-over", "nowruz");
  const before = await primary(page);
  expect(await layer(page, ".navbar", "::after")).not.toBe("none");
  await page.evaluate(async () => {
    await import("@abgin/taste/nowruz");
  });
  await expect(page.locator("#stay")).toHaveAttribute("data-taste-edge");
  expect(await primary(page)).toBe(before);
  // The script adds its drawings, not the stylesheet again.
  const again = (): boolean =>
    document.adoptedStyleSheets.some((sheet) =>
      [...sheet.cssRules].some((rule) => rule.cssText.includes("--ab-taste:")),
    );
  expect(await page.evaluate(again)).toBe(false);
});
