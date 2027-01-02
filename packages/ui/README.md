# @abgin/ui

Interaction behaviors and accessibility helpers for Standard and Glass. The runtime depends only on `@abgin/core`.
Import individual modules during server rendering and mount behaviors in the browser.

This package is also part of [`@abgin/abgin`](https://www.npmjs.com/package/@abgin/abgin), which has
all of Abgin in one install. There every name below comes from `@abgin/abgin` itself: `import { tabs } from
"@abgin/abgin"`.

See the [component reference](https://abgin.dev/docs/components/) and the
[accessibility guide](https://abgin.dev/docs/accessibility/).

## Components

| Import | What it does | Mounted on |
|---|---|---|
| `@abgin/ui/tabs` | Tab keyboard navigation, selection, the indicator, `select(tab)`, and `abgin:select` events | a `tabs` element |
| `@abgin/ui/toolbar` | One Tab stop for a toolbar | a `toolbar` element |
| `@abgin/ui/dropdown` | Menu buttons, menus, submenus, and panels | the document, once |
| `@abgin/ui/file-tabs` | [Tabs of open files](https://abgin.dev/docs/components/file-tabs/) that people close, sort and drag to another pane or to its edge. Starts the tabs and the sorting of its list too. `closeTab(tab)`, `splitTab(tab, side)`, and the events `abgin:file-close` and `abgin:file-split` | a `file-tabs` element |
| `@abgin/ui/menubar` | One Tab stop for a [menu bar](https://abgin.dev/docs/components/menubar/), and the way from one open menu to the next with the pointer and the arrow keys. Its menus need `@abgin/ui/dropdown` | a `menubar` element |
| `@abgin/ui/popover` | `aria-expanded` synchronization, fallback positioning, and cleanup when an opener or popover is removed | the document, once |
| `@abgin/ui/tooltip` | Tooltips with configurable `delay` and `linger` in `tooltips(root, scope, options)` | the document, once |
| `@abgin/ui/modal`, `@abgin/ui/drawer` | Invoker command and `closedby` compatibility, with focus return after dismissal | the document, once |
| `@abgin/ui/sheet` | Drag a sheet up to full height and down to close, `setExpanded(sheet)`, and `abgin:sheet` events, with the compatibility of the modal | the document, once |
| `@abgin/ui/toast` | `createToaster(scope, options)` | created |
| `@abgin/ui/theme-switch` | The light and dark switch: follows the system until you choose, remembers the choice, `restoreTheme()` for no flash on load, and `abgin:theme` events | a button or checkbox with `data-theme-switch` |
| `@abgin/ui/chip-filter` | Brings the whole chosen chip of a row of filters into view, where Safari leaves it partly cut off | a `chip-filter` row |
| `@abgin/ui/chart` | Draws the numbers of `data-values` as bars, a line, a split bar or a heat grid, with a scale of round numbers, and moves them when they change. `setChart(chart, values, labels)` gives it new ones, and `linePath(values)` is the line as an SVG path, for a server | a `chart` element |
| `@abgin/ui/countdown` | Counts down to `data-countdown-to` every second, rolls the digits, writes the numbers in words, and sends `abgin:countdown-end` at zero | a `countdown` element |
| `@abgin/ui/cropper` | Lets people [crop a picture](https://abgin.dev/docs/components/cropper/): move, zoom, turn and straighten it under a frame, and sends `abgin:crop`. `getCrop(element)` is the crop in pixels, `cropPicture(element, options)` writes the picture, and `cropFile(file, options)` opens a dialog for any file | a `cropper` element |
| `@abgin/ui/crop-field` | Opens the cropper when people choose a photo, and puts the cropped one into the field before the page hears of it | a file input with `data-crop` |
| `@abgin/ui/dock` | Grows the icon under the pointer or the focus and the ones beside it, makes the icons smaller where there is little room, and sends `abgin:dock` when one is pressed | a `dock` toolbar |
| `@abgin/ui/loader` | Opens the [page loader](https://abgin.dev/docs/components/loader/) when the page, its fonts and its pictures are there. `loaderWait(promise)` lets it wait for more, `loaderClose(element)` and `loaderOpen(element)` cover the page while an app changes it, and it sends `abgin:loader` | a `loader`, first in the body |
| `@abgin/ui/gallery` | Opens the photos of a [gallery](https://abgin.dev/docs/components/gallery/) large, to swipe, zoom and pull away, and sends `abgin:gallery`. `openGallery(gallery or photos, options)` opens it from your own code, and `closeGallery()` closes it | a `gallery` element |
| `@abgin/ui/icon-grid` | Lets people move [the icons of a home screen or a desktop](https://abgin.dev/docs/components/icon-grid/), make folders of apps, put files into folders and take icons away, and sends `abgin:icon-grid`, or `abgin:icon-look` when Space asks for a quick look. `arrangeIcons(grid, on)` starts and ends arranging, `joinIcons(item, target)` puts an icon into a folder, and `removeIcon(item)` takes one away | an `icon-grid` with `data-icon-grid` |
| `@abgin/ui/sortable` | Lets people [sort](https://abgin.dev/docs/components/sortable/) the items of a list, a board, a grid or a table by dragging, by keys or by taps, and sends `abgin:sort`. `sortTo(item, index, list)` moves one, and `reorder(array, from, to)` gives the new order of an array | a `sortable` element |
| `@abgin/ui/voice` | Plays a [voice message](https://abgin.dev/docs/components/voice/) with bars to jump along, one at a time on the page. `barsOf(sound)` finds the bars of a recording | a `voice` element |
| `@abgin/ui/voice-recorder` | Records a voice message and sends `abgin:voice` with the sound, its length and its bars | a `voice-recorder` element |
| `@abgin/ui/fog` | Fogs the glass before a [photo](https://abgin.dev/docs/components/fog/): people wipe it clear, drops run down, words are written into it, and another photo comes with a breath. `wipeFog(pane, points)` and `breatheOn(pane)` do it from your code | a `fog` element |
| `@abgin/ui/handwriting` | Writes [handwriting](https://abgin.dev/docs/components/handwriting/) stroke by stroke. `writeAgain(element)` starts anew. Its letters are EMS Allure, under the SIL Open Font License 1.1 (`OFL.txt`) | a `handwriting` element |
| `@abgin/ui/display-text` | Lets the browser paint [large letters](https://abgin.dev/docs/components/display-text/) again when only their text changes, in Glass | a `display-text` element |
| `@abgin/ui/beads` | Lets the [beads](https://abgin.dev/docs/components/beads/) on a string swing and be pulled. `hangBead(item, from)` lets a new one fly there, `swingBeads(list, force)` gives a push, and `abgin:bead` tells of one that comes off | a `beads` element |
| `@abgin/ui/composer` | Sends a [composer](https://abgin.dev/docs/components/composer/) with Enter, lists chosen, pasted and dropped files as chips, and turns its round button to stop while the form has `aria-busy="true"`, with `abgin:stop` | a `composer` form |
| `@abgin/ui/sidebar-parts` | Marks the part of the page that is being read in a [sidebar](https://abgin.dev/docs/components/sidebar/) | a `sidebar-parts` list |
| `@abgin/ui/toc` | Marks the part of an article that is being read in its [contents list](https://abgin.dev/docs/components/toc/), and writes the list from the titles with `data-toc` | a `toc` element |
| `@abgin/ui/masonry` | Lays out a [masonry](https://abgin.dev/docs/components/masonry/) in browsers without grid lanes, and lets its items glide when some come, go or are hidden | a `masonry` |
| `@abgin/ui/split` | Puts lines between the panes of a [split](https://abgin.dev/docs/components/split/) that people drag or move with keys, and sends `abgin:split`. `toggleSplit(pane)` opens or closes one, `splitTo(pane, size)` gives it a size, and `setSplit(split, sizes, closed)` puts all of them back | a `split` element |
| `@abgin/ui/tour` | Leads people through a page: lights up one part after another, with [five ways to travel](https://abgin.dev/docs/components/tour/). `tourStart(element, step)` and `tourEnd(element)`, or `startTour(list)` without HTML, and it sends `abgin:tour` | a `tour` element |
| `@abgin/ui/to-top` | Says when a [back to top](https://abgin.dev/docs/components/to-top/) button comes and goes, and moves a box that scrolls without the page around it | a `to-top` |
| `@abgin/ui/smooth-scroll` | Makes one movement of the steps of a mouse wheel, with [five ways to stop](https://abgin.dev/docs/styling/smooth-scroll/), and `smoothScrollTo(id)` | `<html>` or a box that scrolls, with `data-smooth-scroll` |
| `@abgin/ui/glass-tint` | Tints all the glass in a part of the page with that part's own color or the main color of its picture ([data-glass-tint](../css/README.md)) | an element with `data-glass-tint="auto"` |
| `@abgin/ui/theme-behind` | Dark or white words by [the photo, the video or the color behind them](https://abgin.dev/docs/styling/themes/#words-on-a-photo) | an element with `data-theme-behind` |
| `@abgin/ui/window-bar` | Gives the [window bars](https://abgin.dev/docs/components/window-bar/) in a part of the page the layout of the visitor's computer: beads on a Mac, flat keys on Windows | an element with `data-window-bar="auto"` |
| `@abgin/ui/auto` | `autoInit(scope)`: mounts and loads all of these but the toaster, when the page needs them. `only` names the ones it may load | the document, once |
| `@abgin/ui/auto-mount` | `autoMount(scope, behaviors)`: the same for [the behaviors you give it](#only-the-behaviors-you-want), so your build holds no others | the document, once |

```ts
import { modal } from "@abgin/ui/modal";
import { tabs } from "@abgin/ui/tabs";

modal.mount(document);
for (const element of document.querySelectorAll<HTMLElement>(".tabs")) tabs.mount(element);
```

### Pages that change

`autoInit(scope, root?)` uses one observer to mount or release behaviors as elements and component classes change.
This covers Livewire morphs, `wire:navigate`, Turbo, htmx, and framework re-renders. Call `auto.refresh(node?)`
when adding a shadow root or replacing the internal elements of a mounted component, such as a tab list.
Repeated refreshes reuse existing mounts. Call `scope.dispose()` during teardown (D-99).

```ts
import { createScope } from "@abgin/core/lifecycle";
import { autoInit } from "@abgin/ui/auto";

const scope = createScope();
const auto = autoInit(scope);
await auto.ready; // what the page contained at the start is mounted
await auto.refresh(host.shadowRoot!); // a shadow root
scope.dispose();
```

### Only the behaviors you want

`autoInit()` loads a behavior when the page needs it, so people download no others. Your build still writes a file for each.
Two ways to have fewer:

```ts
// Loads these and no others. The build stays as it is.
autoInit(scope, document, { only: ["modal", "tooltip"] });
```

```ts
// Only what you import is in the build. A pair with a name and an import loads the first time a page needs it.
import { autoMount } from "@abgin/ui/auto-mount";
import { modal } from "@abgin/ui/modal";
import { tooltip } from "@abgin/ui/tooltip";

autoMount(scope, [modal, tooltip, ["chart", async () => (await import("@abgin/ui/chart")).chart]]);
```

It follows the page as `autoInit()` does, and gives back the same `ready` and `refresh()`. With Vite the plugin makes the list
from your files: `import behaviors from "virtual:abgin/behaviors"` ([@abgin/css/vite](../css/README.md#with-vite)).

For components of your own: `@abgin/ui/overlay` (`watchOverlays(root, scope, { selector, open(session) {} })`), `@abgin/ui/position`
(`anchorTo()`, `computePosition()`), and `@abgin/ui/menu` (`menuNavigation()`).

## `@abgin/ui/behavior`

```ts
import { defineBehavior } from "@abgin/ui/behavior";

const disclosure = defineBehavior({
  name: "disclosure",
  setup(element, scope) {
    scope.listen(element, "click", () => {
      element.setAttribute("aria-expanded", String(element.getAttribute("aria-expanded") !== "true"));
    });
  },
});

disclosure.mount(button); // a second mount() of the same element is a no-op
disclosure.unmount(button); // releases every listener and observer registered on the scope
disclosure.prune(); // after a client-side navigation: unmounts elements that left the document
disclosure.dispose(); // unmounts everything; later mount() calls are no-ops
```

## `@abgin/ui/focus`

```ts
import { createScope } from "@abgin/core/lifecycle";
import { rememberFocus, rovingFocus, tabbable } from "@abgin/ui/focus";

const scope = createScope();
// One Tab stop; arrow keys follow the reading direction, which may change at any time.
const toolbar = rovingFocus(element, scope, { items: "button", onMove: (item) => {} });
toolbar.set(item); // the item Tab reaches next
scope.dispose(); // listeners, observer, and tabindex attributes

const memory = rememberFocus(); // before content that takes focus opens, or focused content is removed
memory.restore({ fallback: element }); // only if focus was lost

tabbable(container); // what Tab reaches, in document order; also isFocusable() and isTabbable()
```

Modal content uses `<dialog>` and `showModal()`. The browser makes the background inert. Abgin helps restore focus
on dismissal when needed.

## `@abgin/ui/keyboard`

`navigationIntent(event, { orientation, direction })` returns `next`, `previous`, `first`, `last`, or `null`; the arrow
toward the inline end is `next` in both directions. Modifiers, composition, and handled events are left alone.
`navigationIndex()` applies an intent to a list; `usesArrowKeys()` tells whether an element needs arrow keys itself.

## `@abgin/ui/direction`

`directionOf(element)`, `inlineSign(direction)`, `physicalSide(side, direction)`, `logicalSide(side, direction)`, and
`oppositeSide(side)`, for positioning code. CSS uses logical properties and needs none of it.

## `@abgin/ui/announce`

```ts
import { createAnnouncer } from "@abgin/ui/announce";

const announcer = createAnnouncer(scope); // inside a modal dialog: createAnnouncer(scope, dialog)
announcer.announce("Changes saved"); // { assertive: true } for errors
```

## Clipboard

Enable copying from native buttons. Keep the source visible and selectable so people can copy manually if the browser
denies access. Use a separate, initially empty status region for feedback people can see and hear.

```html
<pre dir="ltr"><code id="install-source">pnpm add abgin</code></pre>
<button type="button" class="btn btn-sm" data-copy-from="install-source" data-copy-status="install-status">
  Copy command
</button>
<p id="install-status" role="status" aria-atomic="true" dir="auto"></p>
```

```ts
import { createScope } from "@abgin/core/lifecycle";
import { mountClipboard } from "@abgin/ui/clipboard";

const scope = createScope();
mountClipboard(document, scope);
```

`data-copy-from` names the source ID in the same document or shadow root. A textarea supplies its current value.
Other elements supply their text content. Use a source that contains only copyable text, especially when a code sample
displays line markers or terminal prompts. Mount with `{ getText: (button) => sourceFor(button) }` to use an
application-owned string synchronously. An empty string is valid. Returning `undefined` uses the referenced source.
Keep the `data-copy-from` attribute on callback-driven buttons. It may be empty when the callback supplies the source.

`data-copy-status` optionally names a separate status region in the same root. Keep that region inside the dialog when
the button is in a modal. Without a status target, the behavior makes a polite announcement in the dialog or root.
The default messages are “Copied.” and “Couldn't copy. Select the text and copy it manually.” Pass
`{ messages: { copied, failed } }` to localize them.

Copy starts from a button activation in a secure context. The browser may still deny access because of permission
settings or an embedding policy. Clipboard sends the supplied string unchanged. The platform can normalize line endings.
A write must resolve before the behavior reports success. The button keeps its focus and any existing selection.

Mount once per document or shadow root. The first mount owns that root until its scope is disposed. Newly inserted
buttons work without another mount. For a shared status target, only the most recent attempt can update feedback.
Teardown removes listeners and pending announcements. An operating-system write already in progress runs to completion.
The module is safe to import during server rendering, and `autoInit()` leaves it opt-in.
