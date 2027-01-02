// Cropper (docs/components/cropper.md): `<div class="cropper"><img src="…" alt="…"></div>`. People move and zoom the
// picture under a frame, pull the frame by its corners, turn it and set it straight. When a hand lets go, the frame glides
// back to the middle and the picture grows with it, so what will stay is always as large as it can be.
//
// Everything is kept in the picture's own pixels: where the middle of the frame is, how large it is, and the angle. What
// is on the screen is worked out from that, and one spring takes the screen from where it is to where it belongs.
//
// `cropFile` opens the same cropper in a dialog and gives back a new file. `@abgin/ui/crop-field` does it for a file
// input with `data-crop`. Nothing leaves the browser.

import { readPrefix } from "@abgin/core/config";
import { createScope, type Scope } from "@abgin/core/lifecycle";
import {
  animate,
  createSpring,
  motionScale,
  readSpring,
  rubberBand,
  velocityOf,
  type PointerSample,
} from "@abgin/core/motion";
import { createAnnouncer } from "./announce.ts";
import { defineBehavior, type Behavior } from "./behavior.ts";
import { regionOf } from "./region.ts";

/** What to cut, in pixels of the picture after it was flipped and turned. */
export interface Crop {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  /** Degrees to the right. */
  readonly rotate: number;
  /** Mirrored, before it is turned. */
  readonly flip: boolean;
}

/** How the cut picture is written. */
export interface CropOutput {
  /** `image/jpeg`, `image/png` or `image/webp`. Default: the type of the picture, or PNG. */
  readonly type?: string | undefined;
  /** From 0 to 1, for JPEG and WebP. Default: 0.9. */
  readonly quality?: number | undefined;
  /** The largest width and height, such as `800x800`. A smaller picture is not made larger. */
  readonly size?: string | undefined;
}

export interface CropFileOptions extends CropOutput {
  /** The shape of the frame, or several to choose from: `free`, `round`, `1/1`, `16/9`. Default: `free`. */
  readonly crop?: string | undefined;
  /** What stands under the picture: `zoom`, `straighten`, `turn`, `flip`, `reset`. Default: `zoom turn`. */
  readonly tools?: string | undefined;
  /** The smallest part people may cut, such as `400x400`, in pixels. */
  readonly min?: string | undefined;
  /** An element of the page whose look the dialog takes. Default: the one that has the focus. */
  readonly from?: HTMLElement | undefined;
  /** The words, by the names of the attributes, such as `data-label-done`. */
  readonly words?: ((name: string) => string | null) | undefined;
  /** Which of how many, for the title. */
  readonly count?: readonly [index: number, count: number] | undefined;
}

export const CROP_EVENT = "abgin:crop";
/** On a mounted cropper: `ready` once the picture is there, `held` while a hand is on it. */
export const CROPPER_ATTRIBUTE = "data-abgin-cropper";

const WORDS = {
  "data-label-picture": "Picture to crop. Arrow keys move it, plus and minus zoom, Shift and an arrow change the frame",
  "data-label-shape": "Shape",
  "data-label-free": "Free",
  "data-label-round": "Round",
  "data-label-zoom": "Zoom",
  "data-label-straighten": "Straighten",
  "data-label-turn": "Turn left",
  "data-label-flip": "Flip",
  "data-label-reset": "Start over",
  "data-label-size": "{width} by {height} pixels",
  "data-label-title": "Crop the picture",
  "data-label-count": "{index} of {count}",
  "data-label-cancel": "Cancel",
  "data-label-done": "Use picture",
};
type Word = keyof typeof WORDS;

/** More pixels than this, and a phone gives back an empty picture. */
const MOST_PIXELS = 16_777_216;
/** How much closer than the whole picture people can go. */
const MOST_ZOOM = 8;
/** How close to an edge of the frame a hand takes it, in CSS px. */
const REACH = { mouse: 12, finger: 24 };
/** What stays free around the frame, so a hand can take it from the outside too. */
const ROOM = 20;

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));
/** `800x600` as two numbers. */
const pair = (text: string | null | undefined): readonly [number, number] | null => {
  const [w, h] = (text ?? "").split(/[x×]/).map(Number);
  return w && w > 0 ? [w, h && h > 0 ? h : w] : null;
};
/** `16/9` as a number; 0 is free. */
const ratioOf = (shape: string): number => {
  if (shape === "round") return 1;
  const [w, h] = shape.split(/[/:]/).map(Number);
  const ratio = (w ?? 0) / (h ?? 1);
  return Number.isFinite(ratio) && ratio > 0 ? ratio : 0;
};

/** The part of the picture that stays: its middle from the middle of the picture, its size, and how it is turned. */
interface Cut {
  x: number;
  y: number;
  w: number;
  h: number;
  /** Quarters of a turn to the right; the rest of the angle, in degrees. */
  turns: number;
  tilt: number;
  flip: boolean;
  shape: string;
}
interface Picture {
  readonly img: HTMLImageElement;
  readonly w: number;
  readonly h: number;
}
interface Live {
  readonly picture: () => Picture | null;
  readonly cut: () => Cut;
  readonly changed: () => boolean;
}
const live = new WeakMap<HTMLElement, Live>();
/** What people did, for a cropper that starts again with the same picture, as after a server drew the page anew. */
const before = new WeakMap<HTMLElement, { readonly src: string; readonly cut: Cut }>();

const angleOf = ({ turns, tilt }: Cut): number => ((turns * 90 + tilt) * Math.PI) / 180;
/** From the screen's axes to the picture's. */
const inPicture = (dx: number, dy: number, cut: Cut): [number, number] => {
  const a = angleOf(cut);
  const [cos, sin] = [Math.cos(a), Math.sin(a)];
  return [(cos * dx + sin * dy) * (cut.flip ? -1 : 1), cos * dy - sin * dx];
};
/** Half of what the frame takes of the picture, along the picture's own sides. */
const halfOf = (w: number, h: number, cut: Cut): [number, number] => {
  const a = angleOf(cut);
  const [cos, sin] = [Math.abs(Math.cos(a)), Math.abs(Math.sin(a))];
  return [(cos * w + sin * h) / 2, (sin * w + cos * h) / 2];
};
/** The largest frame of this shape that the picture can fill. */
const largest = (w: number, h: number, cut: Cut, picture: Picture): number => {
  const [x, y] = halfOf(w, h, cut);
  return Math.min(picture.w / 2 / x, picture.h / 2 / y);
};
/** Makes the frame small enough, and moves it until the picture fills it. */
function fit(cut: Cut, picture: Picture): Cut {
  const k = Math.min(1, largest(cut.w, cut.h, cut, picture));
  const [w, h] = [cut.w * k, cut.h * k];
  const [x, y] = halfOf(w, h, cut);
  const [mx, my] = [Math.max(0, picture.w / 2 - x), Math.max(0, picture.h / 2 - y)];
  return { ...cut, w, h, x: clamp(cut.x, -mx, mx), y: clamp(cut.y, -my, my) };
}
const fills = (cut: Cut, picture: Picture): boolean => {
  const [x, y] = halfOf(cut.w, cut.h, cut);
  return Math.abs(cut.x) + x <= picture.w / 2 + 1e-6 && Math.abs(cut.y) + y <= picture.h / 2 + 1e-6;
};

function cropOf(cut: Cut, picture: Picture): Crop {
  const a = angleOf(cut);
  const [cos, sin] = [Math.cos(a), Math.sin(a)];
  const [midX, midY] = halfOf(picture.w, picture.h, cut);
  const x = cut.x * (cut.flip ? -1 : 1);
  const [width, height] = [Math.max(1, Math.round(cut.w)), Math.max(1, Math.round(cut.h))];
  const rotate = (((cut.turns * 90 + cut.tilt) % 360) + 360) % 360;
  return {
    x: clamp(Math.round(midX + cos * x - sin * cut.y - cut.w / 2), 0, Math.max(0, Math.round(midX * 2) - width)),
    y: clamp(Math.round(midY + sin * x + cos * cut.y - cut.h / 2), 0, Math.max(0, Math.round(midY * 2) - height)),
    width,
    height,
    rotate: Math.round(rotate * 10) / 10,
    flip: cut.flip,
  };
}

/** The other way round: the frame of a crop from before, or null when there is none or it has none of the shapes. */
function cutOf(text: string | undefined, shapes: readonly string[], picture: Picture): Cut | null {
  const crop = JSON.parse(text || "null") as Crop | null;
  if (!crop) return crop;
  const { width: w, height: h, rotate } = crop;
  // A small crop has whole pixels, so its shape is a little off.
  const shape = shapes.find((name) => !ratioOf(name) || Math.abs(w / h / ratioOf(name) - 1) < 0.02);
  if (!shape) return null;
  const turns = Math.round(rotate / 90);
  const cut: Cut = { ...crop, w, h, turns, tilt: rotate - turns * 90, shape };
  const [midX, midY] = halfOf(picture.w, picture.h, cut);
  [cut.x, cut.y] = inPicture(cut.x + w / 2 - midX, cut.y + h / 2 - midY, cut);
  return cut;
}

/** What a mounted cropper would cut now, or null while its picture is not there. */
export function getCrop(element: HTMLElement): Crop | null {
  const one = live.get(element);
  const picture = one?.picture();
  return one && picture ? cropOf(one.cut(), picture) : null;
}

/** Cuts the picture of a mounted cropper. A picture from another site needs `crossorigin`, or the browser refuses. */
export async function cropPicture(element: HTMLElement, output: CropOutput = {}): Promise<Blob> {
  const one = live.get(element);
  const picture = one?.picture();
  if (!one || !picture) throw new Error("The cropper has no picture yet.");
  const cut = one.cut();
  const { width, height } = cropOf(cut, picture);
  const size = pair(output.size ?? element.dataset["cropSize"]);
  const k = Math.min(
    1,
    size ? Math.min(size[0] / width, size[1] / height) : 1,
    Math.sqrt(MOST_PIXELS / width / height),
  );
  const canvas = element.ownerDocument.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * k));
  canvas.height = Math.max(1, Math.round(height * k));
  const type = output.type ?? element.dataset["cropType"] ?? "image/png";
  const pen = canvas.getContext("2d");
  if (!pen) throw new Error("This browser gave no canvas.");
  pen.imageSmoothingQuality = "high";
  // JPEG has no clear parts: they would turn black.
  if (type === "image/jpeg") {
    pen.fillStyle = "white";
    pen.fillRect(0, 0, canvas.width, canvas.height);
  }
  pen.translate(canvas.width / 2, canvas.height / 2);
  pen.scale(canvas.width / cut.w, canvas.height / cut.h);
  pen.rotate(angleOf(cut));
  if (cut.flip) pen.scale(-1, 1);
  pen.drawImage(picture.img, -picture.w / 2 - cut.x, -picture.h / 2 - cut.y, picture.w, picture.h);
  const quality = output.quality ?? (Number(element.dataset["cropQuality"]) || 0.9);
  const blob = await new Promise<Blob | null>((done) => {
    canvas.toBlob(done, type, quality);
  });
  // A phone holds the memory of a canvas until it is small.
  canvas.width = canvas.height = 0;
  if (!blob) throw new Error("This browser could not write the picture.");
  return blob;
}

/** Mount it on each `cropper`, or let `@abgin/ui/auto` do it. */
export const cropper: Behavior = /* @__PURE__ */ defineBehavior({
  name: "cropper",
  setup(element: HTMLElement, scope: Scope) {
    const doc = element.ownerDocument;
    const prefix = readPrefix(doc.documentElement);
    const own = element.querySelector<HTMLImageElement>(`:scope > img, :scope > picture > img`);
    if (!element.classList.contains(`${prefix}cropper`) || !own) return;
    const source = own;
    const holder = source.parentElement === element ? source : (source.parentElement as HTMLElement);
    const say = (name: Word, values: Record<string, number> = {}): string =>
      (element.getAttribute(name) ?? WORDS[name]).replace(/\{(\w+)\}/g, (_, key: string) =>
        (values[key] ?? 0).toLocaleString("en", { useGrouping: false }),
      );
    const make = <K extends keyof HTMLElementTagNameMap>(
      tag: K,
      names: string,
      into?: Node,
    ): HTMLElementTagNameMap[K] => {
      const part = doc.createElement(tag);
      part.className = names.replace(/\S+/g, (name) => prefix + name);
      into?.appendChild(part);
      return part;
    };

    const shapes = (element.dataset["crop"] ?? "").split(/[\s,]+/).filter(Boolean);
    if (!shapes.length) shapes.push("free");
    const [first = "free"] = shapes;

    // --- The parts. ---

    const stage = make("div", "cropper-stage");
    stage.tabIndex = 0;
    stage.setAttribute("role", "application");
    stage.setAttribute("aria-label", [source.alt, say("data-label-picture")].filter(Boolean).join(". "));
    const glow = make("canvas", "", stage);
    const img = make("img", "cropper-picture", stage);
    img.alt = "";
    img.draggable = false;
    const frame = make("div", "cropper-frame", stage);
    const corners = make("div", "cropper-corners", frame);
    for (let i = 0; i < 4; i++) make("i", "", corners);
    holder.before(stage);
    holder.hidden = true;

    let picture: Picture | null = null;
    let cut: Cut = { x: 0, y: 0, w: 1, h: 1, turns: 0, tilt: 0, flip: false, shape: first };
    /** What people wanted before they set it straight: the frame grows back to it. */
    let wanted = cut;
    let start = cut;
    const min = pair(element.dataset["cropMin"]);
    const field = element.querySelector<HTMLInputElement>(":scope > input[type=hidden]");
    const ratio = (): number => ratioOf(cut.shape);

    // --- What is on the screen. ---

    /** The middle of the frame and its size, pixels of the screen for one of the picture, the angle, the mirror, and the
     * place in the picture that lies in the middle of the frame. */
    type View = readonly [
      fx: number,
      fy: number,
      fw: number,
      fh: number,
      s: number,
      a: number,
      m: number,
      x: number,
      y: number,
    ];
    let from: View | null = null;
    let to: View = [0, 0, 1, 1, 1, 0, 1, 0, 0];
    /** From 1, where it was, to 0, where it belongs. */
    const late = createSpring({ restDelta: 0.0005 });
    let box = { w: 0, h: 0 };
    /** While a hand pulls the frame it is where the hand is, not in the middle. */
    let held: { fx: number; fy: number; s: number } | null = null;
    /** How far the picture is pulled past its end, in CSS px. */
    let over = [0, 0] as readonly [number, number];

    const now = (): View => {
      const t = late.value;
      return from && t
        ? (to.map((value, i) => value + (((from as View)[i] as number) - value) * t) as unknown as View)
        : to;
    };
    const aim = (): View => {
      const s = held?.s ?? Math.min(Math.max(1, box.w - ROOM * 2) / cut.w, Math.max(1, box.h - ROOM * 2) / cut.h);
      return [
        held?.fx ?? box.w / 2,
        held?.fy ?? box.h / 2,
        cut.w * s,
        cut.h * s,
        s,
        angleOf(cut),
        cut.flip ? -1 : 1,
        cut.x,
        cut.y,
      ];
    };
    const draw = (): void => {
      if (!picture) return;
      const [fx, fy, fw, fh, s, a, m, x, y] = now();
      // The picture is laid out as large as it is seen whole, so the browser keeps no more of it than it needs.
      const base = Math.min(1, Math.max(box.w / picture.w, box.h / picture.h));
      img.style.width = `${(picture.w * base).toFixed(2)}px`;
      img.style.height = `${(picture.h * base).toFixed(2)}px`;
      img.style.transform =
        `translate(${(fx + over[0]).toFixed(2)}px, ${(fy + over[1]).toFixed(2)}px) rotate(${a.toFixed(5)}rad) ` +
        `scale(${((m * s) / base).toFixed(5)}, ${(s / base).toFixed(5)}) ` +
        `translate(${((-picture.w / 2 - x) * base).toFixed(2)}px, ${((-picture.h / 2 - y) * base).toFixed(2)}px)`;
      frame.style.transform = `translate(${(fx - fw / 2).toFixed(2)}px, ${(fy - fh / 2).toFixed(2)}px)`;
      frame.style.width = `${fw.toFixed(2)}px`;
      frame.style.height = `${fh.toFixed(2)}px`;
    };
    const step = (dt: number): boolean => {
      late.step(dt / (motionScale(element) || 1));
      draw();
      return !late.settled;
    };
    /** Takes the screen to where the cut says: on a spring, or at once under a hand. `push` is the speed of the hand. */
    const show = (glide: boolean, push: readonly [number, number] = [0, 0]): void => {
      const seen = now();
      const [ox, oy] = over;
      over = [0, 0];
      to = aim();
      if (glide && motionScale(element) && picture) {
        // The pull past the end becomes a place in the picture, so it glides back with the rest.
        const [dx, dy] = inPicture(ox, oy, cut);
        from = seen.map((value, i) => value - (i === 7 ? dx / seen[4] : i === 8 ? dy / seen[4] : 0)) as unknown as View;
        const [px, py] = inPicture(push[0], push[1], cut);
        const [wx, wy] = [from[7] - to[7], from[8] - to[8]];
        const far = wx * wx + wy * wy;
        late.set(1);
        late.to(0, {
          velocity: far ? clamp(-(px * wx + py * wy) / seen[4] / far, -40, 40) : 0,
          parameters: readSpring(element, "snappy"),
        });
        animate(step);
      } else {
        from = null;
        late.set(0);
      }
      draw();
    };

    // --- What people can do. ---

    const most = (): number => (picture ? largest(cut.w, cut.h, cut, picture) : 1);
    /** The smallest size of the frame, as a share of what it is now. */
    const least = (): number => {
      const floor = min ? Math.max(min[0] / cut.w, min[1] / cut.h) : 0;
      return Math.min(most(), Math.max(floor, most() / MOST_ZOOM));
    };
    const settle = (next: Cut, glide = true, push?: readonly [number, number]): void => {
      if (!picture) return;
      cut = fit(next, picture);
      wanted = cut;
      show(glide, push);
      tools();
    };
    /** Makes the frame `k` times as large in the picture, around a point of the screen. */
    const zoom = (k: number, glide: boolean, at?: readonly [number, number]): void => {
      const size = clamp(k, least(), most());
      const [fx, fy, , , s] = to;
      const [dx, dy] = at ? inPicture((at[0] - fx) / s, (at[1] - fy) / s, cut) : [0, 0];
      settle(
        { ...cut, w: cut.w * size, h: cut.h * size, x: cut.x + dx * (1 - size), y: cut.y + dy * (1 - size) },
        glide,
      );
    };
    const turn = (): void => {
      const free = !ratio();
      const next = { ...cut, turns: cut.turns - 1 };
      settle(free ? { ...next, w: cut.h, h: cut.w } : next);
    };
    const flip = (): void => {
      settle({ ...cut, flip: !cut.flip, tilt: -cut.tilt, turns: -cut.turns });
    };
    const straighten = (degrees: number): void => {
      if (!picture) return;
      cut = fit({ ...wanted, tilt: degrees }, picture);
      wanted = { ...wanted, tilt: degrees };
      show(false);
      tools();
    };
    const shape = (next: string): void => {
      if (!picture) return;
      const r = ratioOf(next);
      cut = { ...cut, shape: next };
      frame.toggleAttribute("data-round", next === "round");
      if (!r) {
        settle(cut);
        return;
      }
      // As much of the picture as before, in the new shape.
      const area = Math.sqrt(cut.w * cut.h);
      settle({ ...cut, w: area * Math.sqrt(r), h: area / Math.sqrt(r) });
    };
    const whole = (shape: string, { w, h }: Picture): Cut => {
      const r = ratioOf(shape) || w / h;
      const wide = Math.min(w, h * r);
      return { x: 0, y: 0, w: wide, h: wide / r, turns: 0, tilt: 0, flip: false, shape };
    };
    const reset = (): void => {
      // Back the short way, not around and around.
      const turns = Math.round(cut.turns / 4) * 4;
      const back = { ...start, shape: cut.shape, turns };
      settle(picture && cut.shape !== start.shape ? { ...whole(cut.shape, picture), turns } : back);
    };
    const same = (): boolean =>
      (["x", "y", "w", "h", "tilt"] as const).every((key) => Math.abs(cut[key] - start[key]) < 0.5) &&
      cut.turns % 4 === 0 &&
      !cut.flip;

    // --- The tools under the picture. ---

    const bar = element.querySelector<HTMLElement>(`:scope > .${prefix}cropper-tools`) ?? make("div", "cropper-tools");
    const mine = !bar.parentElement;
    const names = (element.dataset["cropTools"] ?? "zoom turn").split(/[\s,]+/);
    const slider = (name: "zoom" | "straighten", into: HTMLElement): void => {
      const row = make("label", "cropper-slider", into);
      make("span", "", row).textContent = say(`data-label-${name}`);
      const range = make("input", name === "zoom" ? "range range-sm" : "range range-sm range-center", row);
      range.type = "range";
      [range.min, range.max, range.step] = name === "zoom" ? ["0", "1", "0.005"] : ["-45", "45", "0.5"];
      range.value = "0";
      // Left is left: the picture leans to the side the handle goes, in every language.
      if (name === "straighten") range.dir = "ltr";
      range.dataset["cropDo"] = name;
      make("output", "", row);
    };
    const button = (name: "turn" | "flip" | "reset", into: HTMLElement): void => {
      const made = make("button", `btn btn-soft btn-circle cropper-${name}`, into);
      made.type = "button";
      made.dataset["cropDo"] = name;
      made.setAttribute("aria-label", say(`data-label-${name}`));
    };
    if (mine) {
      if (shapes.length > 1) {
        const set = make("fieldset", "segmented segmented-sm cropper-shapes", bar);
        set.setAttribute("aria-label", say("data-label-shape"));
        const name = `abgin-crop-${Math.random().toString(36).slice(2)}`;
        for (const one of shapes) {
          const item = make("label", "segmented-item", set);
          const radio = make("input", "", item);
          radio.type = "radio";
          radio.name = name;
          radio.value = one;
          radio.checked = one === first;
          radio.dataset["cropDo"] = "shape";
          item.append(one === "free" || one === "round" ? say(`data-label-${one}`) : one.replace("/", ":"));
        }
      }
      const row = make("div", "cropper-row", bar);
      if (names.includes("turn")) button("turn", row);
      const middle = make("div", "cropper-sliders", row);
      for (const name of ["zoom", "straighten"] as const) if (names.includes(name)) slider(name, middle);
      for (const name of ["flip", "reset"] as const) if (names.includes(name)) button(name, row);
      if (row.childElementCount > 1 || middle.childElementCount) stage.after(bar);
      else if (shapes.length > 1) {
        row.remove();
        stage.after(bar);
      }
    }
    const parts = (name: string): HTMLInputElement[] => [
      ...element.querySelectorAll<HTMLInputElement>(`[data-crop-do="${name}"]`),
    ];
    const write = (name: string, value: number, text: string): void => {
      for (const part of parts(name)) {
        if (part.type !== "range") continue;
        part.value = String(value);
        part.setAttribute("aria-valuetext", text);
        const out = part.parentElement?.querySelector("output");
        if (out) out.textContent = text;
      }
    };
    /** The slider's way is even for the eye: half of it is half of the zoom that is left, each time. */
    const reachOf = (): number => Math.log(most() / least()) || 1;
    function tools(): void {
      const zoomed = most();
      write("zoom", clamp(Math.log(zoomed) / reachOf(), 0, 1), `${(Math.round(zoomed * 10) / 10).toString()}×`);
      write("straighten", cut.tilt, `${cut.tilt.toString().replace("-", "−")}°`);
      for (const part of parts("reset")) part.disabled = same();
      for (const part of parts("shape")) if (part.type === "radio") part.checked = part.value === cut.shape;
    }

    // --- Telling about it. ---

    let told = "";
    let speaker: ReturnType<typeof createAnnouncer> | null = null;
    /** At the end of each change, not on the way. */
    const tell = (aloud = false): void => {
      if (!picture) return;
      const detail = cropOf(cut, picture);
      const text = JSON.stringify(detail);
      if (text === told) return;
      const quiet = !told;
      told = text;
      if (field) field.value = text;
      if (quiet) return;
      element.dispatchEvent(new CustomEvent<Crop>(CROP_EVENT, { bubbles: true, composed: true, detail }));
      if (!aloud) return;
      speaker ??= createAnnouncer(scope, element);
      speaker.announce(say("data-label-size", { width: detail.width, height: detail.height }));
    };

    scope.listen(element, "click", (event) => {
      const name = (event.target as Element).closest<HTMLElement>("[data-crop-do]")?.dataset["cropDo"];
      const act = {
        turn,
        flip,
        reset,
        in: () => {
          zoom(1 / 1.4, true);
        },
        out: () => {
          zoom(1.4, true);
        },
      }[name ?? ""];
      if (!act || !picture) return;
      act();
      tell();
    });
    scope.listen(element, "input", (event) => {
      const part = event.target as HTMLInputElement;
      const name = part.dataset["cropDo"];
      if (name === "shape") {
        shape(part.value);
        tell();
      } else if (name === "straighten") {
        mark("turning");
        // Straight is easy to hit again.
        const degrees = Number(part.value);
        straighten(Math.abs(degrees) < 0.75 ? 0 : degrees);
      } else if (name === "zoom") {
        const k = Math.exp(Number(part.value) * reachOf());
        zoom(most() / k, false);
      }
    });
    scope.listen(element, "change", (event) => {
      if (!(event.target as HTMLInputElement).dataset["cropDo"]) return;
      mark("");
      tell();
    });
    const mark = (state: string): void => {
      element.setAttribute(CROPPER_ATTRIBUTE, `${picture ? "ready" : ""} ${state}`.trim());
    };

    // --- Hands. ---

    const place = (event: MouseEvent): [number, number] => {
      const at = stage.getBoundingClientRect();
      // A style may zoom the page.
      const k = at.width / (stage.offsetWidth || 1) || 1;
      return [(event.clientX - at.left) / k - stage.clientLeft, (event.clientY - at.top) / k - stage.clientTop];
    };
    /** The sides of the frame under a point: -1 is left or top, 1 right or bottom, 0 none. */
    const sidesAt = ([x, y]: readonly [number, number], reach: number): [number, number] => {
      if (cut.shape === "round") return [0, 0];
      const [fx, fy, fw, fh] = to;
      // A small frame keeps a middle to move the picture by.
      const near = (from: number, size: number): number => {
        const inside = Math.min(reach, size / 4);
        const d = Math.abs(from) - size / 2;
        return d > -inside && d < reach ? Math.sign(from) || 1 : 0;
      };
      if (Math.abs(x - fx) > fw / 2 + reach || Math.abs(y - fy) > fh / 2 + reach) return [0, 0];
      return [near(x - fx, fw), near(y - fy, fh)];
    };
    interface Hand {
      x: number;
      y: number;
    }
    const hands = new Map<number, Hand>();
    let samples: PointerSample[] = [];
    /** The sides that are pulled, and what there was when it began. */
    let pull: { sx: number; sy: number; cut: Cut; fx: number; fy: number; s: number; x: number; y: number } | null =
      null;
    let pan: { cut: Cut; x: number; y: number; far: number } | null = null;

    /** The frame between where it is fixed and where the hand is, as far as the picture and the room go. */
    const pullTo = (px: number, py: number): void => {
      if (!pull || !picture) return;
      const { sx, sy, cut: old, fx, fy, s } = pull;
      const r = ratioOf(old.shape);
      const [w0, h0] = [old.w * s, old.h * s];
      const small = Math.max(32, (min?.[0] ?? 0) * s);
      const low = Math.max(32, (min?.[1] ?? 0) * s);
      const edge = 4;
      // How far each side may go in the room.
      const roomX = sx ? (sx > 0 ? box.w - edge - (fx - w0 / 2) : fx + w0 / 2 - edge) : Infinity;
      const roomY = sy ? (sy > 0 ? box.h - edge - (fy - h0 / 2) : fy + h0 / 2 - edge) : Infinity;
      let w = sx ? clamp(w0 + (px - pull.x) * sx, Math.min(small, w0), roomX) : w0;
      let h = sy ? clamp(h0 + (py - pull.y) * sy, Math.min(low, h0), roomY) : h0;
      if (r) {
        // The side that the hand moved more leads, and the other follows.
        const k = clamp(
          sx && sy ? Math.max(w / w0, h / h0) : sx ? w / w0 : h / h0,
          Math.max(Math.min(small, w0) / w0, Math.min(low, h0) / h0),
          Math.min(
            sx ? roomX / w0 : (Math.min(fx, box.w - fx) * 2 - edge * 2) / w0,
            sy ? roomY / h0 : (Math.min(fy, box.h - fy) * 2 - edge * 2) / h0,
          ),
        );
        [w, h] = [w0 * k, h0 * k];
      }
      const at = (w: number, h: number): Cut => {
        const [dx, dy] = inPicture((sx * (w - w0)) / 2 / s, (sy * (h - h0)) / 2 / s, old);
        return { ...old, w: w / s, h: h / s, x: old.x + dx, y: old.y + dy };
      };
      // As far as the picture goes: the picture has no dents, so halving finds its edge.
      const p = picture;
      const until = (w0: number, h0: number, w1: number, h1: number): [number, number] => {
        if (fills(at(w1, h1), p)) return [w1, h1];
        let [low, high] = [0, 1];
        for (let i = 0; i < 14; i++) {
          const t = (low + high) / 2;
          if (fills(at(w0 + (w1 - w0) * t, h0 + (h1 - h0) * t), p)) low = t;
          else high = t;
        }
        return [w0 + (w1 - w0) * low, h0 + (h1 - h0) * low];
      };
      let size = until(w0, h0, w, h);
      // Free, it slides along the edge it met.
      if (!r) {
        size = until(size[0], size[1], w, size[1]);
        size = until(size[0], size[1], size[0], h);
      }
      cut = wanted = at(...size);
      held = { fx: fx + (sx * (size[0] - w0)) / 2, fy: fy + (sy * (size[1] - h0)) / 2, s };
      show(false);
      tools();
    };

    const cursor = ([sx, sy]: readonly [number, number]): void => {
      stage.style.cursor =
        sx && sy ? (sx === sy ? "nwse-resize" : "nesw-resize") : sx ? "ew-resize" : sy ? "ns-resize" : "";
    };
    /** The middle of the hands, and how far they are from each other. */
    const both = (): { x: number; y: number; far: number } => {
      const all = [...hands.values()];
      const [a = { x: 0, y: 0 }, b = a] = all;
      return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, far: Math.hypot(a.x - b.x, a.y - b.y) };
    };
    const grab = (): void => {
      const { x, y, far } = both();
      pan = { cut, x, y, far };
      samples = [];
    };
    scope.listen(stage, "pointerdown", (event) => {
      const e = event as PointerEvent;
      if (!picture || e.button !== 0 || hands.size > 1) return;
      const [x, y] = place(e);
      late.finish();
      draw();
      hands.set(e.pointerId, { x, y });
      try {
        stage.setPointerCapture(e.pointerId);
      } catch {
        // The pointer is gone already; its pointerup or pointercancel ends it.
      }
      const sides =
        hands.size > 1 ? ([0, 0] as const) : sidesAt([x, y], REACH[e.pointerType === "mouse" ? "mouse" : "finger"]);
      if (sides[0] || sides[1]) {
        const [fx, fy, , , s] = to;
        pull = { sx: sides[0], sy: sides[1], cut, fx, fy, s, x, y };
      } else {
        // A second finger makes a pull a pinch.
        pull = null;
        held = null;
        to = aim();
        grab();
      }
      mark("held");
    });
    // The page keeps its selection; the stage still takes the focus, for the keys.
    scope.listen(stage, "pointermove", (event) => {
      const e = event as PointerEvent;
      const [x, y] = place(e);
      const hand = hands.get(e.pointerId);
      if (!hand) {
        if (e.pointerType === "mouse" && !hands.size) cursor(sidesAt([x, y], REACH.mouse));
        return;
      }
      hand.x = x;
      hand.y = y;
      if (pull) {
        pullTo(x, y);
        return;
      }
      if (!pan || !picture) return;
      const mid = both();
      samples.push({ t: e.timeStamp, x: mid.x, y: mid.y });
      if (samples.length > 12) samples.shift();
      const old = pan.cut;
      let next = old;
      const s0 = Math.min((box.w - ROOM * 2) / old.w, (box.h - ROOM * 2) / old.h);
      if (pan.far && mid.far) {
        cut = old;
        const k = clamp(pan.far / mid.far, least(), most());
        const [dx, dy] = inPicture((pan.x - box.w / 2) / s0, (pan.y - box.h / 2) / s0, old);
        next = { ...old, w: old.w * k, h: old.h * k, x: old.x + dx * (1 - k), y: old.y + dy * (1 - k) };
      }
      const s = s0 * (old.w / next.w);
      const [dx, dy] = inPicture((mid.x - pan.x) / s, (mid.y - pan.y) / s, old);
      const free = { ...next, x: next.x - dx, y: next.y - dy };
      cut = wanted = fit(free, picture);
      // Past its end it follows a little, and comes back.
      const a = angleOf(cut);
      const [ex, ey] = [(cut.x - free.x) * (cut.flip ? -1 : 1) * s, (cut.y - free.y) * s];
      const pulled = [Math.cos(a) * ex - Math.sin(a) * ey, Math.sin(a) * ex + Math.cos(a) * ey] as const;
      show(false);
      over = [rubberBand(pulled[0], box.w * 0.25, 0.45), rubberBand(pulled[1], box.h * 0.25, 0.45)];
      draw();
      tools();
    });
    const release = (event: Event): void => {
      const e = event as PointerEvent;
      if (!hands.delete(e.pointerId) || !picture) return;
      if (hands.size) {
        // One finger of two went: the other goes on from here.
        const pulled = over;
        grab();
        over = pulled;
        return;
      }
      mark("");
      if (pull) {
        pull = null;
        held = null;
        show(true);
      } else if (pan) {
        pan = null;
        const [vx, vy] = e.type === "pointerup" ? velocityOf(samples, e.timeStamp) : [0, 0];
        const s = to[4];
        const pulled = over;
        // It rolls on a little, as far as the picture goes.
        const [dx, dy] = inPicture((vx * 0.12) / s, (vy * 0.12) / s, cut);
        const next = pulled[0] || pulled[1] ? cut : { ...cut, x: cut.x - dx, y: cut.y - dy };
        settle(next, true, [vx, vy]);
      }
      tell();
    };
    for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) scope.listen(stage, type, release);

    scope.listen(stage, "dblclick", (event) => {
      const at = place(event as MouseEvent);
      if (!picture || sidesAt(at, REACH.mouse).some(Boolean)) return;
      zoom(most() > 1.05 ? most() : 1 / 2, true, at);
      tell();
    });
    let rest: ReturnType<typeof setTimeout> | undefined;
    const soon = (aloud = false): void => {
      clearTimeout(rest);
      rest = setTimeout(() => {
        tell(aloud);
      }, 250);
    };
    scope.listen(
      stage,
      "wheel",
      (event) => {
        const e = event as WheelEvent;
        // On a page the wheel scrolls until people work with the picture; two fingers on a trackpad always zoom.
        if (!picture || !(e.ctrlKey || element.closest("dialog") || stage.contains(doc.activeElement))) return;
        e.preventDefault();
        const lines = e.deltaMode === 1 ? 16 : 1;
        zoom(Math.exp(clamp(e.deltaY * lines, -80, 80) * (e.ctrlKey ? 0.01 : 0.003)), false, place(e));
        soon();
      },
      { passive: false },
    );

    // --- Keys. ---

    scope.listen(stage, "keydown", (event) => {
      const e = event as KeyboardEvent;
      if (!picture || e.ctrlKey || e.metaKey || e.altKey) return;
      const [dx, dy] =
        { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key] ?? ([0, 0] as const);
      if (dx || dy) {
        const by = Math.max(cut.w, cut.h) / 40;
        if (e.shiftKey && cut.shape !== "round") {
          const r = ratio();
          const grow = (dx as number) - (dy as number);
          const w = Math.max(min?.[0] ?? 16, cut.w + (r || dx ? by * grow : 0));
          const h = r ? w / r : Math.max(min?.[1] ?? 16, cut.h - by * (dy as number));
          // As wide as the picture is there; the other side stays.
          const k = largest(w, h, cut, picture);
          settle(k < 1 && !r ? { ...cut, w: dx ? w * k : w, h: dx ? h : h * k } : { ...cut, w, h });
        } else {
          const [x, y] = inPicture((dx as number) * by, (dy as number) * by, cut);
          settle({ ...cut, x: cut.x - x, y: cut.y - y });
        }
      } else if (e.key === "+" || e.key === "=") zoom(1 / 1.15, true);
      else if (e.key === "-" || e.key === "_") zoom(1.15, true);
      else if (e.key === "0") reset();
      else return;
      e.preventDefault();
      soon(true);
    });

    // --- The picture. ---

    const measure = (): void => {
      box = { w: stage.clientWidth, h: stage.clientHeight };
      if (!picture || !box.w || !box.h) return;
      show(false);
    };
    const load = (): void => {
      const [w, h] = [source.naturalWidth, source.naturalHeight];
      if (!source.complete || !w || !h) return;
      const src = source.currentSrc || source.src;
      if (picture && img.src === src) return;
      if (source.crossOrigin !== null) img.crossOrigin = source.crossOrigin;
      img.src = src;
      picture = { img: source, w, h };
      // Five dots by four, so the browser's own smoothing makes one soft light of them.
      [glow.width, glow.height] = [5, 4];
      glow.getContext("2d")?.drawImage(source, 0, 0, 5, 4);
      cut = start = wanted = whole(first, picture);
      const kept = before.get(element);
      // What people did before, or the crop that the page brings along when it opens.
      const was = kept?.src === src ? kept.cut : told ? null : cutOf(field?.value, shapes, picture);
      if (was) cut = wanted = fit(was, picture);
      frame.toggleAttribute("data-round", cut.shape === "round");
      told = "";
      mark("");
      measure();
      tools();
      tell();
    };
    scope.listen(source, "load", load);
    const watch = scope.track(new ResizeObserver(measure));
    watch.observe(stage);
    mark("");
    live.set(element, { picture: () => picture, cut: () => cut, changed: () => !same() });
    load();

    scope.onDispose(() => {
      clearTimeout(rest);
      late.finish();
      if (picture) before.set(element, { src: img.src, cut });
      live.delete(element);
      stage.remove();
      if (mine) bar.remove();
      holder.hidden = false;
      element.removeAttribute(CROPPER_ATTRIBUTE);
    });
  },
});

const ENDINGS: Readonly<Record<string, string>> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

/** The picture of a file, or null when this browser can't read it. */
async function pictureOf(file: File, doc: Document): Promise<HTMLImageElement | null> {
  const img = doc.createElement("img");
  img.src = URL.createObjectURL(file);
  try {
    await img.decode();
    if (img.naturalWidth) return img;
  } catch {
    // Not a picture, or one this browser doesn't know, such as HEIC in Chrome.
  }
  URL.revokeObjectURL(img.src);
  return null;
}

/**
 * Opens the picture of a file in a dialog to crop it. Gives back the new file with the same name, the same file when it
 * needs no change or the browser can't read it, and null when people cancel.
 */
export async function cropFile(file: File, options: CropFileOptions = {}): Promise<File | null> {
  const from = options.from ?? (document.activeElement as HTMLElement | null) ?? undefined;
  const doc = from?.ownerDocument ?? document;
  const prefix = readPrefix(doc.documentElement);
  const img = await pictureOf(file, doc);
  if (!img) return file;
  const scope = createScope();
  const make = <K extends keyof HTMLElementTagNameMap>(
    tag: K,
    names: string,
    into?: Node,
  ): HTMLElementTagNameMap[K] => {
    const part = doc.createElement(tag);
    part.className = names.replace(/\S+/g, (name) => prefix + name);
    into?.appendChild(part);
    return part;
  };
  const say = (name: Word, values: Record<string, number> = {}): string =>
    (options.words?.(name) ?? WORDS[name]).replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? ""));

  const dialog = make("dialog", "modal modal-full-phone cropper-dialog");
  const form = make("form", "modal-box", dialog);
  form.method = "dialog";
  const title = make("h2", "modal-title", form);
  title.textContent = say("data-label-title");
  dialog.setAttribute("aria-label", title.textContent);
  const { count } = options;
  if (count && count[1] > 1) {
    const small = make("small", "", title);
    small.textContent = say("data-label-count", { index: count[0], count: count[1] });
  }
  const element = make("div", "cropper", form);
  for (const name of Object.keys(WORDS)) {
    const word = options.words?.(name);
    if (word) element.setAttribute(name, word);
  }
  const keep = (name: string, value: string | undefined): void => {
    if (value !== undefined) element.dataset[name] = value;
  };
  keep("crop", options.crop);
  keep("cropTools", options.tools);
  keep("cropMin", options.min);
  element.append(img);
  const actions = make("div", "modal-actions", form);
  const cancel = make("button", "btn btn-ghost", actions);
  cancel.type = "button";
  cancel.textContent = say("data-label-cancel");
  const done = make("button", "btn btn-primary", actions);
  done.textContent = say("data-label-done");

  regionOf(from, doc).append(dialog);
  cropper.mount(element);
  scope.listen(cancel, "click", () => {
    dialog.close();
  });
  try {
    return await new Promise<File | null>((resolve, reject) => {
      let result: File | null = null;
      scope.listen(dialog, "close", () => {
        resolve(result);
      });
      scope.listen(form, "submit", (event) => {
        event.preventDefault();
        if (done.getAttribute("aria-busy") === "true") return;
        done.setAttribute("aria-busy", "true");
        void written(element, file, options).then(
          (made) => {
            result = made;
            dialog.close();
          },
          (error: unknown) => {
            dialog.close();
            reject(error instanceof Error ? error : new Error(String(error)));
          },
        );
      });
      dialog.showModal();
    });
  } finally {
    scope.dispose();
    // It fades out first.
    await Promise.allSettled(dialog.getAnimations({ subtree: true }).map(({ finished }) => finished));
    cropper.unmount(element);
    dialog.remove();
    URL.revokeObjectURL(img.src);
  }
}

async function written(element: HTMLElement, file: File, options: CropFileOptions): Promise<File> {
  const one = live.get(element);
  const picture = one?.picture();
  const size = pair(options.size);
  const type = options.type ?? (file.type in ENDINGS ? file.type : "image/png");
  // Nothing to do: the file stays as it is, to the last bit.
  if (
    one &&
    picture &&
    !one.changed() &&
    type === file.type &&
    one.cut().w === picture.w &&
    one.cut().h === picture.h &&
    (!size || (picture.w <= size[0] && picture.h <= size[1]))
  )
    return file;
  const blob = await cropPicture(element, { ...options, type });
  // Safari writes PNG when it can't write WebP, so the name follows what came out.
  const name = file.name.replace(/\.[^.]*$/, "") + "." + (ENDINGS[blob.type] ?? "png");
  return new File([blob], blob.type === file.type ? file.name : name, {
    type: blob.type,
    lastModified: file.lastModified,
  });
}
