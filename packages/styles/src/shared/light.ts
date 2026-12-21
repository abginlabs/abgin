// One light for the page (D-113). The page has one light direction, `--ab-light-angle` (toward the light, clockwise from
// the top: -45deg is the top left), which the Glass optics read and the design languages draw their shadows from. This
// makes it move, when a page asks for it: toward the mouse, or with the tilt of a phone. It is still otherwise, and
// listens to nothing.
//
// Moving it has a price: every element inherits the angle, so each new angle makes the browser work out the style of the
// whole page again, some milliseconds on a small page and hundreds on a big one. So it writes one property, once a frame
// at most, and only when the angle changed enough to see. The light glides on a soft spring, on the one frame loop of
// @abgin/core, which stops when the light comes to rest. Where a new angle costs more than a frame can spare, the light
// doesn't glide: it takes one step, when the mouse has come to rest. With reduced motion the light stays where it is.
// Public as `@abgin/styles/light`.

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
}

/** The light at rest: the top left, the light every language is drawn with. */
export const DEFAULT_LIGHT: LightState = Object.freeze({ angle: -45 });

/** Soft: a slow glide with no overshoot, so the shadows don't swing. */
const SOFT = springFromResponse(0.6, 1);
/** Closer to the middle than this, the direction is unclear: the light keeps the one it had. */
const DEAD_ZONE = 0.08;
/** A change of the angle smaller than this, in degrees, can't be seen: it isn't written. */
const STEP = 1;
/** What a new angle may cost, in milliseconds, for the light to glide: about half a frame. */
const AFFORDABLE = 8;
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

/** A light that follows something, and can be told to follow something else, or nothing, at any time. */
export interface Light {
  /** What the light follows now. */
  readonly following: LightFollow;
  /**
   * Follow the mouse, the tilt, or nothing. `none` lets the light glide back to the top left and stay there: the switch
   * a page can offer to people who would rather the light kept still. Reduced motion keeps it `none`.
   */
  follow(mode: LightFollow): void;
  /** Stops it for good and puts the light back at rest at once. */
  stop(): void;
}

/**
 * The light of `root`. It is still until it is told what to follow, by `options.follow` or `follow()`. With reduced
 * motion it follows nothing, whatever it is told.
 */
export function createLight(root: HTMLElement = document.documentElement, options: LightOptions = {}): Light {
  const still = motionScale(root) === 0 || reducedMotion();
  // The spring is the angle's, so the light turns around the page the short way.
  const turn = createSpring({ value: DEFAULT_LIGHT.angle, parameters: SOFT });
  let following: LightFollow = "none";
  // One controller for the whole light, and one for what it follows now.
  const life = new AbortController();
  let mode = new AbortController();

  /** The angle on the page, and what it cost to put it there: the time until the frame it was written in was drawn. */
  let written: number = DEFAULT_LIGHT.angle;
  let cost = 0;

  const write = (): void => {
    written = turn.value;
    const angle = ((((written + 180) % 360) + 360) % 360) - 180;
    root.style.setProperty("--ab-light-angle", `${angle.toFixed(1)}deg`);
    options.onChange?.({ angle });
    const from = performance.now();
    setTimeout(() => {
      cost = performance.now() - from;
    });
  };
  const step = (dt: number): boolean => {
    turn.step(dt);
    const change = Math.abs(turn.value - written);
    if (turn.settled ? change > 0 : change >= STEP && cost <= AFFORDABLE) write();
    return !turn.settled;
  };
  let stopFrames = (): void => {};
  const aim = (nx: number, ny: number): void => {
    if (life.signal.aborted) return;
    // Close to the middle the direction is unclear: the light keeps the one it had.
    if (Math.hypot(nx, ny) > DEAD_ZONE) {
      const target = (Math.atan2(nx, -ny) * 180) / Math.PI;
      turn.to(target + 360 * Math.round((turn.value - target) / 360));
    }
    if (!turn.settled) stopFrames = animate(step);
  };
  const rest = (): void => {
    aim(-1, -1);
  };

  const follow = (next: LightFollow): void => {
    if (life.signal.aborted) return;
    const wanted = still ? "none" : next;
    if (wanted === following) return;
    mode.abort();
    mode = new AbortController();
    following = wanted;
    const passive = { passive: true, signal: mode.signal } as const;
    if (wanted === "none") {
      rest();
    } else if (wanted === "pointer") {
      // The size of the viewport, read on resize only, so a move reads no layout.
      let width = innerWidth;
      let height = innerHeight;
      addEventListener(
        "resize",
        () => {
          width = innerWidth;
          height = innerHeight;
        },
        passive,
      );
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
      const signal = mode.signal;
      const listen = (): void => {
        if (signal.aborted) return;
        addEventListener(
          "deviceorientation",
          (event) => {
            if (event.beta === null || event.gamma === null) return;
            // Tipping the phone moves the light the other way across the screen, as a lamp overhead would.
            aim(clamp(-1 - event.gamma / TILT_RANGE), clamp(-1 - (event.beta - TILT_REST) / TILT_RANGE));
          },
          passive,
        );
      };
      if (tiltAllowed) listen();
      else waiting.add(listen);
      signal.addEventListener("abort", () => waiting.delete(listen));
    }
  };

  follow(options.follow ?? "none");

  return {
    get following() {
      return following;
    },
    follow,
    stop() {
      if (life.signal.aborted) return;
      mode.abort();
      life.abort();
      stopFrames();
      following = "none";
      root.style.removeProperty("--ab-light-angle");
      options.onChange?.(DEFAULT_LIGHT);
    },
  };
}

/**
 * Makes the light of `root` follow the mouse (`pointer`, the default) or the tilt of the phone. Returns a function that stops it and puts the
 * light back at rest. Does nothing with reduced motion, or when `follow` is `none`.
 */
export function startLight(root: HTMLElement = document.documentElement, options: LightOptions = {}): () => void {
  const light = createLight(root, { ...options, follow: options.follow ?? "pointer" });
  return () => {
    light.stop();
  };
}
