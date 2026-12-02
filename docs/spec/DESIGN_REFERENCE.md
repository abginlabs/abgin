# Design Reference

This reference records the Apple design principles that informed Abgin's optional Glass appearance.
The [rendering strategy](RENDERING_STRATEGY.md) describes the web implementation, and
[design tokens](DESIGN_TOKENS.md) document the controls available to authors.

The source observations were recorded on 2026-11-19.

## Evidence labels

Every statement about behavior carries one of these labels:

| Label | Meaning |
|---|---|
| **[Documented]** | Stated in Apple documentation, the Human Interface Guidelines (HIG), or an official WWDC session. A reference is given. |
| **[Observed]** | Inferred from Apple's public demonstrations or screenshots. |
| **[Abgin]** | An implementation choice in Abgin. |

Nothing in this document describes Apple's internal rendering implementation. Apple has not
published one, and Abgin does not attempt to reproduce it exactly.

## 1. What Liquid Glass is

- **[Documented]** Liquid Glass is a dynamic material that combines the optical properties of glass
  with fluid behavior [A8]. It blurs the content behind it, reflects surrounding color and light,
  and reacts to touch and pointer input in real time [A9].
- **[Documented]** It is introduced as a digital meta-material that bends and concentrates light
  (lensing) rather than scattering it like earlier blur materials [A12].
- **[Documented]** Liquid Glass forms a distinct functional layer for controls and navigation that
  floats above the content layer [A1, A8]. Standard materials (blur and vibrancy) remain for the
  content layer [A1].
- **[Documented]** There are two variants: *regular*, which blurs and adjusts luminosity to keep
  foreground content legible and adapts to its background, and *clear*, which is highly translucent,
  has no adaptive behaviors, and needs a dimming layer for legibility [A1, A12].

## 2. Behavioral principles

### 2.1 Layering and placement

- **[Documented]** Use glass for the navigation and control layer, not the content layer. An
  exception is transient interaction: slider and toggle knobs take on glass while being dragged [A1, A8].
- **[Documented]** Avoid glass on glass. Do not apply the material to both an element and the
  element placed on top of it [A12].
- **[Documented]** Use glass sparingly on custom controls and limit it to the most important
  functional elements [A1, A8].
- **[Abgin]** Component CSS assigns each component a *surface role* (bar, control, overlay,
  container). In the glass appearance, bars, overlays, and controls receive glass; content containers
  such as cards and tables keep a standard material unless `data-surface` assigns another role; a
  control placed on a glass surface draws no material of its own. Authors scope `data-appearance` to
  choose where glass appears. See [COMPONENT_STANDARD.md](COMPONENT_STANDARD.md#4-surface-roles).

### 2.2 Optics: lensing, refraction, highlights, shadows

- **[Documented]** Lensing (the warping and bending of light by a transparent object) is the primary
  way the material defines itself [A12].
- **[Documented]** Highlights come from light sources in a virtual environment, respond to the
  element's geometry, and in some cases to device motion [A12].
- **[Documented]** Shadows adapt to the backdrop: more opaque over text, lighter over solid light
  backgrounds [A12].
- **[Documented]** Larger glass elements (menus, sidebars) simulate a thicker material with deeper
  shadows, more pronounced lensing and refraction, and softer light scattering [A12].
- **[Documented]** The WWDC 2026 refinements added a darkened edge, brighter specular highlights,
  more effective diffusion of complex content behind the material, and more uniform refraction
  [A14, A15].
- **[Observed]** Displacement appears concentrated near the edges of a surface, with a mostly
  undistorted interior.
- **[Abgin]** Optical parameters are defined as tokens with explicit units: virtual thickness, rim
  (bevel) width, refractive index, dispersion, specular intensity, and light direction. See
  [DESIGN_TOKENS.md](DESIGN_TOKENS.md#optical-tokens).
- **[Abgin]** Refraction uses eligible declared source pixels. The CSS material handles arbitrary HTML.

### 2.3 Adaptivity and color

- **[Documented]** By default the material has no inherent color and takes on color from content
  behind it [A2].
- **[Documented]** Small elements such as toolbars and tab bars switch between light and dark
  appearances based on the content underneath. Symbols and text on them become darker over light
  content and lighter over dark content. Larger elements adapt but do not flip, and appear more
  opaque to preserve legibility [A2, A12].
- **[Documented]** Tint is reserved for emphasis, such as a primary action. The system maps a chosen
  color to a range of tones based on the brightness of the content underneath [A2, A12].
- **[Documented]** Prominent buttons receive color on the background rather than the label; keep
  prominent buttons to one or two per view [A2, A7].
- **[Abgin]** Semantic modifiers such as `btn-primary` use the same class in both appearances. Optical
  material adapts to eligible declared source pixels while preserving the theme's label color.

### 2.4 Shape and concentricity

- **[Documented]** Three shape types build concentric layouts: fixed (constant corner radius),
  capsule (radius equals half the height), and concentric (radius equals the parent radius minus
  padding) [A13].
- **[Documented]** Controls nest into the rounded corners of their containers to maintain
  concentricity [A8, A12].
- **[Abgin]** Radius tokens implement the same three types, and nested containers compute a
  concentric radius from the parent radius and inset. See
  [DESIGN_TOKENS.md](DESIGN_TOKENS.md#radius-and-concentricity).

### 2.5 Morphing and merging

- **[Documented]** Shapes inside a glass container blend as they approach each other. The container's
  spacing value controls when blending begins [A10, A11].
- **[Documented]** Morphing occurs during transitions between views. Identity values (in SwiftUI,
  `glassEffectID`) associate shapes across transitions. Distant shapes use a "materialize"
  transition instead of morphing [A9, A10].
- **[Documented]** Glass objects appear and disappear by gradually changing the strength of light
  bending and lensing, rather than by fading [A12].
- **[Documented]** Rendering several glass elements inside one container improves performance and
  enables morphing; too many containers or uncontained effects degrade performance [A9].
- **[Abgin]** A *glass group* (one container element) is the unit of merging and shared rendering.
  Surfaces in a group may merge when closer than a merge-distance token. See
  [RENDERING_STRATEGY.md](RENDERING_STRATEGY.md#8-geometry-morphing-and-merging).

### 2.6 Interaction and motion

- **[Documented]** Glass responds to interaction by flexing and brightening, with a gel-like
  flexibility; light spreads from the touch point to nearby glass [A12].
- **[Documented]** Motion responds to direct touch with greater emphasis than to trackpad
  interaction [A3].
- **[Documented]** Buttons morph into menus and popovers they present [A8, A12].
- **[Documented]** Let people cancel motion; avoid motion for frequent interactions; motion must not
  be the only way to communicate information [A3].
- **[Abgin]** Interaction feedback is a material-layer effect driven by springs, never a change to
  layout geometry. Pointer type (`touch`, `pen`, `mouse`) scales response strength.
- **[Abgin]** In the standard appearance, motion uses CSS transitions with spring presets compiled to
  `linear()` easing. No JavaScript motion engine is required.

### 2.7 Scroll edges and bars

- **[Documented]** Scroll edge effects dissolve content as it scrolls beneath floating glass
  elements, and switch to dimming when darker content scrolls under. They are not decorative and
  should not be used without floating UI. Two styles exist, soft and hard; do not mix them [A12, A13].
- **[Documented]** Tab bars can minimize when content scrolls and expand when scrolling in the
  opposite direction [A6, A8].
- **[Documented]** Toolbar items are grouped by function, with at most about three groups [A5].
- **[Abgin]** Fixed and sticky bars over moving content use CSS material, which stays aligned with
  compositor scrolling.

### 2.8 Accessibility

- **[Documented]** Reduce Transparency makes the material frostier and obscures more content.
  Increase Contrast makes elements predominantly black or white with a contrasting border.
  Reduce Motion decreases the intensity of some effects and disables elastic properties [A12].
- **[Documented]** A user setting chooses a preferred look for Liquid Glass [A1, A8]. In the 27
  releases this became a slider from "ultra clear" to "fully tinted" [A14, A15]. In 26.1 it was a
  Clear or Tinted choice, according to press reports [S1].
- **[Documented]** Minimum contrast ratios in the HIG: 4.5:1 for text up to 17 pt, 3:1 for larger or
  bold text [A4]. Reduce Motion guidance: tighter springs, gesture-tracked animation, fades instead
  of positional transitions, and no animating into or out of blurs [A4].
- **[Abgin]** Accessibility settings are modifiers on the material, not separate themes:
  reduced transparency produces an opaque material with the same shape and spacing; increased
  contrast adds a solid border and forces high-contrast foreground colors; reduced motion removes
  springs and elastic deformation. See [DESIGN_TOKENS.md](DESIGN_TOKENS.md#accessibility-tokens).
- **[Abgin]** Applications can expose a transparency preference through `data-transparency` where the
  browser does not provide `prefers-reduced-transparency`. See the
  [capability inventory](RENDERING_STRATEGY.md#2-capability-inventory).

### 2.9 Hardware-dependent fallback

- **[Documented]** Liquid Glass effects require recent hardware on some platforms: on tvOS, Apple TV
  4K (2nd generation) and newer support the effects, and older devices keep the previous
  appearance [A8].
- **[Abgin]** Quality tiers and automatic downgrade follow the same principle. A device that cannot
  render the full effect gets a correct, simpler surface. See
  [RENDERING_STRATEGY.md](RENDERING_STRATEGY.md#5-quality-tiers).

## 3. Platform differences relevant to the web

| Apple platform behavior | Web platform situation | Consequence for Abgin |
|---|---|---|
| The system compositor renders glass over any app content. | Pages cannot read pixels behind arbitrary elements. The browser composites `backdrop-filter`. | Abgin uses CSS for unknown content and optical rendering for eligible declared sources. |
| Glass is drawn by the OS with access to device motion, ambient light, and display characteristics. | Device orientation APIs need permission on iOS; ambient light is not available. | Highlights use a configurable virtual light. Device-motion lighting is out of scope. |
| One system renderer serves every glass element. | Each WebGL context is separate. Browsers limit active contexts and can lose them. | One shared renderer per document; no per-component GPU contexts. |
| Accessibility settings (Reduce Transparency, Increase Contrast, Reduce Motion) reach every app. | Media query support varies. | Abgin honors supported queries and supplies an explicit transparency preference attribute. |
| Controls use system fonts (SF Pro) and SF Symbols. | SF Pro and SF Symbols are licensed for Apple platforms; Abgin must not distribute them. | Abgin uses `system-ui` font stacks and ships no Apple fonts, symbols, or icons. |
| Glass appears on platforms with consistent pointer models. | The web mixes mouse, touch, pen, and keyboard on the same page. | Response strength depends on `PointerEvent.pointerType`; every interaction has a keyboard path. |

## 4. Mapping to Abgin features

| Apple design principle | Abgin behavior |
|---|---|
| Functional material for controls and navigation | Bar, control, overlay, and container roles |
| Clear and regular materials | `data-material` presets `regular`, `clear`, and `frosted` |
| Lensing, refraction, and highlights | An optional WebGL 2 backend with optical tokens |
| Tinting and backdrop adaptivity | Semantic color modifiers and source-dependent tint, dimming, edge lighting, and scattering |
| Concentric shapes | Radius tokens and concentric radius computation |
| Merging and morphing | Eligible surfaces in one Glass group merge. A surface can morph within its own element |
| Interactive flexing | Spring-driven material response |
| Preferences and hardware fallback | Media queries, explicit preference attributes, and quality tiers |

## 5. Uncertainties

1. Apple's documentation describes observable behavior and APIs. Abgin uses its own optical models.
2. How Apple computes adaptive tint and the light/dark flip threshold is not documented.
3. The WWDC 2026 changes ("more uniform refraction", darkened edge, brighter speculars) are described
   qualitatively; parameter values are unknown.
4. The 26.1 Clear/Tinted setting is known from press coverage [S1], not from an Apple page retrieved
   for this document. The 27 slider is documented by Apple [A14, A15].
5. Whether web users expect Apple-like glass on non-Apple devices is a product question, not a
   technical one. Abgin keeps glass optional and themeable for this reason.

## 6. Intellectual property

- **[Abgin]** No Apple source code, images, icons, fonts, sounds, or design-kit assets are copied or
  redistributed. Design kits and Icon Composer outputs are not used as inputs.
- **[Abgin]** "Liquid Glass" names Apple's material. Abgin's public API uses the generic word
  `glass`; documentation may say the appearance is inspired by Apple's Liquid Glass design language,
  with attribution. See [DECISIONS.md](../DECISIONS.md) (naming review).

## References

Apple sources (official):

- [A1] Apple, Human Interface Guidelines: Materials (change log: updated 2025-09-09). https://developer.apple.com/design/human-interface-guidelines/materials
- [A2] Apple, Human Interface Guidelines: Color, section "Liquid Glass color" (updated 2025-12-16). https://developer.apple.com/design/human-interface-guidelines/color
- [A3] Apple, Human Interface Guidelines: Motion (updated 2025-09-09). https://developer.apple.com/design/human-interface-guidelines/motion
- [A4] Apple, Human Interface Guidelines: Accessibility. https://developer.apple.com/design/human-interface-guidelines/accessibility
- [A5] Apple, Human Interface Guidelines: Toolbars (updated 2025-12-16). https://developer.apple.com/design/human-interface-guidelines/toolbars
- [A6] Apple, Human Interface Guidelines: Tab bars (updated 2026-06-08). https://developer.apple.com/design/human-interface-guidelines/tab-bars
- [A7] Apple, Human Interface Guidelines: Buttons (updated 2025-12-16). https://developer.apple.com/design/human-interface-guidelines/buttons
- [A8] Apple Developer Documentation: Adopting Liquid Glass. https://developer.apple.com/documentation/technologyoverviews/adopting-liquid-glass
- [A9] Apple Developer Documentation: Applying Liquid Glass to custom views. https://developer.apple.com/documentation/swiftui/applying-liquid-glass-to-custom-views
- [A10] Apple Developer Documentation (SwiftUI): `Glass`, `glassEffect(_:in:)`, `GlassEffectContainer`, `glassEffectID(_:in:)`. https://developer.apple.com/documentation/swiftui/glass
- [A11] Apple Developer Documentation (UIKit): `UIGlassEffect`, `UIGlassContainerEffect`. https://developer.apple.com/documentation/uikit/uiglasscontainereffect
- [A12] Apple, WWDC25 session 219: Meet Liquid Glass (transcript). https://developer.apple.com/videos/play/wwdc2025/219/
- [A13] Apple, WWDC25 session 356: Get to know the new design system (transcript). https://developer.apple.com/videos/play/wwdc2025/356/
- [A14] Apple, WWDC26 session 102: Platforms State of the Union (transcript). https://developer.apple.com/videos/play/wwdc2026/102/
- [A15] Apple, iOS 27 overview page ("Design refinements"). https://www.apple.com/os/ios/

Secondary source (not Apple):

- [S1] TechCrunch, "Apple will let users roll back the Liquid Glass look with new Tinted option", 2025-10-20. https://techcrunch.com/2025/10/20/apple-will-let-users-roll-back-the-liquid-glass-look-with-new-tinted-option
