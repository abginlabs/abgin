# Abgin Roadmap

The implementation and independent technical review through Phase 13 are complete, including the optical
Squircle test-reference correction. The first public release still requires G5 approval and separate
maintainer authorization. See the [release-readiness summary](RELEASE_READINESS.md).

## Status

| Phase | Title | Status |
|---|---|---|
| B00 | Bootstrap: project setup | Accepted |
| 00 | Design Reference and Architecture Specification | Accepted |
| 01 | Feasibility and Prototype Validation | Accepted |
| 02 | Core Architecture | Accepted |
| 03 | Scene and Backdrop Engine | Accepted |
| 04 | Optical Rendering Engine | Accepted |
| 05 | Material and Adaptivity | Accepted |
| 06 | Geometry and Morphing | Accepted |
| 07 | Liquid Motion Engine | Accepted |
| 08 | Accessibility and Responsive Behavior | Accepted |
| 09 | Performance and Modular Loading | Accepted |
| 10 | Core UI Components | Accepted |
| 11 | Navigation and Overlay Components | Accepted |
| 12 | Framework Integration and Distribution | Accepted |
| 13 | Quality Assurance and Release Readiness | Accepted |
| 14 | Official Website, Documentation Portal, Playground, and Donations | Not started |
| 15 | Design Languages | Accepted |
| 16 | Grouping and Emphasis | In progress |

<a id="agreed-and-unvalidated"></a>

## Design commitments and open verification

The [project brief](PROJECT_BRIEF.md) sets the public design commitments. The
[decision log](DECISIONS.md) preserves the reasons for architectural and implementation choices.
The outstanding checks for genuine Safari, assistive technology, hosted CI, npm ownership,
and release authorization are tracked in the [release-readiness summary](RELEASE_READINESS.md).

## Phases

### 00 Design Reference and Architecture Specification

Established the package boundaries, configuration dimensions, class vocabulary, browser support policy,
and quality requirements. See the [architecture](spec/ARCHITECTURE.md) and [component standard](spec/COMPONENT_STANDARD.md).

### 01 Feasibility and Prototype Validation

Tested candidate rendering and fallback paths. The results explain why the engine uses declared backdrops
and keeps CSS material available. See the [rendering strategy](spec/RENDERING_STRATEGY.md).

### 02 Core Architecture

Built the workspace, configuration, design tokens, theming, logical CSS, shared lifecycle services, and
modular package entry points.

### 03 Scene and Backdrop Engine

Implemented surface registration, source acquisition and invalidation, visibility tracking, and cleanup on
source removal or media replacement.

### 04 Optical Rendering Engine

Added the lazily loaded WebGL 2 backend for eligible declared sources and kept CSS material as the fallback.

### 05 Material and Adaptivity

Added material presets, backdrop-dependent adjustments for optical surfaces, and legibility safeguards.

### 06 Geometry and Morphing

Added surface shapes, morphing, and group merging over eligible shared sources.

### 07 Liquid Motion Engine

Added spring-driven interactions, motion tokens, retargeting, and respect for reduced motion.

### 08 Accessibility and Responsive Behavior

Added shared keyboard, focus, preference, and responsive behavior. See the
[accessibility specification](spec/ACCESSIBILITY.md).

### 09 Performance and Modular Loading

Added class discovery, lazy motion, adaptive quality, and enforced bundle budgets. See
[build and distribution](spec/BUILD_AND_DISTRIBUTION.md).

### 10 Core UI Components

Implemented the base controls, data display, feedback, and layout components described in the
[component catalog](spec/COMPONENT_STANDARD.md#13-release-catalog).

### 11 Navigation and Overlay Components

Added navigation, overlays, toasts, and their optional focus, positioning, and dismissal behavior.

### 12 Framework Integration and Distribution

Added standalone distribution, the Tailwind CSS plugin, and runnable examples verified against packed packages.
See the [examples](../examples/README.md).

### 13 Quality Assurance and Release Readiness

Reviewed the first release candidate, including automated verification and the Squircle test-reference correction.
The [release-readiness summary](RELEASE_READINESS.md) records the outstanding G5 evidence and decisions.

### 14 Official Website, Documentation Portal, Playground, and Donations

The planned public site includes a component gallery, live playground, documentation, changelog, and contribution
and sponsorship information. It remains a separate future project after Phase 13.

### 15 Design Languages

Makes the design language a setting: one attribute, `data-design`, over a shared surface contract, with Standard and
Glass as the first two packs ([D-113](DECISIONS.md)). Each step is checked before the next one starts.

1. Record the decision and the target architecture ([section 11](spec/ARCHITECTURE.md#11-design-languages)).
2. Rename `data-appearance` to `data-design` everywhere, and turn the Glass light angle into the page's one light,
   `--ab-light-angle`. Gate: every test passes in four browsers.
3. Add the surface slots with today's values and move the components onto them, with the focus halo in front of a
   component's own shadow. The slots arrive together with the components that read them, so no token ships unused:
   `backdrop` comes with step 4, `sheen` and `depth` with the first pack that sets them, and the recessed surfaces
   (wells) wait for step 5. Gate: no screenshot differs in four browsers, Standard grows by 150 bytes (Brotli) at
   most, and the accessibility tests pass.
4. Rebuild Glass as the first pack, with patches only where a component really differs. Gate: Glass screenshots are
   unchanged, Glass lite stays at or under 3.1 KB, and the engine tests pass.
5. Open the switch: pack manifests, `languages` in `selectCss()`, size fixtures and a conformance test for packs.
   A Legible test pack and a rough Clay and Neumorphism, thrown away afterwards, must pass with no component file
   changed. (Done. They needed one contract change first: a `well` role for surfaces pressed into the page. Glass now
   steps aside inside any other pack, and shadow slots no longer end with a comma.)
6. Add the `data-shape` and `data-density` dials. Gate: dial tests in both languages, and budgets hold. (Done:
   `tests/browser/dials.e2e.ts`. Standard grows by 114 bytes for them; the budgets of the smallest fixtures were
   raised to match.)
7. Build `apps/showcase` with the Standard and Glass pages. Gate: no package fixture holds showcase code. (Done:
   `pnpm run showcase`. The size check also fails if a package lists it as a dependency.)
8. Write the guides: design languages, and how to write a pack. (Done: [DESIGN_LANGUAGES.md](DESIGN_LANGUAGES.md) and
   [PACKS.md](PACKS.md). Following the pack guide with a see-through pack showed that the conformance test refused
   the reduced transparency rules the guide asks for; it accepts them now, and Frosty joins Legible as a test pack.)
9. Ship four styles that redraw the components, in a package of their own, `@abgin/styles`, as a preview:
   Neumorphism, Clay, Jelly and Skeuo, each with a motion profile and an optional engine for the moving light. Gate:
   the styles conformance test in four browsers, a Standard region inside a style that looks and moves as Standard,
   the Tailwind plugin and the class prefix drawing the same as the CSS, and the size budgets. (Done in 0.3.0:
   [STYLES.md](STYLES.md).)

### 16 Grouping and Emphasis

Makes every component and starter say clearly what belongs together and what matters first, in every style
([D-114](DECISIONS.md)). There were no users yet, so names and looks could change without keeping the old ones. The
maintainer looked at each step on a check page (`gestalt.html` in the playground) before the next one started.

1. A page that shows the grouping cues side by side, in every style, light and dark. (Done.)
2. Five named gaps in place of numbers, and spacing tuned until groups stand apart. (Done.)
3. One look for each job: chosen, on and off, danger, read-only, disabled. (Done.)
4. A surface ladder, one look for each kind of line, and text on one edge. (Done.)
5. Text on the page itself readable over a picture in Glass, one main action for each area, and motion for groups. (Done.)
6. The starters and examples on the named gaps, and the guide [How Abgin groups things](GROUPING.md). (Done.)
7. The styles of `@abgin/styles` out of preview, and a style to pick in the create command. (Done: every starter opens in
   every style, on a phone and on a desktop, with each piece of text measured against what is behind it.)
8. A lint rule against distances without a name, tests for the space around groups, for lines with one job and for one
   main action, and a last run of everything in four browsers. (Done.)

## Phase gate

Completed implementation work is reviewed against a recorded baseline and a complete change set.
See the [contribution guide](../CONTRIBUTING.md) for development and review expectations. The
[quality gates](spec/QUALITY_STRATEGY.md#3-quality-gates) govern validation, including the separate G5
publication decision.
