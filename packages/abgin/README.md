# @abgin/abgin

All of [Abgin](https://abgin.dev/) in one install: the components, every style and theme, the behaviors, widgets, Move,
Taste, icons, the glass engine and the plugins for Tailwind and Vite. Your visitors get only what you import.

```sh
npm install @abgin/abgin
```

```css
@import "@abgin/abgin/css";
```

```js
import { start } from "@abgin/abgin";

start();
```

`start()` finds the components on the page, now and later, and loads the script of each when it is needed. The
[installation page](https://abgin.dev/docs/installation/) has the steps for React, Vue, Laravel and others.

## Import what you need

| Path | What it has |
|---|---|
| `@abgin/abgin` | `start()`, and every name of `@abgin/core` and `@abgin/ui`: `import { tabs, createToaster } from "@abgin/abgin"` |
| `@abgin/abgin/css` | The 31 components most pages need, in Standard (about 27 KB with Brotli) |
| `@abgin/abgin/css/all.css` | All 111 components (about 88 KB) |
| `@abgin/abgin/css/components/chart.css` | One component |
| `@abgin/abgin/css/themes/sadaf.css` | One theme |
| `@abgin/abgin/css/vite` | The plugin for Vite, which finds the components you use |
| `@abgin/abgin/styles/clay.css` | One style: `glass`, `clay`, `jelly`, `neumorphism` or `skeuo` |
| `@abgin/abgin/styles/glass/all.css` | Glass for all components. `glass.css` has it for those of `@abgin/abgin/css` |
| `@abgin/abgin/widgets`, `@abgin/abgin/widgets/gauge.css` | Widgets |
| `@abgin/abgin/move`, `@abgin/abgin/move/move.css` | Objects that people move and resize |
| `@abgin/abgin/taste/nowruz` | An app dressed for a day or a season |
| `@abgin/abgin/icons` | Icons from any icon set |
| `@abgin/abgin/glass` | The glass engine, for code that runs it by itself |
| `@abgin/abgin/tailwind` | The plugin for Tailwind CSS 4: `@plugin "@abgin/abgin/tailwind";` |

The paths follow one rule: what the package `@abgin/<name>` has is at `@abgin/abgin/<name>`. Those small packages are for
projects that want a single part. The build of an app comes out the same size either way.

A single behavior, without the others:

```js
import { tabs } from "@abgin/abgin";

tabs.mount(document.querySelector(".tabs"));
```

## Without a build step

The package also has everything as finished files. Copy its `dist/` directory to an `abgin/` directory beside your page, or
link the files from a CDN. Serve the page over HTTP.

```html
<link rel="stylesheet" href="./abgin/css/standard.css" />
<script type="module">
  import { start } from "./abgin/abgin.js";

  const app = start();
  const toaster = await app.toaster();
  toaster.show({ message: "Saved.", color: "success" });
</script>
```

| File | Contents | Brotli |
|---|---|---:|
| `css/standard.css` | Tokens, themes, base, 31 components, utilities | about 27 KB |
| `css/abgin.css` | The same with Glass (CSS only) | about 32 KB |
| `css/all.css` | All 111 components | about 88 KB |
| `css/components/<name>.css` | One component; `css/tokens.css` and `css/base.css` first | |
| `styles/<name>.css` | One style, after `standard.css` | |
| `css/prose.css`, `css/type.css`, `css/background.css` | Typography for articles, text classes, backgrounds | |
| `abgin.js` | `start()`, with the behaviors in `chunks/` beside it | about 5 KB |

Keep `chunks/` beside `abgin.js` when you copy or serve the files.

## start()

- Repeated calls for the same document give back the running instance.
- It follows insertions, removals and class changes, including those made by Livewire, htmx and Turbo. Call
  `app.refresh(node)` for a shadow root, or after replacing the inner parts of a component.
- **`app.toaster()`** loads the toasts and gives you their `show()`.
- **`app.stop()`** releases every behavior, observer, toaster and the glass engine. Call it in the cleanup of a React effect
  or a Vue component.
- For Glass, load its stylesheet and set `data-style="glass"`. `start({ glass: true })` also bends the light, on devices that
  can. The engine starts when a visible surface and the device meet its loading conditions. Tests can use software
  rendering with `start({ glass: { allowSoftware: true } })`.
- A local [Background scene](https://abgin.dev/docs/glass/background/) can be the picture behind the glass. Load
  `background.css` and put `data-backdrop-source` on the image. Other compositions use CSS Glass.

`dist/manifest.json` records the size (minified, gzip, Brotli) and SHA-256 digest of each file and lists the modules in each
chunk. `THIRD-PARTY-NOTICES.txt` covers the bundled Rolldown runtime helpers.
