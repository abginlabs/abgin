import { describe, expect, it } from "vitest";
import { attributeName, configure, DEFAULTS, MEDIA, readPrefix, resolve } from "../src/config.ts";
import { chain, FakeElement, media, noMedia } from "./fake-dom.ts";

const opts = { media: noMedia };

describe("defaults", () => {
  it("is standard, auto theme, regular shape and density, auto quality, regular material, ltr without any attribute", () => {
    const [el] = chain({});
    expect(resolve(el!, opts)).toEqual({
      style: "standard",
      theme: "auto",
      colorScheme: "light",
      shape: "regular",
      density: "regular",
      direction: "ltr",
      quality: "auto",
      material: "regular",
      reducedTransparency: false,
      reducedMotion: false,
    });
    expect(DEFAULTS.style).toBe("standard");
  });
});

describe("inheritance and overrides", () => {
  it("takes the nearest attribute for every dimension independently", () => {
    const [, , leaf] = chain(
      { "data-style": "glass", "data-theme": "dark", "data-quality": "ultra", dir: "rtl" },
      { "data-theme": "light", "data-material": "frosted" },
      {},
    );
    const r = resolve(leaf!, opts);
    expect(r.style).toBe("glass");
    expect(r.theme).toBe("light");
    expect(r.colorScheme).toBe("light");
    expect(r.quality).toBe("ultra");
    expect(r.material).toBe("frosted");
    expect(r.direction).toBe("rtl");
  });

  it("supports standard inside glass and glass inside standard at any depth", () => {
    const levels = chain({ "data-style": "glass" }, { "data-style": "standard" }, {}, { "data-style": "glass" }, {});
    expect(levels.map((n) => resolve(n, opts).style)).toEqual(["glass", "standard", "standard", "glass", "glass"]);
  });

  it("resolves alternating theme boundaries, with auto following the system at every depth", () => {
    const levels = chain(
      { "data-theme": "dark" },
      { "data-theme": "auto" },
      { "data-theme": "light" },
      {},
      { "data-theme": "auto" },
    );
    const light = levels.map((n) => resolve(n, { media: noMedia }).colorScheme);
    const dark = levels.map((n) => resolve(n, { media: media(MEDIA.dark) }).colorScheme);
    expect(light).toEqual(["dark", "light", "light", "light", "light"]);
    expect(dark).toEqual(["dark", "dark", "light", "light", "dark"]);
  });

  it("keeps custom theme and material names; reports no built-in scheme for a custom theme", () => {
    const [, leaf] = chain({ "data-theme": "brand", "data-material": "studio" }, {});
    const r = resolve(leaf!, opts);
    expect(r.theme).toBe("brand");
    expect(r.colorScheme).toBeNull();
    expect(r.material).toBe("studio");
  });

  it("reads the shape and density dials, nearest first, and skips values that are not presets (D-113)", () => {
    const [, , leaf] = chain({ "data-shape": "round", "data-density": "compact" }, { "data-shape": "huge" }, {});
    const r = resolve(leaf!, opts);
    expect(r.shape).toBe("round");
    expect(r.density).toBe("compact");
    const root = new FakeElement();
    configure({ shape: "square", density: "roomy" }, { root });
    expect(root.getAttribute("data-shape")).toBe("square");
    expect(root.getAttribute("data-density")).toBe("roomy");
    expect(() => {
      configure({ shape: "huge" as never }, { root });
    }).toThrow(TypeError);
  });

  it("takes any pack name as a design (D-113)", () => {
    const [, leaf] = chain({ "data-style": "glass" }, { "data-style": "clay" });
    expect(resolve(leaf!, opts).style).toBe("clay");
  });

  it("skips unrecognized values, as CSS does", () => {
    const [, leaf] = chain(
      { "data-style": "glass", "data-quality": "lite" },
      { "data-style": "Not Valid", "data-quality": "max", "data-theme": "Not Valid" },
    );
    const r = resolve(leaf!, opts);
    expect(r.style).toBe("glass");
    expect(r.quality).toBe("lite");
    expect(r.theme).toBe("auto");
  });

  it("crosses shadow-root boundaries through the host (CSS inheritance follows the flat tree)", () => {
    const host = new FakeElement({ "data-style": "glass", "data-theme": "dark" });
    const inside = host.attachShadowChild(new FakeElement());
    const leaf = inside.append(new FakeElement());
    expect(resolve(leaf, opts)).toMatchObject({ style: "glass", theme: "dark" });
  });
});

describe("direction", () => {
  it("uses the nearest dir; auto uses the computed direction; absent means ltr", () => {
    const [, ltrLeaf] = chain({ dir: "rtl" }, { dir: "ltr" });
    expect(resolve(ltrLeaf!, opts).direction).toBe("ltr");
    const [, autoLeaf] = chain({ dir: "rtl" }, { dir: "auto" });
    expect(resolve(autoLeaf!, { media: noMedia, computedDirection: () => "rtl" }).direction).toBe("rtl");
    expect(resolve(autoLeaf!, { media: noMedia, computedDirection: () => undefined }).direction).toBe("ltr");
    const [none] = chain({});
    expect(resolve(none!, opts).direction).toBe("ltr");
  });

  it("is independent of design and theme (no separate markup)", () => {
    const [, leaf] = chain({ dir: "rtl", "data-style": "glass" }, { "data-theme": "dark" });
    expect(resolve(leaf!, opts)).toMatchObject({ direction: "rtl", style: "glass", theme: "dark" });
  });
});

describe("preferences can only reduce (D-27)", () => {
  it("reduced on an ancestor cannot be undone by a nested auto", () => {
    const [, leaf] = chain(
      { "data-transparency": "reduced", "data-motion": "reduced" },
      { "data-transparency": "auto", "data-motion": "auto" },
    );
    expect(resolve(leaf!, opts)).toMatchObject({ reducedTransparency: true, reducedMotion: true });
  });

  it("media preferences reduce regardless of attributes", () => {
    const [el] = chain({ "data-transparency": "auto" });
    expect(resolve(el!, { media: media(MEDIA.reducedTransparency) }).reducedTransparency).toBe(true);
    expect(resolve(el!, { media: media(MEDIA.moreContrast) }).reducedTransparency).toBe(true);
    expect(resolve(el!, { media: media(MEDIA.reducedMotion) }).reducedMotion).toBe(true);
  });
});

describe("prefix", () => {
  it("prefixes configuration attributes but never dir", () => {
    expect(attributeName("theme", "ab-")).toBe("data-ab-theme");
    const [, leaf] = chain({ "data-ab-theme": "dark", "data-theme": "light", dir: "rtl" }, {});
    expect(resolve(leaf!, { media: noMedia, prefix: "ab-" })).toMatchObject({ theme: "dark", direction: "rtl" });
    expect(resolve(leaf!, opts).theme).toBe("light");
  });

  it("rejects invalid prefixes", () => {
    expect(() => attributeName("theme", "AB")).toThrow(TypeError);
    expect(() => attributeName("theme", "ab")).toThrow(TypeError);
  });

  it("readPrefix returns an empty prefix outside a browser", () => {
    expect(readPrefix()).toBe("");
  });
});

describe("configure", () => {
  it("writes attributes only (no hidden state), removes with null, leaves omitted dimensions", () => {
    const root = new FakeElement({ "data-material": "clear" });
    configure({ style: "glass", theme: "dark", direction: "rtl", quality: null }, { root });
    expect(Object.fromEntries(root.attributes)).toEqual({
      "data-material": "clear",
      "data-style": "glass",
      "data-theme": "dark",
      dir: "rtl",
    });
    configure({ theme: null }, { root });
    expect(root.getAttribute("data-theme")).toBeNull();
    expect(resolve(root, opts).theme).toBe("auto");
  });

  it("validates values and uses the prefix", () => {
    const root = new FakeElement();
    expect(() => {
      configure({ style: "Shiny Pack" }, { root });
    }).toThrow(TypeError);
    expect(() => {
      configure({ theme: "Bad Name" }, { root });
    }).toThrow(TypeError);
    configure({ theme: "brand", transparency: "reduced" }, { root, prefix: "ab-" });
    expect(root.getAttribute("data-ab-theme")).toBe("brand");
    expect(root.getAttribute("data-ab-transparency")).toBe("reduced");
  });

  it("turns a taste, its template or its effect off, each with an attribute of its own", () => {
    const root = new FakeElement();
    configure({ taste: "off", tasteTemplate: "off", tasteEffect: "off" }, { root });
    expect(Object.fromEntries(root.attributes)).toEqual({
      "data-taste": "off",
      "data-taste-template": "off",
      "data-taste-effect": "off",
    });
    configure({ taste: null, tasteTemplate: null }, { root });
    expect(Object.fromEntries(root.attributes)).toEqual({ "data-taste-effect": "off" });
    expect(() => {
      configure({ toString: "off" } as never, { root });
    }).toThrow(/Unknown configuration dimension/);
  });

  it("needs an explicit root outside a browser and never loads anything", () => {
    expect(() => {
      configure({ style: "glass" });
    }).toThrow(TypeError);
  });
});

describe("configure: validation before any write (Phase 02 R01)", () => {
  /** A target that records every write, so a rejected call can be shown to have written nothing. */
  class RecordingElement extends FakeElement {
    readonly calls: string[] = [];
    override setAttribute(name: string, value: string): void {
      this.calls.push(`set ${name}=${value}`);
      super.setAttribute(name, value);
    }
    override removeAttribute(name: string): void {
      this.calls.push(`remove ${name}`);
      super.removeAttribute(name);
    }
  }

  const existing = { "data-style": "standard", "data-theme": "light", "data-material": "clear", dir: "ltr" };
  const snapshot = (el: FakeElement) => Object.fromEntries(el.attributes);

  it("applies a valid configuration", () => {
    const root = new RecordingElement(existing);
    configure(
      {
        style: "glass",
        theme: "dark",
        quality: "balanced",
        material: "frosted",
        transparency: "reduced",
        motion: "auto",
        direction: "rtl",
      },
      { root },
    );
    expect(snapshot(root)).toEqual({
      "data-style": "glass",
      "data-theme": "dark",
      "data-quality": "balanced",
      "data-material": "frosted",
      "data-transparency": "reduced",
      "data-motion": "auto",
      dir: "rtl",
    });
  });

  it("the review reproduction: a valid value followed by an invalid one changes nothing", () => {
    const root = new RecordingElement(existing);
    expect(() => {
      configure({ style: "glass", theme: "Not-A-Theme" }, { root });
    }).toThrow(TypeError);
    expect(root.calls).toEqual([]);
    expect(snapshot(root)).toEqual(existing);
  });

  it("several invalid values: the first is reported and nothing is written", () => {
    const root = new RecordingElement(existing);
    expect(() => {
      configure({ direction: "rtl", style: "Liquid!", quality: "max" as never, theme: "Bad Name" }, { root });
    }).toThrow(/style/);
    expect(root.calls).toEqual([]);
    expect(snapshot(root)).toEqual(existing);
  });

  it("rejects unknown dimensions and non-string values before writing", () => {
    const root = new RecordingElement(existing);
    for (const options of [
      { theme: "dark", colour: "red" },
      { theme: "dark", foo: null },
      { design: 1 },
      { theme: {} },
    ]) {
      expect(() => {
        configure(options as never, { root });
      }).toThrow(TypeError);
    }
    expect(root.calls).toEqual([]);
  });

  it("validates the prefix before any write, including dir and null removals", () => {
    const root = new RecordingElement(existing);
    for (const prefix of ["Bad", "ab", "-ab-", "ab_", "1ab-"]) {
      expect(() => {
        configure({ direction: "rtl", theme: null, style: "glass" }, { root, prefix });
      }).toThrow(TypeError);
    }
    expect(root.calls).toEqual([]);
    expect(snapshot(root)).toEqual(existing);
  });

  it("removes attributes with null, and a null next to an invalid value removes nothing", () => {
    const root = new RecordingElement(existing);
    expect(() => {
      configure({ theme: null, material: "Not Valid" }, { root });
    }).toThrow(TypeError);
    expect(snapshot(root)).toEqual(existing);
    configure({ theme: null, material: null, direction: null }, { root });
    expect(snapshot(root)).toEqual({ "data-style": "standard" });
    expect(resolve(root, opts)).toMatchObject({ theme: "auto", material: "regular", direction: "ltr" });
  });

  it("accepts custom theme and material names that follow the class-name rules", () => {
    const root = new RecordingElement();
    configure({ theme: "brand", material: "ocean-2" }, { root });
    expect(snapshot(root)).toEqual({ "data-theme": "brand", "data-material": "ocean-2" });
    expect(resolve(root, opts)).toMatchObject({ theme: "brand", colorScheme: null, material: "ocean-2" });
    expect(() => {
      configure({ theme: "Brand" }, { root });
    }).toThrow(TypeError);
    expect(snapshot(root)).toEqual({ "data-theme": "brand", "data-material": "ocean-2" });
  });

  it("writes prefixed configuration attributes, never a prefixed dir", () => {
    const root = new RecordingElement();
    configure({ style: "glass", theme: "dark", direction: "rtl" }, { root, prefix: "ab-" });
    expect(snapshot(root)).toEqual({ "data-ab-style": "glass", "data-ab-theme": "dark", dir: "rtl" });
    expect(() => {
      configure({ style: "standard", theme: "Not-A-Theme" }, { root, prefix: "ab-" });
    }).toThrow(TypeError);
    expect(snapshot(root)).toEqual({ "data-ab-style": "glass", "data-ab-theme": "dark", dir: "rtl" });
  });

  it("switches between standard and glass after a rejected call, independently of theme and direction", () => {
    const root = new RecordingElement({ "data-theme": "dark", dir: "rtl" });
    expect(() => {
      configure({ style: "glass", theme: "Not-A-Theme" }, { root });
    }).toThrow(TypeError);
    expect(resolve(root, opts).style).toBe("standard");
    configure({ style: "glass" }, { root });
    expect(resolve(root, opts)).toMatchObject({ style: "glass", theme: "dark", direction: "rtl" });
    configure({ style: "standard" }, { root });
    expect(resolve(root, opts)).toMatchObject({ style: "standard", theme: "dark", direction: "rtl" });
  });

  it("uses the document root by default and an explicit target when given", () => {
    const documentRoot = new RecordingElement(existing);
    const target = new RecordingElement();
    const global = globalThis as { document?: unknown };
    const previous = global.document;
    global.document = { documentElement: documentRoot };
    try {
      expect(() => {
        configure({ style: "glass", theme: "Not-A-Theme" });
      }).toThrow(TypeError);
      expect(documentRoot.calls).toEqual([]);
      configure({ style: "glass" });
      expect(documentRoot.getAttribute("data-style")).toBe("glass");
      configure({ theme: "dark" }, { root: target });
      expect(target.getAttribute("data-theme")).toBe("dark");
      expect(documentRoot.getAttribute("data-theme")).toBe("light");
    } finally {
      if (previous === undefined) delete global.document;
      else global.document = previous;
    }
  });
});
