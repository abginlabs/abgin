// Reads the pixels of a picture, small, for what takes a color from it: glass-tint.ts and theme-behind.ts. A picture from
// another site that does not allow it to be read (CORS) gives nothing.

export type Picture = HTMLImageElement | HTMLVideoElement;

/** The address of the background picture of an element. */
export const backgroundOf = (element: Element): string | null =>
  /url\(["']?([^"')]+)["']?\)/.exec(getComputedStyle(element).backgroundImage)?.[1] ?? null;

/** The picture once it can be drawn, or null when it fails. An address is loaded first. */
export async function readyPicture(
  found: Picture | string,
  doc: Document,
  signal: AbortSignal,
): Promise<Picture | null> {
  let source: Picture;
  if (typeof found === "string") {
    source = new (doc.defaultView ?? window).Image();
    source.crossOrigin = "anonymous";
    source.src = found;
  } else source = found;
  if (source instanceof HTMLImageElement) {
    if (!source.complete)
      await new Promise((done) => {
        // A picture that fails ends the wait too, with no width.
        source.addEventListener("load", done, { once: true, signal });
        source.addEventListener("error", done, { once: true, signal });
      });
    if (!source.naturalWidth) return null;
  } else if (source.readyState < 2) return null;
  return signal.aborted ? null : source;
}

/** What `draw` draws on a square of `side` pixels: red, green, blue and alpha of each, 0 to 255. */
export function pixelsOf(
  doc: Document,
  side: number,
  draw: (context: CanvasRenderingContext2D) => void,
): Uint8ClampedArray | null {
  const canvas = doc.createElement("canvas");
  canvas.width = side;
  canvas.height = side;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return null;
  try {
    draw(context);
    return context.getImageData(0, 0, side, side).data;
  } catch {
    // A picture from another site that may not be read.
    return null;
  }
}

/** sRGB, 0 to 1, as light. */
export const toLinear = (v: number): number => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
