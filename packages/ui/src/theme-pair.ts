// The light and the dark theme that belong together, for what sets one of them: theme-switch.ts and theme-behind.ts.

/**
 * The light and the dark theme of the family a theme belongs to: a family's name follows the device, and
 * `<name>-light` and `<name>-dark` hold a mode.
 */
export function themePair(theme: string | null): readonly [light: string, dark: string] {
  if (!theme || theme === "auto" || theme === "light" || theme === "dark") return ["light", "dark"];
  const family = theme.replace(/-(light|dark)$/, "");
  return [`${family}-light`, `${family}-dark`];
}

/**
 * The light and the dark theme of a region as its theme names them: a theme made from a theme file says so in CSS
 * (`--ab-private-theme-light`, `--ab-private-theme-dark`, `none` for a mode it doesn't have). Otherwise by name, its own or
 * the one given.
 */
export function pairOf(
  region: HTMLElement,
  attribute: string,
  theme: string | null = null,
): readonly [light: string, dark: string] {
  const style = region.ownerDocument.defaultView?.getComputedStyle(region);
  const light = style?.getPropertyValue("--ab-private-theme-light").trim();
  const dark = style?.getPropertyValue("--ab-private-theme-dark").trim();
  return light && dark ? [light, dark] : themePair(theme ?? region.getAttribute(attribute));
}
