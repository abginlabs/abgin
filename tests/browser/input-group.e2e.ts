// Input group (docs/components/input-group.md): a box that is an input, around one plain control, with what belongs in it;
// what @abgin/ui/input-group and @abgin/ui/input-rules add; and the errors of a field that show by themselves
// (docs/components/field.md, @abgin/ui/field).

import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { CSS, open, pageErrors } from "./helpers.ts";

const SHEETS = [
  CSS.all,
  "/packages/css/dist/components/input-group.css",
  "/packages/styles/dist/glass/input-group.css",
];
const STYLES = ["neumorphism", "clay", "jelly", "skeuo"];

const group = (id: string, inside: string, attributes = ""): string =>
  `<div class="input input-group" id="${id}" ${attributes}>${inside}</div>`;
const button = (kind: string): string =>
  `<button type="button" class="input-${kind}" id="${kind}" aria-label="${kind}"></button>`;

/** Mounts everything on the page that has a script. */
const mount = (page: Page): Promise<void> =>
  page.evaluate(async () => {
    const [{ inputGroup }, { inputRules }, { field }] = await Promise.all([
      import("@abgin/ui/input-group"),
      import("@abgin/ui/input-rules"),
      import("@abgin/ui/field"),
    ]);
    for (const [behavior, cls] of [
      [inputGroup, "input-group"],
      [inputRules, "input-rules"],
      [field, "field-validate"],
    ] as const)
      for (const element of document.querySelectorAll<HTMLElement>(`.${cls}`)) behavior.mount(element);
  });
const styleOf = (locator: Locator, name: string, pseudo?: string): Promise<string> =>
  locator.evaluate((el, [property, part]) => getComputedStyle(el, part).getPropertyValue(property!), [name, pseudo]);

test("one border and one ring go around everything in the field", async ({ page }) => {
  await open(
    page,
    SHEETS,
    group(
      "box",
      '<span class="input-addon">https://</span><input id="site" aria-label="Site"><span id="end">.dev</span>',
    ),
  );
  const [box, control] = [page.locator("#box"), page.locator("#site")];
  expect(await styleOf(control, "border-top-width")).toBe("0px");
  expect(await styleOf(box, "border-top-width")).not.toBe("0px");
  expect(await styleOf(box, "outline-style")).toBe("none");
  await control.focus();
  expect(await styleOf(box, "outline-style")).toBe("solid");
  expect(await styleOf(control, "outline-style")).toBe("none");
  // As high as a plain input, whatever is in it.
  const heights = await page.evaluate(() => {
    const plain = document.createElement("input");
    plain.className = "input";
    document.body.append(plain);
    return [document.getElementById("box")!.offsetHeight, plain.offsetHeight];
  });
  expect(heights[0]).toBe(heights[1]);
});

for (const dir of ["ltr", "rtl"])
  test(`what stands before the control is at the start, and the rest at the end, ${dir}`, async ({ page }) => {
    await open(
      page,
      SHEETS,
      `<div dir="${dir}">${group("box", '<span id="a" class="input-addon">+49</span><input id="b" aria-label="x"><span id="c">kg</span><button type="button" class="btn" id="d">Go</button>')}</div>`,
    );
    const x = await page
      .locator("#a, #b, #c, #d")
      .evaluateAll((all) => all.map((el) => el.getBoundingClientRect().left));
    expect(x).toEqual([...x].sort((a, b) => (dir === "ltr" ? a - b : b - a)));
    // The button keeps the same distance to the border at the top, at the bottom and at the end.
    const gaps = await page.evaluate((direction) => {
      const [box, go] = ["box", "d"].map((id) => document.getElementById(id)!.getBoundingClientRect());
      return [
        go!.top - box!.top,
        box!.bottom - go!.bottom,
        direction === "ltr" ? box!.right - go!.right : go!.left - box!.left,
      ];
    }, dir);
    expect(Math.max(...gaps) - Math.min(...gaps)).toBeLessThan(1);
  });

test("the box shows the states of the control in it", async ({ page }) => {
  await open(
    page,
    SHEETS,
    ["", "readonly", "disabled", 'aria-invalid="true"']
      .map((state, i) => group(`g${String(i)}`, `<input aria-label="x" value="x" ${state}>`))
      .join("") +
      group("busy", '<input aria-label="x">', 'aria-busy="true"') +
      group("valid", '<input aria-label="x">', 'data-state="valid"'),
  );
  expect(await styleOf(page.locator("#g1"), "border-top-style")).toBe("dashed");
  expect(await styleOf(page.locator("#g2"), "cursor")).toBe("not-allowed");
  const colors = await page
    .locator("#g0, #g3, #valid")
    .evaluateAll((all) => all.map((el) => getComputedStyle(el).borderTopColor));
  expect(new Set(colors).size).toBe(3);
  expect(await styleOf(page.locator("#g0"), "display", "::after")).toBe("none");
  expect(await styleOf(page.locator("#valid"), "display", "::after")).toBe("block");
  expect(await styleOf(page.locator("#busy"), "animation-name", "::after")).toBe("ab-spin");
});

test("without the script the buttons that need it don't show", async ({ page }) => {
  await open(page, SHEETS, group("box", `<input type="password" aria-label="x">${button("reveal")}`));
  await expect(page.locator("#reveal")).toBeHidden();
  await mount(page);
  await expect(page.locator("#reveal")).toBeVisible();
});

test("a password shows and hides, keeps the caret, and is hidden when the form is sent", async ({ page }) => {
  await open(
    page,
    SHEETS,
    `<form id="form">${group("box", `<input id="pass" type="password" aria-label="x" value="secret">${button("reveal")}`)}</form>`,
  );
  await mount(page);
  const [pass, reveal] = [page.locator("#pass"), page.locator("#reveal")];
  await pass.evaluate((el: HTMLInputElement) => {
    el.focus();
    el.setSelectionRange(2, 2);
  });
  // A click that leaves the focus where it is, as in Safari.
  await reveal.evaluate((el: HTMLElement) => {
    el.click();
  });
  await expect(pass).toHaveAttribute("type", "text");
  await expect(reveal).toHaveAttribute("aria-pressed", "true");
  expect(await pass.evaluate((el: HTMLInputElement) => el.selectionStart)).toBe(2);
  await page.locator("#form").evaluate((form: HTMLFormElement) => {
    form.addEventListener("submit", (event) => {
      event.preventDefault();
    });
    form.requestSubmit();
  });
  await expect(pass).toHaveAttribute("type", "password");
  await expect(reveal).toHaveAttribute("aria-pressed", "false");
});

test("the buttons stay when a server draws the form anew", async ({ page }) => {
  const inside = `<input id="pass" type="password" maxlength="20" aria-label="x" value="secret">${button("reveal")}`;
  await open(page, SHEETS, group("box", `${inside}<span class="input-count" id="count"></span>`));
  await mount(page);
  // As a Livewire morph does it: the same elements, with what its HTML has and nothing else.
  await page.evaluate(() => {
    document.getElementById("box")!.removeAttribute("data-abgin-input-group");
    document.getElementById("reveal")!.removeAttribute("aria-pressed");
    document.getElementById("count")!.textContent = "";
  });
  await expect(page.locator("#reveal")).toBeVisible();
  await expect(page.locator("#reveal")).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator("#count")).toHaveText("6 / 20");
});

test("clear empties the field as typing would, and shows only while there is text", async ({ page }) => {
  await open(page, SHEETS, group("box", `<input id="city" aria-label="x" value="Shiraz">${button("clear")}`));
  await mount(page);
  await page.evaluate(() => {
    const seen: string[] = [];
    Object.assign(window, { seen });
    for (const type of ["input", "change"])
      document.addEventListener(type, () => {
        seen.push(type);
      });
  });
  await page.locator("#clear").click();
  await expect(page.locator("#city")).toHaveValue("");
  await expect(page.locator("#city")).toBeFocused();
  await expect(page.locator("#clear")).toBeHidden();
  expect(await page.evaluate(() => (window as unknown as { seen: string[] }).seen)).toEqual(["input", "change"]);
  await page.keyboard.type("Y");
  await expect(page.locator("#clear")).toBeVisible();
  // Nothing to clear in a field people can only read.
  await page.locator("#city").evaluate((el) => {
    el.toggleAttribute("readonly");
  });
  await expect(page.locator("#clear")).toBeHidden();
});

test("copy copies, says so, and marks the text where copying isn't allowed", async ({ page }) => {
  await open(page, SHEETS, group("box", `<input id="key" aria-label="x" value="ab_7f3k" readonly>${button("copy")}`));
  await page.evaluate(() => {
    const written: string[] = [];
    Object.assign(window, { written });
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: (text: string) =>
          written.length ? Promise.reject(new Error("no")) : Promise.resolve(void written.push(text)),
      },
    });
  });
  await mount(page);
  await page.locator("#copy").click();
  await expect(page.locator("#copy")).toHaveAttribute("data-copied", "");
  await expect(page.locator("[aria-live]").first()).toHaveText("Copied.");
  expect(await page.evaluate(() => (window as unknown as { written: string[] }).written)).toEqual(["ab_7f3k"]);
  await expect(page.locator("#copy")).not.toHaveAttribute("data-copied", "");
  await page.locator("#copy").click();
  await expect
    .poll(() =>
      page.locator("#key").evaluate((el: HTMLInputElement) => (el.selectionEnd ?? 0) - (el.selectionStart ?? 0)),
    )
    .toBe(7);
});

test("the counter follows, warns near the end, and speaks the language of the page", async ({ page }) => {
  await open(
    page,
    SHEETS,
    `<div lang="fa">${group("box", '<input id="name" aria-label="x" maxlength="20" value="abc"><span class="input-count" id="count"></span>')}</div>`,
  );
  await mount(page);
  const count = page.locator("#count");
  await expect(count).toHaveText("3 / 20");
  await expect(count).not.toHaveAttribute("data-left");
  await page.locator("#name").fill("x".repeat(18));
  await expect(count).toHaveAttribute("data-left", "2");
  await page.locator("#name").fill("x".repeat(20));
  await expect(count).toHaveAttribute("data-left", "0");
});

test("a textarea grows with its text up to its most rows, and gets small again", async ({ page }) => {
  await open(
    page,
    SHEETS,
    `<div class="input input-group input-group-grow" id="box" style="--ab-input-group-max-rows: 5"><textarea id="note" aria-label="x"></textarea></div>`,
  );
  await mount(page);
  const height = (): Promise<number> => page.locator("#note").evaluate((el) => el.clientHeight);
  const start = await height();
  await page.locator("#note").fill("1\n2\n3\n4");
  const four = await height();
  expect(four).toBeGreaterThan(start * 1.5);
  await page.locator("#note").fill("1\n2\n3\n4\n5\n6\n7\n8\n9");
  expect(await height()).toBeLessThan(four * 1.5);
  await page.locator("#note").fill("");
  expect(await height()).toBe(start);
});

test("a press on an icon or a unit puts the caret in the field", async ({ page }) => {
  await open(
    page,
    SHEETS,
    `<main tabindex="-1">${group("box", '<span id="unit">$</span><input id="price" aria-label="x">')}</main>`,
  );
  await mount(page);
  await page.locator("#unit").click();
  await expect(page.locator("#price")).toBeFocused();
});

test("the label inside moves up while there is text or the focus", async ({ page }) => {
  await open(
    page,
    SHEETS,
    group(
      "box",
      '<label class="input-float"><span id="label">Full name</span><input id="name" placeholder=" "></label>',
    ) + "<style>* { transition: none !important }</style>",
  );
  const [label, name] = [page.locator("#label"), page.locator("#name")];
  expect(["none", "1"]).toContain(await styleOf(label, "scale"));
  await name.focus();
  expect(await styleOf(label, "scale")).toBe("0.8");
  await name.fill("Mina");
  await name.blur();
  expect(await styleOf(label, "scale")).toBe("0.8");
  await expect(page.getByLabel("Full name")).toHaveValue("Mina");
});

test("each rule of a password gets its check, and the progress fills up", async ({ page }) => {
  await open(
    page,
    SHEETS,
    `<div class="field">${group("box", '<input id="pass" type="password" aria-label="x">')}
     <ul class="input-rules" id="rules"><li data-pattern=".{8}">8 letters</li><li data-pattern="\\d">A number</li>
     <li data-pattern="\\p{Lu}">A capital</li></ul></div>`,
  );
  await mount(page);
  const rules = page.locator("#rules");
  const met = (): Promise<boolean[]> =>
    rules.locator("li").evaluateAll((all) => all.map((el) => el.dataset["met"] !== undefined));
  // The bar is a real progress, before the list: named, and how many rules are met.
  const bar = page.getByRole("progressbar", { name: "Strength" });
  expect(await bar.evaluate((el) => el.nextElementSibling?.id)).toBe("rules");
  expect(await met()).toEqual([false, false, false]);
  await expect(rules).toHaveAttribute("data-level", "weak");
  await expect(bar).toHaveClass(/\bprogress-error\b/);
  expect(await bar.evaluate((el: HTMLProgressElement) => [el.value, el.max])).toEqual([0, 3]);
  await page.locator("#pass").fill("É7");
  expect(await met()).toEqual([false, true, true]);
  await expect(rules).toHaveAttribute("data-level", "fair");
  await expect(bar).toHaveClass(/\bprogress-warning\b/);
  await expect(bar).toHaveAttribute("aria-valuetext", "2 / 3");
  await page.locator("#pass").fill("École-77");
  await expect(rules).toHaveAttribute("data-level", "strong");
  await expect(bar).toHaveClass(/\bprogress-success\b/);
  await expect(bar).not.toHaveClass(/\bprogress-warning\b/);
  await page.locator("#pass").fill("");
  expect(await met()).toEqual([false, false, false]);
});

const VALIDATE = `<form id="form" novalidate><div class="field field-validate" data-required="Enter your email." data-type="No email yet.">
    <label class="field-label" for="mail">Email</label><input class="input" id="mail" type="email" required aria-describedby="hint">
    <p class="field-hint" id="hint">We write once a month.</p><p class="field-error" id="error"></p></div>
  <div class="field field-validate"><label class="field-label" for="age">Age</label>
    <div class="input input-group"><input id="age" required></div><p class="field-error" id="age-error">Say how old you are.</p></div></form>`;

test("an error shows after leaving, not while typing, and goes as soon as the value is right", async ({ page }) => {
  await open(page, SHEETS, VALIDATE);
  await mount(page);
  const [mail, error] = [page.locator("#mail"), page.locator("#error")];
  await expect(error).toBeHidden();
  await mail.pressSequentially("mina");
  await expect(error).toBeHidden();
  await mail.blur();
  await expect(error).toHaveText("No email yet.");
  await expect(error).toBeVisible();
  await expect(mail).toHaveAttribute("aria-describedby", "hint error");
  await expect(mail).toHaveAttribute("aria-invalid", "true");
  await mail.fill("mina@example.com");
  await expect(error).toBeHidden();
  await expect(mail).toHaveAttribute("aria-describedby", "hint");
});

test("a form that is sent shows every error, and the first wrong field gets the focus", async ({ page }) => {
  await open(page, SHEETS, VALIDATE);
  await mount(page);
  await page.locator("#form").evaluate((form: HTMLFormElement) => form.reportValidity());
  await expect(page.locator("#error")).toHaveText("Enter your email.");
  await expect(page.locator("#age-error")).toHaveText("Say how old you are.");
  await expect(page.locator("#mail")).toBeFocused();
  // An answer from a server.
  await page.locator("#mail").fill("mina@example.com");
  await page.locator("#mail").evaluate((el: HTMLInputElement) => {
    el.setCustomValidity("Someone has this one.");
    el.reportValidity();
  });
  await expect(page.locator("#error")).toHaveText("Someone has this one.");
  await page.locator("#form").evaluate((form: HTMLFormElement) => {
    form.reset();
  });
  await expect(page.locator("#error")).toBeHidden();
  await expect(page.locator("#age-error")).toBeHidden();
});

test("the hint under a field starts where its text starts", async ({ page }) => {
  await open(
    page,
    SHEETS,
    `<div class="field"><input class="input" aria-label="x"><p class="field-hint" id="plain">Hint</p></div>
     <div class="field">${group("box", '<input aria-label="x">')}<p class="field-hint" id="grouped">Hint</p></div>`,
  );
  const edges = await page
    .locator("#plain, #grouped")
    .evaluateAll((all) => all.map((el) => getComputedStyle(el).paddingInlineStart));
  expect(edges[0]).not.toBe("0px");
  expect(edges[1]).toBe(edges[0]);
});

test("without the script an error with a text shows and hides by itself", async ({ page }) => {
  await open(page, SHEETS, VALIDATE);
  await expect(page.locator("#age-error")).toBeHidden();
  await page.locator("#age").evaluate((el) => {
    el.setAttribute("aria-invalid", "true");
  });
  await expect(page.locator("#age-error")).toBeVisible();
});

test("unmounting leaves a plain field", async ({ page }) => {
  const errors = pageErrors(page);
  await open(
    page,
    SHEETS,
    group("box", `<input id="pass" type="password" aria-label="x" value="x">${button("reveal")}`),
  );
  await mount(page);
  await page.locator("#reveal").click();
  await page.evaluate(async () => {
    const { inputGroup } = await import("@abgin/ui/input-group");
    inputGroup.unmount(document.getElementById("box")!);
  });
  await expect(page.locator("#pass")).toHaveAttribute("type", "password");
  await expect(page.locator("#reveal")).toBeHidden();
  expect(errors).toEqual([]);
});

const EVERYTHING = `<main style="display: grid; gap: 16px; padding: 16px">
  <div class="field"><label class="field-label" for="a">Site <span class="field-optional">Optional</span></label>
    ${group("one", `<span class="input-addon">https://</span><input id="a" value="abgin.dev"><button type="button" class="btn">Go</button>`)}</div>
  ${group("two", `<label class="input-float"><span>Password</span><input type="password" value="secret" placeholder=" "></label>${button("reveal")}`)}
  <div class="field"><label class="field-label" for="b">New password</label>${group("three", '<input id="b" value="Aa1" type="password">')}
    <ul class="input-rules"><li data-pattern=".{8}">8 letters</li><li data-pattern="\\d">A number</li></ul></div>
  <div class="field field-validate"><label class="field-label" for="c">Name</label>${group("four", '<input id="c" aria-invalid="true" value="x"><span>.dev</span>')}
    <p class="field-error">Someone has this one.</p></div>
  <div class="input input-group input-group-grow"><textarea aria-label="Note" maxlength="10">123456789</textarea>
    <div class="input-bar"><span class="input-count"></span></div></div></main>`;

for (const design of ["standard", "glass", ...STYLES])
  for (const theme of ["light", "dark"])
    test(`it passes axe and stays one box in ${design}, ${theme}`, async ({ page }) => {
      const sheets = STYLES.includes(design) ? [...SHEETS, `/packages/styles/dist/${design}.css`] : SHEETS;
      await open(page, sheets, EVERYTHING);
      await page.locator("html").evaluate(
        (el, [d, t]) => {
          el.setAttribute("data-style", d!);
          el.setAttribute("data-theme", t!);
        },
        [design, theme],
      );
      await mount(page);
      // The colors fade when the theme changes.
      await page.waitForFunction(() => document.getAnimations().every((each) => each.playState === "finished"));
      const results = await new AxeBuilder({ page }).include("main").analyze();
      expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(" ")}`)).toEqual([]);
      // A wrong field has the full line of the error color, in every style.
      const lines = await page
        .locator("#one, #four")
        .evaluateAll((all) => all.map((el) => getComputedStyle(el).borderTopColor));
      expect(lines[0]).not.toBe(lines[1]);
    });
