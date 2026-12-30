// The contents list of an article (`toc`): this marks the link of the part that is read with aria-current="location" while
// the page scrolls, in the page or in a box of its own, and keeps it in sight in a long list. With `data-toc="<id>"` it
// also writes the list, from the titles of the element with that id, and again when they change: for text from an editor
// or a server that has no list of its own. Titles without an id get one from their words, in any language.

import { readPrefix } from "@abgin/core/config";
import type { Scope } from "@abgin/core/lifecycle";
import { defineBehavior, type Behavior } from "./behavior.ts";
import { followReading } from "./reading.ts";

/** Words as an id: lowercase letters and digits of any script, with hyphens between them. */
const idOf = (words: string): string =>
  words
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "") || "part";

/** Mount it on each `toc`, or let `@abgin/ui/auto` do it. */
export const toc: Behavior = /* @__PURE__ */ defineBehavior({
  name: "toc",
  setup(root: HTMLElement, scope: Scope) {
    const doc = root.ownerDocument;
    const prefix = readPrefix(doc.documentElement);
    const source = root.getAttribute(`data-${prefix}toc`);
    const article = source ? doc.getElementById(source) : null;

    if (article) {
      const [from = 2, to = 3] = (root.getAttribute(`data-${prefix}toc-levels`) ?? "2-3").split("-").map(Number);
      let written = "";
      const write = (): void => {
        const titles = [...article.querySelectorAll<HTMLElement>("h1, h2, h3, h4, h5, h6")]
          .map((title) => ({ title, level: Number(title.localName[1]), words: title.textContent.trim() }))
          .filter(({ title, level, words }) => {
            const left = title.closest(`.${prefix}prose-exclude, [hidden], dialog`);
            return words && level >= from && level <= to && !(left && article.contains(left));
          });
        for (const { title, words } of titles) {
          if (title.id) continue;
          const id = idOf(words);
          let free = id;
          for (let n = 2; doc.getElementById(free); n++) free = `${id}-${String(n)}`;
          title.id = free;
        }
        const now = JSON.stringify(titles.map(({ title, level, words }) => [title.id, level, words]));
        if (now === written) return;
        written = now;
        const list = doc.createElement("ol");
        list.className = `${prefix}toc-list`;
        // The lists that are open, the deepest last, each with the level of its titles.
        const open = [{ list, level: titles[0]?.level ?? from }];
        for (const { title, level, words } of titles) {
          while (open.length > 1 && level < (open.at(-1)?.level ?? 0)) open.pop();
          const above = open.at(-1);
          const last = above?.list.lastElementChild;
          if (above && last && level > above.level) {
            const inner = doc.createElement("ol");
            inner.className = list.className;
            last.append(inner);
            open.push({ list: inner, level });
          }
          const item = doc.createElement("li");
          const link = doc.createElement("a");
          link.className = `${prefix}toc-part`;
          link.href = `#${encodeURIComponent(title.id)}`;
          link.textContent = words;
          item.append(link);
          open.at(-1)?.list.append(item);
        }
        const old = root.querySelector(`.${prefix}toc-list`);
        if (old) old.replaceWith(list);
        else root.append(list);
      };
      let frame = 0;
      const view = doc.defaultView;
      write();
      scope
        .track(
          new MutationObserver(() => {
            frame ||=
              view?.requestAnimationFrame(() => {
                frame = 0;
                write();
              }) ?? 0;
          }),
        )
        .observe(article, { childList: true, subtree: true, characterData: true });
      scope.onDispose(() => view?.cancelAnimationFrame(frame));
    }

    followReading(
      root,
      scope,
      () => [...root.querySelectorAll<HTMLAnchorElement>(`a.${prefix}toc-part[href*="#"]`)],
      () => root,
    );
  },
});
