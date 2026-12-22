// The looks a new app can start in, and what each one changes in a starter. Every starter has Standard (@abgin/css) and
// Glass (@abgin/styles).
// The others add their stylesheet from @abgin/styles, and for two of them a font and a small script for their own motion.

import { createTheme, formatOklch, parseColor, type TokenData } from "@abgin/css/theme";

export interface StyleInfo {
  /** What you pass as `style`, and the value of `data-style`: `standard`, `glass`, `clay`, ... */
  readonly name: string;
  readonly title: string;
  readonly description: string;
}

interface Style extends StyleInfo {
  /** From @abgin/styles, so the app needs its stylesheet. */
  readonly extra: boolean;
  /** Looks best with Nunito, which @abgin/styles brings along. */
  readonly nunito?: true;
  /** What its script moves on its own, for the line above it in the app; a style without this needs no script. */
  readonly moves?: string;
  /**
   * The style has a main color of its own, so a brand color has to be put into it. `both`: one color for light and dark.
   */
  readonly ownColors?: "each" | "both";
  /** The share of ink a bright brand color needs as text, in the words of the style. */
  readonly brightInk?: readonly string[];
  /** The line under the look switch of the phone app, and the words in Persian. */
  readonly note: string;
  readonly persian: { readonly title: string; readonly note: string };
}

/** From this lightness on, a color is bright: dark letters read on it, white ones don't. */
const BRIGHT = 0.72;
/** The lightness of the styles' own main colors, in light and in dark. */
const DEEPEST = 0.48;
const LIGHTEST = 0.77;
const TOKENS = ["--ab-color-primary", "--ab-color-primary-content"] as const;

const GLASS: Style = {
  name: "glass",
  title: "Glass",
  description: "Bars, menus and cards of see-through glass over a colorful page.",
  extra: false,
  note: "Glass turns the bars, sheets and menus into see-through glass.",
  persian: { title: "شیشه‌ای", note: "در حالت شیشه‌ای، نوارها، برگه‌ها و منوها مثل شیشه‌ی شفاف می‌شوند." },
};

export const STYLES: readonly Style[] = [
  {
    name: "standard",
    title: "Standard",
    description: "Clean and quiet, for any app.",
    extra: false,
    note: "",
    persian: { title: "استاندارد", note: "" },
  },
  GLASS,
  {
    name: "neumorphism",
    title: "Neumorphism",
    description: "Soft plastic: things rise out of the page and press into it.",
    extra: true,
    note: "Neumorphism makes everything out of one soft plastic, lit from the side.",
    persian: { title: "نئومورفیسم", note: "در نئومورفیسم همه‌چیز از یک پلاستیک نرم است که از کنار نور می‌گیرد." },
  },
  {
    name: "clay",
    title: "Clay",
    description: "Puffy modelling clay in cheerful colors.",
    extra: true,
    nunito: true,
    moves: "its knobs stretch as you drag them, and a badge bounces when its count changes",
    ownColors: "each",
    brightInk: ["--cl-ink-all: calc(62% + 12% * var(--ab-private-dark));"],
    note: "Clay turns buttons and cards into puffy modelling clay.",
    persian: { title: "خمیری", note: "در حالت خمیری، دکمه‌ها و کارت‌ها مثل خمیر بازی پف‌دار می‌شوند." },
  },
  {
    name: "jelly",
    title: "Jelly",
    description: "See-through jelly sweets that squash and wobble.",
    extra: true,
    nunito: true,
    moves: "its pieces wobble when you tap them, and its knobs stretch as you drag them",
    ownColors: "both",
    brightInk: ["--jl-ink-all: calc(62% + 8% * var(--ab-private-dark));"],
    note: "Jelly turns buttons into see-through sweets that wobble when you press them.",
    persian: { title: "ژله‌ای", note: "در حالت ژله‌ای، دکمه‌ها مثل ژله شفاف‌اند و با فشار دادن می‌لرزند." },
  },
  {
    name: "skeuo",
    title: "Skeuo",
    description: "Studio hardware: keys that travel, knobs, and metal plates.",
    extra: true,
    ownColors: "each",
    brightInk: ["--ab-private-ink-primary: calc(70% - 10% * var(--ab-private-dark));", "--sk-ink-share: 60%;"],
    note: "Skeuo turns the app into studio hardware, with keys that travel when you press them.",
    persian: {
      title: "اسکئو",
      note: "در حالت اسکئو، برنامه مثل دستگاه‌های استودیو می‌شود، با کلیدهایی که پایین می‌روند.",
    },
  },
];

/** Replaces text that must be there exactly once, so a changed starter fails here and not in someone's new app. */
function swap(text: string, from: string, to: string): string {
  const parts = text.split(from);
  if (parts.length !== 2) throw new Error(`The starter has ${String(parts.length - 1)} of "${from}" instead of one.`);
  return parts.join(to);
}

/**
 * The files of a starter in another look, by their path. The page opens in the style, and the look switch, which offers
 * Standard and Glass, offers Standard and this style.
 */
export function restyle(files: Readonly<Record<string, string>>, style: Style): Record<string, string> {
  const out = { ...files };
  if (style.name === "standard") return out;
  const edit = (path: string, from: string, to: string): void => {
    out[path] = swap(out[path] ?? "", from, to);
  };

  edit(
    "index.html",
    '<html lang="en" data-theme="auto" data-style="standard">',
    `<html lang="en" data-theme="auto" data-style="${style.name}">`,
  );
  edit("index.html", 'value="standard" checked />', 'value="standard" />');
  edit("index.html", 'value="glass" />Glass<', `value="${style.name}" checked />${style.title}<`);
  // The phone app explains its look in a line, remembers it, and speaks Persian too.
  if (out["index.html"]?.includes(GLASS.note)) {
    edit("index.html", GLASS.note, style.note);
    edit("src/main.ts", 'design: "standard",', `design: "${style.name}",`);
    if (style !== GLASS) {
      edit("src/sample-app-fa.ts", `Glass: "${GLASS.persian.title}"`, `${style.title}: "${style.persian.title}"`);
      edit("src/sample-app-fa.ts", `"${GLASS.note}"`, `"${style.note}"`);
      edit("src/sample-app-fa.ts", `"${GLASS.persian.note}"`, `"${style.persian.note}"`);
    }
  }
  edit("README.md", 'set `data-style="glass"`', 'set `data-style="standard"`');

  if (style.extra) {
    const font = style.nunito ? 'import "@abgin/styles/fonts/nunito.css";\n' : "";
    edit(
      "src/main.ts",
      'import "./theme.css";\n',
      `import "@abgin/styles/${style.name}.css";\n${font}import "./theme.css";\n`,
    );
    if (!style.moves) return out;
    edit(
      "src/main.ts",
      'import "./style.css";\n\n',
      `import "./style.css";\n\nimport { start as startStyle } from "@abgin/styles/${style.name}/engine";\n`,
    );
    out["src/main.ts"] =
      `${out["src/main.ts"] ?? ""}\n// ${style.title} moves in its own way: ${style.moves}.\n// The look works without this line too.\n` +
      "startStyle(document.documentElement);\n";
  }
  return out;
}

/**
 * The brand color inside a style that has a main color of its own: added to theme.css, or nothing. Light and shadow fall on
 * the letters of a style, so the color goes as deep as the style's own (or, in dark, as light). A bright color such as
 * yellow keeps its dark letters, and takes more of the text color where it is text itself.
 */
export function brandInStyle(style: Style, color: string, data: TokenData): string {
  const brand = parseColor(color);
  if (!style.ownColors || !brand) return "";
  const pick = (l: number, scheme: "light" | "dark"): readonly string[] => {
    const { tokens } = createTheme({ primary: formatOklch({ ...brand, l }) }, data)[scheme];
    return TOKENS.map((token) => tokens[token] ?? "");
  };
  const bright = brand.l >= BRIGHT;
  const light = pick(bright ? brand.l : Math.min(brand.l, DEEPEST), "light");
  const dark = pick(Math.max(brand.l, LIGHTEST), "dark");
  const lines = TOKENS.map((token, i) => {
    const day = light[i] ?? "";
    return `${token}: ${style.ownColors === "both" ? day : `light-dark(${day}, ${dark[i] ?? ""})`};`;
  });
  return (
    `\n/* ${style.title} has colors of its own. This puts your brand color in place of its main one. */\n` +
    "@layer abgin.design {\n" +
    `  [data-style="${style.name}"], [data-style="${style.name}"] :is([data-theme], [data-material]) {\n` +
    `${[...lines, ...(bright ? (style.brightInk ?? []) : [])].map((line) => `    ${line}\n`).join("")}  }\n}\n`
  );
}
