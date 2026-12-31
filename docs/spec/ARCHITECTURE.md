# Architecture

Abgin separates styles, interaction behaviors, and optional optical rendering. Core provides shared configuration
and lifecycle services. CSS contains the component styles and the CSS Glass material. UI adds interactions without
loading Glass. The Glass loader starts the controller and WebGL 2 backend on demand.

Related specifications: [COMPONENT_STANDARD.md](COMPONENT_STANDARD.md) (public class API),
[DESIGN_TOKENS.md](DESIGN_TOKENS.md) (tokens), [RENDERING_STRATEGY.md](RENDERING_STRATEGY.md)
(glass rendering), [BUILD_AND_DISTRIBUTION.md](BUILD_AND_DISTRIBUTION.md) (packaging),
[DECISIONS.md](../DECISIONS.md) (decision log).

## 1. Goals that shape the structure

1. The standard appearance is complete with CSS and optional small behavior modules; it never loads
   rendering code.
2. The glass engine is independently loadable and component-agnostic.
3. Each concern that has its own consumers or its own heavy dependencies is a separate distribution
   unit; everything else is a logical module inside a package.
4. The DOM is the single source of configuration truth, so server-rendered pages (Blade, Livewire,
   Django) and client frameworks behave the same.

## 2. Logical modules

| Module | Responsibility | Lives in |
|---|---|---|
| Configuration | Resolve appearance, theme, direction, quality, transparency, and motion for an element; prefix handling | `@abgin/core` |
| Feature detection | Cached capability checks (CSS support, WebGL 2, WebGPU, media queries) | `@abgin/core` |
| Scheduler | Frame scheduling that runs only while work is pending | `@abgin/core` |
| Lifecycle | Idempotent mount and unmount of behaviors on elements, driven by DOM observation | `@abgin/core` |
| Design tokens | Token source and generated CSS custom properties | `@abgin/css` |
| Themes | Built-in light and dark themes; theme authoring format | `@abgin/css` |
| Base styles | Minimal reset, typography defaults, focus styles | `@abgin/css` |
| Component styles | One stylesheet per component, standard appearance | `@abgin/css` |
| Optional styles | Scoped article typography and decorative scene backgrounds | `@abgin/css` |
| Glass styles | CSS-only `lite` tier for every surface role | `@abgin/css` |
| Surface manifest | Generated data mapping component selectors to surface roles | `@abgin/css` |
| Interaction runtime | Keyboard patterns, roving focus, focus return, direction, announcements, and overlay sessions | `@abgin/ui` |
| Positioning | Native anchors where available, with a measured fallback for supported overlays (D-94) | `@abgin/ui` |
| Component behaviors | One module per component that needs JavaScript | `@abgin/ui` |
| Glass controller | Surface discovery, backdrop classification, tier selection, backend loading | `@abgin/glass` |
| Scene and backdrop | Backdrop classification, source acquisition, and luminance estimation | `@abgin/glass` |
| Geometry | Shape model, SDFs, merging, concentric radii | `@abgin/glass` |
| Optics and material | Refraction, dispersion, specular, adaptive tint | `@abgin/glass` |
| Motion | Spring solver and interaction response; a lazy chunk of its own (D-85) | `@abgin/glass` (see section 3, note 2) |
| Adaptive quality | Level of `auto` surfaces from what drawing costs (D-84) | `@abgin/glass` |
| Class discovery | Which stylesheets an application needs, for build scripts (D-86) | `@abgin/css/select` (no dependencies, no browser code) |
| Theme making | A light and dark theme from a few choices, checked for contrast (D-110) | `@abgin/css/theme` (no dependencies, runs in browsers and Node.js) |
| Renderer backends | WebGL 2 optical rendering and a non-optical diagnostic backend | `@abgin/glass/webgl`, `@abgin/glass/diagnostic` |
| Tailwind integration | Tailwind CSS v4 plugin and theme bridge | `@abgin/tailwind` |
| The one install | Every part above under one name, and prebuilt files for pages without a build step (D-145) | `@abgin/abgin` |
| Starters | `npm create @abgin`: a new Vite app from a phone app, dashboard, or landing page starter (D-111) | `@abgin/create` (Node.js only) |
| Help for AI assistants | An MCP server that finds, reads and checks (D-143) | `@abgin/mcp` (Node.js only) |
| Documentation | Guides, component reference, and specifications | `docs/` |
| Playground | Reference pages, demos, browser fixtures, and rendering diagnostics | `apps/playground` |

## 3. Packages

The thirteen distribution packages follow the [release procedure](../RELEASING.md).

| Package | Contents | Depends on | Side effects | Why a separate package |
|---|---|---|---|---|
| `@abgin/core` | Configuration, feature detection, scheduler, lifecycle, shared types and errors | none | none | Shared by `ui` and `glass`, which must not depend on each other |
| `@abgin/css` | Tokens, themes, base, component CSS in the Standard style, surface manifest (JSON) | none | CSS files only | Usable with no JavaScript at all (Blade, Django, static HTML) |
| `@abgin/ui` | Interaction runtime, positioning, per-component behaviors, optional auto-init entry | `@abgin/core` | none on import | Tree-shakeable behaviors for both appearances |
| `@abgin/glass` | Loader entry (`@abgin/glass/loader`), glass controller and engine modules; backends as lazy entry points | `@abgin/core` | none until started | Heavy, optional, independently loadable |
| `@abgin/styles` | The styles besides Standard (Glass, Neumorphism, Clay, Jelly, Skeuo): a stylesheet each, patches, optional light engines | `@abgin/core` (engines only) | CSS files only | Glass's base is generated from the tokens of `@abgin/css`; its optical engine is `@abgin/glass` |
| `@abgin/widgets` | Phone-style widgets: a parent stylesheet and script, a material for each style, and one stylesheet (and a script, if it lives) for each widget (D-115) | `@abgin/core` | CSS files only | An app that uses no widget gets none, and an app that does gets only the ones it names |
| `@abgin/move` | Objects people move freely in an area: the engine, and a part each for resizing, snapping, menus, arranging, dropping, undo, layouts and windows (D-116) | `@abgin/core`, `@abgin/ui` | CSS files only | Few websites need it, and an app that does takes only the parts it uses |
| `@abgin/taste` | Tastes: a template, pictures and an effect that dress a whole app for a day or a season, and the engine that puts them on and takes them off (D-119) | `@abgin/core` | none, except that importing a taste puts it on | An app wears one for a few weeks and loads only that one |
| `@abgin/tailwind` | Tailwind v4 plugin | none at run time (its data is generated from `@abgin/css` and `@abgin/styles` when it is built); peer: `tailwindcss` | none | Keeps the Tailwind peer dependency out of every other package |
| `@abgin/icons` | SVG rendering and icon set adapters | None | None on import | Use an icon set with Abgin or render icons on the server |
| `@abgin/abgin` | All of Abgin: the modules of the ten packages above under its own paths, their CSS, and a standalone browser module with lazy behaviors and glass (D-145) | the ten packages above; optional peer: `tailwindcss` | CSS files, and importing a taste puts it on | One install for an app, and prebuilt files for use without a build step |
| `@abgin/create` | The `npm create @abgin` command and `createApp()`, with three starters built from the example pages (D-111) | `@abgin/css` (for `--color`) | none on import; the command writes files | Runs in Node.js only, never in a browser |
| `@abgin/mcp` | An MCP server for AI assistants, with the documentation pages, classes and themes of its version (D-143) | none (its data is generated when it is built); outside Abgin: `@modelcontextprotocol/server` | the command starts the server | Runs in Node.js only, and no app has to install it |

Notes:

1. Tokens, themes, and component CSS share one package because they are versioned together and a
   component stylesheet is meaningless without matching tokens. Separate entry points provide
   granularity.
2. Motion and geometry stay in `@abgin/glass` because only the optical engine uses them. Standard styles get
   spring-like motion from CSS `linear()` easing generated from motion tokens (D-34, D-79).
3. The WebGL 2 descriptor is an entry point of `@abgin/glass` so it shares the engine interface and release cadence.
4. React and Vue use the same CSS classes and mount behaviors through effects or composables (D-102).

## 4. Dependency graph

```mermaid
graph TD
  core["@abgin/core"]
  css["@abgin/css (CSS + JSON)"]
  ui["@abgin/ui"] --> core
  glass["@abgin/glass"] --> core
  widgets["@abgin/widgets"] --> core
  move["@abgin/move"] --> ui
  move --> core
  taste["@abgin/taste"] --> core
  tw["@abgin/tailwind"] -. build time .-> css
  all["@abgin/abgin"] --> ui
  all --> glass
  all --> css
  all --> widgets
  all --> move
  all --> taste
  all --> tw
  all --> styles["@abgin/styles"]
  all --> icons["@abgin/icons"]
  styles --> core
```

`glass` receives the surface manifest from `css` as data supplied by its caller (the `@abgin/abgin` bundle,
an adapter, or application code). It does not import `css`.

## 5. Prohibited dependencies

| Rule | Reason | Enforcement |
|---|---|---|
| `@abgin/ui` must not import `@abgin/glass`, statically or dynamically | Standard components must not pull rendering code | Package `dependencies`, lint rule on import specifiers, bundle test asserting zero glass modules in a standard build |
| `@abgin/glass` must not import `@abgin/ui` or component CSS | The engine is component-agnostic | Same mechanisms |
| `@abgin/core` imports nothing from the monorepo | It is the shared root | Same mechanisms |
| Within Abgin's packages, only `@abgin/glass/loader` imports the engine, and only dynamically; standard-only builds import nothing from `@abgin/glass` | Disabling glass must prevent loading | Module-graph assertion on standard-only fixtures |
| No package imports another package's internal paths | Public interfaces only | `exports` maps (internal paths are not exported) and strict dependency isolation from the package manager |
| No distribution package depends on React, Vue, Laravel, Livewire, or another application framework | Framework independence | Dependency review in CI |
| No module creates a GPU context except the glass engine's single renderer | One context per document | Code review; runtime registry asserts at most one live context in tests |
| Integrations use documented exports | Internal paths may change | `exports` maps and consumer tests against packed tarballs |
| No module touches the DOM at import time | Server rendering and tree shaking | Import-in-Node test for every entry point |

## 6. Runtime architecture

### 6.1 Configuration resolution

- Attributes on any element: `data-style`, `data-theme`, `data-quality`, `data-material`,
  `data-transparency`, `data-motion`, plus the standard `dir`. Names gain the class prefix when one is configured
  (`data-ab-style`). Values are listed in [DESIGN_TOKENS.md](DESIGN_TOKENS.md#dimensions).
- CSS resolves appearance and theme by custom-property inheritance; no JavaScript is involved.
- JavaScript resolves the same values with `element.closest()` and reads computed custom properties
  when it must agree exactly with CSS.
- `configure()` in `@abgin/core` writes attributes on the root element; it keeps no hidden state.

### 6.2 Component behaviors

- **Progressive enhancement.** Markup is usable before JavaScript runs. A behavior adds keyboard
  patterns and state management only.
- **Idempotent mounting.** `mount(element)` may be called repeatedly; a second call is a no-op. Every
  mount has a matching `unmount` that removes listeners and observers.
- **State lives in the DOM.** Open, selected, and expanded state are ARIA attributes, so DOM-patching
  libraries (Livewire morphing, htmx swaps) and server rendering preserve state.
- **Auto-init (optional).** `@abgin/ui/auto` observes the document with one `MutationObserver` and
  mounts behaviors on matching elements, loading each behavior module with dynamic `import()` the
  first time it is needed. Behaviors of overlays mount on the document, which is also how applications mount them (D-93).
  It also observes `class`, so an element that gains or loses a component class is mounted or released, and
  `refresh(node)` reconciles what no observer sees: shadow roots and components whose inner parts were replaced (D-99).

### 6.3 Glass engine pipeline

1. **Start.** `@abgin/glass/loader` (or application code) imports the engine only when the load conditions
   hold. The lifecycle contract (observers, batching, reactions to DOM and preference changes, idempotence,
   disposal) is specified in
   [BUILD_AND_DISTRIBUTION.md](BUILD_AND_DISTRIBUTION.md#8-glass-loading-and-lifecycle).
2. **Discover.** Surfaces are elements matching the surface manifest or carrying `data-surface`, inside a
   glass-appearance region. Discovery is incremental: initial scan once, then only inserted subtrees.
3. **Classify.** Backdrop class B0, B1, or B2 per surface
   ([RENDERING_STRATEGY.md](RENDERING_STRATEGY.md#4-backdrop-classes-and-acquisition)).
4. **Select.** Tier per surface; backend per document.
5. **Load.** The backend entry point is imported on demand.
6. **Render on demand.** Dirty surfaces trigger a frame; idle means no frames. Surfaces with quality `auto` are drawn at a
   lower level while drawing them costs more than their frames allow
   ([RENDERING_STRATEGY.md](RENDERING_STRATEGY.md#6-automatic-quality-selection-auto)).
7. **Teardown.** Unregistering the last surface releases GPU resources after a grace period; `stop()`
   disposes everything.

<a id="64-interfaces-sketch"></a>

### 6.4 Interfaces

Core exposes `configure()` and `resolve()`. UI offers independently mountable behavior modules and optional
automatic mounting through `@abgin/ui/auto`. Glass provides `createGlassLoader()` for on-demand loading and
`startGlass()` for direct control. The package guides document signatures, ownership, and disposal.
[Core](../../packages/core/README.md) · [UI](../../packages/ui/README.md) · [Glass](../../packages/glass/README.md) ·
[Public API inventory](../public-api.json)

## 7. Framework integration model

| Environment | Integration | Package needed |
|---|---|---|
| Plain HTML and JavaScript | `<link>` to CSS; optional `<script type="module">` from the `@abgin/abgin` bundle | `@abgin/abgin` or CDN files |
| TypeScript and bundlers | Import CSS entry points and behaviors by name | `@abgin/abgin`, or the small packages |
| Laravel Blade and Livewire | Server-rendered markup with classes; auto-init survives Livewire DOM morphing and `wire:navigate` because state is in attributes and mounting is observation-based | none beyond the above (D-102; `examples/laravel`) |
| Django templates | Same as Blade; the `@abgin/abgin` package's files as static files | none (`examples/django`) |
| React, Vue | Use classes directly; one effect or composable calls `start()` and `stop()`, or `mount`/`unmount` per element | none (D-102; `examples/react`, `examples/vue`) |
| Tailwind CSS v4 | `@plugin "@abgin/abgin/tailwind"`; component classes become variant-capable | `@abgin/abgin`, or `@abgin/tailwind` |

Server rendering rule: importing any entry point in Node must not throw or touch `window`, `document`,
or `navigator`.

<a id="8-repository-layout-target"></a>

## 8. Repository layout

```text
packages/
  core/            @abgin/core
  css/             @abgin/css
  ui/              @abgin/ui
  glass/           @abgin/glass
  tailwind/        @abgin/tailwind
  abgin/           abgin (distribution bundle)
apps/
  playground/      private, not published
examples/          standalone integration examples
artifacts/         generated reports under artifacts/verification/ (ignored by Git)
tests/             cross-package end-to-end, visual, and size fixtures
tools/             repository scripts (size measurement, dependency rules)
docs/              specifications and project documentation
```

## 9. Toolchain selection

The workspace pins its package manager and dependencies in `package.json`, `pnpm-workspace.yaml`, and
`pnpm-lock.yaml`. See the [contribution guide](../../CONTRIBUTING.md) for setup and verification commands.

### 9.1 Runtime: Node.js

The build tools require Node.js 24.15 or newer. CI exercises Node.js 26 on Linux and Windows, and Node.js 24 on
Linux. CI does not run on macOS.

### 9.2 Package manager

pnpm supplies workspaces, the `workspace:` protocol, dependency catalogs, and isolated dependencies.
The `packageManager` field pins the version. Dependency isolation helps catch undeclared imports.

### 9.3 Language: TypeScript

| Option | Assessment |
|---|---|
| **TypeScript 6.0.x** (chosen) | Last JavaScript-based compiler line with the compiler API that lint tooling needs. |
| TypeScript 7.0 (native) | Much faster, but `typescript-eslint` 8.73 declares `typescript >=4.8.4 <6.1.0` as its peer range, so type-aware linting would not be supported. Re-evaluated when the lint toolchain supports it (D-30). |

Settings: `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `verbatimModuleSyntax`,
`isolatedDeclarations`, `rewriteRelativeImportExtensions`. Public API types are checked against packed
packages with `@arethetypeswrong/cli`, and package metadata with `publint`.

### 9.4 Build

| Need | Choice | Alternatives considered |
|---|---|---|
| npm package JavaScript | `tsc` emit, one output file per source module (no bundling) | tsdown 0.23 (Rolldown-based; capable, but pre-1.0); tsup 9 (esbuild and Rollup); Vite library mode |
| Standalone browser bundles (CDN) | Rolldown 1.x with code splitting for lazy chunks | esbuild 0.28 (fast, but weaker chunking control); Rollup 4 |
| Playground and test dev server | Vite 8 (uses Rolldown and Lightning CSS internally) | none needed |

Reason: unbundled ESM output lets consumers' bundlers tree-shake at module granularity and keeps
`sideEffects` accurate; `tsc` adds no dependency beyond TypeScript. Rolldown is 1.x stable and is
already the bundler inside Vite 8, so one bundler covers distribution files and the dev server.

### 9.5 CSS processing

- **Choice:** Lightning CSS 1.x: nesting lowering, vendor prefixes and color fallbacks from browserslist
  targets, minification, and a visitor API for the class-prefix transform.
- **Alternatives:** PostCSS with autoprefixer and preset plugins (more dependencies; slower); Sass
  (not needed for modern CSS features).
- **Lint:** Stylelint 18 with a rule set that rejects physical properties (`margin-left`, `left`, and so on)
  outside an allow-list, enforcing the RTL rule in CSS review.

### 9.6 Tests

| Kind | Tool | Notes |
|---|---|---|
| Unit (pure logic: config, springs, SDF math) | Vitest 5 | Runs in Node |
| Behavior and component tests in real browsers | Playwright Test | Local Chrome, Edge, and Playwright Firefox, with Chromium and Firefox in hosted CI. Playwright WebKit runs the component contract (D-108) |
| End-to-end, keyboard, RTL/LTR, visual regression | Playwright Test 1.65 | `toHaveScreenshot` per browser, appearance, theme, and direction |
| Accessibility automation | axe-core 4.14 through `@axe-core/playwright` | Supplements, never replaces, manual screen-reader testing |
| Real Safari | `safaridriver` (ships with macOS) through WebDriver | Playwright WebKit is not Safari ([RENDERING_STRATEGY.md](RENDERING_STRATEGY.md#12-browser-support-policy)) |
| Bundle size | Repository script using Rolldown and Lightning CSS outputs with `node:zlib` | No extra dependency; method in [BUILD_AND_DISTRIBUTION.md](BUILD_AND_DISTRIBUTION.md) |

### 9.7 Linting and formatting

| Option | Assessment |
|---|---|
| **ESLint 10 + typescript-eslint 8 (strict type-checked) + Prettier 3** (chosen) | Mature type-aware rules (floating promises, unsafe `any`), stable formatter. |
| Biome 2.6 | One fast tool for lint and format; fewer type-aware rules. Reconsidered if type-aware coverage becomes sufficient. |
| Oxlint 1.x | Very fast; type-aware linting still maturing. Candidate for a future pre-lint step. |

### 9.8 Release

GitHub Actions verifies candidates. Publication and provenance checks require the separately authorized
[release procedure](../RELEASING.md). The [component standard](COMPONENT_STANDARD.md#12-public-api-surface)
defines the contracts covered by the public API.

### 9.9 Documentation site

The maintained documentation is in `docs/`. The [roadmap](../ROADMAP.md) tracks the public site as a
separate future project (D-36).

## 10. Risks specific to the architecture

| Risk | Mitigation |
|---|---|
| Surface manifest drifts from component CSS | Generated from component CSS at build time; test compares selectors |
| Attribute-based configuration conflicts with other libraries using `data-theme` | Prefix option also prefixes attributes |
| `tsc` emit misses bundler features (asset imports) | Packages contain no non-JS asset imports; CSS ships as separate files |
| Toolchain updates change type-aware lint support | Verify compiler and lint compatibility before upgrading (D-30) |

## 11. Design languages

This section describes the target that [D-113](../DECISIONS.md) sets. It is built in the steps of
[roadmap phase 15](../ROADMAP.md#15-design-languages); until a step lands, the other specifications describe what is
built.

A design language is data, never component code. One attribute, `data-style`, picks it for an element and everything
inside it, so the same markup, classes, and behaviors serve every language, and languages mix on one page.

```text
Markup and behaviors      components (one stylesheet each), @abgin/ui behaviors
        | read
Surface contract          bar, control, overlay, container, well
                          slots: fill, sheen, edge, shadow, shadow-pressed, backdrop, depth
        ^ fill in                              ^ override
Language packs            standard, glass      Dials: data-theme, data-shape, data-density, motion tokens
```

| Part | What it is | Lives in |
|---|---|---|
| Surface contract | The slot tokens of each surface role, and the shared light direction `--ab-light-angle` | `@abgin/css` tokens |
| Language pack | One CSS file of slot values, scoped to `[data-style="<name>"]`, and a JSON manifest: dial defaults, nesting, an optional engine, optional patches | `@abgin/styles` for Abgin's own, Glass among them; any package for others |
| Patch | A small stylesheet for one component in one pack, selected only when both are | Beside its pack |
| Engine | Optional rendering code a pack names in its manifest, loaded on demand (Glass: the optical engine) | Its own package |
| Dials | `data-shape` and `data-density`; a pack sets their defaults and the application can override each | `@abgin/css` tokens |

Rules:

1. Components never name a language, and packs never select a component, except in a patch.
2. A variant changes structure; a language changes material.
3. Every pack passes the same conformance test: every slot set, contrast held for each role in light and dark, and
   reduced transparency, more contrast, forced colors, and reduced motion handled.
4. A build holds the components it uses, the packs it lists, and their patches; a standard-only build holds no byte
   of any pack.

### Layers

| Layer | What it is | Ships as |
|---|---|---|
| Foundations | Tokens, themes, dials, the surface contract, base styles | `@abgin/css` |
| Primitives | The smallest pieces: layout helpers, `data-surface`, and the focus, overlay, and positioning runtime | `@abgin/css`, `@abgin/ui` |
| Components | Anything with its own CSS or behavior | One stylesheet and, if needed, one behavior module each |
| Blocks | Arrangements of components with no CSS of their own | Markup an application copies or a command writes |
| Layouts | Page skeletons; those that need CSS (shell, screen) are components | Markup, as blocks |
| Templates | Whole pages | The starters of `@abgin/create` (D-111) |

Blocks, layouts, and templates cost nothing until an application uses one, because they are its own markup.

### Showcase

`apps/showcase` is a private application, separate from the playground, with one page for each language: a shared
scene built from public components only, and a stage of the language's own (backdrop, headline, close-ups). No
package imports it, and the size check fails if a package fixture holds its code.

The scene lives in `src/scene.ts` and every page draws it the same way; a page adds only its own stylesheet, stage,
and, for Glass, the engine. A new language gets a page by copying `glass.html` and its two `src/` files and changing
the attribute, the stylesheet, and the words. Run it with `pnpm run showcase`.

## References

- Node.js release index. https://nodejs.org/dist/index.json
- typescript-eslint, dependency versions. https://typescript-eslint.io/users/dependency-versions/
- Lightning CSS. https://lightningcss.dev/
- Rolldown. https://rolldown.rs/
- Vite. https://vite.dev/
- Playwright. https://playwright.dev/
- npm trusted publishing. https://docs.npmjs.com/trusted-publishers
- pnpm workspaces. https://pnpm.io/workspaces
