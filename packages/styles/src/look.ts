// The look switcher (@abgin/styles/look): visitors choose the style, the colors, and light, dark or the device's
// setting, in a <form class="look-switch">. It lives here, with the styles, since it is the one script that names them:
// a behavior of @abgin/ui never knows the style (LOOK_CONTRACT.md section 7). It sets the choice through configure(),
// shows only the styles and colors the page has loaded, and remembers a choice made for the whole page. Each part is
// found by its data-look, so the names of the radio buttons are yours.
//
//   <form class="look-switch" data-look-switch aria-label="Look">
//     <fieldset class="field" data-look="style"><legend class="field-label">Style</legend>
//       <div class="chip-group"><label class="chip"><input type="radio" name="style" value="standard" /> Standard</label>…</div>
//     </fieldset>
//     <fieldset class="field" data-look="colors"><legend class="field-label">Colors</legend>
//       <div class="chip-group"><label class="chip"><input type="radio" name="colors" value="own" /> …</label>…</div>
//     </fieldset>
//     <fieldset class="field"><legend class="field-label">Light or dark</legend>
//       <div class="look-switch-mode">
//         <button type="button" class="btn btn-circle btn-ghost" aria-pressed="false" aria-label="Dark" data-look="dark">
//           <span class="swap swap-theme" aria-hidden="true">sun, moon</span></button>
//         <label class="field-inline"><input class="toggle" type="checkbox" role="switch" switch data-look="system" /> …</label>
//       </div>
//     </fieldset>
//   </form>
//
// A dark button whose swap has a third piece, a screen, goes from light to dark, to the device's setting, and back, as
// the light and dark switch of @abgin/ui does: its name says the choice ("Theme: System", from data-label and
// data-label-light, -dark and -system), and a screen reader hears the new one. The system toggle is then not needed.

import { configure, readPrefix, resolve } from "@abgin/core/config";

/** What a visitor chose. `colors` is `own`, the colors each style brings, or a family of themes such as `sadaf`. */
export interface Look {
  readonly style: string;
  readonly colors: string;
  readonly mode: "light" | "dark" | "system";
}

const WORDS = { name: "Theme", light: "Light", dark: "Dark", system: "System" } as const;
const NEXT = { light: "dark", dark: "system", system: "light" } as const;

/** Where a switcher of the whole page keeps the choice. */
export const LOOK_STORAGE_KEY = "abgin-look";

/** The styles a switcher can offer; a page offers those it has loaded. */
export const LOOK_STYLES: readonly string[] = ["standard", "glass", "neumorphism", "clay", "jelly", "skeuo"];

/**
 * The theme for a choice of colors and light or dark: `dark`, `auto`, `sadaf-dark`, `sadaf` (which follows the
 * device, as `auto` does).
 */
export function themeOf(colors: string, mode: Look["mode"]): string {
  if (colors === "own" || colors === "") return mode === "system" ? "auto" : mode;
  return mode === "system" ? colors : `${colors}-${mode}`;
}

/** The look a theme stands for: its family of colors, and light or dark. */
function lookOf(theme: string): Pick<Look, "colors" | "mode"> {
  if (theme === "auto") return { colors: "own", mode: "system" };
  if (theme === "light" || theme === "dark") return { colors: "own", mode: theme };
  const mode = /-(light|dark)$/.exec(theme)?.[1] as "light" | "dark" | undefined;
  return mode ? { colors: theme.slice(0, -mode.length - 1), mode } : { colors: theme, mode: "system" };
}

/**
 * What the page has loaded, of the styles and the color families asked about. Each style fills the surface slots on
 * its own region (Glass marks it); a family's themes give colors the light theme doesn't. All are measured at once, in
 * one probe outside the flow, so the page works out its styles once.
 */
function loaded(
  doc: Document,
  styles: readonly string[],
  families: readonly string[],
): { has: Set<string>; dots: Map<string, readonly [main: string, page: string]> } {
  const prefix = readPrefix(doc.documentElement);
  const probe = doc.createElement("div");
  probe.hidden = true;
  const one = (options: { style?: string; theme?: string }): HTMLElement => {
    const element = doc.createElement("i");
    configure(options, { root: element, prefix });
    probe.append(element);
    return element;
  };
  const styled = styles.map((style) => [style, one({ style })] as const);
  const light = one({ theme: "light" });
  const colored = families.map((family) => [family, one({ theme: family })] as const);
  doc.body.append(probe);
  const colors = (element: Element): string => {
    const css = getComputedStyle(element);
    return ["--ab-color-primary", "--ab-color-base-100", "--ab-color-base-content"]
      .map((name) => css.getPropertyValue(name).trim())
      .join(" ");
  };
  const has = new Set<string>(["standard", "own"]);
  for (const [style, element] of styled) {
    const css = getComputedStyle(element);
    if (
      style === "glass"
        ? css.getPropertyValue("--ab-private-glass").trim() === "1"
        : css.getPropertyValue("--ab-surface-control-fill").trim() !== ""
    )
      has.add(style);
  }
  const plain = colors(light);
  const dot = (element: Element): readonly [string, string] => {
    const css = getComputedStyle(element);
    return [css.getPropertyValue("--ab-color-primary").trim(), css.getPropertyValue("--ab-color-base-100").trim()];
  };
  const dots = new Map<string, readonly [string, string]>();
  for (const [family, element] of colored) {
    // The colors each style brings are those of its light theme, whatever family the page shows now.
    if (family === "own") dots.set(family, dot(light));
    else if (colors(element) !== plain) {
      has.add(family);
      dots.set(family, dot(element));
    }
  }
  probe.remove();
  return { has, dots };
}

function readSaved(): Partial<Look> | null {
  try {
    const saved = JSON.parse(globalThis.localStorage.getItem(LOOK_STORAGE_KEY) ?? "null") as unknown;
    return saved && typeof saved === "object" ? saved : null;
  } catch {
    return null;
  }
}

function writeSaved(look: Look): void {
  try {
    globalThis.localStorage.setItem(LOOK_STORAGE_KEY, JSON.stringify(look));
  } catch {
    // Not remembered (a private window, blocked storage); the switcher still works.
  }
}

/**
 * Puts the remembered look on the page. Call it as early as you can, before the page is drawn, so the page never
 * flashes in another look: in a small script in the head.
 */
export function restoreLook(root: HTMLElement = document.documentElement): void {
  const saved = readSaved();
  if (!saved) return;
  const prefix = readPrefix(root);
  if (saved.style) configure({ style: saved.style }, { root, prefix });
  if (saved.colors && saved.mode) configure({ theme: themeOf(saved.colors, saved.mode) }, { root, prefix });
}

/** A switcher at work; `stop()` lets go of it. */
export interface LookSwitch {
  /** The look now chosen. */
  readonly look: () => Look;
  stop(): void;
}

/**
 * Starts a switcher. It changes the look of the region it sits in, the nearest element with `data-theme`, or of the
 * page, and remembers it only for the page. It sends `abgin:look` from the form after each change.
 */
export function startLook(form: HTMLFormElement): LookSwitch {
  const doc = form.ownerDocument;
  const view = doc.defaultView ?? globalThis;
  const prefix = readPrefix(doc.documentElement);
  const region = form.parentElement?.closest<HTMLElement>(`[data-${prefix}theme]`) ?? doc.documentElement;
  const page = region === doc.documentElement;
  const system = view.matchMedia("(prefers-color-scheme: dark)");
  const dark = form.querySelector<HTMLButtonElement>('[data-look="dark"]');
  const follow = form.querySelector<HTMLInputElement>('input[data-look="system"]');
  const three = (dark?.querySelector(".swap")?.querySelectorAll(":scope > :not(input)").length ?? 0) >= 3;
  const word = (key: "name" | Look["mode"]): string =>
    dark?.getAttribute(key === "name" ? "data-label" : `data-label-${key}`) ?? WORDS[key];
  // Where a screen reader hears the new choice of a dark button with three: made once it is first needed.
  let said: HTMLElement | null = null;
  const say = (text: string): void => {
    if (!said) {
      said = doc.createElement("span");
      said.setAttribute("role", "status");
      said.className = "visually-hidden";
      form.append(said);
    }
    said.textContent = text;
  };
  const abort = new AbortController();
  const signal = abort.signal;

  if (page) restoreLook(region);
  const now = resolve(region, { prefix });
  let look: Look = { style: now.style, ...lookOf(now.theme) };

  const radios = (name: string): HTMLInputElement[] => [
    ...form.querySelectorAll<HTMLInputElement>(`[data-look="${name}"] input[type="radio"]`),
  ];
  /** Shows only what the page has. A stylesheet that loads later brings its choice in. */
  const offer = (): void => {
    const styles = radios("style");
    const colors = radios("colors");
    const { has, dots } = loaded(
      doc,
      styles.map((input) => input.value),
      colors.map((input) => input.value),
    );
    for (const input of [...styles, ...colors]) {
      const choice = input.closest("label") ?? input;
      if (choice.hidden === has.has(input.value)) choice.hidden = !has.has(input.value);
      // A family's dot shows its own colors, whatever the colors around it.
      const dot = choice.querySelector<HTMLElement>(".look-switch-swatch");
      const [main, page] = dots.get(input.value) ?? [];
      if (dot && main && page) {
        dot.style.setProperty("--ab-look-switch-main", main);
        dot.style.setProperty("--ab-look-switch-page", page);
      }
    }
  };
  /** The form shows the look. */
  const show = (): void => {
    for (const input of radios("style")) input.checked = input.value === look.style;
    for (const input of radios("colors")) input.checked = input.value === look.colors;
    const isDark = look.mode === "dark" || (look.mode === "system" && system.matches);
    if (dark && three) {
      dark.setAttribute("data-abgin-theme-choice", look.mode);
      dark.removeAttribute("aria-pressed");
      dark.setAttribute("aria-label", `${word("name")}: ${word(look.mode)}`);
    } else dark?.setAttribute("aria-pressed", String(isDark));
    if (follow) follow.checked = look.mode === "system";
  };
  const apply = (next: Look, remember: boolean): void => {
    look = next;
    configure({ style: look.style, theme: themeOf(look.colors, look.mode) }, { root: region, prefix });
    if (page && remember) writeSaved(look);
    show();
    form.dispatchEvent(new CustomEvent<Look>("abgin:look", { bubbles: true, detail: look }));
  };

  offer();
  show();
  form.addEventListener(
    "change",
    (event) => {
      const input = event.target;
      if (!(input instanceof view.HTMLInputElement)) return;
      const part = input.closest("[data-look]")?.getAttribute("data-look");
      if (input.type === "radio" && part === "style") apply({ ...look, style: input.value }, true);
      else if (input.type === "radio" && part === "colors") apply({ ...look, colors: input.value }, true);
      else if (input === follow)
        apply({ ...look, mode: input.checked ? "system" : system.matches ? "dark" : "light" }, true);
    },
    { signal },
  );
  dark?.addEventListener(
    "click",
    () => {
      if (three) {
        const mode = NEXT[look.mode];
        apply({ ...look, mode }, true);
        say(`${word("name")}: ${word(mode)}`);
      } else apply({ ...look, mode: dark.getAttribute("aria-pressed") === "true" ? "light" : "dark" }, true);
    },
    { signal },
  );
  // The form sends nothing: every choice takes effect at once.
  form.addEventListener(
    "submit",
    (event) => {
      event.preventDefault();
    },
    { signal },
  );
  // The device changed between light and dark: a look that follows it follows.
  system.addEventListener(
    "change",
    () => {
      if (look.mode === "system") apply(look, false);
    },
    { signal },
  );
  // A stylesheet that loads later can bring a style or colors in; pictures and the rest bring nothing.
  doc.addEventListener(
    "load",
    (event) => {
      if (event.target instanceof view.HTMLLinkElement && event.target.rel === "stylesheet") offer();
    },
    { capture: true, signal },
  );

  return {
    look: () => look,
    stop: () => {
      abort.abort();
    },
  };
}
