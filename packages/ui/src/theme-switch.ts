// The light and dark switch: a button with aria-pressed, or a checkbox, that carries data-theme-switch. Pressed means
// dark. It switches the theme of the region it sits in (the nearest element with data-theme), or of the page, and
// keeps each family of themes: light and dark, sadaf and sadaf-dark. A page that hasn't been switched follows the
// system (data-theme="auto"); a switch of the page remembers the choice. The look is a swap in the control
// (swap.css), which reads aria-pressed or the checkbox; this only sets the theme and keeps every switch in step.
//
//   <button type="button" class="btn btn-circle btn-ghost" data-theme-switch aria-pressed="false" aria-label="Dark theme">
//     <span class="swap swap-theme" aria-hidden="true"></span>
//   </button>

import { readPrefix } from "@abgin/core/config";
import { defineBehavior, type Behavior } from "./behavior.ts";

/** Detail of the `abgin:theme` event, sent on the switch after it changed the theme of its region. */
export interface ThemeDetail {
  /** The theme now set, such as `dark` or `sadaf-dark`. */
  readonly theme: string;
  readonly scheme: "light" | "dark";
  /** The element whose `data-theme` changed: the page or a region. */
  readonly region: HTMLElement;
}

/** Where a switch of the page keeps the choice: `light` or `dark`. */
export const THEME_STORAGE_KEY = "abgin-theme";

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
 * (`--ab-private-theme-light`, `--ab-private-theme-dark`, `none` for a mode it doesn't have). Otherwise by name.
 */
function pairOf(region: HTMLElement, attribute: string): readonly [light: string, dark: string] {
  const style = region.ownerDocument.defaultView?.getComputedStyle(region);
  const light = style?.getPropertyValue("--ab-private-theme-light").trim();
  const dark = style?.getPropertyValue("--ab-private-theme-dark").trim();
  return light && dark ? [light, dark] : themePair(region.getAttribute(attribute));
}

/**
 * Puts the remembered choice on the page. Call it as early as you can, before the page is drawn, so a dark page never
 * flashes light: in a small script in the head, or on the server from a cookie of your own.
 */
export function restoreTheme(root: HTMLElement = document.documentElement): void {
  const saved = readChoice();
  if (saved !== "light" && saved !== "dark") return;
  const name = `data-${readPrefix(root)}theme`;
  const theme = pairOf(root, name)[saved === "dark" ? 1 : 0];
  if (theme !== "none") root.setAttribute(name, theme);
}

export const themeSwitch: Behavior = /* @__PURE__ */ defineBehavior({
  name: "theme-switch",
  setup(element, scope) {
    const doc = element.ownerDocument;
    const view = doc.defaultView;
    if (!view) return;
    const name = `data-${readPrefix(doc.documentElement)}theme`;
    const region = element.parentElement?.closest<HTMLElement>(`[${name}]`) ?? doc.documentElement;
    const page = region === doc.documentElement;
    const system = view.matchMedia("(prefers-color-scheme: dark)");
    const checkbox = element instanceof view.HTMLInputElement ? element : null;

    // A theme with one mode has nothing to switch: the switch hides while it is on, with the label it sits in.
    const control = checkbox?.closest("label") ?? element;
    const hidden = control.hidden;
    // What the region shows: a name that holds a mode says it; another (auto, a family's own name) follows the device,
    // or what its theme file starts in, which its CSS says.
    const isDark = (): boolean => {
      const theme = region.getAttribute(name) ?? "auto";
      const held = /(?:^|-)(light|dark)$/.exec(theme)?.[1];
      if (held) return held === "dark";
      const scheme = view.getComputedStyle(region).colorScheme;
      return scheme === "dark" || scheme === "light" ? scheme === "dark" : system.matches;
    };
    const sync = (): void => {
      control.hidden = hidden || pairOf(region, name).includes("none");
      if (checkbox) checkbox.checked = isDark();
      else element.setAttribute("aria-pressed", String(isDark()));
    };
    const choose = (dark: boolean): void => {
      const theme = pairOf(region, name)[dark ? 1 : 0];
      if (theme === "none") return;
      region.setAttribute(name, theme);
      if (page) writeChoice(dark ? "dark" : "light");
      sync();
      element.dispatchEvent(
        new CustomEvent<ThemeDetail>("abgin:theme", {
          bubbles: true,
          detail: { theme, scheme: dark ? "dark" : "light", region },
        }),
      );
    };

    if (page) restoreTheme(region);
    sync();
    if (checkbox)
      scope.listen(checkbox, "change", () => {
        choose(checkbox.checked);
      });
    else
      scope.listen(element, "click", (event) => {
        if (!event.defaultPrevented) choose(!isDark());
      });
    // The system, or another switch or script, changed the theme: every switch shows it.
    scope.listen(system, "change", sync);
    scope.track(new MutationObserver(sync)).observe(region, { attributes: true, attributeFilter: [name] });
  },
});

function readChoice(): string | null {
  try {
    return globalThis.localStorage.getItem(THEME_STORAGE_KEY);
  } catch {
    return null;
  }
}

function writeChoice(value: string): void {
  try {
    globalThis.localStorage.setItem(THEME_STORAGE_KEY, value);
  } catch {
    // Not remembered (a private window, blocked storage); the switch still works.
  }
}
