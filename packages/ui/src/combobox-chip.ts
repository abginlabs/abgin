// What a select of many and tags share: the field the script makes in place of the control, and its chips, which pop in
// when they come and shrink away when they go.

import type { Scope } from "@abgin/core/lifecycle";
import { motionScale, moveTogether } from "@abgin/core/motion";

/** The sizes of a chip for each size of the field: a chip stands inside it with room around. */
const SIZES: Readonly<Record<string, string>> = { xs: "xs", sm: "xs", md: "sm", lg: "md", xl: "lg" };

/** A field in the look of `control`: the same classes, those of the control's own kind turned into those of an input. */
export function fieldFor(control: HTMLElement, prefix: string): HTMLDivElement {
  const field = control.ownerDocument.createElement("div");
  const kind = new RegExp(`^${prefix}(select|input)(?=-|$)`);
  const classes = [...control.classList].map((name) => name.replace(kind, `${prefix}input`));
  field.className = [...new Set([`${prefix}input`, ...classes, `${prefix}combobox-field`])].join(" ");
  return field;
}

/**
 * Two initials of a name. Letters of a script that joins them (Persian, Arabic) keep apart with a thin space: a letter
 * on its own sweeps under the next one, so without the space م and ر would still read as one word.
 */
export function initialsOf(name: string): string {
  const letters =
    name
      .match(/(?<!\S)\S/gu)
      ?.slice(0, 2)
      .join("") ?? "";
  return letters.replace(/(?<=\p{Script=Arabic})(?=\p{Script=Arabic})/gu, "\u2009").toLocaleUpperCase();
}

/** A picture for an option: `data-image` (a flag, a logo) or `data-avatar` (a person, round), or initials. */
export function pictureOf(option: HTMLElement, label: string, prefix: string): HTMLElement | null {
  const { image, avatar } = option.dataset;
  if (image === undefined && avatar === undefined) return null;
  const doc = option.ownerDocument;
  const box = doc.createElement("span");
  // An avatar: square for a flag or a logo, round for a person.
  box.className = `${prefix}avatar ${prefix}combobox-picture`;
  if (avatar === undefined) box.classList.add(`${prefix}avatar-square`);
  const src = image ?? avatar;
  if (src) {
    const img = doc.createElement("img");
    img.src = src;
    img.alt = "";
    img.loading = "lazy";
    box.append(img);
  } else box.textContent = initialsOf(label);
  return box;
}

/** A chip with a remove button, in the size that fits `field`. */
export function chipFor(
  field: HTMLElement,
  prefix: string,
  label: string,
  picture: HTMLElement | null,
  remove: string,
): HTMLElement {
  const doc = field.ownerDocument;
  const size = /(?:^|\s)\S*input-(xs|sm|lg|xl)(?:\s|$)/.exec(field.className)?.[1] ?? "md";
  const chip = doc.createElement("span");
  chip.className = `${prefix}chip ${prefix}chip-${SIZES[size] ?? "sm"} ${prefix}combobox-chip`;
  if (picture) chip.append(picture);
  const text = doc.createElement("span");
  text.className = `${prefix}combobox-chip-text`;
  text.textContent = label;
  const button = doc.createElement("button");
  button.type = "button";
  button.className = `${prefix}chip-remove ${prefix}combobox-remove`;
  button.tabIndex = -1;
  button.setAttribute("aria-label", remove);
  chip.append(text, button);
  return chip;
}

/** The chip shrinks away; then it goes, and the chips after it close the gap as one. */
export function dropChip(chip: HTMLElement, done: () => void): void {
  const rest = [...(chip.parentElement?.children ?? [])].filter(
    (other): other is HTMLElement => other !== chip && other instanceof HTMLElement,
  );
  const scale = motionScale(chip);
  const go = (): void => {
    moveTogether(rest, done);
  };
  if (!scale || !chip.isConnected) {
    go();
    return;
  }
  chip.inert = true;
  const style = getComputedStyle(chip);
  const [, amount = "120", unit = "ms"] = /([\d.]+)(m?s)/.exec(style.getPropertyValue("--ab-duration-fast")) ?? [];
  // A chip taken away while it still pops in leaves from where it is, not from its full size.
  const now = { opacity: style.opacity, scale: style.scale === "none" ? "1" : style.scale };
  for (const running of chip.getAnimations()) running.cancel();
  chip
    .animate([now, { opacity: 0, scale: "0.6" }], {
      duration: Number(amount) * (unit === "s" ? 1000 : 1) * scale,
      easing: "ease-in",
      fill: "forwards",
    })
    .finished.then(go, go);
}

/**
 * What the browser, the page or a server finds wrong with `control` shows on what people see in its place: `aria-invalid`
 * on each of `shown`, and the words about it on the first. Returns what looks again after the value changed.
 */
export function followWrong(
  control: HTMLInputElement | HTMLSelectElement,
  scope: Scope,
  ...shown: readonly [HTMLElement, ...HTMLElement[]]
): () => void {
  /** The browser wouldn't send it. */
  let refused = false;
  const copy = (to: HTMLElement, name: string, value: string | null): void => {
    if (value) to.setAttribute(name, value);
    else to.removeAttribute(name);
  };
  const tell = (): void => {
    refused &&= !control.validity.valid;
    copy(shown[0], "aria-describedby", control.getAttribute("aria-describedby"));
    for (const each of shown) copy(each, "aria-invalid", refused ? "true" : control.getAttribute("aria-invalid"));
  };
  scope.listen(control, "invalid", () => {
    refused = true;
    tell();
  });
  scope.track(new MutationObserver(tell)).observe(control, { attributeFilter: ["aria-invalid", "aria-describedby"] });
  tell();
  return tell;
}
