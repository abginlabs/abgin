// The light and dark switch: a button or a checkbox that carries data-theme-switch. It switches the theme of the region
// it sits in (the nearest element with data-theme), or of the page, and keeps each family of themes: light and dark,
// sadaf and sadaf-dark. A page that hasn't been switched follows the system (data-theme="auto"); a switch of the page
// remembers the choice. The look is a swap in the control (swap.css); this only sets the theme and keeps every switch
// in step.
//
// A button whose swap has three pieces, a sun, a moon and a screen, offers three choices: each press goes from light
// to dark, to the system's own mode, and back to light. Its name says the choice ("Theme: System"), and a screen reader
// hears the new one. Two pieces, a checkbox, data-system="off" or the option system: false keep two: pressed is dark.
//
//   <button type="button" class="btn btn-circle btn-ghost" data-theme-switch aria-label="Theme">
//     <span class="swap swap-theme" aria-hidden="true">…sun…moon…screen…</span>
//   </button>

import { readPrefix } from "@abgin/core/config";
import type { Scope } from "@abgin/core/lifecycle";
import { defineBehavior, type Behavior } from "./behavior.ts";
import { createLiveAnnouncer } from "./live-region.ts";

/** What a switch can be set to: a mode, or the system's own. */
export type ThemeChoice = "light" | "dark" | "system";

/** Detail of the `abgin:theme` event, sent on the switch after it changed the theme of its region. */
export interface ThemeDetail {
  /** The theme now set, such as `dark`, `sadaf-dark`, or `auto` and `sadaf` that follow the system. */
  readonly theme: string;
  /** The mode it shows now. */
  readonly scheme: "light" | "dark";
  /** What was chosen. */
  readonly choice: ThemeChoice;
  /** The element whose `data-theme` changed: the page or a region. */
  readonly region: HTMLElement;
}

/** The words of a switch with three choices: its name and each choice. Its label reads "Theme: Dark". */
export interface ThemeSwitchLabels {
  readonly name: string;
  readonly light: string;
  readonly dark: string;
  readonly system: string;
}

export interface ThemeSwitchOptions {
  /**
   * Offers the system's own mode as a third choice, on a button whose swap has a third piece (default true).
   * `data-system="off"` on a switch turns it off for that switch.
   */
  readonly system?: boolean;
  /**
   * The words, for another language. `data-label`, `data-label-light`, `data-label-dark` and `data-label-system` on a
   * switch come first.
   */
  readonly labels?: Partial<ThemeSwitchLabels>;
}

const LABELS: ThemeSwitchLabels = { name: "Theme", light: "Light", dark: "Dark", system: "System" };

/** Where a switch of the page keeps the choice: `light`, `dark` or `system`. */
export const THEME_STORAGE_KEY = "abgin-theme";

/** The attribute a switch with three choices shows its choice in, for its swap: `light`, `dark` or `system`. */
export const THEME_CHOICE_ATTRIBUTE = "data-abgin-theme-choice";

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

/** The theme of a family that follows the system: `auto` for the built-in ones, else the family's own name. */
function systemOf(pair: readonly [string, string]): string {
  return pair[0] === "light" ? "auto" : pair[0].replace(/-light$/, "");
}

/**
 * Puts the remembered choice on the page. Call it as early as you can, before the page is drawn, so a dark page never
 * flashes light: in a small script in the head, or on the server from a cookie of your own.
 */
export function restoreTheme(root: HTMLElement = document.documentElement): void {
  const saved = readChoice();
  if (saved !== "light" && saved !== "dark" && saved !== "system") return;
  const name = `data-${readPrefix(root)}theme`;
  const pair = pairOf(root, name);
  if (pair.includes("none")) return;
  root.setAttribute(name, saved === "system" ? systemOf(pair) : pair[saved === "dark" ? 1 : 0]);
}

/** A light and dark switch with options of its own. `themeSwitch` is the one with the defaults. */
export function createThemeSwitch(options: ThemeSwitchOptions = {}): Behavior {
  return defineBehavior({
    name: "theme-switch",
    setup(element, scope) {
      setup(element, scope, options);
    },
  });
}

export const themeSwitch: Behavior = /* @__PURE__ */ createThemeSwitch();

function setup(element: HTMLElement, scope: Scope, options: ThemeSwitchOptions): void {
  const doc = element.ownerDocument;
  const view = doc.defaultView;
  if (!view) return;
  const name = `data-${readPrefix(doc.documentElement)}theme`;
  const region = element.parentElement?.closest<HTMLElement>(`[${name}]`) ?? doc.documentElement;
  const page = region === doc.documentElement;
  const system = view.matchMedia("(prefers-color-scheme: dark)");
  const checkbox = element instanceof view.HTMLInputElement ? element : null;
  // Three choices: a button whose swap has a piece for the system, unless it or the options say no.
  const three =
    !checkbox &&
    options.system !== false &&
    element.getAttribute("data-system") !== "off" &&
    (element.querySelector(".swap")?.querySelectorAll(":scope > :not(input)").length ?? 0) >= 3;
  const word = (key: keyof ThemeSwitchLabels): string =>
    element.getAttribute(key === "name" ? "data-label" : `data-label-${key}`) ?? options.labels?.[key] ?? LABELS[key];
  const say = three ? createLiveAnnouncer(scope, doc.body) : null;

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
  // The choice the region shows: a mode its theme holds, or the system's.
  const choiceOf = (): ThemeChoice =>
    (/(?:^|-)(light|dark)$/.exec(region.getAttribute(name) ?? "")?.[1] as ThemeChoice | undefined) ?? "system";
  // Its name says the choice, on the button or in the tooltip that names it.
  const label = (text: string): void => {
    const by = element.getAttribute("aria-labelledby");
    const tip = by ? doc.getElementById(by) : null;
    if (tip) tip.textContent = text;
    else element.setAttribute("aria-label", text);
  };
  const sync = (): void => {
    control.hidden = hidden || pairOf(region, name).includes("none");
    if (checkbox) checkbox.checked = isDark();
    else if (three) {
      const choice = choiceOf();
      element.setAttribute(THEME_CHOICE_ATTRIBUTE, choice);
      element.removeAttribute("aria-pressed");
      label(`${word("name")}: ${word(choice)}`);
    } else element.setAttribute("aria-pressed", String(isDark()));
  };
  const choose = (choice: ThemeChoice): void => {
    const pair = pairOf(region, name);
    const theme = choice === "system" ? systemOf(pair) : pair[choice === "dark" ? 1 : 0];
    if (pair.includes("none")) return;
    region.setAttribute(name, theme);
    if (page) writeChoice(choice);
    sync();
    say?.announce(`${word("name")}: ${word(choice)}`);
    element.dispatchEvent(
      new CustomEvent<ThemeDetail>("abgin:theme", {
        bubbles: true,
        detail: { theme, scheme: isDark() ? "dark" : "light", choice, region },
      }),
    );
  };
  const NEXT: Record<ThemeChoice, ThemeChoice> = { light: "dark", dark: "system", system: "light" };

  if (page) restoreTheme(region);
  sync();
  if (checkbox)
    scope.listen(checkbox, "change", () => {
      choose(checkbox.checked ? "dark" : "light");
    });
  else
    scope.listen(element, "click", (event) => {
      if (event.defaultPrevented) return;
      if (three) choose(NEXT[choiceOf()]);
      else choose(isDark() ? "light" : "dark");
    });
  // The system, or another switch or script, changed the theme: every switch shows it.
  scope.listen(system, "change", sync);
  scope.track(new MutationObserver(sync)).observe(region, { attributes: true, attributeFilter: [name] });
}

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
