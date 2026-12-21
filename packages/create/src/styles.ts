// The looks a new app can start in, and what each one changes in a starter. Standard and Glass are part of @abgin/css.
// The others come from @abgin/styles: a stylesheet, a small script for the moving light, and for two of them a font.

export interface StyleInfo {
  /** What you pass as `style`, and the value of `data-design`: `standard`, `glass`, `clay`, ... */
  readonly name: string;
  readonly title: string;
  readonly description: string;
}

interface Style extends StyleInfo {
  /** From @abgin/styles, so the app needs its stylesheet and its script. */
  readonly extra: boolean;
  /** Looks best with Nunito, which @abgin/styles brings along. */
  readonly nunito?: true;
  /**
   * The style has a main color of its own, so a brand color has to be put into it. `both`: one color for light and dark.
   */
  readonly ownColors?: "each" | "both";
  /** The line under the look switch of the phone app, and the words in Persian. */
  readonly note: string;
  readonly persian: { readonly title: string; readonly note: string };
}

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
    ownColors: "each",
    note: "Clay turns buttons and cards into puffy modelling clay.",
    persian: { title: "خمیری", note: "در حالت خمیری، دکمه‌ها و کارت‌ها مثل خمیر بازی پف‌دار می‌شوند." },
  },
  {
    name: "jelly",
    title: "Jelly",
    description: "See-through jelly sweets that squash and wobble.",
    extra: true,
    nunito: true,
    ownColors: "both",
    note: "Jelly turns buttons into see-through sweets that wobble when you press them.",
    persian: { title: "ژله‌ای", note: "در حالت ژله‌ای، دکمه‌ها مثل ژله شفاف‌اند و با فشار دادن می‌لرزند." },
  },
  {
    name: "skeuo",
    title: "Skeuo",
    description: "Studio hardware: keys that travel, knobs, and metal plates.",
    extra: true,
    ownColors: "each",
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
    '<html lang="en" data-theme="auto" data-design="standard">',
    `<html lang="en" data-theme="auto" data-design="${style.name}">`,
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
  edit("README.md", 'set `data-design="glass"`', 'set `data-design="standard"`');

  if (style.extra) {
    const font = style.nunito ? 'import "@abgin/styles/fonts/nunito.css";\n' : "";
    edit(
      "src/main.ts",
      'import "./theme.css";\n',
      `import "@abgin/styles/${style.name}.css";\n${font}import "./theme.css";\n`,
    );
    edit(
      "src/main.ts",
      'import "./style.css";\n\n',
      `import "./style.css";\n\nimport { start as startStyle } from "@abgin/styles/${style.name}/engine";\n`,
    );
    out["src/main.ts"] =
      `${out["src/main.ts"] ?? ""}\n// ${style.title}'s light follows the mouse, and its pieces move in their own way. The look works without this line too.\n` +
      "startStyle(document.documentElement);\n";
  }
  return out;
}

/** The brand color inside a style that has a main color of its own: added to theme.css, or nothing. */
export function brandInStyle(
  style: Style,
  light: Readonly<Record<string, string>>,
  dark: Readonly<Record<string, string>>,
): string {
  if (!style.ownColors) return "";
  const line = (token: string): string => {
    const value = light[token] ?? "";
    return `    ${token}: ${style.ownColors === "both" ? value : `light-dark(${value}, ${dark[token] ?? ""})`};\n`;
  };
  return (
    `\n/* ${style.title} has colors of its own. This puts your brand color in place of its main one. */\n` +
    "@layer abgin.design {\n" +
    `  [data-design="${style.name}"], [data-design="${style.name}"] [data-theme] {\n` +
    `${line("--ab-color-primary")}${line("--ab-color-primary-content")}  }\n}\n`
  );
}
