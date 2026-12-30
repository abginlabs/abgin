// Finding the page for a wish in plain words: "pick a date", "a bar at the bottom of the phone".

import type { Knowledge, KnownPage } from "./knowledge.ts";

/** Words that say nothing about what somebody looks for. */
const EMPTY = new Set(
  (
    "a an and any are as at be by can component components could create do element for from get have how i in into is it its like make me " +
    "my need of on one or please show some something such that the their them there these they this to ui up us use user users want way we what " +
    "when where which who with you your page people person abgin html css class classes simple nice new"
  ).split(" "),
);

/** What other libraries and people call the same thing. */
const ALIKE: Readonly<Record<string, string>> = {
  autocomplete: "combobox",
  bottom: "sheet tabbar dock",
  burger: "sidebar drawer navbar",
  cmdk: "command",
  collapse: "accordion",
  collapsible: "accordion",
  colour: "color-field color-well",
  confirm: "modal",
  confirmation: "modal",
  datagrid: "data-table",
  date: "date-field calendar",
  dialog: "modal",
  faq: "accordion",
  graph: "chart",
  hamburger: "sidebar drawer navbar",
  header: "navbar hero appbar",
  lightbox: "gallery",
  loading: "spinner loader progress",
  login: "field input code-entry",
  notification: "toast alert",
  notifications: "toast alert",
  otp: "code-entry",
  palette: "command",
  password: "input",
  photo: "gallery background",
  popup: "modal popover",
  signin: "field input code-entry",
  skeleton: "skeleton",
  slider: "range carousel",
  slideshow: "carousel",
  snackbar: "toast",
  switch: "toggle",
  tag: "chip badge",
  tags: "chip",
  upload: "file-input",
  verification: "code-entry",
  wizard: "steps",
};

const stem = (word: string): string => (word.length > 3 && !word.endsWith("ss") ? word.replace(/(?:es|s)$/, "") : word);

const wordsOf = (text: string): string[] =>
  text
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word.length > 1);

interface Entry {
  readonly page: KnownPage;
  readonly weights: ReadonlyMap<string, number>;
}

/** Every word of a page, and how much it says about the page. */
function entryOf(page: KnownPage): Entry {
  const weights = new Map<string, number>();
  const add = (text: string, weight: number): void => {
    for (const word of new Set(wordsOf(text).map(stem))) weights.set(word, Math.max(weights.get(word) ?? 0, weight));
  };
  add(page.text.replace(/```[\s\S]*?```/g, ""), 0.5);
  add(page.group, 1);
  add([...page.text.matchAll(/^## (.+)$/gm)].map(([, title = ""]) => title).join(" "), 2);
  add(page.lead, 4);
  add(page.also, 7);
  add(`${page.id} ${page.title}`, 9);
  return { page, weights };
}

const entries = new WeakMap<Knowledge, readonly Entry[]>();

/** The pages that fit best, the best one first. */
export function findPages(knowledge: Knowledge, wish: string, limit = 8): readonly KnownPage[] {
  let all = entries.get(knowledge);
  if (!all) entries.set(knowledge, (all = knowledge.pages.map(entryOf)));

  const asked = wordsOf(wish);
  const words = [...new Set(asked.filter((word) => !EMPTY.has(word)).map(stem))];
  const alike = new Set(asked.flatMap((word) => ALIKE[word]?.split(" ") ?? []));
  const phrase = asked.join("-");
  // A word that stands on few pages says more than one that stands on many.
  const rarity = new Map(
    words.map((word) => {
      const pages = all.filter(({ weights }) => weights.has(word)).length;
      return [word, Math.log(1 + all.length / (1 + pages))] as const;
    }),
  );
  return all
    .map(({ page, weights }) => {
      let score = 0;
      for (const word of words) score += (weights.get(word) ?? 0) * (rarity.get(word) ?? 0);
      if (alike.has(page.id)) score += 25;
      if (phrase === page.id || phrase === page.title.toLowerCase().replaceAll(" ", "-")) score += 100;
      // Most wishes are about a part of a page. A guide comes first only when it fits clearly better.
      if (page.kind === "component") score *= 1.25;
      return { page, score };
    })
    .filter(({ score }) => score > 3)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ page }) => page);
}

/** How many letters have to change to get from one word to the other. */
export function distance(from: string, to: string): number {
  let row = Array.from({ length: to.length + 1 }, (_, index) => index);
  for (let i = 1; i <= from.length; i++) {
    const next = [i];
    for (let j = 1; j <= to.length; j++)
      next.push(
        Math.min((row[j] ?? 0) + 1, (next[j - 1] ?? 0) + 1, (row[j - 1] ?? 0) + (from[i - 1] === to[j - 1] ? 0 : 1)),
      );
    row = next;
  }
  return row[to.length] ?? 0;
}

/** The name that was most likely meant, if one is close enough. */
export function nearest(name: string, names: Iterable<string>): string | undefined {
  let best: string | undefined;
  let least = Math.max(1, Math.floor(name.length / 5)) + 1;
  for (const other of names) {
    if (Math.abs(other.length - name.length) >= least) continue;
    const steps = distance(name, other);
    if (steps < least) [best, least] = [other, steps];
  }
  return best;
}
