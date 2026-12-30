// Numbers for people to read: the grouping and the decimal mark of the page's language, and the digits 0 to 9 everywhere.
// A page with Persian or Arabic digits has a font that draws them so.

/** `value` as the language around `element` writes it. */
export const written = (element: Element, value: number, options?: Intl.NumberFormatOptions): string =>
  value.toLocaleString(element.closest<HTMLElement>("[lang]")?.lang || undefined, {
    numberingSystem: "latn",
    ...options,
  });
