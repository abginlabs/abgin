# Contributing to Abgin

Use the [architecture guide](docs/spec/ARCHITECTURE.md) to find the right package and the
[component standard](docs/spec/COMPONENT_STANDARD.md) to check markup and behavior contracts. The
[roadmap](docs/ROADMAP.md) lists open release work. The [decision record](docs/DECISIONS.md) explains the design trade-offs.

## Requirements

To work on this repository you need:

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

Before you open a pull request, run the checks and the browser tests:

```sh
pnpm run verify
pnpm run test:browser
```

Local browser tests also require Chrome and Edge. Run `pnpm run dev` to inspect the reference pages. Browser automation uses
the project-local Firefox binary. Visual baselines are compared on Windows. Include the browser version, operating system,
appearance, theme, direction, reproduction steps, and relevant output when reporting a problem.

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
packages/mcp/        @abgin/mcp: the server that lets AI assistants ask Abgin (runs in Node.js)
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
and Glass. `@abgin/move` depends on Core and UI. `@abgin/create` depends on CSS only, and `@abgin/mcp` on none. These two run in Node.js. ESLint,
`pnpm run check:boundaries`, and the size fixtures enforce these rules
([ARCHITECTURE.md](docs/spec/ARCHITECTURE.md#5-prohibited-dependencies)).

## Writing and code quality

Use plain, professional English in documentation, public APIs, examples, interface text, errors, diagnostics, and release
notes. Explain what developers need to know, why it matters, and what to do next. Describe shipped behavior in the present
tense, label proposals clearly, and leave out internal milestones, repeated explanations, and unsupported claims.

Use meaningful names and focused functions. Prefer semantic HTML, CSS, and native browser APIs where they fit. Reuse
existing patterns, make resource ownership and failure handling explicit, and comment on decisions that need context.
Preserve working public APIs and algorithms unless the change addresses a concrete problem. Apply the same standards to
Abgin's documentation website and its maintenance tools.

Anything that changes how a component looks or how things are grouped follows the
[grouping and emphasis rules](AGENTS.md#grouping-and-emphasis-rules-gestalt). They are written for AI agents and hold for
everyone.

## Changes and review

When a public component, class, token, API, or behavior changes, update the corresponding documentation, metadata,
examples, and Changelog entries where they apply. Keep these changes with the implementation so reviewers can verify
the public contract together.

The [Website handoff guide](docs/website-handoff/automation.md) explains how to prepare a reviewed documentation-only
handoff against the existing framework packages. Framework releases follow the [release procedure](docs/RELEASING.md).

The framework repository owns reusable UI, tokens, rendering, package distribution, tests, and public metadata. It also
owns the technical, installation, component, and migration documentation, runnable examples, and changelog source.
The Website repository owns its application, documentation layouts, navigation, search, version and changelog presentation,
site pages, SEO, visual design, hosting, and deployment. See the [documentation source inventory](docs/website-handoff/documentation-source-inventory.md)
and [Website consumption guide](docs/website-handoff/documentation-consumption-guide.md).

- For a component change, update its metadata and reference page when the public contract changes. Reuse the same markup
  in Standard and Glass. Check keyboard use, focus, RTL/LTR, and narrow layouts.
- Keep runtime imports inside the documented package boundaries. Verify optional Glass calls and lazy imports with the
  size fixtures and the packed example applications when changing distribution code.
- Add regression coverage for the behavior the change fixes and run the corresponding checks. Include the checks and any
  environment limitations in the review notes. Visual baseline and bundle-budget changes require review.
- When deliberately changing the public API, review the inventory diff produced by `pnpm run check:api --write` and document
  any breaking change, deprecation, and migration in the changelog.
- Record user-facing changes in the Unreleased section of the [changelog](CHANGELOG.md). In the review, describe the
  change and how to reproduce it. List the checks you ran and explain any checks you could not run.
- Keep credentials and machine-specific settings out of source changes and review attachments. Package boundary, export,
  bundle-size, and packed-consumer reports are generated under `artifacts/verification/`.

Use the [security reporting policy](SECURITY.md) for suspected vulnerabilities. See the [license](LICENSE) for code licensing.
