// The Look Contract (docs/LOOK_CONTRACT.md) in one place for the tests: the slots a style may fill in for a control, the
// numbers a component gives a style to read, and the slots that carry a style's motion.

/** The control slots: a style fills them in on the control role, and the button reads them. Unset, each is Standard. */
export const CONTROL_SLOTS: ReadonlySet<string> = new Set(
  [
    "case",
    "depth",
    "edge-outline",
    "face",
    "face-color",
    "face-neutral",
    "face-outline",
    "face-soft",
    "fill",
    "fill-color",
    "fill-neutral",
    "fill-on",
    "fill-outline",
    "fill-soft",
    "flat-on-depth",
    "flat-on-fill",
    "flat-on-ink",
    "flat-on-mix",
    "glow-color",
    "glow-neutral",
    "ink",
    "ink-color",
    "ink-neutral",
    "ink-on",
    "ink-shadow",
    "ink-shadow-color",
    "ink-shadow-flat",
    "ink-shadow-neutral",
    "ink-shadow-off",
    "ink-shadow-warning",
    "ink-soft",
    "lift",
    "lift-hover",
    "lift-off",
    "lift-on",
    "lift-outline",
    "lift-press",
    "motion",
    "motion-press",
    "neutral-vivid",
    "on-mix",
    "on-ring",
    "paint",
    "press",
    "press-origin",
    "radius",
    "shift",
    "text-scale",
    "tracking",
    "weight",
    "wrap",
  ].map((slot) => `--ab-control-${slot}`),
);

/** The container slots: a style fills them in on the container role, and the card reads them. Unset, each is
    Standard. */
export const CONTAINER_SLOTS: ReadonlySet<string> = new Set(
  [
    "depth-outline",
    "depth-soft",
    "edge-color",
    "edge-outline",
    "face",
    "face-outline",
    "face-soft",
    "fill-color",
    "fill-outline",
    "fill-soft",
    "glow-color",
    "media-depth",
    "media-radius",
    "ring-outline",
  ].map((slot) => `--ab-container-${slot}`),
);

/** The numbers and colors a component gives a style to read. Registered without inheritance, so what sits inside a part
    (a badge, a bead) never reads its part's. */
export const PART_TOKENS: readonly string[] = [
  "--ab-lift",
  "--ab-part-fill",
  "--ab-part-fill-off",
  "--ab-part-color",
  "--ab-part-text",
  "--ab-part-vivid",
  "--ab-part-on",
  "--ab-part-off",
  "--ab-part-shading",
];

/** The slots that hold a whole transition. A component falls back to Standard's, so a style's value is checked where the
    style gives it. */
export const MOTION_SLOTS: readonly string[] = ["--ab-control-motion", "--ab-control-motion-press"];

/** The slots of a chosen item (`item` role), the same for an item in a bar, and the line under the current one in a bar. */
const CHOSEN = ["fill", "face", "depth", "ink", "ink-shadow"];
export const ITEM_SLOTS: ReadonlySet<string> = new Set([
  ...CHOSEN.map((slot) => `--ab-item-chosen-${slot}`),
  ...CHOSEN.map((slot) => `--ab-bar-item-chosen-${slot}`),
  "--ab-bar-item-mark",
  "--ab-bar-item-mark-inset",
]);

/** Slots of the parts set into a surface or marking a state: grooves, wells, marks, and the light on a separator. */
export const PART_SLOTS: ReadonlySet<string> = new Set([
  "--ab-groove-fill",
  "--ab-groove-depth",
  ...["fill", "depth", "depth-sm", "depth-focus", "radius", "line", "inset", "rim", "gap"].map((s) => `--ab-well-${s}`),
  ...["edge", "face", "depth"].map((slot) => `--ab-indicator-${slot}`),
  "--ab-separator-light",
]);
