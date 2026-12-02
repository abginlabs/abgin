// Feature detection (ARCHITECTURE.md section 2). Checks run only when called, are cached for the session,
// and answer "unsupported" or "no match" outside a browser, so importing this module is SSR-safe.
//
// GPU capabilities (WebGL 2, WebGPU) are deliberately absent: probing them creates a context, which only the
// glass engine may do (ARCHITECTURE.md section 5).

const cssCache = new Map<string, boolean>();

/** `CSS.supports(property, value)`, cached; `false` where the CSS object model is unavailable. */
export function supportsCSS(property: string, value: string): boolean {
  const key = `${property}:${value}`;
  const cached = cssCache.get(key);
  if (cached !== undefined) return cached;
  const css = (globalThis as { CSS?: { supports?: (p: string, v: string) => boolean } }).CSS;
  let result: boolean;
  try {
    result = typeof css?.supports === "function" ? css.supports(property, value) : false;
  } catch {
    result = false;
  }
  cssCache.set(key, result);
  return result;
}

/** Whether a media query matches now; `false` where `matchMedia` is unavailable. Not cached: it can change. */
export function matchesMedia(query: string): boolean {
  const match = (globalThis as { matchMedia?: (q: string) => { matches: boolean } }).matchMedia;
  return typeof match === "function" ? match.call(globalThis, query).matches : false;
}

/** Whether the engine knows a media feature (an unknown feature parses to "not all"). */
export function supportsMediaFeature(query: string): boolean {
  const match = (globalThis as { matchMedia?: (q: string) => { media: string } }).matchMedia;
  return typeof match === "function" ? match.call(globalThis, query).media !== "not all" : false;
}

/** Whether `backdrop-filter` works, unprefixed or with the WebKit prefix (the glass `lite` requirement). */
export function supportsBackdropFilter(): boolean {
  return supportsCSS("backdrop-filter", "blur(1px)") || supportsCSS("-webkit-backdrop-filter", "blur(1px)");
}

/** Clears cached results (tests, and pages that swap their environment). */
export function clearFeatureCache(): void {
  cssCache.clear();
}
