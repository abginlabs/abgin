// A count that changes: a badge whose number changes moves, the way the style there says (../engine.ts). Only a change
// inside a badge counts: a badge that arrives with a page stays still. Reduced motion keeps it still.

import { prefixOf, withPrefix } from "./dom.ts";

/** Badges whose count moves when it changes. */
const COUNTS = ".badge, .tabbar-badge, .indicator-item";

/** Watches a document for counts that change in badges, and hands each to `move`. */
export function watchCounts(doc: Document, move: (badge: HTMLElement) => void): void {
  const prefix = prefixOf(doc);
  const counts = withPrefix(COUNTS, prefix);
  const observer = new MutationObserver((records) => {
    const changed = new Set<HTMLElement>();
    for (const record of records) {
      const at = record.target instanceof Element ? record.target : record.target.parentElement;
      const badge = at?.closest<HTMLElement>(counts);
      if (badge) changed.add(badge);
    }
    for (const badge of changed) move(badge);
  });
  observer.observe(doc.documentElement, { subtree: true, childList: true, characterData: true });
}
