// The light and dark switch (src/theme-switch.ts): the light and the dark theme of a family. The switch itself, the
// system setting, the memory and the event are tested in a browser, in tests/browser/swap.e2e.ts.

import { describe, expect, it } from "vitest";
import { themePair } from "../src/theme-switch.ts";

describe("the light and dark theme of a family", () => {
  it("is light and dark for the built-in themes, for auto, and for a page with none", () => {
    for (const theme of [null, "auto", "light", "dark"])
      expect(themePair(theme), String(theme)).toEqual(["light", "dark"]);
  });

  it("is the family's -light and -dark for a theme of its own, whose name follows the device", () => {
    expect(themePair("sadaf")).toEqual(["sadaf-light", "sadaf-dark"]);
    expect(themePair("sadaf-dark")).toEqual(["sadaf-light", "sadaf-dark"]);
    expect(themePair("sadaf-light")).toEqual(["sadaf-light", "sadaf-dark"]);
    expect(themePair("brand-night")).toEqual(["brand-night-light", "brand-night-dark"]);
  });
});
