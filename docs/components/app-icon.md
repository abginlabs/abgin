# App icon

Use an app icon when your page shows apps, folders or files as things to open: a launcher, a desktop in the browser, a
shop for apps, a file manager, the settings of each app. It draws the picture and the name, and everything such a thing
can be: a folder that opens, a file with its kind, an app on its way or locked.

**Any screen.** It is as large as its size says, and its name gets three dots where it is too long.

**It is a picture with a name, not a button for a command.** For Save or Share use a [button](button.md). For the shortcuts of
one app, with a picture and a word on a card, use a [tile](tile.md). For the open apps in one bar, put the same icons in
a [dock](dock.md).

```html
<a class="app-icon" href="/mail" style="--ab-app-icon-color: oklch(56% 0.19 256)">
  <span class="app-icon-face"><svg …></svg></span>
  <span class="app-icon-label">Mail</span>
</a>
```

[Try it in the playground](../../examples/documentation/playground.html?component=app-icon). The
[navigation example](../../examples/documentation/navigation.html#app-icon) has apps, a folder and a file on one shelf.

```css
@import "@abgin/abgin/css/components/app-icon.css";
/* with Glass, too: */
@import "@abgin/abgin/styles/glass/app-icon.css";
```

The other styles bring theirs with the style.

## Classes

Element: a `<button>` or an `<a>`, whatever a press does. JavaScript: none. Three of its pieces take the material of a
control in every style: the face, the flap of a folder and the page of a file.

| Class | Meaning |
|---|---|
| `app-icon` | Base class: the face above, the name below |
| `app-icon-face` | The picture. It takes a symbol, an image of any size, or a letter |
| `app-icon-label` | The name |
| `app-icon-layers` | In the face: two pictures that lie on each other, as Android keeps its icons |
| `app-icon-mark` | In the face: a small sign on its corner, such as a lock |
| `app-icon-new` | Before the name: a dot for an app nobody has opened yet |
| `app-icon-folder` | A folder |
| `app-icon-sheet` | A paper in it, three at most |
| `app-icon-flap` | Its front, which tips as it opens |
| `app-icon-group` | A folder of apps |
| `app-icon-mini` | A small icon on its face |
| `app-icon-panel` `app-icon-title` | On a [popover](popover.md): what the folder of apps opens, and its name |
| `app-icon-file` | A file |
| `app-icon-page` | Its paper, with a symbol or a small view of what is in it |
| `app-icon-kind` | The word on the paper, such as PDF |
| `app-icon-row` | The name beside the picture, for a list of settings or search results |
| `app-icon-xs` `app-icon-sm` `app-icon-md` `app-icon-lg` `app-icon-xl` | 28, 40, 60, 80 and 120 px |
| `app-icon-primary` `app-icon-secondary` `app-icon-accent` `app-icon-neutral` `app-icon-info` `app-icon-success` `app-icon-warning` `app-icon-error` | A color of the theme |
| `app-icon-squircle` `app-icon-circle` `app-icon-arch` `app-icon-square` `app-icon-free` | Its shape |
| `app-icon-dark` `app-icon-tinted` | Its look |

## What is on the face

**A symbol** is an `<svg>` or an [icon](icon.md) of any set, about two thirds as large as the face. Give the face its
color with `--ab-app-icon-color`. The symbol is white on a deep color and black on a bright one; `--ab-app-icon-content`
sets another.

**A picture** is an `<img>`. It fills the face and takes its shape, so the file stays a plain square.

**A letter** is for an app without a picture. Write the first letter of its name, and hide it from screen readers,
which read the name anyway:

```html
<a class="app-icon" href="/ledger">
  <span class="app-icon-face" aria-hidden="true">L</span>
  <span class="app-icon-label">Ledger</span>
</a>
```

### The picture files of iPhone, Android and Windows

You can use the files you already made for the stores.

| From | What the file is | What to write |
|---|---|---|
| iPhone, iPad, Mac | A full square of 1024 px, no round corners of its own | `<img>` in the face. The squircle is there by itself |
| Apple Watch, Vision Pro | The same, cut to a circle | `app-icon-circle` |
| Android | Two squares of 108 dp, a back and a front. The middle 72 dp show, and the picture stays in the middle 66 | `app-icon-layers` in the face, with the back first, then the front |
| Windows, older Mac | A picture with an outline of its own, on nothing | `app-icon-free`. The outline of the picture is the icon |

```html
<button class="app-icon" type="button">
  <span class="app-icon-face">
    <span class="app-icon-layers"><img src="back.svg" alt="" /><img src="front.svg" alt="" /></span>
  </span>
  <span class="app-icon-label">Trails</span>
</button>
```

The layers are half as large again as the face, so every shape cuts into them, and they slide a little against each
other under the pointer.

## Shape

One icon takes a class. All icons in a part of the page take an attribute on it, so your app can follow the phone it
runs on:

```html
<main data-icon-shape="circle">…</main>
```

| Shape | On one icon | On a part of the page |
|---|---|---|
| Rounded square, a squircle where the browser can draw one | `app-icon-squircle`, and without a class | `data-icon-shape="squircle"` |
| Circle | `app-icon-circle` | `data-icon-shape="circle"` |
| Square with small corners | `app-icon-square` | `data-icon-shape="square"` |
| Arch | `app-icon-arch` | |
| The picture's own outline | `app-icon-free` | |

A class on an icon wins over the attribute. Chrome and Edge draw the squircle; Safari and Firefox draw round corners of
the same size. Folders and files keep their own shape.

## Look

| Look | What you see | On one icon | On a part of the page |
|---|---|---|---|
| Normal | The color on the face | | |
| Dark | A dark face, and the color in the symbol | `app-icon-dark` | `data-icon-look="dark"` |
| One color | Every icon in shades of one color | `app-icon-tinted` | `data-icon-look="tinted"` |
| Clear (Glass) | A piece of clear glass with a trace of the color, the symbol in a deep shade of it | `data-icon-look="clear"` on it | `data-icon-look="clear"` |

The one color is the main color of the theme. `--ab-app-icon-tint` on the part takes another:

```html
<main data-icon-look="tinted" style="--ab-app-icon-tint: oklch(60% 0.15 150)">…</main>
```

An `<img>` keeps its own colors in every look, because CSS can't know what is in it. Use the dark or the one-color file
of your app there.

## Folder

```html
<button class="app-icon app-icon-folder" type="button" aria-expanded="false">
  <span class="app-icon-face">
    <span class="app-icon-sheet"><img src="lake.jpg" alt="" /></span>
    <span class="app-icon-sheet"></span>
    <span class="app-icon-flap"></span>
  </span>
  <span class="app-icon-label">Trips</span>
</button>
```

- **Full or empty:** one `app-icon-sheet` for each paper, three at most. A folder without a sheet is empty. A sheet is a
  white page, or it holds a small picture.
- **Closed or open:** your page writes `aria-expanded="true"` while the folder is open. The flap tips toward you and
  the papers fan out. The same markup is both, so nothing is drawn twice.
- **A sign on it:** an `<svg>` in the `app-icon-flap`, such as a note on the folder for music.
- **Its color:** `--ab-app-icon-color` or a color class. The back wall takes a deeper shade of it by itself.
- **Something is dragged over it:** with [`@abgin/move`](../../packages/move/README.md) the folder opens while a file
  hangs over it, from `data-move-over`.

A folder that leads to a page of its own is an `<a>` without `aria-expanded`.

## Folder of apps

Its face shows the apps in it, small. Up to four stand two by two, more three by three; nine are the most. A press
opens a popover that grows out of the middle of the icon.

```html
<button class="app-icon app-icon-group" type="button" popovertarget="travel">
  <span class="app-icon-face">
    <span class="app-icon-mini" style="--ab-app-icon-color: oklch(56% 0.14 155)"></span>
    <span class="app-icon-mini"><img src="weather.png" alt="" /></span>
  </span>
  <span class="app-icon-label">Travel</span>
</button>

<div class="popover app-icon-panel" popover id="travel" aria-labelledby="travel-title">
  <h2 class="app-icon-title" id="travel-title">Travel</h2>
  <a class="app-icon" href="/maps">…</a>
  <a class="app-icon" href="/weather">…</a>
</div>
```

The browser opens and closes it, with Escape and a press outside, and gives the focus back. `@abgin/abgin/ui/popover` or
`autoInit` adds `aria-expanded`, and the place in browsers that can't anchor a popover. There it opens below its icon.

## File

```html
<a class="app-icon app-icon-file" href="report.pdf" style="--ab-app-icon-color: oklch(55% 0.21 27)">
  <span class="app-icon-face">
    <span class="app-icon-page"><svg …></svg><span class="app-icon-kind">PDF</span></span>
  </span>
  <span class="app-icon-label">Report</span>
</a>
```

`app-icon-page` takes a symbol for the kind of file, or an `<img>` that fills the page with a small view of it. The
color marks the word and the symbol; the paper stays paper. In the sizes `xs` and `sm` the word has no room, so a strip
of its color stands for it, and screen readers still read it. The folded corner needs a browser that draws bevels,
Chrome or Edge today. Elsewhere the page has four round corners.

## What an icon says

| What | Write | What you see |
|---|---|---|
| Something waits in it | `<span class="indicator-item">3</span>` in the face, from [indicator](indicator.md) | A count on its corner |
| Never opened | `<span class="app-icon-new"></span>` before the name | A dot |
| Installing | `data-state="installing"`, and `--ab-app-icon-progress` from 0 to 100 | A pie that fills |
| Updating, starting | `aria-busy="true"` | A ring that turns |
| Locked | `data-state="locked"`, and an `app-icon-mark` with a lock | Gray, with a lock on the corner |
| Needs the internet | `data-state="offline"`, and an `app-icon-mark` | Gray, with your sign on the corner |
| Its app is open | `data-running` | A dot below the name |
| Chosen, as on a desktop | `aria-pressed="true"`, or `aria-selected="true"` on an option of a listbox | A plate behind it, and the name on the main color |
| Can't be used | `disabled`, or `aria-disabled="true"` on a link | Faded |

Each has a shape of its own, not only a color. Say it in words too, for people who don't see it:

```html
<button class="app-icon" type="button" data-state="locked">
  <span class="app-icon-face">
    <svg …></svg>
    <span class="app-icon-mark"><svg …></svg></span>
  </span>
  <span class="app-icon-label">Wallet<span class="visually-hidden">, locked</span></span>
</button>
```

## In a dock

A [dock](dock.md) takes the same icon. Put `dock-item` on it and use `dock-label` for the name. The dock sets its size,
grows it under the pointer and marks it:

```html
<div class="toolbar dock" role="toolbar" aria-label="Apps">
  <button class="app-icon dock-item" type="button" value="mail" data-running>
    <span class="app-icon-face"><svg …></svg></span>
    <span class="dock-label">Mail</span>
  </button>
</div>
```

A folder and a folder of apps can stand there too.

## How it moves

| Moment | What you see |
|---|---|
| The pointer comes over it | The face grows by a twentieth, on the `snappy` spring. The front layer of an Android icon slides up a little |
| You press it | The face gives way, as the buttons of the style do: it shrinks, squashes, sinks or clicks |
| The pointer is over a folder | The flap tips a little: it can be opened |
| A folder opens | The flap tips toward you, and the papers fan out on the `bouncy` spring |
| A folder of apps opens | The panel grows out of the middle of its icon |
| An app updates | The ring turns. It keeps turning with reduced motion, because it says that something happens |

With reduced motion the folder is open or closed at once, and nothing grows.

## Customize it

| Token | Default | What it changes |
|---|---|---|
| `--ab-app-icon-color` | the primary color | The face, the folder, the word and the symbol of a file |
| `--ab-app-icon-content` | white or black, whichever reads better | What is drawn on the face |
| `--ab-app-icon-size` | 3.75rem | How large the face is. Everything in it follows |
| `--ab-app-icon-font-size` | the `xs` text size, `md` in a row | The name |
| `--ab-app-icon-tint` | the primary color | The one color of the tinted look |
| `--ab-app-icon-progress` | 0 | How far the installation is, from 0 to 100 |
| `--ab-app-icon-fill` | from the style | The plain fill of the face, the flap and the page |
| `--ab-app-icon-face` | from the style | What is painted over the fill, such as a gradient |
| `--ab-app-icon-depth` | from the style | The shadows and edges of the three pieces |
| `--ab-app-icon-ink` | `--ab-app-icon-content` | The color of what is on a piece, when a style needs another |
| `--ab-app-icon-mini-depth` | none | The shadow of the small icons on a folder of apps |

## Do and don't

| Do | Don't |
|---|---|
| Give each app one color, or its own picture. | Give every app the main color. Then the color says nothing. |
| Use one shape for all icons of a page. | Mix circles and squares in one row, unless you show icons of several systems. |
| Keep names to one or two words. | Leave the name out. A picture alone is a riddle. |
| Hand in square pictures and let the icon cut them. | Round the corners in the file. They never fit the shape. |
| Open a folder in its place, or go to its page. | Leave `aria-expanded` as it was when the folder opens. |

## Accessibility

- The name is text in the button or the link, so a screen reader reads it and voice control finds it. Pictures in the
  face are decoration: `alt=""` on an `<img>`, `aria-hidden="true"` on an `<svg>` and on a letter.
- A count comes before the name in reading order. Finish it with a word: `3<span class="visually-hidden"> new,</span>`.
- `aria-expanded` says whether a folder is open, `aria-busy` that an app is updating. An installation, a lock and a
  missing connection need words, as shown above.
- The focus ring goes around the face, not around the name.
- The smallest size is 28 px, larger than the 24 px a target needs. On a phone use `md` or more.
- In forced colors the pictures keep their colors, because they say which app it is. The names and the marks take the
  colors of the system.

## Direction

In right-to-left pages the mark and the count move to the left corner, the tab of a folder and the folded corner of a
page change sides, and the name in a row stands on the left of the picture.

## Standard and glass, and the other styles

| Style | What it is made of |
|---|---|
| Standard | Flat colors. The paper of a file has a line around it |
| Glass | A small pane in the app's color, with light at its rim. A folder of apps is frosted. In pure glass (`data-material="clear"`) and in the clear look every face, flap and page is clear glass |
| Neumorphism | Raised from the page, with a glow of its color |
| Clay | Soft and puffy, and it squashes under a press |
| Jelly | Wet and shiny, with its color deeper at the top |
| Skeuo | An enamelled plate. A folder is bound card with a seam |
