# Build and Distribution

Abgin exposes separate entry points for styles, behaviors, and rendering. Pick whole stylesheets or use
class discovery to include individual components. The optional Glass entry loads the engine, WebGL 2 backend,
and motion separately. The standalone build and the Tailwind CSS 4 plugin use the same component data.

This document specifies how Abgin is packaged so that applications ship only what they use. Package
boundaries are defined in [ARCHITECTURE.md](ARCHITECTURE.md); class names in
[COMPONENT_STANDARD.md](COMPONENT_STANDARD.md).

## 1. Distribution channels

| Channel | Audience | Contents |
|---|---|---|
| `@abgin/abgin` | Projects with a bundler | All of Abgin in one install: ESM JavaScript, type declarations, CSS entry points, the Tailwind and Vite plugins (D-145) |
| The small packages (`@abgin/css`, `@abgin/ui`, …) | Projects that want one part, and packages built on Abgin | The same modules, each part on its own |
| `@abgin/abgin` package files on public CDNs | Plain HTML, Blade, Django, prototypes | Prebuilt CSS, ES module bundles with lazy chunks |
| `@abgin/tailwind` | Tailwind CSS v4 projects | Plugin that generates only the Abgin classes found in sources |
| `@abgin/create` | People starting a new app | `npm create @abgin` writes a Vite project from a starter (D-111) |
| `@abgin/mcp` | People who build with an AI assistant | `npx -y @abgin/mcp` answers the assistant's questions about Abgin and checks its pages (D-143) |

All JavaScript output is ESM (D-25). Node.js versions that `@abgin/tailwind`
supports can load ES modules from CommonJS through `require(esm)`. The packed-consumer check verifies this path.

## 2. JavaScript entry points

This excerpt illustrates how `@abgin/ui` exposes independently loadable behaviors.

```json
{
  "name": "@abgin/ui",
  "type": "module",
  "sideEffects": ["./dist/auto.js"],
  "exports": {
    "./tabs": { "types": "./dist/tabs.d.ts", "default": "./dist/tabs.js" },
    "./dropdown": { "types": "./dist/dropdown.d.ts", "default": "./dist/dropdown.js" },
    "./modal": { "types": "./dist/modal.d.ts", "default": "./dist/modal.js" },
    "./auto": { "types": "./dist/auto.d.ts", "default": "./dist/auto.js" }
  }
}
```

Rules:

1. One entry point per behavior. There is no barrel entry that re-exports every component, so an
   import cannot accidentally pull unused modules.
2. `sideEffects` lists only files that do work at import time (auto-init entries). Everything else is
   side-effect-free, so bundlers can drop unused exports.
3. Package output is unbundled `tsc` emit: each source module becomes one output module, and shared
   code is shared by import, not duplicated.
4. Internal paths are not exported. Adapters and applications use documented entry points only.
5. Optional modules are loaded with dynamic `import()`, which bundlers split into separate chunks.

## 3. CSS entry points

`@abgin/css` exposes:

| Entry point | Contents |
|---|---|
| `@abgin/css` (`abgin.css`) | The Standard bundle and glass `lite` CSS |
| `@abgin/css/standard.css` | Tokens, themes, base, required components, and utilities |
| `@abgin/css/layers.css` | Only the cascade-layer order statement |
| `@abgin/css/tokens.css` | System tokens and the light and dark themes |
| `@abgin/css/themes/<name>.css` | One theme each, for selective loading |
| `@abgin/css/base.css` | Reset, typography defaults, focus styles |
| `@abgin/css/prose.css` | Explicit opt-in for scoped article typography |
| `@abgin/css/type.css` | Explicit opt-in for the text classes of the named text styles |
| `@abgin/css/background.css` | Explicit opt-in for decorative scene backgrounds |
| `@abgin/css/utilities.css` | Accessibility and layout utilities |
| `@abgin/css/components/<name>.css` | One component (for example `button.css`) |
| `@abgin/css/surfaces.json` | Surface manifest for the glass engine |
| `@abgin/css/select` | JavaScript for build scripts: which entry points an application needs (section 4.2) |
| `@abgin/css/theme` | JavaScript that makes a theme from a few choices and checks its contrast ([themes](../THEMES.md), D-110) |
| `@abgin/css/classes.json` | The classes of every component and of `utilities.css`, for `select` |
| `@abgin/css/components.json` | The component registry, including base class, parts, modifier families, element, behavior, surface role, and files |

Metadata with `optional: true` publishes selective CSS and participates in class selection, the standalone copy,
and Tailwind generation. The Standard and Glass bundles include the 31 required components. Import Code and Kbd
directly or select them by class. Prose and Background have separate stylesheets outside component discovery.

Rules:

1. Every stylesheet starts with the same `@layer` order statement, so files can be loaded in any order
   and still cascade correctly.
2. A component stylesheet depends only on `tokens.css` and `base.css`. Component-to-component
   dependencies (for example, a dropdown that contains menu items) are listed in the component's
   documentation and in a generated dependency map used by the build tools.
3. Glass rules for a component live in a separate file, so standard-only builds contain no glass CSS.

**Component sources (D-88).** A component is `src/components/<name>.json` (metadata) and `<name>.css`, with
`src/glass/<name>.css` if it has a material. The metadata is the only place where its classes are listed. The stylesheets stay plain CSS;
comments mark what the build generates from the metadata: `/* @colors */` (a rule per semantic color), `/* @sizes */` (a rule per size, from
the control scale), `/* @floors */` (a legibility floor per color), and `/* @include name */` (`src/shared/name.css` with the component's base
class). The build fails for a word outside the vocabularies, a class without a rule, and a rule without a class in the metadata, and writes the
entry points, `classes.json`, `surfaces.json`, and `components.json`. A component stylesheet never needs another component's: a unit test
checks every custom property it reads, and a browser test renders each one alone.

The metadata also has `classes` (a class outside the base), `javascript` (`none`, `optional`, `required`) with `module`, and
`requires`: the components whose markup a behavior creates, which class selection adds (`toast` requires `button`).

**Behaviors (D-93).** `@abgin/ui/<component>` has the behavior of a component: `dropdown`, `popover`, `tooltip`, `modal`, and `drawer`
mount on a document (or a shadow root, or an element) once, `tabs` and `toolbar` on their element; `toast` creates a toaster. `menu`,
`position`, and `overlay` are their parts, for other components. `@abgin/ui/auto` mounts what a page contains and imports each module the first
time it is needed; no module imports it, and no module has side effects. Breadcrumbs, pagination, menus of links, and the navbar have none.

Ordinary words are class names (`link`, `table`, `select`, `input`, `field`, `join`, `menu`, `tab`), so scanning (section 4.2) selects some components a page
does not use: `items.join(",")` brings the button group (about 270 B). Import by component where that matters.

## 4. Build-time component discovery

### 4.1 With Tailwind CSS v4

Abgin component classes are registered with Tailwind, so Tailwind generates CSS only for the classes
it detects in source files. Detection is Tailwind's: it scans files for complete class-name tokens.
Tailwind documents that it cannot detect class names assembled at runtime and that complete names
must appear in source; it offers `@source inline()` to force generation and `@source not` to exclude
paths [T1].

Reliable automatically: class names written in full in templates, components, and scripts that
Tailwind scans (Blade, Django templates, JSX, Vue SFCs, plain HTML).

Not reliable automatically, and requires a safelist:

- Names built by concatenation (`"btn-" + color`).
- Names stored in databases, CMS content, or API responses.
- Names in files outside the scanned sources (for example vendor packages).

```css
@import "tailwindcss";
@plugin "@abgin/tailwind";
@source inline("btn-{primary,secondary,error}");
```

**The plugin (D-101).** `@abgin/tailwind` adds the tokens, themes, reset, and base styles to Tailwind's `base`
layer (in Abgin's own layers inside it), the color tokens as Tailwind colors, and every component, glass, and utility rule as a
Tailwind component, so Tailwind emits a rule only for a class it finds and every variant applies (`md:btn-lg`). Options:
`components` (a selection, with what each requires), `languages` (design packs to add, such as `glass`, or a style of
@abgin/styles, such as `clay`; default none), `themes` (ready-made themes of @abgin/css to add, such as `nilufar`;
default none), and `prefix` (section 5). Its data is generated from the built @abgin/css
and @abgin/styles when the package is built, so it has no run-time dependency but `tailwindcss`, a peer.

- **Cascade.** Component rules are inside `@layer abgin` within Tailwind's `utilities` layer, so Tailwind's utilities
  override them. Tailwind sorts the rules it emits; to keep the outcome of @abgin/css, every rule is registered under one
  class and nested in as many `lower` layers as its cascade level requires (D-101). Rules without a class of their own and
  classes that a behavior creates (`.tabs-indicator`, the list `created` of a component's JSON) are registered under the
  component's base class, or under the function that makes it all (`createToaster`).
- **Explicit inclusion.** Names an application assembles at run time are named with `@source inline()`; the plugin does
  not detect them.
- **Preflight.** Tailwind's preflight is unchanged; its root styles take precedence over Abgin's base. The plugin gives
  Tailwind `font-sans` and `font-mono`, so the page keeps Abgin's font (tested in `examples/tailwind`).
- **Verified:** the output equals @abgin/css in every computed property of the component sheets (`tests/browser/tailwind.e2e.ts`);
  the example `examples/tailwind` is built with `@tailwindcss/vite` from the packed plugin.

### 4.2 Without Tailwind (standalone CSS)

With Vite, the plugin `@abgin/css/vite` does the scan, the imports and the theme file
([its options](../../packages/css/README.md#with-vite), D-142). It is mode 2 below with a filter in front: tag names, imports, calls,
and plain text between tags don't count as a use.

Two supported modes:

1. **Import by component.** The application imports `tokens.css`, `base.css`, and the component
   stylesheets it uses. This is exact and needs no scanning.
2. **Scan and select (D-86).** `selectCss()` of `@abgin/css/select` takes the text of templates and scripts
   and returns the components they use and the entry points to import. It has no dependencies and reads no files, so
   any build script can call it. The Vite plugin is built on it, and the
   examples import by component instead.

```js
// build-css.mjs: writes app.css with the imports the application needs; a bundler then resolves them.
import { globSync, readFileSync, writeFileSync } from "node:fs";
import manifest from "@abgin/abgin/css/classes.json" with { type: "json" };
import { importCss, selectCss } from "@abgin/abgin/css/select";

const files = globSync(["resources/views/**/*.blade.php", "app/**/*.php", "resources/js/**/*.{js,ts,vue}"]);
const sources = files.map((name) => ({ name, text: readFileSync(name, "utf8") }));
const selection = selectCss({ manifest, sources, include: ["card"] });
writeFileSync("resources/css/abgin.css", importCss(selection, "@abgin/abgin"));
for (const { token, source } of selection.unknown) console.warn(`${source}: "${token}" is no Abgin class`);
```

Contract:

- **A use** is any token that looks like a class name, in any syntax, comments and strings included. Nothing is parsed, so
  HTML, Blade, Livewire, Django templates, JavaScript, TypeScript, JSX, TSX, Vue, and anything else work the same way
  (`packages/css/tests/fixtures/sources/`).
- **The unit is the component.** A component's stylesheet contains its modifiers, so a modifier may be assembled at runtime:
  `btn-${color}`, `"btn-" . $color`, `btn-{{ $color }}`. A token that ends with a hyphen selects the component whose classes
  begin with it and is listed in `dynamic`.
- **Not visible to a scan:** whole names from a database, a CMS, or an API; names in files that are not passed; names
  assembled from parts shorter than the component's own name. They must be named in `include`, which accepts components and
  classes and throws for anything else, so a typing error cannot silently include nothing.
- **Reports:** `unknown` lists tokens that begin like a component's class and are none (a typing error, or a class of the
  application that happens to share the name).
- **What was missed** is found by `checkMarkup({ manifest, css, markup })`: the Abgin classes that rendered pages use in
  `class` attributes and the final stylesheet does not define. Run it on the pages of an end-to-end test; an empty result is
  the check that production CSS is complete for those pages. Classes added later by script are covered if the page is
  captured after they were added.
- **Design packs (D-113):** `languages` names the packs to add; each brings its stylesheet and its patches for the
  selected components. The packs come from `designs`, such as the `designs` of `@abgin/styles/styles.json`, Glass
  among them. The default is the packs the sources set as a style (`data-style="clay"`, `style: "clay"` in
  `configure()`), and `languages: []` builds Standard only. A style chosen at run time from elsewhere, such as a
  setting people pick, is named in `languages`. An unknown name throws. `selection.styles` lists the packs added.
- **Themes:** `themes` names the ready-made themes of @abgin/css to add (`classes.json` lists them); each brings
  `themes/<name>.css`, last, after every stylesheet whose tokens it sets. The default is the themes the sources set
  (`data-theme="sadaf-dark"`, `theme: "sadaf"`), and `themes: []` adds none. The built-in light and dark are always in.
  An unknown name throws. `selection.themes` lists the themes added.
- **Styles and themes the scan can't see:** a page that sets a style or a theme from a value, such as
  `data-style="{{ $style }}"` in Blade, `:data-theme="mode"` in Vue, a setting people pick, or a variable passed to
  `configure()` or `setAttribute()`, gets no style or theme from the scan. Name every value it can take in
  `languages` and `themes`, or the build leaves it out. `selection.unread` lists each such place with its file, so a
  build script can stop or warn until they are named.
- **Prefix:** `prefix: "ab-"` accepts prefixed names only. The prefixed stylesheets themselves are a build-time transform
  (section 5).

Scanning errs toward inclusion: a false positive (the word "card" in a text) costs some bytes; a false negative breaks
styling. Limits of removal: tokens, themes, and base styles are one unit; modifiers of a selected component are not removed;
a generic tool that removes unused selectors may be used afterwards, with the application's own safelist. Cascade layers
keep their order in every selection, because every entry point starts with the same order statement.

## 5. Class prefixing

- The prefix is optional and empty by default.
- Standalone CSS: the build rewrites class selectors (`.btn` becomes `.ab-btn`) and configuration
  attributes (`[data-style]` becomes `[data-ab-style]`) with a Lightning CSS visitor.
- Tailwind: the plugin accepts a `prefix` option and applies the same rewrite.
- The prefixed stylesheet declares `--ab-prefix: "ab-"` on `:root`. `@abgin/core` reads it by default.
  If the application supplies an explicit JavaScript prefix, use the same value as the stylesheet.
- Custom properties always use `--ab-` and are not affected by the prefix.
- Vite: `abgin({ prefix: "ab-" })` applies the same rewrite to the sheets it adds, theme files included.

### 5.1 Beside another library

daisyUI and maryUI use the same short names as Abgin (`btn`, `card`, `badge`, `modal`), and two sheets with a `.btn` on one page
give a button that is neither. Three ways, the smallest first:

1. **Two parts of an app, one sheet each.** The admin loads one, the shop the other. Going from one to the other must load a new
   page: Livewire's `wire:navigate` adds the stylesheets of the next page and never takes the old ones away.
2. **A prefix for Abgin**, for both on one page. Classes become `ab-btn`, attributes `data-ab-theme`.
3. **A prefix for the other one**, such as daisyUI's `prefix: "d-"`. maryUI writes daisyUI's classes itself, so there it is
   Abgin that takes the prefix. maryUI's own `prefix` setting names its Blade tags, not the classes.

With both as plugins of one Tailwind sheet, the names of the colors meet too (`bg-base-200`): the plugin that comes last sets
them. Abgin's reset and page font apply to the whole page.

## 6. Theme distribution

- Built-in themes: `light`, `dark` (and `auto`, which follows the operating system).
- Custom themes are plain CSS blocks that set system color tokens under `[data-theme="<name>"]`, or
  Tailwind plugin options that generate the same block.
- A theme contains only color, elevation, and material values. Spacing, radius, and typography
  scales are global tokens that themes may override but are not required to.

## 7. Build profiles

| Profile | CSS | JavaScript | Glass engine in bundle |
|---|---|---|---|
| Standard only | `standard.css` or selected components | Selected `@abgin/ui/*` behaviors, or none | No; no code references it |
| Glass `lite` | `abgin.css` or `standard.css` + `glass.css` | Same as standard | No; `lite` is CSS only |
| Glass enabled | As above | Plus an application call `import("@abgin/glass")` | Yes, as a separate lazy chunk |
| Runtime-switchable | `abgin.css` | Plus `@abgin/glass/loader` (small) | Lazy chunk, loaded only when needed |
| CDN, standard only | `css/standard.css` from the `@abgin/abgin` package | `abgin.js` and `start()` | No: the glass chunk is never requested (D-100) |
| CDN | `css/abgin.css` from the `@abgin/abgin` package | `abgin.js` and `start({ glass: true })` | Lazy chunks, loaded only when needed |
| Tailwind CSS 4 | `@plugin "@abgin/tailwind"` (`languages: glass` adds the Glass pack) | As in the rows above | As in the rows above |

A standard-only build must contain zero glass engine modules. `pnpm run size` fails otherwise, and also when the entry
chunk of a glass page contains an engine module, when motion or a backend is not a chunk of its own, or when an export
nobody imports is not removed (fixtures `core-root`, `ui-single`).

## 8. Glass loading and lifecycle

The loader watches for demand and imports the controller only when needed. The controller owns active surfaces,
source observation, and rendering resources.

### 8.1 Standard-only guarantee

- The loader entry point `@abgin/glass/loader` depends only on `@abgin/core`. It imports the engine dynamically.
  Applications that manage the controller directly can import `@abgin/glass` themselves.
- Standard-only builds import nothing from `@abgin/glass`. `@abgin/ui`, including `@abgin/ui/auto`, never
  references it. The standalone file `abgin.js` of `@abgin/abgin` contains no glass module and imports the glass chunk only
  when `start({ glass })` asks for it (D-100).
- CI asserts that the module graph of every standard-only fixture contains no `@abgin/glass` module.

### 8.2 Load conditions

The loader imports the engine only when all of these hold, evaluated in this order:

1. The application includes the loader (or imports the engine directly).
2. At least one element resolves to the glass appearance (`data-style="glass"` on it or an ancestor).
3. The effective quality there is above `lite`.
4. Reduced transparency (`data-transparency` or media query), increased contrast, and forced colors are
   all off for that element.
5. The capability check finds a backend above the CSS tier.
6. A glass surface in that region is visible; loading waits until then.

When the conditions stop holding (for example the page switches to the standard appearance), the engine
releases its resources and runs no work. The module itself cannot be unloaded.

### 8.3 Observation model

One observer set per document. The loader installs a reduced set; when it imports the engine, it hands
over and disconnects, so the document is never observed twice.

| Source | Mechanism | Loader | Engine |
|---|---|---|---|
| Initial DOM | One `querySelectorAll` for glass regions (loader) or surface selectors within glass regions (engine) at start | Yes | Yes |
| Inserted nodes | `MutationObserver` (`childList`, `subtree`) on the document element; each added element is tested with `matches()` and searched with `querySelectorAll` **within that subtree only** | Yes | Yes |
| Removed or replaced nodes | Same observer; no subtree walk. After each batch, registered surfaces and backdrop sources are checked with `isConnected` | No | Yes |
| Configuration attributes | Same observer, `attributeFilter`: `data-style`, `data-quality`, `data-transparency` (loader); plus `data-material`, `data-motion`, `data-theme`, `dir`, `data-surface`, `data-backdrop-source`, `data-glass-group`, `data-glass-merge`, `data-glass-morph`, `data-glass-shape`, `data-glass-motion`, `data-glass-drag`, `class`, `open` (engine). Prefixed names when a prefix is configured | Partly | Yes |
| Media-query preferences | One `matchMedia` change listener each for `prefers-reduced-motion`, `prefers-reduced-transparency`, `prefers-contrast`, `forced-colors`, `prefers-color-scheme`, and the current `resolution` (re-armed when the pixel ratio changes) | Transparency, contrast, forced colors | All |
| Popover state | Capturing `toggle` listener on the document (popover state is not an attribute) | No | Yes |
| Visibility | One `IntersectionObserver` for registered surfaces and sources; `visibilitychange`; `pagehide` and `pageshow` for the back/forward cache | Glass regions only | Yes |
| Geometry | `ResizeObserver`, passive scroll and resize listeners, and transition and animation start, end, and cancel events | No | Yes |
| Style | Relevant `style` changes and stylesheet insertion, removal, or loading. Equivalent style writes are ignored | No | Yes |

### 8.4 Batching and incremental work

- Mutation records and events only mark work as pending. One processing pass runs per frame (in a
  `requestAnimationFrame` callback when the page is visible, otherwise in a single queued task), and only
  when something is pending.
- A pass deduplicates targets, processes removals and additions together, and checks connectivity at the
  end. A node removed and re-inserted in the same batch (Livewire morphing, keyed list reordering, React
  re-parenting) stays registered and keeps its resources.
- Cost per pass: proportional to the inserted subtrees plus the number of registered surfaces, never to the
  document size. The only document-wide queries are the initial discovery and a configuration change on the
  root element itself.
- `class` mutations are filtered with one `matches()` call per mutated element; elements that are neither
  registered nor matching are ignored.
- Records whose target is engine-owned DOM are ignored, so the engine never reacts to its own changes.

### 8.5 Reaction to changes

| Change on element E | Effect |
|---|---|
| Element inserted | Register matching surfaces and backdrop sources inside it |
| Element removed | Unregister its surfaces after the batch if still disconnected. The loader releases the idle engine after its grace period, which defaults to two seconds |
| Element replaced (new instance) | Old instance unregistered, new one registered; a morph runs between two shapes of one element (`data-glass-id`, which would link two elements, is reserved, D-97) |
| `data-style`, `data-quality`, `data-material`, `data-transparency`, `data-motion` | Re-resolve configuration for registered surfaces inside E; run discovery inside E if E became glass |
| `data-theme`, `dir` | Mark surfaces inside E dirty (re-read computed tokens and geometry); no discovery |
| `data-surface` | Register, unregister, or change the role of E |
| `data-backdrop-source` | Register or unregister E as a source; reclassify surfaces that overlap it |
| `data-glass-group`, `data-glass-merge`, `data-glass-morph`, `data-glass-shape`, `data-glass-motion`, `data-glass-drag` | Regroup or re-key surfaces inside E |
| `class` | Register or unregister E if it starts or stops matching a surface selector; otherwise mark it dirty if registered |
| `open` (dialogs) or popover `toggle` | Start or stop rendering the overlay surface |
| Media-query change | Re-resolve all registered surfaces in one pass |
| Visibility change | Visible surfaces render; invisible ones render nothing |

### 8.6 Idempotence and disposal

- `startGlass()` returns the existing controller for the document if one is running. A second copy of the
  library on the same page detects the first through a marker under `Symbol.for("abgin.glass")` and defers
  to it with a development warning.
- `attach()` on an attached element and repeated loader installation are no-ops.
- The controller lives as long as the document. Framework adapters do not stop it when a component unmounts;
  removed surfaces unregister individually.
- `stop()` disconnects every observer, removes every listener, releases GPU resources, removes engine-owned
  DOM, and clears registries. A later `startGlass()` starts from scratch. It is intended for applications
  that remove glass entirely, and for tests.

### 8.7 Engine-owned DOM

- The engine inserts its own canvas as a child of an eligible surface or group. That placement follows the
  surface's stacking order and keeps top-layer overlays above ordinary content.
- The layer is hidden from assistive technology and ignores pointer input. If a framework removes it during DOM
  reconciliation, the controller can recreate it without reacting to its own insertions.

### 8.8 Environments

| Environment | Behavior |
|---|---|
| Laravel Livewire (DOM morphing, `wire:navigate`) | Ordinary insertions, removals, and attribute changes; no Livewire-specific hooks required |
| Client-side routers and Turbo-style page swaps | Body or region replacement is a batch of removals and insertions |
| React and Vue | Mount and unmount appear as DOM insertions and removals; adapters may call `attach` and `detach` explicitly for elements they render |
| Ordinary JavaScript | Any DOM API change is observed |
| Shadow DOM | Register a shadow root explicitly with `controller.observe(shadowRoot)` |
| Back/forward cache | `pagehide` pauses, `pageshow` resumes and re-validates connectivity |

The lifecycle suites cover insertion, removal, replacement during and after the grace period, attribute changes,
preference changes, and DOM morphing. See the [GPU lifecycle requirements](QUALITY_STRATEGY.md#gpu-lifecycle).

<a id="89-modules-and-when-they-load-phase-09"></a>

### 8.9 Modules and when they load

| Module | Loaded when | Owner of its resources |
|---|---|---|
| `@abgin/glass/loader`, `@abgin/glass/webgl` | Imported by the application (entry chunk) | The loader: observers, a stop timer |
| Engine (`engine.js`, controller, sources, classification, governor) | The load conditions of 8.2 hold | The controller: observers, listeners, layers, timers |
| Optics and shapes (`optics.js`, `shape.js`) | With the engine | None |
| WebGL 2 backend | A surface can be drawn by it | The backend: context, program, textures, buffers, fences |
| Motion (`motion-scene.js`, `motion.js`, `gestures.js`) | Together with the backend, if a surface has motion enabled; later when the first one does | The motion scene: input listeners, inline styles |

- Every dynamic import is made once; the browser keeps the module. JavaScript cannot be unloaded: switching back to the
  standard appearance stops the engine and releases everything it owns, but not the bytes.
- Pages with `data-glass-motion="none"` do not load motion. If its chunk cannot be loaded, glass is complete without it:
  nothing moves, and morphs and merge distances take their token values at once.
- A backend waits for motion before its first frame, at most one second, so glass that is shown normally also responds.

## 9. CDN usage

```html
<link rel="stylesheet" href="./abgin/css/abgin.css">
<script type="module">
  import { start } from "./abgin/abgin.js";
  start({ glass: true });
</script>
```

Serve the built stand-alone directory with its original layout. Lazy chunks resolve relative to `abgin.js`.
Its `manifest.json` lists the file sizes and SHA-256 digests. The example uses local files while the
candidate remains private. After authorized publication, pin any CDN URL to the exact release version.
See the [installation guide](../INSTALLATION.md).

## 10. Measuring incremental cost

Goal: know the exact CSS and JavaScript cost of each component and capability, and detect regressions.

**Fixtures.** Generated minimal applications under `tests/size/`:

- `empty`: tokens and base only.
- One fixture per component, generated from `components.json`. Standard CSS, Glass rules, and behaviors are measured separately.
- Combination fixtures exercise representative pages. `selectCss()` chooses styles from their markup.
- Glass fixtures: `lite` CSS added; engine core; each backend chunk.

**Build.** Each fixture is built with the production pipeline (Rolldown for JavaScript, Lightning CSS for
CSS) and the release browser targets.

**Metrics per fixture.**

- CSS: minified bytes, gzip bytes, Brotli bytes.
- JavaScript: minified, gzip, and Brotli bytes for the initial chunk and for each lazy chunk separately.
- Module list of every chunk (to prove, for example, that no glass module is in a standard build).

**Incremental cost.** Component cost = fixture size minus `empty` size, for each metric. Combination
fixtures show shared-code savings. Compression uses `node:zlib` with fixed settings (gzip level 9,
Brotli quality 11) so numbers are reproducible.

**Reporting and budgets (D-87).** `pnpm run size` writes `size-report.json` and `size-report.md` under `artifacts/verification/` with the
artifact, its accepted size, its current size, the change in bytes and percent, and its budget, and fails when a size exceeds
its budget in `tests/size/budgets.json` or grew by more than the margin of
[QUALITY_STRATEGY.md](QUALITY_STRATEGY.md#bundle-size) over its accepted size. `node tools/size.ts --accept` takes the measured
sizes as the accepted ones, so growth beyond the margin is always a reviewed change of a committed file. The check is part
of `pnpm run verify` and of CI.

## 11. Versioning and compatibility

- Follow the [release procedure](../RELEASING.md) for coordinated versioning and publication of the eight distribution
  packages. Release approval applies to the exact tagged commit and package versions.
- Public API: class names, attribute names and values, custom property names, JavaScript exports, and
  the surface manifest format (see [COMPONENT_STANDARD.md](COMPONENT_STANDARD.md#12-public-api-surface)).
- Renaming or removing public API requires a deprecation period of at least one minor release with a
  development warning where detection is possible.

<a id="12-packed-package-verification-phase-12"></a>

## 12. Packed-package verification

`node tools/consumers.ts` (D-104) packs every package with pnpm, compares its files with `npm pack --dry-run`, fails if a
package would publish tests, scripts, or configuration, and installs the tarballs with npm into copies of `examples/` in a
temporary directory outside the workspace. It builds each example, measures the built files, imports every JavaScript entry
point in Node.js without a DOM (no global may be added; `@abgin/tailwind` is loaded with `import` and `require`), and runs
`tests/consumers` in Chrome, Edge, and Firefox. It also installs the packed `@abgin/create`, makes an app from each
starter with its command, installs that app from the tarballs, and runs its `npm run build`. Laravel needs PHP 8.3 and Composer; Django needs Python 3.12 (`ABGIN_PYTHON`);
the runner records missing prerequisites as not run. This network-dependent check runs separately from `pnpm run verify`
and writes `consumers.json` and `consumers.md` under `artifacts/verification/`.

## References

- [T1] Tailwind CSS, Detecting classes in source files. https://tailwindcss.com/docs/detecting-classes-in-source-files
- Tailwind CSS, Functions and directives (`@plugin`, `@utility`, `@custom-variant`). https://tailwindcss.com/docs/functions-and-directives
- Lightning CSS, transforms and visitors. https://lightningcss.dev/transforms.html
- Node.js, package entry points and `exports`. https://nodejs.org/api/packages.html
- webpack, tree shaking and the `sideEffects` field. https://webpack.js.org/guides/tree-shaking/
