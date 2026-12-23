// The lint of the style files (scripts/special.ts): a real property a style sets on a component fails the build unless
// the style lists it as a special case, with why.

import { describe, expect, it } from "vitest";
import { checkLayers, checkPseudo, checkSpecial, rawProperties, unusedCases, type Parts } from "../scripts/special.ts";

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

  it("lets a style draw on the pseudo-element a part leaves free, and on its own only when the list says so", () => {
    // The knob draws with its ::before; the badge with neither.
    const parts: Parts = { known: new Set(["knob", "badge"]), free: new Map([["knob", ["after"]]]) };
    const knob = `[data-style="puffy"] .knob {
      --ab-knob-fill: red;
      &::before { --ab-knob-cap: blue; }
      &::after { content: ""; mask: none; }
    }`;
    const layers = new Map<string, Set<"before" | "after">>();
    // A slot on the component's own ::before is a value, and ::after is free.
    expect(checkPseudo("puffy/patches/knob.css", "knob", knob, parts, {}, layers)).toEqual([]);
    expect(layers.get("knob")).toEqual(new Set(["after"]));

    const cap = `[data-style="puffy"] :where(.knob, .badge)::before { background: red; }`;
    expect(checkPseudo("puffy/patches/knob.css", "knob", cap, parts, {}, new Map())).toEqual([
      "puffy/patches/knob.css: draws on .knob::before, which the component draws with (components.json leaves ::after free). Use a free one, or list it in `own` of the special case (knob), with why",
    ]);
    const listed = { knob: { why: "The cap.", properties: ["background"], own: ["knob::before"] } };
    expect(checkPseudo("puffy/patches/knob.css", "knob", cap, parts, listed, new Map())).toEqual([]);
    const stale = { knob: { why: "The cap.", properties: [], own: ["knob::before"] } };
    expect(checkPseudo("puffy/patches/knob.css", "knob", knob, parts, stale, new Map())).toEqual([
      'puffy/patches/knob.css: its special case "knob" lists knob::before in own, which it no longer draws on',
    ]);
    // A selector inside :not() or :has() doesn't own the pseudo-element.
    const not = `[data-style="puffy"] .badge:not(.knob)::before { content: ""; }`;
    expect(checkPseudo("puffy/patches/badge.css", "badge", not, parts, {}, new Map())).toEqual([]);
  });

  it("gives a style one extra layer per part", () => {
    expect(checkLayers("puffy", new Map([["badge", new Set(["before"] as const)]]))).toEqual([]);
    expect(checkLayers("puffy", new Map([["badge", new Set(["before", "after"] as const)]]))).toEqual([
      "puffy: draws on both ::before and ::after of .badge; a style gets one extra layer per part",
    ]);
  });
});
