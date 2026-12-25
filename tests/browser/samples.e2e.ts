// The two promises of the Look Contract (docs/LOOK_CONTRACT.md, sections 3 and 10), each shown with a sample that exists
// only for this test (tests/samples):
// - a new component gets every style with no style edit: the sample component's parts say their roles in its metadata,
//   and every style reaches them with the same role values as the components already in those roles;
// - a new style needs no component edit: the tiny style fills the roles and names no component, and every component in
//   a role gets its values.
// Both are built here, from the sources as they are, into tests/browser/.generated/samples-<worker>, which is not in git.

import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { SHEETS, SHEET_STYLE } from "./component-sheets.ts";
import { open } from "./helpers.ts";

const ROOT = join(import.meta.dirname, "..", "..");
const SAMPLES = join(ROOT, "tests", "samples");
// One folder for each worker that runs at the same time: browsers run this file side by side, and one build must not
// remove another's while it is read.
const SLOT = `samples-${process.env["TEST_PARALLEL_INDEX"] ?? "0"}`;
const OUT = join(import.meta.dirname, ".generated", SLOT);
const URL = `/tests/browser/.generated/${SLOT}`;
const STYLES = ["standard", "glass", "neumorphism", "clay", "jelly", "skeuo"];
const ROLES = ["container", "bar", "control", "overlay", "item"] as const;
type Role = (typeof ROLES)[number];

test.describe.configure({ mode: "serial" });
test.setTimeout(120_000);

test.beforeAll(async () => {
  // @abgin/css with the sample component beside its own, then every style, the tiny one too, on that build.
  process.env["ABGIN_EXTRA_COMPONENTS"] = join(SAMPLES, "components");
  try {
    const { buildCss } = await import("../../packages/css/scripts/build.ts");
    rmSync(OUT, { recursive: true, force: true });
    for (const [name, code] of buildCss().files) {
      mkdirSync(dirname(join(OUT, "css", name)), { recursive: true });
      writeFileSync(join(OUT, "css", name), code);
    }
  } finally {
    delete process.env["ABGIN_EXTRA_COMPONENTS"];
  }
  execFileSync(process.execPath, [join(ROOT, "packages", "styles", "scripts", "build.ts")], {
    env: {
      ...process.env,
      ABGIN_EXTRA_COMPONENTS: join(SAMPLES, "components"),
      ABGIN_CSS_DIST: join(OUT, "css"),
      ABGIN_STYLES_DIST: join(OUT, "styles"),
      ABGIN_EXTRA_STYLES: join(SAMPLES, "styles"),
    },
    stdio: "pipe",
  });
});

/** What a part looks like: the properties its role's slots end in. */
const PAINT = ["background-color", "background-image", "box-shadow", "border-top-color", "border-top-left-radius"];

/** The id of each part of the sample, by role, and its class. */
const PART: Record<Role, string> = {
  container: "sample",
  bar: "sample-bar",
  control: "sample-action",
  overlay: "sample-pop",
  item: "sample-row",
};

/** A :not(...) in a selector, with brackets inside it: a part named there is one the rule leaves out, not one it is for. */
const LEFT_OUT = /:not\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\)/g;

/**
 * What a style says for a role, where the build put the sample's part: the slots its rules for the role declare
 * (`--ab-control-depth`), or, with `drawn`, the real properties they set (Clay's sheen, Jelly's blur).
 */
const slotsOf = (css: string, role: Role, drawn = false): string[] => [
  ...new Set(
    [...css.matchAll(/([^{}]*)\{([^{}]*)\}/g)]
      .filter(([, head = ""]) => new RegExp(`\\.${PART[role]}(?![\\w-])`).test(head.replace(LEFT_OUT, "")))
      .flatMap(([, , body = ""]) =>
        [...body.matchAll(drawn ? /(?:^|;)\s*([a-z][\w-]*)\s*:/g : /(--ab-[\w-]+)\s*:/g)].map((m) => m[1]!),
      ),
  ),
];

async function read(page: Page, selector: string, names: readonly string[]): Promise<Record<string, string>> {
  return page
    .locator(selector)
    .evaluate(
      (element, names) =>
        Object.fromEntries(names.map((n) => [n, getComputedStyle(element).getPropertyValue(n).trim()])),
      names,
    );
}

// One part of each role, and a component already in that role to measure it against, each where the other is: none of
// them inside a bar, where Glass doesn't stack glass on glass. The sample row is chosen, as the item role's slots are
// for the chosen one.
const SAMPLE = `<section class="sample" id="container"><div class="sample-row" id="item" aria-current="true">Inbox</div></section>
  <div class="sample-bar" id="bar">Library</div>
  <button type="button" class="sample-action" id="control">Save</button>
  <div class="sample-pop" id="overlay">Saved</div>`;
const REFERENCES: Record<Role, string> = {
  container: `<div class="card" id="ref-container">Card</div>`,
  bar: `<nav class="navbar" id="ref-bar">Library</nav>`,
  control: `<button type="button" class="btn" id="ref-control">Save</button>`,
  overlay: `<div class="toast" id="ref-overlay">Saved</div>`,
  item: `<ul class="menu"><li><a class="menu-item" id="ref-item" href="#" aria-current="page">Inbox</a></li></ul>`,
};
const COMPONENT_OF: Record<Role, string> = {
  container: "card",
  bar: "navbar",
  control: "button",
  overlay: "toast",
  item: "menu",
};

for (const theme of ["light", "dark"])
  test(`a new component gets every style with no style edit, ${theme}`, async ({ page }) => {
    const css = (style: string): string[] => [
      `${URL}/css/standard.css`,
      `${URL}/css/components/toast.css`,
      `${URL}/css/components/menu.css`,
      ...(style === "standard" ? [] : [`${URL}/styles/${style}.css`]),
    ];
    const markup = (style: string): string =>
      `<div data-style="${style}" data-theme="${theme}" style="padding: 2rem">${SAMPLE}${Object.values(REFERENCES).join("")}</div>`;
    const standard: Record<string, Record<string, string>> = {};
    await open(page, css("standard"), markup("standard"));
    for (const role of ROLES) {
      standard[role] = await read(page, `#${role}`, PAINT);
      standard[`ref-${role}`] = await read(page, `#ref-${role}`, PAINT);
    }

    const missed = new Map<string, string>();
    for (const style of STYLES.slice(1)) {
      const text = readFileSync(join(OUT, "styles", `${style}.css`), "utf8");
      await open(page, css(style), markup(style));
      for (const role of ROLES) {
        // What the style says for the role, except what it says again for the reference alone, in a patch of its own.
        let patch = "";
        try {
          patch = readFileSync(join(OUT, "styles", style, `${COMPONENT_OF[role]}.css`), "utf8");
        } catch {
          // The style has no patch for it.
        }
        const slots = slotsOf(text, role).filter((n) => !patch.includes(`${n}:`));
        const sample = await read(page, `#${role}`, slots);
        const reference = await read(page, `#ref-${role}`, slots);
        // A value is worked out on the part itself, from what the part says of itself (its fill, its color, on or off),
        // so it may differ from the reference's; it must be there.
        const unset = slots.filter((n) => reference[n] !== "" && sample[n] === "");
        if (unset.length)
          missed.set(
            `${style} ${role}`,
            `its ${role} slots don't reach it as they reach .${COMPONENT_OF[role]}: ${unset.join(", ")}`,
          );
        // What the style draws on the role itself, the sample has as the component already in the role has it.
        const drawn = slotsOf(text, role, true).filter((n) => !new RegExp(`(^|[;{\\s])${n}\\s*:`).test(patch));
        const ours = await read(page, `#${role}`, drawn);
        const theirs = await read(page, `#ref-${role}`, drawn);
        const unlike = drawn.filter((n) => ours[n] !== theirs[n]);
        if (unlike.length)
          missed.set(`${style} ${role} drawn`, `it draws ${unlike.join(", ")} unlike .${COMPONENT_OF[role]}`);
        // And the style shows on the sample wherever it shows on the component already in the role. (Glass leaves
        // containers as they are in Standard: the content layer is opaque.)
        const changed = (id: string): Promise<boolean> =>
          read(page, `#${id}`, PAINT).then((paint) => JSON.stringify(paint) !== JSON.stringify(standard[id]));
        if ((await changed(`ref-${role}`)) && !(await changed(role)))
          missed.set(`${style} ${role}`, `its ${role} keeps Standard's look`);
      }
    }
    // Every style reaches every part of the sample, in every role.
    expect(Object.fromEntries(missed)).toEqual({});
  });

test("a new style needs no component edit: every component in a role gets the tiny style's values", async ({
  page,
}) => {
  const pack = (
    JSON.parse(readFileSync(join(OUT, "styles", "styles.json"), "utf8")) as {
      designs: Record<string, { patches: Record<string, string> }>;
    }
  ).designs["tiny"];
  expect(pack?.patches).toEqual({});
  const roles = (
    JSON.parse(readFileSync(join(OUT, "css", "roles.json"), "utf8")) as {
      roles: { selector: string; role: string }[];
    }
  ).roles;
  const html = `${SHEET_STYLE(true, "[data-sheet]")}${Object.values(SHEETS)
    .map((sheet) => `<div data-sheet data-style="tiny" data-theme="light">${sheet}</div>`)
    .join("")}`;
  await open(page, [`${URL}/css/standard.css`, `${URL}/styles/tiny.css`], html);
  const found = await page.evaluate((roles) => {
    const out: { selector: string; role: string; values: Record<string, string> }[] = [];
    for (const { selector, role } of roles)
      for (const element of document.querySelectorAll(`[data-sheet] ${selector}`)) {
        const style = getComputedStyle(element);
        out.push({
          selector,
          role,
          values: Object.fromEntries(
            ["--ab-control-radius", "--ab-item-chosen-depth", "--ab-container-edge-color"].map((n) => [
              n,
              style.getPropertyValue(n).trim(),
            ]),
          ),
        });
      }
    return out;
  }, roles);
  // The sheets have components of every role the tiny style fills, and more than one of each; each one found gets its role's values.
  const reached = new Map<string, Set<string>>();
  for (const { selector, role } of found) reached.set(role, (reached.get(role) ?? new Set()).add(selector));
  for (const role of ["control", "container", "bar", "item"])
    expect(reached.get(role)?.size ?? 0, role).toBeGreaterThan(1);
  for (const { selector, role, values } of found) {
    if (role === "control") expect(values["--ab-control-radius"], selector).toBe("0");
    if (role === "item") expect(values["--ab-item-chosen-depth"], selector).toMatch(/^inset 0 0 0 2px /);
    if (role === "container") expect(values["--ab-container-edge-color"], selector).not.toBe("");
  }
  // And the components draw with them: a button has the tiny style's square corners.
  expect(
    await page
      .locator("[data-sheet] .btn")
      .first()
      .evaluate((b) => getComputedStyle(b).borderTopLeftRadius),
  ).toBe("0px");
});
