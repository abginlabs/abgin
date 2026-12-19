import { describe, expect, it } from "vitest";
import { typeAhead } from "../src/tree.ts";

const NAMES = ["src", "components", "Button.ts", "card.ts", "index.ts", "README.md", "scripts"];

describe("typeAhead", () => {
  it("goes to the next name with the letter, and comes round to the top after the last", () => {
    expect(typeAhead(NAMES, 0, "s")).toBe(6);
    expect(typeAhead(NAMES, 6, "s")).toBe(0);
    expect(typeAhead(NAMES, 0, "b")).toBe(2);
  });

  it("ignores case and the spaces around a name", () => {
    expect(typeAhead(["  Notes ", "news"], 1, "N")).toBe(0);
    expect(typeAhead(NAMES, -1, "R")).toBe(5);
  });

  it("stays on the row while more letters still match it", () => {
    expect(typeAhead(NAMES, 1, "co")).toBe(1);
    expect(typeAhead(NAMES, 1, "car")).toBe(3);
  });

  it("goes on through the names with one letter when it is typed again", () => {
    expect(typeAhead(NAMES, 0, "ss")).toBe(6);
    expect(typeAhead(NAMES, 3, "cc")).toBe(1);
  });

  it("finds nothing for letters no name starts with, or without names", () => {
    expect(typeAhead(NAMES, 0, "z")).toBe(-1);
    expect(typeAhead([], 0, "a")).toBe(-1);
    expect(typeAhead(NAMES, 0, "")).toBe(-1);
  });
});
