// Small things the engines share: where a language is in force, starting once, playing a motion once. Development
// only, until the packs ship.

/** Whether `design` is the style in force where `element` is: the nearest data-design wins, so a region of another
    style inside it keeps its own. With a class prefix the attribute is data-<prefix>design. */
export const inStyle = (element: Element, design: string, prefix = ""): boolean =>
  element.closest(`[data-${prefix}design]`)?.getAttribute(`data-${prefix}design`) === design;

/** The class prefix the document's Abgin CSS declares (--ab-prefix), read as @abgin/core reads it (readPrefix). */
export function prefixOf(doc: Document): string {
  const raw = getComputedStyle(doc.documentElement).getPropertyValue("--ab-prefix").trim();
  const value = raw.replace(/^(["'])(.*)\1$/, "$2");
  return /^[a-z][a-z0-9]*-$/.test(value) ? value : "";
}

/** `selector` with `prefix` on its class names: `.btn:not(.btn-ghost)` becomes `.ab-btn:not(.ab-btn-ghost)`. */
export const withPrefix = (selector: string, prefix: string): string =>
  prefix ? selector.replace(/\.(?=[a-z])/g, `.${prefix}`) : selector;

const watched = new WeakMap<Document, Set<string>>();

/** Runs `start` once per document and language: watching twice changes nothing. */
export function once(doc: Document, design: string, start: () => void): void {
  const seen = watched.get(doc) ?? new Set<string>();
  watched.set(doc, seen);
  if (seen.has(design)) return;
  seen.add(design);
  start();
}

/** Plays `keyframes` on `element` under the id `id`, stopping an earlier one with that id first, so quick changes don't
    pile up. */
export function playOnce(
  element: HTMLElement,
  id: string,
  keyframes: Keyframe[] | PropertyIndexedKeyframes,
  timing: KeyframeAnimationOptions,
): void {
  for (const running of element.getAnimations()) if (running.id === id) running.cancel();
  const animation = element.animate(keyframes, timing);
  animation.id = id;
}
