// Direction in real browsers: logical layout of the reference button, `--ab-direction-sign`, nested and
// automatic direction, and `resolve()` agreeing with the computed direction.

import { expect, test } from "@playwright/test";
import { CSS, open } from "./helpers.ts";

const BUTTON = (id: string) =>
  `<button type="button" class="btn btn-primary" id="${id}"><span class="first">Save</span><span class="second">changes</span></button>`;

test("button content and direction sign follow LTR, RTL, nested, and automatic direction", async ({ page }) => {
  await open(
    page,
    [CSS.all],
    `<div id="ltr-root">${BUTTON("ltr")}</div>
     <div dir="rtl" lang="fa">${BUTTON("rtl")}
       <div dir="ltr" lang="en">${BUTTON("ltr-in-rtl")}</div>
     </div>
     <div dir="ltr"><div dir="rtl">${BUTTON("rtl-in-ltr")}</div></div>
     <div dir="auto" lang="fa" id="auto">ذخیره تغییرات ${BUTTON("auto-rtl")}</div>`,
  );
  const result = await page.evaluate(async () => {
    const { resolve } = await import("@abgin/core/config");
    return Object.fromEntries(
      ["ltr", "rtl", "ltr-in-rtl", "rtl-in-ltr", "auto-rtl"].map((id) => {
        const el = document.getElementById(id)!;
        const [first, second] = [el.querySelector(".first")!, el.querySelector(".second")!].map(
          (s) => s.getBoundingClientRect().left,
        );
        const style = getComputedStyle(el);
        return [
          id,
          {
            direction: style.direction,
            sign: style.getPropertyValue("--ab-direction-sign").trim(),
            firstIsLeft: (first ?? 0) < (second ?? 0),
            resolved: resolve(el).direction,
          },
        ];
      }),
    );
  });
  expect(result).toEqual({
    ltr: { direction: "ltr", sign: "1", firstIsLeft: true, resolved: "ltr" },
    rtl: { direction: "rtl", sign: "-1", firstIsLeft: false, resolved: "rtl" },
    "ltr-in-rtl": { direction: "ltr", sign: "1", firstIsLeft: true, resolved: "ltr" },
    "rtl-in-ltr": { direction: "rtl", sign: "-1", firstIsLeft: false, resolved: "rtl" },
    "auto-rtl": { direction: "rtl", sign: "-1", firstIsLeft: false, resolved: "rtl" },
  });
});

test("button padding and radius are logical: identical geometry mirrored in RTL", async ({ page }) => {
  await open(page, [CSS.all], `<div>${BUTTON("ltr")}</div><div dir="rtl">${BUTTON("rtl")}</div>`);
  const geometry = await page.evaluate(() =>
    ["ltr", "rtl"].map((id) => {
      const el = document.getElementById(id)!;
      const box = el.getBoundingClientRect();
      const first = el.querySelector(".first")!.getBoundingClientRect();
      const second = el.querySelector(".second")!.getBoundingClientRect();
      // Distance from the inline-start edge of the button to the first word, in each direction.
      const startGap = id === "ltr" ? first.left - box.left : box.right - first.right;
      const endGap = id === "ltr" ? box.right - second.right : second.left - box.left;
      return { width: Math.round(box.width), startGap: Math.round(startGap), endGap: Math.round(endGap) };
    }),
  );
  expect(geometry[0]).toEqual(geometry[1]);
});

for (const [name, url] of [
  ["package CSS", null],
  // Vite's default build target replaces `:dir()` with a list of languages.
  ["built by an application (Vite)", "/apps/playground/dist/index.html"],
] as const) {
  test(`an explicit direction never depends on the language: ${name}`, async ({ page }) => {
    if (url) {
      await page.goto(url);
      await page.locator("html[data-ready]").waitFor({ state: "attached" });
    } else await open(page, [CSS.all]);
    const result = await page.evaluate(() => {
      document.body.innerHTML = `
        <div id="rtl-en" dir="rtl" lang="en"><i>x</i></div>
        <div id="ltr-fa" dir="ltr" lang="fa"><i>x</i></div>
        <div dir="rtl" lang="ar"><div id="ltr-in-rtl" dir="ltr"><i>x</i></div></div>
        <div dir="ltr"><div id="rtl-in-ltr" dir="rtl" lang="de"><i>x</i></div></div>
        <div id="upper" dir="RTL"><i>x</i></div>
        <div id="none" lang="fa"><i>x</i></div>
        <div id="auto-fa" dir="auto" lang="fa"><i>متن</i></div>
        <div id="auto-en" dir="auto" lang="en"><i>text</i></div>`;
      const read = () =>
        Object.fromEntries(
          [...document.body.querySelectorAll("[id]")].map((el) => {
            // Inherited by descendants.
            const style = getComputedStyle(el.querySelector("i")!);
            return [el.id, `${style.direction} ${style.getPropertyValue("--ab-direction-sign").trim()}`];
          }),
        );
      const first = read();
      // The direction of the root changes while the language stays.
      document.documentElement.dir = "rtl";
      const root = read();
      return { first, root };
    });
    expect(result.first).toEqual({
      "rtl-en": "rtl -1",
      "ltr-fa": "ltr 1",
      "ltr-in-rtl": "ltr 1",
      "rtl-in-ltr": "rtl -1",
      upper: "rtl -1",
      none: "ltr 1",
      "auto-fa": "rtl -1",
      "auto-en": "ltr 1",
    });
    expect(result.root).toEqual({ ...result.first, none: "rtl -1" });
  });
}

test("automatic direction follows content that changes, and bdi isolates", async ({ page }) => {
  await open(page, [CSS.all], '<p id="p" dir="auto">plain text</p><p dir="rtl"><bdi id="b">abc</bdi></p>');
  const result = await page.evaluate(() => {
    const read = (id: string) => {
      const style = getComputedStyle(document.getElementById(id)!);
      return `${style.direction} ${style.getPropertyValue("--ab-direction-sign").trim()}`;
    };
    const before = [read("p"), read("b")];
    document.getElementById("p")!.textContent = "متن فارسی با Latin و ۱۲۳";
    document.getElementById("b")!.textContent = "سارا";
    return { before, after: [read("p"), read("b")] };
  });
  expect(result).toEqual({ before: ["ltr 1", "ltr 1"], after: ["rtl -1", "rtl -1"] });
});

test("dir set at runtime with configure() updates computed direction and resolve()", async ({ page }) => {
  await open(page, [CSS.all], BUTTON("btn"));
  const result = await page.evaluate(async () => {
    const { configure, resolve } = await import("@abgin/core/config");
    const el = document.getElementById("btn")!;
    const read = () => [
      getComputedStyle(el).direction,
      getComputedStyle(el).getPropertyValue("--ab-direction-sign").trim(),
      resolve(el).direction,
    ];
    const before = read();
    configure({ direction: "rtl" });
    const rtl = read();
    configure({ direction: null });
    return { before, rtl, after: read(), attribute: document.documentElement.getAttribute("dir") };
  });
  expect(result).toEqual({
    before: ["ltr", "1", "ltr"],
    rtl: ["rtl", "-1", "rtl"],
    after: ["ltr", "1", "ltr"],
    attribute: null,
  });
});
