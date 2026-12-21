# Write a design language

A design language, or pack, is one stylesheet. It fills in a short list of tokens, the surface slots, and every
component reads them. You don't write a rule for a single component, so a pack is small (the test pack in this
repository is 253 bytes compressed) and works with components that come out after it.

This guide builds a pack called Legible: solid surfaces and strong edges, for people who want every surface to be
easy to tell apart. The finished files are in `tests/packs/legible/`.

The pack format is stable: the names of the slots and the manifest stay as they are here. New slots may be added, and
each has a value without your pack, so a pack you write now keeps working.

## A pack or a style?

A **pack** only fills in the slots. It never writes a rule for a single component, so it stays small, works with
components that come out after it, and anyone can write one by following this guide. Glass is a pack.

A **style** goes further: it may redraw components, with a rule for the buttons, another for the switches. That is
how the four looks of `@abgin/styles` are made ([Styles](STYLES.md)). In return a style is held to more: its own
conformance test (`tests/browser/styles.e2e.ts`), a size limit of about 17 KB compressed, and the work of keeping up
with every component. Start with a pack. If the slots can't say what you need, tell us before you write a style.

## 1. Start the stylesheet

Everything goes in the `abgin.design` layer, on one selector: the value of `data-design` that turns your pack on.

```css
@layer abgin.design {
  [data-design="legible"] {
    --ab-surface-overlay-fill: var(--ab-color-base-100);
    --ab-surface-overlay-edge: var(--ab-color-base-content);
    --ab-surface-overlay-shadow: 0 0 0 1px var(--ab-color-base-content);
    --ab-surface-overlay-backdrop: none;
  }
}
```

Use the theme's color tokens (`--ab-color-base-100`, `--ab-color-primary`, and so on) rather than your own colors.
Then your pack works with every theme, light and dark, and the contrast checks still hold.

## 2. Fill in every slot

There are six surface roles. Each slot says what a role is made of:

| Role | Slots | What reads it |
|---|---|---|
| overlay | `fill`, `edge`, `shadow`, `backdrop` | Menus, popovers, modals, drawers, sheets, toasts |
| bar | `fill`, `edge`, `shadow`, `backdrop` | Navbar, toolbar, tab bar, sidebar |
| control | `fill`, `shadow`, `shadow-pressed` | Buttons (shadow only), carousel and sheet buttons |
| container | `fill`, `edge`, `shadow` | Cards, stats |
| region | `fill`, `edge`, `shadow` | Quiet groups, a step below a card: lists, accordions, tables |
| well | `fill`, `edge`, `shadow` | Surfaces pressed into the page: text fields, search, segmented control, stepper |

The names follow one pattern, `--ab-surface-<role>-<slot>`. The [full table](spec/DESIGN_TOKENS.md#surface-slots)
says exactly which component reads which slot.

A few rules keep the components working:

- **Shadows add to the component's own.** A bar's shadow slot goes in front of the bar's own shadow. To change how
  high every raised surface looks, redefine `--ab-elevation-1` to `--ab-elevation-4` instead.
- **Wells are the exception.** They have no height of their own, so `--ab-surface-well-shadow` is their whole
  shadow. An inset shadow makes them look pressed in.
- **To add nothing, use `initial`.** Never leave a shadow slot empty or set it to `none`. The browser would drop the
  whole shadow list, and the surface would lose its own shadow and its focus ring.
- **One slot sets the whole role.** If menus and modals should look different, the contract is missing something.
  Open an issue rather than adding component rules.

## 3. Reset the slots everywhere else

A Standard or Glass region inside your pack must start clean. Add a second rule that sets every slot back to
`initial` on any other design:

```css
@layer abgin.design {
  :where([data-design]:not([data-design="legible"])) {
    --ab-surface-overlay-fill: initial;
    --ab-surface-overlay-edge: initial;
    /* …every slot you set above… */
  }
}
```

Keep the `:where()`. It gives the rule no specificity, so two packs loaded on one page don't cancel each other.

## 4. Pick the dials, if you want to

A pack can give the [dials](DESIGN_LANGUAGES.md#turn-the-dials) a starting point. A soft, friendly pack might start
rounder; a dense tool might start compact:

```css
[data-design="puffy"] {
  --ab-roundness: 1.5;
  --ab-density: 1;
}
```

`--ab-roundness` goes from 0 (square) to 2, and `--ab-density` is -1, 0, or 1. An application's `data-shape` and
`data-density` always win over your values.

A pack may also change other shared tokens, such as the elevations. Those reach everything inside your region,
nested regions too, because only the slots are reset. Leave colors to the theme. Motion has tokens of its own, in
the next section.

## 5. Give it its own motion

A pack can move in its own way too. Set its motion profile on your region, beside the dials:

```css
@layer abgin.design {
  [data-design="puffy"] {
    --ab-spring-snappy-response: 300ms;
    --ab-spring-snappy-damping: 1;
    --ab-spring-snappy: linear(0, 0.023, 0.0792, …, 1);
    --ab-spring-snappy-duration: 0.442s;
    --ab-press-depth: 1;
    --ab-press-squish: 0;
    --ab-drag-stretch: 0;
    --ab-light-follow: none;
  }
}
```

- The springs. Each preset (`snappy`, `smooth`, `bouncy`) has four tokens: its response and damping, which scripts
  read, and its curve and duration, which CSS transitions use. Never write a curve by hand: `node
  tools/spring-curve.ts 300ms 1 snappy` prints all four from the same spring the scripts use, so both move alike. A
  damping of 1 settles without overshoot; less bounces.
- `--ab-press-depth`, 0 to 1: how far a pressed control sinks into the page.
- `--ab-press-squish`, 0 to 1: how much a pressed control gives under the finger.
- `--ab-drag-stretch`, 0 to 1: how much a dragged knob or thumb stretches as it moves.
- `--ab-light-follow`: what the one light of the page, `--ab-light-angle`, follows: `none`, `pointer` or `tilt`.
  Leave it `none`: moving the light restyles the whole page at every step, so the app decides, with
  [the engine](STYLES.md#a-moving-light). Draw your shadows from the angle with `sin()` and `cos()`, so they fall away from
  the light wherever an app puts it.

Standard keeps today's springs, and 0, 0, 0 and `none`. Your patches read the press and drag tokens; components don't
yet. People's settings come first: with reduced motion (`--ab-motion-scale` is 0) every transition is instant and the
light stays where it is.

## 6. Handle people's settings

If your pack uses transparency or blur, give solid fills when people ask for less transparency, and drop the
backdrop in forced colors:

```css
@layer abgin.design {
  [data-design="frosty"][data-transparency="reduced"],
  [data-design="frosty"] [data-transparency="reduced"],
  [data-transparency="reduced"] [data-design="frosty"] {
    --ab-surface-bar-fill: var(--ab-color-base-100);
    --ab-surface-bar-backdrop: none;
  }
  @media (prefers-reduced-transparency: reduce) {
    [data-design="frosty"] {
      --ab-surface-bar-fill: var(--ab-color-base-100);
      --ab-surface-bar-backdrop: none;
    }
  }
  @media (forced-colors: active) {
    [data-design="frosty"] {
      --ab-surface-bar-backdrop: none;
    }
  }
}
```

The setting can sit on your region, inside it, or around it, so the first rule names all three. `tests/packs/frosty/`
is a whole pack built this way. A solid pack like Legible has nothing to add here.

## 7. Write the manifest

Put a JSON file beside the stylesheet. Tools read it to show your pack by name and to find its files:

```json
{ "version": 1, "name": "legible", "label": "Legible", "css": "legible.css" }
```

Two fields are optional:

- `patches`: component name to a small stylesheet, for a component that really looks different in your pack. Glass
  has one for the press glow of its buttons. A patch is loaded only when both the component and the pack are. If you
  need more than one or two, the contract is missing a slot.
- `engine`: a package or script with code your pack can load, as Glass names `@abgin/glass`. A page loads it with the
  pack, and it starts what the motion profile asks for, such as a knob that stretches as you drag it.

## 8. Test it

In the repository, put your pack in `tests/packs/<name>/` and run the conformance test:

```sh
pnpm exec playwright test tests/browser/design-packs.e2e.ts
```

It checks every pack in that folder: one stylesheet in the design layer, no component selectors, every slot set and
reset, no empty shadows, text contrast of at least 4.5:1 on every role in light and dark, solid fills with reduced
transparency, no backdrop in forced colors, the focus ring of a text field, and Standard and Glass regions nested
inside it.

Then look at it. Copy `apps/showcase/glass.html` and its two `src/` files, change the attribute and the stylesheet,
and run `pnpm run showcase`. The scene there uses most of the components, so what looks wrong shows up quickly.

## What a pack can't do (yet)

- Surfaces with no shadow of their own, such as app bar buttons, stay flat in every pack.
- The corner shape (`corner-shape`) is not a dial yet; few browsers have it.
- A Standard or Glass region nested inside your region keeps your motion profile: only the slots are reset.

If your pack needs something the slots can't say, that is worth knowing. The contract changes first; components don't
grow pack-specific rules.
