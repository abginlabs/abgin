// Avatar (docs/components/avatar.md): a picture in a circle, or initials on a soft gray when there is none. A color
// tints the circle, a size on a group sizes every avatar in it, and a group tucks each avatar under the one before it.

import { expect, test } from "@playwright/test";
import { CSS, open, pageErrors } from "./helpers.ts";

const SHEETS = [CSS.all, "/packages/css/dist/components/avatar.css"];
const PICTURE =
  "data:image/svg+xml," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="40"><rect width="80" height="40" fill="tan"/></svg>',
  );

test("initials sit in the middle of a soft gray circle, two fifths of its size, in capitals", async ({ page }) => {
  const errors = pageErrors(page);
  await open(
    page,
    SHEETS,
    `<span class="avatar" id="plain" role="img" aria-label="Mina Rahimi">mr</span>
     <span class="avatar avatar-primary" id="tinted" role="img" aria-label="Arash Karimi">AK</span>`,
  );
  const plain = page.locator("#plain");
  const box = await plain.boundingBox();
  expect(box?.width).toBe(box?.height);
  await expect(plain).toHaveCSS("border-radius", /px/);
  await expect(plain).toHaveCSS("text-transform", "uppercase");
  const look = await plain.evaluate((element) => {
    const style = getComputedStyle(element);
    return {
      font: parseFloat(style.fontSize),
      size: element.getBoundingClientRect().width,
      image: style.backgroundImage,
    };
  });
  expect(look.font).toBeCloseTo(look.size * 0.4, 0);
  // Without a color the gray gradient shows; a color class changes it.
  expect(look.image).toContain("linear-gradient");
  const tinted = await page.locator("#tinted").evaluate((element) => getComputedStyle(element).backgroundImage);
  expect(tinted).toContain("linear-gradient");
  expect(tinted).not.toBe(look.image);
  await expect(page.getByRole("img", { name: "Mina Rahimi" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("a picture fills the circle without stretching, alone or inside a span", async ({ page }) => {
  await open(
    page,
    SHEETS,
    `<img class="avatar avatar-lg" id="alone" src="${PICTURE}" alt="Mina Rahimi" />
     <span class="avatar avatar-lg" id="wrapped"><img id="inner" src="${PICTURE}" alt="Arash Karimi" /></span>`,
  );
  for (const id of ["#alone", "#inner"]) {
    const look = await page.locator(id).evaluate((element) => ({
      fit: getComputedStyle(element).objectFit,
      width: element.getBoundingClientRect().width,
      height: element.getBoundingClientRect().height,
    }));
    expect(look.fit, id).toBe("cover");
    expect(look.width, id).toBe(look.height);
  }
  const outer = await page.locator("#wrapped").boundingBox();
  const inner = await page.locator("#inner").boundingBox();
  expect(inner?.width).toBeCloseTo(outer?.width ?? 0, 0);
});

test("sizes grow from xs to xl, and a size on the group sizes every avatar in it", async ({ page }) => {
  await open(
    page,
    SHEETS,
    `${["xs", "sm", "md", "lg", "xl"].map((size) => `<span class="avatar avatar-${size}" data-size>AB</span>`).join("")}
     <div class="avatar-group avatar-xl" id="group"><span class="avatar">A</span><span class="avatar">B</span></div>
     <span class="avatar avatar-xl" id="single">C</span>`,
  );
  const widths = await page
    .locator("[data-size]")
    .evaluateAll((avatars) => avatars.map((a) => a.getBoundingClientRect().width));
  for (let i = 1; i < widths.length; i++) expect(widths[i]).toBeGreaterThan(widths[i - 1] ?? 0);
  const single = await page.locator("#single").boundingBox();
  const inGroup = await page.locator("#group .avatar").first().boundingBox();
  // To a thousandth of a pixel: Firefox can lay the same size out a few hundred-thousandths apart.
  expect(inGroup?.width).toBeCloseTo(single?.width ?? 0, 3);
});

test("avatar-square rounds the corners instead of a circle", async ({ page }) => {
  await open(page, SHEETS, `<span class="avatar avatar-square avatar-xl" id="square">TS</span>`);
  const look = await page.locator("#square").evaluate((element) => ({
    radius: parseFloat(getComputedStyle(element).borderTopLeftRadius),
    size: element.getBoundingClientRect().width,
  }));
  expect(look.radius).toBeCloseTo(look.size / 4, 0);
});

for (const dir of ["ltr", "rtl"]) {
  test(`a group tucks each avatar a quarter under the one before it, which stays whole (${dir})`, async ({ page }) => {
    await open(
      page,
      SHEETS,
      `<div dir="${dir}"><div class="avatar-group" id="group" role="group" aria-label="Reviewers">
        <span class="avatar" role="img" aria-label="A">A</span>
        <span class="avatar" role="img" aria-label="B">B</span>
        <span class="avatar" role="img" aria-label="Two more">+2</span>
      </div></div>`,
    );
    const boxes = await page
      .locator("#group .avatar")
      .evaluateAll((avatars) =>
        avatars.map((a) => a.getBoundingClientRect()).map((r) => ({ left: r.left, width: r.width })),
      );
    const [first, second] = boxes;
    if (!first || !second) throw new Error("no avatars");
    // The second one starts three quarters along the first, toward the end of the line.
    const step = dir === "ltr" ? second.left - first.left : first.left - second.left;
    expect(step).toBeCloseTo(first.width * 0.75, 0);
    // The first one is whole; the next ones have the part under the one before cut out, on the side it comes from.
    const masks = await page
      .locator("#group .avatar")
      .evaluateAll((avatars) => avatars.map((a) => getComputedStyle(a).maskImage));
    expect(masks[0]).toBe("none");
    expect(masks[1]).toContain("radial-gradient");
    const center = Number.parseFloat(/at (-?[\d.]+)px/.exec(masks[1] ?? "")?.[1] ?? "NaN");
    expect(center).toBeCloseTo(dir === "ltr" ? -first.width / 4 : first.width * 1.25, 0);
    // Initials sit in the part that shows, and a count keeps its sign in front in either direction.
    await expect(page.locator("#group .avatar").nth(1)).toHaveCSS(
      "padding-inline-start",
      `${String(first.width / 4)}px`,
    );
    await expect(page.locator("#group .avatar").nth(2)).toHaveCSS("unicode-bidi", "plaintext");
    await expect(page.getByRole("group", { name: "Reviewers" }).getByRole("img")).toHaveCount(3);
  });
}

test("in the leading tile of a list row, an avatar takes the size of the tile, and its indicator is not cut off", async ({
  page,
}) => {
  const errors = pageErrors(page);
  await open(
    page,
    [...SHEETS, "/packages/css/dist/components/list.css", "/packages/css/dist/components/indicator.css"],
    `<ul class="list" style="inline-size: 20rem">
       <li><div class="list-item"><span class="list-leading" id="tile"><span class="avatar avatar-primary" id="person">MR</span></span>
         <span class="list-content"><span class="list-title">Mina Rahimi</span></span></div></li>
       <li><div class="list-item"><span class="list-leading" id="dot-tile"><span class="indicator indicator-circle indicator-error">
         <span class="avatar" id="late">AK</span><span class="indicator-item" id="dot"></span></span></span>
         <span class="list-content"><span class="list-title">Arash Karimi</span></span></div></li>
     </ul>`,
  );
  const tile = await page.locator("#tile").evaluate((element) => {
    const style = getComputedStyle(element);
    return { size: parseFloat(style.getPropertyValue("--ab-list-leading-size")) * 16, bg: style.backgroundColor };
  });
  // The tile draws nothing of its own: the avatar is the picture.
  expect(tile.bg).toBe("rgba(0, 0, 0, 0)");
  const person = await page.locator("#person").boundingBox();
  expect(person?.width).toBeCloseTo(tile.size, 0);
  expect(person?.height).toBeCloseTo(tile.size, 0);
  // The dot of the indicator sits on the edge of the circle, with its ring, and the tile clips nothing.
  await expect(page.locator("#dot-tile")).toHaveCSS("overflow", "visible");
  const late = await page.locator("#late").boundingBox();
  expect(late?.width).toBeCloseTo(tile.size, 0);
  await expect(page.locator("#dot")).toBeVisible();
  expect(errors).toEqual([]);
});
