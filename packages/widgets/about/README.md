# One file for each widget

The widget generator (`apps/playground/widget-generator.html`) lets people change a widget and copy its HTML. It has no
code for any single widget. Everything it needs to know is in one small file here, named after the widget, and the
playground's widgets page and the browser tests read the same file.

```ts
// about/number.ts, for .widget-number
import type { About } from "./types.ts";

const about: About = {
  title: "Number",
  group: "Numbers", // a new group shows up by itself
  text: "One value, how it changed, and where it comes from.",
  find: "kpi stat sales", // other words people search for
  needs: ["badge", "meter"], // the Abgin parts it is made of
  script: "autoInit", // only if it lives: autoInit for Abgin's parts, or the name its own file exports
  look: ["glow", "oklch(52% 0.18 262)", 50], // sweep, glow or tint, the color, the turn; null for the page's look
  empty: "No sales yet",
  error: "Can't reach the shop",
  html: `…`, // the sample, as on its page of the docs: medium, and in the look of the page
};
export default about;
```

From the sample the generator makes, without a word from you:

- a field for every text, icon and picture, and rows that people add, remove and move
- the settings of every Abgin part in it: badge, meter, avatar, chart, button and so on
- everything that all widgets share: size, color, gradient, picture, corners, room, edge, shadow, shine, letters and
  states

Only what the widget has of its own needs a line:

| Key       | What it says                                                                                                                |
| --------- | --------------------------------------------------------------------------------------------------------------------------- |
| `names`   | A better name for a field, by its selector: `{ "li > b": "Number" }`                                                        |
| `show`    | A part people may leave out: `{ "li > meter": "Bars" }`                                                                     |
| `options` | A setting of the whole widget                                                                                               |
| `rows`    | A setting of one row                                                                                                        |
| `follow`  | A bar that follows the number beside it: `{ in: "li", read: "b", to: "meter", by: "sum" }`, or by `first`, `percent`, `scale` |
| `written` | What the widget's script writes, so nobody is asked for it                                                                  |
| `twins`   | Things in the same order as the rows, such as the ring of each row                                                          |
| `icons`   | Icons that fit this widget best, shown before all the others                                                                |

A setting has a `label`, what it is (`as`), and where it is kept: `set` for a CSS variable, `attr` for an attribute,
`class` for one of several classes, `has` for one class. `types.ts` has every key with a line about it.

The build (`pnpm --filter @abgin/widgets run build`) writes `index.ts` and `index.css` from the files here. It stops when a widget has
no file, or when its CSS or script reads a setting that the file does not offer, so nothing is forgotten. The package on
npm does not contain this folder.
