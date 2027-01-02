// Where on the page a dialog belongs that a script opens: the largest part that looks like the place people came from. A page
// may have a dark part, one from right to left, or one in another style.

/** The part of the page that looks like the place `from` is in. */
export function regionOf(from: HTMLElement | undefined, doc: Document): HTMLElement {
  const sign = (el: Element): string => {
    const style = getComputedStyle(el);
    const token = (name: string): string => style.getPropertyValue(name);
    return [
      style.direction,
      token("--ab-color-base-100"),
      token("--ab-surface-overlay-shadow"),
      token("--ab-surface-control-shadow"),
    ].join();
  };
  let region = from;
  const own = from?.isConnected ? sign(from) : "";
  while (region?.parentElement && sign(region.parentElement) === own) region = region.parentElement;
  return !own || !region || region === doc.documentElement ? doc.body : region;
}
