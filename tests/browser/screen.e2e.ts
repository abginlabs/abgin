// Screens (docs/components/screen.md): the screens of an app in one page. The stylesheet shows the one the address names;
// @abgin/ui/screen moves between them as on iPhone: a new screen slides in over the one before it, back slides it away,
// a swipe from the start edge follows the finger, a .screen-zoom card grows into its screen, a tab bar switches with a
// fade, and reduced motion fades every change. The history keeps the way back and the scroll position of each screen.

import { expect, test, type Page } from "@playwright/test";
import { CSS, open, pageErrors } from "./helpers.ts";

const DIST = "/packages/css/dist";
const SHEETS = [CSS.all, `${DIST}/components/screen.css`];

const APP = `
  <section class="screen" id="inbox" aria-label="Inbox">
    <h1>Inbox</h1>
    <p><a href="#mail" id="to-mail">Lunch on Friday</a></p>
    <a href="#mail" class="screen-zoom" id="card"
       style="display: block; inline-size: 16rem; block-size: 4rem; border-radius: 16px; background: teal">Card</a>
    <div style="block-size: 3000px"></div>
    <p><a href="#mail" id="far-link">Far down</a></p>
  </section>
  <section class="screen" id="mail" aria-label="Mail">
    <a class="screen-back" href="#inbox" id="back">Inbox</a>
    <h1>Lunch on Friday</h1>
    <p><a href="#reply" id="to-reply">Reply</a></p>
    <div style="block-size: 2000px"></div>
  </section>
  <section class="screen" id="reply" aria-label="Reply">
    <h1>Reply</h1>
    <p><a href="#inbox" id="to-root">Back to the inbox</a></p>
  </section>
  <section class="screen" id="settings" aria-label="Settings"><h1>Settings</h1></section>
  <nav class="tabbar-like" style="position: fixed; inset-block-end: 0">
    <a href="#inbox" class="tabbar" id="tab-inbox">Inbox</a>
    <a href="#settings" class="tabbar" id="tab-settings">Settings</a>
  </nav>`;

/** Opens the app; `hash` names the screen in the address before the script starts. Moves are quick here. */
async function app(page: Page, { hash = "", mount = true, dir = "ltr" } = {}): Promise<void> {
  await open(page, SHEETS, APP);
  await page.evaluate(
    async ({ hash, mount, dir }) => {
      document.documentElement.dir = dir;
      document.documentElement.style.setProperty("--ab-spring-smooth-response", "0.12s");
      if (hash) history.replaceState(null, "", hash);
      const w = window as unknown as { events: string[] };
      w.events = [];
      document.addEventListener("abgin:screen", (event) => {
        const { opener, direction } = (event as CustomEvent<{ opener: HTMLElement | null; direction: string }>).detail;
        w.events.push(`${(event.target as HTMLElement).id} ${direction} ${opener?.id ?? "-"}`);
      });
      if (!mount) return;
      const { screen } = await import("@abgin/ui/screen");
      screen.mount(document);
    },
    { hash, mount, dir },
  );
}
const visible = (page: Page): Promise<string[]> =>
  page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>(".screen")].filter((s) => s.getClientRects().length).map((s) => s.id),
  );
const settled = (page: Page): Promise<void> =>
  page.waitForFunction(() => !document.querySelector('[data-abgin-screen~="moving"]')).then(() => undefined);
const words = (page: Page, id: string): Promise<string> =>
  page.locator(`#${id}`).evaluate((s) => s.getAttribute("data-abgin-screen") ?? "");
const trail = (page: Page): Promise<string[] | null> =>
  page.evaluate(() => (history.state as { abginScreen?: { trail: string[] } } | null)?.abginScreen?.trail ?? null);
/** Clicks a link and looks at the screens in the same task, before the first frame of the move. */
// Everything is read in the same task as the click: the slide is short, and a busy machine can finish it before a
// second look from the test.
const clickAndLook = (
  page: Page,
  id: string,
): Promise<{
  screens: Record<
    string,
    { words: string; shift: number; width: number; scroll: number; clip: string; inert: boolean }
  >;
  /** Where the link clicked is on the screen, after the click. */
  clickedTop: number;
}> =>
  page.evaluate((id) => {
    const clicked = document.getElementById(id)!;
    clicked.click();
    const base = document.body.getBoundingClientRect();
    const screens = Object.fromEntries(
      [...document.querySelectorAll<HTMLElement>(".screen")].map((s) => {
        const box = s.getBoundingClientRect();
        const rtl = getComputedStyle(s).direction === "rtl";
        return [
          s.id,
          {
            words: s.getAttribute("data-abgin-screen") ?? "",
            shift: rtl ? box.right - base.right : box.left - base.left,
            width: box.width,
            scroll: s.scrollTop,
            clip: s.style.clipPath,
            inert: s.inert,
          },
        ];
      }),
    );
    return { screens, clickedTop: clicked.getBoundingClientRect().top };
  }, id);
/**
 * Records the first words each screen takes from now on, read as they are written: a move started by the browser (back,
 * forward) is short, and a busy machine can finish it before a look from the test.
 */
const watchWords = (page: Page): Promise<void> =>
  page.evaluate(() => {
    const first: Record<string, string> = {};
    (window as unknown as { firstWords: Record<string, string> }).firstWords = first;
    new MutationObserver((records) => {
      for (const { target } of records) {
        const screen = target as HTMLElement;
        const value = screen.getAttribute("data-abgin-screen") ?? "";
        if (value && !(screen.id in first)) first[screen.id] = value;
      }
    }).observe(document.body, { subtree: true, attributeFilter: ["data-abgin-screen"] });
  });
const firstWords = (page: Page): Promise<Record<string, string>> =>
  page.evaluate(() => (window as unknown as { firstWords: Record<string, string> }).firstWords);
const events = (page: Page): Promise<string[]> =>
  page.evaluate(() => (window as unknown as { events: string[] }).events.splice(0));

test("without the script the address picks the screen, the first one otherwise", async ({ page }) => {
  await app(page, { mount: false });
  expect(await visible(page)).toEqual(["inbox"]);
  await page.evaluate(() => {
    location.hash = "#reply";
  });
  expect(await visible(page)).toEqual(["reply"]);
  await page.goBack();
  expect(await visible(page)).toEqual(["inbox"]);
});

test("a link slides the new screen in from the end side over the one before it", async ({ page }) => {
  const errors = pageErrors(page);
  await app(page);
  expect(await visible(page)).toEqual(["inbox"]);
  expect(await trail(page)).toEqual(["inbox"]);
  await page.evaluate(() => {
    scrollTo(0, 300);
  });
  const before = await page.locator("#to-mail").evaluate((link) => link.getBoundingClientRect().top);
  const look = await clickAndLook(page, "to-mail");
  // Both are on the page while they move: the new one in front, at the end side, the old one held where it was.
  expect(look.screens["mail"]?.words).toBe("moving front slide");
  expect(look.screens["inbox"]?.words).toBe("frozen moving behind slide");
  expect(look.screens["mail"]?.shift).toBeCloseTo(look.screens["mail"]?.width ?? 0, 0);
  expect(look.screens["inbox"]?.shift).toBeCloseTo(0, 0);
  expect(await page.evaluate(() => scrollY)).toBe(0);
  expect(look.screens["inbox"]?.inert).toBe(true);
  // The screen it left did not move on the page when it was held.
  expect(look.clickedTop).toBeCloseTo(before, 0);
  await settled(page);
  expect(await visible(page)).toEqual(["mail"]);
  expect(page.url()).toMatch(/#mail$/);
  expect(await trail(page)).toEqual(["inbox", "mail"]);
  expect(await page.evaluate(() => document.activeElement?.id)).toBe("mail");
  expect(await words(page, "mail")).toBe("");
  expect(await page.locator("#mail").getAttribute("style")).toBeNull();
  expect(await events(page)).toEqual(["mail forward to-mail"]);
  expect(errors).toEqual([]);
});

test("back slides the screen away and comes back to the same place, with the focus on the link", async ({ page }) => {
  await app(page);
  await page.evaluate(() => {
    scrollTo(0, 3000);
  });
  const far = await page.evaluate(() => scrollY);
  await page.locator("#far-link").click();
  await settled(page);
  await events(page);
  await watchWords(page);
  await page.goBack();
  await settled(page);
  const moved = await firstWords(page);
  expect(moved["mail"]).toBe("frozen moving front slide");
  expect(moved["inbox"]).toBe("moving behind slide");
  expect(await visible(page)).toEqual(["inbox"]);
  expect(await page.evaluate(() => scrollY)).toBe(far);
  expect(await page.evaluate(() => document.activeElement?.id)).toBe("far-link");
  expect(await events(page)).toEqual(["inbox back -"]);
  // And forward again.
  await page.goForward();
  await settled(page);
  expect(await visible(page)).toEqual(["mail"]);
  expect(await page.evaluate(() => scrollY)).toBe(0);
});

test("a link to a screen earlier on the way goes back to it through the history", async ({ page }) => {
  await app(page);
  await page.locator("#to-mail").click();
  await settled(page);
  await page.locator("#to-reply").click();
  await settled(page);
  expect(await trail(page)).toEqual(["inbox", "mail", "reply"]);
  const length = await page.evaluate(() => history.length);
  await page.locator("#to-root").click();
  await page.waitForFunction(() => !document.getElementById("inbox")!.hidden);
  await settled(page);
  expect(await visible(page)).toEqual(["inbox"]);
  expect(await trail(page)).toEqual(["inbox"]);
  expect(await page.evaluate(() => history.length)).toBe(length);
});

test("a shared link to a screen: its back link replaces it, sliding back", async ({ page }) => {
  await app(page, { hash: "#mail" });
  expect(await visible(page)).toEqual(["mail"]);
  expect(await trail(page)).toEqual(["mail"]);
  const length = await page.evaluate(() => history.length);
  expect((await clickAndLook(page, "back")).screens["mail"]?.words).toBe("frozen moving front slide");
  await settled(page);
  expect(await visible(page)).toEqual(["inbox"]);
  expect(page.url()).toMatch(/#inbox$/);
  expect(await page.evaluate(() => history.length)).toBe(length);
});

test("the slide comes from the left on a right-to-left page", async ({ page }) => {
  await app(page, { dir: "rtl" });
  const look = await clickAndLook(page, "to-mail");
  expect(look.screens["mail"]?.shift).toBeCloseTo(-(look.screens["mail"]?.width ?? 0), 0);
  await settled(page);
});

test("with reduced motion the new screen fades in instead of sliding", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await app(page);
  expect((await clickAndLook(page, "to-mail")).screens["mail"]?.words).toBe("moving front fade");
  const look = await page.evaluate(() => {
    const style = getComputedStyle(document.getElementById("mail")!);
    return { opacity: Number(style.opacity), transform: style.transform };
  });
  expect(look.opacity).toBeLessThan(1);
  expect(look.transform).toBe("none");
  await settled(page);
  expect(await visible(page)).toEqual(["mail"]);
  // Back fades too.
  await watchWords(page);
  await page.goBack();
  await settled(page);
  expect((await firstWords(page))["inbox"]).toBe("moving front fade");
  expect(await visible(page)).toEqual(["inbox"]);
});

test("a .screen-zoom card grows into its screen, and back shrinks it into the card", async ({ page }) => {
  await app(page);
  const card = await page.locator("#card").boundingBox();
  const start = await page.evaluate(() => {
    document.getElementById("card")!.click();
    const mail = document.getElementById("mail")!;
    return {
      words: mail.getAttribute("data-abgin-screen"),
      box: mail.getBoundingClientRect().toJSON() as DOMRect,
      clip: mail.style.clipPath,
    };
  });
  // It starts on the card: its place, and its width.
  expect(start.words).toBe("moving front zoom");
  expect(start.box.x).toBeCloseTo(card!.x, 0);
  expect(start.box.width).toBeCloseTo(card!.width, 0);
  expect(start.clip).toContain("round");
  await settled(page);
  expect(await page.locator("#mail").getAttribute("style")).toBeNull();
  await watchWords(page);
  await page.goBack();
  await settled(page);
  expect((await firstWords(page))["mail"]).toBe("frozen moving front zoom");
  expect(await visible(page)).toEqual(["inbox"]);
});

test("a link in a tab bar switches screens with a fade and starts a new way back", async ({ page }) => {
  await app(page);
  await page.locator("#to-mail").click();
  await settled(page);
  expect((await clickAndLook(page, "tab-settings")).screens["settings"]?.words).toBe("moving front fade");
  await settled(page);
  expect(await trail(page)).toEqual(["settings"]);
  expect(await events(page)).toEqual(["mail forward to-mail", "settings switch tab-settings"]);
  await watchWords(page);
  await page.goBack();
  await settled(page);
  expect((await firstWords(page))["mail"]).toBe("moving front fade");
  expect(await visible(page)).toEqual(["mail"]);
});

/** A finger from `from` to `to` across the screen, in fractions of its width, released after `pause` ms. */
async function swipe(page: Page, from: number, to: number, pause = 0): Promise<void> {
  await page.evaluate(
    async ({ from, to, pause }) => {
      const mail = document.getElementById("mail")!;
      const box = mail.getBoundingClientRect();
      const rtl = getComputedStyle(mail).direction === "rtl";
      const x = (f: number): number => (rtl ? box.right - f * box.width : box.left + f * box.width);
      const target = mail.querySelector("h1")!;
      const fire = (type: string, f: number): void => {
        target.dispatchEvent(
          new PointerEvent(type, {
            bubbles: true,
            pointerType: "touch",
            pointerId: 7,
            isPrimary: true,
            clientX: x(f),
            clientY: 200,
          }),
        );
      };
      // A finger moves about every 16 ms. Frames can't pace it: under test, WebKit may draw only a few a second.
      const tick = (): Promise<void> =>
        new Promise((resolve) => {
          setTimeout(resolve, 16);
        });
      fire("pointerdown", from);
      for (let i = 1; i <= 8; i++) {
        // A finger lifts as it makes its last move, unless it pauses first.
        if (i > 1) await tick();
        fire("pointermove", from + ((to - from) * i) / 8);
      }
      if (pause) await new Promise((resolve) => setTimeout(resolve, pause));
      fire("pointerup", to);
    },
    { from, to, pause },
  );
}

test("a swipe from the start edge follows the finger back to the screen before", async ({ page }) => {
  await app(page);
  await page.evaluate(() => {
    scrollTo(0, 600);
  });
  await page.locator("#to-mail").evaluate((link: HTMLElement) => {
    link.click();
  });
  await settled(page);
  await page.evaluate(() => {
    const mail = document.getElementById("mail")!;
    const box = mail.getBoundingClientRect();
    const fire = (type: string, x: number): void => {
      mail.querySelector("h1")!.dispatchEvent(
        new PointerEvent(type, {
          bubbles: true,
          pointerType: "touch",
          pointerId: 3,
          isPrimary: true,
          clientX: x,
          clientY: 200,
        }),
      );
    };
    fire("pointerdown", box.left + 4);
    fire("pointermove", box.left + 30);
    fire("pointermove", box.left + box.width * 0.6);
  });
  // Mid-swipe: the screen before shows under it, at the place it was left. Past half way, letting go goes back.
  expect(await words(page, "mail")).toBe("frozen moving front slide");
  const mid = await page.evaluate(() => ({
    shift: document.getElementById("mail")!.getBoundingClientRect().left - document.body.getBoundingClientRect().left,
    width: document.getElementById("mail")!.getBoundingClientRect().width,
    scroll: scrollY,
  }));
  expect(mid.shift / mid.width).toBeCloseTo(0.6, 1);
  expect(mid.scroll).toBe(600);
  expect(page.url()).toMatch(/#mail$/);
  await page.evaluate(() => {
    const mail = document.getElementById("mail")!;
    mail.dispatchEvent(
      new PointerEvent("pointerup", { bubbles: true, pointerType: "touch", pointerId: 3, isPrimary: true }),
    );
  });
  await settled(page);
  // The history went back to where the app started.
  await page.waitForFunction(() => location.hash === "");
  expect(await visible(page)).toEqual(["inbox"]);
  expect(await trail(page)).toEqual(["inbox"]);
  expect(await page.evaluate(() => scrollY)).toBe(600);
});

test("a short, slow swipe is called off, and a quick flick goes back however short", async ({ page }) => {
  await app(page);
  await page.locator("#to-mail").click();
  await settled(page);
  const ends = await page.evaluateHandle(() => {
    const told: string[] = [];
    document.addEventListener("abgin:screen-end", (event) => {
      const { arrived } = (event as CustomEvent<{ arrived: boolean }>).detail;
      told.push(`${(event.target as Element).id} ${arrived ? "arrived" : "stays"}`);
    });
    return told;
  });
  await swipe(page, 0.01, 0.2, 120);
  await settled(page);
  expect(await visible(page)).toEqual(["mail"]);
  expect(page.url()).toMatch(/#mail$/);
  expect(await page.evaluate(() => document.getElementById("inbox")!.hidden)).toBe(true);
  // Not from the edge: nothing moves.
  await swipe(page, 0.3, 0.9);
  expect(await words(page, "mail")).toBe("");
  // A flick.
  await swipe(page, 0.01, 0.25);
  await settled(page);
  await page.waitForFunction(() => location.hash === "");
  expect(await visible(page)).toEqual(["inbox"]);
  await expect.poll(() => ends.jsonValue(), "an app hears how each one ended").toEqual(["mail stays", "inbox arrived"]);
});

test("the swipe works from the right edge on a right-to-left page", async ({ page }) => {
  await app(page, { dir: "rtl" });
  await page.locator("#to-mail").click();
  await settled(page);
  await swipe(page, 0.01, 0.7);
  await settled(page);
  await page.waitForFunction(() => location.hash === "");
  expect(await visible(page)).toEqual(["inbox"]);
});

test("unmounting hands the screens back to the stylesheet", async ({ page }) => {
  await app(page);
  const restoration = await page.evaluate(async () => {
    const { screen } = await import("@abgin/ui/screen");
    const during = history.scrollRestoration;
    screen.unmount(document);
    return { during, after: history.scrollRestoration };
  });
  expect(restoration).toEqual({ during: "manual", after: "auto" });
  expect(await page.locator("[data-abgin-screen]").count()).toBe(0);
  expect(await page.locator(".screen[tabindex]").count()).toBe(0);
  expect(await visible(page)).toEqual(["inbox"]);
});

test("a bare #id link stays in the page, also under a <base> that points elsewhere", async ({ page }) => {
  await app(page, { mount: false });
  await page.evaluate(async () => {
    const base = document.createElement("base");
    base.href = "/elsewhere/";
    document.head.append(base);
    const { screen } = await import("@abgin/ui/screen");
    screen.mount(document);
  });
  await page.locator("#to-mail").click();
  await settled(page);
  expect(await visible(page)).toEqual(["mail"]);
  expect(page.url()).toMatch(/blank\.html\?[^#]*#mail$/);
});

test("a stack moves its screens inside its box and leaves the address, the history and the page alone", async ({
  page,
}) => {
  const errors = pageErrors(page);
  await open(
    page,
    SHEETS,
    `<div style="block-size: 400px; inline-size: 300px"><div class="screen-stack">
      <section class="screen" aria-label="Places"><div style="block-size: 900px"></div>
        <a href="#harbor" id="row">Harbor</a></section>
      <section class="screen" id="harbor" aria-label="Harbor"><p style="block-size: 200px"></p>
        <button type="button" class="screen-back">Places</button></section>
    </div></div>`,
  );
  await page.evaluate(async () => {
    document.documentElement.style.setProperty("--ab-spring-smooth-response", "0.12s");
    const { screen } = await import("@abgin/ui/screen");
    screen.mount(document);
  });
  const state = () =>
    page.evaluate(() => ({
      places: document.querySelector(".screen")!.scrollTop,
      hidden: [...document.querySelectorAll<HTMLElement>(".screen")].map((each) => each.hidden),
      hash: location.hash,
      own: "abginScreen" in ((history.state ?? {}) as object),
      restoration: history.scrollRestoration,
      focus: document.activeElement?.id ?? "",
    }));
  const alone = { hash: "", own: false, restoration: "auto" };

  await page.locator("#row").click();
  await settled(page);
  expect(await state()).toMatchObject({ ...alone, hidden: [true, false], focus: "harbor" });
  await page.locator(".screen-back").click();
  await settled(page);
  const back = await state();
  expect(back).toMatchObject({ ...alone, hidden: [false, true], focus: "row" });
  expect(back.places).toBeGreaterThan(400);

  // A mouse pulls it back from the edge, and a short pull is called off.
  await page.locator("#row").click();
  await settled(page);
  const box = (await page.locator("#harbor").boundingBox())!;
  for (const [far, hidden] of [
    [60, [true, false]],
    [240, [false, true]],
  ] as const) {
    await page.mouse.move(box.x + 6, box.y + 100);
    await page.mouse.down();
    await page.mouse.move(box.x + 6 + far, box.y + 100, { steps: 6 });
    await page.waitForTimeout(120);
    await page.mouse.up();
    await settled(page);
    expect(await state()).toMatchObject({ ...alone, hidden });
  }
  expect(errors).toEqual([]);
});
