// The filter path (D-131): refraction without a declared source. The WebGL path bends only the pictures a page
// declares (D-54). This path bakes the same displacement (optics.ts: rim refraction, lens, the shift limit) into a
// small map and lets the browser apply it as an SVG filter in `backdrop-filter`, so a surface bends whatever is behind
// it: text, a sticky bar's scroll, other glass. One map per shape and set of optics, shared by every surface that has
// them; the filter is in bounding-box units, so a map stretches with its surface while it grows or shrinks.
//
// Only Blink draws an SVG filter in `backdrop-filter` today. WebKit and Gecko keep the CSS material (blur, rim light).
// Nothing here runs at import time.

import type { Radii } from "./optics.ts";
import { displacement, rimOffset, type OpticalParameters } from "./optics.ts";
import { coverage, dominant, sceneField, type Merge, type Shape } from "./shape.ts";
import { FILTERS_ATTRIBUTE } from "./dom.ts";

/** What a refraction map is made from: a box in CSS px, its corner radii, and its optics. */
export interface RefractionInput {
  readonly width: number;
  readonly height: number;
  readonly radii: Radii;
  readonly optics: Pick<OpticalParameters, "ior" | "bevel" | "thickness" | "maxShift" | "lens" | "dispersion">;
}

/**
 * A displacement map: red carries x and green y, 128 is no shift. In bounding-box units Blink takes a filter's `scale`
 * as a share of the box's width, for both axes (measured: a 300 by 100 box shifts y by scale x 300), so both channels
 * are encoded against the width.
 */
export interface RefractionMap {
  readonly width: number;
  readonly height: number;
  readonly data: Uint8ClampedArray;
  /** `scale` of `feDisplacementMap`: a full channel step shifts by the scale times the box's width. */
  readonly scale: number;
}

/** The longest side of a map in samples: the bevel needs about one sample per CSS pixel, the flat inside none. */
const MAX_SIDE = 320;
/** Sizes within this many CSS px share a map (a surface that grows by a pixel keeps its filter). */
const SIZE_STEP = 4;
/** Above this area (CSS px²) a surface gets no color split: three passes over a large backdrop cost too much. */
const DISPERSION_AREA = 40_000;

/** The map of a box, computed with the CPU reference of the WebGL shader. */
export function refractionMap(input: RefractionInput, maxSide: number = MAX_SIDE): RefractionMap {
  const { width, height, radii, optics } = input;
  const k = Math.min(1, maxSide / Math.max(width, height));
  const w = Math.max(2, Math.round(width * k));
  const h = Math.max(2, Math.round(height * k));
  const sx = width / w;
  const sy = height / h;
  // A thin bar bends at most a fifth of its height inward, or its middle shows one smeared row of the backdrop.
  const short = Math.min(width, height);
  const shift = Math.max(Math.min(optics.maxShift, short / 5), 0.5);
  // A shift of `shift` is a channel step of 127.
  const scale = (2 * shift) / width;
  const data = new Uint8ClampedArray(w * h * 4);
  // A rim deeper than a quarter of the short side bends all of a thin bar: it reads as a smear, not as an edge. The
  // slab gets thinner with it, so the rim keeps its slope.
  const bevel = Math.min(optics.bevel, short / 4);
  const device = {
    bevel,
    thickness: optics.bevel > 0 ? (optics.thickness * bevel) / optics.bevel : 0,
    ior: optics.ior,
    maxShift: shift,
    lens: optics.lens,
  };
  for (let j = 0; j < h; j++) {
    const py = (j + 0.5) * sy;
    for (let i = 0; i < w; i++) {
      const px = (i + 0.5) * sx;
      const [dx, dy] = displacement(px, py, width, height, radii, device);
      const p = (j * w + i) * 4;
      data[p] = Math.round(128 + (dx / (scale * width)) * 255);
      data[p + 1] = Math.round(128 + (dy / (scale * width)) * 255);
      data[p + 2] = 128;
      data[p + 3] = 255;
    }
  }
  return { width: w, height: h, data, scale };
}

/** The key two inputs share a map by. */
export function refractionKey(input: RefractionInput): string {
  const q = (n: number): number => Math.round(n / SIZE_STEP) * SIZE_STEP;
  const o = input.optics;
  return [
    q(input.width),
    q(input.height),
    ...input.radii.map((r) => Math.round(r)),
    o.ior,
    o.bevel,
    o.thickness,
    o.maxShift,
    o.lens,
    input.width * input.height <= DISPERSION_AREA ? o.dispersion : 0,
  ].join(" ");
}

export interface Refraction {
  /** `url(#…)` of the filter for this input; counted, so `release()` it when the surface no longer uses it. */
  acquire(input: RefractionInput): string;
  /** The filter of a map made elsewhere (a melted group's), under its own key; counted like `acquire()`. */
  acquireMap(key: string, map: () => RefractionMap, dispersion: number): string;
  release(url: string): void;
  /** The filter of a round lens (knobs, thumbs): stretches to any box it is applied to. */
  readonly lens: string;
  /** Number of filters in the document. */
  readonly size: number;
  dispose(): void;
}

const SVG = "http://www.w3.org/2000/svg";

/** The filter elements of one map: displacement, and with dispersion one displacement per color channel. */
function filterElement(doc: Document, id: string, map: RefractionMap, href: string, dispersion: number): SVGElement {
  const el = (name: string, attrs: Record<string, string | number>): SVGElement => {
    const node = doc.createElementNS(SVG, name);
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
    return node;
  };
  const filter = el("filter", {
    id,
    x: 0,
    y: 0,
    width: 1,
    height: 1,
    filterUnits: "objectBoundingBox",
    primitiveUnits: "objectBoundingBox",
    "color-interpolation-filters": "sRGB",
  });
  filter.append(el("feImage", { href, x: 0, y: 0, width: 1, height: 1, preserveAspectRatio: "none", result: "map" }));
  const shift = (factor: number, result: string): SVGElement =>
    el("feDisplacementMap", {
      in: "SourceGraphic",
      in2: "map",
      scale: map.scale * factor,
      xChannelSelector: "R",
      yChannelSelector: "G",
      result,
    });
  if (dispersion <= 0) {
    filter.append(shift(1, "out"));
    return filter;
  }
  // Red bends least and blue most, as in glass: a thin color fringe where the rim bends hardest.
  const channels = [
    ["r", 1 - dispersion, "1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0"],
    ["g", 1, "0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0"],
    ["b", 1 + dispersion, "0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0"],
  ] as const;
  for (const [name, factor, values] of channels) {
    filter.append(shift(factor, `${name}0`));
    filter.append(el("feColorMatrix", { in: `${name}0`, type: "matrix", values, result: name }));
  }
  const add = (a: string, b: string, result: string): SVGElement =>
    el("feComposite", { in: a, in2: b, operator: "arithmetic", k1: 0, k2: 1, k3: 1, k4: 0, result });
  filter.append(add("r", "g", "rg"), add("rg", "b", "out"));
  return filter;
}

/** A picture as a PNG data URL. */
export function mapUrl(
  doc: Document,
  map: { readonly width: number; readonly height: number; readonly data: Uint8ClampedArray },
): string {
  const canvas = doc.createElement("canvas");
  canvas.width = map.width;
  canvas.height = map.height;
  const context = canvas.getContext("2d");
  if (!context) return "";
  const image = context.createImageData(map.width, map.height);
  image.data.set(map.data);
  context.putImageData(image, 0, 0);
  return canvas.toDataURL("image/png");
}

/** The round lens: a circle with a deep bevel and a strong magnification, as a clear knob over a track. */
export const LENS: RefractionInput = {
  width: 96,
  height: 96,
  radii: [48, 48, 48, 48],
  optics: { ior: 1.5, bevel: 30, thickness: 22, maxShift: 30, lens: 0.5, dispersion: 0.12 },
};

/** One hidden SVG with the filters of a document. */
export function createRefraction(doc: Document): Refraction {
  const svg = doc.createElementNS(SVG, "svg");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  svg.setAttribute(FILTERS_ATTRIBUTE, "");
  // Through the CSSOM: a strict Content Security Policy refuses a style attribute, not these.
  for (const [name, value] of [
    ["position", "fixed"],
    ["inline-size", "0"],
    ["block-size", "0"],
    ["overflow", "hidden"],
    ["pointer-events", "none"],
  ] as const)
    svg.style.setProperty(name, value);
  const defs = doc.createElementNS(SVG, "defs");
  svg.append(defs);
  doc.body.append(svg);
  const filters = new Map<string, { id: string; count: number; node: SVGElement }>();
  const byUrl = new Map<string, string>();
  let next = 0;

  const make = (input: RefractionInput, key: string): string =>
    add(key, refractionMap(input), input.width * input.height <= DISPERSION_AREA ? input.optics.dispersion : 0);
  const add = (key: string, map: RefractionMap, dispersion: number): string => {
    const id = `abgin-refraction-${next++}`;
    const node = filterElement(doc, id, map, mapUrl(doc, map), dispersion);
    defs.append(node);
    const url = `url(#${id})`;
    filters.set(key, { id, count: 0, node });
    byUrl.set(url, key);
    return url;
  };
  const lens = make(LENS, "lens");

  return {
    lens,
    get size() {
      return filters.size;
    },
    acquire(input) {
      const key = refractionKey(input);
      const found = filters.get(key);
      const url = found ? `url(#${found.id})` : make(input, key);
      const entry = filters.get(key);
      if (entry) entry.count++;
      return url;
    },
    acquireMap(key, map, dispersion) {
      const found = filters.get(key);
      const url = found ? `url(#${found.id})` : add(key, map(), dispersion);
      const entry = filters.get(key);
      if (entry) entry.count++;
      return url;
    },
    release(url) {
      const key = byUrl.get(url);
      const entry = key === undefined ? undefined : filters.get(key);
      if (!key || !entry || key === "lens") return;
      if (--entry.count > 0) return;
      entry.node.remove();
      filters.delete(key);
      byUrl.delete(url);
    },
    dispose() {
      svg.remove();
      filters.clear();
      byUrl.clear();
    },
  };
}

/**
 * A melted group (D-132): surfaces of one `data-glass-group` drawn as one piece of glass, as the WebGL path draws them
 * over a picture (D-76), here over anything. One plate behind the members carries the material: its mask is the smooth
 * union of their shapes, its filter bends the backdrop by the union's rim, and its face holds each member's tint and
 * the rim light. The members show only their content meanwhile (`data-abgin-shared`).
 */
export interface PlateInput {
  /** The plate's box in CSS px; the shapes are in its coordinates. */
  readonly width: number;
  readonly height: number;
  readonly shapes: readonly Shape[];
  readonly merge: Merge;
  readonly optics: RefractionInput["optics"];
  /** The tint of each shape, sRGB 0 to 255 and alpha 0 to 1. */
  readonly fills: readonly (readonly [number, number, number, number])[];
  /** Strength of the rim light (0 to 1) and the direction toward the light, degrees clockwise from the top. */
  readonly rimLight: number;
  readonly lightAngle: number;
}

export interface PlateImages {
  /** The union's coverage, as the alpha of a white picture at `density` pixels per CSS px. */
  readonly mask: { readonly width: number; readonly height: number; readonly data: Uint8ClampedArray };
  /** The face: tints and rim light, premultiplied for a canvas, at `density`. */
  readonly face: { readonly width: number; readonly height: number; readonly data: Uint8ClampedArray };
  readonly map: RefractionMap;
}

export function plateImages(input: PlateInput, density: number): PlateImages {
  const { width, height, shapes, merge, optics } = input;
  const scaled = (k: number): Shape[] =>
    shapes.map((s) => ({
      ...s,
      cx: s.cx * k,
      cy: s.cy * k,
      hw: s.hw * k,
      hh: s.hh * k,
      radii: s.radii.map((r) => r * k) as unknown as Shape["radii"],
    }));
  // The mask and the face, at the screen's density.
  const fw = Math.max(1, Math.round(width * density));
  const fh = Math.max(1, Math.round(height * density));
  const dense = scaled(fw / width);
  const denseMerge = { distance: merge.distance * (fw / width), smoothness: merge.smoothness };
  const mask = new Uint8ClampedArray(fw * fh * 4);
  const face = new Uint8ClampedArray(fw * fh * 4);
  const angle = (input.lightAngle * Math.PI) / 180;
  const lx = Math.sin(angle);
  const ly = -Math.cos(angle);
  const bevel = Math.min(optics.bevel, Math.min(...shapes.map((s) => Math.min(s.hw, s.hh))) / 2) * (fw / width);
  for (let j = 0; j < fh; j++)
    for (let i = 0; i < fw; i++) {
      const f = sceneField(i + 0.5, j + 0.5, dense, denseMerge);
      const a = coverage(f);
      const p = (j * fw + i) * 4;
      mask[p] = mask[p + 1] = mask[p + 2] = 255;
      mask[p + 3] = Math.round(a * 255);
      if (a <= 0) continue;
      // The tint of each member, blended where they meet.
      let r = 0;
      let g = 0;
      let b = 0;
      let alpha = 0;
      f.weights.forEach((w, k) => {
        const c = input.fills[k] ?? [255, 255, 255, 0];
        alpha += w * c[3];
        r += w * c[3] * c[0];
        g += w * c[3] * c[1];
        b += w * c[3] * c[2];
      });
      // The rim light: brightest on the edge facing the light, fading inward over the bevel; a fainter light opposite.
      const depth = -f.d;
      const len = Math.hypot(f.gx, f.gy) || 1;
      const facing = (f.gx * lx + f.gy * ly) / len;
      const near = bevel > 0 ? Math.max(0, 1 - depth / Math.min(bevel, 6 * density)) : 0;
      const light = input.rimLight * near * near * (facing > 0 ? facing : -0.45 * facing);
      const line = Math.max(0, 1 - Math.abs(depth - 0.75 * density) / density) * 0.35;
      const white = Math.min(1, light + line);
      // Light over the tint (source over), premultiplied, then the coverage.
      const outA = white + alpha * (1 - white);
      face[p] = Math.round((white * 255 + r * (1 - white)) * a);
      face[p + 1] = Math.round((white * 255 + g * (1 - white)) * a);
      face[p + 2] = Math.round((white * 255 + b * (1 - white)) * a);
      face[p + 3] = Math.round(outA * 255 * a);
    }
  // The bending map, in CSS px like a single surface's.
  const k = Math.min(1, MAX_SIDE / Math.max(width, height));
  const w = Math.max(2, Math.round(width * k));
  const h = Math.max(2, Math.round(height * k));
  const short = Math.min(...shapes.map((s) => 2 * Math.min(s.hw, s.hh)));
  const shift = Math.max(Math.min(optics.maxShift, short / 5), 0.5);
  const rim = Math.min(optics.bevel, short / 4);
  const device = {
    bevel: rim,
    thickness: optics.bevel > 0 ? (optics.thickness * rim) / optics.bevel : 0,
    ior: optics.ior,
    maxShift: shift,
    lens: optics.lens,
  };
  const scale = (2 * shift) / width;
  const data = new Uint8ClampedArray(w * h * 4);
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const px = ((i + 0.5) * width) / w;
      const py = ((j + 0.5) * height) / h;
      const f = sceneField(px, py, shapes, merge);
      let dx = 0;
      let dy = 0;
      if (f.d < 0) {
        const len = Math.hypot(f.gx, f.gy) || 1;
        [dx, dy] = rimOffset({ d: f.d, gx: f.gx / len, gy: f.gy / len }, device);
        // The lens of the member this point belongs to most.
        const s = shapes[dominant(f.weights)];
        if (s) {
          const lens = 1 / (1 + 0.5 * optics.lens) - 1;
          dx += (px - s.cx) * lens;
          dy += (py - s.cy) * lens;
        }
        const m = Math.hypot(dx, dy);
        if (m > shift) {
          dx *= shift / m;
          dy *= shift / m;
        }
      }
      const p = (j * w + i) * 4;
      data[p] = Math.round(128 + (dx / (scale * width)) * 255);
      data[p + 1] = Math.round(128 + (dy / (scale * width)) * 255);
      data[p + 2] = 128;
      data[p + 3] = 255;
    }
  return {
    mask: { width: fw, height: fh, data: mask },
    face: { width: fw, height: fh, data: face },
    map: { width: w, height: h, data, scale },
  };
}

const colors = new Map<string, readonly [number, number, number, number]>();
let probe: CanvasRenderingContext2D | null = null;

/** A computed color as sRGB 0 to 255 and alpha 0 to 1, read by painting it (any color syntax the browser knows). */
export function rgbaOf(doc: Document, color: string): readonly [number, number, number, number] {
  const known = colors.get(color);
  if (known) return known;
  if (!probe) {
    const canvas = doc.createElement("canvas");
    canvas.width = canvas.height = 1;
    probe = canvas.getContext("2d", { willReadFrequently: true });
  }
  let out: readonly [number, number, number, number] = [255, 255, 255, 0];
  if (probe) {
    probe.clearRect(0, 0, 1, 1);
    probe.fillStyle = "transparent";
    probe.fillStyle = color;
    probe.fillRect(0, 0, 1, 1);
    const [r = 0, g = 0, b = 0, a = 0] = probe.getImageData(0, 0, 1, 1).data;
    out = [r, g, b, a / 255];
  }
  colors.set(color, out);
  return out;
}
