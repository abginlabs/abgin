// Fog (docs/components/fog.md): a photo behind a pane of cold glass. The glass is fogged, a finger or the pointer wipes it
// clear, and it fogs up again. Drops gather and run down, words are written into the fog, and another photo comes with a
// breath on the glass.
//
// It draws in a canvas over the photo, with WebGL 2. The photo stays an <img>, so where it is, how large it is and which
// part of it shows is CSS (object-position), and without WebGL the stylesheet lays a plain fog over it.

import type { Scope } from "@abgin/core/lifecycle";
import { motionScale } from "@abgin/core/motion";
import { readPrefix } from "@abgin/core/config";
import { defineBehavior, type Behavior } from "./behavior.ts";
import { directionOf, inlineSign } from "./direction.ts";
import { DROP, DROP_POINTS, PANE, PLAIN, QUAD, TOUCH, TOUCH_POINTS } from "./fog-shaders.ts";
import { around, written, type Point } from "./letters.ts";

export type { Point } from "./letters.ts";

interface Pane {
  wipe(way: readonly Point[], radius: number, stays: boolean): void;
  breathe(seconds: number): void;
}
const panes = new WeakMap<Element, Pane>();

/** Wipes a way over the glass, in px from the corner of the fog. It fogs up again, or with `stays` it stays clear until
    another photo comes. */
export function wipeFog(
  fog: HTMLElement,
  way: readonly Point[],
  { radius = 20, stays = false }: { readonly radius?: number; readonly stays?: boolean } = {},
): void {
  panes.get(fog)?.wipe(way, radius, stays);
}
/** Breathes on the glass: all of it fogs up, so there is room to draw. After some seconds it is as before. */
export function breatheOn(fog: HTMLElement, seconds = 14): void {
  panes.get(fog)?.breathe(seconds);
}

type Four = [number, number, number, number];
interface Loaded {
  readonly source: string;
  readonly sharp: WebGLTexture;
  readonly soft: WebGLTexture;
  readonly width: number;
  readonly height: number;
}
/** A photo with the fog its styles gave it when it came. */
interface Shown {
  is: Loaded;
  crop: Four;
  /** Fog at the start, at the bottom, at the edges, and everywhere, from 0 to 1. */
  fog: Four;
  milk: Four;
}
interface Drop {
  x: number;
  y: number;
  r: number;
  full: number;
  speed: number;
  rest: number;
  run: boolean;
  last: number;
}
interface Program {
  readonly id: WebGLProgram;
  readonly at: (name: string) => WebGLUniformLocation | null;
}

const clamp = (value: number): number => Math.max(0, Math.min(1, value));
const ease = (t: number): number => (t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2);
const smooth = (from: number, to: number, value: number): number => {
  const t = clamp((value - from) / (to - from));
  return t * t * (3 - 2 * t);
};

/** A stroke as many near points. A finger never turns on the spot, so each one moves toward the middle of its neighbors. */
function finger(points: readonly Point[]): Point[] {
  const out: Point[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const [a, b, c, d] = around(points, i);
    const steps = Math.max(1, Math.ceil(Math.hypot(c.x - b.x, c.y - b.y) / 2.5));
    const curve = (p: number, q: number, r: number, s: number, t: number): number =>
      0.5 * (2 * q + (r - p) * t + (2 * p - 5 * q + 4 * r - s) * t * t + (3 * q - p - 3 * r + s) * t * t * t);
    for (let n = 0; n < steps; n++)
      out.push({ x: curve(a.x, b.x, c.x, d.x, n / steps), y: curve(a.y, b.y, c.y, d.y, n / steps) });
  }
  const end = points.at(-1);
  if (end) out.push(end);
  return out.map((point, i) => {
    const near = Math.min(7, i, out.length - 1 - i);
    let [x, y, all] = [0, 0, 0];
    for (let n = -near; n <= near; n++) {
      const much = near + 1 - Math.abs(n);
      x += (out[i + n]?.x ?? 0) * much;
      y += (out[i + n]?.y ?? 0) * much;
      all += much;
    }
    return near ? { x: x / all, y: y / all } : point;
  });
}

/** How long new water gathers after the last thing that happened to the glass, in milliseconds. Then it comes to rest. */
const LIVELY = 20_000;

/** Mount it on each `fog`, or let `@abgin/ui/auto` do it. */
export const fog: Behavior = /* @__PURE__ */ defineBehavior({
  name: "fog",
  setup(root: HTMLElement, scope: Scope) {
    const doc = root.ownerDocument;
    const view = doc.defaultView;
    const photo = root.querySelector("img");
    if (!view || !photo) return;
    const prefix = readPrefix(doc.documentElement);
    const canvas = doc.createElement("canvas");
    canvas.ariaHidden = "true";
    canvas.className = `${prefix}fog-pane`;
    const gl = canvas.getContext("webgl2", { antialias: false, alpha: false });
    // The stylesheet's own fog stays.
    if (!gl) return;

    const calm = (): boolean => !motionScale(root);
    const token = (name: string, fallback: number): number => {
      const value = Number.parseFloat(view.getComputedStyle(root).getPropertyValue(`--ab-fog-${name}`));
      return Number.isNaN(value) ? fallback : value;
    };

    // ---- Small things of WebGL ----

    const program = (vertex: string, fragment: string): Program => {
      const id = gl.createProgram();
      for (const [type, source] of [
        [gl.VERTEX_SHADER, vertex],
        [gl.FRAGMENT_SHADER, fragment],
      ] as const) {
        const shader = gl.createShader(type);
        if (!shader) continue;
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        gl.attachShader(id, shader);
      }
      for (const name of ["at", "drop", "touch"]) gl.bindAttribLocation(id, 0, name);
      gl.linkProgram(id);
      const places = new Map<string, WebGLUniformLocation | null>();
      return {
        id,
        at(name) {
          if (!places.has(name)) places.set(name, gl.getUniformLocation(id, name));
          return places.get(name) ?? null;
        },
      };
    };
    const texture = (source: TexImageSource | null, mip: boolean, width = 0, height = 0): WebGLTexture => {
      const made = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, made);
      if (source) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
      else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.MIRRORED_REPEAT);
      if (mip) gl.generateMipmap(gl.TEXTURE_2D);
      return made;
    };
    let programs: Record<"pane" | "drop" | "touch" | "plain", Program>;
    let corners: WebGLBuffer | null;
    let points: WebGLBuffer | null;
    /** What is wiped off: red by a hand, it fogs up again; green for good. */
    let map: { frame: WebGLFramebuffer; texture: WebGLTexture; width: number; height: number } | null = null;
    const draw = (buffer: WebGLBuffer | null, size: number, mode: number, count: number): void => {
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, size, gl.FLOAT, false, 0, 0);
      gl.drawArrays(mode, 0, count);
    };
    const cover = (): void => {
      draw(corners, 2, gl.TRIANGLES, 3);
    };
    const dots = (list: readonly number[], size: number): void => {
      gl.bindBuffer(gl.ARRAY_BUFFER, points);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(list), gl.STREAM_DRAW);
      draw(points, size, gl.POINTS, list.length / size);
    };
    const prepare = (): void => {
      programs = {
        pane: program(QUAD, PANE),
        drop: program(DROP_POINTS, DROP),
        touch: program(TOUCH_POINTS, TOUCH),
        plain: program(QUAD, PLAIN),
      };
      corners = gl.createBuffer();
      points = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, corners);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    };

    // ---- What is on the glass ----

    let width = 1;
    let height = 1;
    let ratio = 1;
    let now: Shown | null = null;
    let next: Shown | null = null;
    /** A breath that brings the next photo: how far it has come and gone, and where it started, from 0 to 1. */
    let wave: { came: number; went: number; mouth: Point; began: number } | null = null;
    /** Fog over all of it, from 0 to 1, and where that goes. */
    let breath = 1;
    let breathTo = 0;
    let drops: Drop[] = [];
    /** Wiped since the last frame: x, y and radius of each touch. */
    let hand: number[] = [];
    let pen: number[] = [];
    /** What a finger still has to write, how fast, and where water will run from it. */
    let script: number[] = [];
    let quick = 0;
    let runs: { x: number; y: number; at: number }[] = [];
    let marked = 0;
    let fading = 0;
    /** What people wiped for good, as parts of the pane. */
    let kept: { way: readonly Point[]; radius: number }[] = [];
    /** The fog behind the words, and where it is going: the middle, half the size, and how much of it there is. */
    let page = [0, 0, 0, 0, 0];
    let pageTo = page;
    const lean = { x: 0, y: 0, toX: 0, toY: 0 };
    let pointer: Point | null = null;
    let mouth: Point = { x: 0.5, y: 0.6 };

    const phone = (): boolean => width < height;
    /** How much fog there is at a place, about as the shader has it. */
    const fogAt = (x: number, y: number): number => {
      if (!now) return 0;
      const [start, bottom, edges, all] = now.fog;
      const [p, q] = [inlineSign(directionOf(root)) > 0 ? x / width : 1 - x / width, y / height];
      const s = phone() ? 1 - smooth(0.1, 0.5, q) : 1 - smooth(0.12, 0.62, p);
      const e = smooth(0.72, 1.12, Math.max(Math.abs(p - 0.5), Math.abs(q - 0.5)) * 2);
      const b = smooth(phone() ? 0.42 : 0.62, 1, q);
      return Math.max(breath, 1 - (1 - start * s) * (1 - bottom * b) * (1 - edges * e) * (1 - all));
    };

    // ---- The photo ----

    /** The color of the fog as numbers. */
    const milk = (): Four => {
      const one = doc.createElement("canvas");
      one.width = one.height = 1;
      const pen = one.getContext("2d", { willReadFrequently: true });
      if (!pen) return [1, 1, 1, 0.3];
      pen.fillStyle = view.getComputedStyle(root).columnRuleColor;
      pen.fillRect(0, 0, 1, 1);
      const [r = 0, g = 0, b = 0, a = 0] = pen.getImageData(0, 0, 1, 1).data;
      return [r / 255, g / 255, b / 255, a / 255];
    };
    /** Where the fog lies in the photo, as its own CSS has it: x, y, width and height, from 0 to 1. */
    const crop = (is: Loaded): Four => {
      const style = view.getComputedStyle(photo);
      const [w, h] = [photo.offsetWidth || width, photo.offsetHeight || height];
      const fit = style.objectFit === "contain" ? Math.min : Math.max;
      const scale = fit(w / is.width, h / is.height);
      const [full, tall] = style.objectFit === "fill" ? [w, h] : [is.width * scale, is.height * scale];
      const [px = "50%", py = "50%"] = style.objectPosition.split(" ");
      const place = (value: string, room: number): number =>
        value.endsWith("%") ? (Number.parseFloat(value) / 100) * room : Number.parseFloat(value) || 0;
      const left = photo.offsetLeft + place(px, w - full);
      const top = photo.offsetTop + place(py, h - tall);
      // A little closer than the photo itself, so it can lean with the pointer.
      const near = 0.985;
      const [cw, ch] = [(width / full) * near, (height / tall) * near];
      const x = (-left + (width * (1 - near)) / 2) / full;
      const y = (-top + (height * (1 - near)) / 2) / tall;
      return style.scale.startsWith("-1") ? [1 - x, y, -cw, ch] : [x, y, cw, ch];
    };
    const dress = (is: Loaded): Shown => ({
      is,
      crop: crop(is),
      fog: [token("start", 0.9), token("bottom", 0.5), token("edges", 0.7), token("amount", 0.12)],
      milk: milk(),
    });
    const load = async (): Promise<Loaded> => {
      await photo.decode();
      const [w, h] = [photo.naturalWidth, photo.naturalHeight];
      // The same photo out of focus, small.
      const small = doc.createElement("canvas");
      small.width = 192;
      small.height = Math.max(1, Math.round((192 * h) / w));
      const pen = small.getContext("2d");
      if (pen) {
        pen.drawImage(photo, 0, 0, small.width, small.height);
        pen.globalAlpha = 0.5;
        for (let i = 0; i < 24; i++) {
          const a = (i * Math.PI) / 4;
          pen.drawImage(small, Math.cos(a) * 4, Math.sin(a) * 4);
        }
      }
      return {
        source: photo.currentSrc,
        sharp: texture(photo, true),
        soft: texture(small, false),
        width: w,
        height: h,
      };
    };
    const forget = (is: Loaded): void => {
      gl.deleteTexture(is.sharp);
      gl.deleteTexture(is.soft);
    };
    let asked = "";
    const show = async (): Promise<void> => {
      asked = photo.currentSrc;
      try {
        const is = await scope.settle(load());
        // Another photo was asked for meanwhile, or a breath is on its way: that one looks again when it ends.
        if (is.source !== photo.currentSrc || wave) {
          forget(is);
          return;
        }
        if (!now) {
          now = dress(is);
          root.setAttribute("data-abgin-fog", "on");
          later(450);
        } else if (now.is.source === is.source) forget(is);
        else {
          next = dress(is);
          wave = { came: 0, went: 0, mouth, began: performance.now() };
          script = [];
          runs = [];
          breathTo = 0;
          fading = performance.now() + 700;
        }
        wake();
      } catch (error) {
        if (scope.disposed) return;
        // A photo from another site without its permission (crossorigin) can't be drawn: the plain fog comes back.
        root.removeAttribute("data-abgin-fog");
        console.warn("Abgin: the fog can't read this photo.", error);
      }
    };
    const arrive = (): void => {
      if (now) forget(now.is);
      now = next;
      next = null;
      wave = null;
      drops = drops.filter((drop) => !drop.run);
      kept = [];
      clean();
      if (photo.currentSrc !== now?.is.source) void show();
      else later(250);
    };

    // ---- Words and clear places ----

    /** Takes off what was wiped for good. */
    const clean = (): void => {
      if (!map) return;
      gl.bindFramebuffer(gl.FRAMEBUFFER, map.frame);
      gl.colorMask(false, true, false, false);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.colorMask(true, true, true, true);
    };
    const wipe = (way: readonly Point[], radius: number, list: number[]): void => {
      way.forEach((a, i) => {
        const b = way[i + 1] ?? a;
        const steps = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / (radius * 0.25)) || 1;
        for (let n = 0; n < steps; n++)
          list.push(a.x + ((b.x - a.x) * n) / steps, a.y + ((b.y - a.y) * n) / steps, radius);
      });
    };
    const boxes = (name: string): { element: HTMLElement; x: number; y: number; w: number; h: number }[] => {
      const at = root.getBoundingClientRect();
      return [...root.querySelectorAll<HTMLElement>(`.${prefix}fog-${name}`)]
        .map((element) => ({ element, r: element.getBoundingClientRect() }))
        .filter(({ r }) => r.width && r.height)
        .map(({ element, r }) => ({ element, x: r.left - at.left, y: r.top - at.top, w: r.width, h: r.height }));
    };
    /** Clears the places a hand wiped, and writes the words. */
    const put = (soft: boolean): void => {
      clean();
      script = [];
      runs = [];
      pen = [];
      for (const { x, y, w, h } of boxes("clear")) {
        // The flat of a hand, to and fro.
        const r = Math.min(w, h * 2) / 5;
        const rows = Math.max(2, Math.round((h - 2 * r) / (r * 1.1)) + 1);
        const way = Array.from({ length: rows }, (_, i) => {
          const at = y + r + ((h - 2 * r) * i) / (rows - 1);
          const [from, to] = [x + r * (1 + 0.3 * (i % 2)), x + w - r * (1 + 0.25 * ((i + 1) % 3))];
          return i % 2
            ? [
                { x: to, y: at },
                { x: from, y: at + r * 0.2 },
              ]
            : [
                { x: from, y: at },
                { x: to, y: at - r * 0.2 },
              ];
        }).flat();
        wipe(way, r, pen);
      }
      for (const { way, radius } of kept)
        wipe(
          way.map((point) => ({ x: point.x * width, y: point.y * height })),
          radius,
          pen,
        );
      for (const { element, x, y, w, h } of boxes("words")) write(element, x, y, w, h);
      const [left, top, right, bottom] = script.reduce<Four>(
        ([a, b, c, d], value, i) =>
          i % 3 === 0
            ? [Math.min(a, value), b, Math.max(c, value), d]
            : i % 3 === 1
              ? [a, Math.min(b, value), c, Math.max(d, value)]
              : [a, b, c, d],
        [Infinity, Infinity, 0, 0],
      );
      pageTo = script.length
        ? [(left + right) / 2, (top + bottom) / 2, (right - left) / 2, (bottom - top) / 2, 1]
        : [...pageTo.slice(0, 4), 0];
      if (!page[4] || !soft || calm()) page = [...pageTo.slice(0, 4), soft && !calm() ? 0 : (pageTo[4] ?? 0)];
      if (soft && !calm()) wake();
      else {
        pen.push(...script);
        script = [];
        runs = [];
        wake();
      }
    };
    const write = (element: HTMLElement, x: number, y: number, w: number, h: number): void => {
      const text = (node: Node): string =>
        [...node.childNodes]
          .map((child) => (child.nodeName === "BR" ? "\n" : child.nodeType === 3 ? (child as Text).data : text(child)))
          .join("");
      const lines = text(element)
        .split("\n")
        .map((line) => line.trim().replace(/\s+/g, " "))
        .filter(Boolean);
      const known = lines.map(written);
      if (!lines.length) return;
      if (known.some((line) => !line)) {
        stamp(element, lines, x, y, w, h);
        return;
      }
      // A finger writes a little uphill, and each line starts further in.
      const widest = Math.max(...known.map((line) => line?.width ?? 0));
      const scale = Math.min(w / (widest + 150 + 200 * (lines.length - 1)), h / (780 * lines.length + 260));
      const r = Math.max(3, scale * 1000 * token("pen", 0.036));
      quick = Math.max(quick, scale * 1000 * 12);
      known.forEach((line, row) => {
        for (const stroke of line?.strokes ?? []) {
          const way = finger(
            stroke.map((point) => {
              const along = (100 + point.x + row * 200) * scale;
              return {
                x: x + along,
                y: y + (720 + row * 780 + point.y) * scale - along * 0.045 + widest * scale * 0.03,
              };
            }),
          );
          for (const point of way) script.push(point.x, point.y, r);
          const low = way.reduce((a, b) => (b.y > a.y ? b : a));
          if (Math.random() < 0.4) runs.push({ ...low, at: performance.now() + 1500 + Math.random() * 7000 });
        }
      });
    };
    /** Letters this hand doesn't know keep the font of their element, and a finger passes along them. */
    const stamp = (
      element: HTMLElement,
      lines: readonly string[],
      x: number,
      y: number,
      w: number,
      h: number,
    ): void => {
      const style = view.getComputedStyle(element);
      const paper = doc.createElement("canvas");
      paper.width = Math.ceil(w);
      paper.height = Math.ceil(h);
      const pen = paper.getContext("2d", { willReadFrequently: true });
      if (!pen) return;
      const rtl = style.direction === "rtl";
      const font = (size: number): string => `${style.fontWeight} ${String(size)}px ${style.fontFamily}`;
      pen.direction = rtl ? "rtl" : "ltr";
      pen.font = font(100);
      const size = Math.min(
        (95 * w) / Math.max(...lines.map((line) => pen.measureText(line).width)),
        h / lines.length / 1.4,
      );
      pen.font = font(size);
      lines.forEach((line, i) => {
        pen.fillText(line, rtl ? w - size * 0.1 : size * 0.1, (i * 1.4 + 1) * size);
      });
      const { data } = pen.getImageData(0, 0, paper.width, paper.height);
      // Points well inside the letters, each with a round touch that reaches their edge: the edges come out smooth.
      const inside = Math.max(1, size * 0.018);
      const step = Math.max(1, inside * 0.7);
      const solid = (px: number, py: number): boolean =>
        (data[4 * (Math.round(py) * paper.width + Math.round(px)) + 3] ?? 0) > 100;
      const found: Point[] = [];
      for (let py = inside; py < paper.height - inside; py += step)
        for (let px = inside; px < paper.width - inside; px += step)
          if (solid(px - inside, py) && solid(px + inside, py) && solid(px, py - inside) && solid(px, py + inside))
            found.push({ x: px, y: py });
      const line = (point: Point): number => Math.floor(point.y / size / 1.4);
      found.sort((a, b) => line(a) - line(b) || (rtl ? b.x - a.x : a.x - b.x));
      quick = Math.max(quick, (found.length / lines.join("").length) * 2.5 * 12);
      for (const point of found) script.push(x + point.x, y + point.y, inside * 1.9);
    };
    let soon = 0;
    /** Puts words and clear places on the glass, once it stands still. */
    const later = (wait: number, soft = true): void => {
      clearTimeout(soon);
      soon = view.setTimeout(() => {
        if (now && !wave) put(soft);
      }, wait);
    };

    // ---- Water ----

    const drip = (x: number, y: number, r: number): void => {
      if (drops.length < 150)
        drops.push({ x, y, r: r * 0.4, full: r, speed: 0, rest: Math.random() * 0.6, run: r > 4, last: y });
    };
    /** Moves the drops, and says if any still has a way to go. */
    const flow = (dt: number, time: number): boolean => {
      const much = (width * height) / 1.3e6;
      const lively = time < until;
      let moves = lively;
      if (lively && drops.length < 90 * Math.min(1, much) && Math.random() < dt * 7 * much) {
        const [x, y] = [Math.random() * width, Math.random() * height * 0.92];
        if (Math.random() < fogAt(x, y) - 0.15) drip(x, y, 1.2 + Math.random() ** 3 * 2.7);
      }
      for (const run of runs)
        if (run.at < time) {
          drip(run.x, run.y + 4, 4.2 + Math.random() * 1.6);
          run.at = Infinity;
        }
      for (const drop of drops) {
        // Another drop has just taken it in.
        if (drop.y === Infinity) continue;
        drop.r += (drop.full - drop.r) * Math.min(1, dt * 3);
        moves ||= drop.run || drop.full - drop.r > 0.05;
        if (!drop.run) {
          if (lively && Math.random() < dt * 0.004) drop.full += 2.5;
          drop.run = drop.full > 5.2;
          continue;
        }
        drop.rest -= dt;
        if (drop.rest <= 0) {
          // It holds on, lets go, and holds on again.
          if (!lively) {
            drop.run = false;
            drop.full = Math.min(5, drop.full);
            continue;
          }
          drop.speed = Math.random() < 0.3 ? 0 : 30 + Math.random() * 190 * (drop.r / 6);
          drop.rest = 0.25 + Math.random() * 0.9;
        }
        drop.y += drop.speed * dt;
        drop.x += Math.sin(drop.y * 0.05 + drop.full * 9) * drop.speed * dt * 0.05;
        while (drop.y - drop.last > drop.r * 0.4) {
          drop.last += drop.r * 0.4;
          hand.push(drop.x, drop.last - drop.r * 0.2, drop.r * 1.15);
          marked = time;
          if (Math.random() > 0.035) continue;
          // It leaves a bead behind and gets smaller.
          drops.push({ ...drop, y: drop.last - drop.r * 2, r: 0.5, full: 1 + Math.random() * 1.4, run: false });
          drop.full = Math.max(3, drop.full - 0.12);
        }
        for (const other of drops) {
          const near = other.r + drop.r;
          if (other === drop || !other.r || Math.abs(other.x - drop.x) > near || Math.abs(other.y - drop.y) > near)
            continue;
          drop.full = Math.min(9, Math.cbrt(drop.full ** 3 + other.full ** 3));
          other.r = 0;
          other.y = Infinity;
        }
      }
      drops = drops.filter((drop) => drop.y < height + 20 && drop.r > 0);
      return moves;
    };

    // ---- Drawing ----

    let frame = 0;
    let last = 0;
    let owed = 0;
    let seen = false;
    let until = 0;
    const wake = (): void => {
      until = performance.now() + LIVELY;
      if (frame || scope.disposed || !seen || !now) return;
      last = performance.now();
      frame = view.requestAnimationFrame(step);
    };
    const step = (time: number): void => {
      frame = view.requestAnimationFrame(step);
      // Only drops move: half the frames are enough.
      const busy = wave ?? (marked > time - 400 || script.length > 0 || fading > time || breath !== breathTo);
      if (!busy && time - last < 30) return;
      const dt = Math.min(0.05, (time - last) / 1000);
      last = time;
      const still = calm();
      if (wave) {
        const t = (time - wave.began) / (still ? 500 : 1500 * motionScale(root));
        wave.came = 0.2 + ease(clamp(t / 0.62)) * 2.9;
        wave.went = 0.02 + ease(clamp((t - 0.38) / 0.62)) * 2.9;
        if (t >= 1) arrive();
      }
      const more = breathTo - breath;
      breath = Math.abs(more) > 0.002 ? breath + more * Math.min(1, dt * (more > 0 ? 4 : 0.9)) : breathTo;
      const turning = pageTo.some((to, i) => Math.abs(to - (page[i] ?? 0)) > 0.01);
      page = turning ? page.map((is, i) => is + ((pageTo[i] ?? 0) - is) * Math.min(1, dt * 3)) : pageTo;
      let moves = turning;
      if (!still) {
        for (const [a, b] of [
          ["x", "toX"],
          ["y", "toY"],
        ] as const)
          lean[a] += (lean[b] - lean[a]) * Math.min(1, dt * 3);
        if (drying && flow(dt, time)) moves = true;
        moves ||= Math.abs(lean.toX - lean.x) > 0.0001 || Math.abs(lean.toY - lean.y) > 0.0001;
        // A finger is quick on long strokes and lifts between two letters.
        if (script.length) pen.push(...script.splice(0, 3 * Math.max(1, Math.ceil((dt * quick) / 2.5))));
      }
      marks(time, dt);
      paint();
      if (!moves && !wave && !marked && !script.length && fading < time && breath === breathTo) {
        view.cancelAnimationFrame(frame);
        frame = 0;
      }
    };
    let returns = 26;
    let drying = true;
    /** Brings the map of what is wiped off up to this frame. */
    const marks = (time: number, dt: number): void => {
      if (!map) return;
      gl.bindFramebuffer(gl.FRAMEBUFFER, map.frame);
      gl.viewport(0, 0, map.width, map.height);
      gl.enable(gl.BLEND);
      const soon = fading > time;
      // It fogs up again: slowly by itself, at once under a breath.
      owed += dt * 255 * (soon ? 2.2 : marked ? 1 / returns : 0);
      const steps = Math.floor(owed);
      if (steps > 0) {
        owed -= steps;
        gl.blendEquation(gl.FUNC_REVERSE_SUBTRACT);
        gl.blendFunc(gl.ONE, gl.ONE);
        gl.useProgram(programs.plain.id);
        gl.uniform4f(programs.plain.at("fill"), steps / 255, soon ? steps / 255 : 0, 0, 0);
        cover();
      }
      if (marked && time - marked > (returns + 2) * 1000) marked = 0;
      gl.blendEquation(gl.MAX);
      gl.blendFunc(gl.ONE, gl.ONE);
      const { id, at } = programs.touch;
      gl.useProgram(id);
      gl.uniform2f(at("pane"), width, height);
      gl.uniform1f(at("ratio"), map.width / width);
      for (const [list, red] of [
        [hand, 1],
        [pen, 0],
      ] as const) {
        if (!list.length) continue;
        gl.uniform2f(at("kind"), red, 1 - red);
        dots(list, 3);
      }
      hand = [];
      pen = [];
      gl.blendEquation(gl.FUNC_ADD);
      gl.disable(gl.BLEND);
    };
    const paint = (): void => {
      if (!now || !map) return;
      const [a, b] = [now, next ?? now];
      const wiped = map.texture;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, canvas.width, canvas.height);
      const share = ({ id, at }: Program): Program["at"] => {
        gl.useProgram(id);
        [a.is.sharp, a.is.soft, b.is.sharp, b.is.soft, wiped].forEach((each, i) => {
          gl.activeTexture(gl.TEXTURE0 + i);
          gl.bindTexture(gl.TEXTURE_2D, each);
          gl.uniform1i(at(["sharpA", "softA", "sharpB", "softB", "wiped"][i] ?? ""), i);
        });
        gl.uniform4f(at("cropA"), ...a.crop);
        gl.uniform4f(at("cropB"), ...b.crop);
        gl.uniform2f(at("size"), width, height);
        gl.uniform2f(at("lean"), lean.x, lean.y);
        gl.uniform3f(at("wave"), wave?.came ?? 0, wave?.went ?? 0, wave ? 1 : 0);
        gl.uniform2f(at("mouth"), wave?.mouth.x ?? 0.5, wave?.mouth.y ?? 0.5);
        return at;
      };
      const at = share(programs.pane);
      gl.uniform4f(at("fogA"), ...a.fog);
      gl.uniform4f(at("fogB"), ...b.fog);
      gl.uniform4f(at("milkA"), ...a.milk);
      gl.uniform4f(at("milkB"), ...b.milk);
      gl.uniform1f(at("breath"), breath);
      gl.uniform4f(at("page"), page[0] ?? 0, page[1] ?? 0, page[2] ?? 0, page[3] ?? 0);
      gl.uniform1f(at("note"), page[4] ?? 0);
      gl.uniform1f(at("side"), inlineSign(directionOf(root)));
      gl.uniform1f(at("tall"), phone() ? 1 : 0);
      cover();
      if (!drops.length) return;
      const drop = share(programs.drop);
      gl.uniform2f(drop("pane"), width, height);
      gl.uniform1f(drop("ratio"), ratio);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      dots(
        drops.flatMap((d) => [d.x, d.y, d.r, d.run ? Math.min(0.9, d.speed / 190) : 0]),
        4,
      );
      gl.disable(gl.BLEND);
    };

    const resize = (): void => {
      const [w, h] = [root.clientWidth, root.clientHeight];
      if (!w || !h) return;
      const other = w !== width || h !== height;
      [width, height] = [w, h];
      ratio = Math.min(view.devicePixelRatio || 1, w > 1700 ? 1.25 : 1.75);
      if (other || !map) {
        canvas.width = Math.round(w * ratio);
        canvas.height = Math.round(h * ratio);
        const made = texture(null, false, w, h);
        const frame = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, made, 0);
        if (map) {
          gl.deleteFramebuffer(map.frame);
          gl.deleteTexture(map.texture);
        }
        map = { frame, texture: made, width: w, height: h };
        drops = drops.filter((drop) => drop.x < w && drop.y < h);
        // Words have another place now. They are there at once, a finger wrote them before.
        if (now) later(60, false);
      }
      restyle();
    };
    /** Reads the styles again: another theme, another size, another place of the photo. */
    const restyle = (): void => {
      returns = Math.max(1, token("seconds", 26));
      drying = token("drops", 1) > 0;
      if (!drying) drops = [];
      if (now) Object.assign(now, dress(now.is));
      // One frame at once, so a canvas that changed its size is never empty.
      if (now && seen) paint();
      wake();
    };

    // ---- Start, and what people do ----

    prepare();
    photo.after(canvas);
    scope
      .track(
        new view.IntersectionObserver((entries) => {
          seen = entries.at(-1)?.isIntersecting ?? false;
          if (seen) wake();
          else {
            view.cancelAnimationFrame(frame);
            frame = 0;
          }
        }),
      )
      .observe(root);
    scope.track(new view.ResizeObserver(resize)).observe(root);
    resize();
    scope.listen(photo, "load", () => {
      if (photo.currentSrc !== asked) void show();
    });
    if (photo.complete && photo.naturalWidth) void show();

    const words = scope.track(
      new view.MutationObserver((changes) => {
        if (!changes.some((each) => !canvas.contains(each.target))) return;
        // The old words fog up, then a finger writes the new ones.
        script = [];
        fading = performance.now() + 500;
        wake();
        later(700);
      }),
    );
    for (const each of root.querySelectorAll(`.${prefix}fog-words`))
      words.observe(each, { characterData: true, childList: true, subtree: true });
    const looks = scope.track(new view.MutationObserver(restyle));
    looks.observe(doc.documentElement, { attributeFilter: ["data-theme", "class", "dir"] });
    for (const each of [root, photo]) looks.observe(each, { attributeFilter: ["class", "style", "data-theme"] });

    const free = (): boolean => root.getAttribute("data-fog-wipe") === "none";
    scope.listen(
      doc,
      "pointermove",
      (raw) => {
        const event = raw as PointerEvent;
        if (!seen || !now) return;
        const r = root.getBoundingClientRect();
        const at = { x: event.clientX - r.left, y: event.clientY - r.top };
        const before = pointer;
        if (at.x < 0 || at.y < 0 || at.x > width || at.y > height) {
          pointer = null;
          return;
        }
        pointer = at;
        mouth = { x: at.x / width, y: at.y / height };
        lean.toX = (mouth.x - 0.5) * 0.014;
        lean.toY = (mouth.y - 0.5) * 0.014;
        wake();
        const way = before ? Math.hypot(at.x - before.x, at.y - before.y) : Infinity;
        if (!before || way > 260 || free()) return;
        const wide = view.parseFloat(view.getComputedStyle(root).columnRuleWidth) || 20;
        wipe([before, at], wide, hand);
        marked = performance.now();
        // The water that was pushed aside gathers below the finger.
        if (drying && !calm() && Math.random() < way / 420 && fogAt(at.x, at.y) > 0.35)
          drip(at.x + (Math.random() - 0.5) * wide, at.y + wide * 0.8, 2.5 + Math.random() * 3);
      },
      { passive: true },
    );
    const lift = (raw: Event): void => {
      if ((raw as PointerEvent).pointerType !== "mouse") pointer = null;
    };
    scope.listen(doc, "pointerup", lift);
    scope.listen(doc, "pointercancel", lift);

    scope.listen(canvas, "webglcontextlost", (event) => {
      event.preventDefault();
      view.cancelAnimationFrame(frame);
      frame = 0;
      now = next = wave = map = null;
      root.removeAttribute("data-abgin-fog");
    });
    scope.listen(canvas, "webglcontextrestored", () => {
      prepare();
      resize();
      void show();
    });

    panes.set(root, {
      wipe(way, radius, stays) {
        wipe(way, radius, stays ? pen : hand);
        if (stays) kept.push({ way: way.map(({ x, y }) => ({ x: x / width, y: y / height })), radius });
        else marked = performance.now();
        wake();
      },
      breathe(seconds) {
        clearTimeout(soon);
        marked = 0;
        fading = performance.now() + 900;
        breathTo = 1;
        script = [];
        runs = [];
        wake();
        soon = view.setTimeout(() => {
          breathTo = 0;
          wake();
          later(1200);
        }, seconds * 1000);
      },
    });
    scope.onDispose(() => {
      clearTimeout(soon);
      view.cancelAnimationFrame(frame);
      panes.delete(root);
      root.removeAttribute("data-abgin-fog");
      canvas.remove();
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    });
  },
});
