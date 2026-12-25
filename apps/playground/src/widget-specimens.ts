// Every widget as its file in packages/widgets/about shows it, in the size, color and state a page or a test asks for. A
// widget that is new there is new here too.

import { ABOUTS, type WidgetName } from "../../../packages/widgets/about/index.ts";
import { DRAWINGS } from "./widget-drawings.ts";

export type { WidgetName };

export interface Look {
  readonly size: "s" | "m" | "l";
  /** Turns the widget into one color; `sweep` and `glow` make a gradient of it. */
  readonly color?: string;
  readonly gradient?: "sweep" | "glow";
  readonly turn?: number;
  readonly attributes?: string;
}

/** This month, as yyyy-mm: the samples say `{month}`. */
const today = new Date();
const MONTH = `${String(today.getFullYear())}-${String(today.getMonth() + 1).padStart(2, "0")}`;

export function specimen(name: WidgetName, { size, color, gradient, turn, attributes = "" }: Look): string {
  const style = [color && `--ab-widget-color: ${color}`, turn && `--ab-widget-turn: ${String(turn)}`].filter(Boolean);
  return ABOUTS[name].html
    .trim()
    .replaceAll("{month}", MONTH)
    .replace("widget-m", `widget-${size}${gradient ? ` widget-${gradient}` : ""}`)
    .replace(/ data-surface="bar"(?: style="([^"]*)")?/, (_, own?: string) => {
      const all = [own, ...style].filter(Boolean).join("; ");
      return ` data-surface="bar"${color ? ' data-theme="tint"' : ""}${all && ` style="${all}"`} ${attributes}`;
    })
    .replace(/src="([\w-]+\.jpg)"/g, (_, file: string) => `src="${DRAWINGS[file] ?? file}"`);
}

/** The look its file gives it. */
export function ownLook(name: WidgetName): Omit<Look, "size"> {
  const { look } = ABOUTS[name];
  if (!look) return {};
  const [how, color, turn] = look;
  return how === "tint" ? { color } : { color, gradient: how, turn };
}

export const WIDGETS = Object.keys(ABOUTS) as WidgetName[];
