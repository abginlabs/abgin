// Small things the engines share: where a language is in force, starting once, playing a motion once. Development
// only, until the packs ship.

/** Whether `design` is the style in force where `element` is: the nearest data-design wins, so a region of another
    style inside it keeps its own. */
export const inStyle = (element: Element, design: string): boolean =>
  element.closest("[data-design]")?.getAttribute("data-design") === design;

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
