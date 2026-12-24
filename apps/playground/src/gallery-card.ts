// The settings of one card in the gallery: what each component can change, read from its own data (components.json and
// its specimen), as a bar of Abgin's controls in the card's head. A card's settings are its own: they override the
// page's dials for that card only, and live in the address after its name (#button?color=error&size=lg&variant=soft),
// so a link opens the card as it was shown. Development only.

import {
  COLORS,
  FIELD_LOOKS,
  ALIGNS,
  HOLDS,
  holds,
  needsFrame,
  opens,
  placedAt,
  SIDES,
  specimenOf,
  THEMES,
  title,
  type Choice,
  type Component,
  type FieldLook,
  type Look,
} from "./gallery-shared.ts";

export interface CardSettings {
  color?: string | undefined;
  size?: string | undefined;
  variant?: string | undefined;
  shape?: string | undefined;
  option?: string | undefined;
  state?: string | undefined;
  /** Whether a menu, popover or dialog is shown open in place. Closed unless turned on: its button opens it for real. */
  open?: boolean | undefined;
  side?: string | undefined;
  align?: string | undefined;
  theme?: Look["theme"] | undefined;
  /** How long its hold-to-confirm buttons are held, in milliseconds. */
  hold?: string | undefined;
  /** The look of the fields in this card, over the page's Field look. */
  field?: FieldLook | undefined;
}

/** The settings without the ones that are back to as written. */
export const tidy = (settings: CardSettings): CardSettings =>
  Object.fromEntries(Object.entries(settings).filter(([, value]) => value !== undefined));

const THEME_CHOICES = [...THEMES, "both"] as const;
const looks: readonly string[] = FIELD_LOOKS;
const capital = (word: string): string => word.charAt(0).toUpperCase() + word.slice(1).replace(/-/g, " ");

/** What a component offers, each list from its data. A list left empty gets no control. */
export function offers(c: Component): {
  colors: readonly string[];
  sizes: readonly string[];
  variants: readonly string[];
  shapes: readonly string[];
  options: readonly string[];
  states: readonly string[];
  opens: boolean;
} {
  const s = specimenOf(c);
  const m = c.modifiers;
  const states = Object.keys(s.states ?? {});
  // A bar, a shell or a phone screen fills a frame of its own: only its states and its theme change there.
  if (needsFrame(s)) return { colors: [], sizes: [], variants: [], shapes: [], options: [], states, opens: false };
  // The field-* classes of the field component are the looks, set with the Field look control. A button's outline is a
  // variant of its own.
  const look = (word: string): boolean => c.base === "field" && looks.includes(word);
  return {
    colors: m.color ? COLORS : [],
    sizes: m.size,
    variants: m.variant.filter((variant) => !look(variant)),
    shapes: m.shape,
    options: (s.options ?? [...m.layout, ...m.own]).filter((option) => !look(option)),
    states,
    opens: opens(c),
  };
}

/** The settings in an address, keeping only what the component offers. */
export function settingsFrom(c: Component, params: URLSearchParams): CardSettings {
  const offer = offers(c);
  const one = (key: string, list: readonly string[]): string | undefined => {
    const value = params.get(key);
    return value !== null && list.includes(value) ? value : undefined;
  };
  const found: CardSettings = {
    color: one("color", offer.colors),
    size: one("size", offer.sizes),
    variant: one("variant", offer.variants),
    shape: one("shape", offer.shapes),
    option: one("option", offer.options),
    state: one("state", offer.states),
    open: offer.opens && params.get("open") === "on" ? true : undefined,
    side: placedAt(c)
      ? one(
          "side",
          SIDES.map(([value]) => value),
        )
      : undefined,
    align: placedAt(c)
      ? one(
          "align",
          ALIGNS.map(([value]) => value),
        )
      : undefined,
    theme: one("theme", THEME_CHOICES) as Look["theme"] | undefined,
    hold: holds(c)
      ? one(
          "hold",
          HOLDS.map(([value]) => value),
        )
      : undefined,
    field: one("field", FIELD_LOOKS) as FieldLook | undefined,
  };
  return tidy(found);
}

/** The settings as an address: only what was changed. */
export function paramsOf(settings: CardSettings): string {
  const q = new URLSearchParams();
  for (const [key, value] of Object.entries(settings) as [string, string | boolean | undefined][])
    if (value !== undefined) q.set(key, typeof value === "boolean" ? (value ? "on" : "off") : value);
  return q.toString();
}

/** What the specimen shows with these settings. */
export const choiceOf = (c: Component, settings: CardSettings): Choice => ({
  ...(settings.color ? { color: settings.color } : {}),
  ...(settings.size ? { size: settings.size } : {}),
  ...(settings.variant ? { variant: settings.variant } : {}),
  ...(settings.shape ? { shape: settings.shape } : {}),
  ...(settings.option ? { option: settings.option } : {}),
  ...(settings.state ? { state: settings.state } : {}),
  ...(settings.side ? { side: settings.side } : {}),
  ...(settings.align ? { align: settings.align } : {}),
  ...(settings.hold ? { hold: settings.hold } : {}),
  ...(offers(c).opens && settings.open === true ? { open: true } : {}),
});

// ---- The bar ----

function select(id: string, name: string, label: string, first: string, list: readonly string[], current = ""): string {
  const options = [["", first], ...list.map((each) => [each, capital(each)])]
    .map(
      ([value = "", text = ""]) => `<option value="${value}"${value === current ? " selected" : ""}>${text}</option>`,
    )
    .join("");
  return `<select class="select select-xs" id="${id}" name="${name}" aria-label="${label}">${options}</select>`;
}

function segmented(name: string, label: string, list: readonly (readonly [string, string])[], current: string): string {
  const items = list
    .map(
      ([value, text]) =>
        `<label class="segmented-item"><input type="radio" name="${name}" value="${value}"${value === current ? " checked" : ""} />${text}</label>`,
    )
    .join("");
  return `<fieldset class="segmented segmented-xs" aria-label="${label}">${items}</fieldset>`;
}

/**
 * The bar of a card: color, size, variant, field look and theme in sight; shape, option, state and open behind More.
 * The controls are quiet (no filled button): the card's one main thing is its specimen. `pageTheme` is the page's.
 */
export function barOf(c: Component, settings: CardSettings, pageTheme: Look["theme"]): string {
  const offer = offers(c);
  const id = (key: string): string => `cs-${c.name}-${key}`;
  const name = title(c.name);
  const parts: string[] = [];
  if (offer.colors.length) {
    const wells = offer.colors
      .map(
        (color) =>
          `<input class="color-well color-well-xs color-well-${color}" type="radio" name="${id("color")}" value="${color}" aria-label="${capital(color)}"${color === settings.color ? " checked" : ""} />`,
      )
      .join("");
    parts.push(
      `<fieldset class="color-well-group g-bar-colors" data-key="color"><legend class="visually-hidden">Color</legend>${wells}</fieldset>`,
    );
  }
  if (offer.sizes.length)
    parts.push(
      `<span data-key="size">${segmented(
        id("size"),
        "Size",
        offer.sizes.map((size) => [size, size] as const),
        settings.size ?? (offer.sizes.includes("md") ? "md" : ""),
      )}</span>`,
    );
  if (offer.variants.length)
    parts.push(
      `<span data-key="variant">${select(id("variant"), id("variant"), "Variant", "Default variant", offer.variants, settings.variant)}</span>`,
    );
  // A panel beside its control: which side, and where along it.
  const placed = placedAt(c);
  if (placed)
    parts.push(
      `<span data-key="side">${segmented(id("side"), "Side", SIDES, settings.side ?? placed[0])}</span>`,
      `<span data-key="align">${segmented(id("align"), "Align", ALIGNS, settings.align ?? placed[1])}</span>`,
    );
  // How long a button you hold to confirm takes.
  if (holds(c))
    parts.push(`<span data-key="hold">${segmented(id("hold"), "Hold time", HOLDS, settings.hold ?? "1200")}</span>`);
  // Shown once the card knows that the field looks change its component (see takesFieldLook).
  parts.push(
    `<span data-key="field" hidden>${select(id("field"), id("field"), "Field look", "Page look", FIELD_LOOKS, settings.field)}</span>`,
  );
  parts.push(
    `<span data-key="theme">${segmented(
      id("theme"),
      "Theme",
      THEME_CHOICES.map((theme) => [theme, capital(theme)] as const),
      settings.theme ?? pageTheme,
    )}</span>`,
  );
  const more: string[] = [];
  const labelled = (key: string, label: string, control: string): string =>
    `<div class="g-more-row" data-key="${key}"><label class="field-label" for="${id(key)}">${label}</label>${control}</div>`;
  if (offer.shapes.length)
    more.push(
      labelled("shape", "Shape", select(id("shape"), id("shape"), "Shape", "Default", offer.shapes, settings.shape)),
    );
  if (offer.options.length)
    more.push(
      labelled(
        "option",
        "Option",
        select(id("option"), id("option"), "Option", "None", offer.options, settings.option),
      ),
    );
  if (offer.states.length)
    more.push(
      labelled("state", "State", select(id("state"), id("state"), "State", "Rest", offer.states, settings.state)),
    );
  if (offer.opens)
    more.push(
      `<label class="field-inline" data-key="open"><input class="toggle toggle-xs" type="checkbox" role="switch" switch name="${id("open")}"${settings.open === true ? " checked" : ""} /><span class="field-label">Shown open</span></label>`,
    );
  if (more.length)
    parts.push(
      `<button type="button" class="btn btn-ghost btn-xs" popovertarget="${id("more")}">More</button>` +
        `<div class="popover popover-sm g-more" popover id="${id("more")}" role="dialog" aria-label="More settings for ${name}">${more.join("")}</div>`,
    );
  parts.push(
    `<button type="button" class="btn btn-ghost btn-xs g-bar-reset" data-reset${paramsOf(settings) ? "" : " hidden"}>Reset</button>`,
  );
  return `<div class="g-card-bar" role="group" aria-label="Settings for ${name}" data-card="${c.name}">${parts.join("")}</div>`;
}

/** The setting a control in the bar changes, and its new value; undefined puts the card back as written. */
export function readControl(
  c: Component,
  control: HTMLInputElement | HTMLSelectElement,
): readonly [keyof CardSettings, CardSettings[keyof CardSettings]] | undefined {
  const key = control.closest<HTMLElement>("[data-key]")?.dataset["key"] as keyof CardSettings | undefined;
  if (!key) return undefined;
  if (key === "open") return [key, control instanceof HTMLInputElement && control.checked ? true : undefined];
  const value = control.value;
  if (key === "size" && value === "md") return [key, undefined];
  if (key === "hold" && value === "1200") return [key, undefined];
  return [key, value || undefined];
}

/**
 * Which of these components the field looks change: each specimen is drawn without a look and with two, and any change
 * in the fill, edge or depth of a control or the boxes around it says so. It reads the CSS itself, so a new field component gets the control by itself. All are
 * asked at once, so the page is styled three times in all, not three times a card. Nothing fades while it asks.
 */
export function takeFieldLook(columns: readonly HTMLElement[]): boolean[] {
  const asked = columns.map((column) => ({
    column,
    had: [...column.classList].filter((name) => name.startsWith("field-")),
    // A look paints the control, or the box around it (a group, a code's cells): the controls and two boxes up.
    everything: [
      ...new Set(
        [...column.querySelectorAll<HTMLElement>("input, select, textarea")].flatMap((control) =>
          [control, control.parentElement, control.parentElement?.parentElement].filter(
            (element): element is HTMLElement => element instanceof HTMLElement && element !== column,
          ),
        ),
      ),
    ],
  }));
  const read = (everything: readonly HTMLElement[]): string =>
    everything
      .map((element) => {
        const style = getComputedStyle(element);
        return `${style.backgroundColor}|${style.backgroundImage}|${style.boxShadow}|${style.borderBlockEndColor}|${style.borderBlockStartWidth}`;
      })
      .join("\n");
  const probed = asked.filter((each) => each.everything.length);
  for (const { column } of probed) column.classList.add("g-probing");
  const before = probed.map((each) => read(each.everything));
  const changed = probed.map(() => false);
  for (const look of ["underline", "solo-inverted"]) {
    for (const { column, had } of probed) column.classList.remove(...had, "field-underline");
    for (const { column } of probed) column.classList.add(`field-${look}`);
    probed.forEach((each, index) => {
      changed[index] ||= read(each.everything) !== before[index];
    });
  }
  for (const { column, had } of probed) {
    column.classList.remove("field-solo-inverted", "g-probing");
    column.classList.add(...had);
  }
  return asked.map((each) => {
    const index = probed.indexOf(each);
    return index >= 0 && (changed[index] ?? false);
  });
}
