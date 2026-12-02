// Types for glass-harness.js (the browser test harness), so tests that import it type-check.

export type ObserverType = "MutationObserver" | "IntersectionObserver" | "ResizeObserver";

export interface Counts {
  observers: Record<string, number>;
  /** Targets observed now, per observer type. */
  targets: Record<string, number>;
  documentListeners: number;
  frames: number;
  frameCallbacks: number;
  contexts: string[];
}

export function instrument(): unknown;
export function documentListeners(): number;
export function counts(): Counts;
export function observed(name?: ObserverType): Node[];
export function listenersOn(target: EventTarget): number;
export function nonFiniteDrawCalls(): unknown[][];
export function frame(): Promise<void>;
export function frames(n: number): Promise<void>;
export function waitFor<T>(check: () => T, timeout?: number): Promise<T>;
export function image(left: string, right?: string, width?: number, height?: number): Promise<string>;
export function video(color: "red" | "blue"): Promise<string>;
export function layerPixel(surface: Element, fx?: number, fy?: number): number[] | null;
export function dominant(pixel: number[] | null): "red" | "blue" | "green" | "other" | "none";
export function visibleLayerPixel(surface: Element, fx?: number, fy?: number): number[] | null;
export function watchLayer(surface: Element, forbidden: string[]): { stop(): string[] };

export interface CapturedRegion {
  surface: HTMLElement;
  sourceId: number;
  version: number;
  fill: string;
  x: number;
  y: number;
  width: number;
  height: number;
}
export interface Region {
  x: number;
  y: number;
  width: number;
  height: number;
}
export function expectedRegion(
  media: Element,
  surface: Element,
  drawn: readonly [number, number, number, number],
  naturalWidth: number,
  naturalHeight: number,
): Region;
export function sameRegion(a: Region | null, b: Region | null, tolerance?: number): boolean;
export function lastRegion(log: { regions: CapturedRegion[] }, surface: Element): CapturedRegion | null;
export function framesUntil(check: () => unknown, max?: number): Promise<number>;
export function captureBackend(): Promise<{
  descriptor: import("@abgin/glass").BackendDescriptor;
  log: { renders: number; regions: CapturedRegion[] };
}>;
export interface WebGLState {
  backend: import("@abgin/glass/webgl").WebGLBackend | null;
  instances: number;
  regions: CapturedRegion[];
}
export function webgl(
  options?: import("@abgin/glass/webgl").WebGLBackendOptions,
): Promise<{ descriptor: import("@abgin/glass").BackendDescriptor; state: WebGLState }>;
export interface Pixels {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}
export function layerPixels(surface: Element): Pixels | null;
export function rgb(css: string): number[];
export function sourcePixels(element: HTMLImageElement | HTMLCanvasElement | HTMLVideoElement): Pixels;
export interface OpticalError {
  pixels: number;
  meanError: number;
  maxError: number;
  maxDisplacement: number;
  maxDisplacementError: number;
  encodingStep: number;
  outsideNotTransparent: number;
  insideNotOpaque: number;
  maxEdgeAlphaError: number;
  discontinuous: number;
}
export function opticalError(
  surface: Element,
  media: HTMLImageElement | HTMLCanvasElement | HTMLVideoElement,
  settings: {
    mode: "backdrop" | "displacement";
    dpr: number;
    radii: readonly number[];
    optics: { bevel: number; thickness: number; ior: number; maxShift: number; lens: number };
    region: Region;
    visible: Region;
    skipDiscontinuities?: boolean;
  },
): Promise<OpticalError>;
export function manifest(): Promise<{ selector: string; role: "bar" | "control" | "overlay" | "container" }[]>;
export function painted(
  width: number,
  height: number,
  paint: (context: OffscreenCanvasRenderingContext2D) => void,
  background?: string,
): Promise<string>;
export function settled(
  controller: import("@abgin/glass").GlassController,
  state: WebGLState,
  surfaces: readonly Element[],
  timeout?: number,
): Promise<void>;
export function quiet(state: WebGLState, max?: number): Promise<void>;
export function rerender(state: WebGLState, change: () => void, timeout?: number): Promise<void>;
export interface LayerContrast {
  min: number;
  samples: number;
  below: number;
}
export function layerContrast(surface: Element): Promise<LayerContrast>;
export function layerLuminance(
  surface: Element,
  inset?: number,
): Promise<{ mean: number; deviation: number; pixels: number }>;
export function layerMean(surface: Element, fx0: number, fy0: number, fx1: number, fy1: number): number[];
export function domShapes(
  layer: HTMLCanvasElement,
  elements: readonly Element[],
): Promise<import("glass-internal/shape").Shape[]>;
export function fieldAlphaError(
  layer: HTMLCanvasElement,
  shapes: readonly import("glass-internal/shape").Shape[],
  merge?: import("glass-internal/shape").Merge,
): Promise<{ max: number; mean: number; opaque: number; expectedOpaque: number }>;
export function layerAt(layer: HTMLCanvasElement, x: number, y: number): number[];
export interface MaskError {
  pixels: number;
  covered: number;
  max: number;
  disagree: number;
  outside: number;
  missing: number;
  corners: [number, number, number, number];
  centerline: number;
}
export function maskError(
  layer: HTMLCanvasElement,
  png: string,
  margin: number,
  samplesPerAxis?: number,
): Promise<MaskError>;
export interface CssGeometry {
  width: number;
  height: number;
  radii: [string, string, string, string];
  shapes: [string, string, string, string];
}
export function cssGeometry(element: Element): CssGeometry;
