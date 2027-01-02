# Abgin release notes

## 0.11.0

With Abgin 0.11.0 the text editor TinyMCE looks like the rest of your app, many components got a finer look, and Abgin works as it
should in apps made with React and Livewire.

### What's new in 0.11.0

- **TinyMCE in Abgin's look.** Put your options into `tinymceLook`, as in `tinymce.init(tinymceLook({ selector: "#story" }))`, and
  load `@abgin/abgin/css/third-party/tinymce.css`. The buttons, menus, fields and dialogs of the editor are those of Abgin, in every
  style, every theme and dark mode. You install TinyMCE yourself. It has [its own license](third-party/tinymce.md#license).
- **A finer look.** The row you are on has a soft fill and heavier text, and no line beside it. A toast shows the time it has left,
  and waits while you point at it. A skeleton has a soft light, an accordion opens on a soft spring, and every style makes the stars
  of a rating from its own material.
- **More real glass.** In Glass, the countdown, the file input, progress, meters, menus and a pressed button are glass now.
- **A place for the work of others.** The documentation has a new part, Third-party. TinyMCE is the first.
- **At home in React and Next.js.** Sidebars, sheets, menus, tables and fields keep their state when React draws them again.
  `data-abgin-wait` keeps Abgin off a part that React has not taken over yet.
- **Files in a chat say how far they are.** `setFileState` shows a bar on the files of a `composer`, then a check or the message.
- **Repairs.** Among them the room around the days of a calendar, the chips of a combobox, tags that your own code changes, a split with Tailwind, and the colors of soft
  alerts, cards and tiles in Neumorphism.

The full list is in the [changelog](../CHANGELOG.md#0110---2027-01-02).

### Upgrading to 0.11.0

Update every `@abgin` package to 0.11.0 together. Two things may concern your app:

- A toast has no close button of its own any more, because it leaves by itself. One that stays (`duration: Infinity`) still has it,
  and so has every toast you give a `dismissLabel`. A toast with an action stays twice as long now, and no longer for good. Give it
  `duration: Infinity` if people must answer.
- `--ab-skeleton-dim` is gone. `--ab-skeleton-light` and `--ab-skeleton-beam` set the light of a skeleton.

## 0.10.0

With Abgin 0.10.0 one install brings everything: the components, the styles, the widgets, the moving windows and the tastes.

### What's new in 0.10.0

- **One install.** `npm install @abgin/abgin` is all of Abgin. One line brings the styles, `@import "@abgin/abgin/css";`, and one
  the behaviors, `import { start, tabs } from "@abgin/abgin"`. Visitors get only what you import.
- **Every part has its path.** What `@abgin/styles/clay.css` has is at `@abgin/abgin/styles/clay.css`. The same goes for `css`,
  `widgets`, `move`, `taste`, `icons`, `glass` and `tailwind`.
- **A quick start with everything.** `@abgin/abgin/css/all.css` has all components in one stylesheet. It is about three times as
  large as the standard one, so take the parts you need when the page is ready for visitors.
- **New apps are simpler.** `npm create @abgin` installs the one package, and the assistant that asks `@abgin/mcp` hears the same.
- **A repair.** The phone app of `npm create @abgin` builds again.

The full list is in the [changelog](../CHANGELOG.md#0100---2026-12-31).

### Upgrading to 0.10.0

Update every `@abgin` package to 0.10.0 together. No name changed, and the small packages stay. An app that uses them can stay as
it is.

- To move to the one install, remove the small packages, run `npm install @abgin/abgin`, and write `@abgin/abgin/` in place of
  `@abgin/` in your imports. What came from `@abgin/ui` or `@abgin/core` comes from `@abgin/abgin` itself.
- `@abgin/abgin` doesn't bring Tailwind. An app that uses `@abgin/abgin/tailwind` needs `tailwindcss` in its own `package.json`.

## 0.9.0

With Abgin 0.9.0 your AI assistant can ask Abgin by itself, and components stay whole while a server updates the page.

### What's new in 0.9.0

- **An MCP server.** `@abgin/mcp` runs on your computer beside your assistant. It finds the component for a wish, gives its exact
  code, helps to choose a style and a theme, and checks the finished page. It is free and needs no account:
  `claude mcp add abgin -- npx -y @abgin/mcp`, or the same command in [another assistant](../packages/mcp/README.md).
- **Whole after every update.** Livewire, Turbo and htmx bring a page back to the HTML of the server. A calendar, a chart or a
  toolbar now starts again by itself, and someone who types goes on typing: the text, the caret and an open list stay.
- **Screens with a part that scrolls.** `screen-scroll` lets a finger pull back such a screen too, and the event
  `abgin:screen-end` tells an app when a move has ended.
- **Long names in every icon grid.** `icon-grid-wrap` gives them a second line in a file window or a launcher.
- **Repairs.** Pressed glass keeps its shadow, the outer line of a split inside a split follows the hand, the buttons of a
  window bar keep their signs with Tailwind, and the line at a chosen row follows a very round corner.

The full list is in the [changelog](../CHANGELOG.md#090---2026-12-30).

### Upgrading to 0.9.0

Update every `@abgin` package to 0.9.0 together. No name changed.

- With Livewire, an update closes an open calendar and ends a voice recording. Put `wire:ignore` around those to keep them.
- For a theme file of your own, make its stylesheet again: `npx -p @abgin/create abgin-theme ocean.theme.json -o ocean.css`.

## 0.8.1

Abgin 0.8.1 repairs what fourteen whole apps found in 0.8.0, and brings the parts they had to build by hand.

### What's new in 0.8.1

- **A window in the cold.** `fog` lays fogged glass over a photo. People wipe it clear, drops run down, and it fogs up again.
- **Written by hand.** `handwriting` writes a line stroke by stroke, for a greeting or a signature.
- **Cards of any height.** `masonry` sets them in columns, close under each other, in the order of the page.
- **Beads on a string.** `beads` hang, swing and can be pulled, as a garland or a curtain.
- **Chats with a voice.** `voice` plays a voice message and records one, and each person in a group has a color.
- **An app with files.** `file-tabs` can be closed, sorted and dragged to another pane, and `menubar` holds File, Edit and View.
- **Windows side by side.** Rest on the maximize button of a window of Move and choose from six layouts.
- **Long articles.** `toc` is a contents list that can write itself, and `prose` has three more sizes.
- **Only what you use.** `@abgin/css/vite` reads your files and gives you their components, styles and themes.
- **Beside daisyUI or MaryUI.** A page shows how both live in one app.

The full list is in the [changelog](../CHANGELOG.md#081---2026-12-30).

### Upgrading to 0.8.1

Update every `@abgin` package to 0.8.1 together. No class has a new name. Three things changed:

- Pure glass (`data-material="clear"`) is clear by default. For the shade behind words and icons, add `data-glass-legible` to
  that part of the page.
- Glass letters of `display-text` have no drawn rim. `--ab-display-text-rim-width` brings it back.
- Abgin writes the digits 0 to 9 on every page. For Persian or Arabic digits, use a font that has them. `data-digits` is gone.

Two things to look at in your own project:

- **A theme file of your own.** Make its stylesheet again: `npx -p @abgin/create abgin-theme ocean.theme.json -o ocean.css`. The
  file from before knows nothing of the text font in colored widgets.
- **Class names you already use.** These are new in 0.8.1: `beads`, `chat-day`, `file-tabs`, `fog`, `handwriting`, `masonry`,
  `menubar`, `toc` and `voice`. If one of them is yours, rename yours or give Abgin a
  [prefix](INSTALLATION.md#6-prefix).

## 0.8.0

Abgin 0.8.0 turns every component into real glass, and brings app icons, an icon grid, a window bar and five more tastes.
Like every component, the new ones work in all six styles, light and dark, and from right to left.

### What's new in 0.8.0

- **Real glass.** With `data-material="clear"`, components become glass on a photo: cards, tables, chat bubbles, the
  dock and many more. A soft shade behind the letters keeps every word easy to read, and `data-glass-tint` gives all the
  glass in a part one tint.
- **App icons.** `app-icon` draws apps, folders and files in the shapes of iPhone, Android and Windows. A folder tips
  open and fans out its papers, and a sign shows a count, an update or a lock.
- **An icon grid.** `icon-grid` lays them out as a home screen, a desktop or a list of every app, and
  `@abgin/ui/icon-grid` lets people move them by mouse, finger or keyboard.
- **A window bar.** `window-bar` gives a window or a dialog its title and the buttons to minimize, maximize and close,
  as on a Mac or on Windows.
- **Five more tastes.** Valentine's Day, Midsummer, Halloween, Yalda and Orange.
- **For a talk with an AI.** `composer` is the field at the foot of a chat, and `chat-answer` an answer without a bubble.
- **More main colors.** `primaries` in a theme file, and `data-primary` on a card or a section.
- **Less CSS with Tailwind.** With several styles the CSS is about a quarter smaller.

The full list is in the [changelog](../CHANGELOG.md#080---2026-12-29).

### Upgrading to 0.8.0

Update every `@abgin` package to 0.8.0 together. Windows of Move have the new window bar, so rename these in your HTML
and load `@abgin/css/components/window-bar.css`:

| Before | Now |
|---|---|
| `move-window-bar` | `window-bar` |
| `move-window-title` | `window-bar-title` |
| `data-move-window-buttons="start"` | `data-window-bar="dots"` |

The bar draws its own signs, so the `data-move-icon-…` attributes and the code that drew the icons can go. Colored
buttons in Glass are stronger: `--ab-material-color-opacity` starts at 0.9 instead of 0.75.

## 0.7.0

Abgin 0.7.0 brings ten new components and a better select. Each one works in all six styles, light and dark, with a mouse,
a finger and the keyboard, and from right to left.

### What's new in 0.7.0

- **Photos that open large.** `gallery` lets people swipe, zoom and pull a photo away.
- **An order of their own.** With `sortable`, people drag a list, a board, a grid or the rows of a table.
- **More room where they need it.** `split` puts a line between two areas, as in a code editor.
- **A dock for your apps.** The icons of `dock` grow under the pointer in one wave and say which app is open.
- **A guide through your page.** `tour` lights up one part after another.
- **A calm start.** `loader` covers the page with your logo until it is really there, and opens in eight ways.
- **Two versions, one line.** `compare` lays them on each other, and people drag the line between them.
- **Your page in a device.** `mockup` draws a phone, a tablet, a laptop, a window or a browser around anything.
- **Back to the top, and a smooth way down.** `to-top` shows how far one has read, and `@abgin/ui/smooth-scroll` lets the
  page glide.
- **A select in your style.** The list it opens looks like the rest of your page, in Chrome, Edge and Safari 27. It stays
  the browser's own select. Firefox and phones keep their own list.
- **Nothing jumps.** A busy button keeps its width, and the knob and the calendar keep their place while a page loads.

The full list is in the [changelog](../CHANGELOG.md#070---2026-12-27).

### Upgrading to 0.7.0

Update every `@abgin` package to 0.7.0 together, and rename one class in your HTML:

| Before | Now |
|---|---|
| `list-item` | `list-row` |

On a closed select, an arrow key no longer changes the choice where the browser shows the new list. Enter or Space opens it.

## 0.6.0

Abgin 0.6.0 brings taste: one line dresses your whole app for a day or a season, and one setting takes it off again. It
also has an installation guide for every framework people asked about.

### What's new in 0.6.0

- **One line, a whole season.** The new package `@abgin/taste` lays a template over your theme, puts pictures on 22
  components and lets something fall for five seconds, once in a visit. Your HTML stays as it is, and nothing on the
  page moves out of its place.
- **Two tastes to start with.** `@abgin/taste/winter` has snow on the cards, a robin, a string of lights and a small
  village. `@abgin/taste/nowruz` has fresh grass, blossoms and a garden for the first day of spring. Both work in all
  six styles, light and dark, on a phone and from right to left.
- **You stay in charge.** The template, the pictures and the effect can be turned off alone. One attribute on a button
  or a checkbox lets the people who visit turn it all off, and their device remembers it. Errors, warnings and buttons
  that delete are never dressed, and screen readers don't hear of it.
- **Only the snow, please.** Snow, rain, stars and petals each come as an effect of their own.
- **Installation guides.** Laravel, Livewire, React, Next.js, Vue, Nuxt, Svelte, Angular, Astro, Django, Vite and plain
  HTML each have their own page with the same few steps.
- **Easier to read in Neumorphism.** The words under the numbers of a countdown have more ink in tinted themes.

The full list is in the [changelog](../CHANGELOG.md#060---2026-12-26). The names in `@abgin/taste` may still change while
it is new.

### Upgrading to 0.6.0

Update every `@abgin` package to 0.6.0 together. Nothing else changes in your pages. To try a taste, add the package and
one line to your script:

```sh
npm install @abgin/taste
```

```js
import "@abgin/taste/winter";
```

## 0.5.2

Abgin 0.5.2 is a small release. It mends glass that a page moves by itself, and gives one theme a new name.

### What's new in 0.5.2

- **Glass that moves stays glass.** When a script of your page moved a glass panel in every frame, such as a lens that
  drifts over a picture, the glass could turn flat on some page loads and stay that way. Now it stays drawn.
- **Khazar is now Caspian.** The theme with the sea blues has the name most people know the sea by. Its colors, light and
  dark, are the same.
- **Documentation you can play with.** The page about spacing has a card that shows its own gaps, with their names and
  sizes, while you change the density and the corners. The page of the glass engine has a lens you can drag over a video,
  and Move has its place among the components.

The full list is in the [changelog](../CHANGELOG.md#052---2026-12-26).

### Upgrading to 0.5.2

Update every `@abgin` package to 0.5.2 together. If you use the theme Khazar, search and replace:

| Before | Now |
|---|---|
| `data-theme="khazar"` | `data-theme="caspian"` |
| `data-theme="khazar-dark"` | `data-theme="caspian-dark"` |
| `@abgin/css/themes/khazar.css` | `@abgin/css/themes/caspian.css` |
| `@abgin/css/themes/khazar.theme.json` | `@abgin/css/themes/caspian.theme.json` |

The same goes for `"extends": "khazar"` in a theme file of your own, and for a name your app keeps, such as the look a
person has chosen. The old name does nothing anymore: the page then shows its default colors.

## 0.5.1

Abgin 0.5.1 makes glass keep up with you while you scroll, gives the widgets more than twice as many designs, and
clears away the small mistakes we found while writing the documentation. Nothing is renamed or removed, so coming from
0.5.0 you update the versions and your pages keep working.

### What's new in 0.5.1

- **Glass that is there before you are.** Bent glass is now prepared one screen ahead, so a panel, a button or a sample
  has its glass when it scrolls into view, and keeps it when you scroll back. Buttons that share one drop of glass no
  longer slide out of it while the page moves. On the first load the glass fades in over the plain look instead of
  jumping.
- **Widgets: 38 new designs.** The eleven widgets that show numbers and charts come in more shapes: a counter on flaps,
  rising water, a needle, candles, stacked bars, a donut, a river, a podium, a month of busy days. That makes 71 designs
  in all. Each has a class and a small stylesheet of its own, so a page loads only the ones it uses. In the widget
  generator you choose a design, and your words, numbers and colors go along. See [the widgets](widgets/README.md).

### Also better

- **Colors you can see.** Icons and big text in `neutral` and `warning`, neutral dividers and card edges, and the dots of
  later steps show on a light page. In dark Clay, Jelly and Skeuo, colored icons, page dots and toast stripes keep their
  color.
- **Words that stay whole.** A button beside a field, a short label beside its checkbox and a chip in a row no longer
  break or slip out of line. Codes of seven and eight characters fit on a phone.
- **Themes of your own.** A theme's own quiet text and strong lines work on a page that also loads Glass, its field look
  takes the material of its own region, and its colored text is right in dark mode.
- **A style inside another.** A Standard region inside Neumorphism or Jelly has its own quiet text and lines again.
- **Charts from edge to edge.** `--ab-chart-side: 0px` lets a line run from one side of its box to the other.

The full list is in the [changelog](../CHANGELOG.md#051---2026-12-25).

### Upgrading to 0.5.1

Update every `@abgin` package to 0.5.1 together. There is nothing to search and replace. What you may notice:

- If a theme file of yours sets `muted` or `border-strong`, those colors now show on pages that load `glass.css`. On Glass
  itself both still come from the text color, so words stay readable over a picture.
- A row of `chip-filter` starts where the text around it does. If you moved one by hand, take that back.
- Bent glass is prepared a screen earlier, so a page with many glass panels does that work a little sooner.

Then run your build, interaction and visual tests again.

## 0.5.0

Abgin 0.5.0 brings three new things: widgets, objects people can move around a page, and charts. Around them, many
small parts look better in the five styles beyond Standard, and a page changes faster in Chrome. Nothing is renamed or
removed, so coming from 0.4.1 you update the versions and your pages keep working.

`@abgin/widgets` and `@abgin/move` are new packages. Try them, but know that their names may still change before they
settle.

### What's new in 0.5.0

- **Widgets.** `@abgin/widgets` brings the widgets of a phone's home screen to the web, for admin panels and apps:
  33 to start with, such as a number, a goal, an agenda, a clock and the weather. They take the style and the theme of
  the page, and `data-theme="tint"` with one color makes one colorful. You load only the widgets you use. The
  playground has a widget generator: pick one, change its words, colors and shape, and copy the HTML. See
  [the widgets](widgets/README.md).
- **Move.** `@abgin/move` lets people move and resize objects inside an area with a mouse, a finger, a pen or the
  keyboard: a desk of icons, a board of notes, a dashboard each person arranges, or windows with a dock. You choose
  what happens when two objects meet: they overlap, stop at each other, push, swap, or one finds the nearest free place.
  Snapping, right-click menus, arranging, folders, undo and saving a layout are parts of their own, so an app takes
  only what it uses. A screen reader hears every move, and every word it hears can be yours. See [Move](move/README.md).
- **Charts.** `chart` draws bars, a line, a split bar or a heat grid from the numbers you put in `data-values`. It moves
  to new numbers when they change, a screen reader reads it as a list, and the arrow keys go from number to number. See
  [the chart](components/chart.md).

### Also better

- **Room at the corners.** Content keeps clear of a round corner in every style: a card, a dialog, a sheet or a list
  pads more where it is very round, and menus, comboboxes and small tables get a little less round instead.
  `--ab-corner-room` and `--ab-corner-max` change the two numbers.
- **Checkboxes, radios and toggles** show their style's depth on every page, also when it loads one style alone. Empty
  ones have a thin edge in Neumorphism, Clay, Skeuo and Jelly, so they don't fade into a card of the same tone. On focus
  they keep their depth inside the focus ring.
- **A theme inside a style.** A card or a bar with its own `data-theme` now takes that theme's surfaces in Clay, Jelly,
  Neumorphism and Skeuo.
- **Skeuo.** In Firefox the knob, the fader's ticks, the meter's segments and the lines of a code entry show as they
  do in Chrome and Safari, and in every browser the meter keeps its fair and poor stripes under its sheen.
- **Smaller fixes.** Step names break between words, `list-plain` has no panel in Clay, Jelly and Skeuo, a Jelly list
  has no yellow dots at its corners, and a ring meter shows one band in Windows contrast themes.
- **Faster in Chrome.** A page with many elements coming and going no longer styles itself again for each one. In our
  test page of 2,000 elements, a change took 150 ms and now takes 2 ms.

The full list is in the [changelog](../CHANGELOG.md#050---2026-12-25).

### Upgrading to 0.5.0

Update every `@abgin` package to 0.5.0 together. There is nothing to search and replace. What you may notice:

- Round cards, dialogs, sheets and lists have a little more room inside, and small menus, comboboxes and accordions are
  a little less round. Set `--ab-corner-room` and `--ab-corner-max` if you want other numbers.
- In Neumorphism, Clay, Skeuo and Jelly, empty checkboxes, radios and toggles that are off have a thin edge, and on
  pages that missed it before they now have their style's depth.
- With `standard.css` alone, a focused checkbox, radio or toggle has the focus ring every other focused part has.

To add the new packages, install `@abgin/widgets` or `@abgin/move` at the same version as the rest.

Then run your build, interaction and visual tests again.

### Known limits of 0.5.0

- Move's tests drive it with a mouse, the keyboard and touch events made in the page. It was not tried on a real
  touch screen or with a real pen, so try it on the phones and tablets your users have before you rely on it there.
- The limits of [0.4.0](#known-limits) still hold.

### Packages in 0.5.0

`@abgin/abgin`, `@abgin/core`, `@abgin/css`, `@abgin/ui`, `@abgin/glass`, `@abgin/styles`, `@abgin/widgets`,
`@abgin/move`, `@abgin/icons`, `@abgin/tailwind` and `@abgin/create`, all at one version, 0.5.0.

## 0.4.1

A fix for starting a new app. In 0.4.0, `npm create @abgin@latest my-app` stopped with "could not determine executable
to run". It works again in 0.4.1, with the same options. Nothing else changed, so coming from 0.4.0 you only update the
versions. Coming from 0.3.0, read what is new in [0.4.0](#whats-new) and its [upgrade table](#upgrading).

## 0.4.0

Abgin 0.4.0 makes the six styles a stable part of Abgin, gives you themes you can write in one small file, and adds a
lot of new parts: inputs, a data table, more inside a button, and eight new components. Components now use each other
where they need the same thing, so a badge, a key or a check looks the same everywhere.

This release renames a few things. The [upgrade table](#upgrading) lists each one as a search and replace.

### What's new

- **Six styles, one switch.** Standard comes with `@abgin/css`; Glass, Neumorphism, Clay, Jelly and Skeuo are in
  `@abgin/styles` now, and none of them is a preview. Pick one with `data-style="clay"`. A style fills named slots
  that the components read ([the Look Contract](LOOK_CONTRACT.md)), so every component, new ones too, takes the style's
  material.
- **Themes in one file.** A theme is a small JSON file: a name and one color is enough, and Abgin works out the rest so
  every text reads. It can also set the other colors, the corners, the depth, the fonts and the look of the fields.
  Turn it into CSS with one command, a build call, the Tailwind plugin, or in the browser
  ([make your own theme](THEMES.md)).
- **Twenty color themes** with Persian names, such as Sadaf, Zarin, Lajevard and Mahtab, each in light and dark. They
  work in every style.
- **A theme builder** in the playground: change what you see and take the theme file with you.
- **Your colors your way.** A theme takes colors as `oklch()`, hex or `rgb()`, and gives them back the way you ask.
- **Inputs.** Things inside a field (`input-group`), eight field looks, typing with a format, a searchable select,
  chips and tags in the combobox, a date field, a color field, two handles on a range, and upload progress.
- **A data table** that sorts, chooses rows, searches, filters, pages and keeps columns in view, on your own HTML.
- **Buttons do more:** a second line, a count, a key, a split button, hold to confirm, press twice, and feedback while
  work runs.
- **Eight new components:** a look switcher, a chat, filter chips, a speed dial, a status dot, a countdown, a mega menu
  and image shapes. Plus a swap and a light, dark and system switch.
- **More from what you have:** full-screen modals, a drawer from the top, breadcrumbs with icons, more ways to open the
  floating button, more spinner kinds, and scroll bars in your theme's colors.
- **Components inside components.** A tab bar badge is an indicator, a key in a command row is a key, the password
  strength bar is a progress. The marks with no element of their own, such as the chevron, the check and the busy ring,
  are drawn once and shared.
- **Text styles.** `@abgin/css/type.css` gives the named text styles a class each, from `type-large-title` to
  `type-caption-2`, with `type-lead`, `type-muted` and `type-label`. Put `type-headings` on a part of the page and
  its `h1` to `h6` take them ([text classes](TYPE.md)).
- **Each style has its own type.** Neumorphism's titles are lighter, Clay's and Jelly's heavier, and Skeuo's are in the
  system's serif. The titles inside components, in dialogs, cards, app bars, toasts and more, follow the style too. A
  theme's own font still wins.
- **Grouped screens.** `screen-grouped` lays a screen out as grouped lists and cards on a tinted ground, as a phone's
  settings do.
- **Easier to read and to reach.** No text is under 11 px, controls are big enough to tap, and labels are centered by
  their letters, so they sit in the middle in any font.
- **Faster pages.** A page with every component opens in 4 seconds instead of 28, and the light of the styles no longer
  restyles the page on every mouse move.

The full list is in the [changelog](../CHANGELOG.md#040---2026-12-24).

### Upgrading

#### Names

| Before (0.3.0) | Now (0.4.0) |
|---|---|
| `data-design="clay"` | `data-style="clay"` |
| `data-ab-design` (with a class prefix) | `data-ab-style` |
| `configure({ design })`, `resolve().design` | `configure({ style })`, `resolve().style` |
| `@import "@abgin/css/glass.css"` | `@import "@abgin/styles/glass.css"` |
| `@abgin/css/glass/menu.css` (and the other Glass component files) | `@abgin/styles/glass/menu.css` |
| `@import "@abgin/css"` or `"@abgin/css/abgin.css"` for Standard and Glass | `@import "@abgin/css/standard.css"` and `@import "@abgin/styles/glass.css"` |
| `start()` from `@abgin/styles/clay/engine` (or `jelly`, `neumorphism`, `skeuo`) | `start()` from `@abgin/styles/engine` |
| `input-outline`, `select-outline`, `textarea-outline`, `file-input-outline` | `field-outline` |
| `input-ghost`, `select-ghost`, `textarea-ghost`, `file-input-ghost` | `field-ghost` |
| `--ab-calendar-soft` | Nothing: the chosen day is always a solid circle |

`@import "@abgin/css"` still works, but it now gives Standard only. The all-in-one `@abgin/abgin` keeps its
`abgin.css` and `glass.css`.

#### Markup

| Before (0.3.0) | Now (0.4.0) |
|---|---|
| `<a class="appbar-button" …>` | `<a class="btn btn-soft btn-circle" …>`, or `btn-ghost` for a quieter one |
| `<button class="sheet-button" …>` with an icon | `<button class="btn btn-soft btn-circle" …>` |
| `<button class="sheet-button" …>` with a word | `<button class="btn btn-soft btn-pill" …>`, and `btn-primary` for Done |
| `<span class="tabbar-badge">3</span>` | `<span class="indicator-item tabbar-badge">3</span>` |
| `<kbd>N</kbd>` in a `command-item` | `<kbd class="kbd command-kbd">N</kbd>` |

The tokens of the old buttons are gone with them: `--ab-appbar-button-size`, `--ab-sheet-button-bg`,
`--ab-sheet-button-shadow` and `--ab-carousel-bg`. The button's own tokens size and color them now. The arrows of the
calendar and the carousel and the toggle of a table row are buttons too, and need no change in your markup.

If you load components one by one, load what they need as well: the tab bar needs the indicator, the command palette
the key, the input group the progress, and the combobox the avatar, button, chip and input. `selectCss` does this for
you.

#### What looks or acts different

- **The light keeps still.** In Neumorphism, Clay, Jelly and Skeuo the light no longer follows the mouse by itself. To
  have it back, use `start(region, { follow: "pointer" })` from `@abgin/styles/engine`.
- **Spacing** comes from five named gaps, so most components move by 2 to 8 pixels, and the fields of a form stand
  further apart.
- **Surfaces and lines:** in Standard only what floats has a shadow, so cards, tiles and stats lose their small shadow,
  and accordions and tables lose their outline.
- **Chosen and pressed** look the same in every component and style.
- **A narrow navbar**, below 40rem, puts its logo, menu button and end 8 px apart instead of 16, so they keep to one
  row on a phone.
- **Glass** draws with at most two device pixels per CSS pixel unless a surface asks for `ultra`. It looks the same and
  costs less on very sharp screens.

Then run your build, interaction and visual tests again.

### Known limits

- On Linux, Firefox and WebKit draw letters on whole pixels of the screen, so a large label can sit one screen pixel
  above or below its middle. CSS can't move it closer.
- Firefox can't keep a closing menu or popover on top of the page, so there it disappears at once instead of shrinking.
- A number field shows Latin digits in a Persian page; that is the browser's choice.
- The browser tests run in Chromium, Firefox and Playwright's WebKit. They are not a check in a real Safari or on a
  real phone. Test the browsers and devices your users have.

Review the [outstanding browser and accessibility checks](RELEASE_READINESS.md#outstanding-release-gates) when you
decide which configurations to test in your app. WCAG 2.2 AA is the audit target.

### Packages

`@abgin/abgin`, `@abgin/core`, `@abgin/css`, `@abgin/ui`, `@abgin/glass`, `@abgin/styles`, `@abgin/icons`,
`@abgin/tailwind` and `@abgin/create`, all at one version, 0.4.1 now. Use the [installation guide](INSTALLATION.md)
to choose a package and the [example projects](../examples/README.md) for working integrations.
