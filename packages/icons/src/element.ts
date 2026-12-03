// <ab-icon name="home-01"> for pages without a build step. The element renders an icon of a registered set into
// itself; the set is registered once, in a module. Importing this module defines nothing: call defineIconElement.

import type { IconColor, IconOptions, IconSet, IconSize } from "./index.js";

export interface IconElementOptions {
  /** The custom element name. Default `ab-icon`. */
  readonly tagName?: string;
}

const SIZES: readonly string[] = ["xs", "sm", "md", "lg", "xl"];
const COLORS: readonly string[] = ["primary", "secondary", "accent", "neutral", "info", "success", "warning", "error"];
const OBSERVED = ["name", "label", "size", "color", "flip", "spin", "stroke-width"] as const;

/**
 * Defines the icon element for a set. Attributes: `name` (required), `label` (makes the icon meaningful), `size`,
 * `color`, `flip`, `spin`, and `stroke-width`. Without a label the icon is decorative. Returns the element class, or
 * `undefined` where custom elements are not available (server rendering).
 */
export function defineIconElement(
  set: IconSet,
  options: IconElementOptions = {},
): CustomElementConstructor | undefined {
  const tagName = options.tagName ?? "ab-icon";
  if (typeof customElements === "undefined" || typeof HTMLElement === "undefined") return undefined;
  const existing = customElements.get(tagName);
  if (existing) return existing;

  class AbginIcon extends HTMLElement {
    static readonly observedAttributes: readonly string[] = OBSERVED;

    connectedCallback(): void {
      this.update();
    }

    attributeChangedCallback(): void {
      if (this.isConnected) this.update();
    }

    private update(): void {
      const name = this.getAttribute("name");
      if (!name || !set.has(name)) {
        this.replaceChildren();
        return;
      }
      const size = this.getAttribute("size");
      const color = this.getAttribute("color");
      const label = this.getAttribute("label");
      const stroke = this.getAttribute("stroke-width");
      const own: IconOptions = {
        ...(label ? { label } : {}),
        ...(size && SIZES.includes(size) ? { size: size as IconSize } : {}),
        ...(color && COLORS.includes(color) ? { color: color as IconColor } : {}),
        ...(this.hasAttribute("flip") ? { flip: true } : {}),
        ...(this.hasAttribute("spin") ? { spin: true } : {}),
        ...(stroke ? { strokeWidth: stroke } : {}),
      };
      // The element itself is only a wrapper: the SVG carries the icon class and the accessible name.
      this.style.display = "contents";
      this.innerHTML = set.render(name, own);
    }
  }

  customElements.define(tagName, AbginIcon);
  return AbginIcon;
}
