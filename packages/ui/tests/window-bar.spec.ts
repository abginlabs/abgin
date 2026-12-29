import { describe, expect, it } from "vitest";
import { windowBarLayout } from "../src/window-bar.ts";

describe("the window bar of the visitor's computer", () => {
  it.each([
    ["dots", "a Mac in Chrome", { userAgentData: { platform: "macOS" }, platform: "MacIntel", maxTouchPoints: 0 }],
    ["dots", "a Mac in Safari", { platform: "MacIntel", maxTouchPoints: 0 }],
    ["signs", "Windows in Chrome", { userAgentData: { platform: "Windows" }, platform: "Win32", maxTouchPoints: 10 }],
    ["signs", "Windows in Firefox", { platform: "Win32" }],
    ["plain", "an iPad, which says it is a Mac", { platform: "MacIntel", maxTouchPoints: 5 }],
    ["plain", "Linux", { platform: "Linux x86_64" }],
    ["plain", "a browser that says nothing", {}],
  ] as const)("is %s on %s", (layout, _, computer) => {
    expect(windowBarLayout(computer)).toBe(layout);
  });
});
