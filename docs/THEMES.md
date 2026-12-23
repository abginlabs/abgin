# Make your own theme

Abgin comes with a light and a dark theme. To make it look like your brand, pick your colors and a few other things,
and let Abgin work out the rest: the text color on your buttons, a dark version of each color, and how much glass a
label needs to stay readable. Every color is checked for contrast the way the built-in themes are, so whatever you
pick, text stays readable in light, in dark, and on glass.

## The quick way: the theme builder

Open the theme builder (`examples/documentation/theme-builder.html` in the repository). Pick a primary color and, if
you like, a secondary and an accent; choose the grays, corners, density, glass, and motion. Both previews, light and
dark, change as you go, in Standard and in Glass. Then copy the CSS, save it as `theme.css`, and load it after the
Abgin stylesheets:

```html
<link rel="stylesheet" href="./abgin/css/abgin.css" />
<link rel="stylesheet" href="./theme.css" />
```

The address of the builder keeps your choices (`?primary=%230a84ff&grays=warm`), so you can send a link to the theme
to someone else.

## In your build

The builder runs `@abgin/css/theme`, and so can your build. It needs the tokens of the Abgin version you install, which
come with the package:

```js
import { createTheme, themeCss } from "@abgin/css/theme";
import tokens from "@abgin/css/tokens.json" with { type: "json" };
import { writeFileSync } from "node:fs";

const theme = createTheme({ primary: "#0a84ff", grays: "warm", roundness: 1.5 }, tokens);
if (theme.problems.length) throw new Error(theme.problems.join("\n"));
writeFileSync("theme.css", themeCss(theme));
```

Making the theme in your build means it follows any change to the built-in themes when you update Abgin.

## What you can pick

| Choice | Values | What it changes |
|---|---|---|
| `primary` | a color: `#0a84ff`, `rgb(10 132 255)`, or `oklch(62% 0.2 255)` | Buttons, links, selection, and the focus ring |
| `secondary`, `accent` | a color | The `secondary` and `accent` colors of every component |
| `grays` | `cool` (built-in), `neutral`, `warm`, `brand` | The tint of the page, the grays, the borders, and the shadows. `brand` takes the hue of your primary |
| `roundness` | `0` (square) to `2`, built-in `1` | Every corner: controls, containers, and small marks |
| `density` | `compact`, `regular` (built-in), `roomy` | The height and padding of controls, and the spacing unit |
| `glass` | `clear`, `regular` (built-in), `frosted` | How see-through the Glass material is. A `data-material` attribute still picks another one for part of a page |
| `motion` | `relaxed`, `regular` (built-in), `quick` | How fast things move. Reduced motion still turns motion off |

Anything you leave out stays as the built-in themes have it.

## What it does with your colors

- **In light, your color stays as you picked it**, as long as its text can be read on it. White text needs a color
  dark enough; a light color such as yellow gets dark text instead, as on an iPhone. If neither reads at 4.5:1, the
  color gets just a little deeper.
- **In dark, a dark color gets lighter**, so it stands out on the dark page. Navy becomes a soft blue; colors that are
  already light stay as they are.
- **The focus ring takes the hue of your primary** and keeps 9:1 against its halo, so it shows next to any color.
- **Colored text, such as links, mixes in some of the text color** where it needs to, so it reads on every background
  and on glass. The more your color needs, the more it gets; on a white page, a yellow link turns olive.
- **Glass gets its own floors.** The fill behind labels on glass is as opaque as your colors need, in every material,
  `vivid` included.

`theme.problems` lists anything that fails, and `theme.hints` anything that passes but may not look as you meant, such
as a primary so close to the page color that solid buttons barely show. The builder shows both, with every check and
its ratio.

## A theme of its own

By default a theme takes the place of the built-in light and dark themes, and `data-theme="auto"` follows the system.
To keep the built-in themes and add yours next to them, give it a name:

```js
themeCss(theme, { name: "ocean" });
```

```html
<section data-theme="ocean">…</section>
<section data-theme="ocean-dark">…</section>
```

A named theme declares every token, so it looks the same inside a light or a dark page.

## Ready-made themes

`@abgin/css` comes with ready-made themes, each a light and a dark one: `sadaf`, `nilufar` and `simin`, the colors
Clay, Jelly and Skeuo are made in. Themes have Persian names of their own, apart from the styles: Sadaf (صدف) is
mother-of-pearl, Nilufar (نیلوفر) the water lily, Simin (سیمین) silvery, and the built-in light and dark are Abgineh
(آبگینه). Ten more come from palettes of six colors each: `zomorrod` (زمرد, emerald), `golnar` (گلنار,
pomegranate blossom), `khazar` (خزر, the Caspian), `lajevard` (لاجورد, lapis), `zarin` (زرین, golden), `golab` (گلاب,
rosewater), `sabzeh` (سبزه, the new green of Nowruz), `firuzeh` (فیروزه, turquoise), `banafsheh` (بنفشه, violet) and
`kavir` (کویر, the desert). Six more cover common needs: `mahtab` (مهتاب, moonlight), near pure white with a soft
aqua; `abnus` (آبنوس, ebony), black, white and warm gray; `zaferan` (زعفران, saffron); `pesteh` (پسته, pistachio);
`arghavan` (ارغوان, the Judas tree blossom), a vivid magenta pink; and `yalda` (یلدا, the longest night), indigo,
pomegranate and candle gold. Each one works with every style. Load one after Abgin and set its name, or its name with `-dark`:

```css
@import "@abgin/css/themes/sadaf.css";
```

```html
<section data-theme="sadaf">…</section>
<section data-theme="sadaf-dark">…</section>
```

`@abgin/css/themes.json` lists them, with their labels and files. `selectCss` adds the ones your pages set; a theme
set from a value it can't read, such as `data-theme="{{ $theme }}"` or a setting people pick, goes in its `themes`
option (`selection.unread` lists those places). A style made in one of them (its manifest names it as
`"theme"`) wears it by itself where its theme is a built-in one, so a Clay region needs no theme file to look like
Clay.

Each style's own theme was made for that style, and it reads with every other style too: the style tests check the
text of each pair, on every surface and small colored piece, in light and dark.

A theme file keeps each color exactly as it is written while the words on it read at 4.5:1 on the plain color, as a
screen shows it (in steps of 1/255, two of them nearer the words, as a browser's gradients land). A color that doesn't
reach that moves away from its words by the least that does. Khazar's and Zarin's light primaries move a little this
way; Zomorrod, Golnar, Golab, Sabzeh, Firuzeh and Kavir keep the very colors of their palettes.

The styles light and shade colored pieces: a button, a badge or an avatar is a little lighter at the top. On a color
close to 4.5:1 that light would make the words harder to read, so the build works out how much of it each color still
reads with, from 0 to 1, and writes it in the theme as `--ab-private-shading-<color>` (only where it is less than 1).
The piece passes it to the style as `--ab-part-shading`, and every style lights the piece only that much: such a
button looks a little flatter, and its words still read. A theme set inside another starts again with all of it.

### Add one

A ready-made theme is two small DTCG files in `packages/css/tokens/themes`, `<name>.tokens.json` and
`<name>-dark.tokens.json`. Each holds the colors (`color`, the same names as the built-in themes) and the text shares
(`ink`, from 0 to 1), and names the other half under `$extensions["dev.abgin.theme"]`, with its label and scheme, and
if you like `native`, its name in its own script (`"native": "صدف"`), which `themes.json` passes on. A theme a style
is made in can also give, under `others`, the colors other styles wear in its place, when the file's own are tuned for
its style alone (Sadaf, Nilufar and Simin do).
The build turns each pair into `themes/<name>.css` and a line of `themes.json`; the gallery's Colors dial and the
contrast tests of every style find it there by themselves. Nothing else needs to change.

## A few rules

- **Load the theme last**, after every Abgin stylesheet, the glass ones and `glass/vivid.css` included. It writes into
  the same `abgin.tokens` layer, and the later rule wins.
- **Change colors through the theme, not by hand.** A color token set in your own CSS keeps the floors and text shares
  worked out for the built-in color, and those can be wrong for yours. Setting `--ab-color-primary` on one part of a
  page is fine for a quick test, but make the theme for anything people will see.
- **Reduced motion and reduced transparency still win.** The motion choice only applies where people allow motion, and
  the glass choice only where the browser can blur.
