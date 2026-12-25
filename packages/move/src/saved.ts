// Abgin Move, a saved layout as JSON: its shape, and reading one that came from storage, from another version of an
// app or from a hand, where anything may be missing or wrong. No DOM, so it runs anywhere.

import { ZONES } from "./geometry.ts";

export interface SavedObject {
  readonly name: string;
  /** From the start and top of the room inside the area, in CSS pixels. */
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  /** Whether the size is the object's own, from a resize; otherwise it takes its size from its content. */
  readonly sized: boolean;
  readonly layer: number;
  readonly locked: boolean;
  /** A window's state, from ./window.ts: its zone, whether it is minimized, and the place and size it goes back to. */
  readonly window?: {
    readonly zone: string | null;
    readonly minimized: boolean;
    readonly restore: string | null;
  };
}

export interface SavedArea {
  readonly id: string;
  /** The room inside the area when it was saved. */
  readonly width: number;
  readonly height: number;
  readonly objects: readonly SavedObject[];
}

export interface SavedLayout {
  readonly version: 1;
  readonly areas: readonly SavedArea[];
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;
const isNumber = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
const textOrNull = (value: unknown): string | null => (typeof value === "string" ? value : null);

function readObject(value: unknown): SavedObject | null {
  if (!isRecord(value)) return null;
  const { name, x, y, width, height, sized, layer, locked, window } = value;
  if (typeof name !== "string" || !name || !isNumber(x) || !isNumber(y)) return null;
  const size = (n: unknown): number => (isNumber(n) && n > 0 ? n : 0);
  const object: SavedObject = {
    name,
    x,
    y,
    width: size(width),
    height: size(height),
    // A size of its own only when there is one to have.
    sized: sized === true && size(width) > 0 && size(height) > 0,
    layer: isNumber(layer) ? layer : 0,
    locked: locked === true,
  };
  if (!isRecord(window)) return object;
  const zone = textOrNull(window["zone"]);
  return {
    ...object,
    window: {
      zone: zone !== null && (ZONES as readonly string[]).includes(zone) ? zone : null,
      minimized: window["minimized"] === true,
      restore: textOrNull(window["restore"]),
    },
  };
}

/**
 * A saved layout as it can be used: null when it is none at all (another version, not an object), else the areas and
 * objects that can be read, each with its numbers finite, and nothing of what can't.
 */
export function readLayout(data: unknown): SavedLayout | null {
  if (!isRecord(data) || data["version"] !== 1 || !Array.isArray(data["areas"])) return null;
  const areas = (data["areas"] as unknown[]).flatMap((area): SavedArea[] => {
    if (!isRecord(area) || typeof area["id"] !== "string" || !area["id"]) return [];
    const width = area["width"];
    const height = area["height"];
    const objects = Array.isArray(area["objects"]) ? (area["objects"] as unknown[]) : [];
    return [
      {
        id: area["id"],
        width: isNumber(width) && width > 0 ? width : 0,
        height: isNumber(height) && height > 0 ? height : 0,
        objects: objects.flatMap((object) => readObject(object) ?? []),
      },
    ];
  });
  return { version: 1, areas };
}
