# @abgin/icons

Renders icons from any icon set as accessible SVG for the Abgin [Icon](https://abgin.dev/docs/components/icon/) class. It has no
dependencies, touches no DOM, and runs in the browser, in Node, and during server rendering, so icons can be rendered
at build time and no icon JavaScript reaches the page.

This package is also part of [`@abgin/abgin`](https://www.npmjs.com/package/@abgin/abgin), which has
all of Abgin in one install. There it is `@abgin/abgin/icons`.

## Entry points

| Import | Contents |
|---|---|
| `@abgin/icons` | `renderIcon`, `createIconSet`, `isIconData`, and the `hugeicons`, `fontAwesome`, and `lucide` presets |
| `@abgin/icons/react` | `iconComponent`, which makes a React (or Preact) component of a set |
| `@abgin/icons/element` | `defineIconElement`, which defines `<ab-icon name="…">` for pages without a build step |

## Use an icon set

Install the icon package you want next to Abgin, then make a set once and render icons by name.

```js
import { createIconSet, hugeicons } from "@abgin/icons";
import * as icons from "@hugeicons/core-free-icons";

export const icon = createIconSet({ icons, ...hugeicons, defaults: { strokeWidth: 1.5 } });

icon.render("home-01"); // decorative: aria-hidden="true"
icon.render("search-01", { label: "Search", size: "lg" }); // meaningful: role="img" and aria-label
```

Font Awesome and Lucide work the same way:

```js
import { createIconSet, fontAwesome, lucide } from "@abgin/icons";
import * as solid from "@fortawesome/free-solid-svg-icons";
import * as lucideIcons from "lucide";

const fa = createIconSet({ icons: solid, ...fontAwesome }); // fa.render("house")
const lu = createIconSet({ icons: lucideIcons, ...lucide }); // lu.render("house")
```

Your own files need no preset: pass SVG markup by name, or a lookup function.

```js
import { createIconSet } from "@abgin/icons";
import logo from "./logo.svg?raw";

const brand = createIconSet({ icons: { logo } });
```

## In React

`iconComponent` makes a component that draws the icons as real elements. Give it React's own `createElement`, and only the
icons you use, so no others reach the browser. `set.parts(name)` gives the attributes and the markup to any other
framework.

```jsx
import { createIconSet, hugeicons } from "@abgin/icons";
import { iconComponent } from "@abgin/icons/react";
import { Home01Icon, Search01Icon } from "@hugeicons/core-free-icons";
import { createElement } from "react";

const icons = { home: Home01Icon, search: Search01Icon };
export const Icon = iconComponent(createElement, createIconSet({ icons, ...hugeicons }));

<Icon name="home" />
<Icon name="search" label="Search" size="lg" className="icon-primary" />
```

## Options

| Option | Effect |
|---|---|
| `label` | Accessible name; without it the icon is decorative |
| `size` | `xs`, `sm`, `md`, `lg`, or `xl` (the `icon-*` size classes) |
| `color` | A semantic color (the `icon-*` color classes) |
| `flip` | Mirrors the icon in right-to-left text |
| `spin` | Turns the icon, for activity |
| `strokeWidth` | Replaces the stroke width of outline icons |
| `class`, `attributes` | Further classes and SVG attributes |

A preset is two optional fields: `svg`, the attributes every `<svg>` of the set needs, and `names`, the other spellings a
name may have. Write one for any other package. A set throws when a name does not exist, so a typo fails the build.

Icon data becomes markup as it is. Register icons from your dependencies or your own files, never from user input.
