// One light for the page (D-113). The page has one light direction, `--ab-light-angle` (toward the light, clockwise from
// the top: -45deg is the top left), which the Glass optics read and the design languages draw their shadows from. This
// makes it move: toward the mouse, or with the tilt of a phone. It writes three tokens on the root: the angle, and where
// the light is as two numbers from -1 to 1 (`--ab-light-x`, `--ab-light-y`), for a pack that wants a highlight to
// follow it. The light glides there on a soft spring, on the one frame loop of @abgin/core, which stops when the light
// comes to rest. With reduced motion the light stays where it is. Development only, until a pack ships it.

import { animate, createSpring, motionScale, springFromResponse } from "@abgin/core/motion";

export type LightFollow = "pointer" | "tilt" | "none";

export interface LightOptions {
  /** What the light follows. `tilt` needs `enableTilt()` from a tap on iPhone and iPad. */
  readonly follow?: LightFollow;
  /** Called with each new position of the light, so a page can hand it on (to its frames, say). */
  readonly onChange?: (light: LightState) => void;
}

export interface LightState {
  /** Toward the light, clockwise from the top, in degrees. */
  readonly angle: number;
  /** Where the light is, from -1 (left, top) to 1 (right, bottom). */
  readonly x: number;
  readonly y: number;
}

/** The light at rest: the top left, the light every language is drawn with. */
export const DEFAULT_LIGHT: LightState = Object.freeze({ angle: -45, x: -1, y: -1 });

/** Soft: a slow glide with no overshoot, so the shadows don't swing. */
const SOFT = springFromResponse(0.6, 1);
/** Closer to the middle than this, the direction is unclear: the light keeps the one it had. */
const DEAD_ZONE = 0.08;
/** Degrees of tilt that move the light from the middle to an edge. */
const TILT_RANGE = 35;
/** How a phone is usually held: tipped toward the face. */
const TILT_REST = 45;

const clamp = (v: number): number => Math.min(1, Math.max(-1, v));
const reducedMotion = (): boolean => matchMedia("(prefers-reduced-motion: reduce)").matches;

type PermissionRequest = () => Promise<PermissionState | "granted" | "denied">;
const permissionRequest = (): PermissionRequest | undefined => {
  if (typeof DeviceOrientationEvent === "undefined") return undefined;
  const request = (DeviceOrientationEvent as unknown as { requestPermission?: PermissionRequest }).requestPermission;
  return typeof request === "function" ? request.bind(DeviceOrientationEvent) : undefined;
};

// Lights waiting for permission to read the tilt; iPhone and iPad ask for it, from a tap.
let tiltAllowed = permissionRequest() === undefined;
const waiting = new Set<() => void>();

/**
 * Lets the lights that follow the tilt read it. Call it from a tap: iPhone and iPad ask for permission, and only then.
 * Elsewhere the tilt needs no permission and this only starts the lights listening. Resolves to whether it may.
 */
export async function enableTilt(): Promise<boolean> {
  const request = permissionRequest();
  if (request) {
    try {
      if ((await request()) !== "granted") return false;
    } catch {
      return false;
    }
  }
  tiltAllowed = true;
  for (const start of [...waiting]) start();
  waiting.clear();
  return true;
}

/**
 * Makes the light of `root` follow the mouse or the tilt of the phone. Returns a function that stops it and puts the
 * light back at rest. Does nothing with reduced motion, or when `follow` is `none`.
 */
export function startLight(root: HTMLElement = document.documentElement, options: LightOptions = {}): () => void {
  const follow = options.follow ?? "pointer";
  if (follow === "none" || motionScale(root) === 0 || reducedMotion()) return () => {};

  const x = createSpring({ value: DEFAULT_LIGHT.x, parameters: SOFT });
  const y = createSpring({ value: DEFAULT_LIGHT.y, parameters: SOFT });
  let angle = DEFAULT_LIGHT.angle;
  // The size of the viewport, read on resize only, so a move reads no layout.
  let width = innerWidth;
  let height = innerHeight;
  const controller = new AbortController();
  const passive = { passive: true, signal: controller.signal } as const;

  const write = (): void => {
    if (Math.hypot(x.value, y.value) > DEAD_ZONE) angle = (Math.atan2(x.value, -y.value) * 180) / Math.PI;
    root.style.setProperty("--ab-light-angle", `${angle.toFixed(2)}deg`);
    root.style.setProperty("--ab-light-x", x.value.toFixed(3));
    root.style.setProperty("--ab-light-y", y.value.toFixed(3));
    options.onChange?.({ angle, x: x.value, y: y.value });
  };
  const step = (dt: number): boolean => {
    x.step(dt);
    y.step(dt);
    write();
    return !(x.settled && y.settled);
  };
  let stopFrames = (): void => {};
  const aim = (nx: number, ny: number): void => {
    x.to(clamp(nx));
    y.to(clamp(ny));
    stopFrames = animate(step);
  };
  const rest = (): void => {
    aim(DEFAULT_LIGHT.x, DEFAULT_LIGHT.y);
  };

  addEventListener(
    "resize",
    () => {
      width = innerWidth;
      height = innerHeight;
    },
    passive,
  );

  if (follow === "pointer") {
    addEventListener(
      "pointermove",
      (event) => {
        aim((event.clientX - width / 2) / (width / 2), (event.clientY - height / 2) / (height / 2));
      },
      passive,
    );
    // When the mouse leaves the window, the light goes back to where it rests.
    document.documentElement.addEventListener("pointerleave", rest, passive);
    addEventListener("blur", rest, passive);
  } else {
    const listen = (): void => {
      if (controller.signal.aborted) return;
      addEventListener(
        "deviceorientation",
        (event) => {
          if (event.beta === null || event.gamma === null) return;
          // Tipping the phone moves the light the other way across the screen, as a lamp overhead would.
          aim(DEFAULT_LIGHT.x - event.gamma / TILT_RANGE, DEFAULT_LIGHT.y - (event.beta - TILT_REST) / TILT_RANGE);
        },
        passive,
      );
    };
    if (tiltAllowed) listen();
    else waiting.add(listen);
    controller.signal.addEventListener("abort", () => waiting.delete(listen));
  }

  return () => {
    controller.abort();
    stopFrames();
    root.style.removeProperty("--ab-light-angle");
    root.style.removeProperty("--ab-light-x");
    root.style.removeProperty("--ab-light-y");
    options.onChange?.(DEFAULT_LIGHT);
  };
}
