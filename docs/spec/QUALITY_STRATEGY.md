# Quality Strategy

This specification describes Abgin's release requirements, test layers, and quality gates. Reference-device
performance targets remain provisional pending measurements on displayed low-, mid-, and high-class hardware.
The [release-readiness summary](../RELEASE_READINESS.md) records the candidate's open checks.

Record each verification result as passed, failed, not run with a reason, or not applicable.

## 1. Principles

1. A requirement without a measurement method is not a requirement.
2. Automated checks gate merges; manual checks gate releases.
3. Keep logs, reports, screenshots, and recordings with their verification results.
4. Tests cover both appearances, both directions, and both built-in themes unless a test is explicitly
   about one of them.

## 2. Release requirements

### Accessibility

| Requirement | Method |
|---|---|
| WCAG 2.2 level AA conformance target for every component in every supported theme, appearance, and direction [Q1] | Automated axe-core scans in Playwright for each component state; manual audit per component |
| Text contrast at least 4.5:1 (3:1 for large text) and contrast at least 3:1 for non-text UI and focus indicators | Check theme colors in the token build and render the fixed glass test backdrops (photo, text page, gradient, dark video frame). Hide label glyphs with transparent text fill while keeping the computed label color readable to the engine, then measure that color against every sampled label pixel. For an optical check, confirm the intended renderer drew the surface and reduced transparency was off. Measure focus contrast only where the ring was drawn (D-58) |
| Keyboard patterns follow the WAI-ARIA Authoring Practices [Q2] | Playwright keyboard tests per pattern |
| Screen reader behavior | Manual matrix before each release: NVDA with Firefox and Chrome on Windows, VoiceOver with Safari on macOS and iOS, TalkBack with Chrome on Android |
| Zoom and reflow at 200% and 400% without loss of content (WCAG 1.4.4, 1.4.10) | Playwright viewport and zoom tests |
| No conformance claim without evidence | Release notes cite the audit report; otherwise they say "not audited" |

Automated suites cover axe checks, accessibility-tree comparison, keyboard, focus, reflow, text size and spacing,
target size, and dynamic preferences. The [manual checklist](ACCESSIBILITY.md#manual-checklist) describes the
remaining assistive-technology and physical-device checks.

### RTL and LTR

| Requirement | Method |
|---|---|
| Every component renders and behaves correctly with `dir="rtl"` and `dir="ltr"` | Visual regression in both directions; keyboard tests with direction-aware arrow mapping |
| No physical CSS properties without a documented reason | Stylelint rule in CI |
| Mixed-direction content (Persian or Arabic with Latin and numbers) displays correctly | Fixture pages with mixed content; manual review by a reader of the language |

### Keyboard interaction

- Every interactive element is reachable and operable by keyboard, with a visible focus indicator.
- Focus is never trapped except inside modal dialogs, and returns to the invoker on close.
- Method: Playwright tests per component; manual check of tab order on fixture pages.

### Touch interaction

- Targets meet `--ab-target-min` (24 CSS px) everywhere and `--ab-target-coarse` (44 CSS px) under
  `pointer: coarse`.
- No functionality depends on hover.
- Gestures (drawer swipe, slider drag) have non-gesture alternatives.
- Method: automated target-size measurement in Playwright with touch emulation; manual tests on real
  iOS and Android devices.

### Responsive design

- Components work from 320 CSS px viewport width upward.
- Method: Playwright screenshots at 320, 375, 768, 1024, 1440, and 1920 px widths.

### Cross-browser behavior

- Policy: [RENDERING_STRATEGY.md](RENDERING_STRATEGY.md#12-browser-support-policy).
- Hosted CI builds and checks on Linux and Windows, not on macOS, and runs the browser tests on Linux in Playwright
  Chromium and Firefox. The local Windows suite uses Chrome, Edge, and Playwright Firefox. Both also run a chosen part
  of the tests in Playwright WebKit (D-108).
- Release: real Safari (macOS, current and previous major), real iOS Safari, real Android Chrome, and
  Edge on Windows. Playwright WebKit results are never reported as Safari results.
- Firefox remote-protocol screenshots have omitted `backdrop-filter` in desktop tests even when the visible window
  composites it. This observation was verified against operating-system capture.
  Visual baselines for glass in Firefox therefore need a capture of the composited window; computed-style
  checks are unaffected.

### Visual regression

- Component sheets are compared across appearances, themes, and directions, using up to 30 differing pixels per sheet
  (D-92). Glass sheets use static backdrops and a fixed frame. Baseline changes require review.
- The reference PNGs are compared on Windows with Chrome and Playwright Firefox because text rendering varies by OS.
  The optical material uses measured pixel assertions in `components-glass.e2e.ts`.

### Type safety

- `tsc --noEmit` with the settings in [ARCHITECTURE.md](ARCHITECTURE.md#93-language-typescript) passes
  with zero errors.
- No `any` in public type declarations (lint rule).
- Packed packages pass `@arethetypeswrong/cli` and `publint`.

### Bundle size

The budgets in [tests/size/budgets.json](../../tests/size/budgets.json) are the source of truth. Each measure
records a Brotli-compressed byte ceiling and an accepted size. Fixtures cover component CSS, representative
applications, behavior modules, the Glass loader and its lazy chunks, the standalone distribution, and the
Tailwind plugin. See [build and distribution](BUILD_AND_DISTRIBUTION.md#10-measuring-incremental-cost).

`pnpm run size` fails if a measure exceeds its ceiling or grows above its accepted size by more than 2% or
200 bytes, whichever is larger. It writes measured sizes, differences, and budget results to
`artifacts/verification/`. Changes to accepted sizes require review.

Raised budgets and why (each set about 2.5% above the size it grew to):

- 2026-12-20, `css-segmented` 1300 → 1500 B: a long label takes the room it needs, placed by anchors.
- 2026-12-20, `js-behaviors-all` 28200 → 29300 B: the knob script (about 1.2 KB), and the palette and combobox scrolling
  only their list.
- 2026-12-20, `css-standard` 16400 → 17050 B, `app-standard` 17650 → 18250 B, `dist-standard-css` 16500 → 17050 B,
  `dist-abgin-css` 19700 → 20250 B, `tailwind-all` 17700 → 18200 B, `tailwind-all-glass` 22700 → 23350 B: the button bead,
  hover that keeps the color's hue, the vertical range, and the segmented control's long labels.
- 2026-12-20, `css-app-form` 7750 → 8100 B, `css-app-dashboard` 6250 → 6650 B, `css-app-workspace` 8450 → 8750 B: the
  button bead and hover in every application; the form also takes the vertical range.
- 2026-12-21, `css-segmented` 1500 → 1550 B: the thumb slides in Safari again, from the edges the control moves.
- 2026-12-21, `style-neumorphism` 6750 → 7050 B, `style-clay` 8100 → 8600 B, `style-jelly` 9000 → 9475 B, `style-skeuo`
  10700 → 10975 B: a Standard region inside a style looks and moves as Standard, with the values it goes back to.
- 2026-12-21, `css-all` 19600 → 20200 B: a Standard region inside a style keeps a theme of your own (its text color, and a
  second copy of the one share that differs between light and dark).
- 2026-12-21, `css-empty` 2850 → 2950 B, `tailwind-base` 3500 → 3650 B: the five named gaps. `css-button` 1400 → 1450 B:
  its gap has a name, which repeats less of the text around it than the old formula did.
- 2026-12-21, `css-modal` 850 → 900 B: the title and the text of a dialog stand together, apart from the buttons.
- 2026-12-21, the surface ladder, one look for each kind of line, and text on one edge (about 3% on the whole CSS):
  `css-empty` 2950 → 3050 B, `css-app-form` 8100 → 8400 B, `css-app-dashboard` 6650 → 6850 B, `css-app-workspace`
  8750 → 9050 B, `css-standard` 17050 → 17500 B, `css-all` 20200 → 20750 B, `tailwind-all` 18200 → 18850 B,
  `tailwind-all-glass` 23350 → 24150 B, `tailwind-all-clay` 26850 → 28250 B.
- 2026-12-21, `css-menu` 1100 → 1200 B, `app-standard` 18250 → 18400 B: the items of a menu come in as a group.
  `js-toast` 3100 → 3400 B: toasts make room and close a gap together. `css-tabs` 1350 → 1400 B, `css-glass-lite`
  3250 → 3300 B: text on the page itself stays readable over a picture in Glass.
- 2026-12-21, `css-glass-base` 1900 → 1950 B: Glass itself did not change. The number is a difference between two
  compressed files, and one new line in the theme (`--ab-private-dark`) moved it by about 20 bytes.
- 2026-12-21, `dist-standard-css` 17050 → 17500 B, `dist-abgin-css` 20250 → 20750 B: the same stylesheets in the standalone
  package, at the limits `css-standard` and `css-all` already have. `dist-abgin-js` 3500 → 3600 B: a page with many
  components starts faster, since the class prefix is read once.
- 2026-12-21, the data table: `css-data-table` 2800 B and `js-data-table` 6800 B are new, and `js-behaviors-all`
  29300 → 34600 B holds its script. A page that uses `@abgin/ui/auto` loads that script only where there is a data table,
  and its part for search and pages only where there is one of those. `style-clay` 8600 → 8700 B: the look of a data table.
- 2026-12-21, the columns and groups of a data table: `js-data-table` 6800 → 9100 B, `css-data-table` 2800 → 3225 B, and
  `js-behaviors-all` 34600 → 36800 B, for the menu of columns, titles to drag, sorting by several, and rows in groups. About
  1700 B of it is the part for columns, which a page loads only where a table has one of those. `app-standard`
  18400 → 18500 B: a striped table leaves out the titles and sums of groups, and `@abgin/ui/auto` knows the new part.
  The accepted sizes of `js-tabs`, `dist-standard-css` and `dist-abgin-css` follow what they grew to within their limits
  since 0.3.0: components take their first measures together, and stripes count only the rows that show.
- 2026-12-21, things inside a field: `css-input-group` 2700 B, `css-glass-input-group` 100 B, `js-input-group` 2600 B and
  `js-field` 1900 B are new, and `js-behaviors-all` 36800 → 37800 B holds the two scripts. `js-auto` 2700 → 2800 B and
  `dist-abgin-js` 3600 → 3700 B:
  `@abgin/ui/auto` knows three more parts. `css-glass-lite` 3300 → 3400 B: Glass itself did not change. It is a difference
  between two compressed files, and the errors that show by themselves are new in the smaller one. The accepted size of
  `style-skeuo` follows within its limit (+2.2%: a field now looks at the control inside it), and so does `js-data-table`
  (+2.5%: tables measure together and wait until they are on screen) and `tailwind-all-clay` (+2.1%, the new classes).
- 2026-12-21, the looks of a field (eight, from `field-box` to `field-solo-inverted`), and how a field moves: a light that
  spreads from where it was touched, a line that grows, a label that floats, a nudge when it is wrong. Every field control
  now carries the slots a look fills, so each grew: `css-field` 800 → 1550 B (the eight looks themselves, about 280 B),
  `css-input` 1100 → 1650 B, `css-select` 1200 → 1750 B, `css-textarea` 1050 → 1600 B, `css-file-input` 2300 → 2650 B,
  `css-search` 800 → 1450 B, `css-stepper` 1200 → 1900 B and `css-input-group` 2700 → 3800 B (the label inside, the gap of
  the outline, the check mark). Together: `css-standard` 17500 → 19100 B, `css-all` 20750 → 22600 B, `css-app-form`
  8400 → 9900 B, `app-standard` 18500 → 20300 B, `css-glass-lite` 3400 → 3500 B, and `css-glass-field` 250 B is new (the
  thin frosted layer of the underline and ghost looks). Each style says how its fields look: `style-neumorphism`
  7050 → 7400 B, `style-clay` 8700 → 9100 B, `style-jelly` 9475 → 9950 B. Tailwind: `tailwind-base` 3650 → 3850 B,
  `tailwind-all` 18850 → 20950 B, `tailwind-all-glass` 24150 → 26800 B, `tailwind-all-clay` 28250 → 30500 B; a page that uses
  no look gets none of their rules. Scripts: `js-field` 1900 → 2000 B and `js-input-group` 2600 → 2700 B, for the point
  where a field was touched and the width of the label in the outline's gap. The owner approved these on 2026-12-21.
  `dist-standard-css` 17500 → 19100 B and `dist-abgin-css` 20750 → 22600 B are the same stylesheets in the standalone
  package, at the limits `css-standard` and `css-all` now have. The other accepted sizes follow what they are now, within
  their limits.
- 2026-12-22, choosing in a combobox: a select you can search, choosing many with chips, tags, only from the list, and
  options from your application. What loads later is now measured on its own, so `js-combobox` counts only its entry:
  4600 → 5400 B (the list that answers your application, the phone sheet, and the guard against the browser's own list).
  `js-combobox-select` 4800 B (the searchable select and the chips of many) and `js-combobox-tags` 2600 B (tags you type)
  are new; a page loads each only when it has one. `css-combobox` 1300 → 2830 B: the chips, the tags, the search inside
  the list and the sheet on a phone. `js-behaviors-all` comes down 37800 → 34700 B, since the parts that load later no
  longer count in it. The owner approved these on 2026-12-22.
- 2026-12-22, picking a date and a time: the calendar now shows a range as one band, two months side by side, and days
  you cannot pick, so `js-calendar` 4000 → 4550 B and `css-calendar` 1300 → 1475 B. The date field is new:
  `js-date-field` 5000 B counts only its entry, since the panel with the calendar, the presets and the list of times
  loads when it first opens; `css-date-field` 2130 B and `css-glass-date-field` 300 B. `js-behaviors-all` 34700 →
  36700 B, as it holds the date field too. The owner approved these on 2026-12-22.
- 2026-12-22, room inside a field: whatever stands in a field keeps the tight gap from its edges and its line, and
  every field carries that room, so `css-select` 1750 → 1800 B. The keys of a stepper stand inside it, 1900 → 2000 B
  for `css-stepper`, and chips take their height from the field, 2830 → 2900 B for `css-combobox`. With them
  `css-all` 22600 → 22700 B and `css-glass-lite`, which is counted from it, 3500 → 3700 B. The owner approved these
  on 2026-12-22.
- 2026-12-22, the rest of the inputs: two handles on one range, marks in a switch, files on their way, codes in
  groups, and units. `css-range` 900 → 1200 B, `css-file-input` 2650 → 3050 B, `css-code-entry` 1500 → 1700 B. Codes
  in groups load the typing format only where a code has groups, so `js-code-entry` counts its entry, 1800 → 1950 B.
  The color field is new: `css-color-field` 1700 B, `css-glass-color-field` 300 B and `js-color-field` 1800 B. With
  them `css-app-form` 9900 → 10250 B, `js-behaviors-all` 36700 → 37000 B, `js-auto` 2800 → 2850 B, and
  `style-skeuo` 10975 → 11200 B for the marks in its switches and the room for its keys in a field. The owner approved
  these on 2026-12-22.
- 2026-12-22, the tooltip: an arrow that is part of its box, four sides and three alignments that flip and shift, an
  opening of its own in each style, delays you can set, and `tooltip-open`. `css-tooltip` 1050 → 1700 B and
  `js-tooltip` 4500 → 5400 B. Firefox misplaces content beside its anchor, so the placement checks that once a page;
  `js-combobox`, which shares it, 5400 → 5450 B. With them `css-standard` 19100 → 19700 B, `css-all` 22700 → 23100 B,
  `app-standard` 20300 → 20850 B, `js-behaviors-all` 37000 → 37650 B, and `style-skeuo` 11200 → 11250 B for its
  flickering label. The owner approved these on 2026-12-22.
- 2026-12-22, buttons, parts 1 and 2: the extras inside a button and its feedback while work runs, in their own
  stylesheet, `css-button-extra`, 1200 B. The tooltip shows the name of a folded or icon-only button, `js-tooltip` 5400 →
  5550 B; a form that is sent once loads `@abgin/ui/button` from the auto loader, `js-auto` 2850 → 2950 B; with them
  `js-behaviors-all` 37650 → 37800 B, and `style-skeuo` 11250 → 11300 B for its patch of the extras. The owner approved
  these on 2026-12-22.

The check itself changed in two places on 2026-12-21. The modules that measure as they start may contain `together`, which
they share since then. And a style may name `[data-material]` in a selector, since it says its colors again where a material
starts; everything else that is Glass still fails in it, and Standard may not even name it.

Standard-only fixtures must contain zero Glass engine modules. Glass fixtures also verify that the entry excludes
the engine and that the backend and motion remain lazy.

### Rendering performance

Targets that depend on reference-device measurements remain provisional.

| Metric | Target | Method |
|---|---|---|
| Idle work with glass surfaces on screen and no changes | 0 animation frames requested by Abgin per second | Instrumented `requestAnimationFrame` counter in test builds |
| Frame duration during scripted scroll, 6 surfaces, `balanced`, reference device class "mid" | 95th percentile ≤ 16.7 ms | Frame timing from `requestAnimationFrame` deltas plus browser performance traces |
| Same, `ultra`, device class "high" | 95th percentile ≤ 16.7 ms at 60 Hz; no regression at 120 Hz beyond 8.3 ms for 90% of frames | As above |
| Tier downgrade under sustained overload | Within 1 second of sustained misses (two windows of 500 ms, D-84) | Synthetic load test |
| Glass engine start (first glass frame after loader decision) | ≤ 100 ms on device class "mid" | Performance marks |
| Interaction latency added by glass to a button press | No measurable increase in Interaction to Next Paint (INP) over the standard appearance at the 75th percentile | Event Timing API (Newly available since 2025-12 in all core engines) |

Measurement method (D-59): `requestAnimationFrame` percentiles reflect frame scheduling as
well as rendering cost (headless browsers, and displayed Chromium while nothing changes, ran at about 50 to
80 frames per second regardless of load), so every frame-time result is reported together with render CPU
time, GPU time where exposed, and upload time, and thresholds are judged on displayed browsers. The idle
target was met: no glass update in any one-second idle window in any run.

**Benchmarks.** `pnpm run bench` (`tests/bench`, `playwright.bench.config.ts`): one worker, one browser at a time,
never part of the test suites. Scenarios: 1, 8, 16, and 32 surfaces over an image, a canvas, and a video; idle, unrelated DOM
changes, a layout transition, insertions, scrolling, engine motion, presses, refresh, theme changes, and an application that
changes its DOM all the time. Every group runs in a page of its own; a browser that stalls for 60 s is given up and the group
repeated, which the result records. Raw samples are kept per run.

- Pages are cross-origin isolated, and Firefox's timer precision is not reduced, so timers resolve microseconds.
- Two versions are compared in alternating runs, at least five each, on the same machine in the same state
  (`tools/bench-compare.ts`). A difference is reported only when the medians of all runs of one version lie on one side of all
  runs of the other (5 and 5: p = 2 / 252) and the medians differ by more than 5 %. The bootstrap interval is drawn over
  runs, because frames of one run are correlated. Smaller differences are reported as "no difference shown".
- Reported per metric: number of samples, minimum, quartiles, median, 95th percentile, maximum, for both versions.
- Measured: CPU time of passes, renders, uploads, and readbacks (as the calls take it), frame intervals, main-thread time and
  heap (Chromium, through the DevTools protocol), and counters. Not measured: GPU time, energy, physical phones.
- Use displayed reference devices to evaluate device-class targets. Headless runs compare revisions on the same hardware.
- Counts instead of times wherever a guarantee can be expressed as one: `tests/browser/glass-performance.e2e.ts` asserts hit
  tests, buffer copies, uploads, requests, and frames.

Reference device classes:

- **low:** Android phone with an entry-level GPU and 4 GB RAM or less.
- **mid:** recent mid-range phone or a laptop with integrated graphics.
- **high:** recent flagship phone or a desktop with a discrete GPU or Apple silicon.

### GPU lifecycle

- The optical backend owns at most one live WebGL 2 context per document.
- Context loss drops affected surfaces to the CSS material within one frame. The backend can attempt one restore.
- The controller stops rendering when demand ends. The loader releases the idle engine after the grace period.
- Appearance-switching tests track engine imports, contexts, layers, listeners, observers, and idle frame requests.
  Rapid switching must leave no active resources without demand (D-60).
- Source lifecycle tests cover image, video, and canvas replacement, source removal, unavailable backends, and invalidation
  during engine start. A surface with an unavailable or removed source must immediately show CSS material (D-63).

### Memory leaks

- 1,000 mount and unmount cycles of each behavior and of glass surfaces leave no growth in retained
  listeners, observers, or GPU objects (internal counters), and no retained detached DOM nodes in a
  Chromium heap snapshot taken through the DevTools protocol.
- The lifecycle scenarios in
  [BUILD_AND_DISTRIBUTION.md](BUILD_AND_DISTRIBUTION.md#8-glass-loading-and-lifecycle) (insertion, removal,
  replacement, DOM morphing, attribute churn, preference changes, framework unmounts, `stop()`) end with
  exactly one observer set per document while running and zero after `stop()`.

### Reduced motion

- With reduced motion, no springs, elastic deformation, parallax, or animated blur; transitions become
  opacity changes or instant. Method: Playwright with `reducedMotion: "reduce"`, asserting computed
  transition and animation properties, plus engine state.

### Reduced transparency

- With `data-transparency="reduced"` (all browsers) and `prefers-reduced-transparency` (Chromium), every
  material is opaque and backdrop filters are removed. Method: computed-style assertions and
  screenshots.
- With `prefers-contrast: more` and with `forced-colors: active`: assertions per
  [RENDERING_STRATEGY.md](RENDERING_STRATEGY.md#11-fallback-behavior).

### Security

| Requirement | Method |
|---|---|
| Works under a strict Content Security Policy without `unsafe-inline` or `unsafe-eval` | Fixture page served with a strict CSP; tests assert no violation reports |
| Compatible with Trusted Types enforcement | Fixture with `require-trusted-types-for 'script'` |
| No network requests other than its own modules | Playwright request interception |
| Cross-origin backdrops never read | Test with a non-CORS cross-origin image: no exception, classified as unknown content |
| Dependencies audited | Audit dependencies in CI, commit the lockfile, and explain each dependency addition in review |
| Releases published with provenance | npm trusted publishing from CI |

### Component API stability

- The public API surface is defined in
  [COMPONENT_STANDARD.md](COMPONENT_STANDARD.md#12-public-api-surface).
- A generated inventory (classes, attributes, custom properties, exports) is committed; CI shows its diff,
  and any removal or rename needs a changeset marked as breaking and a deprecation path.
- `pnpm run check:api` compares the build with the [public API inventory](../public-api.json). The inventory tracks
  names and export targets. Declaration compatibility and behavior have separate checks. Review inventory updates along
  with the changelog and migration notes.

## 3. Quality gates

These gates summarize the evidence required for architecture, rendering, components, and public release.
Phase acceptance records the outcome of independent implementation review. G5 governs publication.

| Gate | Purpose |
|---|---|
| G1 Architecture approval | Consistent specifications and maintainable package boundaries |
| G2 Rendering feasibility approval | Rendering and fallback choices backed by experiments |
| G3 Motion and rendering-performance approval | Motion, lifecycle, idle work, and reference-device performance |
| G4 Component and developer-experience approval | Component behavior, packages, examples, and documentation |
| G5 Production release approval | Complete evidence and approval for public release |

### G1 Architecture approval

The specifications cross-reference each other and define configuration, dependencies, and testable constraints.

### G2 Rendering feasibility approval

Review the evidence for each candidate rendering path and its fallback. Document inconclusive results and
select the supported paths in the [rendering strategy](RENDERING_STRATEGY.md).

### G3 Motion and rendering-performance approval

Verify spring behavior, reduced motion, lifecycle, no idle work, and visual geometry transitions. Record
device-class traces for release performance targets. Materialize transitions remain deferred (D-79).

### G4 Component and developer-experience approval

Check accessibility, direction, visual behavior, keyboard and touch operation, and bundle budgets.
Document each public API and build and smoke-test the example projects against packed packages.

### G5 Production release approval

- Every release requirement in section 2 is passed, or a documented exception is approved.
- Real-device and real-Safari test results attached.
- Security checks pass; dependency audit clean or exceptions documented.
- Licensing, naming, and trademark review complete ([DECISIONS.md](../DECISIONS.md)).
- See the [release-readiness summary](../RELEASE_READINESS.md) for current G5 status and open verification.

## 4. Test layers

| Layer | Scope | Tool |
|---|---|---|
| Unit | Pure functions: configuration resolution, spring solver, SDF math, token generation | Vitest (Node) |
| Behavior | One component behavior in a real browser engine | Playwright Test |
| Integration | Several packages together on fixture pages | Playwright Test |
| Visual | Screenshots across the matrix | Playwright Test |
| Accessibility | Automated rule checks | axe-core via Playwright |
| Performance | Frame timing, idle counters, startup | Playwright with tracing; manual device runs |
| Size | Fixture builds | Repository size script |
| Manual | Screen readers, physical devices, Safari | Accessibility checklist and reference-device procedure |

## References

- [Q1] W3C, Web Content Accessibility Guidelines (WCAG) 2.2. https://www.w3.org/TR/WCAG22/
- [Q2] W3C WAI, ARIA Authoring Practices Guide. https://www.w3.org/WAI/ARIA/apg/
- axe-core. https://github.com/dequelabs/axe-core
- W3C, Event Timing API (interaction latency). https://www.w3.org/TR/event-timing/
