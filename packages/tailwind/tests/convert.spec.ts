// The converter of @abgin/tailwind (scripts/convert.ts): parsing, specificity, the class Tailwind registers a rule under,
// and cascade levels.

import { describe, expect, it } from "vitest";
import {
  canMeet,
  cascadeLevels,
  parseCss,
  parseSelector,
  propertyGroup,
  specificity,
  splitList,
  subject,
  writeSelector,
  type Rule,
} from "../scripts/convert.ts";

const options = { prefix: "", attributes: ["data-theme"] };

describe("selectors", () => {
  it("computes specificity like the browsers", () => {
    expect(specificity(parseSelector(".btn"))).toEqual([0, 1, 0]);
    expect(specificity(parseSelector(".btn:where(.btn-square, .btn-circle) > *"))).toEqual([0, 1, 0]);
    expect(specificity(parseSelector(":is(.a, #b) p::before"))).toEqual([1, 0, 2]);
    expect(specificity(parseSelector(":not(:not(.x))"))).toEqual([0, 1, 0]);
    expect(specificity(parseSelector("li:nth-child(2n of .item)"))).toEqual([0, 2, 1]);
    expect(specificity(parseSelector(".a:after"))).toEqual([0, 1, 1]);
    expect(specificity(parseSelector(":root [data-x]"))).toEqual([0, 2, 0]);
  });

  it("hides every class but the key from Tailwind, without changing what matches", () => {
    const selector = parseSelector(".join > .btn:where(.btn-sm, [data-x])");
    const key = selector.find((p) => p.kind === "class" && p.name === "btn") ?? null;
    expect(writeSelector(selector, { ...options, key })).toBe(
      ":not(:not(.join)) > .btn:where(:not(:not(.btn-sm)), [data-x])",
    );
    expect(writeSelector(parseSelector(".a:not(.b)"), { ...options, key: null })).toBe(":not(:not(.a)):not(.b)");
  });

  it("applies the prefix to classes and configuration attributes", () => {
    const prefixed = { prefix: "ab-", attributes: ["data-theme"] };
    expect(writeSelector(parseSelector('[data-theme="dark"] .btn'), prefixed)).toBe('[data-ab-theme="dark"] .ab-btn');
    expect(writeSelector(parseSelector("[data-other]:is(.x)"), prefixed)).toBe("[data-other]:is(.ab-x)");
    expect(splitList(':is(.a, .b), [x=","]')).toEqual([":is(.a, .b)", '[x=","]']);
  });

  it("describes the subject of a selector", () => {
    expect(subject(parseSelector(".card > svg.icon::before"))).toEqual({
      classes: ["icon"],
      element: "svg",
      pseudoElement: "::before",
    });
  });
});

describe("cascade levels", () => {
  const rule = (order: number, properties: string[], extra: Partial<Rule> = {}): Rule => ({
    layer: 0,
    group: "button",
    key: `k${String(order)}`,
    order,
    specificity: [0, 1, 0],
    subject: { classes: [], element: null, pseudoElement: null },
    properties,
    ...extra,
  });
  const none = new Map<string, string>();

  it("raises a later rule of the same specificity above an earlier one it overrides", () => {
    expect(cascadeLevels([rule(0, ["color"]), rule(1, ["color"])], none)).toEqual([0, 1]);
    expect(cascadeLevels([rule(0, ["padding"]), rule(1, ["padding-inline"])], none)).toEqual([0, 1]);
    expect(cascadeLevels([rule(0, ["color"]), rule(1, ["margin"])], none)).toEqual([0, 0]);
  });

  it("needs no level where specificity, the order of one class, or exclusive classes decide", () => {
    expect(cascadeLevels([rule(0, ["color"], { specificity: [0, 2, 0] }), rule(1, ["color"])], none)).toEqual([0, 0]);
    expect(cascadeLevels([rule(0, ["color"], { key: "btn" }), rule(1, ["color"], { key: "btn" })], none)).toEqual([
      0, 0,
    ]);
    const sizes = new Map([
      ["btn-sm", "button:size"],
      ["btn-lg", "button:size"],
    ]);
    const sm = rule(0, ["height"], { subject: { classes: ["btn-sm"], element: null, pseudoElement: null } });
    const lg = rule(1, ["height"], { subject: { classes: ["btn-lg"], element: null, pseudoElement: null } });
    expect(canMeet(sm.subject, lg.subject, sizes)).toBe(false);
    expect(cascadeLevels([sm, lg], sizes)).toEqual([0, 0]);
  });

  it("keeps a later cascade layer above an earlier one, even with less specificity", () => {
    const standard = rule(0, ["color"], { specificity: [0, 2, 0] });
    const glass = rule(1, ["color"], { layer: 1 });
    expect(cascadeLevels([standard, glass], none)).toEqual([0, 1]);
  });

  it("groups shorthands with their longhands", () => {
    expect(propertyGroup("border-inline-start-color")).toBe(propertyGroup("border"));
    expect(propertyGroup("row-gap")).toBe(propertyGroup("gap"));
    expect(propertyGroup("--ab-x")).not.toBe(propertyGroup("--ab-y"));
  });
});

describe("parseCss", () => {
  it("reads layers, conditions, rules, and definitions", () => {
    const nodes = parseCss(
      '@layer a, b;\n@layer a { @media (x) { .p, .q { color: red; --s: "a;b" } } }\n@property --z { syntax: "*"; inherits: false; }',
    );
    expect(nodes.map((n) => n.type)).toEqual(["statement", "at", "at"]);
    const layer = nodes[1];
    expect(layer?.type === "at" && layer.children[0]?.type === "at" && layer.children[0].children[0]).toEqual({
      type: "rule",
      selector: ".p, .q",
      declarations: [
        ["color", "red"],
        ["--s", '"a;b"'],
      ],
    });
  });
});
