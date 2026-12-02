# Examples

Each example shows how an application uses the same components and markup with its own build and dependencies.
Run the packed consumer workflow from the repository root to try the unpublished candidate. It packs the six
workspace packages, installs the tarballs into temporary application copies, and runs the consumer tests in
Chrome, Edge, and Firefox. Results go to `artifacts/verification/consumers.md` and
`artifacts/verification/consumers.json`. See the [release-readiness summary](../docs/RELEASE_READINESS.md).

| Example | What it shows | Build | Smoke tests |
|---|---|---|---|
| [HTML](html/) | CSS only in `index.html` and plain JavaScript in `app.html` using the standalone distribution | None | [Smoke tests](../tests/consumers/html.e2e.ts) |
| [Vite and TypeScript](vite-ts/) | Per-component CSS, direct behavior imports, toasts, and Glass on demand | `npm run build` | [Smoke tests](../tests/consumers/vite-ts.e2e.ts) |
| [Tailwind CSS 4](tailwind/) | Utilities and variants on Abgin component classes | `npm run build` | [Smoke tests](../tests/consumers/tailwind.e2e.ts) |
| [Documentation](documentation/README.md) | Component specimens, a private-candidate Quick Start, and the original reading composition in three distributions | Catalog and packed runner | [Smoke tests](../tests/consumers/documentation.e2e.ts) |
| [React 19](react/) | Server rendering, hydration, and Strict Mode effect replay | `npm run build` | [Smoke tests](../tests/consumers/react.e2e.ts) and [Strict Mode](../tests/consumers/react-strict.e2e.ts) |
| [Vue 3](vue/) | Server rendering, hydration, and a composable that mounts behaviors | `npm run build` | [Smoke tests](../tests/consumers/vue.e2e.ts) |
| [Laravel 13 and Livewire 4](laravel/README.md) | Blade, DOM morphing, `wire:navigate`, validation, and RTL | `npm run build` | [Smoke tests](../tests/consumers/laravel.e2e.ts) |
| [Django 6.1](django/README.md) | Static files, server-side validation, inserted HTML, and RTL | `npm run assets` | [Smoke tests](../tests/consumers/django.e2e.ts) |

```sh
pnpm install --frozen-lockfile
pnpm run build
pnpm run browsers:install
pnpm exec node tools/consumers.ts
```

Add `--only tailwind,react` to select examples or `--no-browsers` for installation and build checks.
Install Chrome and Edge for local browser runs. The browser installation script supplies project-local Firefox.

Run `pnpm exec node tools/consumers.ts --only documentation` to compare the three builds of the documentation example.
The runner prepares the shared HTML with each distribution's CSS and JavaScript entries before building it.
To use the already reviewed tarballs, start with the [Quick Start](../docs/INSTALLATION.md#quick-start-with-the-private-candidate)
or [build the component catalog](documentation/README.md#run-the-catalog-with-the-private-candidate).

Once Abgin is published, run `npm install` in each example and use its build command from the table.
Serve the HTML example or the `dist/` folders of built Vite examples over HTTP. Follow the Laravel and Django
guides for their application servers.

- **HTML:** Keep `css/`, `abgin.js`, and `chunks/` together when serving the standalone distribution.
- **Vite and TypeScript:** [The entry module](vite-ts/src/main.ts) selects individual behavior modules and loads
  optical Glass on demand. A CSS-only page can start with `@abgin/css/standard.css`.
- **Tailwind:** Use the plugin to generate the Abgin classes found in your templates. See the
  [plugin guide](../packages/tailwind/README.md) for source detection and optional appearances.
- **React and Vue:** Render the HTML using normal components. Mount behaviors after hydration and dispose the
  scope in the [React effect](react/src/useAbgin.ts) or [Vue composable](vue/src/useAbgin.ts).
- **Blade and Livewire:** The [Laravel example](laravel/README.md) needs a Laravel host project. Its Blade renders
  the markup and Livewire updates it. The browser owns behavior setup and cleanup.
- **Django:** The [Django project](django/README.md) copies standalone files into `static/abgin/` and uses native
  form markup and server-side validation in its templates.

The React fixture also builds and prerenders a development copy in the temporary consumer's `react/dist-strict/`.
The Strict Mode test checks effect setup, cleanup, and the behavior after the replay.

Laravel needs PHP 8.3 or later and Composer on `PATH`. Django needs Python 3.12 or later. Set `ABGIN_PYTHON` to the
desired interpreter if you have multiple Python versions. The runner reports examples with missing prerequisites
as not run.
