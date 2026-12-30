# Abgin

Abgin is an independent, open-source UI framework for HTML, CSS, and JavaScript. Its Standard bundle includes 31 components.
Selective imports add Code and Kbd components, Prose typography, Background, and Clipboard behavior. The optional
Glass design language uses the same markup and classes and draws on Apple's published design guidance.

Install the standalone distribution from npm with `npm install @abgin/abgin`. For modular installs or a CDN URL,
see the [installation guide](docs/INSTALLATION.md).

To start a new app instead, run `npm create @abgin@latest my-app` and pick a starter (a phone app, a dashboard, or a
landing page) and one of six looks ([@abgin/create](packages/create/README.md)).

## Try a component

After [building the repository](#setup), copy the entire `packages/abgin/dist/` directory to `abgin/` beside
your HTML file. Use the stylesheet and a button class.

```html
<!doctype html>
<html lang="en" data-theme="auto">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Abgin example</title>
    <link rel="stylesheet" href="./abgin/css/standard.css" />
  </head>
  <body>
    <button type="button" class="btn btn-primary">Save changes</button>
  </body>
</html>
```

- Set `data-theme` to `light`, `dark`, or `auto` on the page or a section. Use `dir="rtl"` for right-to-left content.
- For Glass, load `./abgin/css/abgin.css` and add `data-style="glass"` to the page or section. CSS Glass works
  without JavaScript. The optical WebGL 2 renderer is optional.
- Most components work with CSS or native HTML behavior. For keyboard behaviors such as tabs and command menus,
  follow the [behavior setup](docs/INSTALLATION.md#3-behaviors) for a browser module or bundler.

The [installation guide](docs/INSTALLATION.md) covers selective CSS imports, optional Glass rendering,
and the [public npm Quick Start](docs/INSTALLATION.md#quick-start).
The [component reference](docs/components/README.md) covers markup, modifiers, and interaction details.
[Widgets](docs/widgets/README.md) shows the phone-style widgets of `@abgin/widgets`, and [Move](docs/move/README.md) the
objects people move freely in an area with `@abgin/move`.
To use your brand colors, [make your own theme](docs/THEMES.md) with the theme builder or `@abgin/css/theme`.
[How Abgin groups things](docs/GROUPING.md) helps you lay out a page: space, surfaces, and one main action.
[Design languages](docs/DESIGN_LANGUAGES.md) explains how one attribute switches the look between Standard and Glass,
and [Write a style](docs/WRITING_A_STYLE.md) shows how to make your own.
The [examples](examples/README.md) include HTML, Vite, Tailwind, Blade, Livewire, Django, React, and Vue.

## Requirements

An app with Abgin needs only what its bundler needs. To work on this repository you need:

- Node.js 24.15 or later (development uses Node.js 26).
- pnpm 12.21.0, the version pinned in `package.json` (`packageManager`). Use Corepack
  (`corepack enable`) or run pnpm through npx without a global installation: `npx pnpm@12.21.0 <command>`.
- For browser tests: Google Chrome and Microsoft Edge (local runs use the installed browsers) and Playwright's
  Firefox build, installed inside `node_modules` by `pnpm run browsers:install`.

## Setup

```sh
pnpm install --frozen-lockfile
pnpm run build
```

To run the local Playwright suite, install its project-local Firefox build with `pnpm run browsers:install`.

<details>
<summary>pnpm on Windows x64</summary>

If the npx shim fails, install the pinned native package and add it to the current PowerShell session.

```powershell
npm.cmd install --prefix .review/toolchain --ignore-scripts @pnpm/exe.win32-x64@12.21.0
$abginPnpm = (Resolve-Path '.review/toolchain/node_modules/@pnpm/exe.win32-x64').Path
$env:Path = "$abginPnpm;$env:Path"
pnpm --version
```

</details>

## Commands

| Command | What it does |
|---|---|
| `pnpm run build` | Builds every package (`tsc -b` for TypeScript, the token and CSS build for `@abgin/css`) |
| `pnpm run typecheck` | Strict type checking of packages, tests, tools, and apps |
| `pnpm run lint` | ESLint (type-aware, package-boundary rules) and Stylelint (logical properties) |
| `pnpm run format` / `format:check` | Prettier |
| `pnpm test` | Unit and integration tests (Vitest) |
| `pnpm run test:browser` | Builds the reference page, then runs the Playwright tests in Chrome, Edge, and Firefox |
| `pnpm run check:boundaries` | Package dependency rules and graph |
| `pnpm run check:exports` | Packs each package and checks its exports with publint and arethetypeswrong |
| `pnpm run check:api` | Checks the built package and CSS API against the [public inventory](docs/public-api.json) |
| `pnpm run size` | Bundles the size fixtures and checks the budgets |
| `pnpm exec node tools/consumers.ts` | Installs the packed packages into the examples outside the workspace, builds them, and runs their smoke tests (needs the network) |
| `pnpm run bench` | Benchmarks, one browser at a time; compare two versions with `tools/bench-compare.ts` |
| `pnpm run bench:release` | Builds and measures representative Standard, CSS Glass, and optical pages |
| `pnpm run dev` | Reference page development server (`apps/playground`) |
| `pnpm run showcase` | The design languages side by side (`apps/showcase`) |
| `pnpm run verify` | Build, type check, lint, formatting check, unit tests, boundaries, exports, API inventory, and size |

### Documentation examples

Run `pnpm run dev` and open these paths on the Playground server.

- `/docs-standard.html` uses selective CSS for reading, a reference table, and native Menu navigation with JavaScript disabled.
- `/compositions.html` adds a responsive Drawer, Preview and Code tabs, and Clipboard for both Standard and CSS Glass.
- `/docs-glass.html` lets you opt in to optical Glass and inspect fallback and recovery over declared Background images.

## Repository structure

```text
packages/core/       @abgin/core: configuration, lifecycle, feature detection, frame scheduler
packages/css/        @abgin/css: tokens, themes, base, components, Prose, utilities, glass lite CSS, manifests
packages/ui/         @abgin/ui: behaviors of navigation and overlay components, accessibility utilities
packages/glass/      @abgin/glass: loader, scene and backdrop engine, WebGL 2 optical backend, motion engine
packages/widgets/    @abgin/widgets: phone-style widgets, a shared parent and one small file for each widget
packages/move/       @abgin/move: objects people move and resize freely in an area, and windows, each ability a part
packages/taste/      @abgin/taste: one line dresses an app for a day or a season, with a template, pictures and an effect
packages/tailwind/   @abgin/tailwind: the Tailwind CSS 4 plugin
packages/icons/      @abgin/icons: accessible SVG rendering and icon set adapters
packages/abgin/      @abgin/abgin: standalone style sheets and browser module, for pages without a build step
packages/create/     @abgin/create: `npm create @abgin`, a new app from a starter (runs in Node.js)
examples/            example projects: HTML, Vite and TypeScript, Tailwind, React, Vue, Laravel and Livewire, Django
docs/components/     one page per component
docs/widgets/        one page per widget of @abgin/widgets
docs/move/           how to use @abgin/move, one page for each part
apps/playground/     components, application demo, reference, glass debug, optical, material, geometry, motion, accessibility, and performance pages (private, not published)
apps/showcase/       one page for each design language around the same small app (private, not published)
tests/unit/          cross-package unit tests (SSR imports, boundary checker, budgets, statistics)
tests/browser/       Playwright tests, fixtures, and reference pictures
tests/consumers/     smoke tests of the examples as installed from the packed packages
tests/size/          size and tree-shaking fixtures, and the size budgets
tests/bench/         benchmarks
tools/               repository scripts: boundaries, exports, size, consumers, benchmark comparison, static test server
artifacts/           generated verification reports under artifacts/verification/ (ignored by Git)
docs/                project brief, roadmap, decisions, specifications
```

## Package boundaries

`@abgin/core` imports nothing from the monorepo. `@abgin/ui`, `@abgin/glass`, `@abgin/widgets` and `@abgin/taste` depend on
`@abgin/core` only and never on each other. `@abgin/css` has no JavaScript dependency and works without JavaScript. No package depends on
an application framework. `@abgin/tailwind` has `tailwindcss` as its only peer. `@abgin/abgin` bundles Core, CSS, UI,
and Glass. `@abgin/move` depends on Core and UI. `@abgin/create` depends on CSS only, and it is the one package that runs in Node.js. ESLint,
`pnpm run check:boundaries`, and the size fixtures enforce these rules
([ARCHITECTURE.md](docs/spec/ARCHITECTURE.md#5-prohibited-dependencies)).

## License

Abgin is distributed under the [MIT License](LICENSE). See the [license decision](docs/DECISIONS.md#license)
for attribution and third-party notices.

See the [contribution guide](CONTRIBUTING.md), [security policy](SECURITY.md), and [release procedure](docs/RELEASING.md).
