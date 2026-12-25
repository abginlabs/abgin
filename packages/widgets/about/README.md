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

| Key       | What it says                                                                                    |
| --------- | ----------------------------------------------------------------------------------------------- |
| `design`  | It is another design of a widget, and its name: `{ of: "gauge", name: "Needle" }`               |
| `names`   | A better name for a field, by its selector: `{ "li > b": "Number" }`                            |
| `show`    | A part people may leave out: `{ "li > meter": "Bars" }`                                         |
| `options` | A setting of the whole widget                                                                   |
| `rows`    | A setting of one row                                                                            |
| `most`    | How many rows or numbers it has room for                                                        |
| `follow`  | A bar that follows the number beside it: `{ in: "li", read: "b", to: "meter", by: "sum" }`      |
| `written` | What the widget's script, a chart or `follow` writes, so nobody is asked for it                 |
| `without` | Settings of an Abgin part that do nothing here, by their label: `["Corners"]`                   |
| `twins`   | Things in the same order as the rows, such as the ring of each row                              |
| `icons`   | Icons that fit this widget best, shown before all the others                                    |

A setting has a `label`, what it is (`as`), and where it is kept: `set` for a CSS variable, `attr` for an attribute,
`class` for one of several classes, `has` for one class. `types.ts` has every key with a line about it.

What follows a number can count it in several ways, in `by`: its `percent`, its share of the `first` one, of the biggest
(`most`) or of all together (`sum`), the `number` as it is, how many `letters` it has, or two ends on one `scale`. It
goes `to` a meter, a variable of the row, or the row's `twin`. A variable with a `#` is kept on the list, with the place
of the row for the `#`: `--ab-breakdown-#`.

A chart whose marks the page writes itself, such as candles, is one option `as: "marks"`: `marks` names the numbers of a
mark, and `ends` says how far the scale goes.

A design has the group of its widget and a title of its own, for the search. When people change from one design to
another, the generator takes the title, the value, the note, the rows and the numbers of a chart along, as far as both
have them. So give the same thing the same class in every design.

The build (`pnpm --filter @abgin/widgets run build`) writes `index.ts` from the files here. It stops when a widget has no
file, when its CSS or script reads a setting that the file does not offer, or when a design doesn't belong to a widget,
so nothing is forgotten.

The package has all of it as `@abgin/widgets/about`, for tools that show or edit widgets: `ABOUTS`, and the types. The
stylesheets of all widgets together are in `@abgin/widgets/about/all.css`. An app needs neither, and pays nothing for
them.
