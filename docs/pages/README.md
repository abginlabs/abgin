# Pages of the documentation

Every page people read on the website is one file in this folder. The website takes them from each release, so a change
here changes the website, and nothing has to be done there.

| File | What it is |
|---|---|
| `<name>.ts` | One page: a sentence, the samples, the list of classes, and a few closed rows |
| `<name>.demo.ts` | What the samples of that page do by script. Few pages need one |
| `map.json` | The sidebar: the groups, and the pages in them |
| `index.json` | The version of every page. A tool writes it |
| `releases/<version>.ts` | What a version brings, for the changelog. `next.ts` is the version to come |
| `kit/page.ts` | What a page can have, with a sentence about each part, and the lists of colors and sizes |
| `kit/release.ts` | What a file of the changelog can have |
| `kit/widget.ts` | The pages of the widgets, which are all told in the same way |
| `kit/move.ts` | The area, the cards and the icons in the samples of Move |
| `kit/icons.json` | The drawings of the icons in the samples, from the free set of Hugeicons |
| `pictures/` | The photos in the samples, from Unsplash, cropped and small |

A page is short and shows things. The document in `docs/components/<name>.md` is the other half: it says everything,
for people who read the repository, and each page leads to it.

## The version of a page

`since` names the version a page is written for. The page also serves every later version, until it changes: when the
card stays the same until 0.8.0, its page of 0.4.0 is the page of 0.5.0, 0.6.0 and 0.7.0 too. The website keeps the
old page beside the new one, and each version shows its own.

You don't have to think of it. After a change, run:

```sh
pnpm run docs:pages
```

It compares every page with the last release. A page that is new or changed gets `since: "next"`, and
`pnpm run release:version` turns that into the number of the release. CI fails when a page says the wrong version.

When a component is removed, delete its page and its place in `map.json`. The website keeps the page for the versions
that had the component.

## The changelog

The changelog of the website is short: one sentence about the version, the new components as tiles, one line for each
change, and what people have to rename. `CHANGELOG.md` is the other half and says everything.

When you change what people see or write, add a line to `releases/next.ts` in the same commit. If the file isn't there,
yours is the first change since the last release, so write it:

```ts
import type { Release } from "../kit/release.ts";

export const release: Release = {
  date: "next",
  lead: "Quieter menus, and a calendar that reads better.",
  improved: [["menu dropdown", "The chosen row stands out more."]],
  fixed: [["calendar", "Today keeps its ring in Clay."]],
};
```

- **A line** begins with the pages it is about, by their names in this folder, and says what is different in one
  sentence of 90 letters at most. Say what people notice, not what you did in the code. One line may name a few pages.
- **New pages need no line.** A tool finds them and shows their tiles. A group that is new as a whole, such as the
  widgets, is one tile.
- **`renamed`** has the old text and the new one, for every name that changed or is gone.
- **`quiet`** names the pages of components that changed too and need no line: nobody can see it, or another line tells
  it already.
- **`lead`** is about the whole version. Read it again whenever you add something big.

`pnpm run check:pages` compares the packages with the last release, and fails when a component changed and has no line.
CI runs it, so a release can't forget one. `pnpm run release:version` gives the file its number and its day.

`node tools/docs-pages.ts notes 0.6.0` prints the same text with links, for the release on GitHub.

## Write a page

`button.ts` is the model, and `card.ts` is a short one.

1. **`lead`:** one sentence that says what it is for. Not how it is built.
2. **`samples`:** the most important part. Each one is written once, and that text becomes the real component, the code
   people read, and the code they copy. The usual order:
   1. Basic: the smallest markup that works, as people need it most often
   2. What it is used for, one sample for each: with an icon, with a picture, in a form
   3. Looks: colors, then kinds such as soft and outline, then sizes
   4. States: chosen, busy, with an error, disabled
3. **`classes`:** every class of the component, in groups. Each class once.
4. **`rows`:** what few people need, closed at the end: its script, `Customize` with the custom properties,
   `Accessibility`, `Right-to-left`.
5. **`tile`:** its small picture on the page of all components, and in `also` the other words people search for, such as
   “switch” for a toggle.
6. **`sheets`:** the stylesheets that `standard.css` doesn't bring, such as `table`, or `widgets/gauge` for one of
   another package. The test names the ones you forgot.

Then give it a place in `map.json`.

### A widget

`widget-<name>.ts` calls `widgetPage`, which draws the widget, its three sizes and its colors. You write its name, its
content and what is special about it. `widget-gauge.ts` is a short one, `widget-countdown.ts` one with a script. A
widget that is empty until its script runs needs `still`, its picture for the page of all components.

### The guide of a framework

`setup-<name>.ts` calls `setupPage`, which gives every guide the same steps: install, styles, script, see that it works.
You write what differs, and one or two samples of what only this framework has. Try the code in a new app before you
finish. The Installation page finds the guide by itself; its place is in the group Frameworks of `map.json`.

### Taste

`taste.ts` and `taste-<name>.ts` say how to use, set and switch a taste. They never list the tastes or describe one by
one: the website shows those on `/taste/`, and reads them from the package. So a new taste needs no change here. Nowruz is
the example on all of these pages.

### Rules

- **Minimal.** A page is about its component and nothing else. Leave out what a sample already shows.
- **A sample holds the component alone.** No made-up app around it. Only what belongs to the edge of a screen, such as a
  tab bar or a floating button, gets a `screen`.
- **A note is one sentence,** and only when the sample can't explain itself.
- **Mark what matters.** `[[card-soft]]` prints that part bold. Mark the one thing a sample is about.
- **Real words.** “Saffron rice, ready in forty minutes”, not “Card title, some text”.
- **Never light and dark beside each other,** and never the six styles in a row. The top bar changes them for the whole
  page. A sample must look right in all of them.
- **No background of your own.** The website puts a photo behind glass, and only there. Set `plain` where a photo would
  hide what you show, such as colors.
- **Colors are `oklch()`, and gaps are the named ones,** as everywhere in Abgin.
- **Write for people.** Short, plain sentences to “you”. No “simply”, no “powerful”, no praise. Code for a
  framework stands in its guide, `setup-<name>.ts`, and nowhere else.
- **An icon** is `{{plus}}`, or `{{plus.icon}}` to give it a class. A new one goes into `kit/icons.json`.

### Samples that do something

Most samples need no script: `autoInit` runs on every page. When one needs more, such as an upload that goes nowhere, put
it into `<name>.demo.ts` with a function `start(page, scope, site)`. `site` is all it knows about the website, so an old
page keeps working when the website changes; `kit/page.ts` lists what it has. Use `live` when the page needs other markup
than people should copy.

## Before you finish

```sh
pnpm run build
pnpm run docs:pages
pnpm exec vitest run tests/unit/docs-pages.spec.ts
```

The test fails when a component has no page, when a class is missing, listed twice or made up, when a setting doesn't
exist, and when two ids or headings are the same.

Then look at the page itself in Standard, Glass, Clay, Neumorphism, Jelly and Skeuo, light and dark, wide and as narrow
as a phone. In the website's folder, `npm run docs:local` shows the pages from the framework's folder beside it.
