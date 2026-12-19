import { describe, expect, it } from "vitest";
import { commandScore, matchesShortcut, parseShortcuts } from "../src/command.ts";

/** A key press with no modifiers, unless given. */
const press = (key: string, code: string, extra: Partial<KeyboardEvent> = {}) => ({
  key,
  code,
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  shiftKey: false,
  ...extra,
});

describe("commandScore", () => {
  it("matches everything while nothing is typed", () => {
    expect(commandScore("Orders", "")).toBe(1);
    expect(commandScore("Orders", "   ")).toBe(1);
  });

  it("ranks the start of the text first, then the start of a word, then anywhere", () => {
    expect(commandScore("Settings", "set")).toBe(3);
    expect(commandScore("Reset password", "pass")).toBe(2);
    expect(commandScore("Reset password", "set")).toBe(1);
    expect(commandScore("dark-mode", "mode")).toBe(2);
  });

  it("needs every word typed, in any order", () => {
    expect(commandScore("New order", "order new")).toBe(1);
    expect(commandScore("New order", "new customer")).toBe(0);
    expect(commandScore("Orders", "x")).toBe(0);
  });

  it("ignores case, accents and extra spaces", () => {
    expect(commandScore("Café menu", "CAFE")).toBe(3);
    expect(commandScore("Open   the    café", "the cafe")).toBe(2);
  });
});

describe("parseShortcuts", () => {
  it("reads the keys and modifiers of aria-keyshortcuts", () => {
    expect(parseShortcuts("Control+K Meta+K /")).toEqual([
      { key: "k", ctrl: true, meta: false, alt: false, shift: false },
      { key: "k", ctrl: false, meta: true, alt: false, shift: false },
      { key: "/", ctrl: false, meta: false, alt: false, shift: false },
    ]);
  });

  it("reads the plus key, and nothing from an empty value", () => {
    expect(parseShortcuts("Shift++")).toEqual([{ key: "+", ctrl: false, meta: false, alt: false, shift: true }]);
    expect(parseShortcuts("")).toEqual([]);
  });
});

describe("matchesShortcut", () => {
  const [ctrlK, slash] = parseShortcuts("Control+K /");

  it("needs exactly the modifiers of the shortcut", () => {
    expect(matchesShortcut(press("k", "KeyK", { ctrlKey: true }), ctrlK!)).toBe(true);
    expect(matchesShortcut(press("k", "KeyK"), ctrlK!)).toBe(false);
    expect(matchesShortcut(press("k", "KeyK", { ctrlKey: true, altKey: true }), ctrlK!)).toBe(false);
    expect(matchesShortcut(press("K", "KeyK", { ctrlKey: true, shiftKey: true }), ctrlK!)).toBe(false);
  });

  it("finds a letter by its place on the keyboard, for other layouts", () => {
    expect(matchesShortcut(press("ن", "KeyK", { ctrlKey: true }), ctrlK!)).toBe(true);
  });

  it("lets a sign need Shift, as it does on many keyboards", () => {
    expect(matchesShortcut(press("/", "Slash"), slash!)).toBe(true);
    expect(matchesShortcut(press("/", "Digit7", { shiftKey: true }), slash!)).toBe(true);
  });
});
