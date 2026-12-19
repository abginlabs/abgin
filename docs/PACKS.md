# Write a design language

A design language, or pack, is one stylesheet. It fills in a short list of tokens, the surface slots, and every
component reads them. You don't write a rule for a single component, so a pack is small (the test pack in this
repository is 253 bytes compressed) and works with components that come out after it.

This guide builds a pack called Legible: solid surfaces and strong edges, for people who want every surface to be
easy to tell apart. The finished files are in `tests/packs/legible/`.

> The pack format is new. The slot names and the manifest may still change in the release that introduces them, and
> become stable in the release after.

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

There are five surface roles. Each slot says what a role is made of:

| Role | Slots | What reads it |
|---|---|---|
| overlay | `fill`, `edge`, `shadow`, `backdrop` | Menus, popovers, modals, drawers, sheets, toasts |
| bar | `fill`, `edge`, `shadow`, `backdrop` | Navbar, toolbar, tab bar, sidebar |
| control | `fill`, `shadow`, `shadow-pressed` | Buttons (shadow only), carousel and sheet buttons |
| container | `fill`, `edge`, `shadow` | Cards |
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
nested regions too, because only the slots are reset. Leave colors to the theme and motion alone.

## 5. Handle people's settings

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

## 6. Write the manifest

Put a JSON file beside the stylesheet. Tools read it to show your pack by name and to find its files:

```json
{ "version": 1, "name": "legible", "label": "Legible", "css": "legible.css" }
```

Two fields are optional:

- `patches`: component name to a small stylesheet, for a component that really looks different in your pack. Glass
  has one for the press glow of its buttons. A patch is loaded only when both the component and the pack are. If you
  need more than one or two, the contract is missing a slot.
- `engine`: a package with rendering code your pack can load, as Glass names `@abgin/glass`.

## 7. Test it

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
- Gloss and texture (`sheen`) and depth come with the first shipped pack that needs them, drawn from the one light of
  the page, `--ab-light-angle`.

If your pack needs something the slots can't say, that is worth knowing. The contract changes first; components don't
grow pack-specific rules.
