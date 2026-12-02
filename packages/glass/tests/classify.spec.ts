// Samples used again while a surface moves (D-83). Hit testing is replaced by a page the test describes: a source under
// everything, and covers (opaque boxes between the source and the surface).
import { describe, expect, it } from "vitest";
import {
  classify,
  createSampleCache,
  overSource,
  REUSE_MS,
  REUSE_PASSES,
  reusable,
  sampledIn,
  type SampleCache,
  type SampleEvidence,
  type SamplePlace,
  type SampleReuse,
} from "../src/classify.ts";
import type { Rect } from "../src/geometry.ts";
import type { SourceRecord, SourceRegistry } from "../src/sources.ts";

const VIEWPORT: Rect = { x: 0, y: 0, width: 1000, height: 1000 };
const FRAME = 1000 / 60;

interface Page {
  readonly hits: { x: number; y: number }[];
  covers: Rect[];
  media: Rect;
  move(rect: Rect): { class: string; reason: string; hits: number; partial: boolean };
  /** Without hit testing, as behind a modal dialog (D-96). */
  over(rect: Rect, sourceId?: number): string;
}

/** A page with a source of 1000 x 1000 px; `move()` is one pass with the surface at `rect`. */
function page(interval = FRAME): Page {
  const hits: { x: number; y: number }[] = [];
  const node = (name: string) => ({
    localName: name,
    classList: { contains: () => false },
    contains: () => false,
    getRootNode: () => ({ nodeType: 9 }),
  });
  const source = node("img");
  const cover = node("div");
  const record = {
    id: 1,
    kind: "image",
    state: "ready",
    element: source,
    media: source,
  } as unknown as SourceRecord;
  const sources = {
    lookup: (el: unknown) => (el === source ? record : undefined),
    byId: (id: number) => (id === 1 ? record : undefined),
    all: () => [record],
  } as unknown as SourceRegistry;
  const result: Page = {
    hits,
    covers: [],
    media: VIEWPORT,
    move: () => ({ class: "", reason: "", hits: 0, partial: false }),
    over: () => "",
  };
  const surface = {
    ...node("button"),
    getRootNode: () => ({
      elementsFromPoint(x: number, y: number) {
        hits.push({ x, y });
        const covered = result.covers.some((c) => x >= c.x && x < c.x + c.width && y >= c.y && y < c.y + c.height);
        return covered ? [surface, cover, source] : [surface, source];
      },
    }),
  } as unknown as HTMLElement;
  const cache: SampleCache = {
    ...createSampleCache(),
    paint: () => ({ reason: null, inner: null, color: "rgb(1, 2, 3)", alpha: 1 }),
    scale: () => ({ x: 1, y: 1, ok: true }),
    anchor: () => ({ kind: "root" }),
    media: () => ({
      rect: result.media,
      scale: { x: 1, y: 1, ok: true },
      image: { drawn: result.media, visible: result.media },
    }),
    matches: () => false,
    modal: () => false,
    blockers: new Map(),
  };
  result.over = (rect, sourceId = 1) => {
    const before = hits.length;
    const known = { class: "B1", reason: "declared-source", sourceId } as const;
    const c = overSource(rect, known, sourceId, sources, cache);
    return `${c.class} ${c.reason} ${String(hits.length - before)}`;
  };
  let evidence: SampleEvidence | null = null;
  let pass = 0;
  result.move = (rect) => {
    const reuse: SampleReuse = { pass: ++pass, time: pass * interval, previous: evidence, next: null, partial: false };
    const before = hits.length;
    const c = classify(surface, rect, VIEWPORT, sources, cache, undefined, reuse);
    evidence = reuse.next;
    return { class: c.class, reason: c.reason, hits: hits.length - before, partial: reuse.partial };
  };
  return result;
}

const at = (x: number, y = 100): Rect => ({ x, y, width: 120, height: 48 });

describe("a surface behind a modal dialog", () => {
  it("is checked against the place and the state of its source, without hit testing", () => {
    const p = page();
    expect(p.over(at(100))).toBe("B1 declared-source 0");
    // Partly outside of the visible image, and a source that is gone.
    expect(p.over(at(950))).toBe("B0 partial-overlap 0");
    expect(p.over(at(100), 2)).toBe("B0 source-unregistered 0");
    p.media = { x: 0, y: 0, width: 0, height: 0 };
    expect(p.over(at(100))).toBe("B0 partial-overlap 0");
  });
});

describe("samples of a moving surface", () => {
  it("are taken in every row and column in every pass, and everywhere within three", () => {
    for (let pass = 0; pass < 9; pass++) {
      const taken = Array.from({ length: 9 }, (_, i) => i).filter((i) => sampledIn(i, pass));
      expect(taken).toHaveLength(3);
      expect(new Set(taken.map((i) => i % 3)).size).toBe(3);
      expect(new Set(taken.map((i) => Math.floor(i / 3))).size).toBe(3);
    }
    for (let i = 0; i < 9; i++) expect([0, 1, 2].filter((pass) => sampledIn(i, pass))).toHaveLength(1);
  });

  it("are reused only for half a cell, a few passes, and a short time", () => {
    const from: SamplePlace = { x: 10, y: 10, pass: 5, time: 100 };
    const to = (change: Partial<SamplePlace>): SamplePlace => ({ ...from, pass: 6, time: 110, ...change });
    expect(reusable(from, to({}), 120, 48)).toBe(true);
    expect(reusable(from, to({ x: 30, y: 18 }), 120, 48)).toBe(true);
    expect(reusable(from, to({ x: 30.1 }), 120, 48)).toBe(false);
    expect(reusable(from, to({ y: 1.9 }), 120, 48)).toBe(false);
    expect(reusable(from, to({ pass: 5 + REUSE_PASSES }), 120, 48)).toBe(false);
    expect(reusable(from, to({ time: 100 + REUSE_MS + 1 }), 120, 48)).toBe(false);
  });

  it("the first pass takes all nine; following passes of slow movement take three", () => {
    const p = page();
    expect(p.move(at(100))).toEqual({ class: "B1", reason: "declared-source", hits: 9, partial: false });
    for (let i = 1; i < 12; i++)
      expect(p.move(at(100 + i * 2))).toEqual({ class: "B1", reason: "declared-source", hits: 3, partial: true });
  });

  it("fast movement takes every sample in every pass", () => {
    const p = page();
    p.move(at(100));
    for (let i = 1; i < 12; i++) expect(p.move(at(100 + i * 25))).toMatchObject({ hits: 9, partial: false });
  });

  it("samples from before a pause are not used", () => {
    const p = page(REUSE_MS + 1);
    p.move(at(100));
    expect(p.move(at(101))).toMatchObject({ hits: 9, partial: false });
  });

  it("another size of the source's media takes every sample", () => {
    const p = page();
    p.move(at(100));
    expect(p.move(at(100))).toMatchObject({ hits: 3 });
    p.media = { ...VIEWPORT, width: 999 };
    expect(p.move(at(100))).toMatchObject({ hits: 9, partial: false });
    expect(p.move(at(100))).toMatchObject({ hits: 3 });
  });

  it("a cover over a whole row or column is found in the same pass", () => {
    for (const cover of [
      { x: 0, y: 100, width: 1000, height: 14 },
      { x: 200, y: 0, width: 38, height: 1000 },
    ]) {
      const p = page();
      p.move(at(192));
      p.move(at(194));
      p.move(at(196));
      p.covers = [cover];
      const r = p.move(at(198));
      expect(r.class).toBe("B0");
      expect(r.partial).toBe(false);
    }
  });

  it("a cover over a single cell is found within two further passes, and a result that changed uses all nine samples", () => {
    for (let cell = 0; cell < 9; cell++) {
      const p = page();
      p.move(at(192));
      for (let i = 0; i < 4; i++) p.move(at(192));
      p.covers = [{ x: 192 + (cell % 3) * 40, y: 100 + Math.floor(cell / 3) * 16, width: 40, height: 16 }];
      const results = [p.move(at(192)), p.move(at(192)), p.move(at(192))];
      const found = results.findIndex((r) => r.class === "B0");
      expect(found, `cell ${String(cell)}`).toBeGreaterThanOrEqual(0);
      expect(results[found]?.hits).toBeGreaterThan(9);
      expect(results[found]?.partial).toBe(false);
    }
  });

  it("after the backdrop changed, nothing is reused until it is the source again", () => {
    const p = page();
    p.move(at(100));
    p.covers = [{ x: 0, y: 0, width: 1000, height: 1000 }];
    expect(p.move(at(101)).class).not.toBe("B1");
    expect(p.move(at(102)).hits).toBe(9);
    p.covers = [];
    expect(p.move(at(103))).toMatchObject({ class: "B1", hits: 9, partial: false });
    expect(p.move(at(104))).toMatchObject({ class: "B1", hits: 3, partial: true });
  });

  it("a random walk among covers ends in the same result as complete sampling", () => {
    let seed = 11;
    const random = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let round = 0; round < 60; round++) {
      const p = page();
      const full = page();
      p.covers = full.covers = Array.from({ length: 3 }, () => ({
        x: random() * 800,
        y: random() * 800,
        width: 30 + random() * 120,
        height: 30 + random() * 120,
      }));
      let x = random() * 800;
      let y = random() * 800;
      for (let i = 0; i < 30; i++) {
        x = Math.min(860, Math.max(0, x + (random() - 0.5) * 8));
        y = Math.min(900, Math.max(0, y + (random() - 0.5) * 8));
        p.move(at(x, y));
      }
      // At rest: within three passes every sample is taken where the surface is.
      for (let i = 0; i < 3; i++) p.move(at(x, y));
      const rest = p.move(at(x, y));
      const complete = full.move(at(x, y));
      expect([rest.class, rest.reason]).toEqual([complete.class, complete.reason]);
    }
  });
});
