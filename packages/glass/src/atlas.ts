// Placement of the layers of one render in the shared drawing buffer (D-83). Pure. Layers are drawn side by side and
// copied out once per batch, because reading the drawing buffer back for every single layer is what costs most in
// browsers that use CPU-backed Canvas 2D.

export interface AtlasItem {
  readonly width: number;
  readonly height: number;
}

export interface AtlasPlace {
  /** Index into the items. */
  readonly index: number;
  readonly x: number;
  readonly y: number;
}

export interface AtlasBatch {
  readonly width: number;
  readonly height: number;
  readonly places: readonly AtlasPlace[];
}

/** Side of a batch in device pixels; an item that is larger gets a batch of its own. */
export const ATLAS_SIDE = 2048;

/** Places items on shelves, the tallest first, in as few batches as fit. */
export function packAtlas(items: readonly AtlasItem[], side: number = ATLAS_SIDE): AtlasBatch[] {
  const order = items
    .map((_, index) => index)
    .sort((a, b) => (items[b]?.height ?? 0) - (items[a]?.height ?? 0) || a - b);
  let area = 0;
  let widest = 0;
  for (const { width, height } of items) {
    if (width > side || height > side) continue;
    area += width * height;
    widest = Math.max(widest, width);
  }
  // About square, so that the buffer grows in both directions, and as wide as the widest item.
  const limit = Math.min(side, Math.max(widest, Math.ceil((Math.sqrt(area) * 1.1) / 256) * 256));
  const batches: AtlasBatch[] = [];
  let places: AtlasPlace[] = [];
  let width = 0;
  let x = 0;
  let y = 0;
  let shelf = 0;
  const close = (): void => {
    if (places.length) batches.push({ width, height: y + shelf, places });
    places = [];
    width = x = y = shelf = 0;
  };
  for (const index of order) {
    const item = items[index] as AtlasItem;
    if (item.width > side || item.height > side) {
      batches.push({ width: item.width, height: item.height, places: [{ index, x: 0, y: 0 }] });
      continue;
    }
    if (x + item.width > limit) {
      y += shelf;
      x = shelf = 0;
    }
    if (y + item.height > side) close();
    places.push({ index, x, y });
    x += item.width;
    width = Math.max(width, x);
    shelf = Math.max(shelf, item.height);
  }
  close();
  return batches;
}

/**
 * The mipmap level a still image is uploaded at: every surface that shows it keeps at least 1.25 texels per device pixel,
 * so nothing visible is lost. `density` is the number of source pixels per device pixel of the closest surface.
 */
export function textureLevel(density: number): number {
  return density > 0 && Number.isFinite(density) ? Math.max(0, Math.floor(Math.log2(density / 1.25))) : 0;
}
