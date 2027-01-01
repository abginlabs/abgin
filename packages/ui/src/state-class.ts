// A state that a script keeps in a class, such as `sidebar-collapsed`. React and libraries like it write the whole `class`
// of an element again when one of its classes changes, and know nothing of the one a person brought there by a press.

const kept = new WeakMap<Element, boolean>();

/**
 * Sets the class, and keeps what was set when other code writes the other classes of the element. Code that changes only
 * this class means it, so that stays.
 */
export function setState(element: Element, cls: string, on: boolean): void {
  element.classList.toggle(cls, on);
  const known = kept.has(element);
  kept.set(element, on);
  if (known) return;
  const others = (value: string | null | undefined): string | undefined =>
    value?.replace(cls, "").match(/\S+/g)?.join();
  new MutationObserver(([first]) => {
    const now = element.classList.contains(cls);
    if (now === kept.get(element)) return;
    if (others(first?.oldValue) === others(element.getAttribute("class"))) kept.set(element, now);
    else element.classList.toggle(cls, !now);
  }).observe(element, { attributeFilter: ["class"], attributeOldValue: true });
}
