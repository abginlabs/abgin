// `@abgin/ui` accessibility utilities in real browsers (Phase 08): focus order and focusability as the browser defines
// them, roving focus in both directions, focus return, and announcements. Components that use them are Phases 10 and 11.

import { expect, test, type Page } from "@playwright/test";
import { CSS, open, pageErrors } from "./helpers.ts";

const active = (page: Page) => page.evaluate(() => document.activeElement?.id ?? "");

test("a visually hidden radio stays hidden with the focus, a skip link shows", async ({ page }) => {
  await open(
    page,
    [CSS.all],
    `<label><input class="visually-hidden" type="radio">A</label><a class="visually-hidden" href="#x">Skip to the content</a>`,
  );
  const width = (tag: string) => page.locator(tag).evaluate((el: HTMLElement) => (el.focus(), el.offsetWidth));
  expect(await width("input")).toBe(1);
  expect(await width("a")).toBeGreaterThan(40);
});

test("focusability and tab order agree with the browser", async ({ page }) => {
  const errors = pageErrors(page);
  await open(
    page,
    [CSS.all],
    `<main id="root">
      <a id="a" href="#x">link</a><a id="plain">no href</a>
      <button id="b">b</button><button id="disabled" disabled>b</button>
      <button id="aria" aria-disabled="true">focusable but unavailable</button>
      <fieldset disabled><button id="infield">b</button></fieldset>
      <input id="text"><input id="hiddeninput" type="hidden">
      <button id="none" style="display: none">b</button><button id="vis" style="visibility: hidden">b</button>
      <div inert><button id="inert">b</button></div>
      <details id="closed"><summary id="sum">s</summary><button id="inside">b</button></details>
      <div id="neg" tabindex="-1">n</div><div id="zero" tabindex="0">z</div>
      <select id="sel"><option>1</option></select><textarea id="area"></textarea>
      <div id="edit" contenteditable="true">e</div><div id="noedit" contenteditable="false">e</div>
      <span class="visually-hidden"><a id="vh" href="#x">visually hidden link</a></span>
    </main>`,
  );
  const result = await page.evaluate(async () => {
    const { isFocusable, isTabbable, tabbable } = await import("@abgin/ui/focus");
    const root = document.getElementById("root")!;
    const all = [...root.querySelectorAll<HTMLElement>("[id]")];
    return {
      order: tabbable(root).map((e) => e.id),
      focusable: all.filter((e) => isFocusable(e)).map((e) => e.id),
      real: all
        .filter((e) => {
          e.focus();
          return document.activeElement === e;
        })
        .map((e) => e.id),
      tabbable: all.filter((e) => isTabbable(e)).map((e) => e.id),
    };
  });
  // What focus() does is the reference for focusability.
  expect(result.focusable).toEqual(result.real);
  expect(result.tabbable).toEqual(result.order);
  expect(result.focusable).toContain("neg");
  expect(result.order).not.toContain("neg");
  // Tab is the reference for the order. (Firefox and Chrome agree here; Safari's Tab preference is a user setting.)
  await page.evaluate(() => {
    (document.activeElement as HTMLElement).blur();
    document.body.focus();
    window.getSelection()?.removeAllRanges();
  });
  await page.locator("#a").focus();
  const visited = ["a"];
  for (let i = 0; i < 30; i++) {
    await page.keyboard.press("Tab");
    const id = await active(page);
    if (!id || id === "a") break;
    visited.push(id);
  }
  expect(visited).toEqual(result.order);
  expect(errors).toEqual([]);
});

const TOOLBAR = (attrs = "", extra = "") => `
  <button id="before">before</button>
  <div id="bar" role="toolbar" aria-label="Text" ${attrs}>
    <button class="btn" id="i1">One</button><button class="btn" id="i2">Two</button>
    <button class="btn" id="i3" disabled>Three</button><button class="btn" id="i4" aria-disabled="true">Four</button>
    <button class="btn" id="i5"><span id="inner">Five</span></button>${extra}
  </div><button id="after">after</button>`;

async function roving(page: Page, options = "{ items: '.btn' }"): Promise<void> {
  await page.evaluate(`(async () => {
    const { rovingFocus } = await import("@abgin/ui/focus");
    const { createScope } = await import("@abgin/core/lifecycle");
    window.moves = [];
    window.scope = createScope();
    window.roving = rovingFocus(document.getElementById("bar"), window.scope,
      { onMove: (item) => window.moves.push(item.id), ...${options} });
  })()`);
}
const tabindexes = (page: Page) =>
  page.evaluate(() =>
    Object.fromEntries([...document.querySelectorAll("#bar .btn")].map((b) => [b.id, b.getAttribute("tabindex")])),
  );

for (const dir of ["ltr", "rtl"] as const) {
  test(`roving focus (${dir}): one Tab stop, arrows follow the reading direction, dynamic direction changes`, async ({
    page,
  }) => {
    const errors = pageErrors(page);
    await open(page, [CSS.all], TOOLBAR(`dir="${dir}"`, '<input class="btn" id="field">'));
    await roving(page);
    const [next, previous] = dir === "ltr" ? ["ArrowRight", "ArrowLeft"] : ["ArrowLeft", "ArrowRight"];
    await page.locator("#before").focus();
    await page.keyboard.press("Tab");
    expect(await active(page)).toBe("i1");
    await page.keyboard.press("Tab");
    expect(await active(page)).toBe("after");
    await page.keyboard.press("Shift+Tab");
    expect(await active(page)).toBe("i1");
    const path = [];
    for (const key of [next, next, next, "End", previous, "Home", previous]) {
      await page.keyboard.press(key);
      path.push(await active(page));
    }
    // Disabled items are skipped, aria-disabled ones are not; both ends wrap. The text field keeps its own arrow keys.
    expect(path).toEqual(["i2", "i4", "i5", "field", "field", "field", "field"]);
    await page.locator("#i5").focus();
    await page.keyboard.press("Home");
    expect(await active(page)).toBe("i1");
    await page.keyboard.press(previous);
    expect(await active(page)).toBe("field");
    await page.locator("#i2").focus();
    // Keys of the other axis, modifiers, and other keys do nothing here.
    for (const key of ["ArrowDown", "ArrowUp", `Control+${next}`, `Shift+${next}`, "a"]) await page.keyboard.press(key);
    expect(await active(page)).toBe("i2");
    // The direction changes while the widget is in use.
    await page.evaluate((dir) => {
      document.getElementById("bar")!.dir = dir === "ltr" ? "rtl" : "ltr";
    }, dir);
    await page.keyboard.press(next);
    expect(await active(page)).toBe("i1");
    await page.keyboard.press(previous);
    expect(await active(page)).toBe("i2");
    // A click on an item (or a child of it) makes it the Tab stop.
    await page.locator("#inner").click();
    await page.locator("#before").focus();
    await page.keyboard.press("Tab");
    // Safari and Firefox on macOS do not focus buttons on click; on this platform every browser does.
    expect(await active(page)).toBe("i5");
    expect(errors).toEqual([]);
  });
}

test("roving focus: dynamic items always leave a Tab stop, and the scope restores everything", async ({ page }) => {
  const errors = pageErrors(page);
  await open(page, [CSS.all], TOOLBAR().replace('id="i5"', 'id="i5" tabindex="3"'));
  const before = await tabindexes(page);
  await roving(page, "{ items: '.btn', orientation: 'vertical', wrap: false }");
  const started = await tabindexes(page);
  const step = async (change: string) => {
    await page.evaluate(`{ ${change} }`);
    await page.evaluate(() => Promise.resolve());
    return tabindexes(page);
  };
  const removed = await step('document.getElementById("i1").remove()');
  const inserted = await step(
    'document.getElementById("bar").insertAdjacentHTML("afterbegin", "<button class=btn id=n1>New</button>")',
  );
  const disabled = await step('document.getElementById("i2").disabled = true');
  const hidden = await step(
    'document.getElementById("n1").hidden = true; document.getElementById("n1").style.display = "none"',
  );
  const back = await step(
    'document.getElementById("n1").hidden = false; document.getElementById("n1").style.display = ""',
  );
  await page.locator("#i5").focus();
  await page.keyboard.press("ArrowDown");
  const end = await active(page);
  await page.keyboard.press("ArrowUp");
  const up = await active(page);
  const after = await page.evaluate(() => {
    const w = window as unknown as { scope: { dispose(): void }; moves: string[] };
    w.scope.dispose();
    return w.moves;
  });
  const restored = await tabindexes(page);
  await page.keyboard.press("ArrowUp");
  const still = await active(page);
  const zero = (t: Record<string, string | null>) => Object.keys(t).filter((id) => t[id] === "0");
  expect(zero(started)).toEqual(["i1"]);
  for (const t of [removed, inserted, disabled, hidden, back]) expect(zero(t), JSON.stringify(t)).toHaveLength(1);
  expect(zero(disabled)).not.toEqual(["i2"]);
  expect([end, up]).toEqual(["i5", "i4"]);
  expect(after).toEqual(["i4"]);
  expect(restored).toMatchObject({ i2: before["i2"], i4: before["i4"], i5: "3" });
  expect(still).toBe("i4");
  expect(errors).toEqual([]);
});

test("focus return: the remembered element, a fallback, the nearest ancestor, and never against the user", async ({
  page,
}) => {
  const errors = pageErrors(page);
  await open(
    page,
    [CSS.all],
    `<div id="panel" tabindex="-1"><button id="opener">open</button></div><button id="other">other</button><button id="fallback">f</button>`,
  );
  const result = await page.evaluate(async () => {
    const { rememberFocus } = await import("@abgin/ui/focus");
    const at = () => document.activeElement?.id ?? "";
    const opener = document.getElementById("opener")!;
    const out: Record<string, unknown> = {};
    const temporary = (): HTMLElement => {
      const b = document.createElement("button");
      b.id = "temp";
      document.body.append(b);
      b.focus();
      return b;
    };
    opener.focus();
    let memory = rememberFocus();
    temporary().remove();
    out["restored"] = [memory.restore(), at()];
    // The user moved on: nothing is taken from them.
    memory = rememberFocus();
    document.getElementById("other")!.focus();
    out["kept"] = [memory.restore(), at()];
    out["forced"] = [memory.restore({ force: true }), at()];
    // The remembered element cannot take focus any more.
    memory = rememberFocus();
    temporary();
    (opener as HTMLButtonElement).disabled = true;
    document.getElementById("temp")!.remove();
    out["fallback"] = [memory.restore({ fallback: document.getElementById("fallback") }), at()];
    (document.activeElement as HTMLElement).blur();
    out["ancestor"] = [memory.restore(), at()];
    (document.activeElement as HTMLElement).blur();
    document.getElementById("panel")!.remove();
    out["nothing"] = memory.restore();
    return out;
  });
  expect(result).toEqual({
    restored: [true, "opener"],
    kept: [false, "other"],
    forced: [true, "opener"],
    fallback: [true, "fallback"],
    ancestor: [true, "panel"],
    nothing: false,
  });
  expect(errors).toEqual([]);
});

test("native dialogs need no trap: focus stays inside, Escape closes, focus returns", async ({ page }) => {
  await open(
    page,
    [CSS.all],
    `<button id="open" onclick="document.getElementById('d').showModal()">open</button><button id="outside">x</button>
     <dialog id="d" aria-labelledby="t"><h2 id="t">Title</h2><button class="btn" id="d1">One</button><button class="btn" id="d2">Two</button></dialog>`,
  );
  await page.locator("#open").focus();
  await page.keyboard.press("Enter");
  expect(await active(page)).toBe("d1");
  const seen = new Set<string>();
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press("Tab");
    seen.add(await active(page));
  }
  expect(seen.has("outside")).toBe(false);
  expect(seen.has("open")).toBe(false);
  await page.keyboard.press("Escape");
  expect(await active(page)).toBe("open");
});

test("announcements: created on demand, repeated messages, politeness, direction, and cleanup", async ({ page }) => {
  const errors = pageErrors(page);
  await open(page, [], "<main><p>content</p></main>");
  const result = await page.evaluate(async () => {
    const { createAnnouncer } = await import("@abgin/ui/announce");
    const { createScope } = await import("@abgin/core/lifecycle");
    const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
    const scope = createScope();
    const announcer = createAnnouncer(scope);
    const regions = () =>
      [...document.querySelectorAll("[aria-live]")].map((r) => ({
        role: r.getAttribute("role"),
        live: r.getAttribute("aria-live"),
        text: r.textContent,
        box: [Math.round(r.getBoundingClientRect().width), Math.round(r.getBoundingClientRect().height)],
        direction: getComputedStyle(r).direction,
      }));
    const none = regions().length;
    announcer.announce("Saved");
    const empty = regions();
    await wait(200);
    const saved = regions();
    const changes: string[] = [];
    const observer = new MutationObserver((records) => {
      for (const r of records) changes.push((r.target as Element).textContent);
    });
    observer.observe(document.querySelector("[aria-live]")!, { childList: true });
    announcer.announce("Saved");
    await wait(200);
    announcer.announce("first");
    announcer.announce("second");
    await wait(200);
    announcer.announce("خطا در ذخیره", { assertive: true });
    await wait(200);
    const both = regions();
    announcer.announce("   ");
    announcer.clear();
    await wait(200);
    const cleared = regions().map((r) => r.text);
    // A framework removed the region: the next message still arrives.
    document.querySelector("[aria-live]")!.remove();
    announcer.announce("again");
    await wait(200);
    const again = regions().map((r) => r.text);
    announcer.announce("too late");
    scope.dispose();
    announcer.announce("after");
    await wait(200);
    return {
      none,
      empty,
      saved,
      changes,
      both,
      cleared,
      again,
      after: regions().length,
      overflow: document.documentElement.scrollWidth - innerWidth,
    };
  });
  expect(result.none).toBe(0);
  expect(result.empty).toMatchObject([{ role: "status", live: "polite", text: "" }]);
  expect(result.saved).toMatchObject([{ text: "Saved", box: [1, 1] }]);
  // The same message is announced again, and only the last of several at once.
  expect(result.changes.filter((t) => t === "Saved").length).toBeGreaterThanOrEqual(1);
  expect(result.changes).not.toContain("first");
  expect(result.both).toMatchObject([
    { live: "polite", text: "second", direction: "ltr" },
    { role: "alert", live: "assertive", text: "خطا در ذخیره", direction: "rtl" },
  ]);
  expect(result.cleared).toEqual(["", ""]);
  expect(result.again).toContain("again");
  expect(result.after).toBe(0);
  expect(result.overflow).toBeLessThanOrEqual(0);
  expect(errors).toEqual([]);
});
