// Abgin Move, snapping: data-move-snap on the area lines objects up while they move or are resized.
//
//   <div class="move-area" data-move-snap="edges">…</div>   the area's edges and middle, and the neighbors'
//                                                             edges, middles, and edges a gap away
//   <div class="move-area" data-move-snap="16">…</div>      steps of 16 CSS pixels from the area's start
//   <div class="move-area" data-move-snap="none">…</div>    no snapping (the default)
//
// Within a few pixels of a line the object jumps onto it, and a thin line in the theme's main color shows what it lines
// up with. Holding Ctrl or Cmd during a drag turns snapping off for that drag. Snapping only suggests a place: the
// area's rule (Block, Push, Settle, Swap) and its gap still decide, and a line the rule didn't let it reach isn't shown.

import { defineBehavior, type Behavior } from "@abgin/ui/behavior";
import type { Box } from "./geometry.ts";
import { moveArea, moveAreaOf, type MoveArea, type Guide, type Snapped, type Snapper } from "./move.ts";

/** How close a line must be, in CSS pixels, before an object snaps to it. */
const DISTANCE = 6;

type Mode = "none" | "edges" | number;

interface Line {
  /** Where the line is, along the axis. */
  readonly at: number;
  /** What it belongs to, for the length of its guide: another object, or the area. */
  readonly of: Box | null;
}

interface Match {
  readonly shift: number;
  readonly lines: readonly Line[];
}

/** The closest of `targets` to any of `own`, within DISTANCE, and every line that lines up after that shift. */
function closest(own: readonly number[], targets: readonly Line[]): Match {
  let shift = 0;
  let best = DISTANCE + 0.001;
  for (const value of own) {
    for (const target of targets) {
      const d = target.at - value;
      if (Math.abs(d) < best) {
        best = Math.abs(d);
        shift = d;
      }
    }
  }
  if (best > DISTANCE) return { shift: 0, lines: [] };
  const lines = targets.filter((t) => own.some((value) => Math.abs(value + shift - t.at) < 0.5));
  return { shift, lines };
}

const union = (boxes: readonly Box[]): Box => {
  const x = Math.min(...boxes.map((b) => b.x));
  const y = Math.min(...boxes.map((b) => b.y));
  return {
    x,
    y,
    w: Math.max(...boxes.map((b) => b.x + b.w)) - x,
    h: Math.max(...boxes.map((b) => b.y + b.h)) - y,
  };
};

/** Mount it on a .move-area, beside moveArea; it mounts moveArea if that isn't mounted yet. */
export const moveSnap: Behavior = /* @__PURE__ */ defineBehavior({
  name: "move-snap",
  setup(area, scope) {
    moveArea.mount(area);
    const found = moveAreaOf(area);
    if (!found) return;
    const ctrl: MoveArea = found;
    const shown: HTMLElement[] = [];

    const mode = (): Mode => {
      const value = (area.dataset["moveSnap"] ?? "none").trim();
      if (value === "edges") return "edges";
      const step = Number.parseFloat(value);
      return Number.isFinite(step) && step > 0 ? step : "none";
    };

    /** The lines an edge or a middle can snap to, along one axis, for a box that moves as a whole. */
    function linesFor(axis: "x" | "y", others: readonly Box[]): { start: Line[]; middle: Line[]; end: Line[] } {
      const { bounds, gap } = ctrl.room();
      const lo = axis === "x" ? bounds.x0 : bounds.y0;
      const hi = axis === "x" ? bounds.x1 : bounds.y1;
      const start: Line[] = [{ at: lo, of: null }];
      const middle: Line[] = [{ at: (lo + hi) / 2, of: null }];
      const end: Line[] = [{ at: hi, of: null }];
      for (const o of others) {
        const a = axis === "x" ? o.x : o.y;
        const size = axis === "x" ? o.w : o.h;
        start.push({ at: a, of: o }, { at: a + size + gap, of: o });
        middle.push({ at: a + size / 2, of: o });
        end.push({ at: a + size, of: o }, { at: a - gap, of: o });
      }
      return { start, middle, end };
    }

    /** A guide for each line a box lines up on: as long as the box and what it lines up with together. */
    function guidesFor(axis: "x" | "y", lines: readonly Line[], box: Box): Guide[] {
      const { bounds } = ctrl.room();
      return lines.map((line) => {
        const across = (b: Box): readonly [number, number] => (axis === "x" ? [b.y, b.y + b.h] : [b.x, b.x + b.w]);
        const [b0, b1] = across(box);
        if (!line.of) {
          return axis === "x"
            ? { axis, at: line.at, from: bounds.y0, to: bounds.y1 }
            : { axis, at: line.at, from: bounds.x0, to: bounds.x1 };
        }
        const [o0, o1] = across(line.of);
        return { axis, at: line.at, from: Math.min(b0, o0), to: Math.max(b1, o1) };
      });
    }

    const none: Snapped = { dx: 0, dy: 0, guides: [] };

    const snapper: Snapper = {
      move(group, others, dx, dy) {
        const m = mode();
        if (m === "none" || !group.length) return { dx, dy, guides: [] };
        const lead = group[0];
        if (!lead) return { dx, dy, guides: [] };
        if (typeof m === "number") {
          const { bounds } = ctrl.room();
          const to = (start: number, at: number): number => start + Math.round((at - start) / m) * m;
          return { dx: to(bounds.x0, lead.x + dx) - lead.x, dy: to(bounds.y0, lead.y + dy) - lead.y, guides: [] };
        }
        const box = union(group);
        const at = { ...box, x: box.x + dx, y: box.y + dy };
        const xs = linesFor("x", others);
        const ys = linesFor("y", others);
        const pick = (axis: "x" | "y", lines: typeof xs): Match => {
          const a = axis === "x" ? at.x : at.y;
          const size = axis === "x" ? at.w : at.h;
          const parts = [
            closest([a], lines.start),
            closest([a + size / 2], lines.middle),
            closest([a + size], lines.end),
          ].filter((p) => p.lines.length);
          parts.sort((p, q) => Math.abs(p.shift) - Math.abs(q.shift));
          const first = parts[0];
          if (!first) return { shift: 0, lines: [] };
          return {
            shift: first.shift,
            lines: parts.filter((p) => Math.abs(p.shift - first.shift) < 0.5).flatMap((p) => p.lines),
          };
        };
        const mx = pick("x", xs);
        const my = pick("y", ys);
        const final = { ...at, x: at.x + mx.shift, y: at.y + my.shift };
        return {
          dx: dx + mx.shift,
          dy: dy + my.shift,
          guides: [...guidesFor("x", mx.lines, final), ...guidesFor("y", my.lines, final)],
        };
      },

      edges(box, sideX, sideY, others) {
        const m = mode();
        if (m === "none") return none;
        const { bounds } = ctrl.room();
        const edge = (axis: "x" | "y", side: -1 | 0 | 1): Match => {
          if (!side) return { shift: 0, lines: [] };
          const a = axis === "x" ? box.x : box.y;
          const size = axis === "x" ? box.w : box.h;
          const value = side === -1 ? a : a + size;
          if (typeof m === "number") {
            const start = axis === "x" ? bounds.x0 : bounds.y0;
            return { shift: start + Math.round((value - start) / m) * m - value, lines: [] };
          }
          const lines = linesFor(axis, others);
          return closest([value], side === -1 ? lines.start : lines.end);
        };
        const mx = edge("x", sideX);
        const my = edge("y", sideY);
        const final: Box = {
          x: sideX === -1 ? box.x + mx.shift : box.x,
          y: sideY === -1 ? box.y + my.shift : box.y,
          w: box.w + (sideX === -1 ? -mx.shift : sideX === 1 ? mx.shift : 0),
          h: box.h + (sideY === -1 ? -my.shift : sideY === 1 ? my.shift : 0),
        };
        return {
          dx: mx.shift,
          dy: my.shift,
          guides: [...guidesFor("x", mx.lines, final), ...guidesFor("y", my.lines, final)],
        };
      },

      show(guides) {
        while (shown.length > guides.length) shown.pop()?.remove();
        guides.forEach((guide, index) => {
          let el = shown[index];
          if (!el) {
            el = area.ownerDocument.createElement("div");
            el.className = "move-guide";
            el.setAttribute("aria-hidden", "true");
            area.append(el);
            shown.push(el);
          }
          el.dataset["axis"] = guide.axis;
          const length = `${Math.max(0, guide.to - guide.from)}px`;
          if (guide.axis === "x") {
            el.style.setProperty("--ab-move-x", `${guide.at}px`);
            el.style.setProperty("--ab-move-y", `${guide.from}px`);
            el.style.blockSize = length;
            el.style.inlineSize = "";
          } else {
            el.style.setProperty("--ab-move-x", `${guide.from}px`);
            el.style.setProperty("--ab-move-y", `${guide.at}px`);
            el.style.inlineSize = length;
            el.style.blockSize = "";
          }
        });
      },

      hide() {
        for (const el of shown.splice(0)) el.remove();
      },
    };

    ctrl.hooks.snap = snapper;
    scope.onDispose(() => {
      snapper.hide();
      if (ctrl.hooks.snap === snapper) ctrl.hooks.snap = null;
    });
  },
});
