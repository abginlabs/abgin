// The lint of the style files (scripts/special.ts): a real property a style sets on a component fails the build unless
// the style lists it as a special case, with why.

import { describe, expect, it } from "vitest";
import { checkSpecial, rawProperties, unusedCases } from "../scripts/special.ts";

const css = `@layer abgin.design {
  /* box-shadow: a comment is no property */
  @property --x { syntax: "<number>"; inherits: false; initial-value: 0; }
  @keyframes k { to { opacity: 1; } }
  [data-style="puffy"] .badge {
    --ab-badge-fill: red;
    &::before { content: ""; inline-size: 1em; }
  }
  @media (forced-colors: active) { [data-style="puffy"] .badge::before { display: none; } }
}`;

describe("the style lint", () => {
  it("finds the real properties on elements, not slots, comments, @property or keyframes", () => {
    expect(rawProperties(css).map((r) => r.property)).toEqual(["content", "inline-size", "display"]);
  });

  it("fails on a property the list doesn't name, and on one the list names that the file no longer sets", () => {
    const listed = { badge: { why: "A dot before the label.", properties: ["content", "inline-size", "display"] } };
    expect(checkSpecial("puffy/patches/badge.css", "badge", css, listed)).toEqual([]);
    expect(checkSpecial("puffy/patches/badge.css", "badge", css, {})).toHaveLength(3);
    const more = { badge: { why: "A dot.", properties: ["content", "inline-size", "display", "box-shadow"] } };
    expect(checkSpecial("puffy/patches/badge.css", "badge", css, more)).toEqual([
      'puffy/patches/badge.css: its special case "badge" lists box-shadow, which it no longer sets',
    ]);
    const silent = { badge: { why: " ", properties: ["content", "inline-size", "display"] } };
    expect(checkSpecial("puffy/patches/badge.css", "badge", css, silent)).toHaveLength(1);
  });

  it("fails on a case for a file the style doesn't have", () => {
    expect(unusedCases("puffy", { card: { why: "x", properties: [] } }, new Set(["base"]))).toHaveLength(1);
  });
});
