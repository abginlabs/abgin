// Motion configuration (D-79): CSS tokens on each surface, like every other glass parameter (D-56), so defaults, presets
// (`data-glass-motion`), subtrees, and single components are configured the same way and without JavaScript. Values are
// parsed strictly, clamped, and replaced by their default when invalid. Nothing runs at import time.

import type { DragAxis } from "./gestures.ts";
import { parseToken } from "./optics.ts";
import { clampSpring, DEFAULT_SPRING, type SpringParameters } from "@abgin/core/motion";

export interface MotionConfig {
  /** `--ab-motion-enabled` (`data-glass-motion="none"` sets 0). */
  readonly enabled: boolean;
  /** Reduced motion applies (preference or `data-motion="reduced"`): no springs, no movement, no deformation. */
  readonly reduced: boolean;
  /** With reduced motion, keep the light response to hover, press, and focus (without animation). */
  readonly reducedLight: boolean;
  readonly spring: SpringParameters;
  /** Compression of a pressed control, as a fraction of its size. */
  readonly press: number;
  /** Strength of the light response to hover, press, and focus. */
  readonly glow: number;
  /** How closely a dragged surface follows the pointer, 0 (not at all) to 1. */
  readonly dragElasticity: number;
  /** Largest displacement of a dragged surface, in CSS px. */
  readonly dragLimit: number;
  /** Largest stretch of a dragged surface along its movement, as a fraction of its size. */
  readonly stretch: number;
  /** Changes of the morph progress token and of merge distance tokens are animated. */
  readonly morph: boolean;
  readonly merge: boolean;
  readonly drag: DragAxis | null;
}

export interface MotionTokenSpec {
  readonly token: string;
  readonly default: number;
  readonly min: number;
  readonly max: number;
  readonly unit: "px" | "";
}

export type MotionParameter =
  | "enabled"
  | "stiffness"
  | "damping"
  | "mass"
  | "press"
  | "glow"
  | "dragElasticity"
  | "dragLimit"
  | "stretch"
  | "morph"
  | "merge"
  | "reducedLight";

/** Token, default, range, and unit of every parameter; the defaults equal the CSS token initial values. */
export const MOTION_TOKENS: Readonly<Record<MotionParameter, MotionTokenSpec>> = {
  enabled: { token: "--ab-motion-enabled", default: 1, min: 0, max: 1, unit: "" },
  stiffness: {
    token: "--ab-motion-stiffness",
    default: DEFAULT_SPRING.stiffness,
    min: 20,
    max: 10000,
    unit: "",
  },
  damping: { token: "--ab-motion-damping", default: DEFAULT_SPRING.damping, min: 0, max: 1000, unit: "" },
  mass: { token: "--ab-motion-mass", default: 1, min: 0.05, max: 5, unit: "" },
  press: { token: "--ab-motion-press", default: 0.04, min: 0, max: 0.2, unit: "" },
  glow: { token: "--ab-motion-glow", default: 0.6, min: 0, max: 1, unit: "" },
  dragElasticity: { token: "--ab-motion-drag-elasticity", default: 0.6, min: 0, max: 1, unit: "" },
  dragLimit: { token: "--ab-motion-drag-limit", default: 64, min: 0, max: 400, unit: "px" },
  stretch: { token: "--ab-motion-stretch", default: 0.12, min: 0, max: 0.4, unit: "" },
  morph: { token: "--ab-motion-morph", default: 1, min: 0, max: 1, unit: "" },
  merge: { token: "--ab-motion-merge", default: 1, min: 0, max: 1, unit: "" },
  reducedLight: { token: "--ab-motion-reduced-light", default: 1, min: 0, max: 1, unit: "" },
};

/** Motion switched off: what surfaces use before they are measured. */
export const MOTION_OFF: MotionConfig = Object.freeze({
  enabled: false,
  reduced: false,
  reducedLight: false,
  spring: DEFAULT_SPRING,
  press: 0,
  glow: 0,
  dragElasticity: 0,
  dragLimit: 0,
  stretch: 0,
  morph: false,
  merge: false,
  drag: null,
});

/** `data-glass-drag`: `x`, `y`, or `both` (also the empty value); anything else allows no drag. */
export function parseDrag(value: string | null): DragAxis | null {
  const v = value?.trim().toLowerCase();
  if (v === "" || v === "both") return "both";
  return v === "x" || v === "y" ? v : null;
}

/** Reads the motion tokens of a computed style. */
export function readMotion(
  style: { getPropertyValue(name: string): string },
  options: { reduced: boolean; drag: string | null },
): MotionConfig {
  const read = (spec: MotionTokenSpec): number => {
    const n = parseToken(style.getPropertyValue(spec.token), spec.unit);
    return Math.min(spec.max, Math.max(spec.min, n ?? spec.default));
  };
  const T = MOTION_TOKENS;
  return {
    enabled: read(T.enabled) >= 0.5,
    reduced: options.reduced,
    reducedLight: read(T.reducedLight) >= 0.5,
    spring: clampSpring({ stiffness: read(T.stiffness), damping: read(T.damping), mass: read(T.mass) }),
    press: read(T.press),
    glow: read(T.glow),
    dragElasticity: read(T.dragElasticity),
    dragLimit: read(T.dragLimit),
    stretch: read(T.stretch),
    morph: read(T.morph) >= 0.5,
    merge: read(T.merge) >= 0.5,
    drag: parseDrag(options.drag),
  };
}
