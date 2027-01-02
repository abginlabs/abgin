import { availableParallelism } from "node:os";
import { defineConfig, devices } from "@playwright/test";

// Browser binaries live inside node_modules (project-local, never the user-wide cache). Playwright fixes the
// browser path when it is imported, so the package scripts set PLAYWRIGHT_BROWSERS_PATH=0 before it loads;
// setting it here as well covers direct `pnpm exec playwright test` runs (workers inherit it).
//   pnpm run browsers:install            (Firefox and WebKit, and for CI, Chromium)
process.env["PLAYWRIGHT_BROWSERS_PATH"] ??= "0";

const CI = Boolean(process.env["CI"]);
const linuxCI = CI && process.platform === "linux";
const PORT = Number(process.env["ABGIN_TEST_PORT"] ?? 4310);
// Override the Windows "Transparency effects" preference only where it applies. On Linux, a custom
// --blink-settings switch would replace Playwright's headless Chromium hover and pointer defaults.
const chromiumArgs = process.platform === "win32" ? ["--blink-settings=prefersReducedTransparency=false"] : [];

export default defineConfig({
  testDir: "tests/browser",
  testMatch: "**/*.e2e.ts",
  globalSetup: "./tests/browser/global-setup.ts",
  fullyParallel: true,
  // Keep half the runner's logical CPUs free for browser processes, and bound shared GPU contention.
  workers: Math.max(1, Math.min(6, Math.floor(availableParallelism() / 2))),
  forbidOnly: CI,
  retries: 0,
  outputDir: "test-results/browser",
  // On CI the github reporter also writes each failure as an annotation of the run, which anyone can read without signing in.
  reporter: [
    ...(CI ? [["github"] as const] : []),
    ["list"],
    ["json", { outputFile: "test-results/browser-results.json" }],
  ],
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: "off",
  },
  webServer: {
    command: `node tools/serve.ts ${PORT}`,
    url: `http://127.0.0.1:${PORT}/apps/playground/dist/index.html`,
    reuseExistingServer: false,
  },
  projects: [
    {
      // Use full Chromium in CI and the installed Chrome locally.
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        channel: CI ? "chromium" : "chrome",
        launchOptions: { args: chromiumArgs },
      },
    },
    ...(CI
      ? []
      : [
          {
            name: "msedge",
            use: { ...devices["Desktop Edge"], channel: "msedge", launchOptions: { args: chromiumArgs } },
          },
        ]),
    {
      name: "firefox",
      // Headed Firefox windows on the same Xvfb display share input and focus.
      ...(linuxCI ? { workers: 1 } : {}),
      use: {
        ...devices["Desktop Firefox"],
        headless: !linuxCI,
        ...(linuxCI ? { launchOptions: { env: { ...process.env, LIBGL_ALWAYS_SOFTWARE: "1" } } } : {}),
      },
    },
    {
      // Playwright's WebKit is the engine of Safari, not Safari itself (RENDERING_STRATEGY.md section 12). It runs the
      // component contract, the disabled states, how the controls move, the glass letters of display text, the presses
      // of the stepper, the sideways scroll of swipe actions, the pieces of a swap and the light and dark switch, the bubbles of a chat, a voice message, the beads on a string, fogged glass, handwriting, a contents list, the field at its foot, the row of filter chips, the speed dial, the mega menu, the shapes of status dots and of pictures, the wheels of a countdown, the marks of a chart, the line of a compare, the wave of a dock, a button back to the top, the openings of a page loader, the light of a tour, the drag of a sortable list, the swipe and the pull of a gallery, the lines of a split, the columns of a masonry, the frame of a cropper, the screens of a mockup, a field that a server draws anew while someone types, the stops of a smooth scroll, the look switcher, the long press of the context menu, the wheels of the
      // picker, the days of the calendar, the dots of the page control, the circles of avatars, the shapes and folders of app icons, the grid they stand in, the layouts of a window bar, the bars of skeletons,
      // the capsules of chips, the corners of indicators, empty states, the stars of a rating, the circles of steps,
      // the rings of meters, the hairlines between figures, the dots of a timeline, the folders of a tree, the rows of a
      // data table, widgets and the page that makes them, the layouts of a hero, the columns of a footer, the rings of color wells, the boxes of code entry,
      // the pages of a carousel, the arrows of tooltips, the colors of a color field, the two handles of a range pair, the pull of pull to refresh, objects moved, resized, dropped and in windows (@abgin/move), the pictures of a taste, the suggestions of a combobox, the search of a command
      // palette, the files of a file input, the moves between screens, Fern, the sample app that puts them all together,
      // and every component in the playground, which catch a style or a gesture that only works in Chromium and Firefox;
      // real Safari stays a release check.
      name: "webkit",
      testMatch: [
        "app-icon.e2e.ts",
        "auto-redrawn.e2e.ts",
        "avatar.e2e.ts",
        "button-extra.e2e.ts",
        "builder.e2e.ts",
        "calendar.e2e.ts",
        "carousel.e2e.ts",
        "chart.e2e.ts",
        "chat.e2e.ts",
        "voice.e2e.ts",
        "beads.e2e.ts",
        "fog.e2e.ts",
        "handwriting.e2e.ts",
        "composer.e2e.ts",
        "chip-filter.e2e.ts",
        "chip.e2e.ts",
        "code-entry.e2e.ts",
        "color-field.e2e.ts",
        "color-well.e2e.ts",
        "combobox.e2e.ts",
        "combobox-choose.e2e.ts",
        "command.e2e.ts",
        "compare.e2e.ts",
        "cropper.e2e.ts",
        "context-menu.e2e.ts",
        "contract.e2e.ts",
        "control-edge.e2e.ts",
        "controls-motion.e2e.ts",
        "countdown.e2e.ts",
        "cutout.e2e.ts",
        "dashboard.e2e.ts",
        "date-field.e2e.ts",
        "data-table.e2e.ts",
        "dials.e2e.ts",
        "design-packs.e2e.ts",
        "disabled.e2e.ts",
        "display-text.e2e.ts",
        "dock.e2e.ts",
        "mockup.e2e.ts",
        "empty-state.e2e.ts",
        "fab-dial.e2e.ts",
        "file-input.e2e.ts",
        "form-data.e2e.ts",
        "footer.e2e.ts",
        "hero.e2e.ts",
        "indicator.e2e.ts",
        "input-format.e2e.ts",
        "input-group.e2e.ts",
        "label-center.e2e.ts",
        "landing.e2e.ts",
        "loader.e2e.ts",
        "look-switch.e2e.ts",
        "marks.e2e.ts",
        "file-tabs.e2e.ts",
        "menubar.e2e.ts",
        "meter.e2e.ts",
        "move-docs.e2e.ts",
        "move-drop.e2e.ts",
        "move-everywhere.e2e.ts",
        "move-moving.e2e.ts",
        "move-resize.e2e.ts",
        "move-window.e2e.ts",
        "navbar-mega.e2e.ts",
        "page-control.e2e.ts",
        "picker.e2e.ts",
        "playground.e2e.ts",
        "range-pair.e2e.ts",
        "rating.e2e.ts",
        "refresh.e2e.ts",
        "sample-app.e2e.ts",
        "screen.e2e.ts",
        "select.e2e.ts",
        "showcase.e2e.ts",
        "sidebar.e2e.ts",
        "skeleton.e2e.ts",
        "smooth-scroll.e2e.ts",
        "icon-grid.e2e.ts",
        "photo-gallery.e2e.ts",
        "masonry.e2e.ts",
        "sortable.e2e.ts",
        "split.e2e.ts",
        "to-top.e2e.ts",
        "toc.e2e.ts",
        "toolbar-fixed.e2e.ts",
        "stat.e2e.ts",
        "status.e2e.ts",
        "stepper.e2e.ts",
        "steps.e2e.ts",
        "styles.e2e.ts",
        "surface-slots.e2e.ts",
        "swap.e2e.ts",
        "swipe.e2e.ts",
        "taste.e2e.ts",
        "timeline.e2e.ts",
        "type.e2e.ts",
        "toggle.e2e.ts",
        "tooltip.e2e.ts",
        "tour.e2e.ts",
        "tree.e2e.ts",
        "widget-generator.e2e.ts",
        "widgets.e2e.ts",
        "widgets-static.e2e.ts",
        "widgets-time.e2e.ts",
        "window-bar.e2e.ts",
      ],
      use: { ...devices["Desktop Safari"] },
    },
  ],
});
