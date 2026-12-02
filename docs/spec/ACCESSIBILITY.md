# Accessibility and Responsive Behavior

Abgin uses native semantics, shared keyboard and focus behavior, logical layout, and responsive styles across
both appearances. The target is WCAG 2.2 level AA [A1]. Automated tests cover fixture behavior and a subset of
the criteria. The manual assistive-technology and physical-device checks remain open.

See the [component contract](COMPONENT_STANDARD.md#7-accessibility-contract), the
[quality strategy](QUALITY_STRATEGY.md#accessibility), and the [release-readiness summary](../RELEASE_READINESS.md).

## 1. Principles

1. **Native HTML first.** Semantics, focus, activation, and forms are the browser's. ARIA is added only where HTML has no
   equivalent, and a role is never added to an element that has the semantics already.
2. **Consistent semantics.** Appearances and rendering tiers use the same markup and behavior. Browser tests compare the
   accessibility tree in Standard, CSS Glass, and optical Glass fixtures.
3. **Decoration is invisible to assistive technology.** Engine layers are `aria-hidden`, not focusable, and not hit-testable.
   Motion and light add to focus indicators and states; they never replace them.
4. **No state by color, transparency, or motion alone.** Each state has a text, shape, or border cue of its own, which also
   holds in forced colors.
5. **Preferences only reduce.** A page cannot turn on motion or transparency that the user turned off.
6. **Everything works without gestures.** Drag is decorative; an application must offer another way to anything it attaches to
   one.

## 2. Keyboard

- Interactive elements are reachable with Tab in document order. Positive `tabindex` values are not used. A control that is
  unavailable but must stay discoverable uses `aria-disabled="true"` (focusable, described by its reason); `disabled`
  removes it from the order.
- Activation is native: Enter and Space on buttons, Enter on links. The engine listens passively and shows a response; it never
  activates, prevents, or repeats an activation. The only click it prevents is the pointer click that ends a drag.
- Composite widgets (toolbar, tab list, menu, radio-like groups) are one Tab stop with roving focus:
  `rovingFocus()` of `@abgin/ui/focus`. Keys follow `navigationIntent()` of `@abgin/ui/keyboard`:

| Key | Horizontal widget | Vertical widget |
|---|---|---|
| Arrow toward the inline end (`ArrowRight` in LTR, `ArrowLeft` in RTL) | next | - |
| Arrow toward the inline start | previous | - |
| `ArrowDown`, `ArrowUp` | - | next, previous (never reversed) |
| `Home`, `End` | first, last | first, last |

  Keys with a modifier, composing keys (IME), and keys handled already are left alone, and so are arrow keys inside text
  fields, selects, sliders, and editors. That the arrow toward the inline end means "next" in RTL is an Abgin rule
  (the Authoring Practices [A2] do not address it). It is implemented and tested here; validation with RTL users and
  screen readers is open (section 9).
- Escape closes the topmost dismissible layer. Native dialogs and popovers do this; a custom one uses the same rule, and a
  running drag is cancelled by Escape first.

## 3. Focus

- **Indicator:** `:focus-visible` shows a 2 px ring in the theme's focus color with a contrasting halo
  (`--ab-focus-*`, DESIGN_TOKENS.md), on every focusable element, in every appearance, outside the element, so no glass layer
  covers it. Forced colors use `Highlight`. Component CSS that sets `box-shadow` keeps the halo in its `:focus-visible` rule.
- **Not obscured (2.4.11):** pages with sticky or fixed bars set `scroll-padding-block` to the bar's size.
- **Focus is never moved without a user action,** and never lost: engine layers are inserted and removed without touching the
  focused element, through appearance, theme, direction, preference, and context-loss changes (tested).
- **Navigation and overlay components**

| Component | Focus contract |
|---|---|
| Modal, drawer | `<dialog>` with `showModal()`: the page becomes inert, focus goes to the first focusable element or `autofocus`, Escape closes, focus returns to the invoker. No script trap. Labelled by its title |
| Popover | `popover` attribute: not modal, Tab continues into it and out again, light dismiss, focus returns to the invoker |
| Menu (`role="menu"`) | Opened by a button with `aria-haspopup="menu"` and `aria-expanded`; focus moves to the first item (last with `ArrowUp`); vertical roving focus, typeahead; Tab and Escape close; focus returns to the button |
| Tabs | Horizontal roving focus; the selected tab is the Tab stop; the panel is labelled by its tab and focusable when it has no focusable content |
| Navigation | Links in a `<nav>` with a name; `aria-current="page"`; collapsed menus are native disclosures |
| Tooltip | Shown on hover and focus, dismissed with Escape, hoverable, never the only place of information |
| Toolbar | Roving focus along its axis; text fields keep their arrow keys; disabled controls are skipped, unavailable ones are not |
| Toast | Never takes focus; timers stop while it is read; Escape closes the focused one; focus goes to the next toast or back to where it was |

- **Where the platform does not return focus** (removed content, custom overlays): `rememberFocus()` of `@abgin/ui/focus`
  restores the element, a fallback, or the nearest remaining ancestor, and does nothing when the user moved focus meanwhile. Overlay
  sessions (D-93) use it when an open overlay or the control that opened it is removed, and for popovers inside popovers, where the
  platform does not restore focus.

## 4. Names, states, and announcements

- A visible label is the name; an `aria-label` contains the visible text (2.5.3). Icon-only controls have an `aria-label`, and
  their glyph is `aria-hidden`.
- `aria-pressed="true"` shows a ring besides the color, `disabled` and `aria-disabled` dim and use `GrayText` in forced
  colors. Busy buttons show a spinner and keep their name; invalid controls have a thicker border and a message with a mark of
  its own (`field-error`); read-only fields have a dashed border; checked, indeterminate, and selected states have a mark, a place, or a
  line besides the color. The component pages describe these cues.
- Changes that no focused or visible element conveys are announced with `createAnnouncer()` of `@abgin/ui/announce`: a polite
  (or, for errors, assertive) live region, created with the first message. Visible text in `role="status"` is preferred.
  Messages from an open modal dialog need the dialog as the announcer's root, because the rest of the page is inert.

## 5. Direction

- `dir` on any element, `dir="auto"`, and runtime changes work at any depth with the same markup. CSS uses logical properties
  (Stylelint and a build test). `--ab-direction-sign` is `1` or `-1` and is resolved from the `dir` attribute and
  inheritance; only `dir="auto"` and `<bdi>` use `:dir()`. Build tools that lower `:dir()` to lists of languages for old
  targets (Vite's default target does) therefore cannot override an explicit direction (found in this phase, tested with a
  Vite build).
- What reverses, and what stays physical:

| Reverses with the direction | Stays physical |
|---|---|
| Layout, spacing, alignment, inline borders | `data-glass-drag="x"` and the pointer: a surface follows the finger |
| Arrow keys of horizontal widgets | `ArrowUp`, `ArrowDown`, wheel, scroll gestures |
| `inline` targets of `motion.animate()`, drawers, inline transitions (`--ab-direction-sign`) | `x` targets, `left` and `right` keywords of morph alignment |
| Popup alignment (`inline-start`, `inline-end`) | `block-start`, `block-end` (top, bottom) |
| Glyphs that point along the inline axis (`mirror-rtl`) | Symmetric and vertical glyphs, check marks, clocks, media controls, logos, text, and the virtual light of the optics |
| The part of a source behind a surface (it follows the mirrored layout) | The source image itself |

- **Popups:** placement is `<side> <align>` with `block-start`, `block-end`, `inline-start`, `inline-end` and `start`, `center`,
  `end`; CSS anchor positioning or the fallback script maps them with `physicalSide()` of `@abgin/ui/direction` when it
  places, not when it opens, so a direction change is followed. Without room it flips with `oppositeSide()`.
- **Mixed text:** text of unknown direction goes into `<bdi>` or `dir="auto"`. A label with inline markup is one element inside
  the control (`<button class="btn"><span>...<bdi>...</bdi></span></button>`), because the control is a flex container.
  Numbers need nothing; codes and paths get `dir="ltr"`.

## 6. Responsive layout

- **Widths:** 320 CSS px and up, without horizontal scrolling or loss (1.4.10). 400% zoom of a 1280 px window is the same case.
- **Order of means:** intrinsic layout (wrapping flex rows, grid with `minmax()`), then container queries, then media queries,
  and script only where CSS cannot do it (the positioning fallback).
- **Query containers:** `class="responsive"` makes an element the container `abgin`:
  `@container abgin (inline-size >= 40rem) { ... }`. Components adapt to their container, not to the viewport. Breakpoints are
  the same for both: 40, 48, 64, 80, and 96 rem (`--ab-breakpoint-*` for script; queries need the literal value). Queries
  use `rem`, so they follow the user's text size.
- **Text:** sizes are in `rem`. No fixed height around text: controls use a minimum size. Words that are too long for
  their line break. A bare button label does so in narrow viewports and containers only; a label in an element of its own
  everywhere. Text spacing overrides (1.4.12) and 200% text lose nothing (tested).
- **Rows of controls wrap** (`flex-wrap: wrap`).
- **Targets:** `--ab-target-min` (24 px, 2.5.8) and, with `pointer: coarse`, `--ab-target-coarse` (44 px), in both axes.
- **Phones:** bars and full-width content respect `env(safe-area-inset-*)`; full-height layouts use `dvh` with an `svh`
  minimum. Orientation is never locked.
- **Glass:** a layout change of any cause re-measures the surfaces that moved and nothing else, without a stale frame where
  the browser reports the change before painting (D-81, RENDERING_STRATEGY.md section 9). Where alignment cannot be
  guaranteed the CSS material shows.

## 7. Preferences

| Preference | System | Attribute (where the system has none) | Effect |
|---|---|---|---|
| Reduced motion | `prefers-reduced-motion` | `data-motion="reduced"` | No springs, deformation, movement, or drag; running ones end on their targets at once (merges included); pressed controls change color and light only; transitions are instant |
| Reduced transparency | `prefers-reduced-transparency` (Chromium) | `data-transparency="reduced"` | Opaque material without filters; layers are removed at once and the GPU backend is released after the grace period |
| Contrast | `prefers-contrast: more` | No Abgin attribute | As reduced transparency, plus borders in the label color |
| Forced colors | `forced-colors: active` | - | No material at all; borders and system colors carry the states; the focus ring is `Highlight` |
| Color scheme | `prefers-color-scheme` | `data-theme` | `auto` follows the system at any depth; an explicit theme wins |

- Precedence: for motion and transparency the system's preference always applies, an author can only reduce further, and a
  nested `auto` does not undo a reduction (D-27). For the theme and the appearance the nearest attribute wins.
- All of them can change at any time, with the engine running; a change costs one pass and leaves no frame loop.

## 8. Touch and pointers

- Mouse, touch, pen, and keyboard are equal. No function depends on hover; hover styles are in `@media (hover: hover)`.
- `touch-action` is `auto` on ordinary controls: scrolling and zooming start anywhere. A draggable surface claims its own axis
  only, and only while the engine drives it and motion is not reduced.
- A press ends on release, cancellation, lost capture, context menu, leaving, blur, or removal.
- Text selection, forms, and native drag and drop are untouched, except native drag of a surface being dragged.

## 9. Ownership of transforms

While the motion engine moves or scales an element (D-82):

| Property | Owner |
|---|---|
| Inline `translate`, `scale` | Shared: they hold the author's value composed with the engine's. Author values written meanwhile (inline, or through a class) become the new base at once and remain at rest |
| `transform`, `rotate`, `position`, insets, margins | The author; the engine never writes them (`position: relative` is set only on a static surface with a layer, and restored) |
| `transition` or `animation` of `translate`, `scale`, or `all` | The author's wins: the engine applies its target at once, shows the CSS material until the transition ends, reports `motion.inspect(el).conflict`, and warns once in the console |
| `!important` `translate` or `scale` | The author's wins; the engine cannot move the element |

Integration patterns: animate other properties on a surface; put application movement on a wrapper around the surface; or call
`motion.animate()` instead of a transition. The layer is a child of the surface and is measured from it, so hit testing and the
glass stay with the element in every case (tested).

## 10. Testing

| What | How | Where |
|---|---|---|
| Rules | axe-core (WCAG 2.0 to 2.2 A and AA) in 9 configurations of the accessibility page and the existing pages | `accessibility.e2e.ts`, `accessibility-page.e2e.ts` |
| Accessibility tree | Snapshots compared between appearances and directions | `accessibility-page.e2e.ts` |
| Keyboard, focus | Real key presses in three appearances; painted focus indicators | `accessibility-page.e2e.ts`, `ui-accessibility.e2e.ts` |
| Reflow, text size, spacing, targets | 320, 375, 768, 1024, 1440 px, both directions, two appearances | `accessibility-page.e2e.ts` |
| Preferences | Changed while the engine runs | `glass-preferences.e2e.ts` |
| Layout changes | 24 causes, every painted frame | `glass-layout.e2e.ts` |
| Author transforms | Every frame: layer and hit target | `glass-ownership.e2e.ts` |
| Direction | Package CSS and a Vite build | `direction.e2e.ts` |
| Core components | Contrast of all text and boundaries measured in both themes and appearances, focus of every control, targets, keyboard, forms, mirrored geometry of every element, preferences, five widths, 200 % text, axe | `components.e2e.ts`, `components-page.e2e.ts` |
| Integrations | Keyboard and focus behavior, RTL placement, server-side validation, and behavior after DOM morphs, page swaps, hydration, and inserted HTML. Tailwind fixtures compare computed styles with `@abgin/css` | `tests/consumers/`, `tailwind.e2e.ts`, `auto.e2e.ts` |

axe's `color-contrast` is off in forced colors: it reads Chromium's `-webkit-text-fill-color`, which keeps the authored color
while the system color is painted; the painted contrast is measured instead.

### Manual checklist

Start the Playground with `pnpm run dev` and open `accessibility.html`. For each check, record the browser, OS, device,
assistive technology, date, and result.

1. **Screen readers** (NVDA with Firefox and Chrome, VoiceOver with Safari on macOS and iOS, TalkBack with Chrome), once per
   appearance: headings and landmarks; every button's name, role, and state (pressed, unavailable, disabled); the toolbar;
   the dialog's name and focus return; the announcement; the form's hint and status; Persian and Arabic labels read in their
   language, in order.
2. **RTL users:** arrow keys of the toolbar in RTL match expectation.
3. **Keyboard only:** the whole page in each appearance; the focus indicator is always visible and never covered.
4. **Zoom:** 200% and 400% browser zoom, and 200% text size of the browser or system.
5. **High contrast:** Windows contrast themes (all four) and Firefox's color override.
6. **Reduced motion and transparency** from the operating system, switched while the page is open.
7. **Touch:** phone and tablet, both orientations: scrolling that starts on controls, target comfort, no accidental drags.
8. **Voice control:** "click Save changes" works by visible label.
9. **Cognitive and vestibular review:** morphs, merges, and drags are not disorienting; nothing flashes.

For core components, use `components.html` in each appearance.

1. **Screen readers:** name, role, state, and description of every form control, also invalid, read-only, and disabled; the switch; the
   group of radio buttons; the accordion; table headers while moving through cells; the required mark is not read; the spinner is silent.
2. **Keyboard:** every control in the order of the page; range and radio keys in RTL; the scrolling table region.
3. **Forms:** autofill colors, password managers, spell checking, and the native lists of selects in both themes.
4. **Touch:** 44 px targets; checks and toggles next to each other; no zoom on focus.
5. **High contrast and forced colors:** toggles, selected rows, invalid fields, and progress are distinguishable.
6. **Text:** 400 % zoom, 200 % text size, and text spacing (1.4.12) with long labels.

For navigation and overlays, use `components.html` and `app.html` in each appearance.

1. **Screen readers** (NVDA, JAWS, Narrator, VoiceOver on macOS and iOS, TalkBack): the menu button and its state; a menu, its items, checked
   and unavailable ones, and submenus; tabs, their number and panels; the toolbar as one group; the current page in the navbar, breadcrumbs,
   and pagination; a modal's name and description, that the page behind is not read, and where focus returns; a drawer of each kind; a tooltip
   as a description; a toast, once, also while a modal is open.
2. **Keyboard only:** the application demo from start to end: create, delete, undo, filter, details, pages, settings.
3. **RTL users:** arrow keys of tabs, toolbars, and submenus; the side of drawers; mixed Persian and English rows.
4. **Touch:** opening and closing every overlay; holding a control for its tooltip; that the page behind a modal does not scroll, also with
   the on-screen keyboard and in both orientations; safe areas.
5. **Zoom and text:** 400 % zoom and 200 % text with each overlay open.
6. **High contrast, forced colors, reduced motion and transparency**, switched while an overlay is open.
7. **Voice control:** "click File", "click New project", and the buttons of a toast.

For integrations, build the [examples](../../examples/README.md) and run the relevant checks with assistive technology.

1. **Screen readers:** a Livewire update (the count in a tab's name, a validation error) and a toast dispatched by the server are read once;
   focus stays where it was during a morph; after `wire:navigate` the new page's title and main landmark are reached.
2. **React and Vue:** after hydration and after a component is shown again, its tabs are read with their number and state.
3. **Django and Blade forms:** each error is read with its field (`aria-describedby`), and focus can reach the first invalid field.
4. **Tailwind:** verify focus indicators, target sizes, and text over glass with Tailwind's preflight. When utilities
   override component colors, verify the resulting contrast in the application.
5. **Right to left** in each example, with Persian or Arabic content.

## 11. Open items

The remaining release checks include screen readers, voice control, genuine Safari, touch devices, and keyboard
mapping with RTL users. Follow the checklist above for navigation, overlays, and the packed integrations.
See the [release-readiness summary](../RELEASE_READINESS.md).

The Glass controller needs `refresh()` after changes it cannot observe, such as CSSOM rule edits or source occlusion
caused without a change to the affected element.

## References

- [A1] W3C, Web Content Accessibility Guidelines (WCAG) 2.2. https://www.w3.org/TR/WCAG22/
- [A2] W3C WAI, ARIA Authoring Practices Guide. https://www.w3.org/WAI/ARIA/apg/
