# Runnable documentation examples

Use the [Quick Start](../../docs/INSTALLATION.md#quick-start) to build your first Standard page with public npm
packages. The catalog groups the component examples by task. Fern, the dashboard, and the landing page are also the
starters of `npm create @abgin` ([@abgin/create](../../packages/create/README.md)): change them here, and new apps
change with them.

| Example | What to try |
| --- | --- |
| [Reading and layout](reading.html) | Open native Menu and Accordion disclosures. Compare the article typography with an excluded live Card. |
| [Navigation and commands](navigation.html) | Select Tabs, move through a Toolbar, open a Dropdown or Popover, confirm a Modal, and follow Pagination links. |
| [Form validation and table selection](data-entry.html) | Correct an invalid field, submit locally, and select rows in a scrollable table. |
| [Tooltip and Drawer](overlays.html) | Compare native and enhanced interactions. Open with the keyboard and check dismissal and focus. |
| [Task progress and feedback](feedback.html) | Start a local task and compare determinate progress, an activity indicator, and completion feedback. |
| [Code and Clipboard](code.html) | Scroll and copy an annotated source listing. Compare the displayed annotation marks with the copied text. |
| [Background and optical Navbar](optical.html) | Enable the optical renderer, change the Background composition, and check CSS fallback and recovery. |
| [Sample app: Fern](sample-app.html) | A whole phone app. Water a plant with a swipe, open one from its card, change its care in sheets, and switch to Glass, dark, or Persian in Settings. Best at phone width. |
| [Starter: dashboard](dashboard.html) | A shop's back office. Switch the period, search and page through the orders, ship one from its row menu, and add one with New order. |
| [Starter: landing page](landing.html) | A product page. Switch the prices to yearly, open a question, and sign up. On a phone, open the menu. |
| [Component playground](playground.html?component=button) | Pick any component, change its color, size, state, and look, try its tokens, and copy the code for HTML, React, or Vue. |
| [Theme builder](theme-builder.html) | Pick your brand colors, grays, corners, density, glass, and motion, see the kit in light and dark, and copy the theme as CSS. Every color is checked for contrast. |

## Run the catalog with the private candidate

Build the Core packages from the repository root so the inventory checker can read the workspace exports. Use
the reviewed candidate's `website-framework-reference.json` and its sibling `package-candidates/` directory.
The script also accepts the Website's reviewed `framework.lock.json` with the same layout.

```sh
pnpm run build
node tools/documentation-consumer.ts /path/to/website-framework-reference.json
```

Change to the independent consumer directory printed by the command and run `npm run preview`. Open
`http://127.0.0.1:4315/`. The command verifies the tarball hashes, installs the four required Abgin packages locally,
compares installed distribution bytes, type-checks the fixture scripts, and runs the Vite build. Use `--offline`
when your npm cache already has the public Vite and TypeScript dependencies.

## Use the source in another page

The [inventory](examples.json) associates a runnable HTML page with the source files it loads and the HTML IDs
that locate its specimens. Read `page` together with `sources` for a complete example. Use the original files
for the preview, displayed code and copy source. A preview in a separate document can keep the original IDs,
attributes, and relative paths. For an inline preview, update every ID and its references together, including
selectors in the behavior setup, and dispose the behavior when removing the preview.

Vite resolves stylesheet links, bundles the module entries, and rewrites local asset references for the preview.
Copy the original source bytes when presenting the source to a reader. If an excerpt omits the surrounding page,
include the needed styles, behaviors, and assets. The demo scripts use browser page lifecycle events for cleanup.
In a single-page application, wire the same teardown into the route or component lifecycle.

From the Core root, `node tools/documentation-inventory.ts` checks the sources against the built package exports
and prints their hashes. Browser tests use the independent consumer build. Set `ABGIN_DOCUMENTATION_DIST` to
its `dist/` directory and run `pnpm exec playwright test -c playwright.documentation.config.ts`.

The original [documentation composition](page.html) is built separately by the
[packed consumer workflow](../README.md) in selective CSS, Standalone, and Tailwind variants.
