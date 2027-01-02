# Decisions

This log explains why Abgin's architecture and public contracts took their current shape. Decision IDs stay
stable because the specifications, source comments, and tests cite them. Historical headings retain the
status used when the decision was recorded. Later entries show where evidence refined an earlier choice.

- Package boundaries, declarative configuration, and CSS inheritance are covered in D-11 to D-17.
  See the [architecture](spec/ARCHITECTURE.md) and [component standard](spec/COMPONENT_STANDARD.md).
- Backdrop classification, event-driven WebGL 2 rendering, and its fallback decisions are covered in
  D-63 to D-87. See the [rendering strategy](spec/RENDERING_STRATEGY.md).
- The component registry, browser behavior, and distribution decisions are covered in D-88 to D-104.
  See [build and distribution](spec/BUILD_AND_DISTRIBUTION.md) and the [public API inventory](public-api.json).

Phases 00–13 and the focused Squircle correction have passed independent review. The separate G5
publication gate remains blocked. See the [release-readiness summary](RELEASE_READINESS.md).

## Agreed requirements

| Id | Decision | Source |
|---|---|---|
| D-01 | Standard is a complete appearance. Glass is optional | [Project brief](PROJECT_BRIEF.md) |
| D-02 | Both appearances use the same markup and classes | [Component standard](spec/COMPONENT_STANDARD.md) |
| D-03 | Appearance, theme, direction, and quality are independent | [Design tokens](spec/DESIGN_TOKENS.md#dimensions) |
| D-04 | The rendering engine is independent of the component library | [Architecture](spec/ARCHITECTURE.md#5-prohibited-dependencies) |
| D-05 | Rendering is on demand, with CSS available throughout | [Rendering strategy](spec/RENDERING_STRATEGY.md) |
| D-06 | RTL and LTR use logical properties | [Accessibility](spec/ACCESSIBILITY.md#5-direction) |
| D-07 | Accessibility is a release requirement | [Quality strategy](spec/QUALITY_STRATEGY.md#accessibility) |
| D-08 | Public project material uses professional English | [Contribution guide](../CONTRIBUTING.md) |
| D-09 | The monorepo contains independently distributable packages | [Architecture](spec/ARCHITECTURE.md#3-packages) |
| D-10 | Implementation work is reviewed against a recorded baseline | [Roadmap](ROADMAP.md#phase-gate) |

## Architecture (Phase 00)

### D-11 Package set and boundaries (Proposed)

- **Decision:** `@abgin/core`, `@abgin/css`, `@abgin/ui`, `@abgin/glass`, `@abgin/tailwind`, and the
  distribution package `abgin`. Logical modules (tokens, geometry, motion, renderer adapters) are entry
  points or internal modules, not packages. See [ARCHITECTURE.md](spec/ARCHITECTURE.md#3-packages).
- **Alternatives:** one package per concept (tokens, themes, motion, geometry, each backend); a single
  package with subpath exports.
- **Trade-offs:** fewer packages mean less release overhead but coarser versioning; the chosen split
  follows real consumer boundaries (no-JS CSS users, standard-only JS users, glass users, Tailwind users).
- **Consequences:** `ui` and `glass` cannot share code except through `core`.

### D-12 The DOM is the configuration source of truth (Proposed)

- **Decision:** configuration lives in attributes (`data-appearance`, `data-theme`, `data-quality`,
  `data-material`, `data-transparency`, `data-motion`, `dir`); JavaScript reads and writes attributes and
  keeps no hidden state.
- **Alternatives:** a JavaScript configuration object; CSS classes on the root.
- **Trade-offs:** attributes are visible to server templates and survive DOM patching; reading them costs a
  DOM query, which is cached per element where needed.
- **Consequences:** Blade, Livewire, Django, and client frameworks configure Abgin the same way.

### D-13 Appearance and theme switch through inherited custom properties (Proposed)

- **Decision:** attributes set token values; components read tokens; no selector depends on ancestor
  attribute chains. See [DESIGN_TOKENS.md](spec/DESIGN_TOKENS.md#css-custom-property-strategy).
- **Alternatives:** descendant selectors such as `[data-appearance="glass"] .btn`; container style queries.
- **Trade-offs:** structural differences between appearances must be expressible through token values;
  descendant selectors would break nested overrides; style queries became Newly available only in
  2026-05.
- **Consequences:** nested overrides work at any depth with flat specificity.

### D-14 Cascade layers (Proposed)

- **Decision:** all CSS in `abgin.reset`, `abgin.tokens`, `abgin.base`, `abgin.components`,
  `abgin.appearance`, `abgin.utilities`.
- **Alternatives:** unlayered CSS with low specificity.
- **Trade-offs:** layers are Widely available; unlayered application CSS always wins, which is the intent.
- **Consequences:** the Tailwind plugin maps these layers into Tailwind's cascade (D-101).

### D-15 Class grammar and vocabularies (Proposed)

- **Decision:** `<component>`, `<component>-<modifier>`, `<component>-<part>`; shared color, size, variant,
  and shape vocabularies; states through native attributes and ARIA, without state classes. See
  [COMPONENT_STANDARD.md](spec/COMPONENT_STANDARD.md#2-class-grammar).
- **Alternatives:** BEM (`btn--primary`); state classes (`is-active`, `btn-disabled`).
- **Trade-offs:** the daisyUI-like grammar is short and familiar; part and modifier names share a pattern,
  so reserved words must never be reused as part names.
- **Consequences:** styling a disabled button requires a real `disabled` or `aria-disabled` attribute,
  which also makes it accessible.

### D-16 Optional prefix scope (Proposed)

- **Decision:** a configured prefix applies to classes and configuration attributes; custom properties
  always use `--ab-`; the CSS exposes the prefix as `--ab-prefix` so JavaScript detects it.
- **Alternatives:** prefix classes only; prefix custom properties too.
- **Trade-offs:** prefixing attributes avoids clashes with other libraries that use `data-theme`; a fixed
  custom-property namespace keeps theming documentation independent of the prefix.

### D-17 Surface roles and the surface manifest (Proposed)

- **Decision:** component metadata defines surface roles (`bar`, `control`, `overlay`, `container`).
  The build generates `@abgin/css/surfaces.json` as the contract with the Glass engine.
  Custom elements use `data-surface` (D-88).
- **Alternatives:** the engine imports component knowledge; authors mark every glass element by hand.
- **Trade-offs:** data instead of code keeps the dependency rule intact; the manifest must be regenerated
  with component CSS (tested).
- **Consequences:** in the glass appearance, bars, overlays, and controls receive glass and containers do
  not by default; a surface placed on a glass surface draws no material of its own (no glass on glass);
  authors choose where glass appears by scoping `data-appearance`.

### D-18 Quality tiers (Proposed, to validate in E7 and E9)

- **Decision:** `lite` (CSS only), `balanced`, `ultra`, and `auto` (default), as specified in
  [RENDERING_STRATEGY.md](spec/RENDERING_STRATEGY.md#5-quality-tiers).
- **Alternatives:** a continuous quality number; a single tier with automatic effects.
- **Trade-offs:** named tiers are testable and documentable. Automatic downgrades use measured runtime cost (D-84).

### D-19 Backdrop classes and where refraction is attempted (Proposed, to validate in E1 to E3)

- **Decision:** classify backdrops as unknown content (B0), declared sources (B1), or uniform backgrounds
  (B2). Eligible B1 surfaces can use WebGL 2. B0 and B2 use CSS.
- **Alternatives:** DOM rasterization of the page; screen capture.
- **Trade-offs:** page rasterization and capture add incomplete rendering, permission prompts, or origin restrictions.
  SVG displacement and HTML-in-Canvas remain feasibility experiments.

### D-20 One engine and one GPU context per document (Proposed; E6 evidence in D-51)

- **Decision:** one controller and at most one optical context per document. The current backend uses WebGL 2.
- **Alternatives:** a context per surface; a context per glass group.
- **Trade-offs:** per-surface contexts hit implementation limits and cannot share resources; the shared
  topology must still solve stacking with top-layer elements (E6).

### D-21 Event-driven rendering (Proposed; E4 evidence in D-54)

- **Decision:** request frames only for dirty or moving surfaces. If a surface and source cannot stay aligned
  during compositor scrolling, use CSS (D-54).

### D-22 Token source format (Proposed, to validate in Phase 02)

- **Decision:** tokens in Design Tokens Community Group format (2025.10) JSON, compiled by an in-repository
  script.
- **Alternatives:** tokens authored directly in CSS; an established token build tool.
- **Trade-offs:** JSON generates CSS and token inventories from one source and supplies data to the Tailwind
  build. The workspace owns the token conversion.

### D-23 Color model (Proposed)

- **Decision:** OKLCH source colors, sRGB gamut by default, `color-mix()` for derived states, WCAG 2.2
  contrast checked at build time on sRGB values.
- **Alternatives:** sRGB hex; HSL.
- **Trade-offs:** OKLCH gives perceptually even scales; it is Widely available since 2025-11, and Lightning
  CSS can generate fallbacks if targets require them.

### D-24 Browser support policy (Proposed, to validate in E5)

- **Decision:** standard appearance targets `baseline widely available on <release date> with downstream`;
  newer features only as progressive enhancement; glass tiers are capability-detected; real Safari and
  real devices are part of release testing. See
  [RENDERING_STRATEGY.md](spec/RENDERING_STRATEGY.md#12-browser-support-policy).
- **Alternatives:** fixed minimum versions; "last two versions" only.
- **Trade-offs:** a Baseline date is reproducible and tool-supported; it moves with the release date.

### D-25 ESM-only, unbundled package output (Proposed)

- **Decision:** the modular packages emit ESM and expose individual behavior entries. The browser-ready
  standalone distribution is bundled separately.
- **Alternatives:** dual ESM and CommonJS; bundled package output.
- **Trade-offs:** CommonJS consumers on old Node versions are not served; tree shaking is maximal.

### D-26 Responsive variants (Proposed, to validate in Phase 12)

- **Decision:** Tailwind variants apply to registered component classes. Standalone CSS uses CSS queries and
  component layouts for responsive behavior.
- **Trade-offs:** generating all responsive variants in standalone CSS would multiply its size.
- **Implementation:** see the Tailwind plugin and D-101.

### D-27 Page-level preference attributes (Proposed, to validate in E10)

- **Decision:** `data-transparency="reduced"` and `data-motion="reduced"` can reduce, never increase,
  transparency and motion.
- **Reason:** browsers vary in their support for reduced transparency. Applications can expose an explicit
  control through the attribute.

### D-28 Light direction is physical (Proposed)

- **Decision:** the virtual light direction is not mirrored in RTL.
- **Reason:** lighting is a property of the environment, not of reading direction; geometry is computed
  from layout boxes, so RTL needs no special rendering.

### D-29 Standard-appearance motion without JavaScript (Proposed)

- **Decision:** spring presets are compiled into CSS `linear()` easing; the glass engine uses the same
  parameters in its solver.
- **Alternatives:** a JavaScript animation runtime in `@abgin/ui`.

## Phase 00 review fix R01

### D-45 Theme resolution contract (Proposed, to validate in E11)

- **Decision:** `auto` appears in the light block and in the dark media block, so it follows the system at
  every nesting level; every theme block declares the complete token set; tokens derived from several
  dimensions are redeclared on `:root, [data-theme], [data-appearance], [data-material],
  [data-transparency]`. See [DESIGN_TOKENS.md](spec/DESIGN_TOKENS.md#theme-resolution).
- **Evidence:** the Phase 00 pattern failed 7 of 64 combinations with a light system preference (for
  example `auto` inside `dark`); the corrected pattern passed 128 of 128 in Chromium 156, with and without a
  prefix. Declaring derived tokens only at the appearance boundary failed 3 of 4 nested scenarios.
- **Alternatives:** `light-dark()` (Widely available only since 2026-11-13, and it does not remove the
  derived-token rule); resolving themes in JavaScript (rejected: must work without JavaScript).

### D-46 Glass loader and engine lifecycle (Proposed)

- **Decision:** one observer set per document with a loader-to-engine handover; incremental discovery of
  inserted subtrees; one batched pass per frame; connectivity checks instead of subtree walks on removal; a
  grace period before releasing resources; idempotent start; `stop()` for full disposal; shadow roots by
  explicit `observe()`. See [BUILD_AND_DISTRIBUTION.md](spec/BUILD_AND_DISTRIBUTION.md#8-glass-loading-and-lifecycle).
- **Alternatives:** periodic or per-mutation document rescans (cost grows with document size);
  per-component observers (many observers); framework-specific hooks in the core (breaks framework
  independence).

### D-47 Material presets through `data-material` (Proposed)

- **Decision:** presets `regular` (default), `clear`, and `frosted`, plus custom names defined in CSS; the
  attribute inherits like the other configuration attributes; the standard appearance ignores it;
  accessibility preferences override every preset. See
  [DESIGN_TOKENS.md](spec/DESIGN_TOKENS.md#material-presets).
- **Alternatives:** class modifiers (appearance-specific classes are not allowed); a value of `data-surface`
  (roles and materials are independent); `data-glass` (other configuration attributes name the concept,
  not the appearance); a `prominent` preset (duplicates the semantic color modifiers).

### D-48 Release catalog (Proposed)

- **Decision:** 31 Required, 15 Optional, and 7 Deferred components across actions, form controls, data
  display, navigation, feedback, overlays, and layout; native HTML first; no component class names that
  Tailwind CSS uses as utilities. See [COMPONENT_STANDARD.md](spec/COMPONENT_STANDARD.md#13-release-catalog).

### D-49 Nested-surface suppression (Proposed; revised by D-55 after E11)

- **Decision (revised in R02):** every appearance boundary passes its appearance to its direct children
  (`--ab-private-parent-glass`); the children of a surface derive the inherited suppression flag from that
  parent value; a `standard` boundary resets the flag; overlays reset it; material properties switch off
  through invalid-at-computed-value-time substitution. See
  [COMPONENT_STANDARD.md](spec/COMPONENT_STANDARD.md#nested-surfaces-no-glass-on-glass). The two
  child-combinator rules on appearance boundaries are private plumbing and do not weaken D-13.
- **Defect fixed in R02:** the R01 rule read the child's own appearance instead of the surface's, so a
  `standard` region below a wrapper inside a glass surface stayed suppressed, and an explicit `glass` region
  inside a standard surface was suppressed.
- **Evidence (Chromium 156, specification block loaded verbatim):** 616 of 616 assertions passed under
  each system color preference (22 scenario variants, with and without a prefix, light and dark themes,
  LTR and RTL); the R01 block failed 152 of the same 616. Of the alternatives tested, resetting the flag at
  both boundary kinds failed 24 assertions (a redundant `glass` boundary inside a glass surface produced
  glass on glass) and resetting only at `standard` boundaries failed 80 (both glass-inside-standard
  cases). Firefox and Safari are not yet tested.
- **Fallbacks:** a non-empty sentinel token instead of the empty value (also 616 of 616 in Chromium 156);
  otherwise suppression is disabled for an engine that deviates (visual degradation only).

### D-50 Engine-owned DOM placement (Proposed; revised by D-51 after E6)

- **Decision:** the engine never inserts elements into framework-managed subtrees; if a per-surface layer is
  unavoidable, it tolerates removal by DOM morphing without re-insertion loops.

## Phase 01 evidence

Feasibility work compared browser paths on Windows desktop and laptop hardware. It also compared Firefox
protocol screenshots with operating-system captures because the former omitted the composited
`backdrop-filter`. Headless runs did not establish reference-device performance (D-59). The original
experiment records are preserved in the archive.

### D-51 Renderer topology: one context, one canvas per surface (Proposed, resolves the E6 question of D-20)

- **Decision:** the single engine context presents into one canvas per surface: one WebGPU device with a
  canvas context per surface, or one WebGL 2 context that renders offscreen and transfers an
  `ImageBitmap` to each surface's canvas. The canvas is the surface's first child, hidden from assistive
  technology.
- **Evidence:** a single viewport canvas stacks incorrectly with top-layer elements in Chrome, Edge, and
  Firefox (a non-top-layer bar covered a modal box's glass at every probe point; per-surface canvases were
  correct). One WebGL context per surface lost 16 of 32 contexts in Chromium. Every shared topology kept
  exactly one context, rendered every surface, requested no frames while idle, and returned the live
  resource count to zero after `stop()`.
- **Trade-offs:** the `ImageBitmap` transfer costs CPU in proportion to surface area (render CPU p95 of
  12 to 21 ms for the six E1 surfaces in Chromium, 14 ms in Firefox); WebGPU presented the same surfaces at
  0.6 to 1.1 ms and kept 144 Hz in the displayed browser. Phase 03 renders only dirty surfaces (the prototype
  redraws all of them on any change).
- **Revises D-50:** a per-surface layer is unavoidable for correct top-layer stacking. It survived a
  framework-style re-render and a keyed reorder of eight surfaces (one re-insertion per removed layer, never
  a duplicate, no loop).

### D-52 B1 refraction backends and the optical model (Proposed, confirms D-19; input to D-38)

- **Decision:** GPU refraction over declared sources uses the optical model of
  [DESIGN_TOKENS.md](spec/DESIGN_TOKENS.md#optical-tokens) as implemented in Phase 01 (rounded-rectangle
  SDF, bevel profile `1 - (1 - t)^2`, Snell refraction), with WebGL 2 as the baseline backend and WebGPU
  preferred where an adapter exists.
- **Evidence:** WebGL 2 and WebGPU output match the CPU reference with a mean absolute error of
  0.06/255 per channel and a maximum displacement error of 0.14 px (thresholds 2/255 and 1 px), in every
  engine where the backend exists.

### D-53 SVG displacement roles (Proposed, input to D-38 and D-24)

- **Decision:** `backdrop-filter: url()` with `feDisplacementMap` is a Chromium-only `balanced`
  enhancement for unknown content (B0); `filter: url()` on a mirrored copy of a declared image is the
  B1 refraction fallback when no GPU backend is usable.
- **Evidence:** screenshot comparison with the CPU reference: Chrome and Edge render both forms within
  3.8/255 at the rim; Firefox 160 parses `backdrop-filter: url()` but composites the undisplaced backdrop
  (operating-system capture of a headed window, where its blur does render), and applies `filter: url()`
  displacement with a larger deviation from the model (7.5/255 at the rim).

### D-54 Scroll synchronization (Proposed, revised in Phase 01 R01; resolves the E4 question of D-21 pending device recordings)

- **Decision (R01):** whether a surface may use GPU refraction is decided from its relationship to the
  declared source when it is attached or re-measured, never from `scroll` events, which arrive after the
  compositor has presented the scrolled frame:
  1. **Surface and source move together** (same scroll container, no relative motion): GPU refraction. The
     per-surface layer moves with the source on the compositor.
  2. **Motion owned by script** (the page moves the source or the surface in an animation-frame callback): GPU
     refraction, rendered in the same callback as the motion.
  3. **Fixed or sticky surface over a source that scrolls with the root scroller:** GPU refraction only with
     the scroll gate, and only in engines where the gate was verified to act in the first scrolled frame
     (Chromium): the CSS material stays below the GPU layer, and a scroll-driven opacity animation shows the
     layer only within 0.5 px of the offset it was rendered for. A scrolled frame therefore shows the CSS
     material, and the layer is re-rendered and shown again after `scrollend`. Elsewhere, the CSS material,
     chosen at attach time. API presence is not enough: Firefox 160.0.1 has `ScrollTimeline` (158.0.1 did not),
     but whether its compositor applies the gate in the first scrolled frame could not be measured.
  4. **Unknown content (B0) and every other case**, including nested scroll containers (the gate is not
     implemented for them; named timelines with `timeline-scope` are untested): the CSS material.

  Support by scene and engine: [RENDERING_STRATEGY.md](spec/RENDERING_STRATEGY.md#14-support-matrix).
- **Original decision (Phase 01):** GPU refraction only where the backdrop does not scroll relative to the
  surface; surfaces over scrolling content use the CSS material; switching to it on scroll start is not
  sufficient on its own. R01 keeps this for engines without scroll-driven animations and adds cases 2 and 3.
- **Evidence:** a CDP screencast of headless Chrome and Edge during wheel input showed the script-rendered
  glass exactly one wheel step behind the compositor-scrolled content in the first frame of every scroll
  step (40 of 40), aligned one frame later. Switching to CSS on `scroll` and back on `scrollend` (s3) did not
  remove that frame: the compositor presents it before any page script runs, and each wheel step finished
  within one frame, so s3 behaved like s1. This is a proxy; display recordings on real devices (60 and
  120 Hz, touch fling) were not made, and placing the GPU layer inside the scroll container (candidate 2) and
  HTML-in-Canvas scenes (candidate 3) were not tested.
- **Evidence (R01, same CDP screencast proxy, 40 wheel steps, Chrome 158 and Edge 157 headless):** GPU frames
  offset from the content: s1 control 40 (one per wheel step, in both browsers), s3 control 40, s4 gate 0 (all
  40 moving frames showed the CSS material and every GPU frame matched the content), s5 surfaces scrolling with
  the source 0 (36 moving frames, all GPU), s6 script-owned motion 0 (40 moving frames, all GPU). A first gate
  built from a constant keyframe pair with `fill: none` was evaluated on the main thread and hid nothing in the
  first scrolled frame; a varying keyframe set (0, 1, 0, stepped) with `fill: both` was applied by the
  compositor in that frame. Hit testing, keyboard focus, `aria-hidden`, and `pointer-events: none` of the
  layers were checked in every strategy.
- **Limitations:** a headless screencast is a proxy; the E4 threshold (display recordings of 20 flings at 60
  and 120 Hz) is still not met, and E4 stays inconclusive. Firefox has no frame-accurate capture here, and
  Safari was not run. In s4 the material visibly switches between CSS (while scrolling) and GPU (at rest);
  whether that is acceptable is a Phase 05 design question. HTML-in-Canvas scenes (candidate 4) remain untested
  because its WebGL upload failed in E2.

### D-55 Nested-surface contract covers every role (Proposed, revises D-49 and D-17)

- **Decision:** the surface-children rule is generated from the surface manifest and covers every bar,
  control, and overlay class and every `data-surface` value except `container`; an explicit `data-surface`
  replaces the class role; only overlays in the top layer start a new glass layer; an overlay outside the
  top layer inside glass uses the opaque material through a space toggle. The block in
  [COMPONENT_STANDARD.md](spec/COMPONENT_STANDARD.md#nested-surfaces-no-glass-on-glass) is the generator's
  output, and a unit test keeps them identical.
- **Evidence:** the R02 block left a glass tooltip's nested control, custom `data-surface` roles, and
  controls with nested surfaces unsuppressed, and drew glass on overlays outside the top layer. The generated
  block passed every computed-value assertion in Chrome, Edge, Firefox, and Chromium 156 under light and dark
  system preferences, with and without a prefix, in both directions.
- **Limitation:** the non-empty sentinel fallback cannot express the opaque overlay fallback (a keyword
  cannot prefix a color); it remains a fallback only for engines that mishandle empty values, and none was
  found.

### D-56 CSS decides eligibility; the engine reads tokens (Proposed, refines D-12 and D-46)

- **Decision:** the engine upgrades a surface only while its CSS material is active (computed
  `backdrop-filter` other than `none`), and reads optics and material values from computed style on
  invalidation. Standard appearance, nested-surface suppression, reduced transparency, forced colors, and
  `data-quality="lite"` therefore keep the engine off without separate logic.
- **Evidence:** lab and E9 to E11 records; the loader page requested no GPU context and fetched no engine
  module for the standard appearance and for `lite`.

### D-57 Fallback chain and failure capture (Proposed, confirms D-18 for E9)

- **Decision:** automatic selection tries WebGL 2 on a hardware renderer, then SVG displacement on a
  mirrored image (B1), then `lite`; software rasterizers are skipped. WebGPU pipelines are created inside a
  validation error scope and checked with `getCompilationInfo()`. Surfaces stay on the CSS material until the
  source has delivered content, and a cross-origin source without CORS approval is reclassified as B0.
- **Evidence:** in Phase 01 an invalid WGSL shader produced a pipeline that rendered nothing without any
  exception until an error scope was added. Context loss (WebGL 2) and device loss (WebGPU) returned every
  surface to the CSS material within one frame without uncaught errors; disabled WebGL, SwiftShader, and a
  null WebGPU adapter all fell back as specified.

### D-58 Material contrast (Proposed, revised in Phase 01 R01; input to D-27 and DESIGN_TOKENS.md)

- **Decision (R01):** labels keep 4.5:1 over glass in every tier by construction, using the backdrop knowledge
  each tier has:
  - **CSS (`lite`, and every surface over unknown content):** the tint alpha is
    `max(preset opacity x role thickness, legibility floor)`. The floor is the lowest alpha at which the
    theme's label colors keep 4.6:1 (4.5:1 plus a rounding margin) over any backdrop. Black and white are the
    worst cases: blur and saturation keep channels within 0 to 1, and the mixed luminance grows with every
    backdrop channel. Prototype values: neutral 0.60 (light) and 0.74 (dark, including the hover tint),
    semantic colors 0.84 and 0.77. They are derived from the theme colors (`tools/material_floor.mjs`) and
    checked by a unit test, as D-23 checks content colors.
  - **GPU tiers over declared sources:** the tint starts at the preset (design) alpha, and each pixel receives
    only the additional tint its measured backdrop requires to reach the target against the label color;
    lighting terms are attenuated first where they alone would break it. Refraction is unchanged, and the
    material stays clearer than `lite` wherever the backdrop allows. This replaces the earlier rule "GPU tiers
    must not produce lower contrast than `lite`".
  - **SVG mirror:** uses the CSS fill (it has no per-pixel floor).
  - **Focus indicator:** ring against halo at least 9:1. A two-tone indicator over an unknown color is weakest
    where the adjacent luminance lies between the tones, where it keeps the square root of the ring-to-halo
    ratio; 9:1 therefore guarantees 3:1. Light theme focus `oklch(40% 0.2 262)` (was 50%): 9.75:1 measured.
  - **Primary color (prototype):** `oklch(48% 0.19 262)` light (was 52%) and `oklch(72% 0.16 262)` dark (was
    68%). The semantic floors fall to 0.84 and 0.77 (from 0.91 and 0.82), and the standard appearance gains
    margin (6.5:1 and 7.5:1 against the content color).
- **Original proposal (Phase 01):** control opacity at least 0.8, a glass `btn-primary` tint above 75%, and GPU
  tiers no lower than `lite`. Superseded by the floors above, which guarantee the target for any backdrop
  rather than for the four test backdrops.
- **Evidence:** label pixels measured from screenshots with the text hidden (Chrome, Edge, Firefox via OS
  capture). At opacity 0.55, neutral labels fell to 3.0:1 over a bright photograph in the dark theme and
  3.1:1 over high-contrast stripes; at 0.8 they passed everywhere. `btn-primary` fell to 3.4:1 over light
  article text. The prototype GPU material (mipmap blur, weaker than the CSS blur) fell to 1.0 to 1.2:1 over
  stripes and photographs. The changed values themselves are not yet re-measured in `balanced`.
- **Defect found in R01:** the measured GPU failures (1.0 to 1.2:1) were mainly an engine defect, not the
  material values. The engine read the material after toggling its render marker, which started the 120 ms
  `background-color` transition, and `getComputedStyle` returned the transition's start value, tint alpha 0.
  Every GPU surface was drawn without tint after the first style invalidation (D-61).
- **Evidence (R01):** rendered pixels of 32 configurations per browser (four backdrops, light and dark, `lite`
  and WebGL 2 `balanced`, a focused neutral and a focused primary button), label glyphs hidden with the label
  color kept; a configuration is valid only if the intended renderer painted all 12 surfaces with reduced
  transparency off. Chrome 158 and Edge 157 headless: 0 of 513,920 label samples below 4.5:1, minimum 4.56:1
  (GPU) and 4.67:1 (`lite`); focus indicator minimum 3.19:1. Firefox 158.0.1 (operating-system capture): 0 of
  539,616 below 4.5:1, minimum 4.56:1; focus not measured (no document focus). Before (Phase 01, Chrome):
  83,920 of 256,960 samples below 4.5:1, minimum 1.00:1, focus 2.72:1.
- **Not covered:** the `clear` and `frosted` presets (the floor ignores `dim`, which helps light labels and
  hurts dark ones), hover and pressed states (included in the floor calculation, not measured), large text,
  other semantic colors, video and canvas backdrops, increased contrast, and Safari. `DESIGN_TOKENS.md` now
  specifies the floor tokens; their final values are set with the Phase 02 token build.

### D-59 Measurement method for frame thresholds (Proposed, refines QUALITY_STRATEGY.md; R01 addition)

- **Decision:** frame-time thresholds are evaluated on displayed (non-headless) browsers on the reference
  devices; headless runs report render CPU time, GPU time, and upload time alongside frame percentiles.
- **Evidence:** headless Chrome, Edge, and Firefox produced irregular `requestAnimationFrame` cadence (p95
  about 20 ms) even for the standard appearance with no glass, and the displayed Chromium 156 showed the same
  cadence when no glass updated but full 144 Hz while a canvas changed every frame. Frame percentiles therefore
  reflect frame scheduling as much as rendering cost. WebGPU timestamp queries are quantized in Chromium and
  were not usable below about 0.1 ms. Firefox remote-protocol screenshots omit `backdrop-filter`; glass in
  Firefox is verified with operating-system captures.
- **R01 addition:** test runs pin `prefers-reduced-transparency` in Chromium, which follows the Windows
  "Transparency effects" setting. With that setting off (as during R01), every glass surface is correctly
  opaque, and a glass measurement would silently measure the fallback. Rendered-pixel records also store what
  was on screen (engine-rendered surfaces, CSS material active, preference state) and are invalid otherwise. New
  records carry `round: "phase-01-r01"` or an `r01` tag; historical records are not edited, and
  `results/summary.json` lists both rounds and a current view.

### D-60 Loader-managed engine lifecycle (Proposed, Phase 01 R01; confirms D-46 in the prototype)

- **Decision:** a small loader (`experiments/shared/glass-loader.js`, the prototype of `@abgin/glass/loader`)
  owns the engine. It evaluates the load conditions of
  [BUILD_AND_DISTRIBUTION.md](spec/BUILD_AND_DISTRIBUTION.md#82-load-conditions) per surface, imports the engine
  on the first need, creates one engine and one renderer per activation, and attaches only eligible surfaces.
  On standard (or `lite`, reduced transparency, or a CSS-only backend) it detaches every surface at once and
  stops the engine after the grace period, reusing it if glass returns within the period. Transitions are
  serialized. GPU capabilities are detected when a backend is first used, never at page load.
- **Evidence:** the earlier lab imported the engine and probed WebGL 2 and WebGPU at load, and kept a started
  engine after both columns switched to standard. With the loader, `e09/lifecycle.html` drives the lab through
  its own controls and asserts every transition: Chrome 158 and Edge 157 31 of 31, Firefox 160.0.1 29 of 29
  (the WebGPU scenario not run: no adapter; Firefox 158.0.1 passed the same checks before it updated). Initial standard: no GPU context or adapter request, no engine module fetched, no animation
  frames requested while idle. Each glass activation: one WebGL 2 context and six layers for six eligible
  surfaces. Back to standard: zero live resources and layers, listeners and observers at the standard
  baseline, markup byte-identical to the initial markup. Twenty awaited and ten rapid toggles: no
  accumulation, at most one context alive. The test found two engine defects, fixed in R01: the WebGPU device's
  error listener was never removed, and the inline `position` and `isolation` set on surfaces stayed after
  release.
- **Limitation:** downloaded modules stay in the browser's module cache; they are not unloaded, only unused.
- **R02:** the loader also decides from the backdrop source (D-63).

### D-63 Declared-source ownership and B0/B1 transitions (Proposed, Phase 01 R02; refines D-60 and D-19)

- **Decision:** the engine owns exactly one declared source at a time. `setSource(element | null)` first
  releases the previous source: its video-frame callback is cancelled, it is no longer observed, the
  renderer's texture is cleared (WebGL 2: a 1 x 1 placeholder; WebGPU: the texture is destroyed), and every layer
  drawn from it is removed, so surfaces show the CSS material until the next source has delivered pixels.
  Elements that are not `<img>`, `<video>`, or `<canvas>` clear the source. A source removed from the document
  is released when the engine's document observer reports the removal, and again checked before each frame.
  The loader starts or keeps an engine only while the selected backend can draw the current source: WebGL 2,
  WebGPU, and `auto` need a declared source; the SVG mirror needs an image; the SVG backdrop filter works over
  unknown content (B0) and needs none. It re-reads the source after every asynchronous step (module import,
  engine start). When nothing is renderable, the source is cleared at once and the engine is stopped after the
  grace period, keeping the surfaces registered meanwhile. A backend that failed to start is not retried until
  the backend is changed. After a context or device loss the engine shows the CSS material; it is released, and
  the next renderable change starts a new engine.
- **Defects corrected:** switching the lab from an image, video, or canvas to the article (B0) left the engine
  drawing the removed element from its texture on every surface, because the loader set the source only when
  one existed. Starting in glass over the article with WebGL 2 selected created a WebGL 2 context although
  nothing could be drawn.
- **Evidence:** `e09/source-lifecycle.html`, 53 of 53 assertions in Chrome 158, Edge 157, and Firefox 160.0.1
  (15 scenarios, stale layers sampled every frame: 0); 11 mock-based unit tests of the loader; the R01
  lifecycle test unchanged (31, 31, 29 of 29).
- **Limitations:** stale layers are sampled once per animation frame of the test page. The prototype lab
  declares its source explicitly; automatic discovery of `data-backdrop-source` (BUILD_AND_DISTRIBUTION.md section
  8.3) is a Phase 03 task. A retry after a context loss is not rate-limited.

### D-61 Transition-safe engine reads (Proposed, Phase 01 R01; refines D-56)

- **Decision:** the engine reads material values that CSS may transition only with transitions suspended on
  the element (`transition-duration` and `transition-delay` set to `0s` for the read and the restore), and
  reads the design fill from a registered custom property (`--ab-private-glass-fill`, syntax `<color>`) that is
  not transitioned. The engine discards the mutation records of its own attribute and style writes after each
  pass, so its writes never invalidate the next frame.
- **Evidence:** the E10 defect in D-58. With the fix, the engine read alpha 0.749 instead of 0 for a glass
  `btn-primary` after a style change (Chrome 158).

### D-62 Acceptance requirements carried into later phases (Proposed, Phase 01 R01)

The following Phase 01 results stand; R01 does not resolve them. They become acceptance requirements of the
named phases, in addition to [ROADMAP.md](ROADMAP.md):

| Risk (evidence) | Phase | Requirement |
|---|---|---|
| E3 dropped frames over 1080p60 and 2160p30 video in Chrome (+2.0 to +5.8 points); per-frame mipmap generation and texture copies | 03 | Source updates without a full mipmap regeneration per frame (for example `importExternalTexture` in WebGPU, or a separable blur instead of mipmaps); dropped frames at most 1 point above the no-glass baseline on displayed browsers |
| WebGL 2 per-surface `ImageBitmap` transfer: render CPU p95 of 12 to 21 ms for six surfaces (E1, E6, E7) | 03 | Dirty-surface rendering, with scene updates proportional to the changed surfaces; render CPU time per changed surface reported for every topology |
| Renderer changes (blur method, source handling, the per-pixel legibility floor) | 04 | E1 correctness repeated in every backend: mean error at most 2/255 and displacement error at most 1 px against the CPU reference; render modes 1 and 2 unaffected by material changes |
| Material contrast (D-58) | 05 | The E10 rendered-pixel method over the E10 backdrops plus video and canvas sources, every preset (`regular`, `clear`, `frosted`), hover, pressed, and focused states, increased contrast, both themes, and every backend: 0 label samples below 4.5:1 and focus indicators at least 3:1 |
| E7 frame-time drift of 15.6% over 10 minutes (limit 10%), Chrome headless | 09 | Drift measured on displayed browsers, with render CPU time per minute |
| No "mid" or "low" device measured; every device-class threshold inconclusive (E1, E2, E3, E6, E7, E8) | 09 | Adaptive quality and resource budgets validated on real low- and mid-range devices (D2 to D4 of the experiment plan), including battery drain |

Headless frame timing does not prove real-device performance (D-59). None of these requirements can be met with
headless measurements alone.

## Toolchain (Proposed; installed in Phase 02, see D-65)

Comparison and reasons: [ARCHITECTURE.md](spec/ARCHITECTURE.md#9-toolchain-selection).

| Id | Selection | Main reason | Main alternative |
|---|---|---|---|
| D-30 | TypeScript 6.0.x | `typescript-eslint` 8.73 supports TypeScript below 6.1 only | TypeScript 7.0 (native), re-evaluated at every phase boundary |
| D-31 | pnpm 12 | Strict dependency isolation enforces public-interface rules | npm workspaces (already installed) |
| D-32 | `tsc` emit, Rolldown 1.x, Vite 8, Lightning CSS 1.x, Stylelint 18 | Unbundled ESM, one bundler for distribution and dev server, fast CSS lowering with a visitor API | tsdown (pre-1.0), tsup, PostCSS |
| D-33 | Vitest 5, Playwright Test 1.65, axe-core 4.14, ESLint 10 with typescript-eslint 8, Prettier 3, Changesets 3, GitHub Actions, npm trusted publishing | Mature, type-aware, real-browser testing | Biome, Oxlint, semantic-release |

The maintainer approved installation in the Phase 02 assignment. Installed versions and deviations: D-65.

## Phase 02

### D-64 Loader acceptance tests for Phase 03 (Proposed, Phase 02; from the Phase 01 R02 review)

The Phase 01 R02 review found loader paths that released resources only through explicit API calls. Phase 03 must
pass these automated tests in addition to its [ROADMAP.md](ROADMAP.md) acceptance criteria, for every backdrop
class:

1. **Passive source removal.** When a declared backdrop source is removed from the document without any API call,
   the loader reconciles on its own observation and releases every resource held for that source (textures,
   observers, listeners); the engine stops when no surface or source remains.
2. **Same-element media update.** Changing `src` (or the selected `<source>`) of the same `<img>` or `<video>`
   element refreshes the rendering input; no frame of the previous media is rendered after the new one is ready.
3. **No resurrection.** A late asynchronous completion never revives a closed loader or a disposed resource. The
   contract tests in `packages/glass/tests/loader-contract.ts` (Phase 02) run against the Phase 03 loader.

Status (Phase 03): implemented and tested in Chrome, Edge, and Firefox (`tests/browser/glass-sources.e2e.ts`,
scenarios A and B, with stale layers sampled every frame) and by the loader contract against the production loader.

### D-65 Toolchain as installed (Proposed, Phase 02; validates D-30 to D-33)

| Tool | Version | Use |
|---|---|---|
| Node.js | engines `>=24.15.0`; development 26.13.1; CI 24 and 26 | Runtime; `.ts` tooling scripts run through type stripping |
| pnpm | 12.21.0 (`packageManager`) | Workspaces, version catalog, frozen lockfile; `shellEmulator` for cross-platform scripts |
| TypeScript | 6.0.3 | Strict (`noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `isolatedDeclarations` in packages); `tsc -b` emit |
| Lightning CSS, browserslist | 1.33.0, 4.29.6 | Token and CSS build, lowering for `baseline widely available with downstream`, prefix transform |
| Rolldown | 1.3.3 | Size and module-graph fixtures |
| Vite | 8.3.8 | Reference page |
| ESLint, typescript-eslint, Prettier, Stylelint | 10.15.0, 8.73.0, 3.10.1, 18.0.0 | Type-aware strict linting with package-boundary rules; formatting; logical-property rules |
| Vitest | 5.1.1 | Node unit tests |
| Playwright Test, @axe-core/playwright | 1.65.1, 4.14.0 (axe-core 4.14.1) | Browser tests (computed styles, layout, accessibility audit) |
| publint, @arethetypeswrong/cli | 0.3.25, 0.18.5 | Export checks on packed tarballs |
| GitHub Actions | checkout 7.0.1, setup-node 7.1.0, pnpm/action-setup 6.1.1, upload-artifact 7.0.2 | CI, pinned by commit SHA |

Deviations from D-33 and their reasons:

- **Vitest browser mode is not used.** Browser tests use Playwright Test directly: one runner for computed-style,
  accessibility, and later visual tests, instead of a second browser harness.
- **publint and arethetypeswrong are added** (not in D-33): export verification on the packed tarball needs them,
  and neither is replaceable by a few lines of code.
- **Changesets and npm trusted publishing are not installed.** Nothing is versioned or published before Phase 12;
  CI has no publish step.
- **Stylelint is 18.0.0, not 18.1.0:** pnpm's default minimum release age (one day) rejected 18.1.0 at
  installation. No exclusion was added.
- **Browsers:** local runs use the installed Chrome and Edge and Playwright's Firefox 159 build (inside
  `node_modules`); CI uses Playwright's Chromium and Firefox. WebKit and Safari are not covered (no macOS device in
  Phase 02, and Playwright's WebKit on Windows is not Safari).

### D-66 Phase 02 implementation decisions (Proposed, Phase 02)

- **Packages.** `@abgin/core`, `@abgin/css`, `@abgin/ui`, and `@abgin/glass` are scaffolded. `@abgin/tailwind`
  and `abgin` have no Phase 02 content and are created in Phase 12 (D-11 is unchanged). `@abgin/ui` contains only
  the behavior contract and `@abgin/glass` only types and the loader contract, so no module reports success for
  work it does not do.
- **CSS entry points** follow BUILD_AND_DISTRIBUTION.md section 3, plus `glass/base.css` (glass material tokens and
  the nested-surface block that every component's glass file needs) and `tokens.json` (resolved values and
  legibility floors for tools and tests).
- **Legibility floors per semantic role** (`--ab-material-legibility-floor-<role>`), computed at build time over
  black and white backdrops, including the hover tint (D-58). A single floor for all semantic colors (0.93 in the
  light theme) made every tinted button nearly opaque.
- **Gamut.** Ten palette colors were outside sRGB; their chroma was reduced to the in-gamut maximum at the same
  lightness and hue. The build fails on any out-of-gamut color (D-23).
- **Derived tokens** (`--ab-focus-color` and the derived glass material tokens) are redeclared on every boundary
  that can change their inputs, so nested and custom themes get their own values. The custom-theme browser test
  found the focus color inheriting the parent theme's value.
- **Direction.** `--ab-direction-sign` is set under `:dir()`, as DESIGN_TOKENS.md specifies, so it follows
  `dir="auto"`.
- **Prefixing** is a build-time Lightning CSS transform. A configurable prefixed distribution and the development
  warning for a JavaScript and CSS prefix mismatch (BUILD_AND_DISTRIBUTION.md section 5) are Phase 12 work.
- **Navigation teardown.** Mount registries and behaviors have `prune()`, which releases elements removed without
  `unmount()` (client-side navigation, DOM morphing). Automatic observation belongs to the auto-init entry
  (Phase 10 and 12).
- **Custom themes** inherit the glass legibility floors of their parent theme; the build computes floors for the
  built-in themes only. Phase 05 provides floors for custom themes (input to D-58).
- **License.** Packages declare `"license": "MIT"` and are private. The `LICENSE` file still needs the copyright
  holder's name (D-42).

## Phase 03

### D-67 Two-stage engine start (Proposed, Phase 03; implements D-46, D-56, D-60)

- **Decision:** the loader (`@abgin/glass/loader`, core only) imports the engine only when its load conditions hold
  and a backend's `supported()` check passes; without a backend above the CSS tier it never loads the engine. The
  engine (controller) does discovery, classification, and source tracking without GPU code; the backend is created
  only when the first surface would use it, its loading is cancelled when that need disappears (no factory call
  after cancellation), and a ready backend is released after the grace period. The engine reports demand (any surface
  with an active CSS material above `lite`); the loader stops it after the grace period when demand is false, and
  after any mutation the engine reports provisional demand at once, so a pending stop cannot act on stale demand.
- **Evidence:** `tests/browser/glass-loader.e2e.ts` (standard and lite pages fetch no engine module and create no
  context; switching, the grace period, close during import, and a source removed while the backend loads) and the
  loader contract (`packages/glass/tests/loader.spec.ts`). The stale-demand race was found by repeated toggling.

### D-68 Backdrop classification by sampled hit testing (Proposed, Phase 03; implements RENDERING_STRATEGY.md section 4)

- **Decision:** a 3 x 3 `elementsFromPoint` sample per candidate surface, taken only when the surface is measured.
  B1 requires every sample to hit the same ready declared source and the surface to lie entirely over its visible
  image (object-fit and object-position applied). B2 requires one opaque solid color at every sample and no declared
  source overlapping the surface. Text, replaced content, borders at the sample, background images, filters, blend
  modes, backdrop filters, translucent backgrounds, and surfaces that cannot be hit-tested give B0. Surfaces whose CSS
  material is inactive, offscreen surfaces, and `lite` surfaces are not classified.
- **Limitations:** content smaller than the sample spacing or with `pointer-events: none` can be missed; B2 is
  therefore a heuristic used only for tint and contrast (Phase 05), never for rendering source pixels.

### D-69 Source acquisition and invalidation (Proposed, Phase 03; implements D-63 and D-64)

- **Decision:** sources have a stable identity and a separate content version. Every acquisition attempt runs in a
  child lifecycle scope that a new change disposes, so a late load, decode, or `loadeddata` never revives stale
  content. Images wait for the element's own reselection: after a change the engine waits one task and, unless a
  different image is already complete, for the element's `load` or `error` before `decode()` (Chromium applies a
  `<picture>` source change later than one task; decoding earlier returned the previous image). Eligibility is a
  1 x 1 draw and read into a private canvas, which is replaced after a failure (a failed draw taints it). Canvas
  sources need `invalidateSource()` after drawing; each invalidation re-checks taint. Removal from the document and
  invalidating attribute changes are handled in the mutation callback, so layers drawn from invalid content are gone
  before the next frame. Video frames use `requestVideoFrameCallback` only while a visible layer shows the video.
- **Defects found by the Phase 03 tests and fixed:** decoding the previous image after a `<picture>` change; the
  tainted probe canvas misreporting every later source as cross-origin; a canvas tainted after registration still
  being drawn.

### D-70 Layers, transitions, and appearance changes (Proposed, Phase 03; refines D-51, D-54, and D-61)

- **Decision:** layers are the surface's first child (D-51) with inline `position` and `isolation` saved and
  restored (no empty `style` attribute is left: the pending CSSOM-to-attribute sync is flushed before removal). A
  change of `data-appearance`, `data-quality`, `data-transparency`, `data-material`, `data-motion`, or `open` releases
  the layers below it synchronously. While a CSS transition of the surface runs, the surface shows the CSS material
  and is re-measured when the transition ends (D-61 without suspending the page's transitions). The scroll path is
  decided at measurement (D-54 cases 1 and 4); the case 3 gate is not implemented, so fixed and sticky surfaces over
  scrolling content keep the CSS material in every engine.
- **Evidence:** `tests/browser/glass-scene.e2e.ts` and `glass-loader.e2e.ts`; the transition rule fixed layers drawn
  with an intermediate (nearly opaque) fill after a standard-to-glass switch.

### D-71 Non-optical diagnostic backend and test media (Proposed, Phase 03)

- **Decision:** `@abgin/glass/diagnostic` draws the source region behind each surface, unblurred, with the surface's
  fill on top, using Canvas 2D only. It validates acquisition, coordinates, and the resource lifecycle by reading
  layer pixels back, and backs the playground debug page; it is not a production backend. Test images are generated
  in the page; two 4-second WebM clips (3.6 KB and 2.8 KB) were recorded once with MediaRecorder in Firefox, because
  Chromium's headless MediaRecorder recorded nothing from a canvas on the test machine.

### D-72 Media rebinding, observer ownership, and computed object-position (Proposed, Phase 03 R01; refines D-69)

- **Picture rebinding.** A declared `<picture>` keeps its record (identity and id) when its `<img>` child is
  replaced, removed, or inserted. The registry rebinds the record in the mutation callback: the previous image is
  invalidated at once (its layers are removed before the next frame), its acquisition attempt and its listeners (one
  binding scope per media element) are disposed, it leaves the lookup map, and the new image alone is acquired. Late
  completions of the previous image cannot be accepted (the attempt is disposed and the media is re-checked). An empty
  picture is `ineligible` (`picture-without-image`) and recovers when an image is inserted. The image of a picture is
  its `<img>` child, as in HTML.
- **Observer ownership.** The registry owns the size observation of each source: it observes the media element (or
  the declared element without media), moves the observation on rebinding, and stops it on every release path
  (passive removal, undeclaring, explicit unregistration, disposal). The controller's single ResizeObserver is
  reference-counted, so an element observed for two owners (a picture and its declared `<img>`, or a surface that is
  also a source) stays observed until the last owner releases it.
- **Video `<source>` children.** Changing, adding, or removing a `<source>` child changes the declaration only: the
  browser keeps playing the selected media until the element reloads (verified in Chrome 158, Edge 158, Firefox 159).
  The record keeps its version, because its pixels are still current, and reports `source-declaration-changed`. The
  reload itself invalidates: `video.src` changes are attribute mutations (handled in the mutation callback); a
  `load()` call resets `readyState` synchronously, which the mutation callback detects when the call is in the same
  task as a declaration change; otherwise the element's own `emptied` and `loadstart` events invalidate. Those are
  queued tasks, so one frame can be presented between a separate `load()` and `emptied` (measured 0 frames in the
  test runs; the test bound is 1). New media cannot produce a frame before `loadeddata`, so a layer never shows the
  previous media together with the new one. Applications that call `load()` separately and need zero frames call
  `invalidateSource(video)` after it.
- **Computed object-position.** Browsers serialize the computed value as two offsets with keywords and the four-value
  syntax resolved (`right 10px top 5px` becomes `calc(100% - 10px) 5px`). The engine parses percentages, pixels,
  `calc()` sums of them, and one- or two-keyword forms; any other value (for example `min()` inside `calc()`) is
  unsupported, and the surface keeps the CSS material with the reason `geometry-unsupported`. Geometry with a
  non-finite or empty value is rejected at each step and once more before a backend call, so no backend receives NaN
  or Infinity. A full CSS value parser was not justified: computed values use this small, documented subset.
- **Defects found by the Phase 03 review and fixed:** a replaced picture image stayed the active media (the detached
  image was re-acquired and the new one could not be looked up); a removed source stayed observed by the
  ResizeObserver until the controller stopped; a `calc()` position was split at its inner spaces, which gave NaN for
  its axis and read the other axis from a fragment of the expression.

### D-73 Dynamic source geometry (Proposed, Phase 03 R02; refines D-63, D-70, and D-72)

- **Decision:** a layer is drawn for the geometry of its last measurement, so every observable change that can move
  or resize a surface or the image behind it makes the affected surfaces stale. Their layers are hidden at once (the
  CSS material shows), and they are re-measured in the next pass. That pass redraws them with the new source region,
  shows them again unchanged when the geometry is the same, or keeps the CSS material, for example when the new
  `object-position` is unsupported. Source content is not re-acquired and its version does not change; a declared
  uniform element is re-read and changes version only when its color or eligibility changed.
- **Triggers observed:**
  - `style` and `class` changes of a surface, a source, its media, or an ancestor of any of them (affected: the
    surfaces inside the changed element and the surfaces over sources inside it);
  - direction and theme changes;
  - `<style>` and `<link rel="stylesheet">` elements inserted or removed, `<style>` text changed, and a stylesheet
    link loaded (affected: every surface);
  - size changes (ResizeObserver);
  - CSS transitions and CSS animations of an element that contains a surface or a source.
- **Animations:** while a transition or animation of an ancestor of a surface, of the media, or of an ancestor of
  the media runs and animates a property that can move content (anything but colors, opacity, and shadows), the
  surface keeps the CSS material (`geometry-animating`). It is measured again when the animation ends.
- **Not observable:**
  - CSSOM rule edits (`insertRule`, `replaceSync`, `adoptedStyleSheets`);
  - Web Animations started from script (they are seen only when a measurement happens while they run);
  - pseudo-class changes such as `:hover` or `:has()` that move a source without a transition (observed since Phase 08
    through input events, D-81).

  For these, `controller.refresh(element?)` re-measures the surfaces inside the element and over sources inside it
  (every surface without an argument).
- **Feedback and cost:**
  - Equivalent `style` and `class` writes (the same value again) are ignored through `attributeOldValue`, and so
    are the engine's own `style` writes on surfaces.
  - A `style` change that affects no surface schedules nothing, so idle scenes still request no frames.
  - Changes are coalesced into one pass per frame. After a pass that showed hidden layers again, one more pass is
    scheduled, so a change made later in the same frame is measured before the next paint.
  - A change on the root element or `body` re-measures every surface (Phase 09 reduced the cost of measuring, D-83).
- **Defects found by the Phase 03 review and fixed:** inline `style` changes were not observed, and a `class`
  change of a source re-evaluated only that element as a surface candidate. A changed `object-position` (or an
  unsupported one) therefore kept the previous layer until a window resize.

## Phase 04

### D-74 WebGL 2 optical backend (Proposed, Phase 04; implements D-51, D-52, D-58, and RENDERING_STRATEGY.md sections 5, 7, and 10)

- **Topology and presentation (refines D-51):** `@abgin/glass/webgl` is a descriptor with a cheap, SSR-safe
  capability check, and it imports the backend module lazily. The backend owns one WebGL 2 context on a detached
  canvas. Each dirty surface is drawn into the top-left corner of the shared drawing buffer, and the result is
  copied into the surface's engine-owned layer canvas (`drawImage` into its 2D context) in the same task.
  - D-51 named an `ImageBitmap` transfer; the copy was chosen because a 2D layer keeps its pixels, so static scenes
    need no rendering, and the copy needs no per-surface buffer resize. Measured CPU time to redraw 25 surfaces: 1.1
    to 1.2 ms in Chrome and Edge, 29 ms in Firefox (P2, below; `reports/phase-04/webgl-measurements-*.json`).
  - The drawing buffer grows to the largest surface in 256 px steps (at most 8192 px) and never shrinks.
- **Resource ownership:**
  - **Backend:** the context, program, vertex array, and buffer; `dispose()` also loses the context on purpose,
    so the driver frees it at once.
  - **Textures:** one per declared source in use, uploaded only when its content version changes; deleted on
    `releaseSource()`, when no layer uses it, and on disposal. A source larger than 4096 px (or the device limit) is
    downscaled once per upload.
  - **Layers:** their 2D contexts belong to the layers; the backend drops its references on `removeSurface()`.
  - **Scratch canvases:** two private ones (color resolution, downscaling), released on disposal.
  - **Live count:** `resources` counts all of the above; tests assert it returns to 0.
- **Optical model (D-52):** the same model as the Phase 01 prototype and the CPU reference in `optics.ts`:
  - rounded-rectangle signed distance with per-corner radii (CSS overlap reduction applied);
  - bevel profile `1 - (1 - t)^2` and Snell refraction at the rim;
  - lens magnification `1 + lens / 2` about the center, limited by `max-shift`;
  - specular and rim light, with the direction from the `--ab-optics-light-angle` token;
  - chromatic dispersion in `ultra`;
  - scattering approximated by a mipmap level for the blur radius plus a ring of taps (5 in `balanced`, 13 in
    `ultra`), which is not an exact Gaussian;
  - saturation, brightness, dimming, and the tint, composited in sRGB-encoded space as browsers composite CSS.

  This is a controllable material inspired by public design guidance, not a physical simulation of glass.
- **Parameters:** every value is a CSS token the engine reads at measurement time (D-56), so authors and presets
  configure optics in CSS and changes take effect through the Phase 03 R02 invalidation. The typed model (range,
  default, unit) is `OPTICAL_PARAMETERS` in `optics.ts`, and a unit test keeps its defaults equal to the generated
  tokens.
  - **Existing tokens:** `ior`, `bevel`, `thickness`, `max-shift`, `dispersion`, `specular`, `rim-light`, and
    `light-angle`.
  - **New in Phase 04:** `lens`, `blur`, and `tint`.
  - **Light angle:** stored as a number of degrees and registered as `<angle>`.
- **Quality:**
  - `lite` keeps the CSS material, with no engine;
  - `balanced` and `ultra` share one shader and differ only in uniforms: scattering taps and dispersion;
  - `auto` resolves to `balanced` in Phase 04 (adaptive since Phase 09, D-84);
  - `maxQuality: "balanced"` caps `ultra`.
- **Legibility (D-58):** the backend starts from the design fill (`--ab-private-glass-fill`, now generated for
  glass buttons without the floor), times `--ab-optics-tint`. A pixel that would fall below 4.6:1 against the
  computed label color receives only the extra tint it needs (bisection); lighting is attenuated first where it
  alone would break the target. The rim line (edge width plus 1 px) is exempt, because labels never sit there.
- **Capabilities and fallback:**
  - **No WebGL 2 global:** the descriptor reports unsupported, so the loader never imports the engine.
  - **Initialization failure** (context creation, a software renderer unless `allowSoftware`, or compilation or
    linking): the CSS material, and the backend is not retried.
  - **Context loss:** the CSS material at once, then one restore with a new context; a second loss keeps the CSS
    material.
  - **A failed texture upload:** that layer is cleared and the other surfaces continue.
- **Validation (method of Phase 01 E1, thresholds kept):**
  - **Displacement:** encoded as color and compared with the CPU reference: maximum error 0.128 px at DPR 1 and
    0.266 px at DPR 2, within the 8-bit encoding step (0.188 and 0.376 px) and under 1 px.
  - **Refracted backdrop:** over grids, lines, text, color boundaries, 1 px stripes, gradients, and moving
    canvas content, mean error 0.001 to 0.22/255 and maximum 1/255 (threshold 2/255 mean).
  - **Shape:** clipping exact; edge coverage within 0.45/255.
  - **Source coordinates:** exact for the identity mapping in LTR and RTL.
  - **Legibility:** minimum 4.57:1 over 170,176 interior samples per browser.
  - **Browsers:** results are identical in Chrome 158, Edge 158, and Firefox 159 on one Intel Arc GPU (ANGLE,
    Direct3D 11).
- **Deferred (P2, not blocking):**
  - **Firefox copy cost** (29 ms CPU to redraw 25 surfaces; `ImageBitmap` transfer or per-layer contexts to
    evaluate): resolved in Phase 09 (D-83).
  - **Initialization time:** 127 to 242 ms wall time with non-blocking compilation, first texture upload of a
    1920 x 1080 image 14 to 41 ms: measured in Phase 09 without a difference, except for images much larger than shown (D-83).
  - **WebGPU backend:** evaluated in Phase 01 E1 and E6, not built (not needed for any measured cost in Phase 09).
  - **Exact Gaussian scattering and its match with the CSS blur:** Phase 05.
  - **Automatic `ultra` selection and texture memory budgets:** Phases 05 and 09.
  - **Pointer-driven highlights and press deformation:** Phase 07.
  - **Safari and real-device verification:** Phase 13.

## Phase 05

### D-75 Material presets, overrides, and backdrop adaptation (Proposed, Phase 05; refines D-58, D-62, and D-74)

- **Presets (refines DESIGN_TOKENS.md, "Material presets"):** `regular`, `clear`, and `frosted` keep their Phase 02 CSS
  values and now also set optical tokens for the GPU tiers (scattering `--ab-optics-blur` 6, 2, and 16 px; specular
  0.6, 0.7, and 0.4; rim light 0.4, 0.5, and 0.3). The values live in `material.tokens.json`; the token build
  rejects a preset that omits a key another preset declares. One shader renders every preset. A custom preset is
  an application-named `data-material` block in CSS; an undefined name behaves like the surrounding material.
- **Dimming (D-62):** `dim` is applied in the CSS filter as `brightness(brightness × (1 - dim))`, which equals a
  black layer at alpha `dim` over the backdrop, and in the shader as before. It narrows the backdrop toward black,
  which the legibility floors (derived over black and white) already cover, so no floor changed.
- **Override hierarchy:** framework defaults, theme, appearance and preset (nearest ancestor), subtree
  configuration, component overrides. Phase 04 resolved the derived fill and filter only at configuration
  boundaries, so a material token set on a component did not reach its own fill. Surfaces (the manifest's
  selectors and `[data-surface]`) now redeclare the derived tokens as well.
- **Safeguards (a user material cannot disable them):**
  - `--ab-material-min-contrast` is clamped to at least 4.5 (raise-only).
  - The legibility floors are raise-only: each theme block also writes the derived floors as private copies, and
    every fill uses the higher of the public and private value.
  - The GPU floor needs a fill color to tint toward. A design fill without one (alpha 0, from opacity or
    `--ab-optics-tint` 0, which `color-mix()` resolves to transparent black) or with a color that cannot reach
    4.5:1 against the label is replaced by the CSS fill's color, and failing that by black or white, whichever
    contrasts more with the label (at least 4.58:1 for any label). Without this, a custom material with opacity 0
    measured 1.31:1 on the GPU path in Phase 05 testing; the CSS path was unaffected.
  - Reduced transparency, increased contrast, and forced colors override every preset, as before.
  - Not covered: the tint and label colors are theme tokens; a custom theme or a material that sets
    `--ab-material-tint` is responsible for its own contrast (D-66). The GPU floor still applies there; the CSS
    floors assume the theme's tint.
- **Adaptation (B1, GPU tiers; DESIGN_TOKENS.md, "Adaptation"):** the backend reads the mipmap level of the source
  texture with at most 128 texels per side (at most 64 KiB) and evaluates at most 256 cells under each surface (a
  fixed golden-ratio sample, which does not alias with periodic backdrops as an even stride does). It sets, scaled
  by `--ab-material-adaptivity` (0 to 1, default 1):
  - the tint base alpha that keeps 90% of the cells at the contrast target (between the design alpha and 1);
  - dimming, reduced over dark backdrops (`dim × smoothstep(0.08, 0.3, mean luminance)`);
  - edge lighting, 0.75 to 1.25 times (stronger over dark backdrops);
  - scattering, 1 to 1.5 times over busy, high-contrast backdrops.

  The per-pixel floor (D-58) remains the guarantee; adaptation makes the tint uniform where most of the surface
  needs it (measured: the inferred tint alpha over two flat halves differs by 0.106 to 0.108 without adaptation
  and by at most 0.001 with it, in every browser).
- **Timing and flicker:** static content is read synchronously once per content version, so its first frame is
  adapted. Content that changes faster than every 300 ms is read at most every 200 ms, asynchronously (a pixel pack
  buffer and a fence, collected at a later render), and the material moves toward each result with a time constant
  of 400 ms; its own renders collect the reads, so nothing extra is drawn while it plays. When it stops (no change
  for 300 ms), a settle timer (checked every 50 ms after the last render, at most 60 times per content version)
  collects the last read, reads the final content if the colors in use are older, and redraws through the new
  optional `BackendHost.redraw(sourceId)` until the material has settled; the engine is then idle. Material, theme,
  and token changes read and upload nothing.
- **Texture retention:** a texture is deleted 1 s after the last layer using it is removed (at once when the
  source is released). A layer that leaves for a transition (D-61) and returns no longer uploads again: Phase 04
  uploaded the texture on every material change that started a transition.
- **Object-fit crop (D-74 edge case):** each scattering tap is clamped to the visible part of the image, inset by
  1.5 texels of the coarsest mipmap level in use. Evidence: with the clamp disabled, cropped magenta reached the
  layers in every browser (channel excess 83 in the backdrop output, 75 in the material output); with it, 0 to 1
  (threshold 2). Adaptation uses only the cells of the visible image (mean luminance 0.216, the gray, exactly).
- **Scope changes:** adaptive rendering quality by device capability and runtime cost (ROADMAP Phase 05) is moved
  to Phase 09 with the static budget rules of RENDERING_STRATEGY.md section 6 (decided there without static rules, D-84);
  `auto` still resolves to `balanced`. Exact Gaussian scattering matched to the CSS blur (D-74) is not needed for presets, because the GPU
  scattering is its own token per preset (not planned).
- **Deferred (P2, not blocking):**
  - **Synchronous readback of static content:** 8 to 15 ms of CPU for a 1920 x 1080 image (two one-worker runs),
    waiting for its upload to finish, once per change; a source swap renders in 47 to 69 ms (35 to 50 ms in Phase 04) (`reports/phase-05/material-measurements-*.json`). An asynchronous read with
    one frame of the previous adaptation is the alternative: kept as it is in Phase 09 (D-83).
  - **Adaptation CPU cost:** 1.3 to 2.2 ms more per pass of 25 surfaces in Chrome and Edge (0.6 to 0.9 ms without
    adaptation), within the Firefox copy cost of D-74. Asynchronous reads of a playing video: 8 to 9 in 2 s, at most
    1 ms median to issue, no extra renders.
  - **Resolution:** structure finer than one readback cell (source size / 128) is averaged away.
  - **B2 adaptive tint** from computed colors and the **B0** heuristic: not implemented; both keep the CSS material.
  - **Light/dark flip of labels** and **adaptive shadows:** not implemented.
  - **Firefox headless screenshots omit `backdrop-filter`,** so the rendered contrast of the CSS material is
    measured in Chrome and Edge only (Not run in Firefox); its GPU material is measured from layer pixels.
  - **Firefox (Playwright emulation):** a `prefers-contrast` change after load is reported by `matchMedia` but not
    applied to the cascade; the tests emulate it before load.
  - **Safari and real devices:** not verified.

## Phase 06

### D-76 Surface geometry, morphing, and glass groups (Proposed, Phase 06; refines D-58, D-61, D-74, and D-75)

- **The CSS shape is the source of truth.** A glass surface's shape is its border box with its computed corner radii
  and corner smoothing. The GPU shape, the CSS material, the focus ring, hit testing, and the `lite` tier therefore
  agree, and nothing in the standard appearance depends on the engine. `data-glass-shape` and `--ab-glass-radius`
  set the radius and corner tokens in the glass appearance only (resolved per surface through the space toggle);
  `btn-pill`, `btn-square`, and `btn-circle` (COMPONENT_STANDARD.md) are implemented for `btn`.
- **Shape model and reference:** one parametric shape (center, half size, a radius per corner, a corner exponent) in
  `packages/glass/src/shape.ts`. Circular corners (exponent 2) keep the exact Phase 04 distance; superellipse corners
  (2 to 4, the CSS `corner-shape: superellipse(1 + smoothing)` family, squircle 4) use the first-order distance
  estimate of the p-norm, exact on the edge. Radii above half a side and corners the model does not cover: D-77. The shader evaluates the same field; a layer's anti-aliased alpha equals
  the CPU reference within one 8-bit level (two for the squircle), and the Phase 04 reference tests pass unchanged.
- **Morphing:** `data-glass-morph` plus the `--ab-glass-morph-*` tokens declare an origin shape inside the surface's
  own box; `GlassController.morph(element, progress)` sets the progress. Every parameter (position, size, radii,
  exponent) is interpolated linearly; radii fitted at both ends stay fitted in between. The result depends only on
  the endpoints and the progress, so progress is deterministic, reversible, and can be retargeted or cancelled at any
  time; a change redraws one layer in the next frame without touching the DOM or re-measuring. Animating the progress
  (springs, gestures) is Phase 07. `controller.morph(element, null)` returns to the token.
- **Groups and merging:** members of a `data-glass-group` element that would each get a layer over the same source
  (2 to 16, document order) are drawn together on one shared layer, as a polynomial smooth union
  (`s = min(a, b) - k h^p / (2p)`, `h = max(k - |a - b|, 0) / k`). The exponent is `p = 2 + 4 (1 - smoothness)` and the
  radius `k = p x distance`, so two facing edges connect exactly when their gap is at most the merge distance, for
  every smoothness; shapes further apart than `k` keep their exact edges and interiors, so separating them restores
  each member and leaves no mask. The field's gradient is the weighted sum of the members' normals (shorter than 1 at
  a junction), which fades refraction and highlights smoothly there.
- **Material per member:** fill, label, dimming, edge light, scattering scale, and adaptation (D-75) are per shape and
  blended by the field's weights; the per-pixel legibility floor is computed for every contributing label and blended
  the same way. A merged surface has one rim and one continuous tint (measured: a flat backdrop gives a uniform band
  across a seam; different colors change by at most 8 levels per pixel). Optical parameters (refraction, lens,
  scattering radius) are the group's, read from its first member.
- **Topology:** the shared layer is a canvas on the group element, behind its members (`isolation: isolate`; the
  element's `position` is never changed, so absolutely positioned members keep their containing block) and placed by
  measuring its containing block. The members' CSS material is hidden while the layer is visible through
  `data-abgin-shared` (glass CSS: `background-clip: text`, no `backdrop-filter`, no edge shadow, focus halo kept): no
  transitioned property changes, so no transition starts (D-61). The attribute is removed before any measurement,
  and all members of a group are measured together. Color-only transitions of these surfaces are ignored.
- **Merge distance** is a token (`--ab-glass-merge-distance`, `0` off) and smoothness another; a member can opt out with
  `data-glass-merge="off"`. Merging requires the WebGL 2 backend, B1 surfaces, one source, and at least two members;
  otherwise each surface keeps its own layer or the CSS material.
- **One program, sized by need:** the fragment shader is built for one shape or for 16 (`fragmentShader(maxShapes)`).
  A page without groups compiles the one-shape program (about the Phase 05 cost); a page that has a group when the
  backend starts compiles the 16-shape program instead, and one that gains its first group later upgrades once
  (`RenderBackend.prepareShapes()`), during which the members keep their own layers. If the larger program fails, they
  stay separate. Cold compilation (measured with every program cache defeated): about 150 to 180 ms for one shape
  and 250 to 300 ms for 16 shapes, plus about 100 ms for the first draw in both, in all three browsers.
- **Extends the backend contract (Phase 03 to 05 contracts unchanged):** shapes are drawn with the WebGL backend's
  per-shape uniforms; `BackendSurface.shapes`, `BackendSurface.merge`, `RenderBackend.shapes`,
  `RenderBackend.prepareShapes`, and `BackendHost.groups` are optional, and a backend without `shapes` keeps every
  surface on its own layer. Material and geometry reads, adaptation, and
  resources follow the same rules as before; nothing new runs when nothing changes.
- **Measured (one worker, this machine, CPU times unless stated):** a pass that updates a group, drawing included,
  takes 0.3 to 0.5 ms in Chrome and Edge and 3 to 9 ms in Firefox (its copy cost, D-74); a morph step 0.3 to 0.6 ms
  (Chrome, Edge) and 2 to 4 ms (Firefox);
  the morph interpolation 0.12 to 0.2 microseconds and the field of 16 shapes 0.8 to 1 microsecond per pixel on the
  CPU; rendering including the GPU over a 1200 x 600 canvas source 3.8 to 6.6 ms in Chrome and Edge and 10 to 14 ms in
  Firefox for 1 to 16 members (the upload dominates; group size hardly matters). Idle: 0 renders, 0 frames. Backend
  initialization (warm caches) is at the Phase 05 level: 12, 9, and 294 ms against 10, 9, and 308 ms (Chrome, Edge,
  Firefox).
- **Deferred (P2, not blocking):**
  - Content choreography during a morph: a label outside the current shape has no legibility guarantee (Phase 07).
  - Pointer and press feedback: a pressed member (a scale transition) shows the CSS material, and group members show
    no hover tint in the GPU tiers (Phase 07).
  - Identity across elements (`data-glass-id`) and motion between elements (Phase 07).
  - Optical parameters per member of a group (no need appeared in Phase 09).
  - Merging across different sources, groups of more than 16, and merging over B0 (not planned).
  - Squircle corners where `corner-shape` is not supported (Firefox, Safari): the GPU draws them, the CSS material is
    circular (Phase 10 component work decides whether that matters).
  - Safari and real devices: not verified (Phase 13).

### D-77 Corner geometry follows the CSS rendering (Proposed, Phase 06 R01; refines D-76)

- **Defect:** `fitCorners()` limited every radius to half the shorter side, and the field chose a corner by the quadrant
  around the box center. CSS has neither rule, so `10px 0 30px 0` on a 100 x 40 box was drawn with a 20 px corner
  (109 wrong pixels), and no radius could pass the center line. Elliptical corners were drawn as circles of their
  smaller radius, and corner shapes other than the token's were ignored. One of the 3 x 3 backdrop samples could also
  fall in a cut-off corner; hit testing missed the surface there and it was classified B0 by accident.
- **Reference:** the corners the browser renders. Radii are the computed values, reduced by the CSS overlap rule only (one
  factor for all corners, from the side whose radii exceed it); the engine never changes them. Where the browser has
  `corner-shape`, the exponent is read from the computed corner shape, otherwise from
  `--ab-glass-corner-smoothing`.
- **Field:** a shape is its box cut by each corner's curve inside that corner's square. Adjacent squares never overlap;
  opposite ones can, and then both curves bound the shape. Inside a square its curve replaces the corner's two edges,
  and the largest signed distance counts. Circular corners stay exact; where no radius passes half a side the result
  equals the Phase 04 field (within 1e-11). The shader evaluates the same field with at most two curves per shape.
- **Supported geometry:** circular radii in any combination (equal horizontal and vertical radii after overlap scaling,
  within 1/16 px), with one corner shape from `superellipse(1)` (round) to `superellipse(3)` on all rounded corners.
- **Boundary:** elliptical corners (including a percentage on a non-square box), `calc()` and other values that computed
  style does not resolve, mixed or other corner shapes (`bevel`, `scoop`, `notch`, `square`). Such a surface keeps the
  CSS material, which the browser clips correctly; `inspect().pathReason` is `corner-geometry-unsupported`. In a group it
  leaves the shared layer and the other members stay merged. A change in either direction takes effect in the next pass
  and leaves no canvas behind.
- **Backdrop samples** outside the surface's own shape no longer count (within one pixel of the edge, only if the browser's
  hit test misses the surface). Everything else in classification is unchanged.
- **Evidence:** `tests/browser/glass-corners.e2e.ts` compares the GPU layer with the browser's own rendering of the
  computed corners (a plain box in a page without Abgin). 32 of its 33 tests fail on the Phase 06 code and all pass now:
  no pixel on the wrong side of the edge, none drawn outside the CSS shape, in Chrome, Edge, and Firefox, at device
  pixel ratio 1 and 2. The largest difference of one pixel's coverage is 0.17 in Chrome and Edge and 0.24 in Firefox:
  the field is within 0.06 of the exact area coverage, the rest is the browsers' own anti-aliasing (up to 0.13 and
  0.21 from the exact area).
- **Cost:** no measurable GPU or pass cost (group update, morph step, and render times as before). Cold compilation of
  the 16-shape program takes 295 to 319 ms (median of 3; 287 to 294 before), of the one-shape program about the same
  as before (158 to 221 ms in both). The CPU reference costs 1.3 to 1.9 instead of 0.9 to 1.2 microseconds per pixel for 16
  shapes; the engine evaluates it at nine sample points only. JavaScript (Brotli): engine +83 B, optics and shape +695 B,
  WebGL 2 backend +207 B, all in lazy chunks; entry chunks and CSS unchanged.
- **Limits (P2):**
  - Elliptical and other corners have no GPU tier (Phase 10, if a component needs them).
  - Chrome and Edge rasterize a radius as long as a whole side about 0.55 px away from the circle CSS defines (98 of 100
    px is exact; Firefox is). The GPU layer draws the circle; it never covers more than CSS does, and differs from
    Chrome by at most 0.6 of one pixel along such an arc.
  - Squircles in browsers without `corner-shape` (Firefox) are declared by the token only: the CSS corner stays circular,
    a surface's own layer is clipped by it (tested: nothing visible outside), and a group's shared layer shows the
    squircle (Phase 10, as in D-76).
  - **Found in this fix and corrected in Phase 07 (D-78):** a persistent `transform: scale()`, `scale`, or `zoom` on a
    surface or its ancestors scales the layer twice (a 150 px surface gets a 225 px layer, Phase 03 layer placement) and
    leaves the radii unscaled.

## Phase 07

### D-78 Coordinates of scaled and zoomed surfaces (Proposed, Phase 07; corrects Phase 03 layer placement, refines D-74, D-76, and D-77)

- **Defect:** a layer is a child of its surface, so every transform and zoom of the surface and its ancestors applies to it.
  It was sized from the surface's bounding rectangle, which already contains them: a 100 px surface shown at 150 px had a
  225 px layer, two nested scales gave 900 px instead of 300, and radii, optical lengths, morph sizes, and merge distances
  stayed unscaled. A scaled source was mapped in the wrong space, too (`object-fit: none` was 80 source pixels off at
  1.5).
- **Three kinds of pixels:** viewport CSS px (`getBoundingClientRect()`: rectangles, shapes, source mapping); the
  element's own CSS px (computed lengths, and the styles of a layer inside it); device px (bitmaps and the shader). The
  scale of an element is viewport px per own px: the product of `transform`, the individual `scale`, and `zoom` of the
  element and its ancestors (`scaleOf()`, one read per element and pass).
- **Layers** are styled with the rectangle divided by the scale of the element they are in (a surface, or the group
  element) and keep a bitmap of their size on screen in device px. **Corners** are read in own px and scaled; a
  non-uniform scale makes a round corner elliptical, which D-77 does not support. **CSS lengths** (bevel, thickness,
  blur, edge width, morph sizes and radius, merge distance, pressed inset) are multiplied by the scale (the geometric
  mean where they have no direction). **Sources:** `object-fit` and `object-position` are resolved in the media's own px
  and then scaled.
- **Boundary:** positive scales with translations, uniform or not (square corners). Rotation, skew, mirroring, 3D, and
  motion paths, on the surface, the source, or an ancestor, keep the CSS material (`transform-unsupported`, reported
  before the backdrop class). So does a box that does not agree with the scale computed from styles
  (`scaleAgrees()`, within layout rounding): an engine that measures `zoom` differently gets the CSS material, not a wrong
  layer. No general transform engine is built.
- **Changes** need no new observer: styles and classes of the surface and its ancestors, transitions, and size changes
  were observed already (D-73). A CSS transition or animation of a scale shows the CSS material while it runs, as
  before; scales the engine animates itself are drawn every frame (D-79).
- **Evidence:** `tests/browser/glass-transforms.e2e.ts` (24 tests over three browsers): all 24 fail on Phase 06 and pass
  now. 19 static cases compare the layer's DOM box (within 0.1 px), bitmap, composited page pixels, silhouette against
  the browser's rendering of the scaled box, source region, and hit testing. `reports/phase-07/transform-before-*.json`
  and `transform-measurements-*.json`: 225 x 90 before, 150 x 60 after, in DOM and painted pixels.
- **Limits (P2):** in Firefox, lengths inherited from outside a zoomed subtree are converted into its pixels, so an
  inherited merge distance or bevel does not grow with `zoom` there (its computed value is used as it is); persistent
  non-uniform scales of rounded surfaces keep the CSS material.

### D-79 Liquid Motion Engine (Proposed, Phase 07; resolves D-34, refines D-29, D-61, D-76)

- **Where:** in `@abgin/glass` (the engine's lazy chunk). Standard components and glass `lite` use CSS springs
  (`linear()`, D-29) and load none of it, so a separate `@abgin/motion` package is not needed (D-34 resolved). No new
  dependency.
- **Layers of responsibility:** `spring.ts` (solver), `motion.ts` (channels and timing; no DOM), `gestures.ts` (input),
  `motion-config.ts` (tokens), `motion-scene.ts` (surfaces: deformation, light, element position), `shape.ts`
  (`deformShape`), and the controller (measuring, drawing, lifecycle). There is one frame loop, the existing scheduler's
  pass: it advances the springs, then measures and draws what changed, and asks for another frame only while something
  moves.
- **Spring:** the closed-form solution of the damped oscillator, so a step is exact for any duration: independent of the
  frame rate, stable, deterministic. Parameters are stiffness, damping, and mass, clamped (stiffness 20 to 10000, mass
  0.05 to 5, damping ratio 0.1 to 3). Retargeting keeps position and velocity. A spring is at rest within a threshold of
  both and then exactly on its target; none lasts longer than 10 s. One update advances at most 1/15 s (a suspended tab
  continues instead of jumping); a hidden page ends every motion on its target. The presets `snappy`, `smooth`, and
  `bouncy` are the springs of the motion tokens, the same as the CSS easings (tested).
- **Input:** one set of document listeners, whatever the number of surfaces; `pointermove` only while a pointer is over or
  on a managed surface. All are passive except the pointer click after a drag and native drag and drop of a surface being
  dragged. Pointer, touch, pen, Space, Enter, and `click()`; cancellation, lost capture, context menu, window blur, page
  hiding, removal, and leaving the surface all release. Activation, focus, and focus indicators stay native.
- **Press and light:** a drawn control compresses about its center (`--ab-motion-press`, 4%, at most 4 px per edge) and
  brightens (`--ab-motion-glow`: rim, highlight, and a light around the pointer). The drawn geometry changes; the element
  keeps its box and hit area, and the CSS press transform is off only while the engine draws the surface
  (`data-abgin-motion`). The light is part of what the legibility floor attenuates: 4.5:1 holds.
- **Hover and press colors (refines D-61):** the color transition of an interaction no longer switches a drawn surface to
  the CSS material. A transition that follows a change of configuration, theme, class, or style still does: those
  invalidate the surface before the transition starts.
- **Drag:** only with `data-glass-drag` (`x`, `y`, `both`). The surface follows by an elasticity toward a limit, its shape
  stretches along the movement, and it springs back with the pointer's velocity. `touch-action` leaves the other axis to
  scrolling; controls inside keep their own pointer behavior. It is decorative movement, so reduced motion disables it
  and it needs no keyboard equivalent.
- **Position and scale** of an element are its individual `translate` and `scale`, composed with the author's and
  restored at rest; the box is measured again in the same frame, so layer, source region, and hit area stay aligned.
- **Morph and merge:** a changed `--ab-glass-morph-progress` or `--ab-glass-merge-distance` is animated
  (`--ab-motion-morph`, `--ab-motion-merge`), and so are `controller.motion.animate()` and `.merge()`. Both drive the
  Phase 06 parameters; nothing of that geometry is duplicated. `controller.morph()` still sets the progress at once and
  ends an animation of it. A group's layer moves its edges in steps of 16 px while its members move.
- **Configuration:** registered CSS tokens (`--ab-motion-*`), so defaults, `data-glass-motion` presets (also `none` and
  custom names), subtrees, and components work without JavaScript. Invalid values take the default.
- **Reduced motion** (preference or `data-motion="reduced"`): no springs, deformation, movement, or drag; targets apply at
  once; the light response stays without animation (`--ab-motion-reduced-light`).
- **Fallback:** where the engine does not draw a surface (standard, `lite`, B0, unsupported geometry, a failed or lost
  backend), the CSS press response applies. Losing the backend ends motion at once and restores the element.
- **Measured (one worker, this machine):** solver step 0.03 to 0.09 us, deformation 0.13 to 0.16 us. A pass with one
  pressed surface 0.5 ms (Chrome, Edge; Firefox 2 ms), one moving surface 1 ms (3 ms), one animated scale 1.1 ms (2 ms), a
  morph 0.5 ms, a merge 0.6 ms; 32 surfaces moving at once 14 to 16 ms (43 ms in Firefox, its copy cost, D-74). One frame
  request per frame, 0 uploads, 1 context, 1 program, 35 document listeners with 1 or 40 surfaces; 0 frames, renders, and
  passes when idle.
- **Size:** engine lazy chunk 13719 to 21242 B (Brotli, +7.5 KB), optics and shape +214 B, backend +238 B, glass lite
  CSS +224 B; entry chunks, core, and standard CSS unchanged.
- **Deferred (P2):**
  - Loading motion as its own chunk, and the cost of measuring many moving surfaces (resolved in Phase 09, D-83, D-85).
  - `data-glass-id` (identity across elements) and materialize transitions (not built, resolved in Phase 11, D-97).
  - Labels outside a morphing shape (choreography of content; resolved in Phase 11, D-97).
  - Author styles written to `translate` or `scale` while the engine moves the element, and `transition: all` on a moved
    element (resolved in Phase 08, D-82; the writes were in fact lost, not only overwritten until rest).
  - Optical response to velocity, inertia scrolling, and multi-touch gestures (not planned).
  - The device-class part of quality gate G3 (Phases 09 and 13); Safari and real devices (Phase 13).

### D-80 Accessibility and responsive foundation (Proposed, Phase 08; refines D-27, D-61, D-66)

- **Where:** contracts in `docs/spec/ACCESSIBILITY.md`; CSS in `@abgin/css` (`base.css`, the button, `utilities.css`); script
  utilities in `@abgin/ui` (`focus`, `keyboard`, `direction`, `announce`), side-effect free, on their own entry points,
  without a dependency on glass. Components use them in Phases 10 and 11; no component behavior is implemented here.
- **Focus:** the two-tone indicator applies to every focusable element. Native dialogs and popovers provide modality, so
  there is no focus trap. Roving focus keeps exactly one Tab stop through insertions, removals, and disabled items.
- **Direction sign by attribute:** `--ab-direction-sign` is resolved from `[dir]` and inheritance; `:dir()` is used for
  `dir="auto"` and `<bdi>` only. Found with the Vite build of the accessibility page: Vite's default target makes Lightning CSS
  replace `:dir(rtl)` with a list of languages, so `dir="rtl"` with an English `lang` had the LTR sign (in all three
  browsers). `mirror-rtl` uses the sign instead of `:dir()`.
- **Reflow:** `max-inline-size: 100%` on the button; long words break by default (`overflow-wrap: break-word` on the root),
  in label elements inside a control, and for bare labels in viewports and query containers below 30rem. `anywhere` is not
  used everywhere, because it would let table columns and flex rows shrink labels to single letters.
- **States:** `aria-pressed="true"` has a ring (a pseudo-element, so it shows over a GPU layer); disabled controls use
  `GrayText` at full opacity in forced colors; with reduced motion the CSS press response keeps its color and drops its
  movement.
- **Not added:** a `data-contrast` attribute (`prefers-contrast` is supported by every engine), a focus trap, responsive
  modifier classes (D-26, Phase 12), and automatic breakpoint classes.
- **Measured (Brotli):** standard CSS 2575 to 2997 B; the accessibility utilities of `@abgin/ui` 2376 B with the shared
  runtime; core, loader entry, and standard-only isolation unchanged.

### D-81 Layout changes anywhere on the page (Proposed, Phase 08; extends D-73)

- **Defect:** D-73 observes changes of a surface, a source, and their ancestors. A surface also moves when something else
  changes: inserted or removed content, text, a sibling's class or size, an `aria-*` or `hidden` attribute, a checkbox, focus,
  a loaded image, a disclosure, or a transition elsewhere. Its layer moved with it and kept the part of the source it was
  drawn with: 20 of 24 measured causes were wrong in all three browsers, 40 to 440 px off, until something else re-measured it.
  A surface pushed off its source kept its GPU layer, an opaque element inserted between source and surface was ignored,
  and a keyframe animation of the surface itself kept a stale layer (up to 46 px).
- **Decision:** every measurement records the box of the surface and of its source's media. After any change, the engine
  compares these boxes with the current ones (relative to the source for drawn surfaces, so scrolling does not count); only
  a surface that moved becomes stale (D-73). The comparison requests no frame; a surface that did not move costs one
  rectangle.
- **Triggers:** every mutation in an observed root (the one MutationObserver, now without an attribute filter and with
  text changes), `load`, `toggle`, `input`, `change`, `focusin`, `focusout`, `pointerover`, and loaded fonts. Compared at
  once, before the next paint, at most 4 times in 16 ms; more changes wait for a timer or the next pass.
- **Animations elsewhere:** while a transition or keyframe animation that can move other elements runs, surfaces that are
  drawn are compared in every frame and redrawn in the same frame, so they stay on the GPU. After 30 frames without a move the
  engine stops following; the end of the animation compares once more. Animations that move only their own element
  (`transform`, `opacity`, and similar) are not followed, so an endless spinner costs nothing.
- **Cover:** an element that is inserted, shown, or restyled over a drawn surface makes it classified again, and the element
  that hid a source from a surface is remembered, so its removal, hiding, or move brings the layer back.
- **Own keyframe animations** that move the surface show the CSS material while they run (`geometry-animating`), as
  transitions do.
- **Still not observable:** CSSOM rule edits and Web Animations from script (`refresh()`), and a cover that changes by a
  state of another element without a mutation.
- **Evidence:** `tests/browser/glass-layout.e2e.ts`: 24 causes in every painted frame; 0 wrong and 0 stale frames in the final
  run in all three browsers (the test allows 2 for an image's `load` event and 1 for hover); `reports/phase-08/layout-evidence-*.json`.
  Unrelated changes: 0 frames, 0 passes (the Phase 03 guarantee, test unchanged).
- **Measured (one worker):** an unrelated change costs 0.1 to 0.2 ms with 1 to 32 drawn surfaces (Chrome, Edge), below the 1 ms
  clock resolution in Firefox; following a transition that moves 1, 8, and 32 surfaces takes 0.7, 2.7, and 11 to 14 ms per pass
  (Firefox 3 and 17 ms for 1 and 8), 0 uploads, 0 frames afterwards. Five more document listeners (40). Engine lazy chunk 21242
  to 22893 B (Brotli, with D-82).

### D-82 Ownership of `translate` and `scale` (Proposed, Phase 08; resolves a deferred item of D-79)

- **Defect:** a value the application wrote to an element's inline `translate` or `scale` during motion was replaced in the next
  frame, and at rest the value from before the motion was restored: the application's write was lost.
- **Decision:** the engine remembers what it wrote. A different inline value is the author's: it becomes the base at once and is
  what remains at rest, also when the style attribute is rewritten by a framework; a class change of the element reads the
  base again.
- **Conflicts:** a running transition of `translate`, `scale`, or `all`, or a keyframe animation of the two, is the author's
  motion. The engine applies its target at once, draws nothing until the transition ends, reports
  `MotionInfo.conflict`, and warns once per element. `!important` values are left alone. No animation composition is built.
- **Also found:** reduced motion turned on during a merge left the merge running; it now ends on its target, as everything
  else did.

### D-83 Cost of moving and drawing many surfaces (Proposed, Phase 09; refines D-74, D-75, D-81)

- **Measured first:** a CPU profile of 32 surfaces that follow a layout transition (Chrome): 44 % `elementsFromPoint` (nine per
  surface, 8 to 23 microseconds each, more with more layers on the page), 17 % reading what lies between surface and
  source, 10 % drawing, the rest styles, tokens, and anchors. In Firefox 90 % of the pass was drawing: one readback of the
  drawing buffer per surface, 1 to 2 ms each.
- **Read once per pass:** the paint of elements under the surfaces, scroll anchors, scales, the box, style, and drawn image of
  a source's media, and media queries are read once per pass, however many surfaces and samples share them. Containment
  uses the native `contains()`. Optical tokens are parsed only when their text changed. Same results.
- **Written only when changed:** the layer's inline position, the note of the engine's own `style` writes (an author's write
  forgets the note, so a later return to the engine's value still counts), and the claim of `position` (from the measured
  style instead of a style read between writes).
- **Samples of moving surfaces:** a drawn surface that only moved, in consecutive passes, takes three new samples instead of
  nine and uses the others for at most three passes, 64 ms, and half a grid cell of movement over the source
  (RENDERING_STRATEGY.md section 4, rule 10). A sample that is not the same source takes all nine at once; at rest all nine
  are taken once more. A cover over a whole row or column of samples is found in the same pass, a cover over one sample
  at most two passes later. Not used for any change other than the movement, nor for the region of the source.
- **One copy per batch:** the surfaces of a render are drawn side by side (at most 2048 x 2048 device px) and copied through
  one detached 2D canvas. Measured for 32 layers of 120 x 48 px with a trivial shader: one copy per surface 0.65 ms (Chrome)
  and 23 ms (Firefox); copying every layer from one WebGL buffer 0.13 and 35 to 51 ms; through the 2D copy 0.16 and 2.5 ms;
  `transferToImageBitmap` 0.13 and 2.9 ms. The 2D copy needs no `OffscreenCanvas` and is close to the best in both. One
  surface is copied directly. Pixels are the same (test: at most 2 of 255, mean below 0.05).
- **Adaptation:** the result for a shape is reused while the cells, tokens, colors, and label under it are the same.
- **Still images** are uploaded at the mipmap level that keeps at least 1.25 texels per device pixel, and again if they are shown
  larger. Surfaces that move or scale never change that level (it depends on the media and the pixel ratio only), so
  geometry changes upload nothing, as before.
- **While idle** the copy, the downscaling canvas, and a drawing buffer above 1 megapixel are released after 2 s.
- **Not changed:** the one synchronous readback of new static content (D-75). It costs less with smaller textures; the
  alternative is a visible change of the material one frame after the first.
- **Evaluated, not done:**
  - *Deferring the comparison of places to a frame* would avoid layout forced in the application's microtask but request a
    frame for every unrelated change; the guarantee of 0 frames (Phase 03) is worth more than the measured cost.
  - *A light measurement without tokens for surfaces that only moved:* tokens are 9 % of a pass, and a container query that
    moved the surface may have changed them.
  - *Fewer sample points:* a cover between fewer points would not be found at all.
  - *Reading the drawing buffer asynchronously:* layers would be a frame late.
  - *Group layers:* they are placed by measuring their containing block (one layout per group and pass); no measurement shows
    a need.
- **Measured** (`reports/phase-09/benchmarks.md`, five alternating runs of Phase 08 and Phase 09 per browser, pass CPU time,
  medians): 32 surfaces that follow a layout transition 12.7 to 4.0 ms (Chrome), 12.1 to 3.8 (Edge), 35.1 to 8.0 (Firefox);
  inserted or removed content in every frame 10.7 to 6.4, 10.2 to 5.8, 48.0 to 9.0; engine motion of all 16.6 to 7.5, 16.1 to
  7.0, 39.9 to 8.2; presses of all 1.4 to 0.5, 1.5 to 0.5, 25.6 to 4.0; a 1280 x 720 canvas under 32 surfaces, render 1.4 to 0.3,
  1.5 to 0.3, 31.6 to 8.4. Firefox follows a layout transition of 32 surfaces at 120 instead of 30 frames per second. One
  surface: 0.66 to 0.51 ms (Chrome), no difference shown in Firefox. A 12 megapixel image shown 1200 px wide: upload 72 to 22 ms
  and readback 24 to 9 ms in Chrome, both together 43 to 29 ms in Firefox, texture 64 to 16 MB. Unrelated changes, idle scenes,
  initialization, and heap: no difference shown (0 frames and 0 renders when idle in both).
- **Higher:** the time to the first drawn frame with one surface in Edge, 202 to 219 ms, and with eight over a canvas 44 to 47
  to 48 ms in Chrome and Edge; 25 alternating starts in a separate check showed no difference (48.5 and 47.6 ms). The benchmark
  loads unbundled modules, motion's now within the measured time. Rendering one surface occasionally costs 0.03 to 0.05 ms
  more (fence and flush). The drawing buffer holds several surfaces (256 to 512 px per side with 32 buttons).

### D-84 Adaptive quality of `auto` (Proposed, Phase 09; resolves the deferred part of D-75)

- **Decision:** RENDERING_STRATEGY.md section 6. Explicit qualities are never changed. `auto` starts as `balanced` on every
  device; the level is lowered by the measured cost of drawing only, one step at a time (`balanced`, `economy`, `lite`), after
  about a second of sustained overload, and raised again after 10 s, with the wait doubled whenever that fails.
- **No static classification** by pixel ratio, viewport, cores, memory, browser, or renderer name, and no benchmark at start:
  none of them says what a scene costs, and a wrong guess would lower quality where nothing is slow. This replaces the static
  budget planned in Phase 00. A device that is too slow shows `balanced` for about a second before it adapts.
- **`economy` is resolution, not another material:** the same shader, tokens, and legibility floor with fewer pixels, so
  presets keep their look. It does not exist at a pixel ratio of 1, where it would be visibly soft.
- **The engine's own cost only:** late frames alone never lower the level (the application may be slow, the display may run at
  30 Hz). GPU load is seen as renders that stay unfinished for three frames, through fences that are read without waiting.
- **No loop:** samples come from frames that are drawn anyway; one timer exists only while a lowered level waits.
- **Opt-in per backend:** `RenderBackend.backlog()`; the diagnostic backend and test harnesses without it never adapt.
- **Public:** `GlassStats.adaptive` (`level`, `changes`, `reason`); surfaces report `adaptive-lite`.
- **Evidence:** `packages/glass/tests/governor.spec.ts` (16 tests of the policy with chosen times) and three browser tests with
  a backend that is made slow: sustained overload lowers `auto` surfaces only, short overload and slow single draws do not,
  layers show the current source at every level, focus and clicks work, one recovery after the cooldown without oscillation,
  half resolution at a pixel ratio of 2.
- **Limits (P2):** as listed in RENDERING_STRATEGY.md; thresholds need real devices (Phase 13). Nothing adapts the tier of
  single surfaces by role or area.

### D-85 Motion as its own chunk (Proposed, Phase 09; resolves a deferred item of D-79)

- **Decision:** the motion scene, springs in motion, and gestures are imported dynamically (`motion-loader.ts`), together with
  the backend when a surface has motion enabled, and at most one second is waited for them. The engine keeps the motion tokens
  (it needs to know whether a surface has motion). No package and no public API changed; `controller.motion` waits for the
  chunk where it must.
- **Measured (Brotli):** engine 19787 B and motion 6091 B, in Phase 08 22893 B together; optics and
  shapes 2476 B (2417), WebGL 2 backend 10982 B (10041), loader entry 2660 B (2651), loader and descriptor 2762 B
  (2753). Everything a page with motion loads: 42098 B (38104); the growth is the split, the governor, the atlas, and the
  reuse of samples.
- **Trade-off:** a page with motion loads about 0.9 KB more in one more request, in parallel with the backend; a page without
  motion loads 6 KB less. Splitting further (shapes and groups, drag) was not done: the parts are needed by most surfaces or
  too small for a request of their own.
- **Failure:** without the chunk glass is complete and nothing moves (tested).

### D-86 Class discovery and modular CSS (Proposed, Phase 09; refines BUILD_AND_DISTRIBUTION.md section 4)

- **Decision:** `@abgin/css/select` (build scripts only, no dependencies, 1 module) and `classes.json`, generated from the
  stylesheets. Text of any language is scanned for tokens; the unit of selection is the component.
- **Component, not modifier:** removing single modifiers saves little (the whole button is 786 B) and breaks modifiers that are
  assembled at runtime. This replaces the plan to generate matched modifiers only.
- **Nothing is missing silently:** `include` throws for names that do not exist; assembled and unknown names are reported; and
  `checkMarkup()` compares rendered pages with the final stylesheet.
- **Not built:** a command-line tool, file access, framework integrations (Phase 12), and removal inside a component.
- **Evidence:** 25 unit tests with sources in HTML, Blade, Livewire, Django, JavaScript, TypeScript, JSX, TSX, and Vue, a
  manifest with invented components, the real stylesheets bundled from a selection (every class defined, tokens once, layer
  order kept), and the prefix.

### D-87 Size budgets (Proposed, Phase 09; resolves the size part of D-39)

- **Decision:** 19 measures with a budget and an accepted size in `tests/size/budgets.json`. `pnpm run size` (part of `verify` and
  CI) fails over the budget, above the accepted size by more than the larger of 2 % and 200 B, for a measure without a budget,
  and for a budget without a measure. `--accept` is a committed, reviewed change and refuses sizes over their budget.
- **Where the numbers come from:** the measured sizes of Phase 09 plus 8 to 15 % (about 300 B for small artifacts). The Phase 00 estimates for the
  loader and the engine were never met and are replaced (QUALITY_STRATEGY.md).
- **Also checked:** motion and backends are chunks of their own; unused exports are removed (`core-root`, `ui-single`); modules
  are counted only if something of them is left after tree shaking.
- **Phase 10** adds measures with every component; the totals for standard CSS are then changed deliberately.

### D-88 Component registry (Proposed, Phase 10)

- **Decision:** every component has a metadata file next to its stylesheet (base class, parts, modifier families, native element, surfaces).
  It is the only list of its classes. The build validates it against the vocabularies of COMPONENT_STANDARD.md, generates the repeated
  rules (colors, sizes, floors) where comments in the stylesheets ask for them, fails when stylesheet and metadata disagree, and publishes
  `components.json` besides `classes.json` and `surfaces.json`. The playground, the size fixtures, and the tests read it.
- **Why not a preprocessor or a template language:** the sources stay plain CSS that Stylelint and Prettier read; there are four markers.
- **Found:** `field-error`, approved with the catalog, is a part whose name is a reserved color word. The field has no colors, so it is
  kept as the single exception, listed in the validator; renaming an approved class was not an option.
- **Prefix:** `:nth-child(1 of .x)` was not rewritten by `prefixCss()`, and not seen by the class check; both follow it now.

### D-89 Colors as text, and text on glass (Proposed, Phase 10)

- **Problem:** variants and links use semantic colors as text. A fill is chosen for the color on it; light's warning has 1.8:1 as text, and
  a hard-coded second palette would not follow subtree overrides or custom colors.
- **Decision:** components compute text as `color-mix(in oklab, <text color> share, <color>)` with a share the build derives per theme and role
  (DESIGN_TOKENS.md). A custom color of an application uses the share of the role it overrides, so the application checks it.
- **On glass:** a floor for all text would be 0.95 (light) and 0.97 (dark). Surfaces with text of any kind hold their label to 8:1 instead
  (`--ab-material-text-contrast`), which needs 0.72 and 0.87, and in glass regions shares, muted text, and control borders grow until they keep
  4.5:1 and 3:1 at that floor. Soft and outline buttons have a floor of their own (0.85, 0.92), hovered included.
- **Measured:** every text of the sheets in both themes on three base colors, hovered; every variant and color on glass over black and white in three
  presets; all text of a glass card; and the GPU material over black and white in both themes (worst pixel at least 4.4:1 against 4.5:1
  targets, the tolerance of earlier phases).
- **Standard is untouched:** with the glass weight 0 every formula computes the standard value. The sheets are compared element by element with
  and without the glass CSS. New glass formulas mix in oklab: Chrome drops the hue of a low-chroma color that is mixed with `transparent` in oklch.

### D-90 Components as surfaces (Proposed, Phase 10)

- **Decision:** controls are surfaces, content is not (D-17). Cards opt in with `data-surface`. Native controls have `"layer": false` in the
  manifest (a new optional field) and a CSS material without a filter (toggles have one). Ghost and link buttons have `backdrop-filter: none`, which the
  engine already reads as "no material".
- **Engine:** the controller and the loader ignore containers and `"layer": false` entries, and elements that cannot host a layer
  (`input`, `select`, `textarea`, `progress`, `meter`, `img`, `video`, `canvas`, `iframe`, `object`, `embed`). Before,
  `<input class="btn">` kept its CSS material but was reported as drawn, with a layer that has no box, and the engine's motion attribute took
  its CSS press response away (measured on the Phase 09 code). Pages without a control or an explicit surface do
  not load the engine, and a table or a form registers nothing.
- **Unchanged:** an explicit role, also `container`, is registered as before.

### D-91 Standard component patterns (Proposed, Phase 10)

- **Native elements** carry every behavior; the 19 components need no JavaScript. Marks are drawn with pseudo-elements of the inputs (`appearance:
  none`); in forced colors checkboxes, radios, ranges, and the chevron return to the system's own, and the toggle uses system colors.
- **One control scale** (DESIGN_TOKENS.md) and inherited sizes for fields and groups.
- **Selection controls, ranges, progress, and links default to primary;** the state must be visible without a modifier.
- **Invalid** follows `aria-invalid` and `:user-invalid`; `:invalid` would mark fields before the user has typed.
- **Disabled fields keep their contrast** (muted text on a filled field) because their values are read; disabled buttons and checks are faded.
- **Badges are inline blocks that break long words only where they must:** `overflow-wrap: anywhere` would let table columns cut them to letters.
- **Groups** ignore children without `join-item`; corners use `:nth-child(1 of .join-item)`.
- **P2 of earlier phases:** elliptical corners and squircles without `corner-shape` are needed by no core component (closed, not planned);
  labels outside a morphing shape move to the overlays that morph (Phase 11); a bare button label in a narrow column of a wide page is
  documented with its remedy (a `<span>`); overflowing text under surfaces is prevented by the components (no component lets its text leave its box, tested
  at 320 px and 200 %); style recalculation of glass controls and theme changes: buttons no longer compute the tokens of bars and overlays, and text tokens that
  are the same in all themes are constants, so 19 components and text on glass cost nothing measurable (benchmarks against Phase 09: no difference shown).

### D-92 Evidence for components (Proposed, Phase 10)

- **Visual regression:** pictures of four sheets in six configurations, compared in Chrome and Firefox on Windows. A cross-platform picture would
  need bundled fonts and one renderer, which is neither the product nor this phase; CI compares computed values instead.
  At most 30 pixels of a sheet may differ. Reviewing the first pictures found radio buttons drawn as checked: a group without a choice matches
  `:indeterminate`. The first tolerance, 0.2 % of the sheet, would not have seen the correction; hence a number, not a share.
- **Computed values** are the larger part: equality with and without glass CSS, independent stylesheets, the prefix, mirrored geometry, contrast,
  targets, and that every modifier changes something.
- **Sizes:** five budgets were raised by name (QUALITY_STRATEGY.md), 28 added. Class discovery selects 6.8 KB for a form page and 5.5 KB for a dashboard
  of the 9.5 KB of complete standard CSS.

### D-93 Overlay sessions (Proposed, Phase 11)

- **The platform does the overlays:** `<dialog>` for modals and modal drawers, the Popover API for the rest. Order of layers, modality, focus
  containment, Escape, light dismiss, and most of the focus return are the browser's; nothing imitates them, and there is no manager or registry
  of layers. Modal dialogs and popovers stay two things.
- **One tracker per root** (`@abgin/ui/overlay`, a document, a shadow root, or an element) notices popovers and dialogs that open and close, however
  they do, with delegated listeners, and gives each open one a session with a lifecycle scope. Behaviors (`dropdown`, `popover`, `modal`, `drawer`)
  mount once on the root and serve overlays that are inserted later. One `MutationObserver` runs while something is open, none otherwise.
- **Focus** is returned by a session only where the platform does not: the overlay or what opened it was removed, or it was inside another popover
  (the platform restores focus for the outermost popover only). It is never taken back from where the user moved it.
- **Replaced and removed buttons:** a replacement with the same target becomes the opener (position, `aria-expanded`, focus return). Without one a
  popover closes; a modal does not, it has its own way out.
- **Scroll locking is CSS** (`:root:has(.modal:modal)`): nothing to undo, whatever happens to the dialog. The room of a scrollbar is kept with
  `scrollbar-gutter`; the script only says whether there is one (`--ab-scroll-gutter`).
- **Not modal drawer:** a `.drawer` with `popover`. The catalog's `<dialog>` is the modal one.
- **Toasts** are elements of a queue, not overlays with sessions. Their region is in the topmost modal dialog, because the page behind is inert; two
  live regions (polite, assertive) exist before the first message.
- **`@abgin/ui/auto`** (the auto-initialization of ARCHITECTURE.md section 6.2) scans for component classes and imports a behavior the first time
  one is found. Optional; nothing mounts by importing a module.
- **Evidence:** `overlays.e2e.ts`, `dialogs.e2e.ts`, `toast.e2e.ts`, with listeners and observers counted before and after.

### D-94 Placement of panels (Proposed, Phase 11)

- **CSS anchor positioning** where the browser has it (measured in Chrome 158, Edge 158, and Firefox 159): `position-area` with the popover's invoker as the
  anchor, `data-placement="<side> <align>"` in logical terms of the panel's direction, flips, and a last attempt that limits the height. Panels
  follow scrolling and direction without a script.
- **A script does the same** (`@abgin/ui/position`) where it has not, with the same attribute and the same gap; both are tested against the same
  table of 12 placements in both directions.
- **Firefox 159 misplaces a panel in a part of the page with another direction** (measured: mirrored away from its anchor, often out of the viewport).
  The script measures once whether the browser does (two hidden boxes) and positions such panels itself; without the script they are centered.
- Not used: anchor-based insets in transitions (they do not transition reliably), and the `interestfor` attribute (not in Firefox 159).

### D-95 Navigation and overlay components (Proposed, Phase 11; extends D-88 and D-91)

- **Catalog:** the 12 components of COMPONENT_STANDARD.md section 13 with its classes and parts. Added, and listed there: `navbar-toggle` (the button
  of a collapsed list), `tabs-indicator`, `toast-region`, and `toast-body` (created by scripts), and the modifiers `navbar-floating`,
  `navbar-sticky`, `drawer-end`, and `drawer-block-end`. `navbar-link` is a part although `link` is a reserved word, as `field-error` is.
- **Metadata** gained `classes` (a class outside the base, `tab`), `javascript` and `module` (a test compares them with the catalog), and `requires`
  (class selection adds the button to the toast, whose script creates buttons).
- **Navbar:** a size container; a list with `popover` becomes a panel below 40rem, with a button and without a script. No router, no state.
- **Tabs:** the state is in the document and may be changed by anyone; the behavior keeps it consistent and sends one event per selection. The mark
  is one element, placed with measured logical distances, because anchor-based insets do not transition.
- **Menus** of links are lists. `role="menu"` is for commands, only in dropdowns, and has its keys from the script.
- **Modal** shrinks to its box, so that `closedby="any"` (the browser's light dismiss) works; `modal-box` is the surface.
- **Toolbar and navbar sizes** reach the controls inside through the private control tokens, as fields and groups do.
- **Breadcrumbs and pagination** have no script and no data logic.
- **Phase 10 correction:** `card-media` as the first child lost its corners under an engine layer, which is inserted as the first child; layout
  selectors now allow for the layer (a test compares every box with and without layers).

### D-96 Surfaces that can scroll (Proposed, Phase 11; refines D-54 and D-61)

- **Problem:** panels are scroll containers (`overflow: auto`). The layer is a child of its surface: it would scroll away with the content, and its
  pad alone makes scrollable overflow.
- **Decision:** a surface with something to scroll keeps the CSS material (`surface-scrolls`), and is checked again when its content changes. A drawn
  surface that could scroll and whose content fits carries `data-abgin-fits` while it is drawn, for which glass CSS has `overflow: clip`.
- **Behind a modal dialog** the page is inert, and hit testing sees nothing of it. A drawn surface keeps its classification while the dialog is
  open, as long as it is measured to lie over its source; before, it fell back to CSS and came back. Nothing new is drawn meanwhile.
- **Groups** (D-76) accept a group element that is a registered surface declared as a container (`.toolbar[data-surface="container"]`).

### D-97 Motion of components on the engine (Proposed, Phase 11; resolves deferred items of D-76 and D-79)

- **`@abgin/glass/components`**, optional, 1.2 KB: reads what behaviors do (`abgin:select`, `beforetoggle`) and moves what the engine draws: the mark of
  tabs from the previous to the selected tab, and panels with `data-glass-morph` out of their origin shape and back. It starts from real geometry, writes
  no state, no focus, and no ARIA, and does nothing where the engine draws nothing, with reduced motion, or for the first surface of a page (while the
  backend starts). CSS springs move components everywhere else.
- **What the engine draws of overlays:** a panel in the top layer is fixed, so only a fixed source moves with it; modals, drawers, sticky bars, and
  everything over content keep the CSS material. This is the rule of D-54, not an exception.
- **Labels outside a morphing shape** (deferred by D-79): the content of an expanding panel appears where its shape already is. Closed.
- **`data-glass-id` and materialize transitions** (deferred by D-76 and D-79): no component needs a shape shared by two elements. A tab mark is one
  element, a panel grows from its own origin shape. Not built; the attribute stays reserved. Reconsidered with Phase 12, if frameworks replace
  elements that should look like one.
- **Not built:** drag to dismiss, swipe, shared element transitions between a button and its panel.

### D-98 Evidence for navigation and overlays (Proposed, Phase 11)

- **Behaviors** are tested in Chrome, Edge, and Firefox with real keys and pointers: `navigation.e2e.ts`, `overlays.e2e.ts`, `dialogs.e2e.ts`,
  `toast.e2e.ts`; on glass and with the engine: `overlays-glass.e2e.ts`; as an application, built for production: `app-page.e2e.ts`. Placement is tested
  with the browser's anchors and with the script, against the same table.
- **Defects the tests found, all corrected:** the mark of tabs lost its movement and was rounded to pixels; focus was lost after Escape in a submenu;
  the script reset the scroll position of its panel and ignored the prefix; panels were misplaced in Firefox where directions are mixed; a dialog
  removed while it opened left a style on the page; one-letter brands were smaller than a target.
- **Sheets and checks of Phase 10** (contrast, mirrored boxes, independent stylesheets, modifiers, focus, targets, forced colors, reduced motion,
  overflow, axe, pictures) include two more sheets. The Phase 10 pictures are unchanged.
- **Sizes:** four budgets were raised by name (QUALITY_STRATEGY.md), 33 measures added. The check fails if a behavior contains a module it does not need.
- **Not shown by this evidence:** assistive technology, Safari, touch devices, and the on-screen keyboard (Phase 13).

## Phase 12

### D-99 Automatic mounting follows class changes; `refresh()` (Proposed, Phase 12; refines D-93)

- **Class changes are observed.** `@abgin/ui/auto` observes `class` attributes as well as insertions and removals: an element in the page
  that gains a component class is mounted, one that loses it is released (the limitation the Phase 11 review recorded). Other class changes of
  a mounted element change nothing. One observer per root; each mutation tests the changed element only, never the whole document.
- **`refresh(node?)`** is for what no observer sees: a shadow root, and a component whose inner parts a framework replaced (the tab list of
  mounted tabs). It releases what left the page or lost its class, mounts the components inside `node` anew, and mounts what is new. Each
  component stays mounted once, however often it is called; after the scope is disposed it does nothing.
- **Not needed for** insertions, removals, class changes, Livewire morphs that keep a component's parts (the tabs behavior follows them),
  `wire:navigate`, Turbo, and framework re-renders.
- **Alternatives:** a per-framework hook API (rejected: the observer already sees what the hooks would report); only `refresh()` (rejected:
  a class added by a framework would need a call).

### D-100 The standalone package `abgin` (Proposed, Phase 12; refines BUILD_AND_DISTRIBUTION.md sections 7 and 9)

- **Contents:** `dist/abgin.js`, a browser-ready ES module (7.5 KB minified, 2.8 KB Brotli) with the lifecycle, the configuration, and
  automatic mounting; each behavior, the toaster, and the glass part are lazy chunks next to it (`dist/chunks/`). Minified copies of every
  @abgin/css style sheet (`dist/css/`), each with the complete layer order statement (Lightning CSS shortens it otherwise). `dist/manifest.json`
  lists every file with its sizes and SHA-256 digest and every chunk with its modules. Every file starts with the version and license.
- **Importing does nothing.** `start(options)` starts what the page contains (`ready`, `refresh()`, `toaster()`, `stop()`); a second call for
  the same root returns the running instance. `start({ glass: true })` loads the glass chunk (the loader, the WebGL 2 descriptor, component
  motion), which imports the engine only where the load conditions of section 8.2 hold.
- **One entry instead of `abgin.standard.js`.** The entry contains no glass module and imports none statically; a page that does not ask for
  glass never requests its chunk (consumer smoke test). A second, standard-only entry would add a file without removing a byte from a
  standard page. The build fails if the entry contains a glass module or imports a chunk statically.
- **Bundled, not dependent:** the packages it contains are build inputs (devDependencies); the published package has no dependencies, so it
  cannot load a second copy of `@abgin/core`. Changed by D-145: the package now depends on the others, and `abgin.js` alone is a bundle.
- **The entry also exports the shared modules to its chunks** under short internal names (`preserveEntrySignatures: "allow-extension"`), so a
  page loads one file before it needs a behavior. These exports are not API; the declarations list `start`, `version`, and the types only.

### D-101 Tailwind CSS 4 integration (Proposed, Phase 12; resolves D-26)

- **Plugin model:** `@import "tailwindcss"; @plugin "@abgin/tailwind";` with Tailwind's documented plugin API (`plugin.withOptions`,
  `addBase`, `addComponents`, a theme extension), verified against Tailwind 4.3.5 (peer `^4.3.5`: no other version was tested). Nothing of
  Tailwind is reimplemented; `tailwindcss` is a peer dependency of this package only.
- **What it adds:** tokens, themes, reset, and base styles as base styles; the color tokens as Tailwind colors (`bg-primary`,
  `text-base-content/70`); every component, glass, and utility rule as a Tailwind component. Tailwind emits a component's rules only when it
  finds the class in the sources, and its variants apply (`md:btn-lg`, `hover:btn-primary`, `dark:btn-accent`). Options: `components`
  (a selection; what a component requires is added), `glass` (default off), `prefix` (the same rewrite as section 5).
- **Order in the cascade.** Tailwind registers a rule under every class of its selector and sorts what it emits by property, so the order of
  @abgin/css is not kept. The build registers every rule under one class (the others are written `:not(:not(.x))`, which matches the same
  elements with the same specificity and which Tailwind does not read) and gives each rule a cascade level: the smallest levels that keep the
  outcome of every pair of rules that can style one element (`scripts/convert.ts`). A rule of a lower level is nested one cascade layer deeper
  (`@layer abgin` and `lower` layers inside Tailwind's `utilities` layer); a deeper layer loses to its parent in any order. The build of
  4.3.5 data has 803 rules on 17 levels. Tailwind's own utilities are direct rules of `utilities` and override components (`btn px-10`).
- **Rules without a class of their own** (`[data-surface="bar"] > *`) are registered under the component's base class as
  `:is(:where(.btn:not(*)), [data-surface="bar"] > *)`, which matches and weighs the same. Classes a behavior creates (`.tabs-indicator`) are
  registered under the base class too, from the list `created` of the component's JSON. Those of other components it
  writes (the `btn` that closes a gallery) are registered once more under that class, and those of a script that no
  element tells of under the function that starts it (`createToaster`). The global rules of Glass and of every style are base styles, written once. The properties
  of them that a component's own rules can set too, on one element, are registered with that component as well, so the two are
  weighed on the same levels (`neededBy` in `scripts/build.ts`); a component on its own page looks as it does among all.
- **Dynamic names are not discovered.** Names an application assembles at run time are named with Tailwind's
  `@source inline()`; the plugin does not claim to find them.
- **Evidence:** the output of all 31 components, in Tailwind's development form and its minified production form, computes the same value for
  every property of every element and pseudo-element of the component sheets as @abgin/css, in both appearances, both themes, and both
  directions, with and without the prefix, with forced colors, with reduced motion and more contrast, and at 375 px, in Chrome, Edge,
  and Firefox (`tests/browser/tailwind.e2e.ts`). With the levels removed the test
  fails. Tailwind's preflight is not part of that comparison; its root styles take precedence over Abgin's base styles, with Abgin's font (the plugin gives Tailwind `font-sans`; tested).

### D-102 No React or Vue adapter, no server-side component package (Proposed, Phase 12; resolves D-35 and D-37)

- **React and Vue:** markup with classes and one effect at the root (`start()`, and `stop()` on cleanup) is the
  integration; elements that the framework adds, changes, or removes are followed by the observer. The examples test server rendering,
  hydration without warnings, React Strict Mode (the effect runs twice; behaviors are mounted once), and components that mount and unmount
  repeatedly. An adapter would wrap ten lines or duplicate 31 components; neither adds value. `@abgin/react` and `@abgin/vue` are not created.
- **Blade components and Django template tags:** not created. Components are classes on native elements, which a template writes directly; a
  package would rename them. Laravel needs no package beyond npm's; Django needs none at all (the built files are static files).
- **Reconsider** if an application shows a framework pattern the observer cannot follow.

### D-103 Distribution metadata (Proposed, Phase 12)

- **Packages:** `abgin`, `@abgin/core`, `@abgin/css`, `@abgin/ui`, `@abgin/glass`, `@abgin/tailwind`, all version 0.1.0, ESM only, with
  `exports`, types, `sideEffects` (CSS only), source maps, README, and LICENSE. `src` is published with the unbundled packages so their source
  maps resolve; `abgin` publishes its bundled files only. `tools/consumers.ts` fails if a package would publish tests, scripts, or
  configuration.
- **Publication guard:** all six manifests retain `private: true`. Packing is available locally. Removing the guard
  requires G5 approval and separate maintainer authorization.
- **License:** MIT (D-42). The LICENSE files name "The Abgin contributors" as the copyright holder; the maintainer may name a person or
  organization before the first release.
- **Names:** on 2026-11-26 `registry.npmjs.org` returned 404 for every package name, and for `@abgin/react` and `@abgin/vue`. Registration of
  the scope remains unverified (D-40).

### D-104 Evidence for integration and distribution (Proposed, Phase 12)

- **Packed packages:** every package is packed with pnpm (which resolves workspace ranges), compared with `npm pack --dry-run`, checked with
  publint and arethetypeswrong, and installed with npm from its tarball into copies of the examples in a temporary directory outside the
  workspace (`tools/consumers.ts`); every Abgin package resolves once. Every JavaScript entry point imports in Node.js without a DOM and adds
  no global; `@abgin/tailwind` loads through `import` and `require`.
- **Examples** (`examples/`): plain HTML (CSS only, and the standalone module), Vite with TypeScript (an application), Tailwind CSS 4, React 19,
  Vue 3, Laravel 13 with Livewire 4, and Django 6.1. Each is built from the tarballs and tested in Chrome, Edge, and Firefox
  (`tests/consumers/`): keyboard, focus return, dropdowns, modals, tabs, toasts, inserted and morphed content, page swaps, server-side
  validation, and right to left.
- **Scope:** results cover the pinned integrations and local desktop browsers. Genuine Safari, assistive technology,
  physical touch devices, and a published CDN install need further verification.

### D-105 The vivid material (Accepted, 2026-12-03)

- **Problem:** in the `lite` tier, glass that carries text is nearly opaque, because its floor holds labels to 8:1 over a black or white
  backdrop (D-89). Glass bars look solid, unlike iOS 26 and 27.
- **Decision:** an opt-in preset, `data-material="vivid"`, whose filter ends with `brightness()` and `contrast()` that narrow the backdrop
  to a known range of grays. Its floors are derived over that range at build time (`NARROW_PRESETS` in the build), and on it labels, muted
  text, and control borders use the full text color, so the floor for text of any kind targets 4.5:1 instead of 8:1. Semantic text gets the
  share of the text color it needs there. Every guarantee of D-58 and D-89 holds; only the backdrop assumption is narrower, and the filter
  makes it true. The other presets keep their floors (D-75 is unchanged for them).
- **Chosen by the maintainer** over keeping `lite` glass opaque and over lowering the floor for every preset.

### D-106 The sheet (Accepted, 2026-12-03)

- **Problem:** a `drawer-block-end` is a panel at the bottom edge. iOS sheets float inset from the display corners at half
  height, grow to full height when pulled up, and close when pulled down, and the maintainer wants an iPhone feel.
- **Decision:** an opt-in `sheet` component on `<dialog>`, with a grabber, a header, and a scrolling body. `sheet-medium` is the half
  height and `sheet-expanded` the full one. The drag is an optional behavior, `@abgin/ui/sheet`; without it the sheet opens, closes,
  and scrolls natively. A floating sheet is a glass overlay; at full height it is solid. `drawer-block-end` stays the plain bottom panel.


### D-107 Default colors and written exceptions (Accepted, 2026-12-04)

- **Problem:** the standard named default colors for a few families only, and nothing said why some components have no colors
  or no sizes. A missing `toggle-success` or `alert-lg` could be a choice or a mistake, and nobody could tell which.
- **Decision:** every component with colors names its default in its metadata (`defaults.color`: a semantic role, or `none`
  for the theme's base colors). A component without the colors or without all five sizes gives a one-sentence reason
  (`exceptions`). Both are published in `components.json` and repeated in sections 2.1 and 2.8 of the standard. The unit tests
  check that the stylesheet uses the named default, that the standard matches the metadata word for word, and that every
  component either takes a family, explains why not, or is on the short list of known gaps that a coming release fills.
- **Chosen by the maintainer** as the first step of the Phase 1 plan.

### D-108 WebKit runs the component contract (Accepted, 2026-12-04)

- **Problem:** iPhone users see Abgin through WebKit, yet no test ran in WebKit (D-65). A color or size that works in Chrome
  and Firefox but not in WebKit would only show up on a phone.
- **Decision:** a `webkit` project in `playwright.config.ts` runs `contract.e2e.ts`, the test that draws every color, size,
  and variant of every component, locally and in CI. `pnpm run browsers:install` now installs WebKit too. The other browser
  tests stay on Chromium and Firefox for now.
- **What it does not mean:** Playwright's WebKit is not Safari (RENDERING_STRATEGY.md section 12). A pass here is not a
  Safari result, and releases are still checked in real Safari and on a real iPhone.
- **Part of the Phase 1 plan** the maintainer agreed to.

### D-109 One motion engine in @abgin/core (Accepted, 2026-12-04; changes D-79 "Where")

- **Problem:** the spring solver and the drag arithmetic lived in the Glass engine, so only Optical glass could move like
  iOS. In Standard and CSS Glass a toggle flipped twice restarted from rest, and nothing could follow a finger.
- **Decision:** the solver, the release speed of a pointer, the rubber band, a token reader (`readSpring`,
  `motionScale`), and one frame loop for the page (`animate`) move to `@abgin/core/motion`. The Glass engine imports
  them from there, and component scripts in `@abgin/ui` use them too, starting with `@abgin/ui/toggle`.
- **CSS stays the base.** Every component moves without a script, on the CSS springs of the same tokens. A script only
  takes over the moments that need physics (dragging, keeping speed when turned around) and hands the part back to the
  stylesheet when it comes to rest. It writes custom properties and transforms only, and loads lazily through
  `@abgin/ui/auto`.
- **Size:** each behavior that uses it has a budget in `tests/size/budgets.json` (`js-toggle`).
- **Part of the Phase 1 plan** (step 4, the Toggle pilot) the maintainer agreed to.

### D-110 Themes made from a few choices (Accepted, 2026-12-19)

- **Problem:** a custom theme could set color tokens, but the legibility floors, the text shares of colored text, and
  the glass shares were worked out by the token build for the built-in themes only. A custom primary kept the floors
  of the built-in blue, and nothing checked its contrast.
- **Decision:** `@abgin/css/theme` makes a complete light and dark theme from a few choices (three colors, grays,
  roundness, density, glass preset, motion pace) and the built-in tokens in `@abgin/css/tokens.json`. The derivation
  moves from the build script into `src/theme.ts` (`deriveTheme`), and the build uses it for the built-in themes, so
  both always measure the same way. The color math moves to `src/color.ts` with it.
- **Glass reads every share from the theme.** The glass and vivid rules used to write a share into the rule when both
  built-in themes had the same value, which a custom theme couldn't change. They now always read
  `--ab-private-ink-<role>-base`, `-glass`, and the vivid shares, which every theme block declares.
- **Colors:** in light a picked color stays as it is unless its text can't reach 4.5:1; in dark, colors darker than
  72% lightness are lifted to it, as the built-in dark colors are. The text on a color is the light or dark one that
  reads. The focus ring takes the primary hue at 9:1 against its halo.
- **Output:** without a name the CSS takes the place of the built-in themes and lists only what differs from them; with
  a name it is a complete pair of themes: `<name>` follows the device, `<name>-light` and `<name>-dark` hold a mode
  (changed 2026-12-23, as the ready-made themes and theme files do). The theme builder page in the examples shows the
  kit live and reports every check.
- **Part of the Phase 2 plan** (step 2, the theme builder) the maintainer agreed to.

### D-111 Starters and a create command (Accepted, 2026-12-19; adds a package to ARCHITECTURE.md section 3)

- **Problem:** a new user had to copy files from the quick start and pick stylesheets by hand before seeing anything
  that looked like an app. The examples held good starting points (Fern, and now a dashboard and a landing page), but
  nothing turned them into a project.
- **Decision:** a new package, `@abgin/create`, so `npm create @abgin@latest my-app` writes a small Vite project from
  one of three starters (`app`, `dashboard`, `landing`) and prints the next commands. `--color` writes
  `src/theme.css` with `@abgin/css/theme` (D-110). `createApp()` does the same from code.
- **One source:** each starter is an example page in `examples/documentation`, with its own browser tests (axe in four
  looks). The package build copies the page, its script, its stylesheet, and the local modules the script imports
  into `templates/`. The Abgin stylesheets the page links become imports at the top of `src/main.ts`, because the
  Vite dev server does not resolve package names in `<link>`. The build fails if a page names a file a starter can't
  carry.
- **Node.js only:** it is the one package that runs in Node.js and never in a browser, so the boundary check lets its
  source use Node.js built-ins, and its only Abgin dependency is `@abgin/css`. It ships `templates/` beside `dist/`.
- **Versions:** a new app pins `@abgin/css`, `@abgin/core`, and `@abgin/ui` at the version of the command (they are
  released together), and Vite and TypeScript at the versions in the workspace catalog.
- **Evidence:** unit tests make every starter and compare it with its page; `tools/consumers.ts` installs the packed
  command, makes an app from each starter, installs it from the packed packages, and runs its `npm run build`.
- **Release:** the release list has eight packages. npm can't set up trusted publishing for a package that doesn't
  exist yet, so the maintainer publishes `@abgin/create` by hand once (see [releasing](RELEASING.md)).
- **Part of the Phase 2 plan** (step 3, starters and a create command) the maintainer agreed to.

### D-112 Glass letters that bend the picture (Accepted, 2026-12-19; adds the `text` surface role)

- **Problem:** display text in Glass cut a blurred copy of the page to the shape of its letters (CSS), but the letters
  had no thickness: nothing bent at their edges the way the Optical engine bends the picture at the edge of a button.
  The engine could only draw boxes with rounded corners.
- **Decision:** a fifth surface role, `text`, for letters. `display-text.json` declares `.display-text` with it. The
  engine draws such a surface in the shape of its own letters: it reads where the browser put each letter, draws the
  same letters into a canvas the size of the layer, and turns that into a signed distance field (the exact Euclidean
  transform of Felzenszwalb and Huttenlocher, with sub-pixel start values). The shader reads the field instead of its
  boxes. Backends get it as `BackendSurface.text`.
- **One letter at a time:** a single letter is centered in the room the browser gave it, so tracking, kerning, line
  breaks, and equal-width figures land where the page shows them. Scripts whose letters join (Arabic, Persian, Hebrew,
  Indic scripts) are drawn a word at a time so they keep their shapes.
- **Shape of the glass:** the bevel never goes deeper than the lower quartile of the letters' center-line depths, so
  most strokes have a flat middle that shows the picture as it is. Thickness and the largest shift shrink with the
  bevel. The gradient comes from central differences half a typical stroke apart, which fade refraction out on the
  center line of a thinner stroke instead of folding the picture there. No lens: it would magnify about the middle of
  the whole text.
- **No label:** letters are the content, so there is no legibility floor and no contrast target; the tint is the
  design fill as it is. Brightness and saturation match the CSS letters.
- **Clear, not frosted:** the CSS letters are frosted (a 0.05em blur and a 25% tint), because without bending the frost
  is what makes them read as glass. The Optical letters use a 0.015em blur and a 12% tint, so the picture reads
  through them and its bending shows. With the CSS values, the first check on a real GPU found the letters milky and the
  bending hard to see.
- **Not a box:** the `text` role gets none of the glass box rules (tokens, shape, nesting), never joins a glass group,
  and never moves like a control. A surface's own mask no longer stops the Background source check, because a mask
  cuts the layer (a child) the same way as the CSS material.
- **Cost:** the field is at most 393,216 texels and is made again only when the letters, their fonts (`loadingdone`),
  or the layer size change. A ticking clock makes one field a second. The code that reads and draws letters is a
  separate chunk (about 2.3 KB), loaded only when a page has a `text` surface.
- **Limits:** vertical writing keeps the CSS material (`text-unsupported`); so do browsers without a text-shaped
  backdrop (Firefox). A canvas lacks some font features (such as the equal-width `1` of a few fonts); where its letter
  differs, that edge shows the CSS glass.
- **Evidence:** unit tests compare the transform with a brute-force search and a circle's exact distance, and check the
  stroke depth on bars; browser tests check the layer covers only the letters, bends inward at both edges of a stroke,
  redraws new letters without uploading the picture again, and leaves vertical text and Firefox to CSS.
- **The optical example:** the documentation catalog builds against the published packages, so its optical page
  shows glass letters only after it moves to the release that has them. Its surface filter (`.navbar` today) and
  `documentation-optical.spec.ts` change with that move, as part of the website update.
- **Part of the Phase 3 plan** (Optical glass text with refraction) the maintainer agreed to.

### D-113 Design languages are packs over a surface contract (Accepted, 2026-12-19; built in ROADMAP.md phase 15)

- **Problem:** Abgin has two looks, and Glass is wired in as a switch. `--ab-private-glass` is 0 or 1, and the shared
  formulas mix "the standard value or the glass value" by that weight. A third look would need a third weight in every
  formula. Glass is also written mostly per component (28 files in `packages/css/src/glass/`), so each new look would
  repeat that work for every component.
- **Decision:** a design language is data. Components paint their surfaces only through a fixed set of tokens, the
  surface contract. A language is a pack: one CSS file that sets those tokens, and a JSON manifest. Components never
  name a language, and a pack has no component selectors.
- **The switch:** `data-design` on any element picks the language for it and everything inside it
  (`<html data-design="glass">`; `data-ab-design` with the `ab-` prefix). It replaces `data-appearance`, which is
  removed, with no alias, while the framework is still in development. `standard` and `glass` keep their names. Any
  other value is a pack the application loaded. `configure({ appearance })` becomes `configure({ design })`.
- **The contract:** each surface role (`bar`, `control`, `overlay`, `container`, `text`) has the same slots. (Built: no
  component reads a `text` slot yet; `well`, added in step 5, has `fill`, `edge`, and `shadow`. `edge` is a color;
  the border width stays the component's.)

  | Token | What it paints |
  |---|---|
  | `--ab-surface-<role>-fill` | The base color |
  | `--ab-surface-<role>-sheen` | Background layers over the fill: gloss, gradient, texture |
  | `--ab-surface-<role>-edge` | The border color and width |
  | `--ab-surface-<role>-shadow` | Outer and inner shadows at rest |
  | `--ab-surface-<role>-shadow-pressed` | Shadows while pressed or selected |
  | `--ab-surface-<role>-backdrop` | The `backdrop-filter` |
  | `--ab-surface-<role>-depth` | How high the surface sits, 0 to 5 |

- **Light and depth:** the page has one light direction, `--ab-light-angle`, which the Glass optics read too (it takes
  the place of `--ab-optics-light-angle`). A pack works its shadows out from the depth of a surface and that angle, so
  most packs set a few numbers and no shadow lists. In Standard, depth 1 to 4 are today's elevations, 0 is flat, and 5
  is the top layer.
- **Components:** a surface rule reads the slots of its role, with today's value as the fallback, so Standard sets no
  slot and looks the same. The focus ring is an `outline` already; its halo stays a `box-shadow` and goes in front of
  the component's own shadow instead of replacing it, so it never competes with a pack's shadows. The `shadow` slot
  works the same way: it holds layers that go in front of the component's own shadow, which comes from its height
  (`--ab-elevation-1` to `-4`, which a pack may redefine), and a surface without a shadow of its own stays flat.
  (Step 3 first built it as a replacement. Glass then showed why that fails: it adds an edge light and keeps each
  surface's own height, which a replacement would have had to repeat per component.) (Step 4 had packs end the value
  with a comma, so the component's shadow could follow. Prettier removes that comma, so since step 5 the components
  put a clear layer with no size, `0 0 transparent`, where the slot is unset (without the color it
  takes the text color, and Firefox lets that show at rounded corners), and a pack writes a plain list.) (The first draft
  moved the halo to `outline` as well. An element has only one outline, so the ring and the halo couldn't both live
  there.) Pseudo-elements stay the component's own (the button's spinner and pressed
  ring); a pack paints gloss and texture with `sheen`, which needs no element. Variants (`soft`, `outline`, `ghost`,
  `link`) and the semantic colors keep their shared formulas and read the slots. A variant changes structure; a
  language changes material.
- **Patches:** a pack may carry one small stylesheet for a component whose look really differs, as the press glow of
  the Glass button does. A patch is selected only when both the component and the pack are. If a pack needs many
  patches, the contract is missing a slot, and the contract is what changes.
- **Dials:** a language is a preset of dials, and an application can turn each one by itself. `data-shape` sets the
  radius scale and the corner shape, and `data-density` sets control heights, padding, and gaps; both use the values
  the theme maker already works out (D-110). Color stays `data-theme`. Motion stays tokens for now. Language presets
  sit in an earlier cascade sublayer than the dials, so what the application sets wins. (Built in step 6 as two
  numbers, `--ab-roundness` and `--ab-density`: the radius and size tokens are formulas of them, so a theme, a pack,
  and the attributes all turn the same two knobs. Packs set them in `abgin.design`, the attribute presets sit in
  `abgin.utilities`. The corner shape is not part of the dial: `corner-shape` is still in few browsers, and Glass
  keeps its own `data-glass-shape`.)
- **Glass:** Glass is the first pack. Its values move out of the shared formulas, its per-component files shrink to
  patches, and no shared formula reads its 0-or-1 weight any more. (Built in step 4: Glass declares the overlay and
  bar slots on each surface, from the surface manifest, because its values depend on where a surface sits. The weight
  stays inside the Glass stylesheet, where it turns Glass off for reduced transparency; a new pack never meets it.) Its optical engine loads as before, now because the pack's manifest names it.
  `data-material`, `data-quality`, and the legibility floors (D-58, D-75) stay, as options of the Glass pack.
- **For every pack, once:** reduced transparency, more contrast, forced colors, and reduced motion are checked in one
  place, the conformance test. (Handling them in the framework for every pack would cost Standard bytes for packs a
  page may never load, so a pack with transparency or blur handles them in its own stylesheet; forced colors always
  uses system colors.)
- **Size:** a build holds the components it uses, the packs it lists, and the patches where the two meet.
  `selectCss()` takes `languages`. A standard-only build holds no byte of any pack, which the size check asserts.
  Budgets (Brotli): Standard grows by 150 bytes at most, Glass as a pack stays at or under today's 3.1 KB, and a
  CSS-only pack aims for about 1.5 KB. (Step 5 ends at 151 bytes, with the well role and shadows that survive Prettier. Glass
  lite is at 3112 B and the Legible pack at 253 B. The dials of step 6 add 114 bytes more, because every radius and
  size token becomes a formula; Standard is then 265 bytes over the phase start, at 16331 B. The dials were part of
  the plan, but not of the 150-byte promise, which was about the slots.)
- **Layers:** foundations, primitives, and components are library code in the packages. Blocks, layouts, and templates
  are compositions: markup an application copies or the create command writes (D-111), so they cost nothing until
  used. Whatever needs its own CSS or JavaScript is a component, whatever its size.
- **Showcase:** `apps/showcase` is a private app with one shared scene and one stage for each language, Standard and
  Glass first. No package imports it, and the size check fails if a package fixture holds its code. (Built in step 7:
  the scene is Pocket, a small budget app; the dials sit at the top of each page and live in the address. The Standard
  page loads no Glass, and `tests/browser/showcase.e2e.ts` checks that and the accessibility of each page in light
  and dark. Building it showed that lists and sheets had fixed corners; they follow the shape dial now. Pills and
  circles keep their shape on purpose.)
- **Tested before it is fixed:** once Glass is a pack, a test pack ("Legible": solid surfaces, strong edges) and a
  rough Clay and Neumorphism are built against the contract. Clay and Neumorphism are thrown away. If any of them
  needs a change to a component file, the contract changes first, while that is still cheap. (Built in step 5. The
  rough packs needed three changes: a `well` role for surfaces pressed into the page (text fields, search field,
  segmented control, stepper), because Neumorphism draws them inset; shadow slots without the trailing comma; and a
  reset with no specificity, so two packs on one page don't cancel each other. They also showed a limit that stays:
  a surface with no shadow of its own, such as an app bar button, stays flat in every pack. The pictures and the two
  packs are kept outside the repository.)
- **Experimental for one release:** the slot names and the pack format may still change in the release that
  introduces them. They become stable API in the release after.
- **Evidence planned:** screenshots of every component before and after each move, in four browsers, must not differ;
  a conformance test checks that a pack sets every slot and holds contrast for each role in light and dark.
- **The specifications follow the code:** DESIGN_TOKENS.md, COMPONENT_STANDARD.md, and BUILD_AND_DISTRIBUTION.md keep
  describing what is built, and each step of phase 15 updates them when it makes a part of this decision true.
  ARCHITECTURE.md section 11 describes the target.
- **Not part of this decision:** any new language that ships, engines other than Glass, a visual configurator, a
  marketplace, loading packs on demand, and new blocks, layouts, or templates.
- **Agreed with the maintainer** on 2026-12-19, who chose the attribute name, building the dials now, the place of the
  showcase, light and depth in the contract, and the Clay and Neumorphism test.

### D-114 Grouping and emphasis are part of the standard (Accepted, 2026-12-21; built in ROADMAP.md phase 16)

- **Why:** the components were right one by one, but a page of them didn't always show what belongs together. Distances
  were numbers, the same state looked different in two components, and some areas had two loud buttons.
- **Decision:** the cues have names and one owner each: five gaps (`--ab-gap-tight` to `--ab-gap-page`), a surface
  ladder (region, raised, overlay), three kinds of line (separator, border, connector), one look for each state, one main
  action for each area, and motion for groups (`--ab-motion-stagger`, `enterTogether`, `leaveTogether`,
  `moveTogether`).
- **No aliases:** old names and looks are gone, because no one used them yet.
- **No `cluster` component and no `data-gap` attribute:** `stack` and `stack-horizontal` already do the job, and two
  ways to say one thing would be worse than one.
- **No warnings in the packages:** an application can have a reason for two main actions. The playground shows them with
  `?focal=1` instead.
- **Glass:** text without a panel gets a halo in the page's color, and its quiet parts come closer to the text color. A
  panel behind every piece of text would turn the page into a set of boxes.
- **Cost:** about 3% more CSS for a whole application. The raised limits are in QUALITY_STRATEGY.md.
- **Agreed with the maintainer** on 2026-12-21, who judged every step by eye.

### D-115 Widgets are a package of their own, with one parent (Accepted, 2026-12-24)

- **Why:** admin panels and web apps want the small tiles of a phone's home screen: a clock, a number, a short list. There
  may be 200 of them one day, and an app that uses three must not pay for the others.
- **Decision:** `@abgin/widgets` has one parent stylesheet (`base.css`) and one parent script (`start`), and a small file
  or two for each widget. A widget is an Abgin `card`, so the page's style and theme arrive by themselves. The core
  never uses a widget.
- **Only what is used:** the parent names no widget, no stylesheet imports another, and every rule of a widget starts at
  its own class. The build checks it, and a test bundles each widget and looks at what came along.
- **The app loads the parent once.** If each widget imported it, a bundler that builds one file for each stylesheet would
  copy it into every one.
- **Design only:** a widget fetches no data, and there is no grid. An app has both already.
- **Any color:** `data-theme="tint"` turns one color into a theme for the widget. Colors on which neither light nor dark
  words read well move a little, so words keep 4.5:1. What makes jelly look like jelly is a few variables in a file for
  each style, loaded only for the styles an app uses.
- **Asked for by the maintainer** on 2026-12-24, with the analog clock as the first widget.

### D-116 Moving objects freely is a package of its own, in parts (Accepted, 2026-12-25)

- **Why:** desks, boards, dashboards an app's user arranges, and windows inside a page all need objects that people
  move and resize freely, with a mouse, a finger, a pen or the keyboard. A website seldom does, so no other package
  carries it.
- **Decision:** `@abgin/move` has an engine (`@abgin/move`, the area and its rules for when objects meet) and a part
  for each other ability: `/resize`, `/snap`, `/menu`, `/arrange`, `/drop`, `/history`, `/layout` and `/window`,
  with `move.css` and `window.css`. It uses `@abgin/core` and the behaviors of `@abgin/ui` (announcer, context menu,
  toolbar), and Abgin's own components inside it: a window's buttons are ghost `btn`s, a drag's sign is a `badge`, the
  dock is a `toolbar`.
- **Only what is used:** a test bundles each entry and refuses a part that brings another; the event names are in one
  small file, so a part that listens for another's event doesn't load it.
- **A small surface:** an app gets the behaviors, the events, and a handle on an area in elements and pixels
  (`moveAreaOf`). The engine's hooks for its parts and the geometry stay inside.
- **Words and names are the app's:** every word a person sees or hears has an English default that
  `setMoveWords()` replaces, and the classes take the page's prefix. Icons are the page's: a window's button names one,
  and keeps its accessible name when none is drawn.
- **No backend:** `/layout` turns the places into JSON and back, and the app keeps it where it likes.
- **Outside the layers:** `move.css` places the objects, which no style may undo, so it is in no layer.
- **The maintainer's idea**, tried first on the playground's Move page.

### D-117 Glass is ready before it reaches the screen (Accepted, 2026-12-25; refines D-54, D-68, and D-76)

- **Defect:** nothing can be hit outside the viewport, so a surface was measured 100 px before the edge, found to be
  outside, and measured again only 150 ms after the scroll ended. During a scroll every new surface showed the CSS material
  (in a test page 44 of 44 frames), and a surface that left lost its layer, so it came late again on the way back. A
  group's shared layer was placed from viewport boxes of the last measurement: a pass during a scroll put it as far from
  its buttons as the page had scrolled (249 px of 250). After the page had loaded, the optical material replaced the
  CSS material from one frame to the next.
- **Decision:** surfaces within one screen of the viewport are prepared and keep their layers. Off the screen, a surface is
  drawn from the last ready source it lies over completely, and its layer stays hidden (`pathReason` is `ahead`). In the
  frame in which its edge scrolls in, the samples are spread over the part that shows; only they decide whether the
  layer is shown, so a covered source is still never shown. A Background scene is sampled then as well, and is not
  prepared.
- **Boxes follow the source:** a pass moves the measured boxes of drawn surfaces by the way their source has moved.
  Scrolling therefore redraws no group.
- **Off the screen nothing is redrawn:** a layer over a video or a canvas waits, and is drawn once when it comes back.
- **Loading:** the backend is prepared while the source loads, not after it. Where people have watched the CSS material
  meanwhile, the layer fades in over 240 ms; not with reduced motion.
- **Cost:** a second IntersectionObserver without a margin, and, while the page scrolls, one rectangle for each prepared
  surface that has not been on the screen yet.
- **Evidence:** `tests/browser/glass-scroll.e2e.ts`; four of its five tests fail with the engine of 0.5.0.
- **Asked for by the maintainer** on 2026-12-25, who saw all of it on the page of the glass engine.

### D-118 Another design of a widget is a widget of its own (Accepted, 2026-12-25)

- **Why:** people want the same number as a counter, as four numbers or as one that fills the widget. As variants inside
  one stylesheet, an app would load all of them for the one it shows.
- **Decision:** a design has its own class, stylesheet and description, named after its widget: `widget-gauge-needle`.
  It stands in for the first design and shares nothing with it but the parent. Where the first design is built on a
  chart or a meter, its designs take the same HTML when they can.
- **One place to describe it:** the file in `packages/widgets/about` says which widget it is a design of. From that the
  generator, the playground, the page on the website and the tests know it. The package ships these files as
  `@abgin/widgets/about`, so a tool outside this repository can do the same. No app needs them.
- **Sizes are counted for each widget,** not for all together: a package with twice as many widgets costs a page
  nothing. Each may add at most 1,200 bytes to the parent, and all scripts together may have 3,500.
- **Asked for by the maintainer** on 2026-12-25, who looked at the first 38 designs and approved them, and the limits.

### D-119 A taste is a folder of pictures, and one engine dresses the page (Accepted, 2026-12-26)

- **Why:** people want their app to look like spring on the first day of spring, and like itself again two weeks later,
  without touching a page.
- **Decision:** `@abgin/taste` puts a taste on with one import. A taste is a template, a set of pictures and an effect,
  and each of the three can be turned off alone. A taste is a folder with no code in it: `taste.json` names the pictures,
  and the engine decides where they go. A new taste is therefore new drawings, and it gets every later improvement of
  the places.
- **Your HTML stays:** the engine finds Abgin's components by their classes. Nothing on the page moves; only an empty
  state grows, for its picture.
- **The template lies over the theme.** It is an ordinary theme file under `data-theme-over`, and `data-theme` stays as
  the app wrote it, so the app's switch for light and dark keeps working. It sets no size, border, font or style, and the
  build refuses one that does.
- **Eight rules a taste keeps:**
  1. No picture makes a word, a number or a field harder to read. An edge grows only as high as the space above it.
  2. Errors, warnings, prices and buttons that delete are never dressed.
  3. One figure and one dressed button in a view.
  4. Nothing on the page moves.
  5. Screen readers never hear of it, and it never takes a click.
  6. An effect ends by itself after five seconds, and comes once in a visit.
  7. With less motion the pictures stay and nothing moves. Print and high contrast show none.
  8. A size limit counts for each taste, and a large picture loads only where the page has a place for it.
- **People decide:** `configure({ taste: "off" })` for the app, and `data-taste-switch` for everyone who visits.
- **An edge has five makers.** `plant` grows grass, `pour` lays snow, `lace` sews on scallops with a ribbon, `wreath`
  binds leaves with flowers and `cloth` lays a woven hem with tassels over the edge, all from
  the colors in `taste.json`. A flavor such
  as chocolate or orange can be poured too, without new code. With `"wet": true` the pour is a liquid: a thin layer that
  runs down in fingers with round tips and catches the light. Only a wet taste carries that code.
- **An effect can stand alone.** Snow, rain, stars and petals each have a file of their own, and one of them beside a set
  falls in place of the one the set brings.
- **Asked for by the maintainer** on 2026-12-26, who chose the name and the first taste, Nowruz, and approved its look.
  Winter is the second.

### D-120 Smooth scroll moves the page's own scroll, and only for a mouse wheel (Accepted, 2026-12-26)

- **Why:** a wheel moves a page in jumps, and a page that tells a story wants one movement that ends in its own way.
  Many scripts for this hold the page still and move a layer in its place, which breaks sticky parts, finding a word and
  the scrollbar.
- **Decision:** `@abgin/ui/smooth-scroll` writes the real scroll position in every frame. It takes only the steps of a
  mouse wheel. A movement that starts with less than 30 px is a touchpad and stays with the browser, as fingers, keys
  and the scrollbar do. It is off until an app writes `data-smooth-scroll`, and off with reduced motion.
- **Five stops,** each two numbers: the seconds until it rests and the damping of its spring. The brake is no spring, but
  an even speed and a firm stop. An empty attribute takes the calm spring of the style.
- **The magnet lets go.** It looks for a part only when the hand rests, within two fifths of what one sees, and one
  step leaves it. `scroll-snap-type: mandatory` would hold people in a part taller than their screen.
- **`scrollend` comes once.** The browser says it after every frame that a script writes, so the behavior holds those
  back and sends one at the end.
- **No outside package:** the springs and the frame loop are those of `@abgin/core/motion`.
- **Asked for by the maintainer** on 2026-12-26, who tried the five stops and approved them.

### D-121 The dock is a toolbar of buttons, and it knows nothing about windows (Accepted, 2026-12-26)

- **Why:** a dock shows the apps of a page, and many pages with a dock have no windows. So it may not need
  `@abgin/move`.
- **Decision:** it belongs to `@abgin/css` and `@abgin/ui`. It says which icon was pressed (`abgin:dock`), and the page
  decides what opens. The only link to windows is `data-move-dock` on a Move area, and Move holds the code for it.
- **It draws only the names and the mark below them.** The bar is a `toolbar` and each icon a button, so the material,
  the colors, the focus ring and the busy ring come from there in every style.
- **One number for each icon,** how near the wave is. The stylesheet makes the size from it. The script solves the wave
  so that the icon under the pointer stays under it.
- **The bar uses CSS Glass.** The real glass layer hides while its surface changes its size in every frame, so a growing
  row would switch between the two.
- **Move keeps its own small dock** for pages that don't bring one.
- **Asked for by the maintainer** on 2026-12-26, who wanted it free of Move, tried it in the six styles and approved it.

### D-122 A grid of tiles is kept by tidy(), and people's order is the only thing it remembers (Accepted, 2026-12-26)

- **Why:** `tidy()` put tiles into rows but kept their sizes, so a dashboard had ragged edges, and after a drag an app
  had to work out the new order from places.
- **Decision:** `data-move-columns` on the area turns `tidy()` into a grid, which then fills itself again after every
  change. The code sits in `@abgin/move/arrange`. The engine only asks it where the tiles go, so an area without a grid
  doesn't pay for it.
- **The order comes from the places** once people moved something, and a small tile fills the hole that a wide one
  leaves. When only the width changes, the order stays, so a phone turned on its side and back shows the same board.
- **A swap ignores the sizes in a grid,** because the others make room. A step with a key is a whole tile, since 8
  pixels mean nothing there.
- **`abgin:order` is an event of its own.** `abgin:move` tells of the objects that moved, with their places. Most apps
  want to save one short list.
- **Asked for by the maintainer** on 2026-12-26.

### D-123 A mockup lays its screen out at the real size, and CSS alone makes it smaller (Accepted, 2026-12-27)

- **Why:** a frame around a squeezed page says nothing about a phone. People want to see the mobile view of a page.
- **Decision:** the screen has the width and height of the device in its own pixels, and `scale` draws it as wide as its
  place. The scale is the width of the place, in container units, over the width of the device. CSS can't divide a
  length by a length in every browser yet, but `tan(atan2(a, b))` gives the same number.
- **No script.** A script that measures would draw every device twice, first too large.
- **The windows keep a readable bar.** Only the page under it gets smaller, and only with `mockup-desktop`.
- **The names say what you see,** a hole or a long tablet. No class has the name of a maker or a model, and the shapes
  are our own (AGENTS.md).
- **Asked for by the maintainer** on 2026-12-27, who tried it in the six styles and approved it.

### D-124 Back to top: a small script says when, and CSS does the rest (Accepted, 2026-12-27)

- **Why:** people want a button that comes and goes with a motion of its own, and shows how far one has read.
- **Decision:** `@abgin/ui/to-top` writes one attribute, `data-seen`, when the button has to come or go. The motion is a
  transition. The percent is a scroll-driven animation in CSS, so nothing runs in a script while the page scrolls except
  one comparison.
- **We tried it without any script.** A scroll-driven animation can switch a custom property, and a container style query
  can start the transition from it. Chrome does that well. Firefox 159 never starts the transition, and in WebKit 27 the
  button went out of sight at some places. So the script says when.
- **The percent is animated on the drawing alone,** on the pseudo-element. On the box it cost six times as much in every
  frame, since the browser worked out the whole button again.
- **It is a link.** The keyboard, the address and the focus are the browser's, and `href` says where it goes. Only in a
  box the script scrolls, because a link in a box moves the page as well.
- **Asked for by the maintainer** on 2026-12-27, who tried the six motions and approved them.

### D-125 The page loader covers the page and never hides it (Accepted, 2026-12-27)

- **Why:** people want to open their page with their logo and a motion, and want to be sure that the page is there then.
- **Decision:** the loader is plain HTML, first in the body, drawn by CSS with the first paint. So it is there before any
  framework has started, and works with all of them. `@abgin/ui/loader` opens it.
- **The page under it stays visible.** A cover on top left the time to the largest picture (LCP) as it was, 392 ms and
  380 ms without it. A page hidden with `opacity` or `visibility` needed 1,570 ms.
- **When it opens:** after the load event, the fonts, the pictures that aren't lazy, something to see in the body, and
  the promises of `loaderWait`. The load event alone comes too early for an app that draws itself with a script.
- **It always opens.** The script stops waiting after `--ab-loader-most`. When the script never comes, an animation in CSS
  opens it after the same time.
- **A page that is ready within 0.3 s was not waited for,** so the cover only fades. `data-loader-least` asks for more.
- **Curtain is the default,** the choice of the maintainer on 2026-12-27, who tried the eight openings.

### D-126 The tour is written as HTML and has a light of its own (Accepted, 2026-12-27)

- **Why:** people want to show others around in their app, with little to set up, and in any framework.
- **Decision:** each step is an element that names its part with a selector. So every framework and every template can
  write it, and the words stay in the page. A list for `startTour` makes the same element.
- **No library inside.** Shepherd and Intro.js are under the AGPL or need a paid license. Driver.js is free, but brings
  15 KB, its own card and its own buttons, and would not take on the styles.
- **The light is a hole in one shade,** cut with `clip-path`, and is measured from its part in every frame. A spring only
  moves what is left of the way. So the light stays on a part that scrolls, grows or moves.
- **The card stands where the light says,** so the script places it, and not the anchor positioning of the browser: it
  travels with the light, and on a phone it stands at the edge.
- **It never starts by itself** unless `data-tour-auto` asks for it, and it always says how many steps there are. In 550
  million tours that Chameleon looked at, people finished 67% of those they started and 31% of those that came after a
  while, and 72% to 74% of those with three or four steps.
- **Glide is the default,** the choice of the maintainer on 2026-12-27, who tried the five lights.

### D-127 Sorting never touches the page until the item lands (Accepted, 2026-12-27)

- **Why:** people sort playlists, boards and tables in every framework, and React, Vue and Livewire draw a list from their
  own data. A script that moves elements while people drag fights with them.
- **Decision:** a copy of the item floats in the top layer, and the others only slide aside with `translate`. At the end the
  list sends one event. The script moves the element, or, when the event is canceled, waits until the app has drawn the
  new order and lets everything glide there. It watches for the change itself, not for a frame: React may draw later.
- **No library inside.** SortableJS is free, but brings 15 KB and no keyboard, and its item in the hand can't take on the
  styles. Livewire 4 and Alpine carry it already, so beside `wire:sort` and `x-sort` this script stays out and the
  stylesheet dresses their classes.
- **It is not a part of Move.** Move leaves things where people put them. In a list a free place means nothing.
- **The place comes from one measure of the lists at the start,** so a list of a thousand rows stays smooth.
- **Nobody has to drag** (WCAG 2.2, 2.5.7): a press on the handle picks up, and the arrow keys or a second tap move.
- **Calm and the soft slot are the defaults.** Leaning, stretching, the line and the free room are classes.

### D-128 A gallery is made of links, and the browser swipes (Accepted, 2026-12-27)

- **Why:** people want to see a photo large in an album, a shop, an article and a chat, and each of them has a layout and a
  framework of its own.
- **Decision:** a small photo is a link to the large one. The script reads the links when one is pressed, so nothing has to
  be told when an app draws new ones, and the page works without it.
- **The browser moves the row under a finger** with its own scrolling and scroll snap, which stays smooth when the page is
  busy. The script takes what the browser has no gesture for: a pinch, a zoomed photo, a pull up or down, the mouse. It
  also takes a swipe outward from the first and the last photo, where a browser would leave the page.
- **No library inside.** PhotoSwipe is free, but brings 21 KB with its lightbox and must know the size of every photo in
  advance. Fancybox has a license of its own, and lightGallery is GPL or paid. None of them takes on the styles.
- **The colors around the photo are a drawing of it with a few dots,** drawn as large as the screen. A CSS blur behind a
  moving photo cost nine of ten frames on a computer without a graphics card.
- **Only the open photo and its neighbors load large,** and only the ones in sight are laid out, so 300 photos open as
  smoothly as three.
- **Growing out of its place and the colors of the photo are the defaults,** the choice of the maintainer on 2026-12-27,
  who tried the five openings and the four rooms.

| Id | Question | Status |
|---|---|---|
| D-34 | Separate package for Standard motion | CSS easing serves Standard. Optical motion stays in Glass (D-79) |
| D-35 | Blade component and Django template packages | Applications write native markup and classes (D-102) |
| D-36 | Documentation site generator | Deferred to the future documentation site |
| D-37 | React and Vue adapters | Examples use existing framework lifecycle APIs (D-102) |
| D-38 | Rendering backends | WebGL 2 with CSS fallback (D-74) |
| D-39 | Bundle-size and performance budgets | Size budgets are enforced (D-87). Reference-device performance is open |
| D-40 | npm scope and unscoped package ownership | Authenticated maintainer verification is open |
| D-41 | Documentation license | Maintainer approval is open |

### D-129 The sizes of split panes live in the stylesheet (Accepted, 2026-12-27)

- **Why:** a split with sizes that a script works out is wrong until the script has run, and has to be measured again after
  every change of the window.
- **Decision:** a pane has its size, its smallest and its largest size as custom properties, in any unit. Flexbox does the
  layout. The script only writes what people chose, in the unit the pane was written in, so nothing is measured when the
  window changes, and a media query can still change everything.
- **The line is a window splitter,** the pattern of the W3C: a separator with the focus, moved by the arrow keys. Enter
  closes the pane beside it, Home and End go as far as it can.
- **No library inside.** react-resizable-panels and allotment are for React, Splitpanes is for Vue, and Split.js has no
  keyboard. No browser has an element for it.
- **A pane that no longer fits closes by itself** when it may close, and comes back when there is room, in place of panes
  that stick out of the window.
- **The thin line is the default,** the choice of the maintainer on 2026-12-27, who tried it beside the grabber, the room
  between cards and the hidden line.

### D-130 The browser's select, with a list in the look of the style (Accepted, 2026-12-27)

- **The list is drawn with `appearance: base-select`, and no script.** The maintainer found the open list ugly on the page of
  the styles. It was the browser's own, which a page can't style. A list built by a script would need its own keys, form
  value and words for screen readers; here the browser keeps all of them. It opens in the top layer, so no card cuts it.
- **Where a browser can't do it, its own list stays.** Firefox has no `base-select` yet. Phones and tablets keep the list of
  the device on purpose, and forced colors keep the one of the system. Who needs the same list everywhere uses a combobox.
- **An arrow key doesn't change the choice of a closed select there.** In Chrome it opens the list, in Safari's engine it does
  nothing; Enter, Space and a letter work in both. That is how the browsers built it, and it is not changed back.
- **The closed box looks as it did.** Its text stays on one line and ends with dots, which needs `-webkit-line-clamp`, because
  the box holds more than its text now. Safari counts the open list as lines too, so it goes without the clamp while the
  list is open.
- **`select-list` gives the list to a select that keeps a look of its own,** in a sentence or an input group.

### D-131 Glass bends any backdrop with a filter, where the browser can (Accepted, 2026-12-29)

- **The engine has a third way to draw.** WebGL draws real optics, but only over a picture the page declares (D-54). Blink
  also takes an SVG filter in `backdrop-filter`, and `feDisplacementMap` there bends whatever lies behind: text, video, other
  glass. The engine draws a displacement map for each surface on the CSS path (its size, corners and optics tokens) and
  sets it as `--ab-private-refraction`, which the material's filter ends with. Surfaces of one size share one filter.
- **Only Blink gets it.** WebKit and Gecko accept the value and draw nothing, and nothing reports what is drawn, so the
  engine asks for `userAgentData`, which only Blink has. The others keep the blur and the rim light.
- **Blink scales the shift by the box's width on both axes** when the filter counts in the box's own units: the map is
  written that way. The rim is at most a quarter of the short side and the shift a fifth, or a thin bar smears.
- **Containers are watched for their rim only.** A list, an accordion or a field never gets a layer, a group or motion;
  it is observed so its edge can bend in pure glass (D-132), an `<input>` too.
- **A glass group melts on this path too.** Members that would each bend alone share one canvas behind them: the union of
  their shapes as a mask, their tint and rim light drawn into it, and one map that bends the joined edge. They join where
  the gap between them is smaller than `--ab-glass-merge-distance`.
- `refraction: false` in the engine's options turns it off.

### D-132 Pure glass: every component can be glass (Accepted, 2026-12-29)

- **`data-material="clear"` is pure glass.** The maintainer found that most components in Glass looked like plain ones on a
  photo, with glass only on cards and bars. In pure glass the backdrop shows nearly as it is and bends at the rim (D-131).
- **Legibility is the designer's.** The floors of neutral glass drop. With `data-glass-legible` on a part, every word gets
  a soft shade of the opposite tone right behind its letters (light behind dark words, dark behind light ones) and an
  icon the same shade as a drop shadow. It keeps 4.5:1 over any backdrop, plain white and black included, while the rest
  of the surface stays clear. It is off by default: the maintainer decided (2026-12-29) that glass has no background of
  its own, so reading over the photo is the designer's responsibility, and the components keep their clean, premium look.
  A visitor's own wish for more contrast or less transparency still gives the opaque material. Without it a colored
  button is glass tinted with its color and a soft one clear glass; with it they keep the floors of their color. A sheet keeps more
  frost under its words, because it holds running text and buttons.
- **The check measures letters.** A face without words can't show the shade, so for neutral pure glass the face checks give
  way to `clear-letters.e2e.ts`: in legible pure glass, every letter pixel against what is drawn right under it, without
  the engine.
- **What is solid in the other materials turns into glass:** a field with no look of its own, a list, an accordion, an off
  chip (a capsule of glass) and the track of a progress bar. An on chip and a badge are glass tinted with their color, a
  knob and a slider's thumb are lenses at rest, and the pill of the tab bar and the segmented control is clear.
- **No glass on glass, as everywhere.** Inside another glass surface these have no glass of their own.
- **Another style, or another built-in material, keeps every value of its own.** A name that is no preset keeps the
  material around it.
- **The engine draws pure glass only.** The filter path (D-131) loads with the first surface in pure glass, and a container
  is watched for its rim only there. Elsewhere the engine does what it did before. A Content Security Policy that refuses
  `data:` images turns the filter path off; pure glass then keeps its CSS material.
- **More of it, from the shop showcase.** In pure glass a card is glass by itself, with no `data-surface` needed, and what lies
  in it has none of its own; a card with a color is glass tinted with it. An alert is glass tinted with its color, the
  disc of an avatar with initials is a tinted lens, a calendar on the page and the scroller of a table are clear panes,
  and the mark of soft tabs is the clear pill. In light Glass a control's outer hairline is darker, so a plain button
  is seen on a white page.

### D-134 One tint for the glass of a part (Accepted, 2026-12-29)

- **`data-glass-tint` tints every glass material inside it**, as glass takes on the color of the room it stands in. The
  value is a color of the theme by name, `auto`, or empty with `--ab-glass-tint-color` set by the app. The cosmetics shop
  showcase set `--ab-material-tint` by hand in its own CSS for the same thing.
- **Two strengths, so words keep their contrast.** A control or a bar takes `--ab-glass-tint-strength` (30%) of the
  color, mixed with the page color and kept at least as light as 92% in light and at most 32% in dark, with at most
  0.06 of chroma: its label keeps 4.5:1. A pane for running text (the text fill, 8:1) takes only a trace, at the
  lightness of a page tint. Both are measured in `glass-material.e2e.ts`, with every theme color and a loud color of an
  app's own at full strength. A theme inside the part starts over with its own tint.
- **`auto` needs a script, `@abgin/ui/glass-tint`.** It reads the part's own background color, or else the main color of
  its picture (a background image, or the first picture in it), drawn 16 by 16 pixels: the hue that most of it has, as a
  room looks green with green walls. A mean of all the pixels would turn a blue sky over orange flowers gray. A gray
  picture gives its mean color. It is written in oklch. A picture from another site that may not be read gives no color,
  and the glass keeps the page's tint. Nothing else on the page waits for it.
- **The tint is redeclared on the element with the attribute** like a theme, so the fills of the surfaces inside follow,
  and in pure glass the clear pane does too.

### D-137 One bar for windows and dialogs (Accepted, 2026-12-29)

- **One markup, three layouts.** The bar of a window is the same thing on a Mac, on Windows and in Abgin: a title, and
  buttons to put the window away. The names say what people see, `window-bar-dots` and `window-bar-signs`, as in the
  mockup. `data-window-bar` chooses for a page or a part of it, and `auto` follows the visitor's computer.
- **The buttons are empty `btn btn-circle`.** The bar draws the signs, so a window needs no icon set and looks the same
  everywhere. It lays the buttons flat itself: a kind such as `btn-ghost` in the markup would hold back the beads.
- **Close is the one with a body.** People look for it, so it is a soft button of the style, and the other two are flat.
- **The beads are the known red, amber and green,** made from the theme's own colors and never darker than the signs on
  them need. A bead is 14 px, too small for the recipe of a whole button, so Glass, Jelly and Skeuo give it a drawing of
  its own in slots, `--ab-window-bar-bead-fill`, `-face` and `-depth`.
- **The bar has no fill.** An opaque one hid the edge that Clay and Jelly give a window. One line parts it from the
  content, and in a dialog, whose box is small, not even that.
- **A dialog has a title and close, a question has neither.** Its answers are the ways out (`modal-alert`).
- **Move uses the same bar.** Its own bar, title, button and icon classes are gone, and with them the icons a page had to
  draw. Move says what it knows in `data-inactive` and `data-maximized`, which any other window script can write too.

### D-135 One app icon for apps, folders and files (Accepted, 2026-12-29)

- **One component, three kinds.** An app, a folder and a file are the same thing to a person: a picture with a name that
  opens something. They share the size, the name, the states and the looks, and differ only in what stands in the face.
- **Its color is the app's, not a semantic one.** `--ab-app-icon-color` takes any color; the color classes are for apps
  that are parts of one product. What is drawn on it turns white or black by its lightness, with at least 3:1.
- **Shapes by class or by attribute.** `data-icon-shape` and `data-icon-look` on a part of the page let an app follow the
  device it runs on, as each system has one mask for all icons. Android's two layers draw at 150% (108 dp of 72), so its
  store files fit as they are. iPhone files are full squares, so they need nothing.
- **Face, flap and page are controls without an engine layer** (`"layer": false`). They take the material of every style
  from the control slots. A page of thirty icons would otherwise ask the glass engine for thirty canvases.
- **`--ab-app-icon-fill`, `-face`, `-depth` and `-ink` are its own slots,** for pure glass and for an app that paints its
  icons itself. Nothing between the page and the flap has a filter or an opacity while the folder can be used, so the
  flap can bend what is behind it. A locked or offline icon turns gray by its color, not by a filter.
- **Skeuo paints enamel instead of a key.** Its colored button is a white key with a ring of light, and there the color,
  which says which app it is, would be only a line.
- **No script.** The browser opens the panel of a folder of apps; `aria-expanded` is the page's word for an open folder.
- **A dock takes it as `app-icon dock-item`,** beside the older `btn dock-item`, so an app looks the same in both places.
- The grid of a home screen, with pages and dragging, is a component of its own: D-136.

### D-136 One grid for a home screen, a desktop and a launcher (Accepted, 2026-12-29)

- **The arrangement is a class, moving is an attribute.** `icon-grid`, `icon-grid-columns` and `icon-grid-pages` are CSS
  alone. `data-icon-grid` asks for the script, so a launcher that nobody rearranges loads none.
- **Not `sortable`.** A list has an order; here an icon may land on another, a desktop has cells and holes, several move at
  once, and pages turn. The two share what every drag needs (`drag.ts`): the copy in the hand and scrolling at the edges.
- **The page is put back before the event.** While something moves, the real elements make room, so what people see is what
  they get. At the end everything stands as before, the event goes out, and then the script or the app makes the change.
  React and Vue find the elements where they left them.
- **One event with four actions,** not four events: an app saves all of them in one place.
- **A folder made by the script is the markup of the app icon,** a button and a popover with the same items in it. Its
  small icons are drawn again from what is inside, so they can't be out of date. It goes when it is empty.
- **`data-arranging` is the page's word.** Holding an icon sets it only where there are remove buttons.
- **A first press chooses only with `data-icon-grid="choose"`,** and is kept from the app, so its handler hears the press
  that opens and no other.
- **Shift and an arrow key do what dropping on an icon does.** Two taps move an icon while people arrange. WCAG 2.5.7 asks
  for a way without dragging.

### D-138 Words follow the photo behind them, by a theme (Accepted, 2026-12-29)

- **`data-theme-behind` writes a theme, not a color.** Words, icons, lines and glass then agree, in every style and in
  people's own themes. A color for the letters alone would leave a dark icon or a light line behind.
- **Only the piece under the words counts.** The mean of a whole photo says nothing about its corner.
- **It adds no shade.** A readable place is the choice of the designer; this chooses the better of two.
- **Opt-in, and a script of its own.** A page without photos loads nothing. CSS's `contrast-color()` can't see a photo.

### D-133 The composer is a form around Abgin's own field (Accepted, 2026-12-29)

- **It joins parts, it draws none.** The field, the buttons, the chips of the files and the swap in the round button are
  the ones of every page, so each style brings its look. Only the quiet frame and the way they stand are new.
- **The form stays a form.** The files live in the browser's own file field, so `submit` and `FormData` hold everything, with
  any framework or none. `aria-busy` on the form is the one state: an answer is coming, and the round button stops it.
- **The frame stays quiet in use.** A person who writes sees the caret, and a ring around the largest field of the page
  shouts. With more contrast asked for, the edge is strong again.
- **The words come first on a phone:** they get the whole width, and the buttons one row under them. With 36rem of room
  everything stands in one line. The room of the composer decides, not the window, because a chat often sits in a pane.
- **Enter starts a new line on a touch screen,** whose keyboard has no Shift with Enter, unless the page says
  `enterkeyhint="send"`.

### D-139 Masonry is the browser's own layout, and a script only until then (Accepted, 2026-12-29)

- **`display: grid-lanes` where it exists,** which is Safari since 26.4 today. The script follows the placement of
  [CSS Grid Level 3](https://drafts.csswg.org/css-grid-3/) to the pixel in the others, so a page looks the same in both and
  the script's part ends by itself. Checked against Chromium's own version behind its flag.
- **Not CSS columns.** They need no script, but the second item is under the first, so the order is not what people see.
- **Items stay in the grid.** Each one stands in the first row, in its column, with a margin above it. Nothing is
  positioned by hand, so the width of the columns, the direction of the text and the height of the whole stay CSS.
- **The tolerance is the gap.** A column that is better by less than a gap is no better, and the order decides. The property
  has two names, `flow-tolerance` until Safari 27.2 and `fit-tolerance` since, so both are written.
- **A filter is the `hidden` attribute,** not a function of ours. The motion follows from what the page does.

### D-140 Fog and handwriting are drawn from strokes (Accepted, 2026-12-29)

- **The photo stays an `<img>`.** The canvas of `fog` lies over it and reads its `object-position`, so CSS says where the photo
  is, a new `src` brings another one, and without WebGL 2 the page still has its photo under a plain mist.
- **One hand for both.** Letters are single strokes with an order, which no web font has, so they come from an SVG stroke
  font: EMS Allure, under the SIL Open Font License 1.1. The names of its authors stand in a comment the minifiers keep, and
  the license is in the package (`packages/ui/OFL.txt`). The code stays MIT.
- **Text stays text.** `handwriting` draws in a shadow root and `fog-words` stay in the page, so a screen reader, a translation
  and a framework find the words they know. A script the hand can't write keeps its font.
- **It rests.** Nothing is drawn out of sight or when nothing moves, and drops alone take half the frames.

### D-141 A pane of clear glass is the only filter in it (Accepted, 2026-12-29)

- What stands in a pane has only the pane behind it: a backdrop filter there takes the pane's own paint a second time, and it
  turns gray. In pure glass a list, a card, an alert, an accordion and a table switch the filters inside them off
  (`--ab-private-behind`), and what opens over the page from there has its own again.
- The room of the scrollbar is two values on the page while a dialog is open, `--ab-scroll-room-start` and `-end`. The page
  keeps them as padding, and what is fixed to the window, which padding doesn't reach, keeps them itself.

### D-142 One plugin for Vite, and behaviors you choose (Accepted, 2026-12-30)

- `@abgin/css/vite` is the scan of D-86 with files, imports and a dev server around it. It has no dependency: Vite brings
  Lightning CSS, and the types of Vite aren't needed for it. A scan of whole files took words for classes ("table",
  `import list`), so the plugin takes tag names, imports, calls and plain text out first. A word too many costs bytes, a
  class too few breaks a page, so quoted text and unknown syntax stay in.
- `autoInit()` stays the one line for everybody. `autoMount()` is its engine with a list you give it, because a bundler writes a
  file for every import it can see, also for those that never load. `only` is for people who can't change their build.
- `toc` and `sidebar-parts` read the page with the same code (`reading.ts`). A contents list has no surface: it stands beside
  text, and a box would make it a second article.
- `prose` sizes are one number, `--ab-prose-scale`, so titles and gaps keep their measure to the text.

### D-143 A server for AI assistants, with everything in the package (Accepted, 2026-12-30)

- `@abgin/mcp` is a package of its own, because an app never needs it and it has the only dependency from outside: the SDK of
  the protocol. It runs on the developer's computer over standard input and output, so there is no service to pay for, no
  key, and nothing leaves the computer.
- Its answers come from `docs/pages` and from the built packages. The build writes them into `dist/knowledge.json`, so the
  server always speaks about its own version, and nobody keeps a second text up to date.
- Five tools and no more: start, find, read, look and check. Every tool costs an assistant attention on every question.
- The check calls something a mistake only when it can't be right: a class, a property or a setting that doesn't exist, or a
  field without a name. Colors, gaps and a second filled button are things to look at, because people may have asked for
  them. A check that cries wolf is one that assistants learn to ignore.
- It reads code and never writes it. The assistant and the person decide what to change.

### D-144 A pressed glass keeps its shadow (Accepted, 2026-12-30; refines D-79)

- The engine draws a pressed or stretched surface smaller or larger than its box, so it hides the CSS material. The shadow
  and the thin dark edge went with it for half a second, on every button and control the engine draws.
- They can't stay on the element: around the smaller shape they would stand as an empty frame. A second engine element with the
  size and corners of the drawn shape throws the same shadow meanwhile. The canvas can't, because its bitmap would be made anew in
  every frame, and `drop-shadow()` knows no spread. It exists only while the shape differs from the box.
- A morph and a merged group have no shadow, as before. In focus the element keeps its own, so there isn't a second one.

### D-145 One install for all of Abgin (Accepted, 2026-12-31; refines D-100)

- People asked why Abgin takes several install lines when a library such as Swiper takes one. `@abgin/abgin` is now the whole of it.
  npm doesn't give out the plain name `abgin`, so the scope stays.
- **One rule for the paths:** what `@abgin/<package>/<path>` has is at `@abgin/abgin/<package>/<path>`. Everything of `@abgin/core` and
  `@abgin/ui` also comes from `@abgin/abgin` itself, because those are the names people import most: `import { start, tabs } from "@abgin/abgin"`.
- **Re-exports, no copies.** Its modules only point to the small packages, which it depends on at the same version. An app that mixes
  both has one `@abgin/core` and one registry of mounted behaviors. CSS, JSON, drawings and fonts are copied, because a `<link>` and
  pnpm can't follow a dependency.
- **Nothing extra reaches visitors.** Every module is its own file and `sideEffects` names the few that do something when imported, so
  the build of an app is the same to the byte as with `@abgin/ui/tabs`. It costs disk space in `node_modules`, about 38 MB.
- **The small packages stay.** Packages built on Abgin depend on them, and an app may want one part alone.
- **`tailwindcss` is an optional peer,** here and in `@abgin/tailwind`. Otherwise npm would install Tailwind for everybody.
- **Two sheets for people who want everything:** `css/all.css` and `styles/glass/all.css`. `css/standard.css` keeps its 31 components,
  because most pages need no more.
- `abgin.js` and its chunks stay a bundle of their own, for pages without a build step (D-100).

### D-146 TinyMCE wears Abgin's classes (Accepted, 2027-01-01)

- A skin for TinyMCE would be a second copy of every button, menu and dialog, in six styles, and every new style would need one
  more. `tinymceLook` gives TinyMCE's own parts Abgin's classes instead, as they come. So a style reaches them without knowing
  of them, and TinyMCE's file names no style.
- **TinyMCE's stylesheet lies under ours.** It is loaded as it is, in a layer under the components, so what Abgin says wins
  without a stronger selector or `!important`. `third-party/tinymce.css` only fits the two together.
- **Nothing of TinyMCE is in Abgin.** It is GPL or commercial, Abgin is MIT. People install it, and the types we need are
  written by hand.
- **The text inside** is a document of its own, so it gets a copy of `prose.css` and the values of the tokens around it.
  `tools/tinymce-content.ts` writes that copy, and a test tells when it is old.
- **Third-party** is a part of the docs of its own: `docs/third-party/<name>.md`, `css/third-party/<name>.css` and one module
  in `@abgin/ui`. The next one goes the same way.

### D-147 One cropper of our own, and a file input that opens it (Accepted, 2027-01-02)

- **Both, not one of two.** The cropper is a component that stands on a page, and `data-crop` on a file input opens the same
  one in a dialog. People who only need an upload write one attribute.
- **Between choosing and hearing.** The field stops its own `input` and `change` at the window, before any listener of the
  page, and fires them again once the cropped file is in it. So a form, Livewire, React and a drop zone need no code for it,
  the photo goes up once, and the original never does. maryUI uploads the whole photo first and the cropped one after it.
- **No library.** Cropper.js 2 is 14 KB with gzip and has no names for a screen reader; react-easy-crop and react-image-crop
  need React. Ours has Abgin's springs, its buttons, its six styles and its keyboard.
- **The crop is kept in pixels of the picture,** not of the screen, so a window that changes its size loses nothing, and a
  server can do the same cut from the JSON: flip, turn, cut.
- **The picture always fills the frame,** tilted too. There is no way to an empty corner, so nobody has to fix one.
- **What was not changed stays the same file.** Writing a JPEG again costs quality for nothing.

## Licensing and naming review

See the [release-readiness summary](RELEASE_READINESS.md) for approval and ownership checks.

### License

- **D-42. MIT is the code license.** The permissive terms suit the package's contribution and adoption model.
  The [license file](../LICENSE) currently names “The Abgin contributors.” Attribution and documentation
  licensing still need maintainer approval (D-41, D-103).
- The letters of `handwriting` and `fog` are under the SIL Open Font License 1.1 (D-140).
- The standalone build includes third-party notices where needed. The
  [design reference](spec/DESIGN_REFERENCE.md#6-intellectual-property) describes asset boundaries.

### Name

- **D-44. The project name is Abgin.** Registry responses recorded during review do not establish ownership.
  The maintainer must verify control of the five scoped candidates and the separate unscoped `abgin` name (D-40).
- **D-43. The public API uses `glass`.** References to Apple's Liquid Glass are descriptive and attributed.
  The maintainer's trademark and brand review remains open.

### References

- npm registry, package metadata endpoint. https://registry.npmjs.org/
- GitHub REST API, users and repository search. https://docs.github.com/en/rest
- Apple, trademark list. https://www.apple.com/legal/intellectual-property/trademark/appletmlist.html
- Open Source Initiative, MIT License. https://opensource.org/license/mit
- Open Source Initiative, Apache License 2.0. https://opensource.org/license/apache-2-0
