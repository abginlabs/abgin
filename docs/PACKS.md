# Write a design language

This guide is now part of [Write a style](WRITING_A_STYLE.md). A design pack is the smallest style: one stylesheet that
fills in the surface slots only. What was here is there:

| What you were looking for | Where it is now |
|---|---|
| Starting the stylesheet | [Everything goes in the design layer](WRITING_A_STYLE.md#1-everything-goes-in-the-design-layer-on-your-region) |
| The surface slots | [Fill in the surface slots](WRITING_A_STYLE.md#3-fill-in-the-surface-slots) |
| Resetting the slots for a nested region | [Nesting](WRITING_A_STYLE.md#7-nesting) |
| The motion profile | [Give it its own motion](WRITING_A_STYLE.md#6-give-it-its-own-motion) |
| Less transparency and forced colors | [People's settings come first](WRITING_A_STYLE.md#8-peoples-settings-come-first) |
| The manifest | [The files](WRITING_A_STYLE.md#the-files) |
| Testing a pack | [Check it](WRITING_A_STYLE.md#10-check-it), and `tests/browser/design-packs.e2e.ts` for a pack outside `@abgin/styles` |

The pack format is stable: the names of the surface slots and the manifest stay as they are. `tests/packs/legible/`
and `tests/packs/frosty/` are two whole packs.
