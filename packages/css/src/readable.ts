// Readable with any style: the one rule that turns the colors a theme asks for into the colors it gets. The token build
// runs it on the ready-made themes (scripts/themes.ts), and the theme maker on every theme it makes (theme.ts), so a
// theme reads the same wherever it comes from.

import { contrast, fitGamut, formatOklch, mixOklab, oklchToSrgb, parseColor, type Oklch } from "./color.ts";
import { deriveTheme, ROLES, type Role, type ThemeColors, type ThemeRules } from "./theme.ts";

/**
 * A theme as its own file: readable with any style. A style made in the theme keeps the values of the file as they are
 * (pairedValues), tuned for it; this file can be worn by any style, so each color whose text doesn't reach 4.5:1 on it
 * moves away from its text until it does, as the theme maker does it, and each share of the text color in a color used
 * as text is at least the one the theme maker derives (src/theme.ts). Nothing gets lighter than the file says.
 */
const WHITE: Oklch = { l: 1, c: 0, h: 0, alpha: 1 };
const BLACK: Oklch = { l: 0, c: 0, h: 0, alpha: 1 };
/** How much light or shade a style puts on a colored piece, at most. */
const SHADE = 0.2;
/** How much of its color a style puts in the wash of a soft piece, at most. */
const SOFT = 0.3;
/** How much of the text color a style mixes into a raised slab on a dark page, at most. */
const SLAB = 0.08;
/** How much shine a style puts on the top of a soft piece, at most. */
const SHINE = SHADE / 2;
/** How much deeper a dark theme's page may go to keep its words readable, at most. */
const DEEPER = 0.02;
/** A focus color with less chroma than this looks black on a light page, and white on a dark one. */
const QUIET = 0.04;

/**
 * `roles` are the colors the theme sets: only they move, lose shading, or take more of the text color. A color the
 * theme leaves as built in stays exactly as it is in the built-in theme.
 */
export function readable(
  values: Map<string, string>,
  rules: ThemeRules,
  scheme: "light" | "dark",
  roles: readonly Role[] = ROLES,
  /** The contrast text keeps: 4.5:1, or more where a grain over the page takes some of it (THEMES.md). */
  target = 4.5,
): void {
  if (!roles.length) return;
  const color = (name: string): Oklch => {
    const parsed = parseColor(values.get(name) ?? "");
    if (!parsed) throw new Error(`a theme's ${name} is no color: ${values.get(name) ?? "unset"}`);
    return parsed;
  };
  const rgb = (c: Oklch): readonly [number, number, number] => oklchToSrgb(c).rgb;
  /** As a screen shows it: the color as the file writes it, in steps of 1/255. */
  const shown = (c: Oklch): readonly [number, number, number] => {
    const [r, g, b] = rgb(parseColor(formatOklch(c)) ?? c);
    return [r, g, b].map((v) => Math.round(v * 255) / 255) as [number, number, number];
  };
  // A style may raise its slabs a little above a dark page (Clay mixes in 8% of the text) and wash them with SOFT of a
  // color: the text keeps 4.5:1 there. If it doesn't, the page's grays go deeper, all three alike, by DEEPER at most: a
  // page that would need more keeps its color, and the styles deepen their own pieces on it (a lighter dark page).
  if (scheme === "dark") {
    const bases = ["base-100", "base-200", "base-300"].map((n) => `--ab-color-${n}`);
    const content = color("--ab-color-base-content");
    const share = (role: string): number =>
      Number(/^([\d.]+)%$/.exec(values.get(`--ab-private-ink-${role}`) ?? "")?.[1] ?? 100) / 100;
    // The text of a soft piece, and its wash with the shine a style puts on its top.
    const holds = (): boolean => {
      const slab = mixOklab(content, color("--ab-color-base-100"), SLAB);
      return ROLES.every((role) => {
        const ink = mixOklab(content, color(`--ab-color-${role}`), share(role));
        const wash = mixOklab(color(`--ab-color-${role}`), slab, SOFT);
        return [slab, wash, mixOklab(WHITE, wash, SHINE)].every((fill) => contrast(rgb(ink), rgb(fill)) >= target);
      });
    };
    const before = bases.map((name) => values.get(name) ?? "");
    for (let i = 0; i < DEEPER / 0.005 && !holds(); i++)
      for (const name of bases) {
        const c = color(name);
        values.set(name, formatOklch(fitGamut({ ...c, l: Math.max(0, c.l - 0.005) })));
      }
    if (!holds()) bases.forEach((name, i) => values.set(name, before[i] ?? ""));
  }
  for (const role of roles) {
    const text = color(`--ab-color-${role}-content`);
    let fill = color(`--ab-color-${role}`);
    // The color stays as the theme says while its text reads on it flat, as a screen shows it: in steps of 1/255, and
    // two steps nearer to the text, as a browser's gradients and blurred shades land. Else it moves away from its text
    // by the least that does.
    const toward = text.l > fill.l ? WHITE : BLACK;
    const reads = (f: Oklch): boolean => {
      const step = toward === WHITE ? 2 / 255 : -2 / 255;
      const dithered = shown(f).map((v) => Math.min(1, Math.max(0, v + step))) as [number, number, number];
      return contrast(shown(text), dithered) >= target;
    };
    if (!reads(fill)) {
      const step = toward === WHITE ? -0.0025 : 0.0025;
      for (let i = 0; i < 400 && !reads(fill); i++) fill = fitGamut({ ...fill, l: fill.l + step });
      values.set(`--ab-color-${role}`, formatOklch(fill));
    }
    // A style lights a colored piece at the top and shades it at the bottom (Standard's avatar is a fifth lighter at the
    // top), up to SHADE toward its text on the side that comes nearer to it. A color with less room than that says how
    // much of it the text still reads with, from 0 to 1, and the styles light and shade it only that much
    // (--ab-part-shading). A color that reads with all of it, worked out exactly, keeps all of it.
    let room = SHADE;
    if (contrast(rgb(text), rgb(mixOklab(toward, fill, SHADE))) < target)
      while (room > 0 && !reads(mixOklab(toward, fill, room))) room = Math.max(0, room - 0.0025);
    if (room < SHADE) values.set(`--ab-private-shading-${role}`, String(Math.floor((room / SHADE) * 100) / 100));
  }
  const colors = Object.fromEntries([
    ...["base-100", "base-200", "base-300", "base-content", ...ROLES.flatMap((r) => [r, `${r}-content`])].map((n) => [
      n,
      color(`--ab-color-${n}`),
    ]),
    ["tint", color("--ab-material-tint")],
    ["focus", color("--ab-color-focus")],
    ["halo", color("--ab-focus-halo")],
  ]) as ThemeColors;
  const derived = deriveTheme(colors, rules);
  // Glass lets the page through a colored piece, which lights it too: a color with less room gets the floor its own
  // colors need, as a theme the maker builds does. A floor only rises.
  for (const role of roles) {
    if (!values.has(`--ab-private-shading-${role}`)) continue;
    for (const name of [`--ab-private-floor-${role}`, `--ab-material-legibility-floor-${role}`])
      if (Number(values.get(name) ?? 0) < derived.floors.roles[role])
        values.set(name, String(derived.floors.roles[role]));
  }
  for (const role of roles) {
    const name = `--ab-private-ink-${role}`;
    const share = /^([\d.]+)%$/.exec(values.get(name) ?? "")?.[1];
    const wanted = Math.round(derived.ink[role] * 100);
    if (share === undefined || Number(share) < wanted) values.set(name, `${String(wanted)}%`);
  }
  // A field draws its whole frame in the focus color. One that is nearly gray would stand there like a black box, so the
  // frame takes the lightest gray that is still seen beside the field and beside the page (3:1, WCAG 1.4.11). The ring
  // of the keyboard, on buttons and links, stays as strong as it is.
  let line = color("--ab-color-focus");
  if (line.c < QUIET) {
    const grounds = ["base-100", "base-200"].map((n) => rgb(color(`--ab-color-${n}`)));
    const step = scheme === "light" ? -0.005 : 0.005;
    line = { ...line, l: scheme === "light" ? 0.75 : 0.35 };
    while (line.l > 0 && line.l < 1 && !grounds.every((ground) => contrast(rgb(line), ground) >= 3.05))
      line = { ...line, l: line.l + step };
    values.set("--ab-private-theme-field-focus", formatOklch(fitGamut(line)));
  }
}
