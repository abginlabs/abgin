import { describe, expect, it } from "vitest";
import {
  createIconSet,
  fontAwesome,
  hugeicons,
  isIconData,
  lucide,
  renderIcon,
  type FontAwesomeDefinition,
  type IconNode,
} from "@abgin/icons";
import { iconComponent } from "@abgin/icons/react";

// The shapes the packages publish, copied from @hugeicons/core-free-icons 4.4, lucide 1.86, and
// @fortawesome/free-solid-svg-icons 7.3 (paths shortened).
const Home01Icon: readonly IconNode[] = [
  [
    "path",
    {
      d: "M3 11.99V14.5C3 17.8 3 19.45 4.03 20.47Z",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      strokeWidth: "1.5",
      key: "0",
    },
  ],
];
const House: readonly IconNode[] = [
  ["path", { d: "M15 21v-8a1 1 0 0 0-1-1h-4" }],
  ["path", { d: "M3 10a2 2 0 0 1 .709-1.528z" }],
];
const faHouse: FontAwesomeDefinition = {
  icon: [512, 512, [127968, "home"], "f015", "M277.8 8.6c-12.3-11.4-31.3z"],
};

const attribute = (svg: string, name: string): string | undefined =>
  new RegExp(`<svg[^>]*\\s${name}="([^"]*)"`).exec(svg)?.[1];

describe("renderIcon", () => {
  it("renders a decorative icon with the icon class, hidden from assistive technology", () => {
    const svg = renderIcon(Home01Icon, {}, hugeicons);
    expect(svg.startsWith("<svg")).toBe(true);
    expect(attribute(svg, "class")).toBe("icon");
    expect(attribute(svg, "aria-hidden")).toBe("true");
    expect(attribute(svg, "focusable")).toBe("false");
    expect(attribute(svg, "role")).toBeUndefined();
    expect(attribute(svg, "viewBox")).toBe("0 0 24 24");
    expect(attribute(svg, "fill")).toBe("none");
  });

  it("names a meaningful icon instead of hiding it", () => {
    const svg = renderIcon(Home01Icon, { label: "Home" }, hugeicons);
    expect(attribute(svg, "role")).toBe("img");
    expect(attribute(svg, "aria-label")).toBe("Home");
    expect(attribute(svg, "aria-hidden")).toBeUndefined();
  });

  it("writes React-style names as SVG attributes and leaves out list keys", () => {
    const svg = renderIcon(Home01Icon, {}, hugeicons);
    expect(svg).toContain('stroke-linecap="round"');
    expect(svg).toContain('stroke-width="1.5"');
    expect(svg).not.toContain("strokeWidth");
    expect(svg).not.toContain("key=");
  });

  it("maps size, color, direction, and activity to the icon classes", () => {
    const svg = renderIcon(House, { size: "lg", color: "primary", flip: true, spin: true, class: "nav-icon" }, lucide);
    expect(attribute(svg, "class")).toBe("icon icon-lg icon-primary icon-flip icon-spin nav-icon");
  });

  it("replaces every stroke width when asked", () => {
    const hugeicon = renderIcon(Home01Icon, { strokeWidth: 2 }, hugeicons);
    expect(hugeicon).toContain('stroke-width="2"');
    expect(hugeicon).not.toContain('stroke-width="1.5"');
    expect(attribute(renderIcon(House, { strokeWidth: 1.25 }, lucide), "stroke-width")).toBe("1.25");
  });

  it("gives Lucide icons the paint their elements leave to the svg", () => {
    const svg = renderIcon(House, {}, lucide);
    expect(attribute(svg, "stroke")).toBe("currentColor");
    expect(attribute(svg, "fill")).toBe("none");
    expect(svg.match(/<path /g)).toHaveLength(2);
  });

  it("renders Font Awesome definitions with their own view box and the text color as fill", () => {
    const svg = renderIcon(faHouse);
    expect(attribute(svg, "viewBox")).toBe("0 0 512 512");
    expect(attribute(svg, "fill")).toBeUndefined();
    expect(svg).toContain('<path d="M277.8 8.6c-12.3-11.4-31.3z"></path>');
  });

  it("renders duotone Font Awesome icons with a lighter secondary layer", () => {
    const svg = renderIcon({ icon: [640, 512, [], "f000", ["M1 1z", "M2 2z"]] });
    expect(svg).toContain('<path d="M1 1z" opacity="0.4"></path><path d="M2 2z"></path>');
  });

  it("accepts an icon file as markup and drops its fixed size", () => {
    const svg = renderIcon(
      '<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 20 20" fill="none"><path d="M1 1h18" stroke="currentColor"/></svg>',
      { label: "Menu" },
    );
    expect(attribute(svg, "viewBox")).toBe("0 0 20 20");
    expect(attribute(svg, "width")).toBeUndefined();
    expect(attribute(svg, "fill")).toBe("none");
    expect(svg).toContain('<path d="M1 1h18" stroke="currentColor"/>');
  });

  it("keeps a size the caller sets explicitly", () => {
    expect(attribute(renderIcon(House, { attributes: { width: 16, height: 16 } }, lucide), "width")).toBe("16");
  });

  it("escapes attribute values and refuses event handlers and invalid names", () => {
    expect(renderIcon(House, { label: 'Say "hi" <now>' }, lucide)).toContain(
      'aria-label="Say &quot;hi&quot; &lt;now&gt;"',
    );
    expect(() => renderIcon([["path", { onClick: "alert(1)" }]])).toThrow(/not allowed/);
    expect(() => renderIcon([["path x", {}]])).toThrow(/invalid element/);
    expect(() => renderIcon("<div></div>")).toThrow(/one <svg> element/);
  });

  it("renders nested elements such as groups", () => {
    const svg = renderIcon([["g", { opacity: 0.5 }, [["circle", { cx: 12, cy: 12, r: 4 }]]]]);
    expect(svg).toContain('<g opacity="0.5"><circle cx="12" cy="12" r="4"></circle></g>');
  });
});

describe("createIconSet", () => {
  const huge = createIconSet({ icons: { Home01Icon, Menu01Icon: Home01Icon }, ...hugeicons });

  it("finds Hugeicons by their export name or by a short name", () => {
    expect(huge.has("Home01Icon")).toBe(true);
    expect(huge.has("home-01")).toBe(true);
    expect(huge.render("home-01")).toBe(renderIcon(Home01Icon, {}, hugeicons));
  });

  it("finds Font Awesome and Lucide icons by their usual names", () => {
    const fa = createIconSet({ icons: { faHouse }, ...fontAwesome });
    expect(fa.has("house")).toBe(true);
    const lu = createIconSet({ icons: { House }, ...lucide });
    expect(lu.render("house")).toBe(renderIcon(House, {}, lucide));
  });

  it("applies set defaults under the options of a call", () => {
    const thin = createIconSet({ icons: { Home01Icon }, ...hugeicons, defaults: { strokeWidth: 1, size: "sm" } });
    const svg = thin.render("home-01", { size: "lg" });
    expect(svg).toContain('stroke-width="1"');
    expect(attribute(svg, "class")).toBe("icon icon-lg");
  });

  it("takes a lookup function, for icons loaded elsewhere", () => {
    const custom = createIconSet({
      icons: (name) => (name === "logo" ? '<svg viewBox="0 0 10 10"><circle cx="5" cy="5" r="5"/></svg>' : undefined),
    });
    expect(custom.render("logo", { label: "Abgin" })).toContain('aria-label="Abgin"');
  });

  it("fails loudly for a missing name and ignores exports that are not icons", () => {
    const set = createIconSet({ icons: { Home01Icon, default: 42, helper: () => 1 }, ...hugeicons });
    expect(() => set.render("home-02")).toThrow(/no icon named "home-02"/);
    expect(set.has("default")).toBe(false);
    expect(set.has("helper")).toBe(false);
  });
});

describe("isIconData", () => {
  it("recognizes every supported shape", () => {
    expect(isIconData(Home01Icon)).toBe(true);
    expect(isIconData(faHouse)).toBe(true);
    expect(isIconData("<svg></svg>")).toBe(true);
    expect(isIconData({ body: "<path/>" })).toBe(true);
    expect(isIconData("house")).toBe(false);
    expect(isIconData({ prefix: "fas" })).toBe(false);
    expect(isIconData([["path"]])).toBe(false);
  });
});

describe("iconComponent", () => {
  it("gives a framework's createElement the props React expects", () => {
    const Icon = iconComponent(
      (type, props) => ({ type, props }),
      createIconSet({ icons: { Home01Icon }, ...hugeicons }),
    );
    const { type, props } = Icon({
      name: "home-01",
      label: "Home",
      size: "lg",
      className: "mine",
      attributes: { "stroke-width": 2, style: "--ab-icon-size: 2rem; stroke-width: 1", "data-x": 1 },
    });
    expect(type).toBe("svg");
    expect(props).toMatchObject({
      className: "icon icon-lg mine",
      viewBox: "0 0 24 24",
      fill: "none",
      role: "img",
      "aria-label": "Home",
      strokeWidth: "2",
      "data-x": "1",
      style: { "--ab-icon-size": "2rem", strokeWidth: "1" },
    });
    expect((props["dangerouslySetInnerHTML"] as { __html: string }).__html).toMatch(/^<path d="M3 11/);
  });
});
