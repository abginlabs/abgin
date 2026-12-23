// The shape of glass letters (D-112). A surface with the `text` role is drawn in the shape of its own letters: the
// engine reads where the browser laid out each letter, draws them again into a canvas the size of the layer, and turns
// that picture into a signed distance field. The shader reads the field instead of its rounded boxes, so the bevel,
// refraction, and lighting follow the edges of every letter.
//
// - Reading (`readGlyphs`, in the measure pass): one run per letter, placed where `Range.getClientRects()` says the
//   browser put it, so tracking, kerning, tabular figures, and line breaks match exactly. Scripts whose letters join
//   or change shape with their neighbors (Arabic, Hebrew, Indic scripts, and others) are drawn a word at a time, so
//   they keep their shapes; a word that breaks across lines goes back to single letters.
// - Drawing (`textField`, in the render pass): the runs are filled into a canvas of at most MAX_TEXELS pixels, and the
//   coverage becomes a signed distance with the exact Euclidean transform of Felzenszwalb and Huttenlocher (2012), run
//   on the outside and the inside with the sub-pixel start values of partly covered pixels. Distances are in the
//   layer's device pixels, negative inside.
// - `stroke` is a depth that most center lines of the letters reach (the lower quartile): about half the width of a
//   thin stroke. The bevel never goes deeper, so most strokes have a flat middle that shows the picture as it is,
//   between edges that bend it; where a stroke is thinner, the bend fades to nothing along its center line.
//
// Pure functions except for `readGlyphs` (layout reads) and `textField` (a canvas); nothing runs at import time.

/** One letter or word to draw, in viewport CSS px from the surface's top-left corner. */
export interface GlyphRun {
  readonly text: string;
  /** A canvas `font` value; the size is in viewport px (the surface's scale applied). */
  readonly font: string;
  /** A canvas `fontStretch` keyword. */
  readonly stretch: string;
  /**
   * The run's baseline, and where it starts (`left`), ends (`right`), or has its middle (`center`). A single letter is
   * centered in the room the browser gave it, so figures of equal width (`tabular-nums`, which a canvas cannot draw)
   * sit where the page shows them.
   */
  readonly x: number;
  readonly y: number;
  readonly anchor: "left" | "right" | "center";
  readonly rtl: boolean;
  /** Letter spacing in viewport px, for runs drawn a word at a time. */
  readonly spacing: number;
}

export interface Glyphs {
  /** Changes whenever the letters, their fonts, or their places change. */
  readonly key: string;
  readonly runs: readonly GlyphRun[];
  /** The surface's border box in viewport CSS px. */
  readonly width: number;
  readonly height: number;
}

export interface TextField {
  readonly key: string;
  /** Size of the field in texels; it covers the whole layer. */
  readonly width: number;
  readonly height: number;
  /** Signed distance to the nearest letter edge in layer device px, negative inside; row by row from the top. */
  readonly distance: Float32Array;
  /** A depth most center lines of the letters reach (their lower quartile), in layer device px. */
  readonly stroke: number;
}

/** The largest field, in texels; larger layers get a coarser field (the distances stay in device px). */
export const MAX_TEXELS = 393_216;
/** Distances are clamped to this many texels, which keeps them exact in a 16-bit float texture. */
const FAR = 4096;
const INF = 1e20;

/** Scripts whose letters join or change shape with their neighbors: drawn a word at a time. */
const SHAPED =
  /[\u0590-\u08ff\u0900-\u0dff\u0f00-\u0fff\u1000-\u109f\u1780-\u18af\u1a00-\u1aaf\ua800-\ua82f\ua840-\ua877\ufb1d-\ufdff\ufe70-\ufeff]/;
const STRETCH: ReadonlyArray<readonly [number, string]> = [
  [50, "ultra-condensed"],
  [62.5, "extra-condensed"],
  [75, "condensed"],
  [87.5, "semi-condensed"],
  [100, "normal"],
  [112.5, "semi-expanded"],
  [125, "expanded"],
  [150, "extra-expanded"],
  [200, "ultra-expanded"],
];

/**
 * One pass of the 1D squared distance transform over `length` values of `grid`, `stride` apart from `offset`
 * (Felzenszwalb and Huttenlocher, "Distance Transforms of Sampled Functions", 2012): the lower envelope of the
 * parabolas rooted at every sample. `f`, `v`, and `z` are scratch arrays of at least `length` (+1 for `z`) entries.
 */
function transform1d(
  grid: Float64Array,
  offset: number,
  stride: number,
  length: number,
  f: Float64Array,
  v: Int32Array,
  z: Float64Array,
): void {
  f[0] = grid[offset] ?? INF;
  v[0] = 0;
  z[0] = -INF;
  z[1] = INF;
  let k = 0;
  for (let q = 1; q < length; q++) {
    const fq = grid[offset + q * stride] ?? INF;
    f[q] = fq;
    // Where the parabola of q passes below the one of v[k]; z[0] is -INF, so this stops at k = 0 at the latest.
    let r = v[k] ?? 0;
    let s = (fq + q * q - (f[r] ?? INF) - r * r) / (2 * (q - r));
    while (s <= (z[k] ?? -INF)) {
      k--;
      r = v[k] ?? 0;
      s = (fq + q * q - (f[r] ?? INF) - r * r) / (2 * (q - r));
    }
    k++;
    v[k] = q;
    z[k] = s;
    z[k + 1] = INF;
  }
  k = 0;
  for (let q = 0; q < length; q++) {
    while ((z[k + 1] ?? INF) < q) k++;
    const r = v[k] ?? 0;
    grid[offset + q * stride] = (f[r] ?? INF) + (q - r) * (q - r);
  }
}

/** The 2D squared distance transform in place: columns, then rows. */
function transform2d(grid: Float64Array, width: number, height: number): void {
  const size = Math.max(width, height);
  const f = new Float64Array(size);
  const v = new Int32Array(size);
  const z = new Float64Array(size + 1);
  for (let x = 0; x < width; x++) transform1d(grid, x, width, height, f, v, z);
  for (let y = 0; y < height; y++) transform1d(grid, y * width, 1, width, f, v, z);
}

/**
 * The signed distance, in texels, from each texel center to the edge of the covered area: negative inside. `coverage`
 * holds one value from 0 (empty) to 255 (covered) every `stride` entries from `offset` (the alpha of RGBA bytes: 4, 3).
 * A partly covered texel starts at its sub-pixel distance from the edge, as if the edge crossed it at half coverage.
 */
export function signedDistance(
  coverage: ArrayLike<number>,
  width: number,
  height: number,
  stride = 1,
  offset = 0,
): Float32Array {
  const n = width * height;
  const outer = new Float64Array(n);
  const inner = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const a = (coverage[i * stride + offset] ?? 0) / 255;
    if (a >= 1) {
      outer[i] = 0;
      inner[i] = INF;
    } else if (a <= 0) {
      outer[i] = INF;
      inner[i] = 0;
    } else {
      const o = Math.max(0, 0.5 - a);
      const d = Math.max(0, a - 0.5);
      outer[i] = o * o;
      inner[i] = d * d;
    }
  }
  transform2d(outer, width, height);
  transform2d(inner, width, height);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const d = Math.sqrt(outer[i] ?? 0) - Math.sqrt(inner[i] ?? 0);
    out[i] = Math.min(FAR, Math.max(-FAR, d));
  }
  return out;
}

/**
 * The lower quartile of the depths of the covered area's center lines: inside texels at least as deep as both neighbors
 * along a row or a column, and deeper than one of them. 0 when nothing is covered.
 */
export function strokeDepth(distance: Float32Array, width: number, height: number): number {
  const ridges: number[] = [];
  const at = (x: number, y: number): number => distance[y * width + x] ?? INF;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const d = at(x, y);
      if (d >= -0.5) continue;
      // At least as deep as both neighbors and deeper than one: a flat run along a stroke is not a center line.
      const peak = (a: number, b: number): boolean => d <= a && d <= b && (d < a || d < b);
      const row = x > 0 && x < width - 1 && peak(at(x - 1, y), at(x + 1, y));
      const column = y > 0 && y < height - 1 && peak(at(x, y - 1), at(x, y + 1));
      if (row || column) ridges.push(-d);
    }
  }
  if (!ridges.length) return 0;
  ridges.sort((a, b) => a - b);
  return ridges[Math.floor((ridges.length - 1) / 4)] ?? 0;
}

interface RunStyle {
  readonly font: string;
  readonly stretch: string;
  readonly spacing: number;
  readonly transform: string;
  readonly rtl: boolean;
  /** Share of a line box's content height above the baseline, for this font. */
  readonly ascent: number;
}

let measurer: CanvasRenderingContext2D | null = null;
const ascents = new Map<string, number>();

/** Share of the content height above the baseline: the font's ascent over its ascent plus descent. */
function ascentShare(font: string, stretch: string): number {
  const key = `${font}|${stretch}`;
  const known = ascents.get(key);
  if (known !== undefined) return known;
  measurer ??= document.createElement("canvas").getContext("2d");
  let share = 0.8;
  if (measurer) {
    measurer.font = font;
    if ("fontStretch" in measurer) measurer.fontStretch = stretch as CanvasFontStretch;
    const m = measurer.measureText("Hg");
    const up = m.fontBoundingBoxAscent;
    const down = m.fontBoundingBoxDescent;
    if (Number.isFinite(up) && Number.isFinite(down) && up + down > 0) share = up / (up + down);
  }
  // Fonts load: a share read from a fallback font is read again later.
  if (document.fonts.status === "loaded") ascents.set(key, share);
  return share;
}

function stretchKeyword(value: string): string {
  if (!value.endsWith("%")) return /^[a-z-]+$/.test(value) ? value : "normal";
  const percent = Number.parseFloat(value);
  let best = "normal";
  let gap = Infinity;
  for (const [p, keyword] of STRETCH) {
    if (Math.abs(p - percent) < gap) {
      gap = Math.abs(p - percent);
      best = keyword;
    }
  }
  return best;
}

function styleOf(element: Element, scale: number, cache: Map<Element, RunStyle | null>): RunStyle | null {
  if (cache.has(element)) return cache.get(element) ?? null;
  const style = getComputedStyle(element);
  let result: RunStyle | null = null;
  if (
    style.visibility === "visible" &&
    !style.writingMode.startsWith("vertical") &&
    !style.writingMode.startsWith("sideways")
  ) {
    const size = (Number.parseFloat(style.fontSize) || 16) * scale;
    const italic = style.fontStyle.startsWith("oblique") ? "oblique" : style.fontStyle === "italic" ? "italic" : "";
    const font = `${italic} ${style.fontWeight} ${size}px ${style.fontFamily}`.trim();
    const stretch = stretchKeyword(style.fontStretch);
    const spacing = (Number.parseFloat(style.letterSpacing) || 0) * scale;
    result = {
      font,
      stretch,
      spacing,
      transform: style.textTransform,
      rtl: style.direction === "rtl",
      ascent: ascentShare(font, stretch),
    };
  }
  cache.set(element, result);
  return result;
}

function transformed(text: string, transform: string, wordStart: boolean): string {
  if (transform === "uppercase") return text.toUpperCase();
  if (transform === "lowercase") return text.toLowerCase();
  if (transform === "capitalize" && wordStart) return text.charAt(0).toUpperCase() + text.slice(1);
  return text;
}

type Segment = readonly [start: number, end: number];

/** Grapheme boundaries (`Intl.Segmenter`), or code points where it is missing. */
function graphemes(text: string, from: number, to: number): Segment[] {
  const out: Segment[] = [];
  const Segmenter = (Intl as { Segmenter?: typeof Intl.Segmenter }).Segmenter;
  if (Segmenter) {
    for (const s of new Segmenter(undefined, { granularity: "grapheme" }).segment(text.slice(from, to)))
      out.push([from + s.index, from + s.index + s.segment.length]);
    return out;
  }
  let i = from;
  for (const c of text.slice(from, to)) {
    out.push([i, i + c.length]);
    i += c.length;
  }
  return out;
}

const round = (v: number): number => Math.round(v * 100) / 100;

/**
 * The letters of `element` as runs to draw, relative to its border box `rect` (viewport CSS px), or null when they
 * cannot be drawn faithfully (vertical writing, no visible letters). `scale` is viewport px per CSS px of the element.
 */
export function readGlyphs(
  element: HTMLElement,
  rect: Readonly<{ x: number; y: number; width: number; height: number }>,
  scale: number,
): Glyphs | null {
  const doc = element.ownerDocument;
  const walker = doc.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  const range = doc.createRange();
  const styles = new Map<Element, RunStyle | null>();
  const runs: GlyphRun[] = [];
  let vertical = false;
  const add = (node: Text, [start, end]: Segment, style: RunStyle, box: DOMRect, word: boolean): void => {
    const data = node.data;
    const wordStart = start === 0 || /\s/.test(data.charAt(start - 1));
    const anchor = !word ? "center" : style.rtl ? "right" : "left";
    // The room of a letter includes the letter spacing after it.
    const x =
      anchor === "center" ? box.left + (box.width - style.spacing) / 2 : anchor === "right" ? box.right : box.left;
    runs.push({
      text: transformed(data.slice(start, end), style.transform, wordStart),
      font: style.font,
      stretch: style.stretch,
      x: round(x - rect.x),
      y: round(box.top - rect.y + box.height * style.ascent),
      anchor,
      rtl: style.rtl,
      spacing: word ? style.spacing : 0,
    });
  };
  const box = (start: number, end: number, node: Text): DOMRect[] => {
    range.setStart(node, start);
    range.setEnd(node, end);
    return [...range.getClientRects()].filter((r) => r.width > 0 && r.height > 0);
  };
  for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
    const parent = node.parentElement;
    if (!parent) continue;
    const style = styleOf(parent, scale, styles);
    if (!style) {
      if (getComputedStyle(parent).writingMode.match(/^(vertical|sideways)/)) vertical = true;
      continue;
    }
    const data = node.data;
    for (const word of data.matchAll(/\S+/g)) {
      const start = word.index;
      const end = start + word[0].length;
      if (SHAPED.test(word[0])) {
        const rects = box(start, end, node);
        if (rects.length === 1 && rects[0]) {
          add(node, [start, end], style, rects[0], true);
          continue;
        }
      }
      for (const segment of graphemes(data, start, end)) {
        const first = box(segment[0], segment[1], node)[0];
        if (first) add(node, segment, style, first, false);
      }
    }
  }
  if (vertical || !runs.length) return null;
  const width = round(rect.width);
  const height = round(rect.height);
  return { key: `${width}x${height}|${JSON.stringify(runs)}`, runs, width, height };
}

let scratch: CanvasRenderingContext2D | null = null;

/** Draws `glyphs` into a field covering a layer of `pixelWidth` x `pixelHeight` device px. */
export function textField(glyphs: Glyphs, pixelWidth: number, pixelHeight: number): TextField | null {
  const k = Math.min(1, Math.sqrt(MAX_TEXELS / Math.max(1, pixelWidth * pixelHeight)));
  const width = Math.max(1, Math.round(pixelWidth * k));
  const height = Math.max(1, Math.round(pixelHeight * k));
  scratch ??= document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  const context = scratch;
  if (!context || !(glyphs.width > 0 && glyphs.height > 0)) return null;
  context.canvas.width = width;
  context.canvas.height = height;
  context.setTransform(width / glyphs.width, 0, 0, height / glyphs.height, 0, 0);
  context.clearRect(0, 0, glyphs.width, glyphs.height);
  context.fillStyle = "oklch(100% 0 0)";
  context.textBaseline = "alphabetic";
  const spacing = "letterSpacing" in context;
  for (const run of glyphs.runs) {
    context.font = run.font;
    if ("fontStretch" in context) context.fontStretch = run.stretch as CanvasFontStretch;
    context.direction = run.rtl ? "rtl" : "ltr";
    context.textAlign = run.anchor;
    if (spacing) context.letterSpacing = `${run.spacing}px`;
    context.fillText(run.text, run.x, run.y);
  }
  const pixels = context.getImageData(0, 0, width, height).data;
  // Free the pixels between fields; the context is kept.
  context.canvas.width = 0;
  context.canvas.height = 0;
  const distance = signedDistance(pixels, width, height, 4, 3);
  // Texels to device px: the field may be coarser than the layer.
  const toDevice = pixelWidth / width;
  for (let i = 0; i < distance.length; i++) distance[i] = (distance[i] ?? 0) * toDevice;
  return {
    key: `${glyphs.key}|${pixelWidth}x${pixelHeight}`,
    width,
    height,
    distance,
    stroke: strokeDepth(distance, width, height),
  };
}
