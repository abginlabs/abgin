# Rendering Strategy

Glass uses CSS material by default. When an eligible surface has a declared backdrop, the optional
WebGL 2 renderer can add refraction, adaptive material, and optical motion. Standard uses its own
styles and behavior modules without starting the renderer.

See the [Glass package guide](../../packages/glass/README.md) for setup, the
[design reference](DESIGN_REFERENCE.md) for the material principles, and the
[release-readiness summary](../RELEASE_READINESS.md) for browser and device verification.

## 1. Constraints

1. **No pixel access behind arbitrary elements.** Web pages cannot read the rendered pixels of the
   page. Canvas and GPU APIs can only sample sources the page supplies (images, video, canvases,
   and, in one experimental API, the canvas's own descendants), subject to origin restrictions
   [W5, W6, W4].
2. **The browser owns compositing.** `backdrop-filter` is the only widely available way to filter
   what is behind an element, and it accepts filter functions only, plus SVG filter references in
   the syntax [W3, W8].
3. **Scrolling is usually asynchronous.** Browsers scroll on a compositor thread; script-driven
   rendering that follows scroll position can lag the visible content [W16, W17].
4. **GPU resources are fragile.** WebGL contexts can be lost and implementations limit concurrent
   contexts; WebGPU devices can be lost [W6, W7].
5. **The standard appearance needs none of this.** It is plain CSS.

## 2. Capability inventory

| Technique | Use in Abgin | Key constraint |
|---|---|---|
| CSS `backdrop-filter` | Blur, saturation, and brightness for the CSS material | A filtered ancestor creates a backdrop root, which limits nested filtering [W3, W8]. An opaque tint is available when the filter is unavailable |
| Canvas 2D | Transfers WebGL output to each surface layer and checks whether declared pixels are origin-clean | Canvas pixel access follows the browser's origin rules [W5] |
| WebGL 2 | Optical rendering over eligible declared images, video, or canvas | One context, source-origin checks, and fallback on context loss [W6] |
| `prefers-reduced-transparency` | Respects the browser's transparency preference | Where unavailable, applications can expose `data-transparency="reduced"` |
| `corner-shape` | Lets CSS and the optical renderer share supported corner geometry | Native support varies. Unsupported geometry uses CSS material |

WebGPU, SVG displacement, and HTML-in-Canvas were investigated during rendering feasibility work.
The shipped paths are CSS and WebGL 2. Browser capabilities are detected at runtime, and release support
depends on the [browser test policy](#12-browser-support-policy).

## 3. Security boundaries

- **Origin-clean rules.** Drawing a cross-origin image or video without CORS approval taints a
  canvas; uploading tainted or cross-origin sources to WebGL or WebGPU throws a security error.
  Abgin never relaxes this and reports such backdrops as unknown content [W5, W6].
- **HTML-in-Canvas restrictions.** Cross-origin embedded content, cross-origin URL references, tainted
  canvases, and visited-link information are not painted [W4].
- **No capture APIs.** Abgin never requests screen or tab capture.
- **Content Security Policy.** The engine must not use `eval`, string-to-code constructs, or inline
  `<script>`/`<style>` elements. Style changes go through the CSSOM. Workers, if used, load from
  module URLs and need a `worker-src` allowance; this is documented for integrators.
- **Trusted Types.** No `innerHTML` or other HTML string sinks.
- **No network access.** The library performs no requests except loading its own modules from the
  same base URL.

## 4. Backdrop classes and acquisition

The engine classifies what lies behind each glass surface. Classification decides which effects
are possible.

| Class | Definition | Possible effects |
|---|---|---|
| **B0: unknown content** | Arbitrary content or an ineligible source | CSS material |
| **B1: declared source** | An eligible image, picture, video, or canvas marked with `data-backdrop-source` | Optical rendering when the source pixels are origin-clean |
| **B2: uniform background** | Samples resolve to a uniform solid background | CSS material |

Acquisition rules:

1. A surface's backdrop is the stack of elements under its border box, found with
   `document.elementsFromPoint` on a small sample grid and confirmed with bounding boxes. Samples outside the surface's
   own shape (a cut-off corner) do not count (D-77).
2. A B1 surface must sample one eligible source and lie within its visible area. Uniform samples can resolve to B2.
   A local Background scene can establish its explicitly declared, pointer-transparent image by combining its scene
   ownership, paint order, and visible image bounds with hit-test evidence. The source's decoded pixels must be opaque,
   and the scene must have a supported crop and no intervening paint. Uncertain compositions use B0.
3. The renderer samples the visible crop of the declared source and composites the result behind the surface's
   content. The source element remains in place.
4. The controller reclassifies affected surfaces after resize, layout, and source changes. Section 9 describes scroll handling.
5. For B1, a small mipmap of the source supplies the luminance samples used for material adaptation (D-75).
6. **Source lifecycle (D-63).** A source that is replaced, removed from the document, or no longer
   declared is released before anything else happens: its video-frame callback is cancelled, it is no longer
   observed, the GPU texture is cleared, and the layers drawn from it are removed, so the CSS material shows
   until a new source has delivered pixels. The optical backend starts only when a surface has usable source pixels.
7. **Media rebinding and source geometry (D-72).** A declared `<picture>` keeps its identity when its
   `<img>` child is replaced; the previous image is released as in rule 6 and only the new one is acquired. Size
   observation belongs to the source registration and ends on every release path. A `<source>` child change of a
   video is a declaration change, not a media change: the layer stays until the element reloads, and the reload
   (`emptied`, `loadstart`, or a same-task `readyState` reset) invalidates before new media can show. The source
   region is computed from the computed `object-fit` and `object-position`; an `object-position` the engine cannot
   evaluate exactly keeps the CSS material, and non-finite geometry never reaches a backend.
8. **Dynamic geometry (D-73).** A layer is valid only for the geometry it was measured with. A
   `style` or `class` change of a surface, a source, or an ancestor; a direction, theme, stylesheet, or size change;
   and a CSS transition or animation hide the affected layers at once and re-measure them in the next pass, without
   re-acquiring source content. While an animation can move a surface or its source, the CSS material shows.
   Changes that produce no event (CSSOM rule edits, Web Animations from script) need `refresh()`.
9. **Layout changes elsewhere (D-81).** Anything on the page can move a surface without touching it. After any
   change the engine compares where its surfaces are, relative to their sources, with where they were measured; only those
   that moved are re-measured. Drawn surfaces follow layout transitions of other elements on the GPU. An element that
   covers a source is noticed when it appears and when it goes.
10. **Surfaces that move in every frame (D-83).** A drawn surface that a pass finds moved, without any other change
   to it, may use samples of the last passes again. A sample stands for its cell of the 3 x 3 grid: it is used while it has
   moved at most half a cell over the source, in at most three passes, and for at most 64 ms. Every pass takes three new
   samples, one in each row and each column; a sample that is not the same source makes the pass take all nine. When the
   surface rests, all nine are taken once more. Every other measurement (a mutation, a size, a style, the first move)
   takes all nine. Consequence: an element that covers a whole row or column of samples is found in the same pass, one that
   covers a single sample within two further passes. The region of the source is computed in every pass, never reused.
11. **Surface registration (D-90).** Manifest entries with a material role, unless `layer` is `false`, and elements with
   `data-surface`; never elements that cannot host a layer (form controls, replaced elements). A surface whose computed
   `backdrop-filter` is `none` is registered and not drawn. The loader uses the same rule, so content and native controls do not
   load the engine. A surface's own contrast target (`--ab-private-text-contrast`) raises the inherited one (D-89). The `text`
   role (display text) is drawn in the shape of its letters (section 8); it never joins a group and never moves like a control
   (D-112).
12. **Surfaces that can scroll (D-96).** A layer is a child of its surface and would scroll away. A surface with something to scroll
   keeps the CSS material (`surface-scrolls`) and is checked again when its content changes; a drawn one whose content fits has
   `overflow: clip` while it is drawn (`data-abgin-fits`).

`data-backdrop-source` is appearance-independent markup: the standard appearance ignores it.

## 5. Quality tiers

| Feature | `lite` | `balanced` | `ultra` |
|---|---|---|---|
| Renderer | CSS material | WebGL 2 for eligible B1 sources | Same as `balanced` |
| Refraction and highlights | CSS tint, blur, and static highlights | Rim refraction, lens magnification, specular and rim highlights | Same effects plus chromatic dispersion |
| Backdrop adaptation | Theme-based CSS material | Tint, dimming, edge lighting, and scattering sampled from the declared source | Same adaptation cadence, with more scattering taps |
| Motion and geometry | Component CSS motion | Spring interaction, morphing, and eligible group merging | Same as `balanced` |

`auto` begins at `balanced` and can reduce resolution or switch to the CSS material under sustained load. A surface is
drawn with the display's device pixels, but at most 2 per CSS pixel: past that a blurred, refracted backdrop looks no
sharper, and a ratio of 3 costs more than twice the pixels of 2. `ultra` draws with all of them.
A tier changes rendering quality while preserving layout, content, and native interactions. `lite` needs
no JavaScript. Both optical tiers sample continuous sources for adaptation at most every 200 ms. Labels
retain their theme color, and the shader raises tint alpha per pixel to its legibility target. Scattering taps
stay inside the visible crop. See the [optical tokens](DESIGN_TOKENS.md#optical-tokens) and the
[material adaptation rules](DESIGN_TOKENS.md#adaptation) (D-58, D-74, D-75).

## 6. Automatic quality selection (`auto`)

1. **Preferences first.** Forced colors: no glass effects. Reduced transparency (media query or
   `data-transparency="reduced"`): opaque material, no engine. Increased contrast
   (`prefers-contrast: more`): `lite` with high-contrast material.
2. **Capabilities.** The loader checks whether its requested backend is supported. CSS handles the
   material when the browser cannot start WebGL 2.
3. **Starting level.** `auto` starts as `balanced` everywhere. No static classification by `devicePixelRatio`, viewport
   area, `navigator.hardwareConcurrency`, `navigator.deviceMemory` [W1], browser name, or renderer string: none of them
   says what drawing a scene costs, and one measurement at start would not either (D-84).
4. **Runtime adaptation (D-84).** What drawing costs is measured on frames that are drawn anyway; see below.
5. **Page visibility.** Hidden pages (`visibilitychange`) and off-screen surfaces
   (`IntersectionObserver`) render nothing.

### Runtime adaptation

Implemented in `packages/glass/src/governor.ts` (a pure function of its samples) and the controller. It applies to
surfaces whose resolved quality is `auto` only: `lite`, `balanced`, and `ultra` are shown as requested whatever they cost.

| Level | Surfaces with quality `auto` |
|---|---|
| `balanced` | As `balanced` (the start) |
| `economy` | The same material drawn with fewer pixels: one device pixel per CSS pixel, from the ratio of at most 2 it is drawn with. Skipped where the ratio is 1 |
| `lite` | The CSS material; layers are removed, and the backend is released after the grace period if nothing else uses it |

- **Sample:** every drawn frame reports its time, the CPU time the engine took in it, whether the engine had asked for it
  in the frame before (then it should have come one display interval later), and how many renders the GPU has not
  finished (fences, read without waiting). No frame is requested to take a sample, and no timer runs while the level is at
  its highest.
- **Overloaded frame:** the engine's CPU time exceeds 75 % of the budget; or the frame is later than 25 ms and the engine's
  CPU time exceeds 50 % of the budget; or the GPU is 3 renders behind. The budget is 16.7 ms, or the time since the last
  frame if that is more than 42 ms: frames that come slowly, because the application or a source wants it so, may take a
  share of the time between them. A late frame alone never counts: the application, or a display with a lower rate, is not
  the engine's load. The budget does not shrink on faster displays.
- **Window:** at least 500 ms and 6 frames, at most 250 ms apart. A window with 75 % overloaded frames is overloaded. Two
  in a row lower the level by one, so sustained overload acts within about a second, and a short one never does.
- **Recovery:** 10 s after a lowering the level is raised by one (one timer). If it is lowered again within 60 s, the next
  wait is twice as long, up to 5 minutes; after a stable period it is 10 s again. A permanent overload therefore causes about
  ten attempts in half an hour, not an oscillation.
- **Pixels:** a level change measures every surface again in the next pass, which redraws it at the new resolution or shows
  the CSS material; a layer never shows pixels of another size, place, or source.
- **Unchanged by it:** layout, content, focus indicators, the legibility floor (per pixel in GPU tiers, in CSS for `lite`),
  interaction, and every preference, which apply first.
- **Backends:** only a backend that reports unfinished renders (`backlog()`) takes part; the WebGL 2 backend does.
  `GlassStats.adaptive` reports the level, the number of changes, and the reason.
- **Limits:** the CPU time of a pass includes layout the application left for it to flush, so an application that dirties
  layout in every frame can lower the level; a 30 Hz display counts as late, so there 50 % of 16.7 ms decides; the GPU time
  itself is not measured, only a growing backlog; thresholds come from one machine and from tests with an artificially slow
  backend. A phone can be checked by hand with the Glass check below.

### Checking a real device

Thresholds like these only prove themselves on real hardware, and a desktop browser can't stand in for a weak phone: a
cloud machine with a software GPU and the CPU slowed six times still scrolled every scene at 60 frames a second. So the
check runs on the device itself.

Open `apps/playground/device-check.html` (after `pnpm --filter @abgin/playground run build`, or from the Glass check
artifact) on the phone and press **Start**. It scrolls two scenes in a frame, five times in all, about half a minute:

| Run | What it shows |
|---|---|
| Standard | The device's own pace, the yardstick for the rest |
| Glass | A list scrolling under a glass app bar and a floating glass tab bar, the common case |
| Glass without blur | The same with `data-transparency="reduced"`, so a gap to Glass is the cost of the blur |
| Optical glass, full quality | The optical engine at `balanced` over a picture: what it costs when nothing adapts |
| Optical glass, automatic quality | The same at `auto`, for twice as long, and the level it ended at |

A frame counts as slow when it takes more than one and a half frames of the display, measured while nothing moves, so
120 Hz and 60 Hz screens are judged alike. Up to 5 % slow frames is smooth, up to 15 % a few hitches, above that it
stutters. The page sums it up in plain words and gives the results as text, with the browser, screen, and GPU, to copy.

The check is not part of a release. Run it when a phone is at hand, best a low-end Android phone and an older iPhone,
to learn how Glass behaves there. Glass passes when it is as smooth as
Standard, or the blur alone is the cost and that is written down; automatic quality passes when it ends smooth wherever
full quality is not. The device details in the results are for reading them, never for choosing a level (D-84).

## 7. Renderer architecture and shared context

- One controller owns at most one optical context per document. Rendering layers are canvases inside
  eligible surfaces or their groups. They follow the surface's stacking order and stay behind its labels
  and controls. A single viewport layer could sit on the wrong side of top-layer dialogs (D-51).
- The controller loads the backend only when a surface can use it. Dirty geometry, media, or interaction
  state requests a frame. A static scene keeps its existing pixels and requests no frames.
- The WebGL 2 backend packs dirty surfaces side by side into a drawing buffer, in batches up to
  2048 × 2048 device pixels. One surface is copied directly. Several share a copy to a detached 2D
  canvas, reducing drawing-buffer readback to once per batch (D-74, D-83).

### Performance model

Each rendering pass limits layout checks, source updates, and draw work.

| Work | When | Bound |
|---|---|---|
| Comparing places (D-81) | After any change in the document, at most 4 times in 16 ms, and once per pass | One rectangle per visible surface |
| Measuring | Surfaces that changed or moved | One style and token read and up to nine hit tests per surface; styles, boxes, scroll anchors, and media geometry of other elements once per pass |
| Hit tests while a surface moves in every frame (D-83) | Passes of a layout animation or of engine motion | Three to nine per surface, see section 4 |
| Uploading | A source's content version changes, or a still image is shown larger than its texture allows | Once; at most 4096 px per side; still images at 1.25 to 2.5 texels per device pixel |
| Reading the backdrop for adaptation (D-75) | Once per content version; every 200 ms and without waiting for continuous content | 128 x 128 texels |
| Adapting the material | Surfaces over other cells of the backdrop, or with other tokens, than in their last draw | 256 cells per shape |
| Drawing | Surfaces whose pixels changed | One draw and one copy per surface, one copy of the buffer per batch |
| Nothing | A scene in which nothing changes | 0 frames requested |

## 8. Geometry, morphing, and merging

- **Shape.** The border box, per-corner radii, and corner exponent define the field used for bevel and surface
  normals. Circular corners use exponent two and squircles use exponent four. Radii follow CSS normalization.
  Elliptical radii and unsupported corner shapes retain the CSS material (D-76, D-77).
- **Letters.** A `text` surface is drawn in the shape of its own letters (D-112). The engine reads where the browser put
  each letter (`Range.getClientRects()`), draws them again in a canvas the size of the layer (one letter at a time, or a
  word at a time for scripts whose letters join), and turns the coverage into a signed distance field with an exact
  Euclidean transform. The shader reads that field instead of its boxes; its gradient comes from central differences, so
  refraction fades out on a stroke's center line. The bevel never goes deeper than a depth most strokes reach, and the
  glass thickness and largest shift shrink with it. Letters carry no label: no legibility floor, no lens. The field is made
  again only when the letters, their fonts, or the layer size change. Vertical writing keeps the CSS material
  (`text-unsupported`).
- **Groups.** Eligible surfaces over one declared source share a layer when the fields come within the merge
  distance. A polynomial smooth union gives them one rim and continuous tint. Legibility applies per member.
  The larger group shader is compiled on first use (D-76).
- **Morphing.** The engine interpolates between a declared origin and the same element's own shape.
  `controller.morph()` can set deterministic progress, while springs can drive progress and merge distance.
  `data-glass-id` is reserved (D-76, D-79, D-97).
- **Component motion.** `componentMotion()` in `@abgin/glass/components` can animate the tab indicator and
  panels with `data-glass-morph`. The panel origin comes from `--ab-glass-morph-width`, `-height`, and
  `-align`. CSS handles motion where no optical layer is drawn, with user preferences applied first (D-97).
- **Transforms.** Layout positions use viewport CSS pixels. Computed lengths start in the element's own
  CSS pixels and are scaled for `transform`, `scale`, and `zoom`, including ancestors. Canvases draw in
  device pixels. Translation and positive scale can use the optical path. Other transforms use CSS (D-78).
- **Direction and motion.** The engine follows the physical geometry of each layout, and the virtual light
  direction stays fixed in LTR and RTL. Motion invalidates the changed geometry or light and reuses the
  backdrop texture. Materialize transitions are deferred (D-79).

## 9. Scroll, resize, and synchronization

Asynchronous scrolling can present a new compositor frame before script draws the matching glass.
Switching to CSS in a `scroll` event was too late in the feasibility tests (D-54).

The optical layer is eligible when the surface and source scroll together, or when script can keep
their motion synchronized in the same frame. Fixed or sticky surfaces over a moving source use the CSS
material. A scroll-driven gate was prototyped but is outside the current implementation.

`ResizeObserver` and layout invalidation remeasure affected surfaces. The controller also compares
surface and source positions when layout changes move them without resizing them.

## 10. GPU resource lifecycle

1. Create the context when the first visible surface needs the optical path. Release the idle engine after
   the loader's grace period, which defaults to two seconds.
2. Reuse one texture per source and upload again when its content changes. Bound textures to 4096 pixels per
   side. Downscale large still images according to their displayed resolution.
3. Release scratch canvases and drawing buffers larger than one megapixel after two seconds without rendering.
   Keep the program, textures in use, and layers until the engine releases them. Delete fences after signaling or
   on idle and disposal. The backend retains at most eight fences (D-74, D-83).
4. On WebGL context loss, remove the optical layers immediately, then attempt one restore. CSS stays visible if
   recovery fails or the context is lost again.
5. Disposal releases textures, buffers, programs, and the context. A total texture-memory budget still needs
   evidence from low-memory devices.

## 11. Fallback behavior

| Condition | Result |
|---|---|
| Standard appearance | No glass CSS rules apply; the engine is never loaded |
| `backdrop-filter` unsupported | Glass surfaces use a more opaque tinted fill with the same border, highlight, and shadow |
| Reduced transparency | Opaque material in the theme's surface color; shape, spacing, and elevation unchanged |
| Increased contrast | Opaque or near-opaque material, solid contrasting border, high-contrast foreground colors |
| Forced colors | No glass effects; system colors and borders; focus indicators follow forced colors |
| Reduced motion | No springs, elastic deformation, or animated blur; state changes cross-fade or apply instantly |
| WebGL 2 unavailable | CSS material |
| WebGL 2 context lost | `lite` until restored |
| Fixed or sticky surface over a scrolling source | CSS material (D-54) |
| Backdrop too bright or too dark for the label at the design tint | The optical shader raises tint on affected pixels using the legibility floor (D-58) |
| Backdrop is cross-origin without CORS | Treated as B0 |
| Declared source removed, replaced, or switched to unknown content (B0) | CSS material at once; GPU resources released after the grace period (D-63) |
| Glass over B0 with a backend that needs declared pixels | No GPU initialization; CSS material (D-63) |
| JavaScript disabled or failed to load | `lite`, which is CSS only |

The built-in material uses [legibility floors](DESIGN_TOKENS.md#legibility-floor) to protect contrast.
Verify custom themes and backgrounds against the [accessibility targets](QUALITY_STRATEGY.md#accessibility).

## 12. Browser support policy

**Core browsers.** Chrome, Edge, Firefox, Safari on macOS, Safari on iOS and iPadOS, and Chrome on
Android. Other Chromium-based Android browsers (for example Samsung Internet) are covered through
their Chromium version ("with downstream" in browserslist) and are not separately guaranteed.

**Standard appearance.**

1. Must work in browsers matching the browserslist query
   `baseline widely available on <release date> with downstream` [W10]. CSS build targets use the same
   query.
2. Features that are not Widely available at the release date may be used only as progressive
   enhancement with a documented fallback. Each component lists such features in
   [COMPONENT_STANDARD.md](COMPONENT_STANDARD.md).
3. Before release, test the current and previous major versions of each core browser.

**Glass appearance.**

1. `lite` uses `backdrop-filter` where available and the specified opaque fallback elsewhere.
2. `balanced` and `ultra` depend on runtime capabilities and scene eligibility. Each release documents the
   tested browser and tier matrix.

**Testing reality.**

- Playwright's WebKit build is a WebKit engine, not Safari: it differs in version, platform integration,
  and GPU path, and on Linux and Windows it does not represent macOS or iOS Safari [W21]. Passing
  WebKit tests is not evidence of Safari compatibility.
- Release testing therefore includes real Safari on macOS (automatable with `safaridriver`, which
  ships with macOS [W22]) and real iOS and Android devices.
- Record the device, OS, browser version, rendering tier, and fallback behavior for optical tests.

<a id="13-phase-01-answers"></a>

## 13. Rendering feasibility

The experiments that informed D-51 to D-59 explain the shipped choices. WebGL 2 refraction over declared
sources agreed with a CPU reference. CSS backdrop filters stayed aligned with compositor scrolling. The
viewport-wide canvas failed top-layer stacking and per-surface contexts exhausted browser limits.

### Measured engine matrix

The historical experiments explored additional browser APIs and reported desktop test results. Their
original matrix is preserved in the project archive. For the current candidate's verification and
limitations, see the [release-readiness summary](../RELEASE_READINESS.md).

## 14. Support matrix

| Scene | Current path |
|---|---|
| Standard appearance | Standard CSS and optional component behaviors |
| Glass with an eligible declared image, video, or canvas | WebGL 2 when enabled and supported, with CSS material available throughout |
| Glass in a local Background with one eligible declared image or picture | WebGL 2 when the opaque crop covers the entire surface and the paint and scroll checks pass |
| Background with composited overlays, unsupported clipping or viewport decoration | CSS material. See the [Background support matrix](../BACKGROUND.md#using-the-image-with-optical-glass). |
| Unknown or uniform backdrop, unsupported geometry, or scrolling relationship | CSS material |
| Reduced transparency, increased contrast, or forced colors | CSS or system colors as required by the preference |
| Glass CSS without `backdrop-filter` | Opaque tinted material |

The desktop browser suite covers production paths in Chrome, Edge, and Playwright Firefox. Genuine Safari,
physical mobile devices, and device-class performance remain part of the release matrix.

## References

- [W1] W3C WebDX Community Group, web-features 3.47.0 (Baseline status data). https://github.com/web-platform-dx/web-features
- [W2] MDN, browser-compat-data 8.1.10. https://github.com/mdn/browser-compat-data
- [W3] MDN, `backdrop-filter`. https://developer.mozilla.org/en-US/docs/Web/CSS/backdrop-filter
- [W4] WICG, HTML-in-Canvas explainer. https://github.com/WICG/html-in-canvas
- [W5] WHATWG HTML Standard, security with canvas elements. https://html.spec.whatwg.org/multipage/canvas.html#security-with-canvas-elements
- [W6] Khronos, WebGL 1.0 specification (origin restrictions, context loss; WebGL 2.0 builds on it). https://registry.khronos.org/webgl/specs/latest/1.0/ (source: https://github.com/KhronosGroup/WebGL/blob/main/specs/latest/1.0/index.html)
- [W7] W3C, WebGPU. https://www.w3.org/TR/webgpu/
- [W8] W3C, Filter Effects Module Level 2 (`backdrop-filter`, backdrop root). https://drafts.fxtf.org/filter-effects-2/
- [W10] browserslist, queries (Baseline queries). https://github.com/browserslist/browserslist#queries
- [W16] Mozilla, Scroll-linked effects. https://firefox-source-docs.mozilla.org/performance/scroll-linked_effects.html
- [W17] WHATWG HTML Standard, update the rendering. https://html.spec.whatwg.org/multipage/webappapis.html#update-the-rendering
- [W21] Playwright, Browsers. https://playwright.dev/docs/browsers
- [W22] Apple, Testing with WebDriver in Safari. https://developer.apple.com/documentation/webkit/testing-with-webdriver-in-safari
