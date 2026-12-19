// WebGL 2 optical backend (D-51, D-52, D-74). Loaded lazily through `@abgin/glass/webgl`; this module creates no
// context when imported. Topology: one WebGL 2 context on a detached canvas renders the dirty surfaces side by side into
// its drawing buffer (atlas.ts), and the results are copied into the surfaces' engine-owned layer canvases (2D
// `drawImage`) in the same task; several surfaces go through one copy of the whole batch, so the drawing buffer is read
// once (D-83). The layers keep their pixels, so static scenes need no rendering, and every surface keeps its own canvas
// for correct stacking (D-51). Resource ownership:
//
// - context, program, vertex array, and buffer: the backend, released in `dispose()` (the context is lost on
//   purpose so the driver frees it at once);
// - one texture per declared source in use, uploaded only when the source's content version changes, deleted in
//   `releaseSource()`, 1 s after the last surface using it is removed (so a layer that leaves for a transition and
//   returns, D-61, does not upload again; D-75), and in `dispose()`. Still images much larger than they are shown are
//   uploaded at a lower resolution (D-83);
// - a 2D context per layer canvas (owned by the layer; the backend keeps only a reference until `removeSurface()`);
// - one field texture per text surface (D-112), uploaded when its letters change and deleted in `removeSurface()`;
// - the copy of the last batch, the canvas that downscales sources, and a drawing buffer larger than 1 MP: released 2 s
//   after the last render;
// - a 1 x 1 canvas that resolves colors, released in `dispose()`.

import {
  adaptMaterial,
  cellRange,
  cellsIn,
  presetMaterial,
  sameInputs,
  smoothMaterial,
  type AdaptiveInputs,
  type AdaptiveMaterial,
  type BackdropGrid,
  type CellRange,
} from "./adaptive.ts";
import { ATLAS_SIDE, packAtlas, textureLevel, type AtlasPlace } from "./atlas.ts";
import { CONTRAST_MARGIN, contrast, luminance } from "./optics.ts";
import { MAX_SHAPES } from "./shape.ts";
import type { BackendHost, BackendShape, BackendSource, BackendSurface, RenderBackend, TextField } from "./types.ts";
import { VERTEX_SHADER, fragmentShader } from "./webgl-shaders.ts";

/** `material` is the production output; the others exist for validation and diagnostics. */
export type WebGLOutput = "material" | "backdrop" | "displacement";

export interface WebGLBackendOptions {
  /** Accept software renderers (SwiftShader, WARP, llvmpipe). Default false: they keep the CSS material. */
  readonly allowSoftware?: boolean;
  /** `backdrop`: refraction and scattering only; `displacement`: the offset encoded as color (tests). */
  readonly output?: WebGLOutput;
  /** Longest side of a source texture in texels (default 4096, at most the device's MAX_TEXTURE_SIZE). */
  readonly maxTextureSize?: number;
}

export interface WebGLBackendStats {
  /** CPU time of `init()`: context, compilation (waited for without blocking where supported), warm-up draw. */
  readonly initMs: number;
  /** Shapes the current program draws: 1, or 16 once a group needed them (D-76). */
  readonly capacity: number;
  /** Live WebGL contexts owned by this backend: 0 or 1. */
  readonly contexts: number;
  readonly textures: number;
  /** Estimated texture memory, mipmaps included. */
  readonly textureBytes: number;
  readonly uploads: number;
  /** Total and last texture upload time, mipmap generation included (CPU time of the calls). */
  readonly uploadMs: number;
  readonly lastUploadMs: number;
  readonly renders: number;
  readonly surfacesRendered: number;
  /** CPU time of the last and the slowest `render()` call (draws and copies into the layers). */
  readonly lastRenderMs: number;
  readonly maxRenderMs: number;
  /** Size of the drawing buffer, and of the copy several layers are filled from. */
  readonly canvas: readonly [number, number];
  readonly stage: readonly [number, number];
  readonly renderer: string;
  readonly lost: boolean;
  readonly errors: readonly string[];
  /** Field textures of text surfaces (D-112), and how many times one was uploaded. */
  readonly fields: number;
  readonly fieldUploads: number;
  /** Backdrop readbacks for adaptation (D-75): count (of which asynchronous), total and last CPU time. */
  readonly backdropReads: number;
  readonly asyncBackdropReads: number;
  readonly backdropReadMs: number;
  readonly lastBackdropReadMs: number;
}

export interface WebGLBackend extends RenderBackend {
  stats(): WebGLBackendStats;
  /** Test hook: loses the context through `WEBGL_lose_context`, as a driver reset would. */
  simulateContextLoss(): void;
  /** Surfaces drawn by the last `render()` call. */
  readonly lastRendered: readonly number[];
  /** The adaptive material last applied to a surface element (D-75), for diagnostics and tests. */
  adaptation(element: Element): AdaptiveMaterial | null;
  readonly renders: number;
}

interface TextureEntry {
  texture: WebGLTexture;
  element: BackendSource["element"];
  version: number;
  width: number;
  height: number;
  texWidth: number;
  texHeight: number;
  /** Mipmap level of the source that was uploaded (`textureLevel`). */
  level: number;
  /** When the content last changed; a source changing faster than every 300 ms counts as continuous. */
  changedAt: number;
  continuous: boolean;
  /** Backdrop colors for adaptation (D-75): read from a small mipmap level once per content version. */
  grid: BackdropGrid | null;
  gridVersion: number;
  gridAt: number;
  /** An asynchronous read of a continuously changing source, collected at a later render. */
  pending: PendingRead | null;
  packBuffer: WebGLBuffer | null;
  /**
   * Settles content that stopped changing: a pending read, colors older than the content, or a material still
   * moving toward its target. `quiet`: the content stopped, so the next read skips the 200 ms interval.
   */
  poll: ReturnType<typeof setTimeout> | null;
  settling: boolean;
  quiet: boolean;
  fires: number;
}

interface PendingRead {
  readonly sync: WebGLSync;
  readonly width: number;
  readonly height: number;
  readonly version: number;
}

interface Adaptation {
  readonly element: HTMLElement;
  /** The material last applied (smoothed over continuously changing content) and when. */
  readonly material: AdaptiveMaterial;
  readonly at: number;
  /** What the cells under the shape ask for, reused while nothing it depends on changed (`null`: no grid). */
  readonly target: AdaptiveMaterial;
  readonly grid: BackdropGrid | null;
  readonly cells: CellRange | null;
  readonly inputs: AdaptiveInputs;
}

interface LayerEntry {
  canvas: HTMLCanvasElement;
  context: CanvasRenderingContext2D;
  sourceId: number;
}

type Rgba = readonly [number, number, number, number];

const SOFTWARE = /swiftshader|llvmpipe|softpipe|microsoft basic render|\bwarp\b/i;
const UNIFORMS = [
  "uSource",
  "uSize",
  "uRegion",
  "uVisible",
  "uNatural",
  "uTexelScale",
  "uBevel",
  "uThickness",
  "uIor",
  "uMaxShift",
  "uLens",
  "uBlur",
  "uDispersion",
  "uTaps",
  "uSaturation",
  "uBrightness",
  "uSpecular",
  "uRim",
  "uEdge",
  "uLight",
  "uMinContrast",
  "uMode",
  "uVisibleUv",
  "uShapeCount",
  "uShapeBox",
  "uShapeRadii",
  "uShapeFill",
  "uShapeA",
  "uShapeB",
  "uMergeK",
  "uMergeP",
  "uPointer",
  "uField",
  "uFieldStep",
] as const;
type ArrayUniform = "uShapeBox" | "uShapeRadii" | "uShapeFill" | "uShapeA" | "uShapeB";
type UniformName = (typeof UNIFORMS)[number];
const MODES: Readonly<Record<WebGLOutput, number>> = { material: 0, backdrop: 1, displacement: 2 };
const TRANSPARENT: Rgba = [0, 0, 0, 0];
/** How long a texture no layer uses is kept before it is deleted (D-75). */
const RETAIN_MS = 1000;
/** Buffers for rendering larger than this are released when nothing was rendered for IDLE_MS (D-83). */
const IDLE_MS = 2000;
const IDLE_PIXELS = 1024 * 1024;

/**
 * The color the legibility floor tints toward (D-75). The design fill is used when its color itself keeps 4.5:1
 * against the label. A fill without color (alpha 0: a material with opacity or tint 0) or with a color that cannot
 * reach 4.5:1 would leave the floor unable to reach its target, so the CSS material's fill color is used instead,
 * and failing that black or white, whichever contrasts more with the label. The design alpha is kept.
 */
export function floorFill(design: Rgba, css: Rgba | null, labelLuminance: number): Rgba {
  const usable = (c: Rgba | null): c is Rgba =>
    c !== null && c[3] > 0 && contrast(luminance(c[0], c[1], c[2]), labelLuminance) >= 4.5;
  if (usable(design)) return design;
  if (usable(css)) return [css[0], css[1], css[2], design[3]];
  const v = contrast(1, labelLuminance) >= contrast(0, labelLuminance) ? 1 : 0;
  return [v, v, v, design[3]];
}

export function createWebGLBackend(options: WebGLBackendOptions = {}): WebGLBackend {
  const output = options.output ?? "material";
  let host: BackendHost | null = null;
  let canvas: HTMLCanvasElement | null = null;
  let gl: WebGL2RenderingContext | null = null;
  let program: WebGLProgram | null = null;
  /** Shapes the current program draws: 1 until a group needs more (D-76), then MAX_SHAPES. */
  let capacity = 0;
  /** The running or finished upgrade to MAX_SHAPES. */
  let upgrade: Promise<void> | null = null;
  let vao: WebGLVertexArrayObject | null = null;
  let buffer: WebGLBuffer | null = null;
  let locations: Partial<Record<UniformName, WebGLUniformLocation | null>> = {};
  let maxTexture = 4096;
  let maxCanvas = 4096;
  let renderer = "";
  let lost = false;
  let disposed = false;
  const textures = new Map<number, TextureEntry>();
  const layers = new Map<number, LayerEntry>();
  /** The field texture of each text surface, with the key of the letters it holds (D-112). */
  const fields = new Map<number, { texture: WebGLTexture; key: string }>();
  const adaptations = new Map<number, Adaptation>();
  /** Shape uniforms, filled per draw without allocation (MAX_SHAPES vec4 each). */
  const arrays: Record<ArrayUniform, Float32Array> = {
    uShapeBox: new Float32Array(MAX_SHAPES * 4),
    uShapeRadii: new Float32Array(MAX_SHAPES * 4),
    uShapeFill: new Float32Array(MAX_SHAPES * 4),
    uShapeA: new Float32Array(MAX_SHAPES * 4),
    uShapeB: new Float32Array(MAX_SHAPES * 4),
  };
  /** Textures no layer uses, with the timer that deletes them. */
  const retained = new Map<number, ReturnType<typeof setTimeout>>();
  let framebuffer: WebGLFramebuffer | null = null;
  const colors = new Map<string, Rgba | null>();
  let colorCanvas: HTMLCanvasElement | null = null;
  let scratch: HTMLCanvasElement | null = null;
  /** A copy of the drawing buffer, from which the layers of one batch are filled. */
  let stage: CanvasRenderingContext2D | null = null;
  let idle: ReturnType<typeof setTimeout> | null = null;
  let lastRender = 0;
  /** Fences of renders the GPU has not finished, oldest first. */
  const fences: WebGLSync[] = [];
  const errors: string[] = [];
  const counts = {
    initMs: 0,
    uploads: 0,
    uploadMs: 0,
    lastUploadMs: 0,
    renders: 0,
    surfaces: 0,
    lastRenderMs: 0,
    maxRenderMs: 0,
    fieldUploads: 0,
    backdropReads: 0,
    asyncReads: 0,
    backdropReadMs: 0,
    lastBackdropReadMs: 0,
  };
  let lastRendered: number[] = [];

  const onLost = (): void => {
    lost = true;
    host?.lost("WebGL 2 context lost");
  };

  function compile(type: number, source: string): WebGLShader {
    const g = gl as WebGL2RenderingContext;
    const shader = g.createShader(type);
    if (!shader) throw new Error("WebGL 2 could not create a shader.");
    g.shaderSource(shader, source);
    g.compileShader(shader);
    return shader;
  }

  /**
   * Compiles and links the program for up to `maxShapes` shapes. With `KHR_parallel_shader_compile` the wait does not
   * block the main thread; statuses are read only after completion, and the shader logs are reported on failure. The
   * program keeps its shaders alive, so they are released with it.
   */
  async function link(maxShapes: number): Promise<WebGLProgram> {
    const g = gl as WebGL2RenderingContext;
    const p = g.createProgram();
    const shaders = [compile(g.VERTEX_SHADER, VERTEX_SHADER), compile(g.FRAGMENT_SHADER, fragmentShader(maxShapes))];
    for (const shader of shaders) g.attachShader(p, shader);
    g.bindAttribLocation(p, 0, "aCorner");
    g.linkProgram(p);
    const parallel = g.getExtension("KHR_parallel_shader_compile");
    if (parallel) {
      for (;;) {
        if (disposed || g.isContextLost()) throw new Error("The WebGL 2 backend was disposed during compilation.");
        if (g.getProgramParameter(p, parallel.COMPLETION_STATUS_KHR)) break;
        await new Promise((resolve) => setTimeout(resolve, 4));
      }
    }
    if (!g.getProgramParameter(p, g.LINK_STATUS) && !g.isContextLost()) {
      const logs = shaders.map((shader) => g.getShaderInfoLog(shader)).filter(Boolean);
      throw new Error(`WebGL 2 program failed: ${[g.getProgramInfoLog(p), ...logs].filter(Boolean).join("; ")}`);
    }
    for (const shader of shaders) g.deleteShader(shader);
    return p;
  }

  /** Makes `linked` the current program (the previous one, if any, is deleted) and draws once with it. */
  function adopt(linked: WebGLProgram, maxShapes: number): void {
    const g = gl as WebGL2RenderingContext;
    if (program) g.deleteProgram(program);
    program = linked;
    capacity = maxShapes;
    locations = Object.fromEntries(UNIFORMS.map((name) => [name, g.getUniformLocation(linked, name)]));
    warmUp();
  }

  /** One 1 x 1 draw, so drivers that compile at first use do it now, before any surface is shown. */
  function warmUp(): void {
    const g = gl as WebGL2RenderingContext;
    const texture = g.createTexture();
    g.bindTexture(g.TEXTURE_2D, texture);
    g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, 1, 1, 0, g.RGBA, g.UNSIGNED_BYTE, new Uint8Array(4));
    g.useProgram(program);
    g.bindVertexArray(vao);
    g.viewport(0, 0, 1, 1);
    set("uSize", 1, 1);
    set("uRegion", 0, 0, 1, 1);
    set("uVisible", 0, 0, 1, 1);
    set("uNatural", 1, 1);
    set("uTexelScale", 1);
    set("uMode", MODES[output]);
    g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
    g.bindVertexArray(null);
    g.deleteTexture(texture);
  }

  /** Resolves a computed CSS color to sRGB channels 0 to 1 (straight alpha), through a private 1 x 1 canvas. */
  function color(css: string): Rgba | null {
    const known = colors.get(css);
    if (known !== undefined) return known;
    let value: Rgba | null = null;
    if (css && typeof CSS !== "undefined" && CSS.supports("color", css)) {
      colorCanvas ??= Object.assign(document.createElement("canvas"), { width: 1, height: 1 });
      const context = colorCanvas.getContext("2d", { willReadFrequently: true });
      if (context) {
        context.clearRect(0, 0, 1, 1);
        context.fillStyle = css;
        context.fillRect(0, 0, 1, 1);
        const [r = 0, g = 0, b = 0, a = 0] = context.getImageData(0, 0, 1, 1).data;
        value = [r / 255, g / 255, b / 255, a / 255];
      }
    }
    if (colors.size > 256) colors.clear();
    colors.set(css, value);
    return value;
  }

  function textureFor(source: BackendSource, level: number): TextureEntry {
    const g = gl as WebGL2RenderingContext;
    keep(source.id);
    const known = textures.get(source.id);
    if (known?.version === source.version && known.element === source.element && known.level <= level) return known;
    const started = performance.now();
    const longest = Math.max(source.width, source.height);
    const f = Math.min(1 / 2 ** level, longest > maxTexture ? maxTexture / longest : 1);
    const texWidth = Math.max(1, Math.round(source.width * f));
    const texHeight = Math.max(1, Math.round(source.height * f));
    let pixels: TexImageSource = source.element;
    if (f < 1) {
      // Bounded allocation: larger sources are downscaled once per upload; coordinates stay in source pixels.
      scratch ??= document.createElement("canvas");
      scratch.width = texWidth;
      scratch.height = texHeight;
      const context = scratch.getContext("2d");
      if (context) {
        context.imageSmoothingQuality = "high";
        context.drawImage(source.element, 0, 0, texWidth, texHeight);
      }
      pixels = scratch;
    }
    const entry: TextureEntry = known ?? {
      texture: g.createTexture(),
      element: source.element,
      version: -1,
      width: 0,
      height: 0,
      texWidth: 0,
      texHeight: 0,
      level: 0,
      changedAt: -Infinity,
      continuous: false,
      grid: null,
      gridVersion: -1,
      gridAt: -Infinity,
      pending: null,
      packBuffer: null,
      poll: null,
      settling: false,
      quiet: false,
      fires: 0,
    };
    g.bindTexture(g.TEXTURE_2D, entry.texture);
    g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, false);
    g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    if (entry.texWidth === texWidth && entry.texHeight === texHeight) {
      g.texSubImage2D(g.TEXTURE_2D, 0, 0, 0, g.RGBA, g.UNSIGNED_BYTE, pixels);
    } else {
      g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, pixels);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
    }
    g.generateMipmap(g.TEXTURE_2D);
    entry.fires = 0;
    const now = performance.now();
    // The same content at another resolution is not a change of the content.
    if (entry.version !== source.version || entry.element !== source.element) {
      entry.continuous = now - entry.changedAt < 300;
      entry.changedAt = now;
    }
    Object.assign(entry, {
      element: source.element,
      version: source.version,
      width: source.width,
      height: source.height,
      texWidth,
      texHeight,
      level,
    });
    textures.set(source.id, entry);
    counts.uploads++;
    counts.lastUploadMs = performance.now() - started;
    counts.uploadMs += counts.lastUploadMs;
    return entry;
  }

  function keep(sourceId: number): void {
    const timer = retained.get(sourceId);
    if (timer === undefined) return;
    clearTimeout(timer);
    retained.delete(sourceId);
  }

  function deleteTexture(sourceId: number): void {
    keep(sourceId);
    const entry = textures.get(sourceId);
    if (!entry) return;
    textures.delete(sourceId);
    if (gl && !gl.isContextLost()) releaseEntry(gl, entry);
  }

  function releaseEntry(g: WebGL2RenderingContext, entry: TextureEntry): void {
    if (entry.poll !== null) clearTimeout(entry.poll);
    entry.poll = null;
    if (entry.pending) g.deleteSync(entry.pending.sync);
    if (entry.packBuffer) g.deleteBuffer(entry.packBuffer);
    entry.pending = null;
    entry.packBuffer = null;
    g.deleteTexture(entry.texture);
  }

  /**
   * Deletes a texture no layer uses any more after RETAIN_MS, so texture memory follows the sources actually shown
   * and a layer that returns within that time (for example after a transition) needs no upload.
   */
  function releaseUnused(sourceId: number): void {
    for (const entry of layers.values()) if (entry.sourceId === sourceId) return;
    if (!textures.has(sourceId) || retained.has(sourceId)) return;
    retained.set(
      sourceId,
      setTimeout(() => {
        retained.delete(sourceId);
        for (const entry of layers.values()) if (entry.sourceId === sourceId) return;
        deleteTexture(sourceId);
      }, RETAIN_MS),
    );
  }

  /** A buffer grows to the batches drawn into it (in 256 px steps, bounded) and shrinks only when idle. */
  function fit(c: HTMLCanvasElement, width: number, height: number): void {
    if (width > c.width) c.width = Math.min(maxCanvas, Math.ceil(width / 256) * 256);
    if (height > c.height) c.height = Math.min(maxCanvas, Math.ceil(height / 256) * 256);
  }

  /** One timer at a time, rearmed at most once per IDLE_MS while rendering goes on. */
  function releaseWhenIdle(): void {
    idle ??= setTimeout(() => {
      idle = null;
      if (disposed || !canvas) return;
      if (performance.now() - lastRender < IDLE_MS) {
        releaseWhenIdle();
        return;
      }
      for (const sync of fences.splice(0)) gl?.deleteSync(sync);
      for (const c of [stage?.canvas, scratch]) if (c) c.width = c.height = 0;
      if (canvas.width * canvas.height > IDLE_PIXELS) canvas.width = canvas.height = 256;
    }, IDLE_MS);
  }

  /** Renders submitted to the GPU that it has not finished (D-84). Never waits for it. */
  function backlog(): number {
    const g = gl;
    if (!g) return 0;
    let done = 0;
    while (done < fences.length && g.getSyncParameter(fences[done] as WebGLSync, g.SYNC_STATUS) === g.SIGNALED) done++;
    for (const sync of fences.splice(0, done)) g.deleteSync(sync);
    return fences.length;
  }

  function set(name: UniformName, ...values: number[]): void {
    const g = gl as WebGL2RenderingContext;
    const location = locations[name] ?? null;
    if (name === "uTaps" || name === "uMode" || name === "uSource" || name === "uField" || name === "uShapeCount")
      g.uniform1i(location, values[0] ?? 0);
    else if (values.length === 1) g.uniform1f(location, values[0] ?? 0);
    else if (values.length === 2) g.uniform2f(location, values[0] ?? 0, values[1] ?? 0);
    else if (values.length === 3) g.uniform3f(location, values[0] ?? 0, values[1] ?? 0, values[2] ?? 0);
    else g.uniform4f(location, values[0] ?? 0, values[1] ?? 0, values[2] ?? 0, values[3] ?? 0);
  }

  /** Straight colors from premultiplied RGBA bytes. */
  function toGrid(bytes: Uint8Array, width: number, height: number): BackdropGrid {
    const rgb = new Float32Array(width * height * 3);
    for (let i = 0; i < width * height; i++) {
      const a = (bytes[i * 4 + 3] ?? 0) / 255;
      for (let k = 0; k < 3; k++) rgb[i * 3 + k] = a > 0 ? Math.min(1, (bytes[i * 4 + k] ?? 0) / 255 / a) : 0;
    }
    return { width, height, rgb };
  }

  /**
   * Continuously changing content can stop between two renders, leaving a pending read or a material still moving
   * toward its target (smoothing). Once the content has not changed for 300 ms, the read is collected (or the final
   * content read) and the engine is asked to draw the source's layers again (`host.redraw`), until the material has
   * settled: checked every 50 ms after the last render, at most 60 times per content version. While the content
   * keeps changing, its own renders collect and smooth, and nothing extra is drawn.
   */
  function settleLater(sourceId: number, entry: TextureEntry): void {
    if (entry.poll !== null) clearTimeout(entry.poll);
    entry.poll = null;
    if ((!entry.pending && !entry.settling) || entry.fires >= 60) return;
    entry.poll = setTimeout(() => {
      entry.poll = null;
      if (disposed || !gl || gl.isContextLost() || textures.get(sourceId) !== entry) return;
      entry.fires++;
      const collected = collect(entry);
      // Content still changing (a new frame within 300 ms): its next render collects and smooths; keep waiting.
      if (performance.now() - entry.changedAt < 300) {
        settleLater(sourceId, entry);
        return;
      }
      // Colors older than the content and no read on the way: read the current content at the next redraw.
      if (!collected && !entry.pending && entry.gridVersion !== entry.version) entry.quiet = true;
      if (collected || entry.settling || entry.quiet) host?.redraw?.(sourceId);
      else settleLater(sourceId, entry);
    }, 50);
  }

  /** Collects a finished asynchronous read; never waits for the GPU. True when new colors were collected. */
  function collect(entry: TextureEntry): boolean {
    const g = gl as WebGL2RenderingContext;
    const read = entry.pending;
    if (!read || g.getSyncParameter(read.sync, g.SYNC_STATUS) !== g.SIGNALED) return false;
    const started = performance.now();
    const bytes = new Uint8Array(read.width * read.height * 4);
    g.bindBuffer(g.PIXEL_PACK_BUFFER, entry.packBuffer);
    g.getBufferSubData(g.PIXEL_PACK_BUFFER, 0, bytes);
    g.bindBuffer(g.PIXEL_PACK_BUFFER, null);
    g.deleteSync(read.sync);
    entry.pending = null;
    // A synchronous read of newer content may have happened meanwhile; never replace it with older colors.
    const newer = read.version >= entry.gridVersion;
    if (newer) {
      entry.grid = toGrid(bytes, read.width, read.height);
      entry.gridVersion = read.version;
    }
    counts.backdropReadMs += performance.now() - started;
    return newer;
  }

  /**
   * Backdrop colors for adaptation (D-75): the mipmap level of at most 128 texels per side (at most 64 KiB) is read
   * back through a framebuffer once per content version. Static content is read at once, so its first frame is
   * already adapted. Continuously changing sources are read at most every 200 ms and asynchronously (a pixel pack
   * buffer and a fence, collected at a later render), so they never wait for the GPU; their smoothing covers the
   * latency of a frame or two.
   */
  function backdropGrid(entry: TextureEntry): BackdropGrid | null {
    const g = gl as WebGL2RenderingContext;
    collect(entry);
    const now = performance.now();
    const interval = entry.continuous && !entry.quiet && now - entry.gridAt < 200;
    if (entry.grid && (entry.gridVersion === entry.version || interval)) return entry.grid;
    if (entry.continuous && entry.grid && entry.pending) return entry.grid;
    const started = now;
    let level = 0;
    let w = entry.texWidth;
    let h = entry.texHeight;
    while (Math.max(w, h) > 128) {
      level++;
      w = Math.max(1, w >> 1);
      h = Math.max(1, h >> 1);
    }
    framebuffer ??= g.createFramebuffer();
    g.bindFramebuffer(g.FRAMEBUFFER, framebuffer);
    g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, entry.texture, level);
    const complete = g.checkFramebufferStatus(g.FRAMEBUFFER) === g.FRAMEBUFFER_COMPLETE;
    const async = complete && entry.continuous && entry.grid !== null;
    if (async) {
      entry.packBuffer ??= g.createBuffer();
      g.bindBuffer(g.PIXEL_PACK_BUFFER, entry.packBuffer);
      g.bufferData(g.PIXEL_PACK_BUFFER, w * h * 4, g.STREAM_READ);
      g.readPixels(0, 0, w, h, g.RGBA, g.UNSIGNED_BYTE, 0);
      g.bindBuffer(g.PIXEL_PACK_BUFFER, null);
      const sync = g.fenceSync(g.SYNC_GPU_COMMANDS_COMPLETE, 0);
      if (sync) entry.pending = { sync, width: w, height: h, version: entry.version };
      g.flush();
    } else if (complete) {
      const bytes = new Uint8Array(w * h * 4);
      g.readPixels(0, 0, w, h, g.RGBA, g.UNSIGNED_BYTE, bytes);
      entry.grid = toGrid(bytes, w, h);
      entry.gridVersion = entry.version;
    } else {
      entry.grid = null;
      entry.gridVersion = entry.version;
    }
    g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, null, 0);
    g.bindFramebuffer(g.FRAMEBUFFER, null);
    entry.gridAt = now;
    entry.quiet = false;
    counts.backdropReads++;
    if (async) counts.asyncReads++;
    counts.lastBackdropReadMs = performance.now() - started;
    counts.backdropReadMs += counts.lastBackdropReadMs;
    return entry.grid;
  }

  /** The adaptive material of a surface: from the cells under it (plus the reach of refraction and blur). */
  function adapt(
    s: BackendSurface,
    shape: BackendShape,
    tex: TextureEntry,
    fill: readonly [number, number, number, number],
    labelLuminance: number,
    minContrast: number,
  ): AdaptiveMaterial {
    // The shape's own tokens decide tint, dimming, and adaptivity; the reach of refraction and blur is the layer's.
    const o = shape.optics;
    const shared = s.optics;
    const inputs: AdaptiveInputs = {
      fill,
      tint: o.tint,
      labelLuminance,
      target: minContrast,
      saturation: o.saturation,
      brightness: o.brightness,
      dim: o.dim,
      adaptivity: o.adaptivity,
    };
    const grid = o.adaptivity > 0 ? backdropGrid(tex) : null;
    // Colors of earlier content (an asynchronous read on the way, or the 200 ms interval): settle later.
    if (grid && tex.gridVersion !== tex.version) tex.settling = true;
    const previous = adaptations.get(shape.id);
    let target: AdaptiveMaterial;
    let cells: CellRange | null = null;
    if (grid) {
      const { region } = shape;
      const { visible } = s;
      const reach = (shared.maxShift + shared.blur) * s.dpr * (s.region.width / s.pixelWidth);
      const x0 = Math.max(visible.x, region.x - reach);
      const y0 = Math.max(visible.y, region.y - reach);
      const x1 = Math.min(visible.x + visible.width, region.x + region.width + reach);
      const y1 = Math.min(visible.y + visible.height, region.y + region.height + reach);
      const range = cellRange(grid, s.source.width, s.source.height, x0, y0, x1, y1);
      cells = range;
      target =
        previous?.grid === grid &&
        previous.cells?.every((v, i) => v === range[i]) &&
        sameInputs(previous.inputs, inputs)
          ? previous.target
          : adaptMaterial(grid, cellsIn(grid, range), inputs);
    } else target = presetMaterial(inputs);
    let material = target;
    const now = performance.now();
    // Continuously changing sources move toward the new values over about 0.4 s instead of jumping (no flicker);
    // static content applies them at once.
    if (previous && previous.element === shape.element && tex.continuous) {
      material = smoothMaterial(previous.material, target, now - previous.at);
      const residual = Math.max(
        Math.abs(material.baseAlpha - target.baseAlpha),
        Math.abs(material.dim - target.dim),
        Math.abs(material.lightScale - target.lightScale),
        Math.abs(material.blurScale - target.blurScale),
      );
      if (residual > 0.005) tex.settling = true;
    }
    adaptations.set(shape.id, { element: shape.element, material, at: now, target, grid, cells, inputs });
    return material;
  }

  /** Use the surface's border box and radii when the caller omits `shapes`. */
  function ownShape(s: BackendSurface): BackendShape {
    const { dpr } = s;
    return {
      id: s.id,
      element: s.element,
      box: [s.pixelWidth / 2, s.pixelHeight / 2, s.pixelWidth / 2, s.pixelHeight / 2],
      radii: [s.radii[0] * dpr, s.radii[1] * dpr, s.radii[2] * dpr, s.radii[3] * dpr],
      exponent: 2,
      region: s.region,
      fill: s.fill,
      designFill: s.designFill,
      labelColor: s.labelColor,
      optics: s.optics,
    };
  }

  /** Binds the field of a text surface to texture unit 1, uploading it when its letters changed (D-112). */
  function bindField(id: number, text: TextField): void {
    const g = gl as WebGL2RenderingContext;
    let entry = fields.get(id);
    g.activeTexture(g.TEXTURE1);
    if (entry?.key === text.key) {
      g.bindTexture(g.TEXTURE_2D, entry.texture);
    } else {
      entry ??= { texture: g.createTexture(), key: "" };
      g.bindTexture(g.TEXTURE_2D, entry.texture);
      g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, false);
      g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      // 16-bit floats filter linearly everywhere WebGL 2 runs; the distances need no more precision.
      g.texImage2D(g.TEXTURE_2D, 0, g.R16F, text.width, text.height, 0, g.RED, g.FLOAT, text.distance);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
      entry.key = text.key;
      fields.set(id, entry);
      counts.fieldUploads++;
    }
    g.activeTexture(g.TEXTURE0);
  }

  function deleteField(id: number): void {
    const entry = fields.get(id);
    if (!entry) return;
    gl?.deleteTexture(entry.texture);
    fields.delete(id);
  }

  function setArray(name: ArrayUniform, count: number): void {
    (gl as WebGL2RenderingContext).uniform4fv(locations[name] ?? null, arrays[name], 0, count * 4);
  }

  /** Draws a surface into the drawing buffer, with its top-left corner at (x, y) from the top left. */
  function drawSurface(s: BackendSurface, level: number, x: number, y: number): void {
    const g = gl as WebGL2RenderingContext;
    const c = canvas as HTMLCanvasElement;
    const tex = textureFor(s.source, level);
    const w = s.pixelWidth;
    const h = s.pixelHeight;
    const { dpr, optics: o, region, visible } = s;
    const ultra = s.quality === "ultra";
    const angle = (o.lightAngle * Math.PI) / 180;
    const shapes = s.shapes?.length ? s.shapes : [ownShape(s)];
    // Letters (D-112) are one shape, the field; they carry no label, so they have no legibility floor, and their tint is
    // the design fill as it is.
    const { text } = s;
    const count = text ? 1 : Math.min(shapes.length, capacity);
    for (let i = 0; i < count; i++) {
      const shape = shapes[i] as BackendShape;
      const label = color(shape.labelColor) ?? [0, 0, 0, 1];
      const labelLuminance = luminance(label[0], label[1], label[2]);
      const css = color(shape.fill);
      const fill = text
        ? (color(shape.designFill) ?? TRANSPARENT)
        : floorFill(color(shape.designFill) ?? css ?? TRANSPARENT, css, labelLuminance);
      // A material may raise the contrast target but never lower it below 4.5:1 (clamped in readOptics).
      // Match the CSS derivation's 2% headroom for higher targets that also protect secondary text (D-89).
      const { minContrast } = shape.optics;
      const target = text ? 0 : Math.max(minContrast + CONTRAST_MARGIN, minContrast * 1.02);
      const material = adapt(s, shape, tex, fill, labelLuminance, target);
      arrays.uShapeBox.set(shape.box, i * 4);
      arrays.uShapeRadii.set(shape.radii, i * 4);
      arrays.uShapeFill.set(fill, i * 4);
      arrays.uShapeA.set([shape.exponent, labelLuminance, material.baseAlpha, material.dim], i * 4);
      arrays.uShapeB.set([material.lightScale, material.blurScale, target, shape.glow ?? 0], i * 4);
    }
    g.useProgram(program);
    g.bindVertexArray(vao);
    g.viewport(x, c.height - y - h, w, h);
    g.activeTexture(g.TEXTURE0);
    g.bindTexture(g.TEXTURE_2D, tex.texture);
    if (text) bindField(s.id, text);
    // The bevel of letters is never deeper than a typical stroke, so each stroke is one rounded piece of glass; the
    // thickness and the largest shift shrink with it, so the glass keeps its proportions (D-112).
    const bevel = text ? Math.min(o.bevel * dpr, text.stroke) : o.bevel * dpr;
    const ratio = text && o.bevel > 0 ? bevel / (o.bevel * dpr) : 1;
    set("uSource", 0);
    set("uField", 1);
    set("uFieldStep", text ? Math.min(12, Math.max(1, text.stroke * 0.5)) : 0);
    set("uSize", w, h);
    set("uRegion", region.x, region.y, region.width, region.height);
    set("uVisible", visible.x, visible.y, visible.x + visible.width, visible.y + visible.height);
    set(
      "uVisibleUv",
      visible.x / s.source.width,
      visible.y / s.source.height,
      (visible.x + visible.width) / s.source.width,
      (visible.y + visible.height) / s.source.height,
    );
    set("uNatural", s.source.width, s.source.height);
    set("uTexelScale", tex.texWidth / Math.max(1, s.source.width));
    set("uBevel", bevel);
    set("uThickness", o.thickness * dpr * ratio);
    set("uIor", o.ior);
    set("uMaxShift", o.maxShift * dpr * ratio);
    // A lens would magnify every letter about the middle of the whole text.
    set("uLens", text ? 0 : o.lens);
    set("uBlur", o.blur * dpr);
    set("uDispersion", ultra ? o.dispersion : 0);
    set("uTaps", ultra ? 13 : 5);
    set("uSaturation", o.saturation);
    set("uBrightness", o.brightness);
    set("uSpecular", o.specular);
    set("uRim", o.rimLight);
    set("uEdge", o.edgeWidth * dpr);
    set("uLight", Math.sin(angle), -Math.cos(angle));
    set("uMinContrast", output === "material" && !text ? 1 : 0);
    set("uMode", MODES[output]);
    set("uShapeCount", count);
    setArray("uShapeBox", count);
    setArray("uShapeRadii", count);
    setArray("uShapeFill", count);
    setArray("uShapeA", count);
    setArray("uShapeB", count);
    set("uMergeK", s.merge?.k ?? 0);
    set("uMergeP", s.merge?.p ?? 2);
    set("uPointer", s.pointer?.x ?? 0, s.pointer?.y ?? 0, s.pointer?.radius ?? 0);
    g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
  }

  /** The 2D context of a surface's layer; the layer may be new, or the surface may have changed its source. */
  function layerOf(s: BackendSurface): LayerEntry {
    let entry = layers.get(s.id);
    if (entry?.canvas !== s.layer) {
      const context = s.layer.getContext("2d");
      if (!context) throw new Error("Canvas 2D is unavailable for a layer.");
      entry = { canvas: s.layer, context, sourceId: s.source.id };
      layers.set(s.id, entry);
    }
    if (entry.sourceId !== s.source.id) {
      const previous = entry.sourceId;
      entry.sourceId = s.source.id;
      releaseUnused(previous);
    }
    return entry;
  }

  /** Copies the surfaces of a batch from the drawing buffer into their layers, through one copy if there are several. */
  function present(
    batch: readonly { surface: BackendSurface; place: AtlasPlace }[],
    width: number,
    height: number,
  ): void {
    let from = canvas as HTMLCanvasElement;
    if (batch.length > 1) {
      const context = (stage ??= document.createElement("canvas").getContext("2d"));
      if (!context) throw new Error("Canvas 2D is unavailable.");
      fit(context.canvas, width, height);
      context.globalCompositeOperation = "copy";
      context.drawImage(from, 0, 0, width, height, 0, 0, width, height);
      from = context.canvas;
    }
    for (const { surface, place } of batch) {
      const { pixelWidth: w, pixelHeight: h } = surface;
      const { context } = layerOf(surface);
      context.clearRect(0, 0, w, h);
      context.drawImage(from, place.x, place.y, w, h, 0, 0, w, h);
    }
  }

  function failed(s: BackendSurface, error: unknown): void {
    // One unusable source (for example a texture upload the browser refused) must not end the backend: that layer is
    // left empty, so the CSS material shows through it.
    if (errors.length < 32) errors.push(error instanceof Error ? error.message : String(error));
    layers.get(s.id)?.context.clearRect(0, 0, s.pixelWidth, s.pixelHeight);
  }

  function releaseGl(): void {
    const g = gl;
    if (g && !g.isContextLost()) {
      for (const entry of textures.values()) releaseEntry(g, entry);
      for (const entry of fields.values()) g.deleteTexture(entry.texture);
      for (const sync of fences) g.deleteSync(sync);
      if (program) g.deleteProgram(program);
      if (vao) g.deleteVertexArray(vao);
      if (buffer) g.deleteBuffer(buffer);
      if (framebuffer) g.deleteFramebuffer(framebuffer);
      // Lose the context on purpose: the driver frees it now instead of at garbage collection.
      g.getExtension("WEBGL_lose_context")?.loseContext();
    }
    textures.clear();
    fields.clear();
    fences.length = 0;
    program = null;
    capacity = 0;
    vao = null;
    buffer = null;
    framebuffer = null;
    locations = {};
    gl = null;
  }

  return {
    name: "webgl2",
    get shapes() {
      return capacity > 1;
    },
    get resources() {
      return (gl ? 1 : 0) + textures.size + fields.size + layers.size + (framebuffer ? 1 : 0);
    },
    get renders() {
      return counts.renders;
    },
    get lastRendered() {
      return lastRendered;
    },
    async init(engineHost) {
      if (disposed) throw new Error("The WebGL 2 backend was disposed.");
      const started = performance.now();
      host = engineHost;
      canvas = document.createElement("canvas");
      canvas.width = 256;
      canvas.height = 256;
      canvas.addEventListener("webglcontextlost", onLost);
      const context = canvas.getContext("webgl2", {
        alpha: true,
        premultipliedAlpha: true,
        antialias: false,
        depth: false,
        stencil: false,
        preserveDrawingBuffer: false,
        failIfMajorPerformanceCaveat: !options.allowSoftware,
      });
      if (!context) {
        throw new Error(options.allowSoftware ? "WebGL 2 is unavailable." : "WebGL 2 is unavailable or software-only.");
      }
      gl = context;
      const info = context.getExtension("WEBGL_debug_renderer_info");
      renderer = String(context.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : context.RENDERER) ?? "");
      if (!options.allowSoftware && SOFTWARE.test(renderer))
        throw new Error(`WebGL 2 uses a software renderer (${renderer}).`);
      {
        // A page that already has a group pays for the larger program once, here; others never do.
        const maxShapes = engineHost.groups ? MAX_SHAPES : 1;
        const linked = await link(maxShapes);
        vao = context.createVertexArray();
        buffer = context.createBuffer();
        context.bindVertexArray(vao);
        context.bindBuffer(context.ARRAY_BUFFER, buffer);
        context.bufferData(context.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), context.STATIC_DRAW);
        context.enableVertexAttribArray(0);
        context.vertexAttribPointer(0, 2, context.FLOAT, false, 0, 0);
        context.bindVertexArray(null);
        context.disable(context.BLEND);
        maxTexture = Math.min(options.maxTextureSize ?? 4096, context.getParameter(context.MAX_TEXTURE_SIZE) as number);
        const viewport = context.getParameter(context.MAX_VIEWPORT_DIMS) as Int32Array;
        maxCanvas = Math.min(8192, viewport[0] ?? 4096, viewport[1] ?? 4096);
        adopt(linked, maxShapes);
      }
      counts.initMs = performance.now() - started;
    },
    backlog,
    prepareShapes() {
      if (capacity === MAX_SHAPES) return Promise.resolve();
      upgrade ??= link(MAX_SHAPES).then((linked) => {
        if (disposed || !gl || gl.isContextLost()) throw new Error("The WebGL 2 backend was disposed.");
        adopt(linked, MAX_SHAPES);
      });
      return upgrade;
    },
    render(surfaces) {
      counts.renders++;
      lastRendered = [];
      if (!gl || lost || gl.isContextLost()) return;
      const started = performance.now();
      for (const s of surfaces) {
        const entry = textures.get(s.source.id);
        if (entry) entry.settling = false;
      }
      // A still image is uploaded at the resolution its closest surface needs; video and canvas sources at their own.
      const levels = new Map<number, number>();
      const usable: BackendSurface[] = [];
      for (const s of surfaces) {
        const { region, source } = s;
        const density = Math.min(region.width / s.pixelWidth, region.height / s.pixelHeight);
        const level = source.kind === "image" ? textureLevel(density) : 0;
        levels.set(source.id, Math.min(level, levels.get(source.id) ?? level));
        if (s.pixelWidth <= maxCanvas && s.pixelHeight <= maxCanvas) usable.push(s);
        else failed(s, new Error(`Surface of ${s.pixelWidth} x ${s.pixelHeight} px exceeds ${maxCanvas} px.`));
      }
      const items = usable.map((s) => ({ width: s.pixelWidth, height: s.pixelHeight }));
      for (const batch of packAtlas(items, Math.min(ATLAS_SIDE, maxCanvas))) {
        fit(canvas as HTMLCanvasElement, batch.width, batch.height);
        const drawn: { surface: BackendSurface; place: AtlasPlace }[] = [];
        for (const place of batch.places) {
          const surface = usable[place.index] as BackendSurface;
          try {
            drawSurface(surface, levels.get(surface.source.id) ?? 0, place.x, place.y);
            drawn.push({ surface, place });
          } catch (error) {
            failed(surface, error);
          }
        }
        try {
          present(drawn, batch.width, batch.height);
          for (const { surface } of drawn) lastRendered.push(surface.id);
          counts.surfaces += drawn.length;
        } catch (error) {
          for (const { surface } of drawn) failed(surface, error);
        }
      }
      lastRender = performance.now();
      const fence = fences.length < 8 ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      if (fence) {
        fences.push(fence);
        gl.flush();
      }
      releaseWhenIdle();
      counts.lastRenderMs = performance.now() - started;
      counts.maxRenderMs = Math.max(counts.maxRenderMs, counts.lastRenderMs);
      for (const id of new Set(surfaces.map((s) => s.source.id))) {
        const entry = textures.get(id);
        if (entry) settleLater(id, entry);
      }
    },
    releaseSource(sourceId) {
      for (const entry of layers.values()) {
        if (entry.sourceId === sourceId) entry.context.clearRect(0, 0, entry.canvas.width, entry.canvas.height);
      }
      deleteTexture(sourceId);
    },
    removeSurface(surfaceId) {
      deleteField(surfaceId);
      const entry = layers.get(surfaceId);
      if (!entry) return;
      entry.context.clearRect(0, 0, entry.canvas.width, entry.canvas.height);
      layers.delete(surfaceId);
      adaptations.delete(surfaceId);
      releaseUnused(entry.sourceId);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      host = null;
      for (const entry of layers.values()) entry.context.clearRect(0, 0, entry.canvas.width, entry.canvas.height);
      layers.clear();
      adaptations.clear();
      canvas?.removeEventListener("webglcontextlost", onLost);
      if (idle !== null) clearTimeout(idle);
      idle = null;
      releaseGl();
      if (canvas) {
        canvas.width = 0;
        canvas.height = 0;
      }
      canvas = null;
      for (const c of [colorCanvas, scratch, stage?.canvas]) {
        if (c) {
          c.width = 0;
          c.height = 0;
        }
      }
      colorCanvas = null;
      scratch = null;
      stage = null;
      colors.clear();
    },
    stats() {
      let bytes = 0;
      for (const t of textures.values()) bytes += Math.round((t.texWidth * t.texHeight * 4 * 4) / 3);
      return {
        initMs: counts.initMs,
        capacity,
        contexts: gl && !lost && !gl.isContextLost() ? 1 : 0,
        textures: textures.size,
        textureBytes: bytes,
        uploads: counts.uploads,
        uploadMs: counts.uploadMs,
        lastUploadMs: counts.lastUploadMs,
        renders: counts.renders,
        surfacesRendered: counts.surfaces,
        lastRenderMs: counts.lastRenderMs,
        maxRenderMs: counts.maxRenderMs,
        canvas: [canvas?.width ?? 0, canvas?.height ?? 0],
        stage: [stage?.canvas.width ?? 0, stage?.canvas.height ?? 0],
        renderer,
        lost,
        errors: [...errors],
        fields: fields.size,
        fieldUploads: counts.fieldUploads,
        backdropReads: counts.backdropReads,
        asyncBackdropReads: counts.asyncReads,
        backdropReadMs: counts.backdropReadMs,
        lastBackdropReadMs: counts.lastBackdropReadMs,
      };
    },
    adaptation(element) {
      for (const a of adaptations.values()) if (a.element === element) return a.material;
      return null;
    },
    simulateContextLoss() {
      gl?.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}
