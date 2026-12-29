// Chat (docs/components/chat.md): a conversation as message bubbles. The messages of one person sit close as one shape,
// and the runs stand apart; your own sit on the end side, in the main color. The sides follow the text direction, the
// typing dots keep still with reduced motion, and the words stay readable in every style.

import { expect, test, type Page } from "@playwright/test";
import { CSS, open, pageErrors } from "./helpers.ts";
import { inStyle, STYLES, THEMES, wordContrast } from "./readable.ts";

const SHEETS = ["/packages/css/dist/components/chat.css", "/packages/css/dist/components/avatar.css"];

const CHAT = `<ol class="chat" id="chat" aria-label="Messages with Sara">
  <li class="chat-group" id="hers">
    <span class="avatar avatar-sm chat-avatar" role="img" aria-label="Sara Ahmadi">SA</span>
    <div class="chat-stack">
      <p class="chat-meta"><span class="chat-name" data-name="name">Sara</span> <time class="chat-time" datetime="09:41" data-name="time">09:41</time></p>
      <p class="chat-bubble" id="first" data-name="hers">Are we still on for lunch?</p>
      <p class="chat-bubble" id="second" data-name="hers">The new place by the river.</p>
    </div>
  </li>
  <li class="chat-group chat-mine" id="mine">
    <div class="chat-stack">
      <p class="chat-meta"><time class="chat-time" datetime="09:43">09:43</time></p>
      <p class="chat-bubble" id="reply" data-name="mine">Yes, one o'clock.</p>
      <p class="chat-bubble" data-name="mine">I'll book a table by the window.</p>
    </div>
  </li>
  <li class="chat-group" id="typing-run">
    <span class="avatar avatar-sm chat-avatar" role="img" aria-label="Sara Ahmadi">SA</span>
    <div class="chat-stack">
      <span class="chat-typing" id="typing" role="status" aria-label="Sara is typing"><i></i><i></i><i></i></span>
    </div>
  </li>
</ol>`;

/** One bubble for each of the eight colors of a person, and your own with a quote and a main button. */
const GROUP = `<ol class="chat" aria-label="The lake house">${[1, 2, 3, 4, 5, 6, 7, 8]
  .map(
    (n) =>
      `<li class="chat-group" data-person="${String(n)}"><div class="chat-stack"><p class="chat-meta"><span class="chat-name" data-name="name ${String(n)}">Omid</span></p><p class="chat-bubble" data-name="person ${String(n)}">The key is under the pot.</p></div></li>`,
  )
  .join("")}<li class="chat-group chat-mine"><div class="chat-stack"><div class="chat-bubble">
  <a class="chat-quote" href="#x" data-person="3" data-name="quote"><span class="chat-name" data-name="quoted">Omid</span></a>
  <button type="button" class="btn btn-primary" id="open">Open</button></div></div></li></ol>`;

const box = (page: Page, selector: string) =>
  page.locator(selector).evaluate((el) => {
    const r = el.getBoundingClientRect();
    return { left: r.left, right: r.right, top: r.top, bottom: r.bottom };
  });
const corners = (page: Page, selector: string) =>
  page.locator(selector).evaluate((el) => {
    const s = getComputedStyle(el);
    return [s.borderTopLeftRadius, s.borderTopRightRadius, s.borderBottomRightRadius, s.borderBottomLeftRadius].map(
      parseFloat,
    );
  });

test.describe("chat", () => {
  test("a run reads as one group: its bubbles sit close, the runs at least twice as far apart", async ({ page }) => {
    const errors = pageErrors(page);
    await open(page, [CSS.all, ...SHEETS], CHAT);
    const first = await box(page, "#first");
    const second = await box(page, "#second");
    const hers = await box(page, "#hers");
    const mine = await box(page, "#mine");
    const inside = second.top - first.bottom;
    expect(inside).toBeGreaterThan(0);
    expect(mine.top - hers.bottom).toBeGreaterThanOrEqual(inside * 2);
    // Where two bubbles of a run meet, and where the run points at its picture, the corners are small.
    const [, , , firstFoot = 0] = await corners(page, "#first");
    const [secondHead = 0, , , secondFoot = 0] = await corners(page, "#second");
    const [, secondTopEnd = 0] = await corners(page, "#second");
    expect(firstFoot).toBeLessThan(secondTopEnd);
    expect(secondHead).toBeLessThan(secondTopEnd);
    expect(secondFoot).toBeLessThan(secondTopEnd);
    expect(errors).toEqual([]);
  });

  test("your own messages sit on the end side, in the main color, and follow the direction", async ({ page }) => {
    await open(page, [CSS.all, ...SHEETS], CHAT);
    const chat = await box(page, "#chat");
    const reply = await box(page, "#reply");
    const first = await box(page, "#first");
    expect(chat.right - reply.right).toBeLessThan(2);
    expect(first.left - chat.left).toBeGreaterThan(20);
    const fills = await page.evaluate(() => [
      getComputedStyle(document.getElementById("reply")!).backgroundColor,
      getComputedStyle(document.getElementById("first")!).backgroundColor,
      getComputedStyle(document.body).getPropertyValue("--ab-color-primary"),
    ]);
    expect(fills[0]).not.toBe(fills[1]);

    await page.locator("#chat").evaluate((el) => {
      el.setAttribute("dir", "rtl");
    });
    const rtlChat = await box(page, "#chat");
    const rtlReply = await box(page, "#reply");
    const rtlFirst = await box(page, "#first");
    expect(rtlReply.left - rtlChat.left).toBeLessThan(2);
    expect(rtlChat.right - rtlFirst.right).toBeGreaterThan(20);
    // The small corner where the run points at its picture follows the side: bottom right for the others.
    const [, , foot = 0, other = 0] = await corners(page, "#second");
    expect(foot).toBeLessThan(other);
  });

  test("a screen reader hears who said what, and that someone is typing", async ({ page }) => {
    await open(page, [CSS.all, ...SHEETS], CHAT);
    await expect(page.getByRole("list", { name: "Messages with Sara" })).toBeVisible();
    await expect(page.getByRole("list", { name: "Messages with Sara" }).getByRole("listitem")).toHaveCount(3);
    await expect(page.getByRole("img", { name: "Sara Ahmadi" }).first()).toBeVisible();
    await expect(page.getByRole("status", { name: "Sara is typing" })).toBeVisible();
    await expect(page.locator("#hers")).toContainText("Sara 09:41");
  });

  test("the typing dots rise one after another, and keep still with reduced motion", async ({ page }) => {
    await open(page, [CSS.all, ...SHEETS], CHAT);
    const timing = () =>
      page.locator("#typing > i").evaluateAll((dots) =>
        dots.map((dot) => {
          const s = getComputedStyle(dot);
          return [s.animationName, parseFloat(s.animationDuration), parseFloat(s.animationDelay)];
        }),
      );
    const moving = await timing();
    expect(moving.every(([name, duration]) => name !== "none" && Number(duration) > 0)).toBe(true);
    expect(Number(moving[1]?.[2])).toBeGreaterThan(Number(moving[0]?.[2]));
    await page.emulateMedia({ reducedMotion: "reduce" });
    expect((await timing()).every(([, duration]) => duration === 0)).toBe(true);
  });

  for (const style of STYLES)
    for (const theme of THEMES)
      test(`the words stay readable, ${style}, ${theme}`, async ({ page }) => {
        await inStyle(page, style, theme, SHEETS, CHAT);
        const contrast = await wordContrast(page, ".chat-bubble, .chat-name, .chat-time");
        for (const [name, ratio] of Object.entries(contrast)) expect(ratio, name).toBeGreaterThanOrEqual(4.5);
      });

  for (const style of STYLES)
    test(`people in a group have readable colors of their own, ${style}`, async ({ page }) => {
      for (const theme of THEMES) {
        await inStyle(page, style, theme, SHEETS, GROUP);
        const contrast = await wordContrast(page, ".chat-bubble[data-name], .chat-name");
        for (const [name, ratio] of Object.entries(contrast))
          expect(ratio, `${name}, ${theme}`).toBeGreaterThanOrEqual(4.5);
      }
      const fills = await page
        .locator("[data-person] .chat-bubble")
        .evaluateAll((all) => all.map((el) => getComputedStyle(el).backgroundColor));
      expect(new Set(fills).size).toBe(8);
    });

  test("a main button can be seen in your own bubble, and is typing is as high as a message", async ({ page }) => {
    await open(page, [CSS.all, ...SHEETS], CHAT + GROUP);
    const fills = await page
      .locator("#open")
      .evaluate((el) => [getComputedStyle(el).backgroundColor, getComputedStyle(el.parentElement!).backgroundColor]);
    expect(fills[0]).not.toBe(fills[1]);
    const [typing, message] = [await box(page, "#typing"), await box(page, "#first")];
    expect(Math.abs(typing.bottom - typing.top - (message.bottom - message.top))).toBeLessThanOrEqual(1);
  });

  test("in forced colors every bubble has an outline", async ({ page }) => {
    await page.emulateMedia({ forcedColors: "active" });
    await open(page, [CSS.all, ...SHEETS], CHAT);
    for (const id of ["#first", "#reply", "#typing"])
      expect(await page.locator(id).evaluate((el) => getComputedStyle(el).borderTopStyle), id).toBe("solid");
  });
});
