// The look: the choices every widget has, whatever it shows. All of it is the parent's variables and classes, as
// docs/widgets/README.md lists them.

import themeList from "@abgin/css/themes.json" with { type: "json" };
import { code, mean, num, read, type Oklch } from "./color.ts";
import { actions, button, field, glyph, h, nodes, segmented, select, toggle, type Child } from "./dom.ts";
import { colorField, focusPad, pictureChooser, samplePictures, slider } from "./fields.ts";
import { getStyle, setAttr, setStyle, swapClass } from "./html.ts";
import { designs } from "./kinds.ts";
import { brightness, colorsOf, urlOf } from "./pictures.ts";
import { SIZES, STYLES } from "./parts.ts";
import { tinted } from "./settings.ts";
import { bodyOf, edit, S } from "./store.ts";

export const THEMES = (themeList as { themes: readonly { name: string; label: string }[] }).themes.map(
  ({ name, label }) => [name, label] as const,
);

const style = (name: string): string => getStyle(S.widget, name);
const put = (name: string, value: string | null): void => {
  setStyle(S.widget, name, value);
};
/** A change of the look; one that shows other fields draws the panel again. */
const act = (key: string, run: () => void): void => {
  edit(run, { key, look: true });
};
const turn = (run: () => void): void => {
  edit(run, { panel: true, look: true });
};
const set = (name: string, key = name): ((value: string) => void) => {
  return (value) => {
    act(key, () => {
      put(name, value);
    });
  };
};
const number = (text: string): number | null => (text ? Number.parseFloat(text) : null);
const BLUE = "oklch(52% 0.18 262)";
const color = (): string => {
  const widget = document.querySelector("#stage .widget");
  return (
    style("--ab-widget-color") ||
    (widget && getComputedStyle(widget).getPropertyValue("--ab-widget-color").trim()) ||
    BLUE
  );
};

/* ---- Size ---- */

const [SMALL, MEDIUM, LARGE] = SIZES;
const OWN = { "inline-size": "22rem", "block-size": "14rem" };
/** A size of its own, or none: then a size of the parent or the place it stands in decides. */
const ownSize = (own: boolean): void => {
  for (const [side, value] of Object.entries(OWN)) put(side, own ? value : null);
};
function size(): Child {
  const now = SIZES.find((name) => S.widget.classList.contains(name)) ?? "";
  const pick = (name: string): void => {
    turn(() => {
      swapClass(S.widget, SIZES, name || null);
      ownSize(!name);
    });
  };
  const side = (label: string, name: keyof typeof OWN, max: number): HTMLElement =>
    slider(label, {
      value: number(style(name) || OWN[name]),
      min: 9.75,
      max,
      step: 0.25,
      unit: " rem",
      set: (value) => {
        act(name, () => {
          put(name, `${num(value, 2)}rem`);
        });
      },
    });
  return [
    segmented("Size", { Small: SMALL, Medium: MEDIUM, Large: LARGE, Own: "" }, now, pick),
    !now && [
      side("Width", "inline-size", 46),
      side("Height", "block-size", 34),
      toggle("It fills its place on your page", !style("inline-size"), (fills) => {
        turn(() => {
          ownSize(!fills);
        });
      }),
    ],
  ];
}

/* ---- A gradient of one's own: linear-gradient(125deg in oklch, …) ---- */

interface Stop {
  color: string;
  /** Where it stands, in percent; null leaves it to the browser. */
  at: number | null;
}
interface Gradient {
  how: string;
  angle: number;
  /** The middle of a round one. */
  middle: [number, number];
  stops: Stop[];
}
const GRADIENT =
  /^(linear|radial|conic)-gradient\((?:(-?[\d.]+)deg|circle at ([\d.]+)% ([\d.]+)%|from (-?[\d.]+)deg) in oklch, (.*)\)$/;
/** The stops of a gradient: a comma inside a color ends none. */
const stopsIn = (text: string): Stop[] =>
  text.split(/,\s*(?![^(]*\))/).map((stop) => {
    const [, at] = /\s([\d.]+)%$/.exec(stop) ?? [];
    return { color: at ? stop.slice(0, stop.lastIndexOf(" ")) : stop, at: at ? Number(at) : null };
  });
export function gradient(): Gradient | null {
  const [, how = "", angle, right = "100", bottom = "0", from, stops = ""] =
    GRADIENT.exec(style("--ab-widget-bg")) ?? [];
  if (!how) return null;
  return { how, angle: Number(angle ?? from ?? 125), middle: [Number(right), Number(bottom)], stops: stopsIn(stops) };
}
function gradientText({ how, angle, middle, stops }: Gradient): string {
  const way = { linear: `${angle}deg`, radial: `circle at ${middle.join("% ")}%`, conic: `from ${angle}deg` }[how];
  return `${how}-gradient(${way ?? ""} in oklch, ${stops.map(({ color, at }) => (at === null ? color : `${color} ${at}%`)).join(", ")})`;
}
/** The tone behind the words: deep for light words, pale for dark ones. */
const toneOf = ({ l, c, h }: Oklch, dark = l > 0.62): Oklch => ({
  l: dark ? Math.max(0.8, l) : Math.min(0.46, l),
  c: Math.min(c, 0.12),
  h,
  alpha: 1,
});
export function putGradient(made: Gradient): void {
  put("--ab-widget-bg", gradientText(made));
  put("--ab-widget-color", code(toneOf(mean(made.stops.flatMap((stop) => read(stop.color) ?? [])))));
}
const ready = (how: string, angle: number, ...colors: string[]): Gradient => ({
  how,
  angle,
  middle: [100, 0],
  stops: colors.map((color) => ({ color, at: null })),
});
const READY: Readonly<Record<string, Gradient>> = {
  Dusk: ready("linear", 160, "oklch(36% 0.13 300)", "oklch(48% 0.18 5)", "oklch(50% 0.13 45)"),
  Sea: ready("linear", 125, "oklch(48% 0.09 195)", "oklch(40% 0.14 262)"),
  Peach: ready("linear", 125, "oklch(90% 0.08 75)", "oklch(79% 0.14 20)"),
  Mint: ready("linear", 145, "oklch(94% 0.06 160)", "oklch(82% 0.12 190)"),
  Candy: ready("linear", 115, "oklch(85% 0.1 350)", "oklch(82% 0.1 300)", "oklch(86% 0.08 230)"),
  Ember: ready("radial", 0, "oklch(50% 0.16 45)", "oklch(40% 0.16 20)", "oklch(26% 0.08 340)"),
  Aurora: ready(
    "conic",
    200,
    "oklch(44% 0.09 170)",
    "oklch(40% 0.15 285)",
    "oklch(46% 0.17 340)",
    "oklch(44% 0.09 170)",
  ),
  Night: ready("linear", 180, "oklch(20% 0.06 275)", "oklch(36% 0.13 295)"),
};
function gradientFields(): Child {
  const now = gradient();
  if (!now) {
    const own = h("textarea", {
      class: "textarea textarea-sm g-code-field",
      rows: 4,
      spellcheck: "false",
      value: style("--ab-widget-bg"),
      on: {
        input: () => {
          if (CSS.supports("background", own.value)) set("--ab-widget-bg")(own.value.replace(/\s+/g, " ").trim());
        },
      },
    });
    return field("Your own CSS", own);
  }
  const save = (key: string): void => {
    act(key, () => {
      putGradient(now);
    });
  };
  const redo = (run: () => void): void => {
    turn(() => {
      run();
      putGradient(now);
    });
  };
  const starts = Object.entries(READY).map(([name, made]) =>
    h("button", {
      type: "button",
      class: "g-dot",
      "aria-label": name,
      title: name,
      style: `--c: ${gradientText(made)}`,
      on: {
        click: () => {
          turn(() => {
            putGradient(made);
          });
        },
      },
    }),
  );
  const middle = (label: string, side: 0 | 1): HTMLElement =>
    slider(label, {
      value: now.middle[side],
      min: 0,
      max: 100,
      unit: "%",
      set: (value) => {
        now.middle[side] = value;
        save(`middle ${side}`);
      },
    });
  const stops = now.stops.map((stop, i) =>
    colorField(`Color ${i + 1}`, {
      key: `stop ${i}`,
      value: stop.color,
      set: (value) => {
        stop.color = value;
        save(`stop ${i}`);
      },
      extra: [
        slider("Where it stands", {
          value: stop.at,
          auto: Math.round((i / (now.stops.length - 1)) * 100),
          min: 0,
          max: 100,
          unit: "%",
          set: (value) => {
            stop.at = value;
            save(`place ${i}`);
          },
          reset: () => {
            stop.at = null;
            save("");
          },
        }),
        now.stops.length > 2 &&
          actions(
            button("Remove this color", "delete-02", () => {
              redo(() => now.stops.splice(i, 1));
            }),
          ),
      ],
    }),
  );
  const more = (): void => {
    const last = read(now.stops.at(-1)?.color ?? "");
    if (last) now.stops.push({ color: code({ ...last, h: (last.h + 40) % 360 }), at: null });
  };
  return [
    h("div", { class: "g-dots g-wide-dots", role: "group", "aria-label": "Ready gradients" }, starts),
    segmented("Shape of the gradient", { Straight: "linear", Round: "radial", Around: "conic" }, now.how, (how) => {
      redo(() => (now.how = how));
    }),
    now.how === "radial"
      ? [middle("From the left", 0), middle("From the top", 1)]
      : slider("Direction", {
          value: now.angle,
          min: 0,
          max: 360,
          unit: "°",
          set: (value) => {
            now.angle = value;
            save("angle");
          },
        }),
    h("div", { class: "g-stops" }, stops),
    now.stops.length < 6 &&
      actions(
        button(
          "Add a color",
          "plus-sign",
          () => {
            redo(more);
          },
          { look: "btn-soft" },
        ),
      ),
  ];
}

/* ---- A picture: its shade, then url(name) x% y% / cover. The last layer takes the place the widget gives it. ---- */

const SIDES = [
  ["all", "All over"],
  ["below", "From below"],
  ["above", "From above"],
  ["start", "From the start"],
] as const;
type Side = (typeof SIDES)[number][0];
export interface Picture {
  readonly name: string;
  readonly at: string;
  /** How strong the shade is where it is strongest, from 0 to 1. */
  readonly shade: number;
  readonly side: Side;
}
const URL_IN = /url\(([^)]+)\)(?:\s+([\d.]+% [\d.]+%))?/;
const SHADE_IN = /^linear-gradient\((?:(90)deg, )?(oklch\([^)]*\)), (oklch\([^)]*\))\)/;
export function picture(): Picture | null {
  const [, name, at = "50% 50%"] = URL_IN.exec(style("--ab-widget-bg")) ?? [];
  if (!name) return null;
  const [, across, first = "", second = ""] = SHADE_IN.exec(style("--ab-widget-bg")) ?? [];
  const [a, b] = [read(first)?.alpha ?? 0, read(second)?.alpha ?? 0];
  const side: Side = a === b ? "all" : across ? "start" : a < b ? "below" : "above";
  return { name: name.replace(/["']/g, ""), at, shade: Math.max(a, b), side };
}
/** The share of the shade that stays on its weak side. */
export const WEAK = 0.25;
function putPicture({ name, at, shade, side }: Picture, tone: Oklch): void {
  const full = code({ ...tone, alpha: Math.max(0.001, shade) });
  const less = side === "all" ? full : code({ ...tone, alpha: Math.max(0.001, shade * WEAK) });
  const ends = side === "below" ? [less, full] : [full, less];
  const layer = shade > 0 ? `linear-gradient(${[...(side === "start" ? ["90deg"] : []), ...ends].join(", ")}), ` : "";
  put("--ab-widget-bg", `${layer}url(${name}) ${at} / cover, none`);
}
const NIGHT: Oklch = { l: 0.24, c: 0.04, h: 260, alpha: 1 };
const tone = (): Oklch => read(style("--ab-widget-color")) ?? NIGHT;
function retone(next: Oklch): void {
  put("--ab-widget-color", code(next));
  const now = picture();
  if (now) putPicture(now, next);
}
/** The shade grows until every word can be read. The page measures that once the picture is there. */
export const pending = { shade: false };
export const setShade = (shade: number, along = false): void => {
  edit(
    () => {
      const now = picture();
      if (now) putPicture({ ...now, shade }, tone());
    },
    { key: "shade", panel: true, look: true, along },
  );
};
function usePicture(name: string): void {
  const side = picture()?.side ?? "all";
  put("--ab-widget-color", code(NIGHT));
  putPicture({ name, at: "50% 50%", shade: 0.2, side }, NIGHT);
  // The tone comes from the picture as soon as it is read: a bright one gets dark words, any other light ones.
  Promise.all([colorsOf(name), brightness(name)])
    .then(([[first], bright]) => {
      if (!first || picture()?.name !== name) return;
      pending.shade = true;
      const next = { l: bright > 0.42 ? 0.9 : 0.24, c: Math.min(first.c, 0.07), h: first.h, alpha: 1 };
      edit(
        () => {
          retone(next);
        },
        { key: "tone", panel: true, look: true, along: true },
      );
    })
    .catch(() => {
      // It isn't here, such as the picture of a pasted widget. The panel says so.
    });
}
function pictureFields(now: Picture): Child {
  const dark = tone().l > 0.62;
  const change = (part: Partial<Picture>): void => {
    const latest = picture();
    if (latest) putPicture({ ...latest, ...part }, tone());
  };
  const use = (name: string): void => {
    turn(() => {
      usePicture(name);
    });
  };
  const colors = h("div", { class: "g-dots", role: "group", "aria-label": "Colors of the picture" });
  colorsOf(now.name)
    .then((all) => {
      colors.replaceChildren(
        ...all.map((found) =>
          h("button", {
            type: "button",
            class: "g-dot",
            style: `--c: ${code(found)}`,
            "aria-label": "Use this color of the picture",
            on: {
              click: () => {
                turn(() => {
                  retone({ ...toneOf(found, dark), l: dark ? 0.9 : 0.26 });
                });
              },
            },
          }),
        ),
      );
    })
    .catch(() => {
      colors.replaceChildren(h("p", { class: "field-hint" }, "This picture isn't here. Choose it again to see it."));
    });
  const words = segmented("Words", { Light: "light", Dark: "dark" }, dark ? "dark" : "light", (value) => {
    turn(() => {
      retone({ ...tone(), l: value === "dark" ? 0.9 : 0.24 });
    });
  });
  return [
    pictureChooser("Choose a picture", now.name, use),
    samplePictures(now.name, use),
    focusPad("The part that always shows", now.name, now.at, (at) => {
      act("at", () => {
        change({ at });
      });
    }),
    field("Words", words),
    slider("Shade under the words", {
      value: Math.round(now.shade * 100),
      min: 0,
      max: 100,
      unit: "%",
      set: (value) => {
        act("shade", () => {
          change({ shade: value / 100 });
        });
      },
    }),
    field(
      "The shade lies",
      select(SIDES, now.side, (side) => {
        turn(() => {
          change({ side: side as Side });
        });
      }),
    ),
    field("Color of the shade", colors, { help: "The colors of your picture." }),
  ];
}

/* ---- What the widget stands on: the page's look, a color, a gradient, a picture or a theme ---- */

const GROUNDS = {
  page: "Page",
  color: "Color",
  sweep: "Sweep",
  glow: "Glow",
  gradient: "Gradient",
  picture: "Picture",
  theme: "Theme",
} as const;
type Ground = keyof typeof GROUNDS;
export function ground(): Ground {
  if (!S.widget.hasAttribute("data-theme")) return "page";
  if (!tinted()) return "theme";
  if (picture()) return "picture";
  if (style("--ab-widget-bg")) return "gradient";
  return (["sweep", "glow"] as const).find((name) => S.widget.classList.contains(`widget-${name}`)) ?? "color";
}
/** The color from before a picture, which gives the widget a quiet color of its own. */
let before = "";
/** Takes the ground away, and gives back what the widget keeps: its edge is written in another way on each. */
function bare(): () => void {
  const edge = readEdge();
  writeEdge(null);
  S.widget.classList.remove("widget-sweep", "widget-glow");
  S.widget.removeAttribute("data-sky");
  put("--ab-widget-bg", null);
  put("--ab-widget-turn", null);
  return () => {
    writeEdge(edge);
  };
}
const setGround = (to: Ground): void => {
  turn(() => {
    const from = ground();
    const kept = (from === "picture" && before) || (from === "theme" ? BLUE : color());
    if (to === "picture") before = from === "page" || from === "theme" ? "" : kept;
    const finish = bare();
    if (to === "page" || to === "theme") {
      setAttr(
        S.widget,
        "data-theme",
        to === "page" ? null : `zarin-${document.documentElement.dataset["mode"] ?? "light"}`,
      );
      for (const name of ["color", "plate", "gloss", "rim"]) put(`--ab-widget-${name}`, null);
    } else {
      S.widget.setAttribute("data-theme", "tint");
      put("--ab-widget-color", kept);
      if (to === "sweep" || to === "glow") S.widget.classList.add(`widget-${to}`);
      if (to === "picture") usePicture("photo.jpg");
      if (to === "gradient") {
        const first = read(kept) ?? { l: 0.52, c: 0.18, h: 262, alpha: 1 };
        putGradient(ready("linear", 125, code(first), code({ ...first, h: (first.h + 55) % 360 })));
      }
    }
    finish();
  });
};
function groundFields(now: Ground): Child {
  const base = (label: string): HTMLElement =>
    colorField(label, {
      key: "look",
      open: true,
      value: style("--ab-widget-color"),
      none: "The sky's",
      set: (value) => {
        act("color", () => {
          put("--ab-widget-color", value);
          S.widget.removeAttribute("data-sky");
        });
      },
    });
  switch (now) {
    case "page":
      return h("p", { class: "field-hint" }, "It takes the style and the colors of the page it stands on.");
    case "color":
      return base("Color");
    case "sweep":
    case "glow":
      return [
        base("First color"),
        slider("The other colors", {
          value: number(style("--ab-widget-turn")),
          auto: 50,
          min: -180,
          max: 180,
          unit: "°",
          none: "50°",
          set: (value) => {
            act("turn", () => {
              put("--ab-widget-turn", String(value));
            });
          },
          reset: () => {
            act("", () => {
              put("--ab-widget-turn", null);
            });
          },
          help: "How far around the color circle they are from the first.",
        }),
      ];
    case "gradient":
      return gradientFields();
    case "picture": {
      const shown = picture();
      return shown && pictureFields(shown);
    }
    case "theme": {
      const [, name = "zarin", mode = "light"] =
        /^(.*)-(light|dark)$/.exec(S.widget.getAttribute("data-theme") ?? "") ?? [];
      const wear = (theme: string, how: string): void => {
        turn(() => {
          S.widget.setAttribute("data-theme", `${theme}-${how}`);
        });
      };
      return [
        field(
          "Theme",
          select(THEMES, name, (theme) => {
            wear(theme, mode);
          }),
        ),
        segmented("Mode of the theme", { Light: "light", Dark: "dark" }, mode, (how) => {
          wear(name, how);
        }),
      ];
    }
  }
}
function background(): Child {
  const now = ground();
  const shown = (now === "picture" && before) || color();
  const tiles = Object.entries(GROUNDS).map(([kind, name]) =>
    h(
      "button",
      {
        type: "button",
        class: "g-tile",
        "data-kind": kind,
        "aria-pressed": String(kind === now),
        on: {
          click: () => {
            if (kind !== now) setGround(kind as Ground);
          },
        },
      },
      h("i"),
      name,
    ),
  );
  return [
    h(
      "div",
      {
        class: "g-tiles",
        role: "group",
        "aria-label": "Background",
        style: `--c: ${shown}; --g-photo: url("${urlOf("photo.jpg")}")`,
      },
      tiles,
    ),
    groundFields(now),
  ];
}

/* ---- Shape: corners, room, edge, shadow and shine ---- */

const WHITE = (alpha: number): string => code({ l: 1, c: 0, h: 0, alpha });
const BLACK = (alpha: number): string => code({ l: 0, c: 0, h: 0, alpha });

interface Edge {
  readonly width: number;
  readonly color: string;
}
/** A colored widget has its edge as a ring inside, so a gradient reaches under it; any other has a border. */
function readEdge(): Edge | null {
  const [, width, color = ""] =
    /^inset 0 0 0 ([\d.]+)px (.*)$/.exec(style("--ab-widget-rim")) ??
    /^([\d.]+)px solid (.*)$/.exec(style("border")) ??
    [];
  return width ? { width: Number(width), color } : null;
}
function writeEdge(edge: Edge | null): void {
  put("--ab-widget-rim", null);
  put("border", null);
  if (!edge) return;
  const width = `${num(edge.width, 1)}px`;
  if (tinted()) put("--ab-widget-rim", `inset 0 0 0 ${width} ${edge.color}`);
  else put("border", `${width} solid ${edge.color}`);
}

const SHADOW = /^(-?[\d.]+)px (-?[\d.]+)px ([\d.]+)px (-?[\d.]+)px (oklch\([^)]*\))$/;
const SOFT = `0px 10px 24px -10px ${BLACK(0.35)}`;
const DEEP = `0px 24px 44px -14px ${BLACK(0.5)}`;
const SHADOWS = [
  ["", "As the style"],
  ["0 0 transparent", "None"],
  [SOFT, "Soft"],
  [DEEP, "Deep"],
  ["glow", "Glow"],
  ["hard", "Hard"],
] as const;
/** A glow and a hard shadow take the color of the widget. */
function shadowOf(name: string): string {
  const base = read(color()) ?? NIGHT;
  if (name === "glow") return `0px 12px 36px -4px ${code({ ...base, alpha: 0.6 })}`;
  if (name === "hard") return `6px 6px 0px 0px ${code({ ...base, l: Math.max(0.15, base.l - 0.25), alpha: 1 })}`;
  return name;
}
function shadow(): Child {
  const now = style("--ab-card-depth");
  const kinds = select(
    SHADOWS,
    now,
    (name) => {
      turn(() => {
        put("--ab-card-depth", shadowOf(name));
      });
    },
    {
      other: "Your own",
    },
  );
  const found = SHADOW.exec(now);
  if (!found) return field("Shadow", kinds);
  const sizes = found.slice(1, 5).map(Number);
  let paint = read(found[5] ?? "") ?? NIGHT;
  const save = (key: string): void => {
    const lengths = sizes.map((value) => `${value}px`).join(" ");
    act(`shadow ${key}`, () => {
      put("--ab-card-depth", `${lengths} ${code(paint)}`);
    });
  };
  const LENGTHS = [
    ["Sideways", -40, 40],
    ["Down", -40, 60],
    ["Softness", 0, 80],
    ["Spread", -30, 30],
  ] as const;
  return [
    field("Shadow", kinds),
    LENGTHS.map(([label, min, max], i) =>
      slider(label, {
        value: sizes[i] ?? 0,
        min,
        max,
        unit: " px",
        set: (value) => {
          sizes[i] = value;
          save(label);
        },
      }),
    ),
    slider("How strong", {
      value: Math.round(paint.alpha * 100),
      min: 0,
      max: 100,
      unit: "%",
      set: (value) => {
        paint = { ...paint, alpha: value / 100 };
        save("alpha");
      },
    }),
    colorField("Color of the shadow", {
      key: "shadow",
      value: code({ ...paint, alpha: 1 }),
      set: (value) => {
        paint = { ...(read(value) ?? paint), alpha: paint.alpha };
        save("color");
      },
    }),
  ];
}

const SHINES: Readonly<Record<string, (strength: number) => string>> = {
  "As the style": () => "",
  None: () => "none",
  "Light from above": (a) => `linear-gradient(${WHITE(a)}, transparent 52%)`,
  "Light in the corner": (a) => `radial-gradient(75% 75% at 0% 0%, ${WHITE(a)}, transparent)`,
  "Shade below": (a) => `linear-gradient(transparent 42%, ${BLACK(a)})`,
  Reflection: (a) => `linear-gradient(118deg, transparent 55%, ${WHITE(a)} 55.4%, transparent 82%)`,
  "Soft edge": (a) => `radial-gradient(farthest-side, transparent 72%, ${BLACK(a)})`,
};
function shine(): Child {
  if (!tinted()) return null;
  const now = style("--ab-widget-gloss");
  const strength = Number(/\/ ([\d.]+)\)/.exec(now)?.[1] ?? 0.3);
  const name = Object.keys(SHINES).find((key) => SHINES[key]?.(strength) === now) ?? "own";
  const wear = (key: string, alpha: number): void => {
    put("--ab-widget-gloss", SHINES[key]?.(alpha) ?? null);
  };
  const names = Object.keys(SHINES).map((key) => [key, key] as const);
  return [
    field(
      "Shine",
      select(
        names,
        name,
        (key) => {
          turn(() => {
            wear(key, 0.3);
          });
        },
        { other: "Your own" },
      ),
    ),
    now.includes("/") &&
      name !== "own" &&
      slider("How strong", {
        value: Math.round(strength * 100),
        min: 1,
        max: 80,
        unit: "%",
        set: (value) => {
          act("shine", () => {
            wear(name, value / 100);
          });
        },
      }),
  ];
}
function shape(): Child {
  const edge = readEdge();
  const body = bodyOf(S.widget);
  const change = (part: Partial<Edge>): void => {
    act("edge", () => {
      const now = readEdge();
      if (now) writeEdge({ ...now, ...part });
    });
  };
  const length = (label: string, element: Element, name: string, auto: number, min: number, max: number): HTMLElement =>
    slider(label, {
      value: number(getStyle(element, name)),
      auto,
      min,
      max,
      step: 0.125,
      unit: " rem",
      none: "As the style",
      set: (value) => {
        act(name, () => {
          setStyle(element, name, `${num(value)}rem`);
        });
      },
      reset: () => {
        act("", () => {
          setStyle(element, name, null);
        });
      },
    });
  return [
    length("Corners", S.widget, "--ab-card-radius", 1.5, 0, 4),
    length("Room inside", body, "--ab-inset", 1.25, 0.5, 3),
    toggle("Edge of your own", edge !== null, (on) => {
      turn(() => {
        writeEdge(on ? { width: 2, color: WHITE(0.5) } : null);
      });
    }),
    edge && [
      slider("Width of the edge", {
        value: edge.width,
        min: 0.5,
        max: 10,
        step: 0.5,
        unit: " px",
        set: (width) => {
          change({ width });
        },
      }),
      colorField("Color of the edge", {
        key: "edge",
        value: edge.color,
        theme: true,
        set: (value) => {
          change({ color: value });
        },
      }),
    ],
    shadow(),
    shine(),
  ];
}

/* ---- Material, letters and the finer colors ---- */

const material = (): Child => {
  const now = S.widget.getAttribute("data-style") ?? "";
  const items = [["", "The page's style"] as const, ...Object.entries(STYLES)];
  return field(
    "Made of",
    select(items, now, (name) => {
      turn(() => {
        setAttr(S.widget, "data-style", name || null);
      });
    }),
    { help: now ? "It keeps this style on every page." : undefined },
  );
};
const ROUNDED = 'ui-rounded, "SF Pro Rounded", Nunito, system-ui, sans-serif';
const SERIF = 'ui-serif, "New York", Georgia, serif';
const FONTS = [
  ["", "The page's"],
  ["system-ui, sans-serif", "System"],
  [ROUNDED, "Rounded"],
  [SERIF, "Serif"],
  ["ui-monospace, Menlo, Consolas, monospace", "Same width"],
  ["own", "Another font"],
] as const;
function letters(): Child {
  const font = style("font-family");
  const known = FONTS.some(([value]) => value === font);
  const own = h("input", {
    class: "input input-sm",
    "aria-label": "Name of the font",
    placeholder: "Vazirmatn, sans-serif",
    value: known ? "" : font,
    on: {
      input: () => {
        act("font", () => {
          put("font-family", own.value.replaceAll('"', "'"));
        });
      },
    },
  });
  own.hidden = known;
  const pick = (value: string): void => {
    if (value !== "own") {
      turn(() => {
        put("font-family", value);
      });
      return;
    }
    own.hidden = false;
    own.focus();
  };
  const body = bodyOf(S.widget);
  const textSize = (name: string, min: number, max: number): Child => {
    const text = body.querySelector(`.widget-${name}`);
    return (
      text &&
      slider(`Size of the ${name}`, {
        value: number(getStyle(text, "font-size")),
        auto: (min + max) / 3,
        min,
        max,
        step: 0.0625,
        unit: " rem",
        none: "By the room",
        set: (value) => {
          act(`size ${name}`, () => {
            setStyle(text, "font-size", `${num(value)}rem`);
          });
        },
        reset: () => {
          act("", () => {
            setStyle(text, "font-size", null);
          });
        },
      })
    );
  };
  const value = body.querySelector(".widget-value");
  return [
    field("Font", select(FONTS, known ? font : "own", pick)),
    own,
    textSize("title", 0.6875, 2),
    textSize("value", 0.75, 7),
    textSize("note", 0.6875, 1.5),
    value &&
      slider("Weight of the value", {
        value: number(getStyle(value, "font-weight")),
        auto: 700,
        min: 300,
        max: 900,
        step: 100,
        none: "Bold",
        set: (weight) => {
          act("weight", () => {
            setStyle(value, "font-weight", String(weight));
          });
        },
        reset: () => {
          act("", () => {
            setStyle(value, "font-weight", null);
          });
        },
      }),
  ];
}
function finer(): Child {
  const one = (label: string, name: string): HTMLElement =>
    colorField(label, {
      key: name,
      value: style(name),
      theme: !tinted(),
      set: set(name),
      reset: () => {
        act("", () => {
          put(name, null);
        });
      },
    });
  return [
    one("Words", "--ab-color-base-content"),
    one("Quiet words", "--ab-widget-quiet"),
    one("Lines, bars and buttons", "--ab-color-primary"),
    tinted() ? one("Behind badges and faces", "--ab-widget-plate") : one("Behind everything", "--ab-card-bg"),
  ];
}

/** A fold of the panel. One with a lock can be left alone by "Surprise me". */
function fold(key: string, title: string, children: Child, locks = true): HTMLElement {
  const open = `look:${key}`;
  const box = h(
    "details",
    { class: "g-section g-fold", open: S.open.has(open) },
    h("summary", {}, h("h2", { class: "g-heading" }, title)),
    h("div", { class: "g-fold-body" }, nodes([children])),
  );
  box.addEventListener("toggle", () => {
    if (box.open) S.open.add(open);
    else S.open.delete(open);
  });
  if (!locks) return box;
  const lock = h(
    "button",
    {
      type: "button",
      class: "btn btn-ghost btn-sm btn-circle g-lock swap",
      "aria-label": `Surprise me leaves the ${title.toLowerCase()}`,
      "aria-pressed": String(S.locks.has(key)),
      on: {
        click: () => {
          if (!S.locks.delete(key)) S.locks.add(key);
          lock.setAttribute("aria-pressed", String(S.locks.has(key)));
        },
      },
    },
    glyph("square-unlock-02"),
    glyph("square-lock-02"),
  );
  return h("div", { class: "g-locked" }, box, lock);
}
export const look = (): Child => [
  designs(),
  h("section", { class: "g-section" }, h("h2", { class: "g-heading" }, "Size"), size()),
  fold("color", "Color and background", background()),
  fold("material", "Material", material()),
  fold("shape", "Shape", shape()),
  fold("letters", "Letters", letters()),
  fold("finer", "Colors of the parts", finer(), false),
];

/* ---- Surprise me ---- */

const between = (from: number, to: number): number => from + Math.random() * (to - from);
function any<T>(items: readonly [T, ...T[]]): T {
  return items[Math.floor(Math.random() * items.length)] ?? items[0];
}
/** Lightness in percent, and strength. Deep and light ones come twice as often as pale and very deep ones. */
const DEEP_TONE = [43, 53, 0.15, 0.21] as const;
const LIGHT_TONE = [76, 88, 0.12, 0.17] as const;
const TONES = [DEEP_TONE, DEEP_TONE, LIGHT_TONE, LIGHT_TONE, [92, 95, 0.035, 0.05], [26, 36, 0.08, 0.14]] as const;
/** Deep yellow and olive look muddy, so a deep widget keeps all of its colors out of that range. */
const muddy = (hue: number): boolean => ((hue % 360) + 360) % 360 > 42 && ((hue % 360) + 360) % 360 < 138;
function surpriseColor(): void {
  for (const name of ["--ab-widget-plate", "--ab-widget-quiet", "--ab-color-base-content", "--ab-color-primary"])
    put(name, null);
  put("--ab-card-bg", null);
  const finish = bare();
  S.widget.setAttribute("data-theme", "tint");
  finish();
  const how = any(["sweep", "sweep", "glow", "glow", "color", "gradient"]);
  if (how === "gradient") {
    const all = Object.values(READY);
    const made = all[Math.floor(Math.random() * all.length)];
    if (made) {
      putGradient(made);
      return;
    }
  }
  const [dark, light, weak, strong] = any(TONES);
  let [hue, step] = [0, 0];
  do {
    hue = Math.round(between(0, 360));
    step = Math.round(between(25, 95)) * any([1, -1]);
  } while (light < 60 && [0, 0.5, 1, -0.3, -0.6].some((share) => muddy(hue + step * share)));
  put("--ab-widget-color", code({ l: between(dark, light) / 100, c: between(weak, strong), h: hue, alpha: 1 }));
  if (how === "color") return;
  S.widget.classList.add(how === "glow" ? "widget-glow" : "widget-sweep");
  put("--ab-widget-turn", String(step));
}
export const surprise = (): void => {
  turn(() => {
    if (!S.locks.has("color")) surpriseColor();
    if (!S.locks.has("material"))
      setAttr(
        S.widget,
        "data-style",
        any([null, "jelly", "jelly", "clay", "clay", "glass", "skeuo", "neumorphism", "standard"]),
      );
    if (!S.locks.has("shape")) {
      put("--ab-card-radius", any(["", "", "", "1rem", "1.75rem", "2.25rem", "2.5rem"]));
      put("--ab-card-depth", null);
      put("--ab-widget-gloss", null);
    }
    if (!S.locks.has("letters")) put("font-family", any(["", "", "", ROUNDED, SERIF]));
  });
};
