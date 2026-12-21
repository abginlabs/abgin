// A style of @abgin/styles sets its own colors, shadows and corners on its region, over the theme's. So that a region of
// another design inside it can find the theme's values again, a theme writes each of them a second time, under a name no
// style touches: --ab-private-theme-color-primary beside --ab-color-primary. The theme maker (theme.ts) and the token
// build write the copies; the styles' build (packages/styles/scripts/nesting.ts) reads them.

const KEPT = /^--ab-(?:private-)?(?=color-(?!focus$)|elevation-|ink-\w+$|roundness$)/;

/** The name of the second copy of a theme's token, or null for a token no style changes. */
export function keptName(token: string): string | null {
  return KEPT.test(token) ? token.replace(KEPT, "--ab-private-theme-") : null;
}
