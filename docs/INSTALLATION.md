# Installing and using Abgin

One package has all of Abgin: `npm install @abgin/abgin`. It works with a bundler, with Tailwind and without a build
step, and your visitors get only what you import. To build the source for development,
follow the [repository setup](../CONTRIBUTING.md#setup).

## Start a new app

The fastest way to begin is a starter. Run this with Node.js 22.12 or later and npm:

```sh
npm create @abgin@latest my-app
cd my-app
npm install
npm run dev
```

The command asks which starter you want: a phone app (Fern), a dashboard, or a landing page. Then it asks for the look:
Standard, Glass, Neumorphism, Clay, Jelly, or Skeuo. Each app is a complete Vite project that works in light and dark, and
on a phone. Add `-- --color "oklch(62% 0.21 255)"` to start with
your own brand color. The [@abgin/create guide](../packages/create/README.md) lists every option and what each file
of a new app holds.

## Quick Start

To add Abgin to a page by hand instead, start here. This example installs the exact `@abgin/abgin` version pinned in its manifest from npm. It requires Node.js
22.12 or later and npm. Create a directory outside an Abgin checkout and save the complete
[package.json](../examples/documentation/quick-start/package.json),
[index.html](../examples/documentation/quick-start/index.html), and [style.css](../examples/documentation/quick-start/style.css)
there. The manifest also pins Vite for the local server and build.

Place the files in this arrangement.

```text
my-abgin-app/
  index.html
  package.json
  style.css
```

From `my-abgin-app`, run these commands.

```sh
npm install
npm run dev
```

Open `http://127.0.0.1:4314/`. Select **Open the draft** to navigate to the release notes on the same page.
The link uses `btn btn-primary`, `style.css` imports `@abgin/abgin/css`, and the page sets
`data-style="standard"`. It also works with JavaScript disabled. Run `npm run build` to generate deployable
HTML and CSS in `dist/`. Keep the generated `package-lock.json` to repeat the install with `npm ci`.

For a first enhanced example, add [enhanced.html](../examples/documentation/quick-start/enhanced.html) and
[enhanced.js](../examples/documentation/quick-start/enhanced.js) beside `index.html`. There is
nothing more to install: with `npm run dev` running, open `http://127.0.0.1:4314/enhanced.html`. Tab to **Summary** and press Right Arrow to select **Details**.
The page mounts just the Tabs behavior, and its build has no other. The minimal
build command builds `index.html`. Include `enhanced.html` as a Vite build input if you want to deploy the
enhanced page as well.

If the example looks unstyled, use the Vite server URL so it can resolve the package stylesheet.

## Choose a package

Install `@abgin/abgin`. Everything has its path in it:

| You have | Use |
|---|---|
| Nothing yet | Nothing to install: run `npm create @abgin@latest` ([above](#start-a-new-app)) |
| A bundler (Vite, webpack, Rollup) | `@import "@abgin/abgin/css";` and `import { start } from "@abgin/abgin";` |
| Tailwind CSS 4 | `@plugin "@abgin/abgin/tailwind";` |
| A page without a build step (HTML, Blade, Django) | `dist/css/standard.css`, and `dist/abgin.js` for behaviors |

| Path | What it has |
|---|---|
| `@abgin/abgin` | `start()`, and every name of `@abgin/core` and `@abgin/ui`: `import { tabs, createToaster } from "@abgin/abgin"` |
| `@abgin/abgin/css` | The components most pages need, in Standard |
| `@abgin/abgin/css/all.css` | All components, about three times as large |
| `@abgin/abgin/css/components/chart.css`, `@abgin/abgin/css/themes/sadaf.css` | One component, one theme |
| `@abgin/abgin/css/vite` | [The plugin for Vite](#vite) |
| `@abgin/abgin/styles/glass.css`, `clay.css`, `jelly.css`, `neumorphism.css`, `skeuo.css` | [The styles](STYLES.md) |
| `@abgin/abgin/widgets`, `/move`, `/taste`, `/icons`, `/glass`, `/tailwind` | [Widgets](widgets/README.md), [Move](move/README.md), [Taste](../packages/taste/README.md), [icons](../packages/icons/README.md), the [glass engine](#5-glass), the [Tailwind plugin](../packages/tailwind/README.md) |

### One package or several

Each part is also a package of its own, for a project that wants nothing else: `@abgin/css`, `@abgin/ui`, `@abgin/core`,
`@abgin/styles`, `@abgin/widgets`, `@abgin/move`, `@abgin/taste`, `@abgin/icons`, `@abgin/glass` and `@abgin/tailwind`. The paths
are the same without `abgin/`: `@abgin/abgin/styles/clay.css` is `@abgin/styles/clay.css`, and `@abgin/abgin/ui/tabs` is
`@abgin/ui/tabs`. The build of an app comes out the same size either way. Use the same version for all of them.

To go from several packages to one, install `@abgin/abgin`, uninstall the others, and write `abgin/` into the paths. The old
lines keep working while both are installed.

The runtime modules use ESM and provide TypeScript declarations. Importing a runtime module in Node.js leaves the DOM
untouched. Initialize behaviors in the browser. Supported Node.js versions can also load the Tailwind plugin through `require()`.

## 1. CSS

### Public npm and CDN distribution

```sh
npm install @abgin/abgin
```

```html
<!-- Without a build step: -->
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@abgin/abgin@0.11.0/dist/css/standard.css">
```

```js
import "@abgin/abgin/css";
```

### Standalone for plain HTML

Install `@abgin/abgin` and copy its entire `node_modules/@abgin/abgin/dist/` directory to `abgin/` beside your
HTML. If you built from source, copy `packages/abgin/dist/`. Use `./abgin/css/standard.css` in a stylesheet link.
Serve the page over HTTP to use `./abgin/abgin.js` and keep its `chunks/` directory beside the module.

### Vite

The plugin finds the components your files use and gives you only those, with your theme file:

```js
// vite.config.js
import abgin from "@abgin/abgin/css/vite";

export default { plugins: [abgin({ theme: "brand.theme.json" })] };
```

```css
/* app.css */
@import "virtual:abgin.css";
```

See [all of its options](../packages/css/README.md#with-vite).

### Selective CSS with a bundler

For a smaller import set without the plugin, load the layer order, tokens, base, and the components you need.

```js
import "@abgin/abgin/css/layers.css";
import "@abgin/abgin/css/tokens.css";
import "@abgin/abgin/css/base.css";
import "@abgin/abgin/css/components/button.css";
import "@abgin/abgin/css/components/modal.css";
```

`@abgin/abgin/css/select` finds the components that templates use. See the [selective CSS guide](spec/BUILD_AND_DISTRIBUTION.md#42-without-tailwind-standalone-css)
and the [Tailwind setup and compatibility policy](../packages/tailwind/README.md).

Add `@abgin/abgin/css/components/code.css`, `@abgin/abgin/css/components/kbd.css`, `@abgin/abgin/css/prose.css`, or
`@abgin/abgin/css/type.css` ([text classes](TYPE.md)) when you use those styles. For copied files, load `css/components/code.css`,
`css/components/kbd.css`, `css/prose.css`, or `css/type.css` from the distribution. Code and Kbd are selectable
components. [Prose](PROSE.md) and the text classes are always explicit imports.

### Keep light-dark() in the build

Abgin's colors use `light-dark()`. Vite's default build target, and Lightning CSS with older browsers as its
targets, rewrite it into helper variables that are set only where the CSS they saw sets `color-scheme`. Modes that
`data-theme` sets in Abgin's stylesheets keep working. A theme put on the page while it runs (`applyTheme()`, the
theme builder) sets the helper variables itself. A `color-scheme` from an inline style or a script of your own does
not, and dark colors then come out light. The [plugin for Vite](#vite) builds for browsers that have
`light-dark()`. Without it, do as the starters do:

```js
// vite.config.js
import { defineConfig } from "vite";

export default defineConfig({
  build: { cssTarget: ["chrome123", "edge123", "firefox120", "safari17.5", "ios17.5"] },
});
```

For [decorative scene backgrounds](BACKGROUND.md), add `@abgin/abgin/css/background.css`.
With copied files, load `css/background.css` from the distribution. Background works without a script.

### Tailwind CSS 4

The plugin is in the package. It brings the styles itself, so leave `@abgin/abgin/css` out.

```css
@import "tailwindcss";
@plugin "@abgin/abgin/tailwind";
```

See the [Tailwind example](../examples/tailwind/) and the [plugin guide](../packages/tailwind/README.md) for
build setup, source detection, and CSS Glass.

## 2. Components

```html
<button type="button" class="btn btn-primary btn-lg">Save changes</button>
<dialog class="modal" id="confirm" aria-labelledby="confirm-title">
  <form class="modal-box" method="dialog">
    <h2 id="confirm-title">Delete this item?</h2>
    <button type="submit" class="btn" autofocus>Cancel</button>
  </form>
</dialog>
<button type="button" class="btn" command="show-modal" commandfor="confirm">Delete</button>
```

Keep the same classes in Standard and Glass. The [component reference](components/README.md) documents the markup,
modifiers, keyboard behavior, and native fallbacks.

## 3. Behaviors

Most components work with CSS or native HTML. Mount the optional behaviors for command menus, tabs, enhanced
tooltips, and dialog focus return. With a copied distribution, serve the page over HTTP and import the module.

```js
import { start } from "./abgin/abgin.js";

const app = start();
await app.ready;
```

```js
// With a bundler: mount behaviors by name.
import { tabs, modal } from "@abgin/abgin";

export function mountView(tabSet) {
  modal.mount(document);
  tabs.mount(tabSet);
  return () => {
    tabs.unmount(tabSet);
    modal.unmount(document);
  };
}
```

Call `mountView()` with the rendered Tabs root. This page owns the document-level Modal behavior, so its cleanup
can unmount both behaviors. In an application with multiple views, let the application shell own document-level behaviors.

To start everything that is on the page, now and later, call `start()`:

```js
import { start } from "@abgin/abgin";

const app = start();
await app.ready;
// Call app.stop() during application teardown.
```

- **Fewer behaviors:** `autoInit(createScope(), document, { only: ["modal", "tooltip"] })` loads no others, and
  `autoMount(createScope(), [modal, tooltip])` also keeps them [out of your build](../packages/ui/README.md#only-the-behaviors-you-want).
- **Pages that change:** automatic mounting follows inserted and removed content and class changes, so Livewire morphs,
  `wire:navigate`, Turbo, htmx, and framework re-renders need no call. Call `refresh(node)` for a shadow root, or after replacing
  the inner parts of a mounted component.
- **After a morph:** Livewire, Turbo and htmx bring an element back to the HTML of the server and take away what a script added.
  Automatic mounting marks the elements it looks after with `data-abgin-on`, and starts them again when the mark goes. The text,
  the caret, the chosen value and an open list stay. What people only looked at starts anew: the month of a calendar, an open
  date panel, a sorted column. A voice recording ends. Put `wire:ignore` on a component to keep all of it.
- **React:** one effect at the root: `start()`, and `stop()` in the cleanup (`examples/react`). Strict
  Mode runs it twice; components are mounted once. **Vue:** the same in `onMounted` and `onBeforeUnmount` (`examples/vue`).
- **Server rendering:** render the markup on the server; start behaviors in the browser after hydration.
- **Parts that wake up later:** React takes over what is inside `<Suspense>`, and Next.js its pages, a little after the rest.
  If Abgin writes there first, React throws the HTML of the server away. Put `data-abgin-wait` around such a part, and take
  it off when it is ready. Abgin touches nothing inside until then:

  ```jsx
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  return <section data-abgin-wait={ready ? undefined : ""}>…</section>;
  ```
- **Toasts:** `createToaster(createScope())`, or `await app.toaster()`.
- **Clipboard:** Import `mountClipboard` and mount it on your document or shadow root.
  See the [Clipboard usage](../packages/ui/README.md#clipboard) for secure-context requirements and lifecycle.

## 4. Theme, direction, design

Set theme, direction, and design independently on the root element or a subtree.

```html
<html data-theme="auto" dir="rtl" data-style="standard">
<section data-theme="dark">…</section>
```

Two dials work the same way. `data-shape` (`square`, `soft`, `regular`, `round`) makes every corner sharper or
rounder, and `data-density` (`compact`, `regular`, `roomy`) makes controls and gaps smaller or larger:

```html
<html data-style="glass" data-shape="round" data-density="compact">
```

Switch light and dark with `data-theme` (or `configure`, or the light and dark switch), not with an inline
`color-scheme`: Abgin's modes set more than the color scheme, and a build that lowers `light-dark()` only follows
the modes its stylesheets set ([above](#keep-light-dark-in-the-build)).

`configure({ theme, direction, style, shape, density })` writes them. See
[Design languages](DESIGN_LANGUAGES.md) for what each language and dial does. `auto` follows the system color scheme.
Pass `{ root: preview }` as the second argument to configure one preview. Pass `null` for a dimension to remove its
local attribute and inherit from an ancestor. Use `resolve(preview)` from the same module to inspect the effective
configuration, including whether the user's preferences reduce motion or transparency.
To use your brand colors, make a theme with the [theme builder or `@abgin/abgin/css/theme`](THEMES.md): it works out the
text colors, the dark version, and the glass floors, and checks the contrast. Put `dir="auto"` or
`<bdi>` on user-provided mixed-direction text. See the [theme and direction contract](spec/DESIGN_TOKENS.md) and
[component configuration](spec/COMPONENT_STANDARD.md).

## 5. Glass

For Glass, keep the markup and add `data-style="glass"`. With the standalone bundle, use `abgin.css`, or load
`glass.css` after `standard.css`. With a bundler, import `@abgin/abgin/styles/glass.css` after `@abgin/abgin/css`. With Tailwind, add `languages: glass` to the plugin's options. The other styles,
Neumorphism, Clay, Jelly and Skeuo, load the same way ([styles](STYLES.md)). CSS Glass works without JavaScript. To opt in to the GPU renderer
with the standalone bundle, call `start()` with the Glass option.

```js
start({ glass: true }); // the abgin module
```

```js
// With a bundler, start({ glass: true }) does the same. To set the renderer up yourself, load it on demand.
const [{ createGlassLoader }, { createWebGLDescriptor }, surfaces] = await Promise.all([
  import("@abgin/abgin/glass/loader"),
  import("@abgin/abgin/glass/webgl"),
  import("@abgin/abgin/css/surfaces.json", { with: { type: "json" } }),
]);
const loader = createGlassLoader({ surfaces: surfaces.default.surfaces, backends: [createWebGLDescriptor()] });
// Call loader.close() during application teardown.
```

Loading CSS Glass alone adds no renderer. The loader starts the engine when eligible sources and surfaces are present and
browser features and accessibility preferences permit it. Reduced transparency, increased contrast, and forced colors turn it off.
Use the [Background guide](BACKGROUND.md#using-the-image-with-optical-glass) and
[rendering strategy](spec/RENDERING_STRATEGY.md) to check why a surface falls back to CSS.

## 6. Prefix

With another library's classes on the page, a prefix isolates Abgin's: `.ab-btn`, `[data-ab-theme]`. It is a build-time option
(`prefix: "ab-"` in the plugin for Tailwind or for Vite); behaviors read it from the CSS. See
[Abgin beside another library](spec/BUILD_AND_DISTRIBUTION.md#51-beside-another-library) for daisyUI and maryUI. Ordinary words are class names (`table`, `link`, `join`, `select`); Tailwind's `table` utility sets `display: table`,
which a `<table>` has anyway.

## Browser support and accessibility

- The target follows the [browser support policy](spec/RENDERING_STRATEGY.md#12-browser-support-policy). See the
  [release-readiness summary](RELEASE_READINESS.md) for desktop automation results and the outstanding real-device checks.
- Use native labels, headings, links, buttons, and dialogs. Keep visible focus, describe validation errors, and check custom
  colors and glass backdrops for contrast. The [accessibility guide](spec/ACCESSIBILITY.md) documents the framework's behavior
  and the checks an application needs for its own content. WCAG 2.2 AA is the audit target.

## Performance

Approximate Brotli sizes for the pinned production builds. Use `pnpm run size` to check the exact values and budgets.

| What | Brotli |
|---|---:|
| `abgin.js` (behaviors and glass load later, each as needed) | 2.8 KB |
| `standard.css`, 31 required components | 14 KB |
| One component's CSS (increment) | 0.2 to 1.1 KB |
| Tailwind output for `btn btn-primary` (increment) | 0.9 KB |
| Glass engine with WebGL 2 and motion, only where used | 46 KB |

Use Standard CSS for pages that require no glass. For a small page, import the base, tokens, and only the component files
the page needs. Load behaviors or the optional renderer when requested. Use CSS Glass for arbitrary HTML or scrolling
surfaces and bound the number and size of declared image, video, and canvas sources. Verify engine performance on the
devices the application supports.

## Troubleshooting

| Symptom | Check |
| --- | --- |
| Components look unstyled | Load the complete CSS or include layers, tokens, and base with selected component CSS. Match the class and attribute prefix to the build. |
| A menu opens but arrow keys do nothing | Mount the dropdown behavior and use the command-menu markup in the component reference. Wait for `ready` when using automatic mounting. |
| A replaced component loses its keyboard behavior | Call `refresh(node)` when replacing the internal parts of a mounted component. Pass the shadow root explicitly when the component is inside one. |
| Glass is opaque or flat | Check the appearance, stylesheet, backdrop support and accessibility preferences. Inspect the quality and declared source eligibility before expecting optical rendering. |
| Dark mode shows light colors, or Neumorphism glows, after a build | Build with a `cssTarget` that keeps `light-dark()` ([how](#keep-light-dark-in-the-build)), and switch modes with `data-theme`, not an inline `color-scheme`. |
| Buttons look like two libraries at once | daisyUI and maryUI use the same names. Give Abgin a [prefix](spec/BUILD_AND_DISTRIBUTION.md#51-beside-another-library), or each part of the app one stylesheet. |
| Dynamic classes are missing | Include complete component names in `selectCss` or the Vite plugin's `include`, or write out the names you put together in code with Tailwind's `@source inline()`. |
| The browser cannot load a lazy module | Serve the copied standalone `dist/` directory with the `chunks/` directory beside `abgin.js` and a JavaScript MIME type. |

## Quick Start with the private candidate

The development candidate used private package archives. Select the development candidate in the
documentation version menu to see its original installation steps.
