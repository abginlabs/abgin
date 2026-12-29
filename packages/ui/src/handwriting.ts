// Handwriting (docs/components/handwriting.md): words that write themselves, stroke by stroke, the way a hand moves a pen.
//
// The words stay in the page as they are: this draws in a shadow root on the element, so a framework, a translation or a
// screen reader finds the text it knows. Other words are written anew.

import type { Scope } from "@abgin/core/lifecycle";
import { motionScale } from "@abgin/core/motion";
import { defineBehavior, type Behavior } from "./behavior.ts";
import { inlineSign, directionOf } from "./direction.ts";
import { around, written, type Point } from "./letters.ts";

/** The size of the letters in the numbers of letters.ts. */
const SIZE = 1000;
const SVG = "http://www.w3.org/2000/svg";
/** How long the pen needs from one stroke to the next, in ms. */
const LIFT = 45;

const parts = new WeakMap<Element, () => Promise<void>>();

/** Writes the words of a `handwriting` from the start. The promise is done with the last stroke. */
export function writeAgain(element: HTMLElement): Promise<void> {
  return parts.get(element)?.() ?? Promise.resolve();
}

/** A stroke as a smooth path. */
function pathOf(points: readonly Point[]): string {
  const n = (value: number): string => String(Math.round(value));
  let d = `M${n(points[0]?.x ?? 0)} ${n(points[0]?.y ?? 0)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const [a, b, c, e] = around(points, i);
    d += `C${n(b.x + (c.x - a.x) / 6)} ${n(b.y + (c.y - a.y) / 6)} ${n(c.x - (e.x - b.x) / 6)} ${n(c.y - (e.y - b.y) / 6)} ${n(c.x)} ${n(c.y)}`;
  }
  return d;
}

/** Mount it on each `handwriting`, or let `@abgin/ui/auto` do it. */
export const handwriting: Behavior = /* @__PURE__ */ defineBehavior({
  name: "handwriting",
  setup(element: HTMLElement, scope: Scope) {
    const doc = element.ownerDocument;
    const view = doc.defaultView;
    if (!view) return;
    // A root from an earlier mount is still there: it can't be taken off again.
    const root = element.shadowRoot ?? element.attachShadow({ mode: "open" });
    let playing: Animation[] = [];

    /** The words as they are, with a line for each `br`. */
    const words = (node: Node): string =>
      [...node.childNodes]
        .map((child) => (child.nodeName === "BR" ? "\n" : child.nodeType === 3 ? (child as Text).data : words(child)))
        .join("");
    const stop = (): void => {
      for (const each of playing) each.cancel();
      playing = [];
    };
    /** Draws the words; returns the strokes with their lengths, or nothing when this hand doesn't know a letter. */
    const draw = (): [SVGPathElement, number][] | null => {
      const lines = words(element)
        .split("\n")
        .map((line) => line.trim().split(/\s+/).filter(Boolean));
      const ink = doc.createElement("span");
      ink.ariaHidden = "true";
      ink.dir = "ltr";
      // The last stroke of a word runs into the space after it.
      ink.style.wordSpacing = "0.12em";
      const strokes: [SVGPathElement, number][] = [];
      for (const [k, line] of lines.entries()) {
        if (k && line.length) ink.append(doc.createElement("br"));
        for (const word of line) {
          const way = written(word);
          if (!way) return null;
          const svg = doc.createElementNS(SVG, "svg");
          svg.setAttribute("viewBox", `0 ${String(-0.75 * SIZE)} ${String(Math.round(way.width))} ${String(SIZE)}`);
          svg.style.cssText = `inline-size:${String(way.width / SIZE)}em;block-size:1em;vertical-align:-0.25em;overflow:visible;fill:none;stroke:currentColor;stroke-linecap:round;stroke-linejoin:round`;
          svg.style.strokeWidth = `calc(var(--ab-handwriting-pen, 0.04) * ${String(SIZE)})`;
          for (const stroke of way.strokes) {
            const path = doc.createElementNS(SVG, "path");
            path.setAttribute("d", pathOf(stroke));
            svg.append(path);
            strokes.push([path, 0]);
          }
          ink.append(svg, " ");
        }
      }
      const text = doc.createElement("span");
      // Out of sight, and still read, found and copied.
      text.style.cssText = "position:absolute;inline-size:1px;block-size:1px;overflow:hidden;clip-path:inset(50%)";
      text.append(doc.createElement("slot"));
      root.replaceChildren(text, ink);
      return strokes.map(([path]) => [path, path.getTotalLength()]);
    };
    const write = async (): Promise<void> => {
      stop();
      const strokes = draw();
      if (!strokes) root.replaceChildren(doc.createElement("slot"));
      const slow = motionScale(element);
      if (!slow || scope.disposed) return;
      const speed = Number.parseFloat(view.getComputedStyle(element).getPropertyValue("--ab-handwriting-speed")) || 12;
      if (strokes) {
        let at = 0;
        playing = strokes.map(([path, length]) => {
          const gap = String(Math.ceil(length) + 2);
          const duration = Math.max(40, (length / SIZE / speed) * 1000) * slow;
          const each = path.animate(
            [
              { strokeDasharray: `${gap} ${gap}`, strokeDashoffset: gap, visibility: "visible" },
              { strokeDasharray: `${gap} ${gap}`, strokeDashoffset: "0", visibility: "visible" },
            ],
            { duration, delay: at, easing: "cubic-bezier(0.4, 0.1, 0.5, 1)" },
          );
          // Nothing shows before its turn, not even the round end of the pen.
          playing.push(path.animate({ visibility: ["hidden", "hidden"] }, { duration: Math.max(1, at) }));
          at += duration + LIFT * slow;
          return each;
        });
      } else {
        // Letters of another script keep their font, and a hand passes over them from their start.
        const from = inlineSign(directionOf(element)) > 0 ? "inset(-50% 100% -50% -20%)" : "inset(-50% -20% -50% 100%)";
        playing = [
          element.animate(
            { clipPath: [from, "inset(-50% -20%)"] },
            { duration: ((words(element).length * 0.5) / speed) * 1000 * slow, easing: "linear" },
          ),
        ];
      }
      await Promise.allSettled(playing.map((each) => each.finished));
    };

    /** Whether it has begun: words are written once people can see them. */
    let begun = false;
    const start = (): Promise<void> => {
      begun = true;
      look.disconnect();
      element.style.removeProperty("visibility");
      return write();
    };
    const look = scope.track(
      new view.IntersectionObserver((entries) => {
        if (entries.some((each) => each.isIntersecting)) void start();
      }),
    );
    if (motionScale(element) && element.getAttribute("data-handwriting") !== "still") {
      draw();
      // Its place is kept, and nothing is read out late: only the ink waits.
      hide(true);
      look.observe(element);
    } else {
      begun = true;
      draw();
    }
    function hide(on: boolean): void {
      const ink = root.lastElementChild as HTMLElement | null;
      if (ink) ink.style.visibility = on ? "hidden" : "";
    }
    scope
      .track(
        new view.MutationObserver(() => {
          if (begun) void write();
          else {
            draw();
            hide(true);
          }
        }),
      )
      .observe(element, { characterData: true, childList: true, subtree: true });
    // On paper all of it is there.
    scope.listen(view, "beforeprint", () => {
      hide(false);
      for (const each of playing) each.finish();
    });
    parts.set(element, start);
    scope.onDispose(() => {
      parts.delete(element);
      stop();
      root.replaceChildren(doc.createElement("slot"));
    });
  },
});
